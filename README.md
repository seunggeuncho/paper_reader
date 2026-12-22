# FDAE 논문 리더 — 회사 서버 설치 안내

논문 PDF를 올려 원문 옆에서 번역·해설을 보고, 드래그·캡처로 AI에게 묻고, 하이라이트·메모를 남기고,
팀 템플릿으로 리뷰 PPT까지 만드는 웹 앱입니다. 팀원마다 아이디로 로그인하고, 기록과 AI 사용량이 계정별로 남습니다.

```
paper-reader-server/
├─ app/main.py        서버(로그인·기록·파일·AI 연결·사용량)
├─ app/admin.py       관리자 명령(계정 만들기 등)
├─ web/               앱 화면(그대로 서비스됨) · web/admin.html 관리자 페이지
├─ .env.example       설정 예시 → .env 로 복사해서 수정
├─ Dockerfile, docker-compose.yml
└─ data/              DB(app.db)와 올린 PDF 저장 위치 ← 백업 대상
```

## 1. 실행 (Docker, 권장)

```bash
cp .env.example .env          # 열어서 AI 서버 주소 등 수정
docker compose up -d --build
docker compose exec paper-reader python -m app.admin add admin --name 관리자 --admin   # 첫 관리자 계정
```

브라우저에서 `http://서버주소:8080` 접속 → 로그인.
관리자 페이지: 오른쪽 위 내 이름 → **관리자 페이지** (또는 `/admin.html`)

### Docker 없이

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
set -a; . ./.env; set +a
python -m app.admin add admin --admin
uvicorn app.main:app --host 0.0.0.0 --port 8080
```

## 2. AI 모델 설정 (.env)

**회사 모델 서버(Qwen 등)** — OpenAI 호환 API면 됩니다(vLLM, Ollama, LM Studio 등).

```
LLM_PROVIDER=openai
OPENAI_BASE_URL=http://gpu-server:8000/v1
OPENAI_MODEL=Qwen/Qwen2.5-VL-7B-Instruct
LLM_VISION=true            # 이미지 입력 되는 모델(VL)이면 true
LLM_MAX_INPUT_CHARS=60000  # 32K 토큰 모델 기준. 문맥이 더 길면 늘리세요
```

vLLM 실행 예: `vllm serve Qwen/Qwen2.5-VL-7B-Instruct --max-model-len 32768 --port 8000`

**Claude API로 바꾸기** — 아래만 바꾸고 `docker compose up -d` 하면 됩니다.

```
LLM_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...      # console.anthropic.com 에서 발급 (Max 구독과 별개, 사용량만큼 과금)
ANTHROPIC_MODEL=claude-sonnet-5-5
LLM_MAX_INPUT_CHARS=300000
PRICE_IN_PER_MTOK=...             # 관리자 페이지 비용 추정용 단가(USD/100만 토큰)
PRICE_OUT_PER_MTOK=...
```

**속도·비용: 캐시** — Claude API에서는 논문 본문을 캐시해 두 번째 질문부터 빠르고 싸게 처리합니다.
캐시는 마지막 사용 후 `LLM_CACHE_TTL`(기본 `1h`, 또는 `5m`) 동안 유지됩니다.
회사 모델(vLLM)은 `vllm serve ... --enable-prefix-caching`으로 같은 효과를 낼 수 있습니다.

참고
- 작은 로컬 모델은 JSON 형식 답(요약 분석·PPT 추천)을 가끔 틀리게 낼 수 있습니다. 그럴 땐 '다시 하기'를 누르거나 더 큰 모델을 쓰세요.
- '웹에서 찾기'(관련 연구·참고문헌)는 서버판에서는 웹 검색 없이 모델 지식으로만 답합니다.

## 3. 계정 관리

**회원가입**: 로그인 화면의 '회원가입' 탭에서 아이디·이름·비밀번호로 가입을 신청합니다.
기본값(`SIGNUP_MODE=approval`)에서는 관리자가 **관리자 페이지 → 가입 승인 대기**에서 '승인'을 눌러야 로그인할 수 있습니다.
승인 대기자가 있으면 관리자 화면 오른쪽 위 내 이름 옆에 숫자가 뜨고, 관리자 페이지 맨 위에 알림이 나옵니다.
`SIGNUP_CODE`를 정하면 그 코드를 아는 사람만 신청할 수 있습니다.

- 관리자 페이지 **계정 관리**에서 만들기 · 비밀번호 초기화 · 끄기/켜기 · 관리자 지정
- 명령으로도 가능: `python -m app.admin add kim --name 김연구` / `passwd kim` / `disable kim` / `list`
- 사용자는 내 이름 메뉴에서 비밀번호를 바꿀 수 있습니다.

## 4. 사용량 기록

AI를 부를 때마다 **누가 · 언제 · 어떤 기능(번역·질문·PPT 등) · 어떤 논문 · 입력/출력 토큰 · 소요 시간 · 성공 여부**가 기록됩니다.
로그인·로그인 실패·파일 업로드·계정 변경도 기록됩니다.
**질문과 답변 내용**도 함께 저장되어 관리자 페이지에서 열람·검색·CSV로 내려받을 수 있습니다(`LOG_CONTENT=true`, 기본값).
논문 본문 전체는 저장하지 않고, 사람이 입력한 질문(또는 '3쪽 번역·해설 생성' 같은 작업 이름)과 AI 답변만 남깁니다.
팀원에게는 로그인 화면과 내 계정 메뉴에 '질문·답변이 기록되며 관리자가 볼 수 있다'는 안내가 표시됩니다. 끄려면 `LOG_CONTENT=false`.

저장 위치: 모두 `data/app.db`(SQLite 파일 하나)의 `usage` 표입니다. 별도 DB 서버는 필요 없습니다.
직접 조회 예: `sqlite3 data/app.db "SELECT datetime(ts,'unixepoch','localtime'), feature, question FROM usage ORDER BY ts DESC LIMIT 20"`

- 관리자 페이지: 기간·사용자별 합계, 기능별·날짜별 그래프, 최근 호출, 활동 기록, **CSV 내려받기**
- 사용자 본인: 내 이름 메뉴 → 최근 30일 내 사용량
- 모델 서버가 토큰 수를 주지 않으면 글자 수로 추정하고 ≈ 표시가 붙습니다.

## 5. 바탕화면 앱으로 설치 (PWA)

크롬·엣지에서 접속하면 헤더에 **앱으로 설치** 버튼(또는 주소창 오른쪽 설치 아이콘)이 생깁니다.
누르면 별도 창·아이콘으로 실행되고 시작 메뉴·바탕화면에 바로가기가 생깁니다.

⚠ 브라우저 정책상 **HTTPS 주소(또는 localhost)에서만** 설치 버튼이 나옵니다.
사내 도메인에 인증서를 붙여 nginx 등으로 프록시하세요(아래 예시). 이때 `.env`의 `COOKIE_SECURE=true`.
HTTPS가 당장 어렵다면 크롬 메뉴 → 저장, 공유 및 전송 → **바로가기 만들기 → '창으로 열기' 체크**로도 비슷하게 쓸 수 있습니다.

```nginx
server {
  listen 443 ssl; server_name paper.example.co.kr;
  ssl_certificate /etc/ssl/paper.crt; ssl_certificate_key /etc/ssl/paper.key;
  client_max_body_size 80m;
  location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
    proxy_buffering off; proxy_read_timeout 600s;   # AI 답변 실시간 출력용
  }
}
```

## 6. 백업 · 업데이트

- 백업: `data/` 폴더 전체(app.db + blobs/)를 복사하면 됩니다.
- 업데이트: 새 버전의 `app/`, `web/`을 덮어쓰고 `docker compose up -d --build`. `data/`는 그대로 둡니다.

## 7. PPT 내보내기

팀 논문 리뷰 템플릿(KETI 표지·남색 제목 바·❖/•/▪ 글머리)으로 .pptx를 만듭니다.
나눔스퀘어 글꼴이 설치된 PC에서 열어야 템플릿 모양 그대로 보입니다.
