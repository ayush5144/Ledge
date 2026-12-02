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
