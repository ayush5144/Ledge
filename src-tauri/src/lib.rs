mod devbridge;
mod index;
mod menu;
mod parse;
mod trash;
mod vault;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .manage(vault::AppState::default())
        .menu(|app| menu::build(app))
        .setup(|app| {
            #[cfg(target_os = "macos")]
            set_dock_icon();
            devbridge::start(app.handle().clone());
            Ok(())
        })
        .on_menu_event(|app, event| menu::on_event(app, event.id().as_ref()))
        .invoke_handler(tauri::generate_handler![
            vault::get_settings,
            vault::save_settings,
            vault::create_shelf,
            vault::forget_recent,
            vault::recent_vaults,
            vault::open_vault,
            vault::close_vault,
            vault::list_tree,
            vault::read_note,
            vault::write_note,
            vault::create_note,
            vault::create_folder,
            vault::rename_path,
            vault::move_path,
            vault::delete_path,
            vault::list_trash,
            vault::restore_trash,
            vault::purge_trash,
            vault::import_files,
            vault::restore_note,
            vault::note_list,
            vault::search,
            vault::backlinks,
            vault::unlinked_mentions,
            vault::graph,
            vault::tags,
            vault::resolve_link,
            devbridge::dev_focus,
            devbridge::dev_result,
            devbridge::dev_snapshot,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Ledge");
}

/// Show Ledge's icon in the Dock. Packaged apps get it from the bundle, but a development
/// build is a bare program, so macOS would otherwise show a generic or stale icon.
#[cfg(target_os = "macos")]
fn set_dock_icon() {
    use objc2::{AllocAnyThread, MainThreadMarker};
    use objc2_app_kit::{NSApplication, NSImage};
    use objc2_foundation::NSData;
    let Some(mtm) = MainThreadMarker::new() else { return };
    let data = NSData::with_bytes(include_bytes!("../icons/icon.png"));
    if let Some(image) = NSImage::initWithData(NSImage::alloc(), &data) {
        unsafe { NSApplication::sharedApplication(mtm).setApplicationIconImage(Some(&image)) };
    }
}
