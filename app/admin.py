"""관리자 명령: 계정 만들기·비밀번호 바꾸기·목록

  python -m app.admin add <아이디> [--name 이름] [--admin]
  python -m app.admin passwd <아이디>
  python -m app.admin list
  python -m app.admin disable <아이디> / enable <아이디>
"""
import argparse, getpass, sys, time, uuid
from app.main import db, hash_pw

def main():
    p = argparse.ArgumentParser(prog="python -m app.admin")
    sp = p.add_subparsers(dest="cmd", required=True)
    a = sp.add_parser("add"); a.add_argument("username"); a.add_argument("--name"); a.add_argument("--admin", action="store_true"); a.add_argument("--password")
    w = sp.add_parser("passwd"); w.add_argument("username"); w.add_argument("--password")
    sp.add_parser("list")
    d = sp.add_parser("disable"); d.add_argument("username")
    e = sp.add_parser("enable"); e.add_argument("username")
    x = p.parse_args()

    def ask_pw(given):
        pw = given or getpass.getpass("비밀번호(8자 이상): ")
        if len(pw) < 8:
            sys.exit("비밀번호는 8자 이상이어야 합니다")
        return pw

    with db() as c:
        if x.cmd == "add":
            if c.execute("SELECT 1 FROM users WHERE username=?", (x.username,)).fetchone():
                sys.exit("이미 있는 아이디입니다")
            c.execute("INSERT INTO users(id,username,pw,name,is_admin,created,active,pending) VALUES(?,?,?,?,?,?,1,0)",
                      (uuid.uuid4().hex[:16], x.username, hash_pw(ask_pw(x.password)), x.name or x.username, 1 if x.admin else 0, time.time()))
            print(f"만들었습니다: {x.username}{' (관리자)' if x.admin else ''}")
        elif x.cmd == "passwd":
            n = c.execute("UPDATE users SET pw=? WHERE username=?", (hash_pw(ask_pw(x.password)), x.username)).rowcount
            print("바꿨습니다" if n else "없는 아이디입니다")
        elif x.cmd in ("disable", "enable"):
            n = c.execute("UPDATE users SET active=? WHERE username=?", (1 if x.cmd == "enable" else 0, x.username)).rowcount
            print("완료" if n else "없는 아이디입니다")
        else:
            for r in c.execute("SELECT username,name,is_admin,COALESCE(active,1) a FROM users ORDER BY created"):
                print(f"{r['username']:<20} {r['name'] or '':<16} {'관리자' if r['is_admin'] else '':<4} {'' if r['a'] else '(꺼짐)'}")

if __name__ == "__main__":
    main()
