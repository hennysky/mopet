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

cards = []
if mac_arm_dmg:
    cards.append(("🍎 macOS (M1 / M2 / M3 / M4 芯片)", "支持 macOS 11 Big Sur 及以上 · 推荐苹果芯片 Mac", make_url(mac_arm_dmg), "下载 Apple Silicon 版 (.dmg)"))
if mac_x64_dmg:
    cards.append(("💻 macOS (Intel 芯片)", "支持 macOS 11 Big Sur 及以上 · 老款 Intel Mac", make_url(mac_x64_dmg), "下载 Intel 版 (.dmg)"))
if win_exe:
    cards.append(("🪟 Windows 10 / 11 (64位)", "中文安装向导，双击一键安装", make_url(win_exe), "下载 Windows 版 (.exe)"))

cards_html = "\n".join(
    f'''<a class="card" href="{url}">
      <div class="card-title">{html.escape(title)}</div>
      <div class="card-desc">{html.escape(desc)}</div>
      <div class="card-btn">⬇️ {html.escape(btn)}</div>
    </a>'''
    for title, desc, url, btn in cards
)

notes_lines = [ln.lstrip("-*•# ").strip() for ln in notes.splitlines() if ln.strip() and not ln.strip().startswith("###")]
notes_html = "".join(f"<li>{html.escape(ln)}</li>" for ln in notes_lines[:10])

page = f'''<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>捏捏宠 MoPet v{html.escape(version)} — 国内高速下载</title>
  <style>
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0; min-height: 100vh; color: #f1f5f9;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Microsoft YaHei", sans-serif;
      background: radial-gradient(circle at 20% 15%, rgba(251,191,36,.16), transparent 45%),
                  radial-gradient(circle at 80% 80%, rgba(99,102,241,.16), transparent 45%), #0b0f19;
      display: flex; align-items: center; justify-content: center; padding: 24px;
    }}
    .wrap {{ width: 100%; max-width: 680px; }}
    .badge {{ display:inline-block; padding:4px 12px; border-radius:999px; font-size:12px; font-weight:700;
              background:rgba(251,191,36,.16); border:1px solid rgba(251,191,36,.4); color:#fde68a; }}
    h1 {{ margin:12px 0 8px; font-size:32px; letter-spacing:-0.02em; }}
    .sub {{ color:#94a3b8; font-size:15px; line-height:1.6; margin:0 0 24px; }}
    .grid {{ display:grid; gap:14px; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); }}
    .card {{ text-decoration:none; color:inherit; padding:18px; border-radius:20px;
             background:rgba(255,255,255,.04); border:1px solid rgba(255,255,255,.12);
             transition:transform .16s, border-color .16s, background .16s; display:flex; flex-direction:column; gap:8px; }}
    .card:hover {{ transform:translateY(-2px); border-color:rgba(251,191,36,.65); background:rgba(251,191,36,.08); }}
    .card-title {{ font-size:15px; font-weight:700; color:#fff; }}
    .card-desc {{ font-size:12px; color:#94a3b8; line-height:1.5; flex:1; }}
    .card-btn {{ margin-top:8px; text-align:center; padding:9px 12px; border-radius:12px;
                 background:#fbbf24; color:#0f172a; font-size:13px; font-weight:700; }}
    .box {{ margin-top:20px; padding:18px 20px; border-radius:20px; background:rgba(255,255,255,.03);
            border:1px solid rgba(255,255,255,.08); font-size:13px; line-height:1.7; color:#cbd5e1; }}
    .box h3 {{ margin:0 0 8px; font-size:14px; color:#fde68a; }}
    .box ul {{ margin:0; padding-left:18px; }}
    code {{ background:rgba(255,255,255,.1); padding:2px 6px; border-radius:6px; font-size:12px; }}
    .foot {{ margin-top:20px; text-align:center; font-size:12px; color:#64748b; }}
    .foot a {{ color:#fbbf24; text-decoration:none; }}
  </style>
</head>
<body>
  <main class="wrap">
    <span class="badge">✨ 最新版 v{html.escape(version)} · 国内直连免翻墙</span>
    <h1>捏捏宠 MoPet</h1>
    <p class="sub">放在桌面一角的 3D 解压陪伴小搭子：实时 WebGL2 捏脸、花朵罗盘、360° 眼球跟随、打字激励、听歌切歌播报与番茄钟。安装后支持应用内一键自动更新。</p>
    <section class="grid">{cards_html}</section>
    <section class="box">
      <h3>✨ 本次更新亮点</h3>
      <ul>{notes_html}</ul>
    </section>
    <section class="box">
      <h3>📖 首次打开 3 秒小贴士</h3>
      <div><b>macOS：</b>双击 <code>.dmg</code> 拖入「应用程序」。若提示“无法验证开发者”，右键图标 → 打开即可；若提示“已损坏”，打开终端执行 <code>xattr -cr "/Applications/捏捏宠 MoPet.app"</code> 后双击运行。</div>
      <div style="margin-top:6px;"><b>Windows：</b>双击 <code>.exe</code> 安装；若蓝屏安全提示，点「更多信息」→「仍要运行」即可。</div>
    </section>
    <div class="foot">Made with ❤️ by <a href="https://yinqijun.com">Ethan (yinqijun.com)</a> · 一起无限进步，共同拥抱 AGI</div>
  </main>
</body>
</html>'''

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
