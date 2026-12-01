//! Native menu bar. Custom items emit a `menu` event with their id; the UI handles it.

use tauri::menu::{AboutMetadata, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Runtime};

fn item<R: Runtime>(app: &AppHandle<R>, id: &str, text: &str, accel: Option<&str>) -> tauri::Result<MenuItem<R>> {
    MenuItem::with_id(app, id, text, true, accel)
}

pub fn build<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let about = AboutMetadata {
        name: Some("Ledge".into()),
        version: Some(app.package_info().version.to_string()),
        comments: Some("An open-source, local-first knowledge base.".into()),
        license: Some("MIT".into()),
        ..Default::default()
    };
    let sep = || PredefinedMenuItem::separator(app);

    let app_menu = Submenu::with_items(
        app,
        "Ledge",
        true,
        &[
            &PredefinedMenuItem::about(app, Some("About Ledge"), Some(about))?,
            &sep()?,
            &item(app, "settings", "Settings…", Some("CmdOrCtrl+,"))?,
            &sep()?,
            &PredefinedMenuItem::services(app, None)?,
            &sep()?,
            &PredefinedMenuItem::hide(app, None)?,
            &PredefinedMenuItem::hide_others(app, None)?,
            &PredefinedMenuItem::show_all(app, None)?,
            &sep()?,
            &PredefinedMenuItem::quit(app, None)?,
        ],
    )?;

    let file = Submenu::with_items(
        app,
        "File",
        true,
        &[
            &item(app, "new-note", "New Note", Some("CmdOrCtrl+N"))?,
            &item(app, "new-folder", "New Folder", Some("CmdOrCtrl+Shift+N"))?,
            &item(app, "new-tab", "New Tab", Some("CmdOrCtrl+T"))?,
            &sep()?,
            &item(app, "quick-switcher", "Open Note…", Some("CmdOrCtrl+O"))?,
            &sep()?,
            &item(app, "open-shelf", "Open Shelf…", Some("CmdOrCtrl+Shift+O"))?,
            &item(app, "new-shelf", "New Shelf…", None)?,
            &item(app, "close-shelf", "Close Shelf", None)?,
            &sep()?,
            &item(app, "close-tab", "Close Tab", Some("CmdOrCtrl+W"))?,
            &item(app, "close-window", "Close Window", Some("CmdOrCtrl+Shift+W"))?,
        ],
    )?;

    // Undo/redo are left to the editor's own history (native items would bypass it).
    let edit = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
            &sep()?,
            &item(app, "search", "Search All Notes", Some("CmdOrCtrl+Shift+F"))?,
        ],
    )?;

    let view = Submenu::with_items(
        app,
        "View",
        true,
        &[
            &item(app, "graph", "Graph View", Some("CmdOrCtrl+G"))?,
            &sep()?,
            &item(app, "split-right", "Split Right", Some("CmdOrCtrl+\\"))?,
            &item(app, "split-down", "Split Down", Some("CmdOrCtrl+Shift+\\"))?,
            &sep()?,
            &item(app, "next-tab", "Next Tab", Some("Ctrl+Tab"))?,
            &item(app, "prev-tab", "Previous Tab", Some("Ctrl+Shift+Tab"))?,
            &sep()?,
            &item(app, "toggle-left", "Toggle Sidebar", Some("CmdOrCtrl+Alt+["))?,
            &item(app, "toggle-right", "Toggle Right Panel", Some("CmdOrCtrl+Alt+]"))?,
            &sep()?,
            &item(app, "back", "Back", Some("CmdOrCtrl+Alt+Left"))?,
            &item(app, "forward", "Forward", Some("CmdOrCtrl+Alt+Right"))?,
            &sep()?,
            &PredefinedMenuItem::fullscreen(app, None)?,
        ],
    )?;

    let window = Submenu::with_items(
        app,
        "Window",
        true,
        &[&PredefinedMenuItem::minimize(app, None)?, &PredefinedMenuItem::maximize(app, None)?],
    )?;

    Menu::with_items(app, &[&app_menu, &file, &edit, &view, &window])
}

pub fn on_event<R: Runtime>(app: &AppHandle<R>, id: &str) {
    let _ = app.emit("menu", id.to_string());
}
