mod index;
mod parse;
mod vault;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(vault::AppState::default())
        .invoke_handler(tauri::generate_handler![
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
            vault::note_list,
            vault::search,
            vault::backlinks,
            vault::graph,
            vault::tags,
            vault::resolve_link,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Ledge");
}
