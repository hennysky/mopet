#!/usr/bin/env python3
"""
Render a bespoke, non-template consumer Mac/Win App product page for 捏捏宠 MoPet.
Architecture (zero SaaS 2x2 template clichés):
1. Centered Editorial Title + Inline Download Bar
2. Full-width Interactive macOS Desktop Stage:
   - Real translucent menu bar with MoPet tray icon + subtle workspace window
   - Live interactive WebGL2 3D pet in the corner: pinch/stretch face OR switch between live 3D scenes right on the desk!
3. Typographic Swiss Hairline Strip (3 concise capabilities, zero boxed icon cards)
4. Platform-Tabbed 3-Second Install Strip (Mac / Windows tabs, zero wall-of-text) + compact release notes
"""
import argparse
import html
import json
import os

SVG_APPLE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.09-.52 2.72-1.3z"/></svg>'
SVG_WINDOWS = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 5.55 10.5 4.5v7.1H3V5.55zm8.4-1.17L21 3v8.6h-9.6V4.38zM3 12.5h7.5v7.1L3 18.55V12.5zm8.4 0H21V21l-9.6-1.38V12.5z"/></svg>'


def render_page(
    *,
    version: str,
    eyebrow: str,
    title: str,
    subtitle: str,
    hero_avatar: str,
    hero_bubble: str,
    downloads: list[dict],
    highlights: list[str],
    scenes: list[dict],
    is_client: bool = False,
) -> str:
    dl_buttons = []
    for i, item in enumerate(downloads):
        cls = "cta-primary" if i == 0 else "cta-secondary"
        ico = SVG_APPLE if item.get("platform") == "mac" else SVG_WINDOWS
        dl_buttons.append(
            f'<a class="cta {cls}" href="{html.escape(item["url"])}" download>'
            f'{ico}<span>{html.escape(item["label"])}</span>'
            f'<span class="cta-sub">{html.escape(item["sub"])}</span></a>'
        )
    dl_html = "\n".join(dl_buttons)

    # Interactive mode switcher buttons inside the desktop showcase
    mode_tabs = ['<button class="mode-tab active" type="button" data-mode="squish">捏脸解压</button>']
    scene_map = {}
    for idx, s in enumerate(scenes):
        key = f"s{idx}"
        scene_map[key] = {"img": s["img"], "title": s["title"]}
        mode_tabs.append(
            f'<button class="mode-tab" type="button" data-mode="{key}">{html.escape(s["title"])}</button>'
        )
    mode_tabs_html = "\n".join(mode_tabs)
    scene_map_json = json.dumps(scene_map, ensure_ascii=False)

    hl_html = "\n".join(
        f'<li>{html.escape(line)}</li>'
        for line in highlights
    )

    client_line = (
        '<p class="client-tag">专属定制页 · 安装后本机自动锁存你的专属形象，后续一键升级功能时形象永不被覆盖。</p>'
        if is_client
        else ""
    )

    return f'''<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{html.escape(title)} — 捏捏宠 MoPet</title>
  <style>
    :root {{
      --bg: #f5f4f0;
      --paper: #ffffff;
      --ink: #121211;
      --ink-2: #52514d;
      --ink-3: #8c8a84;
      --line: rgba(18, 18, 17, 0.10);
      --line-strong: rgba(18, 18, 17, 0.18);
    }}
    * {{ box-sizing: border-box; }}
    html {{ scroll-behavior: smooth; }}
    body {{
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      -webkit-font-smoothing: antialiased;
    }}
    a:focus-visible, button:focus-visible {{ outline: 2px solid var(--ink); outline-offset: 2px; }}

    /* Top Bar */
    .topbar {{
      max-width: 1020px; margin: 0 auto; padding: 24px 24px 0;
      display: flex; align-items: center; justify-content: space-between;
    }}
    .logo {{
      display: inline-flex; align-items: center; gap: 10px;
      text-decoration: none; color: var(--ink); font-weight: 700; font-size: 15px; letter-spacing: -0.02em;
    }}
    .logo img {{
      width: 30px; height: 30px; border-radius: 8px; object-fit: cover;
      border: 1px solid var(--line);
    }}
    .nav-links {{ display: flex; align-items: center; gap: 22px; font-size: 13px; color: var(--ink-2); }}
    .nav-links a {{ color: inherit; text-decoration: none; }}
    .nav-links a:hover {{ color: var(--ink); }}

    /* Centered Editorial Hero */
    .hero {{
      max-width: 760px; margin: 0 auto; padding: 52px 24px 36px; text-align: center;
    }}
    .hero-eyebrow {{
      margin: 0 0 14px; font-size: 13px; font-weight: 500; color: var(--ink-3); letter-spacing: 0.02em;
    }}
    h1 {{
      margin: 0 0 18px;
      font-size: clamp(38px, 6vw, 60px);
      line-height: 1.08; font-weight: 800; letter-spacing: -0.04em; color: var(--ink);
    }}
    .hero-desc {{
      margin: 0 auto 30px; max-width: 540px;
      font-size: 16px; line-height: 1.72; color: var(--ink-2);
    }}
    .cta-row {{
      display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px;
    }}
    .cta {{
      display: inline-flex; align-items: center; gap: 9px;
      min-height: 48px; padding: 0 20px; border-radius: 999px;
      font-size: 14px; font-weight: 600; text-decoration: none;
      transition: transform .16s ease, background .16s ease, border-color .16s ease;
    }}
    .cta:hover {{ transform: translateY(-1px); }}
    .cta-primary {{ background: var(--ink); color: #fff; }}
    .cta-primary:hover {{ background: #292927; }}
    .cta-secondary {{ background: var(--paper); color: var(--ink); border: 1px solid var(--line-strong); }}
    .cta-secondary:hover {{ border-color: var(--ink); }}
    .cta-sub {{ font-size: 12px; font-weight: 400; opacity: 0.65; margin-left: 2px; }}
    .client-tag {{
      margin: 18px auto 0; max-width: 520px; font-size: 12px; color: var(--ink-2);
      padding: 8px 14px; border-radius: 10px; background: rgba(18,18,17,.045);
    }}

    /* Full-Width Interactive macOS Desktop Showcase */
    .desk-section {{ max-width: 980px; margin: 16px auto 0; padding: 0 24px; }}
    .desk-frame {{
      position: relative;
      border-radius: 26px;
      overflow: hidden;
      border: 1px solid var(--line-strong);
      background:
        radial-gradient(120% 90% at 15% 15%, #e8e4da 0%, #dcd7cb 45%, #cfc9bb 100%);
      box-shadow: 0 32px 80px rgba(18, 18, 17, 0.12), 0 2px 8px rgba(18, 18, 17, 0.05);
    }}
    /* Simulated macOS Top Menu Bar */
    .mac-menubar {{
      height: 32px; padding: 0 16px;
      background: rgba(255, 255, 255, 0.62);
      backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
      border-bottom: 1px solid rgba(18, 18, 17, 0.07);
      display: flex; align-items: center; justify-content: space-between;
      font-size: 12px; font-weight: 600; color: #1d1d1f;
    }}
    .mac-menu-left {{ display: flex; align-items: center; gap: 16px; }}
    .mac-menu-left span:not(:first-child) {{ font-weight: 400; color: #555; }}
    .mac-menu-right {{ display: flex; align-items: center; gap: 12px; font-weight: 500; font-size: 11px; color: #333; }}
    .tray-pill {{
      display: inline-flex; align-items: center; gap: 5px;
      padding: 2px 8px 2px 3px; border-radius: 999px;
      background: rgba(18, 18, 17, 0.08); font-size: 11px; font-weight: 600;
    }}
    .tray-pill img {{ width: 16px; height: 16px; border-radius: 4px; object-fit: cover; }}

    /* Desktop Canvas Area */
    .desk-body {{
      position: relative;
      min-height: 440px;
      padding: 28px 32px 76px;
      display: grid;
      grid-template-columns: 1fr 330px;
      gap: 24px;
      align-items: end;
    }}
    @media (max-width: 820px) {{
      .desk-body {{ grid-template-columns: 1fr; padding: 20px 18px 80px; min-height: 480px; }}
      .mock-doc {{ display: none; }}
    }}

    /* Subtle Realistic Background Workspace Window (gives real desktop scale!) */
    .mock-doc {{
      align-self: stretch;
      border-radius: 16px;
      background: rgba(255, 255, 255, 0.86);
      border: 1px solid rgba(18, 18, 17, 0.08);
      box-shadow: 0 18px 40px rgba(18, 18, 17, 0.07);
      padding: 16px 22px 22px;
      display: flex; flex-direction: column;
    }}
    .mock-dots {{ display: flex; gap: 6px; margin-bottom: 18px; }}
    .mock-dots i {{ width: 10px; height: 10px; border-radius: 50%; display: block; background: #d4d2cc; }}
    .mock-doc-title {{ font-size: 18px; font-weight: 700; color: var(--ink); margin: 0 0 10px; }}
    .mock-lines {{ display: flex; flex-direction: column; gap: 10px; margin-top: 6px; }}
    .mock-line {{ height: 9px; border-radius: 999px; background: #eceae4; }}
    .mock-music {{
      margin-top: auto; padding-top: 16px; border-top: 1px solid var(--line);
      display: flex; align-items: center; justify-content: space-between;
      font-size: 12px; color: var(--ink-2);
    }}
    .mock-music b {{ color: var(--ink); }}

    /* Interactive Live Pet Corner */
    .pet-corner {{
      position: relative;
      height: 340px; width: 100%; max-width: 330px; margin: 0 auto;
      display: flex; align-items: center; justify-content: center;
      user-select: none; -webkit-user-select: none; touch-action: none;
    }}
    .pet-bubble {{
      position: absolute; top: 0; left: 50%; transform: translateX(-50%);
      white-space: nowrap; max-width: 96%; overflow: hidden; text-overflow: ellipsis;
      padding: 8px 15px; border-radius: 999px;
      background: #141413; color: #ffffff;
      font-size: 13px; font-weight: 500;
      box-shadow: 0 12px 26px rgba(18, 18, 17, 0.22);
      pointer-events: none; z-index: 6;
      transition: transform .18s cubic-bezier(.22,1,.36,1);
    }}
    .pet-canvas {{
      position: absolute; inset: 14px 0 0 0; width: 100%; height: calc(100% - 14px);
      cursor: grab; touch-action: none; z-index: 3;
    }}
    .pet-canvas:active {{ cursor: grabbing; }}
    .pet-scene-img {{
      position: absolute; bottom: 8px; left: 50%; transform: translateX(-50%);
      width: 248px; height: 248px; object-fit: contain;
      filter: drop-shadow(0 18px 24px rgba(18, 18, 17, 0.16));
      pointer-events: none; z-index: 4;
      opacity: 0; transition: opacity .22s ease, transform .25s ease;
    }}
    .pet-scene-img.show {{ opacity: 1; }}
    .pet-fallback {{
      width: 240px; height: 240px; object-fit: contain; pointer-events: none;
    }}
    .pet-fallback.hidden {{ opacity: 0; }}

    /* Floating Interactive Switcher Bar at Bottom of Desktop Stage */
    .desk-switcher {{
      position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%);
      z-index: 10;
      display: inline-flex; align-items: center; gap: 4px;
      padding: 5px; border-radius: 999px;
      background: rgba(255, 255, 255, 0.88);
      backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(18, 18, 17, 0.10);
      box-shadow: 0 10px 30px rgba(18, 18, 17, 0.12);
      max-width: calc(100% - 24px); overflow-x: auto;
    }}
    .mode-tab {{
      border: none; background: transparent; color: var(--ink-2);
      padding: 7px 14px; border-radius: 999px; font-size: 12px; font-weight: 600;
      cursor: pointer; white-space: nowrap; transition: background .15s, color .15s;
    }}
    .mode-tab:hover {{ color: var(--ink); }}
    .mode-tab.active {{ background: var(--ink); color: #fff; }}

    .desk-hint {{
      margin: 14px 0 0; text-align: center; font-size: 13px; color: var(--ink-3);
    }}

    /* Swiss Typographic 3-Column Strip (ZERO Card Boxes, ZERO Icon Squares!) */
    .specs {{
      max-width: 980px; margin: 68px auto 0; padding: 36px 24px 0;
      border-top: 1px solid var(--line);
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 36px;
    }}
    @media (max-width: 760px) {{ .specs {{ grid-template-columns: 1fr; gap: 28px; }} }}
    .spec-num {{
      font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums;
      color: var(--ink-3); margin-bottom: 10px;
    }}
    .spec h2 {{
      margin: 0 0 8px; font-size: 18px; font-weight: 700; letter-spacing: -0.02em; color: var(--ink);
    }}
    .spec p {{
      margin: 0; font-size: 14px; line-height: 1.7; color: var(--ink-2);
    }}

    /* Tabbed Install & Release Notes (Clean Single Column Editorial Rhythm) */
    .lower {{
      max-width: 780px; margin: 72px auto 0; padding: 0 24px 80px;
    }}
    .install-box {{
      background: var(--paper); border: 1px solid var(--line); border-radius: 22px;
      padding: 28px 30px;
    }}
    .install-head {{
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
      margin-bottom: 20px;
    }}
    .install-head h2 {{ margin: 0; font-size: 19px; font-weight: 700; letter-spacing: -0.02em; }}
    .os-tabs {{
      display: inline-flex; padding: 3px; border-radius: 999px; background: var(--bg);
      border: 1px solid var(--line);
    }}
    .os-tab {{
      border: none; background: transparent; padding: 6px 14px; border-radius: 999px;
      font-size: 12px; font-weight: 600; color: var(--ink-2); cursor: pointer;
    }}
    .os-tab.active {{ background: var(--paper); color: var(--ink); box-shadow: 0 1px 4px rgba(0,0,0,.08); }}
    .os-panel {{ display: none; font-size: 14px; line-height: 1.75; color: var(--ink-2); }}
    .os-panel.active {{ display: block; }}
    .os-panel b {{ color: var(--ink); }}
    .os-panel code {{
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px;
      background: var(--bg); padding: 2px 6px; border-radius: 6px; color: var(--ink);
    }}
    .cmd-row {{
      margin-top: 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 10px 12px; border-radius: 12px; background: var(--bg); border: 1px solid var(--line);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: var(--ink);
    }}
    .cmd-row span {{ overflow-x: auto; white-space: nowrap; }}
    .copy-btn {{
      flex-shrink: 0; border: 1px solid var(--line-strong); background: var(--paper); color: var(--ink);
      padding: 5px 12px; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer;
    }}
    .copy-btn:hover {{ background: var(--ink); color: #fff; border-color: var(--ink); }}

    .notes {{
      margin-top: 32px; padding-top: 28px; border-top: 1px solid var(--line);
    }}
    .notes h3 {{
      margin: 0 0 12px; font-size: 14px; font-weight: 700; color: var(--ink);
    }}
    .notes ul {{
      margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 8px;
      font-size: 14px; line-height: 1.65; color: var(--ink-2);
    }}

    .footer {{
      margin-top: 52px; padding-top: 24px; border-top: 1px solid var(--line);
      display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px;
      font-size: 13px; color: var(--ink-3);
    }}
    .footer a {{ color: var(--ink); text-decoration: none; font-weight: 600; }}
    .footer a:hover {{ text-decoration: underline; }}
  </style>
</head>
<body>
  <header class="topbar">
    <a class="logo" href="#">
      <img src="{html.escape(hero_avatar)}" alt="捏捏宠 MoPet" />
      <span>捏捏宠 MoPet</span>
    </a>
    <nav class="nav-links" aria-label="主导航">
      <span>v{html.escape(version)}</span>
      <a href="#install">安装说明</a>
      <a href="https://yinqijun.com" target="_blank" rel="noopener">关于作者</a>
    </nav>
  </header>

  <main>
    <section class="hero">
      <p class="hero-eyebrow">{html.escape(eyebrow)}</p>
      <h1>{html.escape(title)}</h1>
      <p class="hero-desc">{html.escape(subtitle)}</p>
      <div class="cta-row">
        {dl_html}
      </div>
      {client_line}
    </section>

    <!-- Full-width interactive desktop stage -->
    <section class="desk-section" aria-label="互动桌面预览">
      <div class="desk-frame">
        <div class="mac-menubar">
          <div class="mac-menu-left">
            <span></span>
            <span>访达</span>
            <span>文件</span>
            <span>编辑</span>
          </div>
          <div class="mac-menu-right">
            <span class="tray-pill"><img src="{html.escape(hero_avatar)}" alt="" /> 捏捏宠常驻顶栏</span>
            <span>周四 09:45</span>
          </div>
        </div>

        <div class="desk-body">
          <div class="mock-doc" aria-hidden="true">
            <div class="mock-dots"><i></i><i></i><i></i></div>
            <div class="mock-doc-title">今天也要开心干活</div>
            <div class="mock-lines">
              <div class="mock-line" style="width:92%"></div>
              <div class="mock-line" style="width:76%"></div>
              <div class="mock-line" style="width:84%"></div>
              <div class="mock-line" style="width:52%"></div>
            </div>
            <div class="mock-music">
              <span>后台正在播放 <b>晴天 — 周杰伦</b></span>
              <span>小宠同步伴听中</span>
            </div>
          </div>

          <div class="pet-corner" id="petStage">
            <div class="pet-bubble" id="petBubble">{html.escape(hero_bubble)}</div>
            <img class="pet-fallback" id="petFallback" src="{html.escape(hero_avatar)}" alt="{html.escape(title)}" />
            <canvas class="pet-canvas" id="petCanvas" aria-label="按住脸颊拖拽试玩"></canvas>
            <img class="pet-scene-img" id="petSceneImg" src="" alt="" />
          </div>
        </div>

        <div class="desk-switcher" role="tablist" aria-label="切换预览动作">
          {mode_tabs_html}
        </div>
      </div>
      <p class="desk-hint">上面的桌面可直接试玩：按住脸颊随便拽，或点底部按钮切换陪伴场景</p>
    </section>

    <!-- Swiss Typographic 3-Column Strip (No SaaS Cards!) -->
    <section class="specs">
      <div class="spec">
        <div class="spec-num">01</div>
        <h2>想捏就捏，松手回弹</h2>
        <p>大头模式支持 13 种表情实时拉扯捏脸，还自带充气锤、拳套、砸番茄和火烤小道具，忙累了随时发泄两下。</p>
      </div>
      <div class="spec">
        <div class="spec-num">02</div>
        <h2>看得见你的小搭子</h2>
        <p>眼睛 360° 跟着鼠标转；打字快会夸你“键指如飞”；后台放歌或切歌会自动报歌名，还能定专属番茄钟。</p>
      </div>
      <div class="spec">
        <div class="spec-num">03</div>
        <h2>只挂顶栏，自动升级</h2>
        <p>启动后安静挂在顶部菜单栏或右下角托盘，不占程序坞。以后有新功能，软件内点一下就能免翻墙自动更新。</p>
      </div>
    </section>

    <section class="lower" id="install">
      <div class="install-box">
        <div class="install-head">
          <h2>首次打开只需 3 秒</h2>
          <div class="os-tabs" role="tablist">
            <button class="os-tab active" type="button" data-os="mac">苹果 Mac</button>
            <button class="os-tab" type="button" data-os="win">Windows</button>
          </div>
        </div>

        <div class="os-panel active" id="panel-mac">
          <div>1. 双击下载的 <code>.dmg</code>，把图标拖进「应用程序」即可运行。</div>
          <div style="margin-top:6px;">2. 首次打开若提示“无法验证开发者”，在图标上<b>右键 → 打开</b>即可；若提示“已损坏”，打开「终端」粘贴下面这行回车再打开：</div>
          <div class="cmd-row">
            <span id="macCmd">xattr -cr "/Applications/捏捏宠 MoPet.app"</span>
            <button class="copy-btn" type="button" onclick="copyMacCmd(this)">复制</button>
          </div>
        </div>

        <div class="os-panel" id="panel-win">
          <div>1. 双击下载的 <code>.exe</code> 安装包，按中文向导一路下一步完成安装。</div>
          <div style="margin-top:6px;">2. 若首次运行弹出蓝色安全提示，点左侧<b>「更多信息」→「仍要运行」</b>即可放心使用。</div>
        </div>
      </div>

      <div class="notes">
        <h3>v{html.escape(version)} 更新内容</h3>
        <ul>{hl_html}</ul>
      </div>

      <footer class="footer">
        <div>由 <a href="https://yinqijun.com" target="_blank" rel="noopener">Ethan</a> 制作 · 欢迎来我的个人主页一起玩，无限进步，共同拥抱 AGI</div>
        <div>想定制你的专属形象？点作者主页联系我</div>
      </footer>
    </section>
  </main>

  <script>
    function copyMacCmd(btn) {{
      var text = document.getElementById('macCmd').innerText;
      navigator.clipboard.writeText(text).then(function() {{
        btn.innerText = '已复制';
        setTimeout(function() {{ btn.innerText = '复制'; }}, 1800);
      }});
    }}

    // OS install tabs
    document.querySelectorAll('.os-tab').forEach(function(btn) {{
      btn.addEventListener('click', function() {{
        document.querySelectorAll('.os-tab').forEach(function(b) {{ b.classList.remove('active'); }});
        document.querySelectorAll('.os-panel').forEach(function(p) {{ p.classList.remove('active'); }});
        btn.classList.add('active');
        var panel = document.getElementById('panel-' + btn.getAttribute('data-os'));
        if (panel) panel.classList.add('active');
      }});
    }});

    // Interactive Desktop Mode Switcher + Live WebGL2 Face Squish
    (function initDesktopShowcase() {{
      var SCENES = {scene_map_json};
      var canvas = document.getElementById('petCanvas');
      var sceneImg = document.getElementById('petSceneImg');
      var fallback = document.getElementById('petFallback');
      var bubble = document.getElementById('petBubble');
      var currentMode = 'squish';

      function setTip(txt) {{
        if (!bubble) return;
        bubble.textContent = txt;
        bubble.style.transform = 'translateX(-50%) scale(1.04)';
        setTimeout(function() {{ bubble.style.transform = 'translateX(-50%) scale(1)'; }}, 160);
      }}

      document.querySelectorAll('.mode-tab').forEach(function(tab) {{
        tab.addEventListener('click', function() {{
          document.querySelectorAll('.mode-tab').forEach(function(t) {{ t.classList.remove('active'); }});
          tab.classList.add('active');
          var mode = tab.getAttribute('data-mode');
          currentMode = mode;
          if (mode === 'squish') {{
            if (sceneImg) sceneImg.classList.remove('show');
            if (canvas) canvas.style.opacity = '1';
            setTip('{html.escape(hero_bubble)}');
          }} else if (SCENES[mode]) {{
            if (canvas) canvas.style.opacity = '0';
            if (sceneImg) {{
              sceneImg.src = SCENES[mode].img;
              sceneImg.alt = SCENES[mode].title;
              sceneImg.classList.add('show');
            }}
            setTip('正在「' + SCENES[mode].title + '」，桌面版还会动起来哦');
          }}
        }});
      }});

      if (!canvas) return;
      var gl = canvas.getContext('webgl2', {{ premultipliedAlpha: true, antialias: true, alpha: true }});
      if (!gl) return;

      var GRID = 64, SPRING = 260, DAMPING = 11, SIGMA = 0.09;
      var vs = `#version 300 es
        in vec2 aUv;
        uniform vec2 uView;
        uniform vec3 uStage;
        uniform vec4 uGrab;
        uniform vec2 uGaze;
        out vec2 vUv;
        out float vStretch;
        void main() {{
          vec2 p = uStage.xy + aUv * uStage.z;
          vec2 dL = aUv - vec2(0.41, 0.435);
          vec2 dR = aUv - vec2(0.59, 0.435);
          float wEye = exp(-dot(dL, dL) / (2.0 * 0.044 * 0.044)) + exp(-dot(dR, dR) / (2.0 * 0.044 * 0.044));
          vec2 dF = aUv - vec2(0.5, 0.48);
          float wFace = exp(-dot(dF, dF) / (2.0 * 0.22 * 0.22));
          p += uGaze * uStage.z * (0.022 * wEye + 0.015 * wFace);
          vec2 d = aUv - uGrab.xy;
          float len = length(uGrab.zw) / uStage.z;
          float sig = ${{SIGMA}} * (1.0 + 0.35 * len);
          float w = exp(-dot(d, d) / (2.0 * sig * sig));
          p += uGrab.zw * w;
          vUv = aUv;
          vStretch = w * len;
          vec2 c = p / uView * 2.0 - 1.0;
          gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
        }}`;
      var fs = `#version 300 es
        precision highp float;
        in vec2 vUv;
        in float vStretch;
        uniform sampler2D uTex;
        uniform float uFlush;
        out vec4 outColor;
        void main() {{
          vec4 c = texture(uTex, vUv);
          float bottomFade = 1.0 - smoothstep(0.80, 0.97, vUv.y);
          float lowerZone = smoothstep(0.58, 0.74, vUv.y);
          float sideFade = 1.0 - smoothstep(0.25, 0.44, abs(vUv.x - 0.5));
          c *= bottomFade * mix(1.0, sideFade, lowerZone);
          vec3 rgb = c.a > 0.0 ? c.rgb / c.a : vec3(0.0);
          float skin = smoothstep(0.04, 0.16, rgb.r - rgb.b);
          float blush = clamp(vStretch * 0.9 + uFlush * 0.42, 0.0, 0.62) * skin;
          rgb *= mix(vec3(1.0), vec3(1.08, 0.58, 0.56), blush);
          outColor = vec4(rgb * c.a, c.a);
        }}`;

      function compile(type, src) {{
        var s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        return s;
      }}
      var prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(prog);

      var n = GRID + 1;
      var uv = new Float32Array(n * n * 2);
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {{
        uv[(y * n + x) * 2] = x / GRID;
        uv[(y * n + x) * 2 + 1] = y / GRID;
      }}
      var idx = new Uint16Array(GRID * GRID * 6);
      var k = 0;
      for (var y = 0; y < GRID; y++) for (var x = 0; x < GRID; x++) {{
        var a = y * n + x;
        idx[k++] = a; idx[k++] = a + 1; idx[k++] = a + n;
        idx[k++] = a + 1; idx[k++] = a + n + 1; idx[k++] = a + n;
      }}
      var vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      var vb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(prog, 'aUv');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      var ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

      var uView = gl.getUniformLocation(prog, 'uView');
      var uStage = gl.getUniformLocation(prog, 'uStage');
      var uGrab = gl.getUniformLocation(prog, 'uGrab');
      var uGaze = gl.getUniformLocation(prog, 'uGaze');
      var uFlush = gl.getUniformLocation(prog, 'uFlush');
      var uTex = gl.getUniformLocation(prog, 'uTex');

      var tex = gl.createTexture();
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function() {{
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (fallback) fallback.classList.add('hidden');
        requestAnimationFrame(loop);
      }};
      img.src = '{html.escape(hero_avatar)}';

      var w = 330, h = 326, dpr = Math.min(window.devicePixelRatio || 1, 2);
      var stage = {{ x: 35, y: 40, size: 260 }};
      function resize() {{
        var r = canvas.getBoundingClientRect();
        w = Math.max(1, r.width); h = Math.max(1, r.height);
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        var sz = Math.round(Math.min(w, h) * 0.84);
        stage = {{ x: (w - sz) / 2, y: (h - sz) / 2 + 16, size: sz }};
      }}
      resize();
      window.addEventListener('resize', resize);

      var grab = {{ down: false, pid: null, ax: 0.5, ay: 0.5, ox: 0, oy: 0, tx: 0, ty: 0, vx: 0, vy: 0 }};
      var gaze = {{ x: 0, y: 0, tx: 0, ty: 0 }};
      var flush = 0, lastT = 0;
      var lines = [
        '哎哟，真捏呀！下载桌面版还能拿锤子敲我',
        'Q 弹吧？桌面版还有 13 种表情和 5 个场景动作',
        '脸要被你拽变形啦，快带我回你的桌面吧',
        '轻点轻点，脸都红啦~ 点上面就能直接下载'
      ];
      var lineIdx = 0;

      canvas.addEventListener('pointerdown', function(e) {{
        if (currentMode !== 'squish') return;
        var r = canvas.getBoundingClientRect();
        var px = e.clientX - r.left, py = e.clientY - r.top;
        var u = (px - stage.x) / stage.size, v = (py - stage.y) / stage.size;
        if (u < 0.08 || u > 0.92 || v < 0.05 || v > 0.92) return;
        canvas.setPointerCapture(e.pointerId);
        grab.down = true; grab.pid = e.pointerId;
        grab.ax = u; grab.ay = v; grab.tx = 0; grab.ty = 0;
        setTip('唔唔唔——别拽太用力呀');
      }});

      window.addEventListener('pointermove', function(e) {{
        var r = canvas.getBoundingClientRect();
        var px = e.clientX - r.left, py = e.clientY - r.top;
        var gx = (px - (stage.x + stage.size * 0.5)) / (stage.size * 0.7);
        var gy = (py - (stage.y + stage.size * 0.44)) / (stage.size * 0.7);
        var glLen = Math.hypot(gx, gy);
        if (glLen > 1) {{ gx /= glLen; gy /= glLen; }}
        gaze.tx = gx; gaze.ty = gy;

        if (!grab.down || grab.pid !== e.pointerId) return;
        var dx = px - (stage.x + grab.ax * stage.size);
        var dy = py - (stage.y + grab.ay * stage.size);
        var lim = stage.size * 0.42;
        var dist = Math.hypot(dx, dy);
        if (dist > lim) {{ dx = dx / dist * lim; dy = dy / dist * lim; }}
        grab.tx = dx; grab.ty = dy;
      }});

      function release(e) {{
        if (!grab.down || (e && grab.pid !== e.pointerId)) return;
        grab.down = false; grab.pid = null; grab.tx = 0; grab.ty = 0;
        setTip(lines[lineIdx % lines.length]);
        lineIdx++;
      }}
      canvas.addEventListener('pointerup', release);
      canvas.addEventListener('pointercancel', release);

      function loop(t) {{
        requestAnimationFrame(loop);
        var dt = Math.min((t - (lastT || t)) / 1000, 1 / 30);
        lastT = t;
        if (grab.down) {{
          var kStep = Math.min(1, dt * 36);
          var nx = grab.ox + (grab.tx - grab.ox) * kStep;
          var ny = grab.oy + (grab.ty - grab.oy) * kStep;
          grab.vx = dt > 0 ? (nx - grab.ox) / dt : 0;
          grab.vy = dt > 0 ? (ny - grab.oy) / dt : 0;
          grab.ox = nx; grab.oy = ny;
          flush = Math.min(1, flush + dt * 0.7);
        }} else {{
          var hStep = dt / 3;
          for (var i = 0; i < 3; i++) {{
            grab.vx += (-SPRING * grab.ox - DAMPING * grab.vx) * hStep;
            grab.vy += (-SPRING * grab.oy - DAMPING * grab.vy) * hStep;
            grab.ox += grab.vx * hStep;
            grab.oy += grab.vy * hStep;
          }}
          flush = Math.max(0, flush - dt * 0.25);
        }}
        var gStep = Math.min(1, dt * 10);
        gaze.x += (gaze.tx - gaze.x) * gStep;
        gaze.y += (gaze.ty - gaze.y) * gStep;

        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(prog);
        gl.uniform2f(uView, w, h);
        gl.uniform3f(uStage, stage.x, stage.y, stage.size);
        gl.uniform4f(uGrab, grab.ax, grab.ay, grab.ox, grab.oy);
        gl.uniform2f(uGaze, gaze.x, gaze.y);
        gl.uniform1f(uFlush, flush);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(uTex, 0);
        gl.bindVertexArray(vao);
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
      }}
    }})();
  </script>
</body>
</html>'''


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--config", required=True, help="JSON config file")
    p.add_argument("--output", required=True, help="Output index.html path")
    args = p.parse_args()
    with open(args.config, "r", encoding="utf-8") as fp:
        cfg = json.load(fp)
    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    with open(args.output, "w", encoding="utf-8") as fp:
        fp.write(render_page(**cfg))
    print("Rendered", args.output)


if __name__ == "__main__":
    main()
