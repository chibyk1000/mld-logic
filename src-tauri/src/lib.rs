mod commands;
mod db;
mod sync;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            if app.config().plugins.0.contains_key("updater") {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
            }
            let state = db::init_app_state(app.handle())?;
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Users
            commands::users_list,
            commands::users_create,
            commands::users_login,
            // Online/Offline Auth & Cloud Sync
            sync::auth_get_session,
            sync::auth_check_connection,
            sync::auth_login,
            sync::auth_logout,
            sync::auth_update_profile,
            sync::sync_now,
            // Remote User Management & Activity Logs
            sync::remote_users_list,
            sync::remote_users_create,
            sync::remote_users_update,
            sync::remote_users_delete,
            sync::activity_list,
            sync::activity_record,
            sync::web_data_list,
            // Exports & Import
            commands::export_csv,
            commands::export_excel,
            commands::export_sql,
            commands::db_import,
            // Warehouses
            commands::warehouses_list,
            commands::warehouses_create,
            commands::warehouses_update,
            commands::warehouses_get,
            commands::warehouses_delete,
            commands::warehouse_list_products,
            commands::warehouse_transfer_stock,
            // Agents
            commands::agents_list,
            commands::agents_create,
            commands::agents_update,
            commands::agents_delete,
            commands::agents_get,
            // Clients
            commands::clients_create,
            commands::clients_list,
            commands::clients_stats,
            commands::clients_update,
            commands::clients_delete,
            commands::clients_get,
            // Vendors
            commands::vendors_create,
            commands::vendors_summary,
            commands::vendors_list,
            commands::vendors_update,
            commands::stats_vendor_performance,
            commands::vendors_delete,
            commands::vendors_get,
            commands::vendor_warehouse_add,
            commands::vendor_warehouse_remove,
            // Products
            commands::products_create,
            commands::products_delete,
            commands::products_update,
            commands::products_list,
            commands::products_get,
            // Inventory
            commands::inventory_set,
            commands::inventory_update_quantity,
            commands::inventory_list,
            commands::inventory_delete,
            commands::inventory_get,
            // Delivery Orders
            commands::orders_create,
            commands::orders_update_status,
            commands::orders_client_create,
            commands::orders_list,
            commands::orders_assign_agent,
            commands::orders_update,
            commands::orders_delete,
            commands::orders_get,
            // Remittances
            commands::remittances_list,
            commands::remittances_create,
            commands::remittances_add_payment,
            commands::remittances_get,
            commands::remittances_delete,
            commands::remittances_metrics,
            // Accounting
            commands::accounting_income,
            commands::accounting_expenses,
            commands::accounting_summary,
            commands::accounting_create_expense,
            // Dashboard
            commands::dashboard_metrics,
            commands::dashboard_shipments_analytics,
            commands::dashboard_orders_by_location,
            commands::dashboard_recent_entities,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
