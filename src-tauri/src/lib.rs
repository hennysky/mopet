use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs;
use std::process::Command;
use std::time::{Duration, Instant};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, WebviewWindow,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

#[cfg(target_os = "macos")]
#[repr(C)]
#[derive(Copy, Clone)]
struct CGPoint {
    x: f64,
    y: f64,
}

#[cfg(target_os = "macos")]
#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGEventSourceCounterForEventType(source_state: i32, event_type: u32) -> u32;
    fn CGEventCreate(source: *const std::ffi::c_void) -> *mut std::ffi::c_void;
    fn CGEventGetLocation(event: *const std::ffi::c_void) -> CGPoint;
}

#[cfg(target_os = "macos")]
#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    fn CFRelease(cf: *const std::ffi::c_void);
}

#[derive(Clone, Serialize)]
struct GazePayload {
    gx: f64,
    gy: f64,
}

#[derive(Clone, Serialize)]
struct TypingPayload {
    keys: u32,
}

#[derive(Clone, Serialize)]
struct NowPlayingPayload {
    title: String,
    artist: String,
    app: String,
    #[serde(rename = "isChange")]
    is_change: bool,
}

#[cfg(target_os = "macos")]
fn get_macos_keydown_count() -> u32 {
    unsafe { CGEventSourceCounterForEventType(0, 10) }
}

#[cfg(target_os = "macos")]
fn get_macos_mouse_location() -> Option<(f64, f64)> {
    unsafe {
        let ev = CGEventCreate(std::ptr::null());
        if ev.is_null() {
            return None;
        }
        let pt = CGEventGetLocation(ev);
        CFRelease(ev as *const std::ffi::c_void);
        Some((pt.x, pt.y))
    }
}

#[cfg(target_os = "macos")]
fn is_process_running(name: &str) -> bool {
    Command::new("pgrep")
        .args(["-x", name])
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

#[cfg(target_os = "macos")]
fn run_osascript(script: &str) -> Option<String> {
    let out = Command::new("osascript").args(["-e", script]).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if s.is_empty() { None } else { Some(s) }
}

#[cfg(target_os = "macos")]
fn parse_song_title(raw: &str, app_label: &str) -> Option<(String, String)> {
    let mut cleaned = raw
        .trim()
        .trim_start_matches(['▶', '►', '♫', '♪', '🎵', '🎶', ' '])
        .trim()
        .to_string();
    for suffix in [
        " - QQ音乐",
        " - 网易云音乐",
        " - 汽水音乐",
        " - 波点音乐",
        " - YouTube Music",
        " - Spotify",
        " - Google Chrome",
        " - Microsoft Edge",
        " - Safari",
        " | QQ音乐",
        "｜QQ音乐",
        "_哔哩哔哩_bilibili",
    ] {
        if let Some(stripped) = cleaned.strip_suffix(suffix) {
            cleaned = stripped.trim().to_string();
        }
    }
    if cleaned.is_empty()
        || cleaned == app_label
        || cleaned == "QQMusic"
        || cleaned == "NeteaseMusic"
        || cleaned == "SodaMusic"
        || cleaned == "QQ音乐-千万正版音乐海量无损曲库新歌热歌天天畅听的高品质音乐平台！"
    {
        return None;
    }
    if let Some((t, a)) = cleaned.split_once(" - ") {
        let title = t.trim().to_string();
        let artist = a.trim().to_string();
        if !title.is_empty() {
            return Some((title, artist));
        }
    }
    if let Some((t, a)) = cleaned.split_once(" — ") {
        let title = t.trim().to_string();
        let artist = a.trim().to_string();
        if !title.is_empty() {
            return Some((title, artist));
        }
    }
    None
}

#[cfg(target_os = "macos")]
fn detect_now_playing() -> Option<(String, String, String)> {
    // 1. Apple Music
    if is_process_running("Music") {
        if let Some(raw) = run_osascript(
            r#"tell application "Music" to if player state is playing then (name of current track & "|||" & artist of current track)"#,
        ) {
            if let Some((t, a)) = raw.split_once("|||") {
                let title = t.trim().to_string();
                let artist = a.trim().to_string();
                if !title.is_empty() {
                    return Some((title, artist, "Apple Music".to_string()));
                }
            }
        }
    }
    // 2. Spotify
    if is_process_running("Spotify") {
        if let Some(raw) = run_osascript(
            r#"tell application "Spotify" to if player state is playing then (name of current track & "|||" & artist of current track)"#,
        ) {
            if let Some((t, a)) = raw.split_once("|||") {
                let title = t.trim().to_string();
                let artist = a.trim().to_string();
                if !title.is_empty() {
                    return Some((title, artist, "Spotify".to_string()));
                }
            }
        }
    }
    // 3. Desktop Chinese Music Apps (QQ音乐 / 网易云音乐 / 汽水音乐 / 波点音乐) — inspect all windows
    for (proc_name, label) in [
        ("QQMusic", "QQ音乐"),
        ("NeteaseMusic", "网易云音乐"),
        ("SodaMusic", "汽水音乐"),
        ("BodianMusic", "波点音乐"),
    ] {
        if is_process_running(proc_name) {
            let script = format!(
                r#"tell application "System Events" to tell process "{}" to get name of every window"#,
                proc_name
            );
            if let Some(raw_list) = run_osascript(&script) {
                for win_title in raw_list.split(", ") {
                    if let Some((title, artist)) = parse_song_title(win_title, label) {
                        return Some((title, artist, label.to_string()));
                    }
                }
            }
        }
    }
    // 4. Web Music Players in Chrome / Edge (collect ALL matching tabs so homepage tab never shadows player tab!)
    for browser in ["Google Chrome", "Microsoft Edge"] {
        if is_process_running(browser) {
            let script = format!(
                r#"tell application "{}"
                    set out to ""
                    repeat with w in windows
                        repeat with t in tabs of w
                            set u to URL of t
                            if u contains "y.qq.com" or u contains "music.163.com" or u contains "music.youtube.com" or u contains "open.spotify.com" or u contains "music.douyin.com" then
                                set out to out & (title of t) & "|||"
                            end if
                        end repeat
                    end repeat
                    return out
                end tell"#,
                browser
            );
            if let Some(raw_tabs) = run_osascript(&script) {
                for tab_title in raw_tabs.split("|||") {
                    if let Some((title, artist)) = parse_song_title(tab_title, browser) {
                        return Some((title, artist, browser.to_string()));
                    }
                }
            }
        }
    }
    None
}

#[cfg(target_os = "windows")]
fn detect_now_playing() -> Option<(String, String, String)> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    let ps = r#"
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
Function Await($op, $t) { $m = $asTask.MakeGenericMethod($t); $task = $m.Invoke($null, @($op)); $task.Wait(1500) | Out-Null; $task.Result }
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$s = $mgr.GetCurrentSession()
if ($s -and $s.GetPlaybackInfo().PlaybackStatus -eq 'Playing') {
  $p = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
  if ($p.Title) { Write-Output ($p.Title + '|||' + $p.Artist) }
}
"#;
    let out = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", ps])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    let raw = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let (t, a) = raw.split_once("|||")?;
    let title = t.trim().to_string();
    let artist = a.trim().to_string();
    if title.is_empty() {
        None
    } else {
        Some((title, artist, "媒体播放".to_string()))
    }
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn detect_now_playing() -> Option<(String, String, String)> {
    None
}

fn spawn_ambient_monitors(app_handle: tauri::AppHandle) {
    // 1. High-frequency lightweight 360° Global Gaze tracker (macOS)
    #[cfg(target_os = "macos")]
    {
        let gaze_app = app_handle.clone();
        std::thread::spawn(move || {
            let mut last_gx = 0.0_f64;
            let mut last_gy = 0.0_f64;
            loop {
                std::thread::sleep(Duration::from_millis(70));
                if let Some(win) = gaze_app.get_webview_window("main") {
                    if !win.is_visible().unwrap_or(false) {
                        continue;
                    }
                    if let (Some((mx, my)), Ok(pos), Ok(size), Ok(scale)) = (
                        get_macos_mouse_location(),
                        win.outer_position(),
                        win.outer_size(),
                        win.scale_factor(),
                    ) {
                        let cx = (pos.x as f64 + size.width as f64 * 0.5) / scale;
                        let cy = (pos.y as f64 + size.height as f64 * 0.5) / scale;
                        let mut gx = (mx - cx) / 260.0;
                        let mut gy = (my - cy) / 260.0;
                        let len = (gx * gx + gy * gy).sqrt();
                        if len > 1.0 {
                            gx /= len;
                            gy /= len;
                        }
                        if (gx - last_gx).abs() > 0.025 || (gy - last_gy).abs() > 0.025 {
                            last_gx = gx;
                            last_gy = gy;
                            let _ = win.emit("pet-global-gaze", GazePayload { gx, gy });
                        }
                    }
                }
            }
        });
    }

    // 2. Typing burst & Music Now-Playing monitor (every 2s / 4s)
    std::thread::spawn(move || {
        #[cfg(target_os = "macos")]
        let mut last_key_count = get_macos_keydown_count();
        let mut last_typing_emit = Instant::now() - Duration::from_secs(60);
        let mut last_track: Option<(String, String)> = None;
        let mut tick: u64 = 0;

        loop {
            std::thread::sleep(Duration::from_secs(2));
            tick += 1;

            let Some(win) = app_handle.get_webview_window("main") else {
                continue;
            };
            if !win.is_visible().unwrap_or(false) {
                continue;
            }

            // Typing burst detection (macOS CoreGraphics counter — zero keystroke logging!)
            #[cfg(target_os = "macos")]
            {
                let now_count = get_macos_keydown_count();
                let delta = now_count.wrapping_sub(last_key_count);
                last_key_count = now_count;
                if delta >= 8 && delta < 500 && last_typing_emit.elapsed() >= Duration::from_secs(45) {
                    last_typing_emit = Instant::now();
                    let _ = win.emit("pet-typing-burst", TypingPayload { keys: delta });
                }
            }

            // Now Playing & Song-Change detection (every 4 seconds)
            if tick % 2 == 0 {
                if let Some((title, artist, app_name)) = detect_now_playing() {
                    let current = (title.clone(), artist.clone());
                    if last_track.as_ref() != Some(&current) {
                        let is_change = last_track.is_some();
                        last_track = Some(current);
                        let _ = win.emit(
                            "pet-now-playing",
                            NowPlayingPayload {
                                title,
                                artist,
                                app: app_name,
                                is_change,
                            },
                        );
                    }
                }
            }
        }
    });
}

type HmacSha256 = Hmac<Sha256>;

/// Keep this secret identical to `LICENSE_SECRET` in `scripts/keygen.py`!
/// Change it to your own private passphrase before releasing commercial builds.
const LICENSE_SECRET: &[u8] = b"SQUISHPET-ETHAN-2026-PRIVATE-SECRET-CHANGE-ME";

fn read_hardware_id() -> String {
    #[cfg(target_os = "macos")]
    {
        if let Ok(out) = Command::new("ioreg")
            .args(["-rd1", "-c", "IOPlatformExpertDevice"])
            .output()
        {
            let text = String::from_utf8_lossy(&out.stdout);
            for line in text.lines() {
                if line.contains("IOPlatformUUID") {
                    if let Some(val) = line.split('"').nth(3) {
                        return val.trim().to_string();
                    }
                }
            }
        }
    }

    #[cfg(target_os = "windows")]
    {
        if let Ok(out) = Command::new("reg")
            .args([
                "query",
                "HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Cryptography",
                "/v",
                "MachineGuid",
            ])
            .output()
        {
            let text = String::from_utf8_lossy(&out.stdout);
            for line in text.lines() {
                if line.contains("MachineGuid") {
                    if let Some(val) = line.split_whitespace().last() {
                        return val.trim().to_string();
                    }
                }
            }
        }
    }

    format!(
        "{}-{}",
        std::env::consts::OS,
        std::env::var("USER")
            .or_else(|_| std::env::var("USERNAME"))
            .unwrap_or_else(|_| "squishpet-host".to_string())
    )
}

fn compute_device_code() -> String {
    let hw = read_hardware_id();
    let mut hasher = Sha256::new();
    hasher.update(hw.as_bytes());
    let digest = hex::encode(hasher.finalize()).to_uppercase();
    format!("{}-{}", &digest[0..4], &digest[4..8])
}

fn compute_expected_key(device_code: &str) -> String {
    let mut mac = HmacSha256::new_from_slice(LICENSE_SECRET).expect("HMAC key length");
    mac.update(device_code.as_bytes());
    let digest = hex::encode(mac.finalize().into_bytes()).to_uppercase();
    format!("SP-{}-{}", &digest[0..4], &digest[4..8])
}

#[tauri::command]
fn get_device_code() -> String {
    compute_device_code()
}

#[tauri::command]
fn verify_activation(code: String) -> bool {
    let device = compute_device_code();
    let expected = compute_expected_key(&device);
    code.trim().to_uppercase() == expected
}

#[tauri::command]
fn set_click_through(window: WebviewWindow, ignore: bool) -> Result<(), String> {
    window
        .set_ignore_cursor_events(ignore)
        .map_err(|e| e.to_string())
}

#[derive(Serialize, Deserialize)]
struct PersistentPackPayload {
    pack_id: String,
    pet_json: String,
    assets: HashMap<String, String>,
}

#[tauri::command]
fn read_persistent_pack(app: tauri::AppHandle) -> Result<Option<PersistentPackPayload>, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("character_pack");
    let meta_path = dir.join("pack.json");
    if !meta_path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&meta_path).map_err(|e| e.to_string())?;
    let payload: PersistentPackPayload = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    Ok(Some(payload))
}

#[tauri::command]
fn save_persistent_pack(
    app: tauri::AppHandle,
    pack_id: String,
    pet_json: String,
    assets: HashMap<String, String>,
) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("character_pack");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let payload = PersistentPackPayload {
        pack_id,
        pet_json,
        assets,
    };
    let serialized = serde_json::to_string(&payload).map_err(|e| e.to_string())?;
    fs::write(dir.join("pack.json"), serialized).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn clear_persistent_pack(app: tauri::AppHandle) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("character_pack");
    if dir.exists() {
        let _ = fs::remove_dir_all(&dir);
    }
    Ok(())
}

#[tauri::command]
fn hide_to_tray(window: WebviewWindow) -> Result<(), String> {
    window.hide().map_err(|e| e.to_string())
}

/// Move window by logical delta (dx, dy), intentionally allowing the transparent outer padding
/// (~85px left/right/bottom) to extend past the monitor edges so the pet's visible body can
/// sit flush against the very left, right, bottom-left, and bottom-right screen edges!
#[tauri::command]
fn move_window_by(window: WebviewWindow, dx: f64, dy: f64) -> Result<(), String> {
    let scale = window.scale_factor().unwrap_or(1.0);
    let pos = window.outer_position().map_err(|e| e.to_string())?;
    let size = window.outer_size().map_err(|e| e.to_string())?;
    let mut nx = pos.x + (dx * scale).round() as i32;
    let mut ny = pos.y + (dy * scale).round() as i32;

    if let Ok(monitors) = window.available_monitors() {
        if !monitors.is_empty() {
            let mut min_mx = i32::MAX;
            let mut min_my = i32::MAX;
            let mut max_mx = i32::MIN;
            let mut max_my = i32::MIN;
            for m in monitors {
                let mp = m.position();
                let ms = m.size();
                min_mx = min_mx.min(mp.x);
                min_my = min_my.min(mp.y);
                max_mx = max_mx.max(mp.x + ms.width as i32);
                max_my = max_my.max(mp.y + ms.height as i32);
            }
            // Allow transparent outer window margin past monitor edges so the pet sits flush against corners/edges
            let over_x = (85.0 * scale).round() as i32;
            let over_bottom = (88.0 * scale).round() as i32;
            let over_top = (60.0 * scale).round() as i32;
            let min_x = min_mx - over_x;
            let max_x = max_mx - (size.width as i32) + over_x;
            let min_y = min_my - over_top;
            let max_y = max_my - (size.height as i32) + over_bottom;
            nx = nx.clamp(min_x, max_x.max(min_x));
            ny = ny.clamp(min_y, max_y.max(min_y));
        }
    }

    window
        .set_position(tauri::PhysicalPosition::new(nx, ny))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn resize_pet_window(window: WebviewWindow, width: f64, height: f64) -> Result<(), String> {
    let scale = window.scale_factor().unwrap_or(1.0);
    let old_pos = window
        .outer_position()
        .unwrap_or(tauri::PhysicalPosition::new(0, 0));
    let old_size = window
        .outer_size()
        .unwrap_or(tauri::PhysicalSize::new((300.0 * scale) as u32, (330.0 * scale) as u32));

    let new_w = (width * scale).round() as i32;
    let new_h = (height * scale).round() as i32;
    let center_x = old_pos.x + (old_size.width as i32) / 2;
    let center_y = old_pos.y + (old_size.height as i32) / 2;
    let mut new_x = center_x - new_w / 2;
    let mut new_y = center_y - new_h / 2;

    if let Ok(Some(monitor)) = window.current_monitor() {
        let mon_pos = monitor.position();
        let mon_size = monitor.size();
        let min_x = mon_pos.x;
        let min_y = mon_pos.y;
        let max_x = mon_pos.x + (mon_size.width as i32) - new_w;
        let max_y = mon_pos.y + (mon_size.height as i32) - new_h;
        if max_x >= min_x {
            new_x = new_x.clamp(min_x, max_x);
        }
        if max_y >= min_y {
            new_y = new_y.clamp(min_y, max_y);
        }
    }

    let _ = window.set_size(tauri::PhysicalSize::new(new_w as u32, new_h as u32));
    let _ = window.set_position(tauri::PhysicalPosition::new(new_x, new_y));
    Ok(())
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://") || trimmed.starts_with("http://")) {
        return Err("Only http/https URLs are allowed".to_string());
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("cmd")
            .args(["/C", "start", "", trimmed])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn toggle_pet_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let visible = window.is_visible().unwrap_or(true);
        if visible {
            let _ = window.hide();
        } else {
            let _ = window.show();
            let _ = window.set_focus();
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            set_click_through,
            read_persistent_pack,
            save_persistent_pack,
            clear_persistent_pack,
            hide_to_tray,
            move_window_by,
            resize_pet_window,
            get_device_code,
            verify_activation,
            open_external_url
        ])
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        if shortcut.matches(Modifiers::SUPER | Modifiers::SHIFT, Code::KeyH)
                            || shortcut.matches(Modifiers::CONTROL | Modifiers::SHIFT, Code::KeyH)
                        {
                            toggle_pet_window(app);
                        }
                    }
                })
                .build(),
        )
        .setup(|app| {
            // Live cleanly in macOS top Menu Bar / Tray instead of occupying a permanent Dock slot
            #[cfg(target_os = "macos")]
            let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            let toggle_item =
                MenuItem::with_id(app, "toggle", "显示 / 隐藏桌宠 (Boss Key)", true, None::<&str>)?;
            let bighead_item =
                MenuItem::with_id(app, "mode_bighead", "🎭 切换：大头解压模式", true, None::<&str>)?;
            let scene_item =
                MenuItem::with_id(app, "mode_scene", "🪑 切换：场景陪伴模式", true, None::<&str>)?;
            let reset_click_item =
                MenuItem::with_id(app, "reset_click", "🖱️ 恢复鼠标交互", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "退出 捏捏宠 MoPet", true, None::<&str>)?;

            let menu = Menu::with_items(
                app,
                &[
                    &toggle_item,
                    &bighead_item,
                    &scene_item,
                    &reset_click_item,
                    &quit_item,
                ],
            )?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .show_menu_on_left_click(false);
            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _tray = tray_builder
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "toggle" => toggle_pet_window(app),
                    "mode_bighead" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.emit("tray-route", "bighead");
                        }
                    }
                    "mode_scene" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.emit("tray-route", "scene");
                        }
                    }
                    "reset_click" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.set_ignore_cursor_events(false);
                        }
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_pet_window(tray.app_handle());
                    }
                })
                .build(app)?;

            #[cfg(target_os = "macos")]
            let boss_key = Shortcut::new(Some(Modifiers::SUPER | Modifiers::SHIFT), Code::KeyH);
            #[cfg(not(target_os = "macos"))]
            let boss_key = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyH);
            let _ = app.global_shortcut().register(boss_key);

            // Spawn cleanly at the bottom-right corner of the primary monitor on launch
            if let Some(window) = app.get_webview_window("main") {
                if let Ok(Some(monitor)) = window.current_monitor() {
                    let mon_pos = monitor.position();
                    let mon_size = monitor.size();
                    let scale = monitor.scale_factor();
                    let win_w = (360.0 * scale) as i32;
                    let win_h = (410.0 * scale) as i32;
                    let margin = (8.0 * scale) as i32;
                    let x = (mon_pos.x + mon_size.width as i32 - win_w - margin).max(mon_pos.x);
                    let y = (mon_pos.y + mon_size.height as i32 - win_h - margin - (16.0 * scale) as i32).max(mon_pos.y);
                    let _ = window.set_position(tauri::PhysicalPosition::new(x, y));
                }
            }

            spawn_ambient_monitors(app.handle().clone());

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running SquishPet");
}
