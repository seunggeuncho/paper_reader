"""FDAE 논문 리더 — 회사 서버용 백엔드 (FastAPI)

- 로그인(아이디·비밀번호), 사용자별 기록(DB), PDF·이미지 저장, LLM 프록시
- LLM: LLM_PROVIDER=openai (vLLM·Ollama 등 OpenAI 호환) 또는 anthropic (Claude API)
"""
import base64, hashlib, hmac, json, os, re, secrets, sqlite3, time, uuid
from contextlib import contextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException, Request, Response, UploadFile, File
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

BASE = Path(__file__).resolve().parent.parent
DATA = Path(os.getenv("DATA_DIR", BASE / "data"))
APP_VERSION = "2026.12.23-4"  # 화면 오른쪽 위 이름 메뉴와 /api/version 에 표시됩니다
WEB = Path(os.getenv("WEB_DIR", BASE / "web"))
BLOBS = DATA / "blobs"
DB_PATH = DATA / "app.db"

def env(k, d=""):
    return os.getenv(k, d).strip()

CFG = {
    "provider": env("LLM_PROVIDER", "openai").lower(),            # openai | anthropic
    "openai_base": env("OPENAI_BASE_URL", "http://localhost:8000/v1").rstrip("/"),
    "openai_key": env("OPENAI_API_KEY", "EMPTY"),
    "openai_model": env("OPENAI_MODEL", "Qwen/Qwen2.5-VL-7B-Instruct"),
    "anthropic_key": env("ANTHROPIC_API_KEY"),
    "anthropic_model": env("ANTHROPIC_MODEL", "claude-sonnet-5-5"),
    "vision": env("LLM_VISION", "true").lower() in ("1", "true", "yes"),
    "max_tokens": int(env("LLM_MAX_TOKENS", "16000")),
    "max_input_chars": int(env("LLM_MAX_INPUT_CHARS", "90000")),  # 모델 문맥 길이에 맞게 줄이세요
    "temperature": float(env("LLM_TEMPERATURE", "0.3")),
    "timeout": float(env("LLM_TIMEOUT", "300")),
    # Claude 캐시 유지 시간: 5m(기본 요금 1.25배로 저장) 또는 1h(2배로 저장, 1시간 유지). 읽기 앱은 1h 권장
    "cache_ttl": "5m" if env("LLM_CACHE_TTL", "1h").lower() in ("5m", "5min", "5") else "1h",
    "session_days": int(env("SESSION_DAYS", "30")),
    "cookie_secure": env("COOKIE_SECURE", "false").lower() in ("1", "true", "yes"),
    "max_upload_mb": int(env("MAX_UPLOAD_MB", "64")),
    # 사용량 비용 추정(USD / 100만 토큰). 회사 모델이면 0으로 두세요.
    "price_in": float(env("PRICE_IN_PER_MTOK", "0")),
    "price_out": float(env("PRICE_OUT_PER_MTOK", "0")),
    # 질문·답변 내용 기록 (관리자 페이지에서 열람). false면 기능·토큰 수만 남김
    "log_content": env("LOG_CONTENT", "true").lower() in ("1", "true", "yes"),
    "log_answer_chars": int(env("LOG_ANSWER_CHARS", "20000")),
    # 회원가입: approval(관리자 승인 후 사용) | open(바로 사용) | off(가입 막기)
    "signup_mode": env("SIGNUP_MODE", "approval").lower(),
    "signup_code": env("SIGNUP_CODE"),   # 값이 있으면 가입할 때 이 코드를 입력해야 함
}

# ---------------- DB ----------------
DATA.mkdir(parents=True, exist_ok=True)
BLOBS.mkdir(parents=True, exist_ok=True)

@contextmanager
def db():
    con = sqlite3.connect(DB_PATH, timeout=30)
    con.row_factory = sqlite3.Row
    try:
        yield con
        con.commit()
    finally:
        con.close()

def init_db():
    with db() as c:
        c.executescript("""
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, pw TEXT NOT NULL,
            name TEXT, is_admin INTEGER DEFAULT 0, created REAL);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS docs(user_id TEXT NOT NULL, path TEXT NOT NULL, parent TEXT NOT NULL, body TEXT NOT NULL,
            updated REAL, PRIMARY KEY(user_id, path));
        CREATE INDEX IF NOT EXISTS docs_parent ON docs(user_id, parent);
        CREATE TABLE IF NOT EXISTS blobs(id TEXT PRIMARY KEY, user_id TEXT NOT NULL, ctype TEXT, size INTEGER, created REAL);
        CREATE TABLE IF NOT EXISTS usage(id INTEGER PRIMARY KEY AUTOINCREMENT, ts REAL NOT NULL, user_id TEXT NOT NULL,
            feature TEXT, paper TEXT, provider TEXT, model TEXT, in_tokens INTEGER, out_tokens INTEGER, estimated INTEGER,
            images INTEGER, ms INTEGER, ok INTEGER, error TEXT, prompt_head TEXT);
        CREATE INDEX IF NOT EXISTS usage_user_ts ON usage(user_id, ts);
        CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, ts REAL NOT NULL, user_id TEXT, kind TEXT, detail TEXT, ip TEXT);
        CREATE INDEX IF NOT EXISTS events_ts ON events(ts);
        CREATE TABLE IF NOT EXISTS shares(blob_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, paper TEXT, paper_key TEXT, name TEXT, size INTEGER, created REAL);
        CREATE INDEX IF NOT EXISTS shares_key ON shares(paper_key);
        """)
        ucols=[r[1] for r in c.execute("PRAGMA table_info(usage)")]
        for col in ("question", "answer", "cached_tokens"):
            if col not in ucols:
                c.execute(f"ALTER TABLE usage ADD COLUMN {col} {'INTEGER' if col == 'cached_tokens' else 'TEXT'}")
        cols=[r[1] for r in c.execute("PRAGMA table_info(users)")]
        if "active" not in cols:
            c.execute("ALTER TABLE users ADD COLUMN active INTEGER DEFAULT 1")
        if "pending" not in cols:
            c.execute("ALTER TABLE users ADD COLUMN pending INTEGER DEFAULT 0")
        scols = {x[1] for x in c.execute("PRAGMA table_info(shares)").fetchall()}
        if scols and "kind" not in scols:
            c.execute("ALTER TABLE shares ADD COLUMN kind TEXT DEFAULT 'file'")
        if scols and "paper_blob" not in scols:
            c.execute("ALTER TABLE shares ADD COLUMN paper_blob TEXT")
        bcols = {x[1] for x in c.execute("PRAGMA table_info(blobs)").fetchall()}
        if "name" not in bcols:
            c.execute("ALTER TABLE blobs ADD COLUMN name TEXT")
init_db()

def hash_pw(pw: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 240_000)
    return "pbkdf2$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(dk).decode()

def check_pw(pw: str, stored: str) -> bool:
    try:
        _, s, h = stored.split("$")
        return hmac.compare_digest(hash_pw(pw, base64.b64decode(s)).split("$")[2], h)
    except Exception:
        return False

# ---------------- app ----------------
app = FastAPI(title="FDAE 논문 리더", docs_url=None, redoc_url=None)

def log_event(user_id, kind, detail="", req: Request | None = None):
    try:
        ip = (req.headers.get("x-forwarded-for", "").split(",")[0].strip() or (req.client.host if req.client else "")) if req else ""
        with db() as c:
            c.execute("INSERT INTO events(ts,user_id,kind,detail,ip) VALUES(?,?,?,?,?)", (time.time(), user_id, kind, str(detail)[:500], ip))
    except Exception:
        pass

def current_user(req: Request):
    tok = req.cookies.get("pr_session")
    if not tok:
        return None
    with db() as c:
        r = c.execute("SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>? AND COALESCE(u.active,1)=1 AND COALESCE(u.pending,0)=0",
                      (tok, time.time())).fetchone()
    return dict(r) if r else None

def need_user(req: Request):
    u = current_user(req)
    if not u:
        raise HTTPException(401, "로그인이 필요합니다")
    return u

@app.post("/api/login")
async def login(req: Request, resp: Response):
    b = await req.json()
    with db() as c:
        r = c.execute("SELECT * FROM users WHERE username=?", (str(b.get("username", "")).strip(),)).fetchone()
        if not r or not check_pw(str(b.get("password", "")), r["pw"]):
            log_event(r["id"] if r else None, "login_fail", str(b.get("username", ""))[:60], req)
            time.sleep(0.6)
            raise HTTPException(401, "아이디 또는 비밀번호가 맞지 않습니다")
        if r["pending"]:
            raise HTTPException(403, "가입 신청이 관리자 승인을 기다리고 있습니다")
        if not r["active"]:
            raise HTTPException(403, "사용이 중지된 계정입니다. 관리자에게 문의하세요")
        tok = secrets.token_urlsafe(32)
        c.execute("INSERT INTO sessions VALUES(?,?,?)", (tok, r["id"], time.time() + CFG["session_days"] * 86400))
        c.execute("DELETE FROM sessions WHERE expires<?", (time.time(),))
    log_event(r["id"], "login", "", req)
    resp.set_cookie("pr_session", tok, max_age=CFG["session_days"] * 86400, httponly=True, samesite="lax",
                    secure=CFG["cookie_secure"])
    return {"ok": True}

@app.get("/api/signup-config")
async def signup_config():
    return {"mode": CFG["signup_mode"], "needCode": bool(CFG["signup_code"])}

@app.post("/api/signup")
async def signup(req: Request, resp: Response):
    mode = CFG["signup_mode"]
    if mode not in ("approval", "open"):
        raise HTTPException(403, "회원가입이 꺼져 있습니다. 관리자에게 계정을 요청하세요")
    b = await req.json()
    un = str(b.get("username", "")).strip(); pw = str(b.get("password", "")); name = str(b.get("name") or "").strip()[:40]
    if CFG["signup_code"] and not hmac.compare_digest(str(b.get("code", "")).strip(), CFG["signup_code"]):
        time.sleep(0.6)
        raise HTTPException(400, "가입 코드가 맞지 않습니다")
    if not re.fullmatch(r"[A-Za-z0-9_.-]{2,40}", un):
        raise HTTPException(400, "아이디는 영문·숫자·_.- 2~40자로 정해 주세요")
    if len(pw) < 8:
        raise HTTPException(400, "비밀번호는 8자 이상이어야 합니다")
    if not name:
        raise HTTPException(400, "이름을 입력해 주세요")
    uid = uuid.uuid4().hex[:16]
    try:
        with db() as c:
            c.execute("INSERT INTO users(id,username,pw,name,is_admin,created,active,pending) VALUES(?,?,?,?,0,?,?,?)",
                      (uid, un, hash_pw(pw), name, time.time(), 1 if mode == "open" else 0, 0 if mode == "open" else 1))
    except sqlite3.IntegrityError:
        raise HTTPException(400, "이미 있는 아이디입니다")
    log_event(uid, "signup", f"{un} ({name})", req)
    if mode == "open":
        tok = secrets.token_urlsafe(32)
        with db() as c:
            c.execute("INSERT INTO sessions VALUES(?,?,?)", (tok, uid, time.time() + CFG["session_days"] * 86400))
        resp.set_cookie("pr_session", tok, max_age=CFG["session_days"] * 86400, httponly=True, samesite="lax", secure=CFG["cookie_secure"])
        return {"ok": True, "pending": False}
    return {"ok": True, "pending": True}

@app.post("/api/logout")
async def logout(req: Request, resp: Response):
    tok = req.cookies.get("pr_session")
    if tok:
        with db() as c:
            c.execute("DELETE FROM sessions WHERE token=?", (tok,))
    resp.delete_cookie("pr_session")
    return {"ok": True}

@app.post("/api/password")
async def change_pw(req: Request):
    u = need_user(req)
    b = await req.json()
    if not check_pw(str(b.get("old", "")), u["pw"]):
        raise HTTPException(400, "현재 비밀번호가 맞지 않습니다")
    new = str(b.get("new", ""))
    if len(new) < 8:
        raise HTTPException(400, "비밀번호는 8자 이상이어야 합니다")
    with db() as c:
        c.execute("UPDATE users SET pw=? WHERE id=?", (hash_pw(new), u["id"]))
    return {"ok": True}

@app.get("/api/version")
async def version():
    return {"version": APP_VERSION}

@app.get("/api/me")
async def me(req: Request):
    u = need_user(req)
    return {"id": u["id"], "username": u["username"], "name": u["name"] or u["username"], "admin": bool(u["is_admin"]), "version": APP_VERSION,
            "log_content": CFG["log_content"],
            "llm": {"provider": CFG["provider"], "vision": CFG["vision"],
                    "model": CFG["anthropic_model"] if CFG["provider"] == "anthropic" else CFG["openai_model"]}}

# ---------------- documents (프론트의 db.doc / db.collection) ----------------
def own_path(u, path: str) -> str:
    path = path.strip("/")
    pre = f"data/users/{u['id']}/"
    if not path.startswith(pre) or ".." in path:
        raise HTTPException(403, "허용되지 않은 경로")
    return path

@app.get("/api/doc")
async def doc_get(req: Request, path: str):
    u = need_user(req); p = own_path(u, path)
    with db() as c:
        r = c.execute("SELECT body FROM docs WHERE user_id=? AND path=?", (u["id"], p)).fetchone()
    return {"exists": bool(r), "data": json.loads(r["body"]) if r else None}

@app.put("/api/doc")
async def doc_set(req: Request, path: str):
    u = need_user(req); p = own_path(u, path)
    body = await req.body()
    if len(body) > 8 * 1024 * 1024:
        raise HTTPException(413, "문서가 너무 큽니다")
    json.loads(body)
    with db() as c:
        c.execute("INSERT INTO docs VALUES(?,?,?,?,?) ON CONFLICT(user_id,path) DO UPDATE SET body=excluded.body, updated=excluded.updated",
                  (u["id"], p, p.rsplit("/", 1)[0], body.decode(), time.time()))
    return {"ok": True}

@app.delete("/api/doc")
async def doc_del(req: Request, path: str):
    u = need_user(req); p = own_path(u, path)
    with db() as c:
        c.execute("DELETE FROM docs WHERE user_id=? AND (path=? OR path LIKE ?)", (u["id"], p, p + "/%"))
    return {"ok": True}

@app.get("/api/col")
async def col_list(req: Request, path: str):
    u = need_user(req); p = own_path(u, path + "/x").rsplit("/", 1)[0]
    with db() as c:
        rows = c.execute("SELECT path, body FROM docs WHERE user_id=? AND parent=?", (u["id"], p)).fetchall()
    return {"docs": [{"id": r["path"].rsplit("/", 1)[1], "data": json.loads(r["body"])} for r in rows]}

# ---------------- files (PDF·이미지) ----------------
DOC_TYPES = {
    "pdf": "application/pdf",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation", "ppt": "application/vnd.ms-powerpoint",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "doc": "application/msword",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xls": "application/vnd.ms-excel",
    "hwp": "application/x-hwp", "hwpx": "application/haansofthwpx",
    "txt": "text/plain; charset=utf-8", "md": "text/plain; charset=utf-8", "csv": "text/plain; charset=utf-8",
    "zip": "application/zip", "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg",
}

@app.post("/api/blob")
async def blob_up(req: Request, file: UploadFile = File(...)):
    u = need_user(req)
    data = await file.read()
    if len(data) > CFG["max_upload_mb"] * 1024 * 1024:
        raise HTTPException(413, f"{CFG['max_upload_mb']} MB 이하만 올릴 수 있습니다")
    ctype = file.content_type or "application/octet-stream"
    fname = (file.filename or "").replace("\\", "/").split("/")[-1][:200]
    ext = fname.rsplit(".", 1)[-1].lower() if "." in fname else ""
    if not re.match(r"^(application/pdf|image/(png|jpeg|webp|gif))$", ctype):
        # 리뷰 자료(발표자료·문서): 확장자로 허용하고 형식은 서버가 정함
        if ext not in DOC_TYPES:
            raise HTTPException(415, "PDF, 이미지, PPT·Word·Excel·한글, 텍스트, zip 파일만 올릴 수 있습니다")
        ctype = DOC_TYPES[ext]
    bid = uuid.uuid4().hex
    (BLOBS / bid).write_bytes(data)
    log_event(u["id"], "upload", f"{ctype} {len(data)//1024}KB {file.filename or ''}", req)
    with db() as c:
        c.execute("INSERT INTO blobs(id,user_id,ctype,size,created,name) VALUES(?,?,?,?,?,?)", (bid, u["id"], ctype, len(data), time.time(), fname))
    return {"id": bid, "url": f"/_blob/{bid}", "sizeBytes": len(data), "contentType": ctype}

def _blob_row(u, bid):
    if not re.fullmatch(r"[0-9a-f]{32}", bid):
        raise HTTPException(404)
    with db() as c:
        r = c.execute("SELECT * FROM blobs WHERE id=? AND user_id=?", (bid, u["id"])).fetchone()
    if not r:
        raise HTTPException(404)
    return r

@app.get("/_blob/{bid}")
async def blob_get(req: Request, bid: str):
    u = need_user(req); r = _blob_row(u, bid)
    h = {"Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff"}
    inline = re.match(r"^(application/pdf|image/(png|jpeg|webp|gif))$", r["ctype"] or "")
    if req.query_params.get("dl") or not inline:
        name = (r["name"] if "name" in r.keys() else None) or f"file-{bid[:8]}"
        from urllib.parse import quote
        h["Content-Disposition"] = f"attachment; filename=\"download\"; filename*=UTF-8''{quote(name)}"
    return FileResponse(BLOBS / bid, media_type=r["ctype"], headers=h)

@app.delete("/api/blob/{bid}")
async def blob_del(req: Request, bid: str):
    u = need_user(req); _blob_row(u, bid)
    (BLOBS / bid).unlink(missing_ok=True)
    with db() as c:
        c.execute("DELETE FROM blobs WHERE id=?", (bid,))
        c.execute("DELETE FROM shares WHERE blob_id=?", (bid,))
    return {"ok": True}

# ---------------- 팀 공유 자료 (리뷰 PPT·문서) ----------------
def paper_key(title: str) -> str:
    return re.sub(r"[^0-9a-z가-힣]", "", (title or "").lower())[:80]

@app.post("/api/share")
async def share_add(req: Request):
    u = need_user(req); b = await req.json()
    bid = str(b.get("blob_id", ""))
    r = _blob_row(u, bid)  # 내 파일만 공유 가능
    paper = str(b.get("paper", ""))[:300]
    name = str(b.get("name", "") or (r["name"] if "name" in r.keys() else "") or "파일")[:200]
    with db() as c:
        kind = "paper" if b.get("kind") == "paper" else "file"
        old = c.execute("SELECT created FROM shares WHERE blob_id=?", (bid,)).fetchone()
        pb = str(b.get("paper_blob") or "")
        pb = pb if re.fullmatch(r"[0-9a-f]{32}", pb) else (bid if kind == "paper" else None)
        c.execute("INSERT OR REPLACE INTO shares(blob_id,user_id,paper,paper_key,name,size,created,kind,paper_blob) VALUES(?,?,?,?,?,?,?,?,?)",
                  (bid, u["id"], paper, paper_key(paper), name, r["size"], old["created"] if old else time.time(), kind, pb))
    log_event(u["id"], "share", f"{name} · {paper[:60]}", req)
    return {"ok": True}

@app.delete("/api/share/{bid}")
async def share_del(req: Request, bid: str):
    u = need_user(req)
    with db() as c:
        row = c.execute("SELECT user_id FROM shares WHERE blob_id=?", (bid,)).fetchone()
        if not row:
            return {"ok": True}
        if row["user_id"] != u["id"] and not u["is_admin"]:
            raise HTTPException(403, "올린 사람만 공유를 끌 수 있습니다")
        c.execute("DELETE FROM shares WHERE blob_id=?", (bid,))
    return {"ok": True}

@app.get("/api/shared")
async def share_list(req: Request, paper: str = "", kind: str = "file"):
    u = need_user(req)
    q = "SELECT s.*, COALESCE(us.name, us.username) AS who FROM shares s LEFT JOIN users us ON us.id=s.user_id WHERE (?='all' OR COALESCE(s.kind,'file')=?)"
    kk = "all" if kind == "all" else ("paper" if kind == "paper" else "file")
    args: list = [kk, kk]
    if paper:
        q += " AND s.paper_key=?"; args.append(paper_key(paper))
    q += " ORDER BY s.created DESC LIMIT 2000"
    with db() as c:
        rows = c.execute(q, args).fetchall()
    return [{"id": r["blob_id"], "paper": r["paper"], "name": r["name"], "size": r["size"], "t": r["created"] * 1000,
             "who": r["who"] or "알 수 없음", "mine": r["user_id"] == u["id"], "kind": r["kind"] or "file",
             "paper_blob": r["paper_blob"], "key": r["paper_key"]} for r in rows]

@app.get("/_shared/{bid}")
async def share_get(req: Request, bid: str):
    u = need_user(req)
    if not re.fullmatch(r"[0-9a-f]{32}", bid):
        raise HTTPException(404)
    with db() as c:
        s = c.execute("SELECT * FROM shares WHERE blob_id=?", (bid,)).fetchone()
        b = c.execute("SELECT * FROM blobs WHERE id=?", (bid,)).fetchone() if s else None
    if not s or not b or not (BLOBS / bid).exists():
        raise HTTPException(404, "공유가 끝났거나 없는 파일입니다")
    from urllib.parse import quote
    inline = re.match(r"^(application/pdf|image/(png|jpeg|webp|gif))$", b["ctype"] or "") and not req.query_params.get("dl")
    h = {"Cache-Control": "private, max-age=600", "X-Content-Type-Options": "nosniff"}
    if not inline:
        h["Content-Disposition"] = f"attachment; filename=\"download\"; filename*=UTF-8''{quote(s['name'] or 'file')}"
    return FileResponse(BLOBS / bid, media_type=b["ctype"], headers=h)

# ---------------- LLM proxy ----------------
def fit_messages(msgs, limit):
    """입력이 너무 길면 가장 긴 메시지의 가운데를 잘라 모델 문맥 길이에 맞춘다."""
    total = sum(len(m["content"]) for m in msgs)
    while total > limit:
        i = max(range(len(msgs)), key=lambda k: len(msgs[k]["content"]))
        t = msgs[i]["content"]; cut = total - limit + 200
        if len(t) <= cut + 2000:
            break
        keep = (len(t) - cut) // 2
        msgs[i]["content"] = t[:keep] + "\n\n…(길어서 일부 생략)…\n\n" + t[-keep:]
        total = sum(len(m["content"]) for m in msgs)
    return msgs

PAPER_END = "<<PAPER_END>>"

async def stream_openai(msgs, images, meter):
    msgs = [{"role": m["role"], "content": m["content"].replace(PAPER_END, "")} for m in msgs]
    body_msgs = []
    for k, m in enumerate(msgs):
        if images and k == len(msgs) - 1 and m["role"] == "user":
            parts = [{"type": "text", "text": m["content"]}] + [
                {"type": "image_url", "image_url": {"url": f"data:{im['type']};base64,{im['data']}"}} for im in images]
            body_msgs.append({"role": "user", "content": parts})
        else:
            body_msgs.append(m)
    payload = {"model": CFG["openai_model"], "messages": body_msgs, "stream": True,
               "max_tokens": CFG["max_tokens"], "temperature": CFG["temperature"],
               "stream_options": {"include_usage": True}}
    headers = {"Authorization": f"Bearer {CFG['openai_key']}", "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=CFG["timeout"]) as cl:
        async with cl.stream("POST", CFG["openai_base"] + "/chat/completions", json=payload, headers=headers) as r:
            if r.status_code >= 400:
                raise HTTPException(502, f"모델 서버 오류 {r.status_code}: {(await r.aread()).decode()[:300]}")
            async for line in r.aiter_lines():
                if not line.startswith("data:"):
                    continue
                d = line[5:].strip()
                if d == "[DONE]":
                    break
                try:
                    j = json.loads(d)
                    if j.get("usage"):
                        meter["in"] = j["usage"].get("prompt_tokens"); meter["out"] = j["usage"].get("completion_tokens")
                    t = (j.get("choices") or [{}])[0].get("delta", {}).get("content")
                    if t:
                        yield t
                except Exception:
                    continue

async def stream_anthropic(msgs, images, meter):
    if not CFG["anthropic_key"]:
        raise HTTPException(500, "ANTHROPIC_API_KEY가 설정되지 않았습니다")
    out = []
    cached = False
    for k, m in enumerate(msgs):
        text = m["content"]; blocks = []
        if PAPER_END in text and not cached and m["role"] == "user":
            # 논문 본문(앞부분)을 캐시: 같은 논문으로 다시 부르면 입력 처리가 훨씬 빠르고 싸다
            head, tail = text.split(PAPER_END, 1)
            blocks.append({"type": "text", "text": head, "cache_control": {"type": "ephemeral", "ttl": CFG["cache_ttl"]}})
            text = tail.strip() or "."
            cached = True
        else:
            text = text.replace(PAPER_END, "")
        if images and k == len(msgs) - 1 and m["role"] == "user":
            blocks += [{"type": "image", "source": {"type": "base64", "media_type": im["type"], "data": im["data"]}} for im in images]
        if blocks:
            blocks.append({"type": "text", "text": text})
            out.append({"role": m["role"], "content": blocks})
        else:
            out.append({"role": m["role"], "content": text})
    # 최신 Claude 모델은 temperature를 받지 않음 → 보내지 않는다
    payload = {"model": CFG["anthropic_model"], "max_tokens": CFG["max_tokens"], "messages": out, "stream": True}
    headers = {"x-api-key": CFG["anthropic_key"], "anthropic-version": "2023-06-01", "content-type": "application/json"}
    async with httpx.AsyncClient(timeout=CFG["timeout"]) as cl:
        async with cl.stream("POST", "https://api.anthropic.com/v1/messages", json=payload, headers=headers) as r:
            if r.status_code >= 400:
                raise HTTPException(502, f"Claude API 오류 {r.status_code}: {(await r.aread()).decode()[:300]}")
            async for line in r.aiter_lines():
                if not line.startswith("data:"):
                    continue
                try:
                    j = json.loads(line[5:].strip())
                except Exception:
                    continue
                if j.get("type") == "message_start":
                    us = j.get("message", {}).get("usage") or {}
                    meter["cached"] = us.get("cache_read_input_tokens") or 0
                    meter["in"] = (us.get("input_tokens") or 0) + (us.get("cache_creation_input_tokens") or 0) + meter["cached"]
                elif j.get("type") == "message_delta" and j.get("usage"):
                    meter["out"] = j["usage"].get("output_tokens")
                if j.get("type") == "content_block_delta" and j.get("delta", {}).get("type") == "text_delta":
                    yield j["delta"]["text"]
                elif j.get("type") == "error":
                    yield f"\n[오류] {j.get('error', {}).get('message', '')}"

def extract_question(feature, last: str) -> str:
    """프롬프트에서 사람이 실제로 한 질문만 뽑는다(논문 본문은 빼고)."""
    last = last.split(PAPER_END, 1)[-1]
    for key in ("\n질문: ", "\n요청: "):
        if key in last:
            q = last.rsplit(key, 1)[1]
            return q.split("\nJSON만", 1)[0].split("\n\n반드시 JSON", 1)[0].strip()[:4000]
    m = re.search(r"(\d+)/(\d+)쪽 텍스트", last)
    if m:
        return f"{m.group(1)}쪽 번역·해설 생성"
    if '"x":왼쪽%' in last:
        m = re.search(r'"([^"]+)"에 해당하는', last)
        return f"PPT 그림 영역 찾기: {m.group(1) if m else ''}"
    if '"tldr"' in last:
        return "논문 자동 분석(요약·핵심 문장·용어)"
    if '"refs"' in last:
        return "참고문헌 목록 추출"
    if '"slides"' in last:
        m = re.search(r"사용자 요청: (.*)", last)
        return "PPT 장표 구성 추천" + (f" — 요청: {m.group(1)[:300]}" if m and m.group(1).strip() != "없음" else "")
    return last[-500:].strip()

def record_usage(u, feature, paper, meter, in_chars, out_chars, n_img, t0, ok, err, head, question="", answer=""):
    est = 0
    tin, tout = meter.get("in"), meter.get("out")
    if tin is None:
        tin, est = max(1, in_chars // 3), 1
    if tout is None:
        tout, est = max(0, out_chars // 3), 1
    prov = CFG["provider"]; model = CFG["anthropic_model"] if prov == "anthropic" else CFG["openai_model"]
    with db() as c:
        if not CFG["log_content"]:
            question = answer = ""
        c.execute("""INSERT INTO usage(ts,user_id,feature,paper,provider,model,in_tokens,out_tokens,estimated,images,ms,ok,error,prompt_head,question,answer,cached_tokens)
                     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                  (time.time(), u["id"], feature[:40], paper[:200], prov, model, int(tin), int(tout), est, n_img,
                   int((time.time() - t0) * 1000), 1 if ok else 0, (err or "")[:300], "", question[:4000],
                   answer[:CFG["log_answer_chars"]], int(meter.get("cached") or 0)))

@app.post("/api/llm")
async def llm(req: Request):
    u = need_user(req)
    b = await req.json()
    feature = str(b.get("feature") or "기타"); paper = str(b.get("paper") or ""); t0 = time.time(); meter = {}
    msgs = [{"role": m["role"], "content": str(m["content"])} for m in b.get("messages", []) if m.get("role") in ("user", "assistant")]
    if not msgs or msgs[-1]["role"] != "user":
        raise HTTPException(400, "마지막 메시지는 user여야 합니다")
    images = b.get("images") or []
    if images and not CFG["vision"]:
        images = []
        msgs[-1]["content"] += "\n(참고: 이 서버 모델은 이미지를 볼 수 없어 텍스트만으로 답함)"
    msgs = fit_messages(msgs, CFG["max_input_chars"])
    in_chars = sum(len(m["content"]) for m in msgs); head = ""
    question = extract_question(feature, msgs[-1]["content"])
    gen = stream_anthropic(msgs, images, meter) if CFG["provider"] == "anthropic" else stream_openai(msgs, images, meter)
    first = None
    try:
        first = await gen.__anext__()
    except StopAsyncIteration:
        first = ""
    except HTTPException as e:
        record_usage(u, feature, paper, meter, in_chars, 0, len(images), t0, False, str(e.detail), head, question)
        return JSONResponse({"detail": e.detail}, status_code=e.status_code)
    except httpx.HTTPError as e:
        record_usage(u, feature, paper, meter, in_chars, 0, len(images), t0, False, str(e), head, question)
        return JSONResponse({"detail": f"모델 서버에 연결하지 못했습니다: {e}"}, status_code=502)

    async def body():
        out = [first]; ok = True; err = ""
        yield first
        try:
            async for t in gen:
                out.append(t)
                yield t
        except Exception as e:
            ok, err = False, str(e)
            yield f"\n[연결이 끊겼습니다: {e}]"
        finally:
            record_usage(u, feature, paper, meter, in_chars, sum(len(x) for x in out), len(images), t0, ok, err, head, question, "".join(out))
    return StreamingResponse(body(), media_type="text/plain; charset=utf-8", headers={"X-Accel-Buffering": "no", "Cache-Control": "no-cache"})

# ---------------- 사용량 · 관리자 ----------------
def need_admin(req: Request):
    u = need_user(req)
    if not u["is_admin"]:
        raise HTTPException(403, "관리자만 볼 수 있습니다")
    return u

def cost(tin, tout):
    return round((tin or 0) / 1e6 * CFG["price_in"] + (tout or 0) / 1e6 * CFG["price_out"], 4)

def usage_where(frm, to, user):
    w, a = ["ts>=?", "ts<?"], [frm, to]
    if user:
        w.append("user_id=?"); a.append(user)
    return " AND ".join(w), a

def range_args(frm: str | None, to: str | None):
    import datetime as dt
    f = dt.datetime.fromisoformat(frm).timestamp() if frm else time.time() - 30 * 86400
    t = (dt.datetime.fromisoformat(to) + dt.timedelta(days=1)).timestamp() if to else time.time() + 60
    return f, t

@app.get("/api/usage/me")
async def my_usage(req: Request):
    import datetime as dt
    u = need_user(req)
    now = dt.datetime.now()
    t_today = dt.datetime(now.year, now.month, now.day).timestamp()
    t_month = dt.datetime(now.year, now.month, 1).timestamp()
    def agg(c, since):
        r = c.execute("SELECT COUNT(*) n, COALESCE(SUM(in_tokens),0) i, COALESCE(SUM(out_tokens),0) o, COALESCE(SUM(cached_tokens),0) k FROM usage WHERE user_id=? AND ts>=?", (u["id"], since)).fetchone()
        return {"calls": r["n"], "in": r["i"], "out": r["o"], "total": r["i"] + r["o"], "cached": r["k"], "cost": cost(r["i"], r["o"])}
    with db() as c:
        out = {"today": agg(c, t_today), "month": agg(c, t_month), "all": agg(c, 0)}
        by = c.execute("SELECT feature, COUNT(*) n, COALESCE(SUM(in_tokens),0)+COALESCE(SUM(out_tokens),0) t FROM usage WHERE user_id=? GROUP BY feature ORDER BY t DESC", (u["id"],)).fetchall()
    out["by_feature"] = [dict(r) for r in by]
    return out

@app.get("/api/admin/usage")
async def admin_usage(req: Request, frm: str | None = None, to: str | None = None, user: str | None = None, limit: int = 300, q: str | None = None):
    need_admin(req); f, t = range_args(frm, to); w, a = usage_where(f, t, user)
    wq, aq = (w + " AND (question LIKE ? OR answer LIKE ? OR paper LIKE ?)", a + [f"%{q}%"] * 3) if q else (w, a)
    with db() as c:
        per_user = c.execute(f"""SELECT u.id, u.username, u.name, COUNT(g.id) n, SUM(g.in_tokens) i, SUM(g.out_tokens) o, MAX(g.ts) last,
                 SUM(CASE WHEN g.ok=0 THEN 1 ELSE 0 END) errors
                 FROM users u LEFT JOIN usage g ON g.user_id=u.id AND {w.replace('ts','g.ts').replace('user_id','g.user_id')}
                 GROUP BY u.id ORDER BY n DESC""", a).fetchall()
        alltime = {r["user_id"]: r["t"] for r in c.execute("SELECT user_id, COALESCE(SUM(in_tokens),0)+COALESCE(SUM(out_tokens),0) t FROM usage GROUP BY user_id")}
        FQ = "SELECT feature, COUNT(*) n, COALESCE(SUM(in_tokens),0) i, COALESCE(SUM(out_tokens),0) o, COALESCE(SUM(cached_tokens),0) cached, COUNT(DISTINCT user_id) users FROM usage WHERE {} GROUP BY feature ORDER BY (COALESCE(SUM(in_tokens),0)+COALESCE(SUM(out_tokens),0)) DESC"
        by_feature = c.execute(FQ.format(w), a).fetchall()
        by_feature_all = c.execute(FQ.format("1=1")).fetchall()
        daily = c.execute(f"SELECT date(ts,'unixepoch','localtime') d, COUNT(*) n, SUM(in_tokens) i, SUM(out_tokens) o FROM usage WHERE {w} GROUP BY d ORDER BY d", a).fetchall()
        recent = c.execute(f"""SELECT g.*, u.username FROM usage g JOIN users u ON u.id=g.user_id WHERE {wq.replace('ts','g.ts').replace('user_id','g.user_id').replace('question','g.question').replace('answer','g.answer').replace('paper','g.paper')}
                 ORDER BY g.ts DESC LIMIT ?""", aq + [min(limit, 2000)]).fetchall()
        events = c.execute(f"""SELECT e.*, u.username FROM events e LEFT JOIN users u ON u.id=e.user_id WHERE e.ts>=? AND e.ts<? {"AND e.user_id=?" if user else ""}
                 ORDER BY e.ts DESC LIMIT 300""", [f, t] + ([user] if user else [])).fetchall()
    return {"price": {"in": CFG["price_in"], "out": CFG["price_out"]}, "log_content": CFG["log_content"],
            "llm": {"provider": CFG["provider"], "model": CFG["anthropic_model"] if CFG["provider"] == "anthropic" else CFG["openai_model"]},
            "per_user": [dict(r) | {"cost": cost(r["i"], r["o"]), "all_total": alltime.get(r["id"], 0)} for r in per_user],
            "by_feature": [dict(r) | {"cost": cost(r["i"], r["o"])} for r in by_feature],
            "by_feature_all": [dict(r) | {"cost": cost(r["i"], r["o"])} for r in by_feature_all],
            "daily": [dict(r) for r in daily],
            "recent": [{k: r[k] for k in r.keys() if k not in ("prompt_head", "answer")} | {"has_answer": bool(r["answer"]), "cost": cost(r["in_tokens"], r["out_tokens"])} for r in recent],
            "events": [dict(r) for r in events]}

@app.get("/api/admin/usage/{rid}")
async def admin_usage_one(req: Request, rid: int):
    need_admin(req)
    with db() as c:
        r = c.execute("SELECT g.*, u.username, u.name FROM usage g JOIN users u ON u.id=g.user_id WHERE g.id=?", (rid,)).fetchone()
    if not r:
        raise HTTPException(404)
    return {k: r[k] for k in r.keys() if k != "prompt_head"}

@app.get("/api/admin/usage.csv")
async def admin_csv(req: Request, frm: str | None = None, to: str | None = None, user: str | None = None):
    import csv, io, datetime as dt
    need_admin(req); f, t = range_args(frm, to); w, a = usage_where(f, t, user)
    with db() as c:
        rows = c.execute(f"SELECT g.*, u.username FROM usage g JOIN users u ON u.id=g.user_id WHERE {w.replace('ts','g.ts').replace('user_id','g.user_id')} ORDER BY g.ts", a).fetchall()
    buf = io.StringIO(); wr = csv.writer(buf)
    wr.writerow(["시각", "아이디", "기능", "논문", "질문", "답변", "제공자", "모델", "입력토큰", "출력토큰", "추정치", "이미지", "소요ms", "성공", "오류", "추정비용USD"])
    for r in rows:
        wr.writerow([dt.datetime.fromtimestamp(r["ts"]).strftime("%Y-%m-%d %H:%M:%S"), r["username"], r["feature"], r["paper"], r["question"] or "", r["answer"] or "", r["provider"], r["model"],
                     r["in_tokens"], r["out_tokens"], r["estimated"], r["images"], r["ms"], r["ok"], r["error"], cost(r["in_tokens"], r["out_tokens"])])
    return Response("\ufeff" + buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": "attachment; filename=usage.csv"})

@app.get("/api/admin/users")
async def admin_users(req: Request):
    need_admin(req)
    with db() as c:
        rows = c.execute("SELECT id, username, name, is_admin, COALESCE(active,1) active, COALESCE(pending,0) pending, created FROM users ORDER BY pending DESC, created").fetchall()
    return [dict(r) for r in rows]

@app.post("/api/admin/users")
async def admin_add_user(req: Request):
    a = need_admin(req); b = await req.json()
    un = str(b.get("username", "")).strip(); pw = str(b.get("password", ""))
    if not re.fullmatch(r"[A-Za-z0-9_.-]{2,40}", un):
        raise HTTPException(400, "아이디는 영문·숫자·_.- 2~40자")
    if len(pw) < 8:
        raise HTTPException(400, "비밀번호는 8자 이상")
    try:
        with db() as c:
            c.execute("INSERT INTO users(id,username,pw,name,is_admin,created,active,pending) VALUES(?,?,?,?,?,?,1,0)",
                      (uuid.uuid4().hex[:16], un, hash_pw(pw), str(b.get("name") or un)[:40], 1 if b.get("admin") else 0, time.time()))
    except sqlite3.IntegrityError:
        raise HTTPException(400, "이미 있는 아이디입니다")
    log_event(a["id"], "admin_add_user", un, req)
    return {"ok": True}

@app.post("/api/admin/users/{uid}")
async def admin_update_user(req: Request, uid: str):
    a = need_admin(req); b = await req.json()
    with db() as c:
        if b.get("approve"):
            c.execute("UPDATE users SET pending=0, active=1 WHERE id=?", (uid,))
        if b.get("reject"):
            c.execute("DELETE FROM users WHERE id=? AND pending=1", (uid,))
        if "password" in b:
            if len(str(b["password"])) < 8:
                raise HTTPException(400, "비밀번호는 8자 이상")
            c.execute("UPDATE users SET pw=? WHERE id=?", (hash_pw(str(b["password"])), uid))
            c.execute("DELETE FROM sessions WHERE user_id=?", (uid,))
        if "active" in b:
            if uid == a["id"] and not b["active"]:
                raise HTTPException(400, "자기 계정은 끌 수 없습니다")
            c.execute("UPDATE users SET active=? WHERE id=?", (1 if b["active"] else 0, uid))
            if not b["active"]:
                c.execute("DELETE FROM sessions WHERE user_id=?", (uid,))
        if "admin" in b and uid != a["id"]:
            c.execute("UPDATE users SET is_admin=? WHERE id=?", (1 if b["admin"] else 0, uid))
    log_event(a["id"], "admin_update_user", f"{uid} {list(b.keys())}", req)
    return {"ok": True}

# ---------------- static ----------------
@app.get("/healthz")
async def health():
    return {"ok": True}

app.mount("/", StaticFiles(directory=WEB, html=True), name="web")
