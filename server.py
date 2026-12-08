"""
Crumble pitch backend: serves the site, stores orders in SQLite, and runs the
staff-only kitchen board API (PIN login + live updates over Server-Sent Events).

Python standard library only, nothing to install.

    python server.py                 # http://localhost:5191, PIN 1234
    set CRUMBLE_PIN=4821 & python server.py
    python server.py --port 8080 --host 127.0.0.1

Endpoints
  POST  /api/orders                    place an order (public, priced on the server)
  GET   /api/orders/<code>             order status for the customer (public, no personal data)
  POST  /api/staff/login               {pin} -> session cookie
  POST  /api/staff/logout
  GET   /api/staff/me                  is this browser signed in?
  GET   /api/staff/orders              every order (staff)
  PATCH /api/staff/orders/<code>       {status} move a card along (staff)
  POST  /api/staff/reset-demo          wipe and reseed the demo orders (staff)
  GET   /api/staff/stream              live "update" events (staff, SSE)
"""
import argparse
import hmac
import json
import os
import secrets
import sqlite3
import threading
import time
from datetime import date, datetime, timedelta
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "data" / "crumble.db"
PIN = os.environ.get("CRUMBLE_PIN", "1234")
SESSION_HOURS = 12
MAX_BODY = 16 * 1024

# ---- catalogue (keep in step with js/data.js) ----
PRICES = {4: 1950, 8: 3750}
FLAVOURS = {"salted-caramel", "classic", "double-chocolate", "walnut", "hazelnut",
            "peanut-butter", "lotus-lava", "midnight", "kunafa", "smores"}
CARDS = {"none": ("", 0), "happy-birthday": ("Happy Birthday.", 50), "hearts": ("Hearts", 50),
         "just-for-you": ("Just For You", 50), "congrats": ("Congrats!", 50), "custom": ("Custom Message", 50)}
SLOTS = {"12–3 PM": 15, "3–6 PM": 18, "6–9 PM": 21, "9–11:30 PM": 23.5}
MODES = {"local", "pickup", "nationwide"}
PAYS = {"card": "Card", "bank": "Bank transfer"}
FLOW = {"new": "baking", "baking": "packed", "packed": "dispatched"}
STATUSES = {"new", "baking", "packed", "dispatched"}

# files under ROOT the web server must never hand out
PRIVATE_PREFIXES = ("/data", "/server.py", "/.claude", "/__pycache__")
PRIVATE_SUFFIXES = (".md", ".py", ".db", ".db-journal", ".db-wal")

# ---------------------------------------------------------------- database
_db_lock = threading.Lock()


def db():
    con = sqlite3.connect(DB_PATH, timeout=10)
    con.row_factory = sqlite3.Row
    return con


def init_db():
    DB_PATH.parent.mkdir(exist_ok=True)
    with db() as con:
        con.executescript("""
        CREATE TABLE IF NOT EXISTS orders (
          code TEXT PRIMARY KEY,
          name TEXT NOT NULL, phone TEXT NOT NULL, address TEXT,
          mode TEXT NOT NULL, deliver_date TEXT, slot TEXT, city TEXT,
          size INTEGER NOT NULL, items TEXT NOT NULL,
          gift INTEGER NOT NULL DEFAULT 0, card TEXT, msg TEXT,
          pay TEXT NOT NULL, total INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'new',
          created INTEGER NOT NULL, updated INTEGER NOT NULL,
          demo INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS counters (k TEXT PRIMARY KEY, v INTEGER NOT NULL);
        """)
        if not con.execute("SELECT 1 FROM orders LIMIT 1").fetchone():
            seed(con)


def seed(con):
    now = int(time.time() * 1000)
    h = 3600 * 1000
    today = date.today().isoformat()
    demo = [
        ("CR-1481", "Ayesha K.", "local", 8, ["classic", "classic", "lotus-lava", "lotus-lava", "kunafa", "kunafa", "midnight", "midnight"], "baking", 3, "happy-birthday", "6–9 PM", None),
        ("CR-1482", "Hamza R.", "nationwide", 4, ["salted-caramel", "salted-caramel", "double-chocolate", "smores"], "new", 2.2, "none", None, "Lahore"),
        ("CR-1483", "Dignos (corporate)", "nationwide", 8, ["classic", "walnut", "hazelnut", "double-chocolate"] * 2, "packed", 5, "congrats", None, "Karachi"),
        ("CR-1484", "Fatima S.", "pickup", 4, ["peanut-butter", "midnight", "lotus-lava", "kunafa"], "new", 1.1, "hearts", "9–11:30 PM", None),
        ("CR-1485", "Bilal A.", "local", 4, ["classic"] * 4, "dispatched", 7, "none", "3–6 PM", None),
    ]
    for code, name, mode, size, items, status, ago, card, slot, city in demo:
        cname, cprice = CARDS[card]
        t = int(now - ago * h)
        con.execute(
            "INSERT INTO orders VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)",
            (code, name, "03xx-xxxxxxx", "Demo address" if mode == "local" else None, mode,
             today if slot else None, slot, city, size, json.dumps(items), int(card != "none"),
             cname or None, None, "Bank transfer" if mode == "nationwide" else "Card",
             PRICES[size] + cprice, status, t, t))
    con.execute("INSERT OR REPLACE INTO counters VALUES ('order', 1485)")


def next_code(con):
    con.execute("INSERT OR IGNORE INTO counters VALUES ('order', 1485)")
    con.execute("UPDATE counters SET v = v + 1 WHERE k = 'order'")
    return "CR-%d" % con.execute("SELECT v FROM counters WHERE k='order'").fetchone()[0]


def when_label(r):
    if r["mode"] == "nationwide":
        return r["city"] or ""
    d = date.fromisoformat(r["deliver_date"]) if r["deliver_date"] else date.today()
    delta = (d - date.today()).days
    day = "Today" if delta == 0 else "Tomorrow" if delta == 1 else "Yesterday" if delta == -1 else d.strftime("%a %d %b")
    return f"{day} · {r['slot']}"


def to_json(r, staff=True):
    if not staff:
        return {"code": r["code"], "status": r["status"], "name": r["name"].split(" ")[0]}
    return {
        "code": r["code"], "name": r["name"], "phone": r["phone"], "address": r["address"],
        "mode": r["mode"], "when": when_label(r), "deliverDate": r["deliver_date"], "slot": r["slot"], "city": r["city"],
        "size": r["size"], "items": json.loads(r["items"]), "gift": bool(r["gift"]), "card": r["card"], "msg": r["msg"],
        "pay": r["pay"], "total": r["total"], "status": r["status"], "created": r["created"], "demo": bool(r["demo"]),
    }

# ---------------------------------------------------------------- live updates
_change = threading.Condition()
_version = 0


def bump():
    global _version
    with _change:
        _version += 1
        _change.notify_all()

# ---------------------------------------------------------------- login throttle
_fails = {}


def throttled(ip):
    now = time.time()
    recent = [t for t in _fails.get(ip, []) if now - t < 60]
    _fails[ip] = recent
    return len(recent) >= 5


class ApiError(Exception):
    def __init__(self, status, msg):
        super().__init__(msg)
        self.status, self.msg = status, msg


def clean(v, maxlen, field, required=True):
    v = str(v or "").strip()
    if required and not v:
        raise ApiError(400, f"{field} is required")
    if len(v) > maxlen:
        raise ApiError(400, f"{field} is too long")
    return v


def build_order(b):
    size = b.get("size")
    if size not in PRICES:
        raise ApiError(400, "Box must be 4 or 8")
    items = b.get("items")
    if not isinstance(items, list) or len(items) != size or any(i not in FLAVOURS for i in items):
        raise ApiError(400, "Box contents are not valid")
    mode = b.get("mode")
    if mode not in MODES:
        raise ApiError(400, "Choose delivery, pickup or nationwide")
    name = clean(b.get("name"), 60, "Name")
    phone = clean(b.get("phone"), 20, "WhatsApp number")
    if sum(c.isdigit() for c in phone) < 10:
        raise ApiError(400, "WhatsApp number looks too short")
    address = clean(b.get("address"), 240, "Address", required=(mode == "local"))
    deliver_date = slot = city = None
    if mode == "nationwide":
        city = clean(b.get("city"), 40, "City")
    else:
        day = b.get("day")
        slot = b.get("slot")
        if not isinstance(day, int) or not 0 <= day <= 4:
            raise ApiError(400, "Pick a day")
        if slot not in SLOTS:
            raise ApiError(400, "Pick a time window")
        if day == 0 and datetime.now().hour + 1 >= SLOTS[slot]:
            raise ApiError(400, "That window has passed, pick a later one")
        deliver_date = (date.today() + timedelta(days=day)).isoformat()
    card_id = b.get("card", "none")
    if card_id not in CARDS:
        raise ApiError(400, "Unknown card")
    card_name, card_price = CARDS[card_id]
    msg = clean(b.get("msg"), 50, "Card message", required=False) if card_id != "none" else ""
    pay = PAYS.get(b.get("pay"))
    if not pay:
        raise ApiError(400, "Choose a payment method")
    return dict(name=name, phone=phone, address=address or None, mode=mode, deliver_date=deliver_date,
                slot=slot, city=city, size=size, items=json.dumps(items), gift=int(bool(b.get("gift"))),
                card=card_name or None, msg=msg or None, pay=pay, total=PRICES[size] + card_price)

# ---------------------------------------------------------------- HTTP


class Handler(SimpleHTTPRequestHandler):
    server_version = "Crumble/1.0"

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def log_message(self, fmt, *args):
        if "/api/" in self.path:
            super().log_message(fmt, *args)

    # ----- helpers
    def send_json(self, status, data, headers=None):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_BODY:
            raise ApiError(413, "Request too large")
        try:
            return json.loads(self.rfile.read(n) or b"{}")
        except ValueError:
            raise ApiError(400, "Bad JSON")

    def session_token(self):
        c = SimpleCookie(self.headers.get("Cookie", ""))
        return c["crumble_staff"].value if "crumble_staff" in c else None

    def is_staff(self):
        tok = self.session_token()
        if not tok:
            return False
        with db() as con:
            r = con.execute("SELECT expires FROM sessions WHERE token=?", (tok,)).fetchone()
        return bool(r and r["expires"] > time.time())

    def need_staff(self):
        if not self.is_staff():
            raise ApiError(401, "Staff sign-in needed")

    # ----- static files: hide private ones, never cache (it's a prototype being edited)
    def end_headers(self):
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self):
        path = self.path.split("?")[0]
        if path.startswith("/api/"):
            return self.api("GET", path)
        low = path.lower()
        if low.startswith(PRIVATE_PREFIXES) or low.endswith(PRIVATE_SUFFIXES):
            return self.send_error(404)
        if path in ("/kitchen", "/kitchen/"):
            self.path = "/kitchen.html"
        return super().do_GET()

    def do_HEAD(self):
        low = self.path.split("?")[0].lower()
        if low.startswith(PRIVATE_PREFIXES) or low.endswith(PRIVATE_SUFFIXES) or low.startswith("/api/"):
            return self.send_error(404)
        return super().do_HEAD()

    def do_POST(self):
        self.api("POST", self.path.split("?")[0])

    def do_PATCH(self):
        self.api("PATCH", self.path.split("?")[0])

    # ----- API
    def api(self, method, path):
        try:
            route = (method, path)
            if route == ("POST", "/api/orders"):
                return self.place_order()
            if method == "GET" and path.startswith("/api/orders/"):
                return self.order_status(path.rsplit("/", 1)[1])
            if route == ("POST", "/api/staff/login"):
                return self.login()
            if route == ("POST", "/api/staff/logout"):
                return self.logout()
            if route == ("GET", "/api/staff/me"):
                return self.send_json(200, {"staff": self.is_staff()})
            if route == ("GET", "/api/staff/orders"):
                self.need_staff()
                with db() as con:
                    rows = con.execute("SELECT * FROM orders ORDER BY created DESC").fetchall()
                return self.send_json(200, [to_json(r) for r in rows])
            if method == "PATCH" and path.startswith("/api/staff/orders/"):
                self.need_staff()
                return self.move(path.rsplit("/", 1)[1])
            if route == ("POST", "/api/staff/reset-demo"):
                self.need_staff()
                with _db_lock, db() as con:
                    con.execute("DELETE FROM orders")
                    seed(con)
                bump()
                return self.send_json(200, {"ok": True})
            if route == ("GET", "/api/staff/stream"):
                self.need_staff()
                return self.stream()
            raise ApiError(404, "Not found")
        except ApiError as e:
            self.send_json(e.status, {"error": e.msg})
        except (BrokenPipeError, ConnectionResetError):
            pass

    def place_order(self):
        o = self.body()
        fields = build_order(o)
        now = int(time.time() * 1000)
        with _db_lock, db() as con:
            code = next_code(con)
            con.execute(
                """INSERT INTO orders (code,name,phone,address,mode,deliver_date,slot,city,size,items,gift,card,msg,pay,total,status,created,updated)
                   VALUES (:code,:name,:phone,:address,:mode,:deliver_date,:slot,:city,:size,:items,:gift,:card,:msg,:pay,:total,'new',:t,:t)""",
                dict(fields, code=code, t=now))
            r = con.execute("SELECT * FROM orders WHERE code=?", (code,)).fetchone()
        bump()
        self.send_json(201, to_json(r))

    def order_status(self, code):
        with db() as con:
            r = con.execute("SELECT * FROM orders WHERE code=?", (code.upper(),)).fetchone()
        if not r:
            raise ApiError(404, "No order with that code")
        self.send_json(200, to_json(r, staff=False))

    def move(self, code):
        to = self.body().get("status")
        if to not in STATUSES:
            raise ApiError(400, "Unknown status")
        with _db_lock, db() as con:
            r = con.execute("SELECT status FROM orders WHERE code=?", (code,)).fetchone()
            if not r:
                raise ApiError(404, "No order with that code")
            if FLOW.get(r["status"]) != to:
                raise ApiError(409, f"{code} is already {r['status']}")
            con.execute("UPDATE orders SET status=?, updated=? WHERE code=?", (to, int(time.time() * 1000), code))
        bump()
        self.send_json(200, {"ok": True})

    def login(self):
        ip = self.client_address[0]
        if throttled(ip):
            raise ApiError(429, "Too many tries. Wait a minute.")
        pin = str(self.body().get("pin", ""))
        if not hmac.compare_digest(pin.encode(), PIN.encode()):
            _fails.setdefault(ip, []).append(time.time())
            raise ApiError(401, "Wrong PIN")
        tok = secrets.token_urlsafe(32)
        with db() as con:
            con.execute("DELETE FROM sessions WHERE expires < ?", (time.time(),))
            con.execute("INSERT INTO sessions VALUES (?,?)", (tok, int(time.time() + SESSION_HOURS * 3600)))
        cookie = f"crumble_staff={tok}; Path=/; HttpOnly; SameSite=Strict; Max-Age={SESSION_HOURS * 3600}"
        self.send_json(200, {"ok": True}, {"Set-Cookie": cookie})

    def logout(self):
        tok = self.session_token()
        if tok:
            with db() as con:
                con.execute("DELETE FROM sessions WHERE token=?", (tok,))
        self.send_json(200, {"ok": True}, {"Set-Cookie": "crumble_staff=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"})

    def stream(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "keep-alive")
        self.end_headers()
        seen = _version
        self.wfile.write(b"retry: 2000\n\n")
        self.wfile.flush()
        while True:
            with _change:
                _change.wait_for(lambda: _version != seen, timeout=15)
                changed, seen = _version != seen, _version
            # an update, or a heartbeat comment to keep the connection open
            self.wfile.write(b"event: update\ndata: 1\n\n" if changed else b": ping\n\n")
            self.wfile.flush()


def main():
    ap = argparse.ArgumentParser(description="Crumble pitch server")
    ap.add_argument("--host", default="0.0.0.0", help="0.0.0.0 lets phones on the same Wi-Fi connect")
    ap.add_argument("--port", type=int, default=int(os.environ.get("PORT", 5191)))
    a = ap.parse_args()
    init_db()
    srv = ThreadingHTTPServer((a.host, a.port), Handler)
    srv.daemon_threads = True
    print(f"Crumble running on http://localhost:{a.port}  (kitchen: /kitchen, PIN {'set' if 'CRUMBLE_PIN' in os.environ else '1234'})", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
