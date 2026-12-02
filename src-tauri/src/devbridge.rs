//! Development-only self-test bridge (like Dork's `--self-test`).
//!
//! When the app is a debug build started with `LEDGE_DEV_DIR=<folder>`:
//! - writing JavaScript to `<folder>/eval.js` runs it in the real app window
//!   (the file is consumed); whatever the script returns is written to `<folder>/result.txt`
//! - the script can call `invoke("dev_snapshot", { name })` to save a PNG of the window
//!   to `<folder>/<name>.png`. The app captures its own web view, so no screen-recording
//!   permission is needed.
//!
//! None of this exists in release builds: the commands return an error and nothing is watched.

use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn dev_dir() -> Option<PathBuf> {
    if !cfg!(debug_assertions) {
        return None;
    }
    std::env::var_os("LEDGE_DEV_DIR").map(PathBuf::from)
}

/// Start polling for scripts (debug builds with LEDGE_DEV_DIR only).
pub fn start(app: AppHandle) {
    let Some(dir) = dev_dir() else { return };
    let _ = std::fs::create_dir_all(&dir);
    eprintln!("[ledge] dev bridge watching {}", dir.display());
    std::thread::spawn(move || loop {
        std::thread::sleep(std::time::Duration::from_millis(150));
        let script = dir.join("eval.js");
        let Ok(code) = std::fs::read_to_string(&script) else { continue };
        let _ = std::fs::remove_file(&script);
        let Some(window) = app.get_webview_window("main") else { continue };
        // Run the script as an async function body; report its return value or error.
        let wrapped = format!(
            r#"(async () => {{
                const report = (text) => window.__TAURI_INTERNALS__.invoke("dev_result", {{ text }});
                try {{
                    const value = await (async () => {{ {code}
                    }})();
                    await report(typeof value === "string" ? value : JSON.stringify(value, null, 2));
                }} catch (e) {{
                    await report("ERROR: " + (e && e.stack ? e.stack : e));
                }}
            }})();"#
        );
        let _ = window.eval(&wrapped);
    });
}

/// Bring the window to the front so animation (graph physics, transitions) actually runs:
/// WebKit pauses requestAnimationFrame in windows hidden behind others.
#[tauri::command]
pub fn dev_focus(app: AppHandle) -> Result<(), String> {
    dev_dir().ok_or("dev bridge is off")?;
    let window = app.get_webview_window("main").ok_or("no window")?;
    window.show().map_err(|e| e.to_string())?;
    window.unminimize().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn dev_result(text: String) -> Result<(), String> {
    let dir = dev_dir().ok_or("dev bridge is off")?;
    std::fs::write(dir.join("result.txt"), text).map_err(|e| e.to_string())
}

/// Save a PNG snapshot of the main window's web content to `<LEDGE_DEV_DIR>/<name>.png`.
#[tauri::command]
pub async fn dev_snapshot(app: AppHandle, name: String) -> Result<String, String> {
    let dir = dev_dir().ok_or("dev bridge is off")?;
    if !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("invalid name".into());
    }
    let path = dir.join(format!("{name}.png"));
    let window = app.get_webview_window("main").ok_or("no window")?;
    snapshot(&window, &path)?;
    Ok(path.to_string_lossy().into_owned())
}

#[cfg(target_os = "macos")]
fn snapshot(window: &tauri::WebviewWindow, path: &std::path::Path) -> Result<(), String> {
    use block2::RcBlock;
    use objc2_app_kit::{NSBitmapImageFileType, NSBitmapImageRep, NSImage};
    use objc2_foundation::{NSDictionary, NSError};
    use objc2_web_kit::WKWebView;

    let (tx, rx) = std::sync::mpsc::channel::<Result<Vec<u8>, String>>();
    window
        .with_webview(move |wv| unsafe {
            let wk: &WKWebView = &*(wv.inner() as *const WKWebView);
            let block = RcBlock::new(move |img: *mut NSImage, _err: *mut NSError| {
                let png = (|| {
                    let img = img.as_ref().ok_or("no image")?;
                    let tiff = img.TIFFRepresentation().ok_or("no tiff")?;
                    let rep = NSBitmapImageRep::imageRepWithData(&tiff).ok_or("no bitmap")?;
                    let data = rep
                        .representationUsingType_properties(NSBitmapImageFileType::PNG, &NSDictionary::new())
                        .ok_or("no png")?;
                    Ok::<_, &str>(data.to_vec())
                })();
                let _ = tx.send(png.map_err(String::from));
            });
            wk.takeSnapshotWithConfiguration_completionHandler(None, &block);
        })
        .map_err(|e| e.to_string())?;
    let bytes = rx.recv_timeout(std::time::Duration::from_secs(5)).map_err(|e| e.to_string())??;
    std::fs::write(path, bytes).map_err(|e| e.to_string())
}

#[cfg(not(target_os = "macos"))]
fn snapshot(_window: &tauri::WebviewWindow, _path: &std::path::Path) -> Result<(), String> {
    Err("snapshots are only implemented on macOS".into())
}
