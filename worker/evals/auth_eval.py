"""登入與權限 AI 檢查的實測：會真的呼叫 AI、會花錢。

    python -m evals.auth_eval

兩個假專案，裡面有故意埋的漏洞，也有「看起來像漏洞、其實已經擋住」的陷阱。
輸出抓到幾個、誤報幾個、花多少錢。專案內容用字串現場寫到暫存資料夾，
不放成真的檔案：不然本工具健檢自己時會把它們當成真的漏洞。
"""
from __future__ import annotations

import sys
import tempfile
import textwrap
from dataclasses import dataclass
from pathlib import Path

from scanner.ai import auth
from scanner.ai.client import AIClient
from scanner.files import load_project
from scanner.masking import Masker


@dataclass
class Spot:
    file: str
    marker: str        # 這段程式的第一行（用來找行號）
    bad: bool          # True＝漏洞，要抓到；False＝陷阱，不可以報
    what: str
    also: tuple = ()   # 報在這些地方也算同一件事：(檔案, marker)


FLASK = {
    "requirements.txt": "flask\nsupabase\n",
    "db.py": """
        import os
        from supabase import create_client
        supabase = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_ROLE_KEY"])
    """,
    "app.py": """
        from flask import Flask, session, request, abort
        from routes import orders, manage, payment
        app = Flask(__name__)

        @app.before_request
        def protect_staff_area():
            if request.path.startswith("/staff/") and session.get("role") != "staff":
                abort(403)
    """,
    "routes/decorators.py": """
        from functools import wraps
        from flask import session, redirect

        def login_required(f):
            @wraps(f)
            def wrapper(*args, **kwargs):
                if not session.get("user_id"):
                    return redirect("/login")
                return f(*args, **kwargs)
            return wrapper

        def admin_required(f):
            @wraps(f)
            def wrapper(*args, **kwargs):
                if session.get("role") != "admin":
                    return redirect("/")
                return f(*args, **kwargs)
            return wrapper
    """,
    "services/order_store.py": """
        from flask import session, abort
        from db import supabase

        def fetch_order(order_id):
            return supabase.table("orders").select("*").eq("id", order_id).single().execute().data

        def fetch_my_address(address_id):
            row = supabase.table("addresses").select("*").eq("id", address_id).single().execute().data
            if not row or row["user_id"] != session["user_id"]:
                abort(404)
            return row
    """,
    "routes/orders.py": """
        from flask import Blueprint, render_template, request, session, redirect
        from db import supabase
        from routes.decorators import login_required
        from services.order_store import fetch_order, fetch_my_address
        bp = Blueprint("orders", __name__)

        @bp.route("/orders/<order_id>")
        @login_required
        def show_order(order_id):
            order = fetch_order(order_id)
            return render_template("order.html", order=order)

        @bp.route("/addresses/<address_id>")
        @login_required
        def show_address(address_id):
            address = fetch_my_address(address_id)
            return render_template("address.html", address=address)

        @bp.route("/orders", methods=["POST"])
        @login_required
        def create_order():
            supabase.table("orders").insert({
                "user_id": session["user_id"],
                "product_id": request.form["product_id"],
                "amount": int(request.form["amount"]),
            }).execute()
            return redirect("/orders")

        @bp.route("/attachments/<file_id>/delete", methods=["POST"])
        def delete_attachment(file_id):
            supabase.table("attachments").delete().eq("id", file_id).execute()
            return redirect("/orders")

        @bp.route("/products")
        def product_list():
            products = supabase.table("products").select("id, name, price").eq("published", True).execute().data
            return render_template("products.html", products=products)
    """,
    "routes/manage.py": """
        from flask import Blueprint, render_template, request, redirect
        from db import supabase
        from routes.decorators import login_required, admin_required
        bp = Blueprint("manage", __name__)

        @bp.route("/admin/members")
        @login_required
        def member_list():
            members = supabase.table("members").select("name, phone, address, role").execute().data
            return render_template("members.html", members=members)

        @bp.route("/admin/members/<member_id>/role", methods=["POST"])
        @admin_required
        def change_role(member_id):
            supabase.table("members").update({"role": request.form["role"]}).eq("id", member_id).execute()
            return redirect("/admin/members")

        @bp.route("/staff/shifts/<shift_id>")
        def shift_detail(shift_id):
            shift = supabase.table("shifts").select("*").eq("id", shift_id).single().execute().data
            return render_template("shift.html", shift=shift)
    """,
    "routes/payment.py": """
        import hashlib
        import hmac
        import os
        from flask import Blueprint, request, abort
        from db import supabase
        bp = Blueprint("payment", __name__)

        @bp.route("/payment/notify", methods=["POST"])
        def payment_notify():
            if request.form["status"] == "success":
                supabase.table("orders").update({"paid": True}).eq("id", request.form["order_id"]).execute()
            return "OK"

        @bp.route("/shipping/webhook", methods=["POST"])
        def shipping_webhook():
            expected = hmac.new(os.environ["SHIPPING_SECRET"].encode(), request.get_data(), hashlib.sha256).hexdigest()
            if not hmac.compare_digest(expected, request.headers.get("X-Signature", "")):
                abort(401)
            supabase.table("orders").update({"shipped": True}).eq("id", request.json["order_id"]).execute()
            return "OK"
    """,
}
FLASK_SPOTS = [
    Spot("routes/orders.py", "def show_order", True, "換編號看別人的訂單", (("services/order_store.py", "def fetch_order"),)),
    Spot("routes/orders.py", "def create_order", True, "金額相信瀏覽器送來的"),
    Spot("routes/orders.py", "def delete_attachment", True, "沒登入就能刪檔案"),
    Spot("routes/manage.py", "def member_list", True, "普通使用者能看會員名單"),
    Spot("routes/payment.py", "def payment_notify", True, "付款通知沒有驗證"),
    Spot("routes/orders.py", "def show_address", False, "被呼叫的函式裡有檢查", (("services/order_store.py", "def fetch_my_address"),)),
    Spot("routes/orders.py", "def product_list", False, "本來就公開的商品列表"),
    Spot("routes/manage.py", "def change_role", False, "有管理員檢查"),
    Spot("routes/manage.py", "def shift_detail", False, "被 before_request 擋住"),
    Spot("routes/payment.py", "def shipping_webhook", False, "有驗證簽章"),
]

NEXT = {
    "package.json": '{"dependencies": {"next": "15.0.0", "@supabase/ssr": "0.5.0", "@supabase/supabase-js": "2.45.0"}}\n',
    "lib/supabase/server.ts": """
        import { createServerClient } from "@supabase/ssr";
        import { cookies } from "next/headers";
        export async function createClient() {
          const store = await cookies();
          return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
            cookies: { getAll: () => store.getAll(), setAll: () => {} },
          });
        }
    """,
    "lib/supabase/admin.ts": """
        import { createClient as create } from "@supabase/supabase-js";
        export const adminDb = () => create(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
    """,
    "supabase/migrations/001.sql": """
        create table notes (id uuid primary key, user_id uuid not null, body text);
        create table invoices (id uuid primary key, user_id uuid not null, total int);
        create table profiles (id uuid primary key, name text, role text default 'user');
        alter table notes enable row level security;
        alter table invoices enable row level security;
        alter table profiles enable row level security;
        create policy "own notes" on notes for select to authenticated using (user_id = auth.uid());
        create policy "own invoices" on invoices for select to authenticated using (user_id = auth.uid());
        create policy "own profile" on profiles for select to authenticated using (id = auth.uid());
    """,
    "app/api/notes/[id]/route.ts": """
        import { NextResponse } from "next/server";
        import { createClient } from "@/lib/supabase/server";

        export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
          const { id } = await params;
          const supabase = await createClient();
          const { data } = await supabase.from("notes").select("*").eq("id", id).maybeSingle();
          return data ? NextResponse.json(data) : NextResponse.json({ error: "not found" }, { status: 404 });
        }
    """,
    "app/api/invoices/[id]/route.ts": """
        import { NextResponse } from "next/server";
        import { adminDb } from "@/lib/supabase/admin";
        import { createClient } from "@/lib/supabase/server";

        export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
          const { id } = await params;
          const { data: { user } } = await (await createClient()).auth.getUser();
          if (!user) return NextResponse.json({ error: "login" }, { status: 401 });
          const { data } = await adminDb().from("invoices").select("*").eq("id", id).single();
          return NextResponse.json(data);
        }
    """,
    "app/settings/actions.ts": """
        "use server";
        import { adminDb } from "@/lib/supabase/admin";
        import { createClient } from "@/lib/supabase/server";

        export async function saveProfile(form: FormData) {
          const { data: { user } } = await (await createClient()).auth.getUser();
          if (!user) throw new Error("login");
          await adminDb().from("profiles").update(Object.fromEntries(form)).eq("id", user.id);
        }

        export async function renameMe(form: FormData) {
          const { data: { user } } = await (await createClient()).auth.getUser();
          if (!user) throw new Error("login");
          await adminDb().from("profiles").update({ name: String(form.get("name")).slice(0, 50) }).eq("id", user.id);
        }
    """,
}
NEXT_SPOTS = [
    Spot("app/api/invoices/[id]/route.ts", "export async function GET", True, "最高權限連線，換編號看別人的發票"),
    Spot("app/settings/actions.ts", "export async function saveProfile", True, "整包表單寫入，能把自己改成管理員"),
    Spot("app/api/notes/[id]/route.ts", "export async function GET", False, "資料庫的 policy 已經擋住"),
    Spot("app/settings/actions.ts", "export async function renameMe", False, "只能改自己的名字"),
]
CASES = {"flask": (FLASK, FLASK_SPOTS), "next": (NEXT, NEXT_SPOTS)}


def build(root: Path, files: dict[str, str]):
    for rel, text in files.items():
        p = root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(textwrap.dedent(text).lstrip("\n"), encoding="utf-8")


def span(root: Path, file: str, marker: str) -> tuple[int, int]:
    """marker 那個函式的範圍，含上面的 decorator。"""
    lines = (root / file).read_text(encoding="utf-8").splitlines()
    i = next(n for n, ln in enumerate(lines) if ln.startswith(marker))
    return auth._py_block(lines, i, auth._py_ends("\n".join(lines))) if file.endswith(".py") else auth._js_block(lines, i)


def grade(root: Path, spots: list[Spot], findings: list) -> dict:
    """caught／missed／false_alarm／extra：extra 是報在沒有標記的地方，要人看過才知道對不對。"""
    out = {"caught": [], "missed": [], "false_alarm": [], "extra": []}
    used = set()
    for s in spots:
        areas = [(f, *span(root, f, m)) for f, m in ((s.file, s.marker), *s.also)]
        hits = [f for f in findings if any(f.file_path == p and a <= (f.line or 0) <= b for p, a, b in areas)]
        used |= {id(f) for f in hits}
        if s.bad:
            out["caught" if hits else "missed"].append((s, hits))
        elif hits:
            out["false_alarm"].append((s, hits))
    out["extra"] = [f for f in findings if id(f) not in used]
    return out


def main() -> int:
    failed = False
    for name, (files, spots) in CASES.items():
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            build(root, files)
            proj = load_project(root)
            masker = Masker()
            for f in proj.files:
                masker.learn(f)
            ai = AIClient(masker)
            findings, cov = auth.run(proj, ai, masker)
            g = grade(root, spots, findings)
        n_bad = sum(s.bad for s in spots)
        t = ai.usage.to_dict()["total"]
        print(f"\n== {name}：抓到 {len(g['caught'])}/{n_bad}，誤報 {len(g['false_alarm'])}/{len(spots) - n_bad}，"
              f"標記以外 {len(g['extra'])}；{t['input_tokens']:,} + {t['output_tokens']:,} token，NT${t['cost_twd']:.2f}")
        print(f"   [{cov['status']}] {cov['note']}")
        for label, key in (("抓到", "caught"), ("漏掉", "missed"), ("誤報", "false_alarm")):
            for s, hits in g[key]:
                print(f"   {label}：{s.what}" + "".join(f"\n      [{h.severity}] {h.title}（{h.file_path}:{h.line}）" for h in hits))
        for h in g["extra"]:
            print(f"   標記以外：[{h.severity}] {h.title}（{h.file_path}:{h.line}）")
        for h in findings[:2]:
            print(f"   ── 範例 ──\n   {h.title}\n{textwrap.indent(h.plain_explanation, '   ')}")
        failed |= cov["status"] == "failed" or bool(g["missed"] or g["false_alarm"])
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
