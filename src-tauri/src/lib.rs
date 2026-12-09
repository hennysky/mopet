use hmac::{Hmac, Mac};
use sha2::{Digest, Sha256};
use std::process::Command;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, WebviewWindow,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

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

#[tauri::command]
fn hide_to_tray(window: WebviewWindow) -> Result<(), String> {
    window.hide().map_err(|e| e.to_string())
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
        .invoke_handler(tauri::generate_handler![
            set_click_through,
            hide_to_tray,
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

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running SquishPet");
}
