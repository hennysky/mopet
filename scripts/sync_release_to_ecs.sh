#!/bin/bash
set -euo pipefail

# ==============================================================================
# 捏捏宠 MoPet — GitHub Release -> 阿里云国内镜像一键同步脚本
# 同步至 https://yinqijun.com/mopet/ （免翻墙高速下载 + Tauri 应用内一键更新源）
# 用法: ./scripts/sync_release_to_ecs.sh [v0.1.4]
# ==============================================================================

REPO="hennysky/mopet"
SERVER_IP="8.152.214.247"
SERVER_USER="root"
REMOTE_MOPET_DIR="/var/www/personal-homepage/mopet"
SSH_KEY="$HOME/.ssh/ecs_homepage"
SSH_OPTS="-i $SSH_KEY -o IdentitiesOnly=yes"
BASE_URL="https://yinqijun.com/mopet"

TAG="${1:-}"
if [ -z "$TAG" ]; then
  TAG=$(gh release view --repo "$REPO" --json tagName --jq '.tagName')
fi
VERSION="${TAG#v}"

echo "🚀 [1/4] 拉取 GitHub Release ${TAG} 资产..."
STAGE_DIR=$(mktemp -d)
chmod 755 "$STAGE_DIR"
trap 'rm -rf "$STAGE_DIR"' EXIT
REL_DIR="$STAGE_DIR/releases/$TAG"
mkdir -p "$REL_DIR"

gh release download "$TAG" --repo "$REPO" --dir "$REL_DIR"
NOTES=$(gh release view "$TAG" --repo "$REPO" --json body --jq '.body')
PUB_DATE=$(gh release view "$TAG" --repo "$REPO" --json publishedAt --jq '.publishedAt')

echo "📝 [2/4] 生成国内直连 latest.json 与官方下载页 index.html..."
python3 - "$REL_DIR" "$STAGE_DIR" "$TAG" "$VERSION" "$PUB_DATE" "$BASE_URL" "$NOTES" <<'PY'
import json, os, sys, glob, html
from urllib.parse import quote

rel_dir, stage_dir, tag, version, pub_date, base_url, notes = sys.argv[1:8]
files = sorted(os.listdir(rel_dir))

def find_first(suffixes):
    for f in files:
        for s in suffixes:
            if f.endswith(s):
                return f
    return None

def read_sig(filename):
    if not filename:
        return None
    sig_path = os.path.join(rel_dir, filename + ".sig")
    if os.path.exists(sig_path):
        with open(sig_path, "r", encoding="utf-8") as fp:
            return fp.read().strip()
    return None

def make_url(filename):
    return f"{base_url}/releases/{quote(tag)}/{quote(filename)}"

platforms = {}
mac_arm_tar = find_first(["_aarch64.app.tar.gz"])
mac_x64_tar = find_first(["_x64.app.tar.gz"])
win_nsis_exe = find_first(["_x64-setup.exe"])
win_nsis_zip = find_first(["_x64-setup.nsis.zip"])

if mac_arm_tar and read_sig(mac_arm_tar):
    platforms["darwin-aarch64"] = {"signature": read_sig(mac_arm_tar), "url": make_url(mac_arm_tar)}
if mac_x64_tar and read_sig(mac_x64_tar):
    platforms["darwin-x86_64"] = {"signature": read_sig(mac_x64_tar), "url": make_url(mac_x64_tar)}

win_updater_file = win_nsis_exe if read_sig(win_nsis_exe) else (win_nsis_zip if read_sig(win_nsis_zip) else None)
if win_updater_file and read_sig(win_updater_file):
    platforms["windows-x86_64"] = {"signature": read_sig(win_updater_file), "url": make_url(win_updater_file)}

latest_json = {
    "version": version,
    "notes": notes.strip(),
    "pub_date": pub_date,
    "platforms": platforms,
}
with open(os.path.join(stage_dir, "latest.json"), "w", encoding="utf-8") as fp:
    json.dump(latest_json, fp, ensure_ascii=False, indent=2)

mac_arm_dmg = find_first(["_aarch64.dmg"])
mac_x64_dmg = find_first(["_x64.dmg"])
win_exe = find_first(["_x64-setup.exe"])

downloads = []
if mac_arm_dmg:
    downloads.append({"platform": "mac", "label": "下载 Mac 版", "sub": "M1–M4 芯片", "url": make_url(mac_arm_dmg)})
if mac_x64_dmg:
    downloads.append({"platform": "mac", "label": "下载 Mac Intel 版", "sub": "老款 Intel 芯片", "url": make_url(mac_x64_dmg)})
if win_exe:
    downloads.append({"platform": "win", "label": "下载 Windows 版", "sub": "Win 10 / 11", "url": make_url(win_exe)})

import re, importlib.util
spec = importlib.util.spec_from_file_location("render_landing_page", os.path.abspath("scripts/render_landing_page.py"))
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

clean_notes = []
for ln in notes.splitlines():
    s = ln.strip()
    if not s or s.startswith("###") or s.startswith("http") or "yinqijun.com/mopet" in s:
        continue
    s = re.sub(r"^[-*•]\s*", "", s)
    s = re.sub(r"\*\*(.*?)\*\*", r"\1", s)
    s = re.sub(r"`([^`]*)`", r"\1", s)
    if s:
        clean_notes.append(s)

page = mod.render_page(
    version=version,
    eyebrow=f"捏捏宠 MoPet · v{version}",
    title="把开心捏在桌面上",
    subtitle="住在桌面一角的 3D 解压小搭子。累了随手捏捏脸，干活时陪你敲代码、听歌切歌、定番茄钟，安静陪伴不打扰。",
    hero_avatar="./assets/avatar.webp",
    hero_bubble="哈喽！累了就捏捏我的脸呀~",
    downloads=downloads,
    highlights=clean_notes[:6],
    scenes=[
        {"img": "./assets/scene_coding.webp", "title": "陪你敲代码"},
        {"img": "./assets/scene_gaming.webp", "title": "摸鱼打游戏"},
        {"img": "./assets/scene_hydrate.webp", "title": "提醒你喝水"},
        {"img": "./assets/scene_sleeping.webp", "title": "趴桌打盹"},
    ],
    is_client=False,
)

with open(os.path.join(stage_dir, "index.html"), "w", encoding="utf-8") as fp:
    fp.write(page)

print("Generated latest.json with platforms:", list(platforms.keys()))
PY

echo "📦 [3/4] 安全增量同步至 ${SERVER_USER}@${SERVER_IP}:${REMOTE_MOPET_DIR}..."
ssh $SSH_OPTS ${SERVER_USER}@${SERVER_IP} "mkdir -p ${REMOTE_MOPET_DIR}/releases/${TAG}"
rsync -avz \
  --chmod=Du=rwx,Dg=rx,Do=rx,Fu=rw,Fg=r,Fo=r \
  -e "ssh $SSH_OPTS" \
  "$STAGE_DIR/" "${SERVER_USER}@${SERVER_IP}:${REMOTE_MOPET_DIR}/"

echo "✅ [4/4] 同步完成！"
echo "🌐 国内高速下载页: ${BASE_URL}/"
echo "🔄 应用内更新清单: ${BASE_URL}/latest.json"
