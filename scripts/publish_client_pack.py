#!/usr/bin/env python3
"""
10-Second Client Character Pack Publisher for 捏捏宠 MoPet.
Bundles a client's public/pet.json + public/faces/*.webp + public/scenes/*.webp into a single
private pack.json, uploads it to ECS (/var/www/mopet-api/data/packs/<pack_id>/pack.json),
registers a unique redeem code in SQLite (default max 2 devices), and prints a ready-to-send
delivery message for the buyer!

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
import json
import os
import secrets
import string
import subprocess
import tempfile

SERVER_USER = "root"
SERVER_IP = "8.152.214.247"
SSH_KEY = os.path.expanduser("~/.ssh/ecs_homepage")
REMOTE_DATA_DIR = "/var/www/mopet-api/data"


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


def main():
    p = argparse.ArgumentParser(description="Publish a MoPet client character pack & issue redeem code")
    p.add_argument("--dir", required=True, help="Client project directory (must contain public/pet.json, public/faces, public/scenes)")
    p.add_argument("--pack-id", required=True, help="Unique pack slug (e.g. xiaoli)")
    p.add_argument("--client", required=True, help="Client display name (e.g. 小李)")
    p.add_argument("--code", default="", help="Optional custom redeem code (auto-generated if omitted)")
    p.add_argument("--max-devices", type=int, default=2, help="Max bound devices per code (default: 2)")
    p.add_argument("--notes", default="", help="Optional internal order notes")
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

    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as tmp:
        json.dump(pack_payload, tmp, ensure_ascii=False)
        tmp_path = tmp.name

    size_mb = os.path.getsize(tmp_path) / (1024 * 1024)
    print(f"📦 Packed {len(assets)} assets into pack.json ({size_mb:.2f} MB)")

    try:
        remote_pack_dir = f"{REMOTE_DATA_DIR}/packs/{args.pack_id}"
        ssh_base = ["ssh", "-i", SSH_KEY, "-o", "IdentitiesOnly=yes", f"{SERVER_USER}@{SERVER_IP}"]
        subprocess.run(ssh_base + [f"mkdir -p {remote_pack_dir}"], check=True)
        subprocess.run(
            [
                "scp",
                "-i",
                SSH_KEY,
                "-o",
                "IdentitiesOnly=yes",
                tmp_path,
                f"{SERVER_USER}@{SERVER_IP}:{remote_pack_dir}/pack.json",
            ],
            check=True,
        )

        # Register code in SQLite on ECS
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

    print("\n" + "=" * 56)
    print(f"✅ 客户「{args.client}」定制包已上线（0 秒编译）！")
    print(f"🔑 专属兑换码: {code}（最多绑定 {args.max_devices} 台电脑）")
    print("=" * 56)
    print("\n📋 可直接复制发给买家的交付文案：\n")
    print(
        f"嗨 {args.client}！你的专属 3D 捏捏宠已经做好啦 🎉\n"
        f"1. 下载安装包（Mac / Windows 通用）：https://yinqijun.com/mopet/\n"
        f"2. 打开桌宠 → 右键呼出罗盘 → 点「⚙️ 设置」→ 点「🎁 兑换形象」\n"
        f"3. 输入你的专属兑换码：{code}\n"
        f"3 秒就会自动切换成你的专属形象，以后软件自动升级也会永久保留你的形象哦~"
    )


if __name__ == "__main__":
    main()
