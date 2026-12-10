#!/usr/bin/env python3
"""
10-Second All-in-One Client Publisher for 捏捏宠 MoPet:
1. Bundles client's public/pet.json + faces/*.webp + scenes/*.webp into private pack.json on ECS.
2. Issues a unique redeem code (default max 2 devices) in ECS SQLite.
3. Automatically renders & deploys the client's exclusive showcase page:
      https://yinqijun.com/mopet/c/<pack_id>/
   (with their live-squishable 3D avatar, 4 scenes, and latest universal Mac M / Mac Intel / Windows installers!)
4. Automatically appends a record into Ethan's Feishu Base 「客户定制与兑换码台账」!

Usage:
  python3 scripts/publish_client_pack.py \
    --dir ../orders/xiaoli-mopet \
    --pack-id xiaoli \
    --client "小李" \
    --max-devices 2
"""
import argparse
import base64
import datetime
import importlib.util
import json
import os
import secrets
import shutil
import subprocess
import tempfile
import urllib.request

SERVER_USER = "root"
SERVER_IP = "8.152.214.247"
SSH_KEY = os.path.expanduser("~/.ssh/ecs_homepage")
REMOTE_DATA_DIR = "/var/www/mopet-api/data"
REMOTE_WEB_DIR = "/var/www/personal-homepage/mopet"

FEISHU_BASE_TOKEN = "RAzkbnLomaQvoBsydsDczw4unAe"
FEISHU_ORDERS_TABLE_ID = "tblJkDwpAY4XLJPT"


def encode_file_as_data_uri(path: str) -> str:
    ext = os.path.splitext(path)[1].lower()
    mime = "image/webp" if ext == ".webp" else "image/png"
    with open(path, "rb") as fp:
        b64 = base64.b64encode(fp.read()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def generate_code(pack_id: str) -> str:
    slug = "".join(ch for ch in pack_id.upper() if ch.isalnum())[:8] or "VIP"
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    suffix = "".join(secrets.choice(alphabet) for _ in range(5))
    return f"MOPET-{slug}-{suffix}"


def fetch_latest_universal_version() -> str:
    try:
        with urllib.request.urlopen("https://yinqijun.com/mopet/latest.json", timeout=10) as r:
            d = json.loads(r.read().decode("utf-8"))
            v = str(d.get("version", "")).strip()
            if v:
                return v
    except Exception:
        pass
    return "0.1.9"


def render_and_deploy_client_page(pub_dir: str, pack_id: str, client_name: str, version: str):
    script_dir = os.path.dirname(os.path.abspath(__file__))
    spec = importlib.util.spec_from_file_location(
        "render_landing_page", os.path.join(script_dir, "render_landing_page.py")
    )
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    stage = tempfile.mkdtemp(prefix=f"mopet-client-{pack_id}-")
    os.chmod(stage, 0o755)
    try:
        assets_dir = os.path.join(stage, "assets")
        os.makedirs(assets_dir, exist_ok=True)

        # Copy client's own avatar & 4 scenes for the interactive showcase
        copy_map = {
            os.path.join(pub_dir, "faces", "base.webp"): "avatar.webp",
            os.path.join(pub_dir, "scenes", "act_coding.webp"): "scene_coding.webp",
            os.path.join(pub_dir, "scenes", "act_gaming.webp"): "scene_gaming.webp",
            os.path.join(pub_dir, "scenes", "act_hydrate.webp"): "scene_hydrate.webp",
            os.path.join(pub_dir, "scenes", "act_sleeping.webp"): "scene_sleeping.webp",
        }
        for src, dst_name in copy_map.items():
            if os.path.isfile(src):
                shutil.copy2(src, os.path.join(assets_dir, dst_name))

        base_rel = f"https://yinqijun.com/mopet/releases/v{version}"
        downloads = [
            {"platform": "mac", "label": "下载 Mac 版", "sub": "M1–M4 芯片", "url": f"{base_rel}/MoPet_{version}_aarch64.dmg"},
            {"platform": "mac", "label": "下载 Mac Intel 版", "sub": "老款 Intel 芯片", "url": f"{base_rel}/MoPet_{version}_x64.dmg"},
            {"platform": "win", "label": "下载 Windows 版", "sub": "Win 10 / 11", "url": f"{base_rel}/MoPet_{version}_x64-setup.exe"},
        ]

        page_html = mod.render_page(
            version=version,
            eyebrow=f"{client_name} 专属定制页 · v{version}",
            title=f"{client_name}的桌面小搭子",
            subtitle=(
                f"为你量身定制的 3D 解压陪伴桌宠。下载安装后，右键打开罗盘 → 点「⚙️ 设置」→ 点底部「🎁 换装」，"
                f"输入你的专属兑换码即可 3 秒切换成你的专属形象！"
            ),
            hero_avatar="./assets/avatar.webp",
            hero_bubble=f"嗨 {client_name}！累了就捏捏我的脸呀~",
            downloads=downloads,
            highlights=[
                "安装后打开软件 → 右键呼出罗盘 →「⚙️ 设置」→ 点底部「🎁 换装」输入专属兑换码即可 3 秒换装",
                "支持 Mac (M 芯片 / Intel) 与 Windows 10/11 全平台，后续自动升级永久保留你的专属形象",
                "支持实时 WebGL2 捏脸、一层罗盘直达道具、闪身步、挪动贴边与专注番茄钟",
            ],
            scenes=[
                {"img": "./assets/scene_coding.webp", "title": "陪你敲代码"},
                {"img": "./assets/scene_gaming.webp", "title": "摸鱼打游戏"},
                {"img": "./assets/scene_hydrate.webp", "title": "提醒你喝水"},
                {"img": "./assets/scene_sleeping.webp", "title": "趴桌打盹"},
            ],
            is_client=True,
        )
        with open(os.path.join(stage, "index.html"), "w", encoding="utf-8") as fp:
            fp.write(page_html)

        remote_client_dir = f"{REMOTE_WEB_DIR}/c/{pack_id}"
        subprocess.run(
            ["ssh", "-i", SSH_KEY, "-o", "IdentitiesOnly=yes", f"{SERVER_USER}@{SERVER_IP}", f"mkdir -p {remote_client_dir}"],
            check=True,
        )
        subprocess.run(
            [
                "rsync",
                "-avz",
                "--chmod=Du=rwx,Dg=rx,Do=rx,Fu=rw,Fg=r,Fo=r",
                "-e",
                f"ssh -i {SSH_KEY} -o IdentitiesOnly=yes",
                f"{stage}/",
                f"{SERVER_USER}@{SERVER_IP}:{remote_client_dir}/",
            ],
            check=True,
        )
    finally:
        shutil.rmtree(stage, ignore_errors=True)


def sync_to_feishu_table(client_name: str, pack_id: str, code: str, page_url: str, max_devices: int, notes: str):
    lark_bin = shutil.which("lark-cli") or os.path.expanduser("~/.local/bin/lark-cli")
    if not os.path.isfile(lark_bin):
        print("⚠️ 未找到 lark-cli，跳过自动写入飞书台账")
        return

    now_local = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    payload = {
        "客户昵称": client_name,
        "形象ID": pack_id,
        "专属兑换码": code,
        "专属下载页": page_url,
        "设备上限": max_devices,
        "状态": ["已交付"],
        "交付时间": now_local,
        "备注": notes or "自动发布同步",
    }
    env = os.environ.copy()
    env["LARK_CLI_NO_PROXY_WARN"] = "1"
    res = subprocess.run(
        [
            lark_bin,
            "base",
            "+record-upsert",
            "--base-token",
            FEISHU_BASE_TOKEN,
            "--table-id",
            FEISHU_ORDERS_TABLE_ID,
            "--json",
            json.dumps(payload, ensure_ascii=False),
        ],
        env=env,
        capture_output=True,
        text=True,
    )
    if res.returncode == 0:
        print("📒 已自动写入飞书多维表格「客户定制与兑换码台账」！")
    else:
        print("⚠️ 飞书台账写入失败（不影响客户兑换）:", res.stderr.strip() or res.stdout.strip())


def main():
    p = argparse.ArgumentParser(description="Publish a MoPet client pack, deploy exclusive page & log to Feishu")
    p.add_argument("--dir", required=True, help="Client project directory (must contain public/pet.json, public/faces, public/scenes)")
    p.add_argument("--pack-id", required=True, help="Unique pack slug (e.g. xiaoli)")
    p.add_argument("--client", required=True, help="Client display name (e.g. 小李)")
    p.add_argument("--code", default="", help="Optional custom redeem code (auto-generated if omitted)")
    p.add_argument("--max-devices", type=int, default=2, help="Max bound devices per code (default: 2)")
    p.add_argument("--notes", default="", help="Optional internal order notes")
    p.add_argument("--skip-feishu", action="store_true", help="Skip writing to Feishu Base")
    args = p.parse_args()

    pub_dir = os.path.join(os.path.abspath(args.dir), "public")
    pet_json_path = os.path.join(pub_dir, "pet.json")
    if not os.path.isfile(pet_json_path):
        raise SystemExit(f"Missing {pet_json_path}")

    with open(pet_json_path, "r", encoding="utf-8") as fp:
        cfg = json.load(fp)
    cfg["packId"] = args.pack_id

    assets: dict[str, str] = {}
    for sub in ("faces", "scenes"):
        folder = os.path.join(pub_dir, sub)
        if not os.path.isdir(folder):
            continue
        for fname in sorted(os.listdir(folder)):
            if not fname.lower().endswith((".webp", ".png")):
                continue
            rel_key = f"/{sub}/{fname}"
            assets[rel_key] = encode_file_as_data_uri(os.path.join(folder, fname))

    pack_payload = {
        "packId": args.pack_id,
        "clientName": args.client,
        "savedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "config": cfg,
        "assets": assets,
    }

    code = args.code.strip().upper() if args.code.strip() else generate_code(args.pack_id)
    page_url = f"https://yinqijun.com/mopet/c/{args.pack_id}/"

    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as tmp:
        json.dump(pack_payload, tmp, ensure_ascii=False)
        tmp_path = tmp.name

    size_mb = os.path.getsize(tmp_path) / (1024 * 1024)
    print(f"📦 [1/4] 打包 {len(assets)} 个素材 ({size_mb:.2f} MB) 并上传至私有云端...")

    try:
        remote_pack_dir = f"{REMOTE_DATA_DIR}/packs/{args.pack_id}"
        ssh_base = ["ssh", "-i", SSH_KEY, "-o", "IdentitiesOnly=yes", f"{SERVER_USER}@{SERVER_IP}"]
        subprocess.run(ssh_base + [f"mkdir -p {remote_pack_dir}"], check=True)
        subprocess.run(
            ["scp", "-i", SSH_KEY, "-o", "IdentitiesOnly=yes", tmp_path, f"{SERVER_USER}@{SERVER_IP}:{remote_pack_dir}/pack.json"],
            check=True,
        )

        print(f"🔑 [2/4] 注册专属兑换码 {code} (最多 {args.max_devices} 台设备)...")
        sql_script = f"""
import sqlite3, datetime
conn = sqlite3.connect("{REMOTE_DATA_DIR}/mopet.db")
conn.execute(
    "INSERT OR REPLACE INTO codes (code, pack_id, client_name, max_devices, status, created_at, notes) VALUES (?, ?, ?, ?, 'active', ?, ?)",
    ({code!r}, {args.pack_id!r}, {args.client!r}, {args.max_devices}, datetime.datetime.now(datetime.timezone.utc).isoformat(), {args.notes!r})
)
conn.commit()
conn.close()
print("REGISTERED_OK")
"""
        subprocess.run(ssh_base + ["python3", "-"], input=sql_script, text=True, check=True)
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)

    version = fetch_latest_universal_version()
    print(f"🌐 [3/4] 渲染并上线专属下载展示页 {page_url} (关联通用母包 v{version})...")
    render_and_deploy_client_page(pub_dir, args.pack_id, args.client, version)

    if not args.skip_feishu:
        print("📒 [4/4] 自动登记至飞书多维表格...")
        sync_to_feishu_table(args.client, args.pack_id, code, page_url, args.max_devices, args.notes)

    print("\n" + "=" * 58)
    print(f"✅ 客户「{args.client}」全流程发布完成（0 秒编译）！")
    print(f"🌐 专属下载页: {page_url}")
    print(f"🔑 专属兑换码: {code}（最多绑定 {args.max_devices} 台电脑）")
    print("=" * 58)
    print("\n📋 可直接复制发给买家的交付文案：\n")
    print(
        f"嗨 {args.client}！你的专属 3D 捏捏宠已经做好啦 🎉\n"
        f"1. 打开你的专属下载页（Mac / Windows 通用）：{page_url}\n"
        f"2. 安装打开后 → 右键呼出罗盘 → 点「⚙️ 设置」→ 点底部「🎁 换装」\n"
        f"3. 输入你的专属兑换码：{code}\n"
        f"3 秒就会自动切换成你的专属形象，以后软件自动升级也会永久保留哦~"
    )


if __name__ == "__main__":
    main()
