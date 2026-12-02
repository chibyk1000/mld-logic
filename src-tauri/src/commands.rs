use crate::db::{
    is_valid_identifier, json_to_sql_value, query_all, query_one, AppState,
};
use rusqlite::{params, params_from_iter, types::Value as SqlValue, Connection, OptionalExtension};
use rust_xlsxwriter::Workbook;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::fs;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::State;
use uuid::Uuid;

fn ok(data: impl Serialize) -> Value {
    json!({ "success": true, "data": data })
}

fn fail(error: impl Into<String>) -> Value {
    json!({ "success": false, "error": error.into() })
}

fn now_millis() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

fn val_as_str(v: Option<&Value>) -> Option<String> {
    match v {
        Some(Value::String(s)) => Some(s.clone()),
        Some(Value::Number(n)) => Some(n.to_string()),
        _ => None,
    }
}

fn val_as_trimmed_non_empty(v: Option<&Value>) -> Option<String> {
    val_as_str(v).and_then(|s| {
        let trimmed = s.trim().to_string();
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed)
        }
    })
}

fn val_as_f64(v: Option<&Value>) -> f64 {
    match v {
        Some(Value::Number(n)) => n.as_f64().unwrap_or(0.0),
        Some(Value::String(s)) => s.trim().parse::<f64>().unwrap_or(0.0),
        _ => 0.0,
    }
}

fn val_as_i64(v: Option<&Value>) -> i64 {
    match v {
        Some(Value::Number(n)) => n.as_i64().or_else(|| n.as_f64().map(|f| f as i64)).unwrap_or(0),
        Some(Value::String(s)) => s.trim().parse::<i64>().unwrap_or(0),
        Some(Value::Bool(b)) => i64::from(*b),
        _ => 0,
    }
}

fn dynamic_update(
    conn: &Connection,
    table: &str,
    id: &str,
    data: &Map<String, Value>,
    has_updated_at: bool,
) -> Result<usize, String> {
    if !is_valid_identifier(table) {
        return Err("Invalid table name".into());
    }

    let mut fields = Vec::new();
    let mut values: Vec<SqlValue> = Vec::new();

    for (k, v) in data {
        if k == "id" || !is_valid_identifier(k) {
            continue;
        }
        fields.push(format!("\"{k}\" = ?"));
        values.push(json_to_sql_value(v));
    }

    if fields.is_empty() {
        return Err("No data to update".into());
    }

    values.push(SqlValue::Text(id.to_string()));

    let set_clause = if has_updated_at {
        format!("{}, updatedAt = CURRENT_TIMESTAMP", fields.join(", "))
    } else {
        fields.join(", ")
    };

    let sql = format!("UPDATE \"{table}\" SET {set_clause} WHERE id = ?");
    conn.execute(&sql, params_from_iter(values))
        .map_err(|e| e.to_string())
}

// =============================================================
// USERS
// =============================================================

#[tauri::command]
pub fn users_list(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    match query_all(
        &conn,
        r#"SELECT id, email, createdAt, updatedAt FROM "User""#,
        &[],
    ) {
        Ok(users) => ok(users),
        Err(e) => {
            eprintln!("users_list error: {e}");
            fail("Failed to fetch users")
        }
    }
}

#[tauri::command]
pub fn users_create(state: State<'_, AppState>, email: String, password: String) -> Value {
    if email.trim().is_empty() || password.is_empty() {
        return fail("Email & password required");
    }

    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let exists: Option<String> = match conn
        .query_row(
            r#"SELECT id FROM "User" WHERE email = ?1"#,
            params![email],
            |r| r.get(0),
        )
        .optional()
    {
        Ok(v) => v,
        Err(e) => {
            eprintln!("users_create check error: {e}");
            return fail("Failed to create user");
        }
    };

    if exists.is_some() {
        return fail("User already exists");
    }

    let hashed = match bcrypt::hash(&password, 10) {
        Ok(h) => h,
        Err(e) => {
            eprintln!("bcrypt hash error: {e}");
            return fail("Failed to create user");
        }
    };

    let id = Uuid::new_v4().to_string();
    if let Err(e) = conn.execute(
        r#"INSERT INTO "User" (id, email, password) VALUES (?1, ?2, ?3)"#,
        params![id, email, hashed],
    ) {
        eprintln!("users_create insert error: {e}");
        return fail("Failed to create user");
    }

    ok(json!({ "id": id, "email": email }))
}

#[tauri::command]
pub fn users_login(state: State<'_, AppState>, email: String, password: String) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let user: Option<(String, String, String)> = match conn
        .query_row(
            r#"SELECT id, email, password FROM "User" WHERE email = ?1"#,
            params![email],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()
    {
        Ok(u) => u,
        Err(e) => {
            eprintln!("users_login error: {e}");
            return fail("Failed to login");
        }
    };

    let Some((id, user_email, password_hash)) = user else {
        return fail("Invalid details or password");
    };

    match bcrypt::verify(&password, &password_hash) {
        Ok(true) => ok(json!({ "id": id, "email": user_email })),
        Ok(false) => fail("Invalid details or password"),
        Err(e) => {
            eprintln!("bcrypt verify error: {e}");
            fail("Failed to login")
        }
    }
}

// =============================================================
// EXPORTS & IMPORT
// =============================================================

#[tauri::command]
pub fn export_csv(state: State<'_, AppState>, table_name: String) -> Value {
    if !is_valid_identifier(&table_name) {
        return json!({ "error": "Invalid table name" });
    }
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return json!({ "error": "Database lock error" }),
    };

    let sql = format!("SELECT * FROM \"{table_name}\"");
    let rows = match query_all(&conn, &sql, &[]) {
        Ok(r) => r,
        Err(e) => {
            eprintln!("export_csv error: {e}");
            return json!({ "error": "Failed to export CSV" });
        }
    };

    if rows.is_empty() {
        return json!({ "error": "No data to export" });
    }

    let headers: Vec<String> = rows[0].keys().cloned().collect();
    let file_path = state
        .export_dir
        .join(format!("{table_name}-{}.csv", now_millis()));

    let mut wtr = match csv::Writer::from_path(&file_path) {
        Ok(w) => w,
        Err(e) => {
            eprintln!("export_csv writer error: {e}");
            return json!({ "error": "Failed to export CSV" });
        }
    };

    if wtr.write_record(&headers).is_err() {
        return json!({ "error": "Failed to export CSV" });
    }

    for row in &rows {
        let record: Vec<String> = headers
            .iter()
            .map(|k| match row.get(k) {
                Some(Value::Null) | None => String::new(),
                Some(Value::String(s)) => s.clone(),
                Some(other) => other.to_string(),
            })
            .collect();
        if wtr.write_record(&record).is_err() {
            return json!({ "error": "Failed to export CSV" });
        }
    }

    let _ = wtr.flush();
    json!({ "path": file_path.to_string_lossy() })
}

#[tauri::command]
pub fn export_excel(state: State<'_, AppState>, table_name: String) -> Value {
    if !is_valid_identifier(&table_name) {
        return json!({ "error": "Invalid table name" });
    }
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return json!({ "error": "Database lock error" }),
    };

    let sql = format!("SELECT * FROM \"{table_name}\"");
    let rows = match query_all(&conn, &sql, &[]) {
        Ok(r) => r,
        Err(e) => {
            eprintln!("export_excel error: {e}");
            return json!({ "error": "Failed to export Excel" });
        }
    };

    if rows.is_empty() {
        return json!({ "error": "No data to export" });
    }

    let headers: Vec<String> = rows[0].keys().cloned().collect();
    let mut workbook = Workbook::new();
    let worksheet = workbook.add_worksheet();
    let _ = worksheet.set_name(&table_name);

    for (col_idx, header) in headers.iter().enumerate() {
        let col = col_idx as u16;
        let _ = worksheet.set_column_width(col, 20);
        let _ = worksheet.write_string(0, col, header);
    }

    for (row_idx, row) in rows.iter().enumerate() {
        let r = (row_idx + 1) as u32;
        for (col_idx, key) in headers.iter().enumerate() {
            let c = col_idx as u16;
            match row.get(key) {
                Some(Value::Null) | None => {}
                Some(Value::Number(n)) => {
                    if let Some(f) = n.as_f64() {
                        let _ = worksheet.write_number(r, c, f);
                    }
                }
                Some(Value::Bool(b)) => {
                    let _ = worksheet.write_boolean(r, c, *b);
                }
                Some(Value::String(s)) => {
                    let _ = worksheet.write_string(r, c, s);
                }
                Some(other) => {
                    let _ = worksheet.write_string(r, c, other.to_string());
                }
            }
        }
    }

    let file_path = state
        .export_dir
        .join(format!("{table_name}-{}.xlsx", now_millis()));

    if let Err(e) = workbook.save(&file_path) {
        eprintln!("export_excel save error: {e}");
        return json!({ "error": "Failed to export Excel" });
    }

    json!({ "path": file_path.to_string_lossy() })
}

#[tauri::command]
pub fn export_sql(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return json!({ "error": "Database lock error" }),
    };

    let tables = match query_all(
        &conn,
        r#"SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT IN ('__drizzle_migrations', 'SyncState')"#,
        &[],
    ) {
        Ok(t) => t,
        Err(e) => {
            eprintln!("export_sql tables error: {e}");
            return json!({ "error": "Failed to export SQL" });
        }
    };

    let mut sql_dump = String::from("BEGIN TRANSACTION;\n\n");

    for t in tables {
        let Some(Value::String(name)) = t.get("name") else {
            continue;
        };
        if !is_valid_identifier(name) {
            continue;
        }
        let rows = match query_all(&conn, &format!("SELECT * FROM \"{name}\""), &[]) {
            Ok(r) => r,
            Err(_) => continue,
        };
        for row in rows {
            let columns: Vec<String> = row.keys().cloned().collect();
            let values: Vec<String> = columns
                .iter()
                .map(|k| match row.get(k) {
                    Some(Value::Null) | None => "NULL".to_string(),
                    Some(Value::String(s)) => format!("'{}'", s.replace('\'', "''")),
                    Some(other) => format!("'{}'", other.to_string().replace('\'', "''")),
                })
                .collect();
            sql_dump.push_str(&format!(
                "INSERT INTO \"{}\" ({}) VALUES ({});\n",
                name,
                columns.join(", "),
                values.join(", ")
            ));
        }
        sql_dump.push('\n');
    }

    sql_dump.push_str("COMMIT;");

    let file_path = state.export_dir.join(format!("backup-{}.sql", now_millis()));
    if let Err(e) = fs::write(&file_path, sql_dump) {
        eprintln!("export_sql write error: {e}");
        return json!({ "error": "Failed to export SQL" });
    }

    json!({ "path": file_path.to_string_lossy() })
}

#[tauri::command]
pub fn db_import(state: State<'_, AppState>, name: String, buffer: Vec<u8>) -> Value {
    let safe_name = std::path::Path::new(&name)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("import.db");
    let temp_path = std::env::temp_dir().join(format!("{}_{}", now_millis(), safe_name));

    if let Err(e) = fs::write(&temp_path, &buffer) {
        eprintln!("db_import temp write error: {e}");
        return json!({ "success": false, "error": "Database import failed" });
    }

    let mut conn_guard = match state.db.lock() {
        Ok(c) => c,
        Err(_) => {
            let _ = fs::remove_file(&temp_path);
            return json!({ "success": false, "error": "Database lock error" });
        }
    };

    if safe_name.ends_with(".db") {
        let res = (|| -> Result<(), String> {
            let src = Connection::open(&temp_path).map_err(|e| e.to_string())?;
            {
                let backup = rusqlite::backup::Backup::new(&src, &mut conn_guard)
                    .map_err(|e| e.to_string())?;
                backup
                    .run_to_completion(100, std::time::Duration::from_millis(10), None)
                    .map_err(|e| e.to_string())?;
            }
            crate::db::init_schema(&conn_guard).map_err(|e| e.to_string())?;
            Ok(())
        })();
        let _ = fs::remove_file(&temp_path);
        return match res {
            Ok(()) => json!({ "success": true }),
            Err(e) => {
                eprintln!("DB IMPORT (.db) FAILED: {e}");
                json!({ "success": false, "error": "Database import failed" })
            }
        };
    }

    if safe_name.ends_with(".sql") {
        let sql = match fs::read_to_string(&temp_path) {
            Ok(s) => s,
            Err(e) => {
                let _ = fs::remove_file(&temp_path);
                eprintln!("DB IMPORT (.sql read) FAILED: {e}");
                return json!({ "success": false, "error": "Database import failed" });
            }
        };
        let _ = fs::remove_file(&temp_path);

        let _ = conn_guard.execute_batch("PRAGMA foreign_keys = OFF;");
        let clear_res = conn_guard.execute_batch(
            r#"
            DELETE FROM "DeliveryOrderProduct";
            DELETE FROM "RemittancePayment";
            DELETE FROM "RemittanceOrder";
            DELETE FROM "StockTransferLog";
            DELETE FROM "Expense";
            DELETE FROM "VendorOnWarehouse";
            DELETE FROM "User";
            DELETE FROM "Warehouse";
            DELETE FROM "Vendor";
            DELETE FROM "Product";
            DELETE FROM "Inventory";
            DELETE FROM "DeliveryOrder";
            DELETE FROM "Remittance";
            DELETE FROM "Agent";
            DELETE FROM "Client";
            "#,
        );

        if let Err(e) = clear_res {
            let _ = conn_guard.execute_batch("PRAGMA foreign_keys = ON;");
            eprintln!("DB IMPORT clear error: {e}");
            return json!({ "success": false, "error": "Database import failed" });
        }

        let has_seq: Option<String> = conn_guard
            .query_row(
                "SELECT name FROM sqlite_master WHERE type='table' AND name='sqlite_sequence'",
                [],
                |r| r.get(0),
            )
            .optional()
            .unwrap_or(None);
        if has_seq.is_some() {
            let _ = conn_guard.execute_batch("DELETE FROM sqlite_sequence;");
        }

        let exec_res = conn_guard.execute_batch(&sql);
        let _ = conn_guard.execute_batch("PRAGMA foreign_keys = ON;");

        return match exec_res {
            Ok(()) => json!({ "success": true }),
            Err(e) => {
                eprintln!("DB IMPORT (.sql exec) FAILED: {e}");
                json!({ "success": false, "error": "Database import failed" })
            }
        };
    }

    let _ = fs::remove_file(&temp_path);
    json!({ "success": false, "error": "Unsupported file type" })
}

// =============================================================
// WAREHOUSES
// =============================================================

fn hydrate_warehouse(conn: &Connection, mut wh: Map<String, Value>) -> rusqlite::Result<Map<String, Value>> {
    let wh_id = wh
        .get("id")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_string();
    let agents = query_all(
        conn,
        r#"SELECT * FROM "Agent" WHERE warehouseId = ?1"#,
        params![wh_id],
    )?;
    let inventories = query_all(
        conn,
        r#"SELECT * FROM "Inventory" WHERE warehouseId = ?1"#,
        params![wh_id],
    )?;
    let vendors = query_all(
        conn,
        r#"
        SELECT v.*
        FROM "Vendor" v
        JOIN "VendorOnWarehouse" vw ON vw.vendorId = v.id
        WHERE vw.warehouseId = ?1
        "#,
        params![wh_id],
    )?;
    wh.insert("agents".into(), json!(agents));
    wh.insert("inventories".into(), json!(inventories));
    wh.insert("vendors".into(), json!(vendors));
    Ok(wh)
}

#[tauri::command]
pub fn warehouses_list(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    let res = (|| -> rusqlite::Result<Vec<Map<String, Value>>> {
        let warehouses = query_all(&conn, r#"SELECT * FROM "Warehouse""#, &[])?;
        let mut out = Vec::with_capacity(warehouses.len());
        for wh in warehouses {
            out.push(hydrate_warehouse(&conn, wh)?);
        }
        Ok(out)
    })();
    match res {
        Ok(list) => ok(list),
        Err(e) => {
            eprintln!("warehouses_list error: {e}");
            fail("Failed to fetch warehouses")
        }
    }
}

#[tauri::command]
pub fn warehouses_create(state: State<'_, AppState>, data: Map<String, Value>) -> Value {
    let Some(name) = val_as_trimmed_non_empty(data.get("name")) else {
        return fail("Warehouse name is required");
    };
    let Some(location) = val_as_trimmed_non_empty(data.get("location")) else {
        return fail("Location is required");
    };
    let capacity = val_as_i64(data.get("capacity"));
    let description = val_as_trimmed_non_empty(data.get("description"));

    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let existing: Option<String> = conn
        .query_row(
            r#"SELECT id FROM "Warehouse" WHERE LOWER(name) = LOWER(?1) AND LOWER(location) = LOWER(?2)"#,
            params![name, location],
            |r| r.get(0),
        )
        .optional()
        .unwrap_or(None);

    if existing.is_some() {
        return fail("Warehouse already exists for this location");
    }

    let id = Uuid::new_v4().to_string();
    if let Err(e) = conn.execute(
        r#"
        INSERT INTO "Warehouse" (id, name, location, capacity, description, items, status)
        VALUES (?1, ?2, ?3, ?4, ?5, 0, 'active')
        "#,
        params![id, name, location, capacity, description],
    ) {
        eprintln!("warehouses_create error: {e}");
        return fail("Failed to create warehouse");
    }

    match query_one(&conn, r#"SELECT * FROM "Warehouse" WHERE id = ?1"#, params![id]) {
        Ok(Some(wh)) => ok(wh),
        _ => fail("Failed to create warehouse"),
    }
}

#[tauri::command]
pub fn warehouses_update(
    state: State<'_, AppState>,
    id: String,
    data: Map<String, Value>,
) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    if let Err(e) = dynamic_update(&conn, "Warehouse", &id, &data, true) {
        if e == "No data to update" {
            return fail(e);
        }
        eprintln!("warehouses_update error: {e}");
        return fail("Failed to update warehouse");
    }

    match query_one(&conn, r#"SELECT * FROM "Warehouse" WHERE id = ?1"#, params![id]) {
        Ok(Some(wh)) => ok(wh),
        _ => fail("Failed to update warehouse"),
    }
}

#[tauri::command]
pub fn warehouses_get(state: State<'_, AppState>, id: String) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    match query_one(&conn, r#"SELECT * FROM "Warehouse" WHERE id = ?1"#, params![id]) {
        Ok(Some(wh)) => match hydrate_warehouse(&conn, wh) {
            Ok(hydrated) => ok(hydrated),
            Err(_) => fail("Failed to fetch warehouse"),
        },
        Ok(None) => fail("Warehouse not found"),
        Err(_) => fail("Failed to fetch warehouse"),
    }
}

#[tauri::command]
pub fn warehouses_delete(state: State<'_, AppState>, id: String) -> Value {
    let mut conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    let res = (|| -> rusqlite::Result<()> {
        let tx = conn.transaction()?;
        tx.execute(
            r#"DELETE FROM "StockTransferLog" WHERE fromWarehouseId = ?1 OR toWarehouseId = ?1"#,
            params![id],
        )?;
        tx.execute(r#"DELETE FROM "Inventory" WHERE warehouseId = ?1"#, params![id])?;
        tx.execute(
            r#"UPDATE "DeliveryOrder" SET warehouseId = NULL WHERE warehouseId = ?1"#,
            params![id],
        )?;
        tx.execute(r#"DELETE FROM "Warehouse" WHERE id = ?1"#, params![id])?;
        tx.commit()?;
        Ok(())
    })();
    match res {
        Ok(()) => ok(true),
        Err(e) => {
            eprintln!("warehouses_delete error: {e}");
            fail("Failed to delete warehouse")
        }
    }
}

#[tauri::command]
pub fn warehouse_list_products(state: State<'_, AppState>, warehouse_id: String) -> Value {
    if warehouse_id.trim().is_empty() {
        return fail("warehouseId is required");
    }
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return json!({ "error": "Database lock error" }),
    };

    match query_all(
        &conn,
        r#"
        SELECT 
          p.id AS productId,
          p.name AS productName,
          p.price,
          i.quantity
        FROM "Inventory" i
        INNER JOIN "Product" p ON p.id = i.productId
        WHERE i.warehouseId = ?1
        "#,
        params![warehouse_id],
    ) {
        Ok(products) => json!({ "data": products }),
        Err(e) => {
            eprintln!("warehouse_list_products error: {e}");
            json!({ "error": "Failed to list warehouse products" })
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferProductItem {
    pub id: String,
    pub quantity: i64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferStockPayload {
    pub from_warehouse_id: String,
    pub to_warehouse_id: String,
    pub products: Vec<TransferProductItem>,
    pub note: Option<String>,
}

#[tauri::command]
pub fn warehouse_transfer_stock(
    state: State<'_, AppState>,
    payload: TransferStockPayload,
) -> Value {
    let mut conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return json!({ "error": "Database lock error" }),
    };

    let tx = match conn.transaction() {
        Ok(t) => t,
        Err(e) => {
            eprintln!("transfer_stock tx error: {e}");
            return json!({ "error": "Failed to transfer stock" });
        }
    };

    for product in &payload.products {
        let from_inv: Option<(i64, String)> = match tx
            .query_row(
                r#"SELECT quantity, vendorId FROM "Inventory" WHERE warehouseId = ?1 AND productId = ?2"#,
                params![payload.from_warehouse_id, product.id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
        {
            Ok(v) => v,
            Err(e) => {
                eprintln!("transfer_stock query error: {e}");
                return json!({ "error": "Failed to transfer stock" });
            }
        };

        let Some((current_qty, vendor_id)) = from_inv else {
            return json!({ "error": format!("Insufficient stock for product {}", product.id) });
        };

        if current_qty < product.quantity {
            return json!({ "error": format!("Insufficient stock for product {}", product.id) });
        }

        if tx
            .execute(
                r#"UPDATE "Inventory" SET quantity = quantity - ?1 WHERE warehouseId = ?2 AND productId = ?3"#,
                params![product.quantity, payload.from_warehouse_id, product.id],
            )
            .is_err()
        {
            return json!({ "error": "Failed to transfer stock" });
        }

        let dest_exists: Option<i64> = tx
            .query_row(
                r#"SELECT quantity FROM "Inventory" WHERE warehouseId = ?1 AND productId = ?2"#,
                params![payload.to_warehouse_id, product.id],
                |r| r.get(0),
            )
            .optional()
            .unwrap_or(None);

        let dest_res = if dest_exists.is_some() {
            tx.execute(
                r#"UPDATE "Inventory" SET quantity = quantity + ?1 WHERE warehouseId = ?2 AND productId = ?3"#,
                params![product.quantity, payload.to_warehouse_id, product.id],
            )
        } else {
            tx.execute(
                r#"INSERT INTO "Inventory"(id, vendorId, warehouseId, productId, quantity) VALUES (?1, ?2, ?3, ?4, ?5)"#,
                params![
                    Uuid::new_v4().to_string(),
                    vendor_id,
                    payload.to_warehouse_id,
                    product.id,
                    product.quantity
                ],
            )
        };

        if dest_res.is_err() {
            return json!({ "error": "Failed to transfer stock" });
        }

        if tx
            .execute(
                r#"INSERT INTO "StockTransferLog"(id, productId, fromWarehouseId, toWarehouseId, quantity, note) VALUES (?1, ?2, ?3, ?4, ?5, ?6)"#,
                params![
                    Uuid::new_v4().to_string(),
                    product.id,
                    payload.from_warehouse_id,
                    payload.to_warehouse_id,
                    product.quantity,
                    payload.note
                ],
            )
            .is_err()
        {
            return json!({ "error": "Failed to transfer stock" });
        }
    }

    if let Err(e) = tx.commit() {
        eprintln!("transfer_stock commit error: {e}");
        return json!({ "error": "Failed to transfer stock" });
    }

    json!({ "success": true })
}

// =============================================================
// AGENTS
// =============================================================

fn hydrate_agent(conn: &Connection, mut agent: Map<String, Value>) -> rusqlite::Result<Map<String, Value>> {
    let agent_id = agent
        .get("id")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_string();
    let warehouse_id = agent
        .get("warehouseId")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_string();
    let warehouse = query_one(
        conn,
        r#"SELECT * FROM "Warehouse" WHERE id = ?1"#,
        params![warehouse_id],
    )?;
    let delivery_orders = query_all(
        conn,
        r#"SELECT * FROM "DeliveryOrder" WHERE agentId = ?1"#,
        params![agent_id],
    )?;
    agent.insert("warehouse".into(), json!(warehouse));
    agent.insert("deliveryOrders".into(), json!(delivery_orders));
    Ok(agent)
}

#[tauri::command]
pub fn agents_list(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    let res = (|| -> rusqlite::Result<Vec<Map<String, Value>>> {
        let agents = query_all(&conn, r#"SELECT * FROM "Agent""#, &[])?;
        let mut out = Vec::with_capacity(agents.len());
        for a in agents {
            out.push(hydrate_agent(&conn, a)?);
        }
        Ok(out)
    })();
    match res {
        Ok(list) => ok(list),
        Err(e) => {
            eprintln!("agents_list error: {e}");
            fail("Failed to fetch agents")
        }
    }
}

#[tauri::command]
pub fn agents_create(state: State<'_, AppState>, data: Map<String, Value>) -> Value {
    let full_name = val_as_trimmed_non_empty(data.get("fullName"));
    let email = val_as_trimmed_non_empty(data.get("email"));
    let phone = val_as_trimmed_non_empty(data.get("phone"));
    let warehouse_id = val_as_trimmed_non_empty(data.get("warehouseId")).unwrap_or_default();
    let status = val_as_trimmed_non_empty(data.get("status")).unwrap_or_else(|| "active".into());

    let (Some(full_name), Some(email), Some(phone)) = (full_name, email, phone) else {
        return fail("Full name, email, and phone are required");
    };

    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let existing: Option<String> = conn
        .query_row(
            r#"SELECT id FROM "Agent" WHERE LOWER(email) = LOWER(?1) OR phone = ?2"#,
            params![email, phone],
            |r| r.get(0),
        )
        .optional()
        .unwrap_or(None);

    if existing.is_some() {
        return fail("Agent already exists with this email or phone number");
    }

    let warehouse = match query_one(
        &conn,
        r#"SELECT * FROM "Warehouse" WHERE id = ?1"#,
        params![warehouse_id],
    ) {
        Ok(Some(w)) => w,
        _ => return fail("Assigned warehouse does not exist"),
    };

    let id = Uuid::new_v4().to_string();
    if let Err(e) = conn.execute(
        r#"
        INSERT INTO "Agent" (id, fullName, email, phone, status, warehouseId)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6)
        "#,
        params![id, full_name, email.to_lowercase(), phone, status, warehouse_id],
    ) {
        eprintln!("agents_create error: {e}");
        return fail("Failed to create agent");
    }

    match query_one(&conn, r#"SELECT * FROM "Agent" WHERE id = ?1"#, params![id]) {
        Ok(Some(mut agent)) => {
            agent.insert("warehouse".into(), json!(warehouse));
            ok(agent)
        }
        _ => fail("Failed to create agent"),
    }
}

#[tauri::command]
pub fn agents_update(state: State<'_, AppState>, id: String, data: Map<String, Value>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    if let Err(e) = dynamic_update(&conn, "Agent", &id, &data, true) {
        if e == "No data to update" {
            return fail(e);
        }
        eprintln!("agents_update error: {e}");
        return fail("Failed to update agent");
    }
    match query_one(&conn, r#"SELECT * FROM "Agent" WHERE id = ?1"#, params![id]) {
        Ok(Some(agent)) => match hydrate_agent(&conn, agent) {
            Ok(hydrated) => ok(hydrated),
            Err(_) => fail("Failed to update agent"),
        },
        _ => fail("Failed to update agent"),
    }
}

#[tauri::command]
pub fn agents_delete(state: State<'_, AppState>, id: String) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    match conn.execute(r#"DELETE FROM "Agent" WHERE id = ?1"#, params![id]) {
        Ok(_) => ok(true),
        Err(e) => {
            eprintln!("agents_delete error: {e}");
            fail("Failed to delete agent")
        }
    }
}

#[tauri::command]
pub fn agents_get(state: State<'_, AppState>, id: String) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    match query_one(&conn, r#"SELECT * FROM "Agent" WHERE id = ?1"#, params![id]) {
        Ok(Some(agent)) => match hydrate_agent(&conn, agent) {
            Ok(hydrated) => ok(hydrated),
            Err(_) => fail("Failed to fetch agent"),
        },
        Ok(None) => fail("Agent not found"),
        Err(_) => fail("Failed to fetch agent"),
    }
}

// =============================================================
// CLIENTS
// =============================================================

#[tauri::command]
pub fn clients_create(state: State<'_, AppState>, data: Map<String, Value>) -> Value {
    let full_name = val_as_trimmed_non_empty(data.get("fullName"));
    let phone = val_as_trimmed_non_empty(data.get("phone"));
    let email = val_as_trimmed_non_empty(data.get("email"));
    let address = val_as_trimmed_non_empty(data.get("address"));

    let (Some(full_name), Some(phone)) = (full_name, phone) else {
        return fail("Full name and phone number are required");
    };

    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let email_check = email.clone().unwrap_or_default();
    let existing: Option<String> = conn
        .query_row(
            r#"
            SELECT id FROM "Client"
            WHERE phone = ?1
               OR (email IS NOT NULL AND ?2 != '' AND LOWER(email) = LOWER(?2))
            "#,
            params![phone, email_check],
            |r| r.get(0),
        )
        .optional()
        .unwrap_or(None);

    if existing.is_some() {
        return fail("Client already exists with this phone or email");
    }

    let id = Uuid::new_v4().to_string();
    let normalized_email = email.map(|e| e.to_lowercase());
    if let Err(e) = conn.execute(
        r#"INSERT INTO "Client" (id, fullName, phone, email, address) VALUES (?1, ?2, ?3, ?4, ?5)"#,
        params![id, full_name, phone, normalized_email, address],
    ) {
        eprintln!("clients_create error: {e}");
        return fail("Failed to create client");
    }

    match query_one(&conn, r#"SELECT * FROM "Client" WHERE id = ?1"#, params![id]) {
        Ok(Some(client)) => ok(client),
        _ => fail("Failed to create client"),
    }
}

#[tauri::command]
pub fn clients_list(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    let res = (|| -> rusqlite::Result<Vec<Map<String, Value>>> {
        let clients = query_all(&conn, r#"SELECT * FROM "Client""#, &[])?;
        let mut out = Vec::with_capacity(clients.len());
        for mut c in clients {
            let cid = c
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or_default()
                .to_string();
            let orders = query_all(
                &conn,
                r#"SELECT * FROM "DeliveryOrder" WHERE clientId = ?1"#,
                params![cid],
            )?;
            c.insert("deliveryOrders".into(), json!(orders));
            out.push(c);
        }
        Ok(out)
    })();
    match res {
        Ok(list) => ok(list),
        Err(e) => {
            eprintln!("clients_list error: {e}");
            fail("Failed to list clients")
        }
    }
}

#[tauri::command]
pub fn clients_stats(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let orders = match query_all(
        &conn,
        r#"SELECT * FROM "DeliveryOrder" WHERE clientId IS NOT NULL"#,
        &[],
    ) {
        Ok(o) => o,
        Err(e) => {
            eprintln!("clients_stats orders error: {e}");
            return fail("Failed to compute client stats");
        }
    };

    let total_requested = orders.len();
    let mut total_delivered = 0usize;
    let mut total_failed = 0usize;
    let mut total_revenue = 0.0f64;

    for o in &orders {
        let status = o
            .get("status")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_lowercase();
        if status == "completed" || status == "delivered" {
            total_delivered += 1;
        } else if status == "failed" || status == "cancelled" {
            total_failed += 1;
        }
        total_revenue += val_as_f64(o.get("serviceCharge")) + val_as_f64(o.get("additionalCharge"));
    }

    let success_rate = if total_requested > 0 {
        (((total_delivered as f64 / total_requested as f64) * 100.0) * 10.0).round() / 10.0
    } else {
        0.0
    };

    let weekly_rows = query_all(
        &conn,
        r#"
        SELECT 
          strftime('%W', createdAt) AS week,
          COUNT(*) AS requested,
          SUM(CASE WHEN LOWER(status) IN ('completed','delivered') THEN 1 ELSE 0 END) AS delivered,
          SUM(CASE WHEN LOWER(status) IN ('failed','cancelled') THEN 1 ELSE 0 END) AS failed
        FROM "DeliveryOrder"
        WHERE createdAt >= date('now', '-28 days')
          AND clientId IS NOT NULL
        GROUP BY week
        ORDER BY week ASC
        "#,
        &[],
    )
    .unwrap_or_default();

    let mut weekly_data: Vec<Value> = weekly_rows
        .iter()
        .enumerate()
        .map(|(i, w)| {
            json!({
                "period": format!("Week {}", i + 1),
                "requested": val_as_i64(w.get("requested")),
                "delivered": val_as_i64(w.get("delivered")),
                "failed": val_as_i64(w.get("failed")),
            })
        })
        .collect();

    while weekly_data.len() < 4 {
        let next_idx = weekly_data.len() + 1;
        weekly_data.push(json!({
            "period": format!("Week {next_idx}"),
            "requested": 0,
            "delivered": 0,
            "failed": 0,
        }));
    }

    let monthly_rows = query_all(
        &conn,
        r#"
        SELECT 
          CAST(strftime('%m', createdAt) AS INTEGER) AS month,
          COUNT(*) AS requested,
          SUM(CASE WHEN LOWER(status) IN ('completed','delivered') THEN 1 ELSE 0 END) AS delivered,
          SUM(CASE WHEN LOWER(status) IN ('failed','cancelled') THEN 1 ELSE 0 END) AS failed
        FROM "DeliveryOrder"
        WHERE createdAt >= date('now', '-6 months')
          AND clientId IS NOT NULL
        GROUP BY month
        ORDER BY month ASC
        "#,
        &[],
    )
    .unwrap_or_default();

    let month_names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
    let monthly_data: Vec<Value> = month_names
        .iter()
        .enumerate()
        .map(|(i, m)| {
            let target_month = (i + 1) as i64;
            let found = monthly_rows
                .iter()
                .find(|r| val_as_i64(r.get("month")) == target_month);
            json!({
                "period": m,
                "requested": found.map(|r| val_as_i64(r.get("requested"))).unwrap_or(0),
                "delivered": found.map(|r| val_as_i64(r.get("delivered"))).unwrap_or(0),
                "failed": found.map(|r| val_as_i64(r.get("failed"))).unwrap_or(0),
            })
        })
        .collect();

    ok(json!({
        "totals": {
            "totalRequested": total_requested,
            "totalDelivered": total_delivered,
            "totalFailed": total_failed,
            "totalRevenue": total_revenue,
            "successRate": success_rate,
        },
        "weekly": weekly_data,
        "monthly": monthly_data,
    }))
}

#[tauri::command]
pub fn clients_update(state: State<'_, AppState>, id: String, data: Map<String, Value>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    if let Err(e) = dynamic_update(&conn, "Client", &id, &data, true) {
        if e == "No data to update" {
            return fail(e);
        }
        eprintln!("clients_update error: {e}");
        return fail("Failed to update client");
    }

    match query_one(&conn, r#"SELECT * FROM "Client" WHERE id = ?1"#, params![id]) {
        Ok(Some(mut client)) => {
            let orders = query_all(
                &conn,
                r#"SELECT * FROM "DeliveryOrder" WHERE clientId = ?1"#,
                params![id],
            )
            .unwrap_or_default();
            client.insert("deliveryOrders".into(), json!(orders));
            ok(client)
        }
        _ => fail("Failed to update client"),
    }
}

#[tauri::command]
pub fn clients_delete(state: State<'_, AppState>, id: String) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    match conn.execute(r#"DELETE FROM "Client" WHERE id = ?1"#, params![id]) {
        Ok(_) => ok(true),
        Err(e) => {
            eprintln!("clients_delete error: {e}");
            fail("Failed to delete client")
        }
    }
}

#[tauri::command]
pub fn clients_get(state: State<'_, AppState>, id: String) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    match query_one(&conn, r#"SELECT * FROM "Client" WHERE id = ?1"#, params![id]) {
        Ok(Some(mut client)) => {
            let orders = query_all(
                &conn,
                r#"SELECT * FROM "DeliveryOrder" WHERE clientId = ?1"#,
                params![id],
            )
            .unwrap_or_default();
            client.insert("deliveryOrders".into(), json!(orders));
            ok(client)
        }
        Ok(None) => fail("Client not found"),
        Err(_) => fail("Failed to get client"),
    }
}

// =============================================================
// VENDORS
// =============================================================

#[tauri::command]
pub fn vendors_create(state: State<'_, AppState>, data: Map<String, Value>) -> Value {
    let Some(company_name) = val_as_trimmed_non_empty(data.get("companyName")) else {
        return fail("Company name is required");
    };
    let contact_name = val_as_trimmed_non_empty(data.get("contactName"));
    let phone = val_as_trimmed_non_empty(data.get("phone"));
    let email = val_as_trimmed_non_empty(data.get("email")).map(|e| e.to_lowercase());
    let address = val_as_trimmed_non_empty(data.get("address"));
    let status = val_as_trimmed_non_empty(data.get("status")).unwrap_or_else(|| "active".into());

    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let phone_check = phone.clone().unwrap_or_default();
    let email_check = email.clone().unwrap_or_default();
    let existing: Option<String> = conn
        .query_row(
            r#"
            SELECT id FROM "Vendor"
            WHERE LOWER(companyName) = LOWER(?1)
               OR (phone IS NOT NULL AND ?2 != '' AND phone = ?2)
               OR (email IS NOT NULL AND ?3 != '' AND LOWER(email) = LOWER(?3))
            "#,
            params![company_name, phone_check, email_check],
            |r| r.get(0),
        )
        .optional()
        .unwrap_or(None);

    if existing.is_some() {
        return fail("Vendor already exists with this company name, phone, or email");
    }

    let id = Uuid::new_v4().to_string();
    if let Err(e) = conn.execute(
        r#"
        INSERT INTO "Vendor" (id, companyName, contactName, phone, email, address, status)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
        "#,
        params![id, company_name, contact_name, phone, email, address, status],
    ) {
        eprintln!("vendors_create error: {e}");
        return fail("Failed to create vendor");
    }

    match query_one(&conn, r#"SELECT * FROM "Vendor" WHERE id = ?1"#, params![id]) {
        Ok(Some(vendor)) => ok(vendor),
        _ => fail("Failed to create vendor"),
    }
}

#[tauri::command]
pub fn vendors_summary(state: State<'_, AppState>, vendor_id: String) -> Value {
    if vendor_id.trim().is_empty() {
        return fail("Vendor ID is required");
    }
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let Some(vendor) = query_one(
        &conn,
        r#"SELECT * FROM "Vendor" WHERE id = ?1"#,
        params![vendor_id],
    )
    .ok()
    .flatten() else {
        return fail("Vendor not found");
    };

    let products = query_all(
        &conn,
        r#"SELECT * FROM "Product" WHERE vendorId = ?1"#,
        params![vendor_id],
    )
    .unwrap_or_default();

    let orders = query_all(
        &conn,
        r#"
        SELECT do.*, c.fullName AS clientName, a.fullName AS agentName, w.name AS warehouseName
        FROM "DeliveryOrder" do
        LEFT JOIN "Client" c ON do.clientId = c.id
        LEFT JOIN "Agent" a ON do.agentId = a.id
        LEFT JOIN "Warehouse" w ON do.warehouseId = w.id
        WHERE do.vendorId = ?1
        "#,
        params![vendor_id],
    )
    .unwrap_or_default();

    let remittances = query_all(
        &conn,
        r#"
        SELECT r.*, 
               SUM(ro.amountCharged) AS totalCharged, 
               SUM(ro.receivedAmount) AS totalReceived
        FROM "Remittance" r
        LEFT JOIN "RemittanceOrder" ro ON ro.remittanceId = r.id
        WHERE r.vendorId = ?1
        GROUP BY r.id
        "#,
        params![vendor_id],
    )
    .unwrap_or_default();

    let warehouses = query_all(
        &conn,
        r#"
        SELECT w.*, vow.contractStart, vow.contractEnd
        FROM "VendorOnWarehouse" vow
        JOIN "Warehouse" w ON vow.warehouseId = w.id
        WHERE vow.vendorId = ?1
        "#,
        params![vendor_id],
    )
    .unwrap_or_default();

    let mut agents: Vec<Map<String, Value>> = Vec::new();
    for w in &warehouses {
        if let Some(wid) = w.get("id").and_then(|v| v.as_str()) {
            if let Ok(mut w_agents) = query_all(
                &conn,
                r#"SELECT * FROM "Agent" WHERE warehouseId = ?1"#,
                params![wid],
            ) {
                agents.append(&mut w_agents);
            }
        }
    }

    ok(json!({
        "vendor": vendor,
        "products": products,
        "orders": orders,
        "remittances": remittances,
        "warehouses": warehouses,
        "agents": agents,
    }))
}

#[tauri::command]
pub fn vendors_list(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    let res = (|| -> rusqlite::Result<Vec<Map<String, Value>>> {
        let vendors = query_all(&conn, r#"SELECT * FROM "Vendor""#, &[])?;
        let mut out = Vec::with_capacity(vendors.len());
        for mut v in vendors {
            let vid = v
                .get("id")
                .and_then(|val| val.as_str())
                .unwrap_or_default()
                .to_string();
            let products = query_all(
                &conn,
                r#"SELECT * FROM "Product" WHERE vendorId = ?1"#,
                params![vid],
            )?;
            let inventory = query_all(
                &conn,
                r#"SELECT * FROM "Inventory" WHERE vendorId = ?1"#,
                params![vid],
            )?;
            let orders = query_all(
                &conn,
                r#"SELECT * FROM "DeliveryOrder" WHERE vendorId = ?1"#,
                params![vid],
            )?;
            let warehouses = query_all(
                &conn,
                r#"
                SELECT w.*
                FROM "Warehouse" w
                JOIN "VendorOnWarehouse" vw ON vw.warehouseId = w.id
                WHERE vw.vendorId = ?1
                "#,
                params![vid],
            )?;
            v.insert("products".into(), json!(products));
            v.insert("inventory".into(), json!(inventory));
            v.insert("warehouses".into(), json!(warehouses));
            v.insert("orders".into(), json!(orders));
            out.push(v);
        }
        Ok(out)
    })();
    match res {
        Ok(list) => ok(list),
        Err(e) => {
            eprintln!("vendors_list error: {e}");
            fail("Failed to list vendors")
        }
    }
}

#[tauri::command]
pub fn vendors_update(state: State<'_, AppState>, id: String, data: Map<String, Value>) -> Value {
    if id.trim().is_empty() {
        return fail("Vendor ID is required");
    }
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    if let Err(e) = dynamic_update(&conn, "Vendor", &id, &data, true) {
        if e == "No data to update" {
            return fail(e);
        }
        eprintln!("vendors_update error: {e}");
        return fail("Failed to update vendor");
    }
    match query_one(&conn, r#"SELECT * FROM "Vendor" WHERE id = ?1"#, params![id]) {
        Ok(Some(v)) => ok(v),
        Ok(None) => fail("Vendor not found"),
        Err(_) => fail("Failed to update vendor"),
    }
}

#[tauri::command]
pub fn stats_vendor_performance(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let weekly_raw = query_all(
        &conn,
        r#"
        SELECT 
          'Week ' || (
            (CAST(strftime('%W', createdAt) AS INTEGER) - CAST(strftime('%W', date('now', '-28 days')) AS INTEGER)) + 1
          ) AS period,
          COUNT(*) AS requested,
          SUM(CASE WHEN LOWER(status) IN ('completed','delivered') THEN 1 ELSE 0 END) AS delivered,
          SUM(CASE WHEN LOWER(status) IN ('failed','cancelled') THEN 1 ELSE 0 END) AS failed
        FROM "DeliveryOrder"
        WHERE createdAt >= date('now', '-28 days')
        GROUP BY period
        ORDER BY period ASC
        "#,
        &[],
    )
    .unwrap_or_default();

    let weekly: Vec<Value> = (0..4)
        .map(|i| {
            let label = format!("Week {}", i + 1);
            let found = weekly_raw
                .iter()
                .find(|r| r.get("period").and_then(|v| v.as_str()) == Some(&label));
            json!({
                "period": label,
                "requested": found.map(|r| val_as_i64(r.get("requested"))).unwrap_or(0),
                "delivered": found.map(|r| val_as_i64(r.get("delivered"))).unwrap_or(0),
                "failed": found.map(|r| val_as_i64(r.get("failed"))).unwrap_or(0),
            })
        })
        .collect();

    let monthly_raw = query_all(
        &conn,
        r#"
        SELECT 
          CAST(strftime('%m', createdAt) AS INTEGER) AS month,
          COUNT(*) AS requested,
          SUM(CASE WHEN LOWER(status) IN ('completed','delivered') THEN 1 ELSE 0 END) AS delivered,
          SUM(CASE WHEN LOWER(status) IN ('failed','cancelled') THEN 1 ELSE 0 END) AS failed
        FROM "DeliveryOrder"
        WHERE createdAt >= date('now', '-12 months')
        GROUP BY month
        ORDER BY month ASC
        "#,
        &[],
    )
    .unwrap_or_default();

    let month_names = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    let monthly: Vec<Value> = month_names
        .iter()
        .enumerate()
        .map(|(i, m)| {
            let target = (i + 1) as i64;
            let found = monthly_raw
                .iter()
                .find(|r| val_as_i64(r.get("month")) == target);
            json!({
                "period": m,
                "requested": found.map(|r| val_as_i64(r.get("requested"))).unwrap_or(0),
                "delivered": found.map(|r| val_as_i64(r.get("delivered"))).unwrap_or(0),
                "failed": found.map(|r| val_as_i64(r.get("failed"))).unwrap_or(0),
            })
        })
        .collect();

    ok(json!({ "weekly": weekly, "monthly": monthly }))
}

#[tauri::command]
pub fn vendors_delete(state: State<'_, AppState>, id: String) -> Value {
    if id.trim().is_empty() {
        return fail("Vendor ID is required");
    }
    let mut conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    let res = (|| -> rusqlite::Result<usize> {
        let tx = conn.transaction()?;
        tx.execute(
            r#"DELETE FROM "StockTransferLog" WHERE productId IN (SELECT id FROM "Product" WHERE vendorId = ?1)"#,
            params![id],
        )?;
        tx.execute(r#"DELETE FROM "Inventory" WHERE vendorId = ?1"#, params![id])?;
        tx.execute(r#"DELETE FROM "Product" WHERE vendorId = ?1"#, params![id])?;
        let deleted = tx.execute(r#"DELETE FROM "Vendor" WHERE id = ?1"#, params![id])?;
        tx.commit()?;
        Ok(deleted)
    })();
    match res {
        Ok(0) => fail("Vendor not found"),
        Ok(_) => ok(json!({ "message": "Vendor deleted successfully" })),
        Err(e) => {
            eprintln!("vendors_delete error: {e}");
            fail("Failed to delete vendor")
        }
    }
}

#[tauri::command]
pub fn vendors_get(state: State<'_, AppState>, id: String) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    match query_one(&conn, r#"SELECT * FROM "Vendor" WHERE id = ?1"#, params![id]) {
        Ok(Some(v)) => ok(v),
        Ok(None) => fail("Vendor not found"),
        Err(_) => fail("Failed to fetch vendor"),
    }
}

#[tauri::command]
pub fn vendor_warehouse_add(
    state: State<'_, AppState>,
    vendor_id: String,
    warehouse_id: String,
) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    let id = Uuid::new_v4().to_string();
    match conn.execute(
        r#"INSERT OR IGNORE INTO "VendorOnWarehouse" (id, vendorId, warehouseId) VALUES (?1, ?2, ?3)"#,
        params![id, vendor_id, warehouse_id],
    ) {
        Ok(_) => ok(true),
        Err(e) => {
            eprintln!("vendor_warehouse_add error: {e}");
            fail("Failed to link vendor to warehouse")
        }
    }
}

#[tauri::command]
pub fn vendor_warehouse_remove(
    state: State<'_, AppState>,
    vendor_id: String,
    warehouse_id: String,
) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    match conn.execute(
        r#"DELETE FROM "VendorOnWarehouse" WHERE vendorId = ?1 AND warehouseId = ?2"#,
        params![vendor_id, warehouse_id],
    ) {
        Ok(_) => ok(true),
        Err(e) => {
            eprintln!("vendor_warehouse_remove error: {e}");
            fail("Failed to remove vendor from warehouse")
        }
    }
}

// =============================================================
// PRODUCTS
// =============================================================

#[tauri::command]
pub fn products_create(state: State<'_, AppState>, data: Map<String, Value>) -> Value {
    let Some(vendor_id) = val_as_trimmed_non_empty(data.get("vendorId")) else {
        return fail("Vendor ID is required");
    };
    let Some(name) = val_as_trimmed_non_empty(data.get("name")) else {
        return fail("Product name is required");
    };
    let description = val_as_trimmed_non_empty(data.get("description"));
    let sku = val_as_trimmed_non_empty(data.get("sku"));
    let price = val_as_f64(data.get("price"));

    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let sku_check = sku.clone().unwrap_or_default();
    let existing: Option<String> = conn
        .query_row(
            r#"
            SELECT id FROM "Product"
            WHERE vendorId = ?1
              AND (LOWER(name) = LOWER(?2) OR (sku IS NOT NULL AND ?3 != '' AND sku = ?3))
            "#,
            params![vendor_id, name, sku_check],
            |r| r.get(0),
        )
        .optional()
        .unwrap_or(None);

    if existing.is_some() {
        return fail("Product already exists for this vendor with this name or SKU");
    }

    let id = Uuid::new_v4().to_string();
    if let Err(e) = conn.execute(
        r#"INSERT INTO "Product" (id, vendorId, name, description, price, sku) VALUES (?1, ?2, ?3, ?4, ?5, ?6)"#,
        params![id, vendor_id, name, description, price, sku],
    ) {
        eprintln!("products_create error: {e}");
        return fail("Failed to create product");
    }

    match query_one(&conn, r#"SELECT * FROM "Product" WHERE id = ?1"#, params![id]) {
        Ok(Some(product)) => ok(product),
        _ => fail("Failed to create product"),
    }
}

#[tauri::command]
pub fn products_delete(state: State<'_, AppState>, id: String) -> Value {
    let mut conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    let res = (|| -> rusqlite::Result<()> {
        let tx = conn.transaction()?;
        tx.execute(r#"DELETE FROM "StockTransferLog" WHERE productId = ?1"#, params![id])?;
        tx.execute(r#"DELETE FROM "Inventory" WHERE productId = ?1"#, params![id])?;
        tx.execute(r#"DELETE FROM "Product" WHERE id = ?1"#, params![id])?;
        tx.commit()?;
        Ok(())
    })();
    match res {
        Ok(()) => ok(true),
        Err(e) => {
            eprintln!("products_delete error: {e}");
            fail("Failed to delete product")
        }
    }
}

#[tauri::command]
pub fn products_update(state: State<'_, AppState>, id: String, data: Map<String, Value>) -> Value {
    let name = val_as_trimmed_non_empty(data.get("name")).unwrap_or_default();
    let sku = val_as_trimmed_non_empty(data.get("sku"));
    let price = val_as_f64(data.get("price"));
    let description = val_as_trimmed_non_empty(data.get("description"));

    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    match conn.execute(
        r#"UPDATE "Product" SET name = ?1, sku = ?2, price = ?3, description = ?4 WHERE id = ?5"#,
        params![name, sku, price, description, id],
    ) {
        Ok(_) => ok(true),
        Err(e) => {
            eprintln!("products_update error: {e}");
            fail("Failed to update product")
        }
    }
}

#[tauri::command]
pub fn products_list(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    let res = (|| -> rusqlite::Result<Vec<Map<String, Value>>> {
        let products = query_all(&conn, r#"SELECT * FROM "Product""#, &[])?;
        let mut out = Vec::with_capacity(products.len());
        for mut p in products {
            let vid = p
                .get("vendorId")
                .and_then(|v| v.as_str())
                .unwrap_or_default()
                .to_string();
            let vendor = query_one(&conn, r#"SELECT * FROM "Vendor" WHERE id = ?1"#, params![vid])?;
            p.insert("vendor".into(), json!(vendor));
            out.push(p);
        }
        Ok(out)
    })();
    match res {
        Ok(list) => ok(list),
        Err(e) => {
            eprintln!("products_list error: {e}");
            fail("Failed to list products")
        }
    }
}

#[tauri::command]
pub fn products_get(state: State<'_, AppState>, id: String) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    match query_one(&conn, r#"SELECT * FROM "Product" WHERE id = ?1"#, params![id]) {
        Ok(Some(p)) => ok(p),
        Ok(None) => fail("Product not found"),
        Err(_) => fail("Failed to get product"),
    }
}

// =============================================================
// INVENTORY
// =============================================================

#[tauri::command]
pub fn inventory_set(
    state: State<'_, AppState>,
    vendor_id: String,
    warehouse_id: String,
    product_id: String,
    quantity: i64,
) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let existing = query_one(
        &conn,
        r#"SELECT * FROM "Inventory" WHERE vendorId = ?1 AND warehouseId = ?2 AND productId = ?3"#,
        params![vendor_id, warehouse_id, product_id],
    )
    .ok()
    .flatten();

    if existing.is_some() {
        return fail("Inventory exists");
    }

    let id = Uuid::new_v4().to_string();
    if let Err(e) = conn.execute(
        r#"INSERT INTO "Inventory" (id, vendorId, warehouseId, productId, quantity) VALUES (?1, ?2, ?3, ?4, ?5)"#,
        params![id, vendor_id, warehouse_id, product_id, quantity],
    ) {
        eprintln!("inventory_set error: {e}");
        return fail("Failed to set inventory");
    }

    match query_one(&conn, r#"SELECT * FROM "Inventory" WHERE id = ?1"#, params![id]) {
        Ok(Some(inv)) => ok(inv),
        _ => fail("Failed to set inventory"),
    }
}

#[tauri::command]
pub fn inventory_update_quantity(
    state: State<'_, AppState>,
    inventory_id: String,
    quantity: i64,
) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let existing = query_one(
        &conn,
        r#"SELECT * FROM "Inventory" WHERE id = ?1"#,
        params![inventory_id],
    )
    .ok()
    .flatten();

    if existing.is_none() {
        return fail("Inventory does not exist. Use set handler to create it.");
    }

    if let Err(e) = conn.execute(
        r#"UPDATE "Inventory" SET quantity = ?1, updatedAt = CURRENT_TIMESTAMP WHERE id = ?2"#,
        params![quantity, inventory_id],
    ) {
        eprintln!("inventory_update_quantity error: {e}");
        return fail("Failed to update inventory");
    }

    match query_one(
        &conn,
        r#"SELECT * FROM "Inventory" WHERE id = ?1"#,
        params![inventory_id],
    ) {
        Ok(Some(inv)) => ok(inv),
        _ => fail("Failed to update inventory"),
    }
}

#[tauri::command]
pub fn inventory_list(
    state: State<'_, AppState>,
    filters: Option<Map<String, Value>>,
) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let mut conditions = Vec::new();
    let mut values: Vec<SqlValue> = Vec::new();

    if let Some(f) = filters {
        if let Some(vid) = val_as_trimmed_non_empty(f.get("vendorId")) {
            conditions.push("vendorId = ?");
            values.push(SqlValue::Text(vid));
        }
        if let Some(wid) = val_as_trimmed_non_empty(f.get("warehouseId")) {
            conditions.push("warehouseId = ?");
            values.push(SqlValue::Text(wid));
        }
        if let Some(pid) = val_as_trimmed_non_empty(f.get("productId")) {
            conditions.push("productId = ?");
            values.push(SqlValue::Text(pid));
        }
    }

    let where_clause = if conditions.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", conditions.join(" AND "))
    };
    let sql = format!("SELECT * FROM \"Inventory\" {where_clause} ORDER BY createdAt DESC");

    let param_refs: Vec<&dyn rusqlite::ToSql> =
        values.iter().map(|v| v as &dyn rusqlite::ToSql).collect();

    let inventory = match query_all(&conn, &sql, &param_refs) {
        Ok(inv) => inv,
        Err(e) => {
            eprintln!("inventory_list error: {e}");
            return fail("Failed to list inventory");
        }
    };

    let mut total_items_in_stock = 0i64;
    let low_stock_threshold = 10i64;
    let mut low_stock_items = 0usize;
    let mut result = Vec::with_capacity(inventory.len());

    for mut item in inventory {
        let qty = val_as_i64(item.get("quantity"));
        total_items_in_stock += qty;
        if qty <= low_stock_threshold {
            low_stock_items += 1;
        }
        let vid = item
            .get("vendorId")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string();
        let pid = item
            .get("productId")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string();
        let wid = item
            .get("warehouseId")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string();
        let vendor = query_one(&conn, r#"SELECT * FROM "Vendor" WHERE id = ?1"#, params![vid])
            .ok()
            .flatten();
        let product = query_one(&conn, r#"SELECT * FROM "Product" WHERE id = ?1"#, params![pid])
            .ok()
            .flatten();
        let warehouse = query_one(
            &conn,
            r#"SELECT * FROM "Warehouse" WHERE id = ?1"#,
            params![wid],
        )
        .ok()
        .flatten();

        item.insert("vendor".into(), json!(vendor));
        item.insert("product".into(), json!(product));
        item.insert("warehouse".into(), json!(warehouse));
        result.push(item);
    }

    ok(json!({
        "items": result,
        "stats": {
            "totalItemsInStock": total_items_in_stock,
            "lowStockItems": low_stock_items,
            "threshold": low_stock_threshold,
        }
    }))
}

#[tauri::command]
pub fn inventory_delete(state: State<'_, AppState>, id: String) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    match conn.execute(r#"DELETE FROM "Inventory" WHERE id = ?1"#, params![id]) {
        Ok(_) => ok(true),
        Err(_) => fail("Failed to delete inventory"),
    }
}

#[tauri::command]
pub fn inventory_get(state: State<'_, AppState>, id: String) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    match query_one(&conn, r#"SELECT * FROM "Inventory" WHERE id = ?1"#, params![id]) {
        Ok(Some(inv)) => ok(inv),
        Ok(None) => fail("Inventory not found"),
        Err(_) => fail("Failed to get inventory"),
    }
}

// =============================================================
// DELIVERY ORDERS
// =============================================================

fn resolve_product_qty(quantity_field: Option<&Value>, product_id: &str) -> i64 {
    match quantity_field {
        Some(Value::Object(map)) => {
            let q = val_as_i64(map.get(product_id));
            if q > 0 { q } else { 1 }
        }
        Some(Value::Number(n)) => {
            let q = n.as_i64().unwrap_or(1);
            if q > 0 { q } else { 1 }
        }
        Some(Value::String(s)) => {
            let q = s.trim().parse::<i64>().unwrap_or(1);
            if q > 0 { q } else { 1 }
        }
        _ => 1,
    }
}

#[tauri::command]
pub fn orders_create(state: State<'_, AppState>, data: Map<String, Value>) -> Value {
    let products: Vec<String> = match data.get("productIds") {
        Some(Value::Array(arr)) => arr
            .iter()
            .filter_map(|v| v.as_str().map(String::from))
            .collect(),
        _ => Vec::new(),
    };

    if products.is_empty() {
        return fail("Products array is required");
    }

    let vendor_id = val_as_trimmed_non_empty(data.get("vendorId"));
    let client_id = val_as_trimmed_non_empty(data.get("clientId"));
    let agent_id = val_as_trimmed_non_empty(data.get("agentId"));
    let warehouse_id = val_as_trimmed_non_empty(data.get("warehouseId"));

    let mut conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let tx = match conn.transaction() {
        Ok(t) => t,
        Err(_) => return fail("Failed to create order"),
    };

    // 1. Validate stock
    for product_id in &products {
        let qty = resolve_product_qty(data.get("quantity"), product_id);
        let stock_qty: Option<i64> = tx
            .query_row(
                r#"SELECT quantity FROM "Inventory" WHERE vendorId = ?1 AND warehouseId = ?2 AND productId = ?3"#,
                params![vendor_id, warehouse_id, product_id],
                |r| r.get(0),
            )
            .optional()
            .unwrap_or(None);

        match stock_qty {
            Some(available) if available >= qty => {}
            _ => return fail(format!("Insufficient stock for product: {product_id}")),
        }
    }

    // 2. Decrement stock
    for product_id in &products {
        let qty = resolve_product_qty(data.get("quantity"), product_id);
        if tx
            .execute(
                r#"UPDATE "Inventory" SET quantity = quantity - ?1 WHERE vendorId = ?2 AND warehouseId = ?3 AND productId = ?4"#,
                params![qty, vendor_id, warehouse_id, product_id],
            )
            .is_err()
        {
            return fail("Failed to create order");
        }
    }

    // 3. Insert DeliveryOrder
    let order_id = Uuid::new_v4().to_string();
    let pickup_contact_name = val_as_trimmed_non_empty(data.get("pickupContactName"));
    let pickup_contact_phone = val_as_trimmed_non_empty(data.get("pickupContactPhone"));
    let pickup_instructions = val_as_trimmed_non_empty(data.get("pickupInstructions"));
    let delivery_contact_name = val_as_trimmed_non_empty(data.get("deliveryContactName"));
    let delivery_contact_phone = val_as_trimmed_non_empty(data.get("deliveryContactPhone"));
    let delivery_contact_email = val_as_trimmed_non_empty(data.get("deliveryContactEmail"));
    let delivery_instructions = val_as_trimmed_non_empty(data.get("deliveryInstructions"));
    let delivery_address = val_as_trimmed_non_empty(data.get("deliveryAddress"));
    let service_charge = val_as_f64(data.get("serviceCharge"));
    let amount_received = val_as_f64(data.get("amountReceived"));
    let additional_charge = val_as_f64(data.get("additionalCharge"));
    let collect_payment = if data
        .get("collectPayment")
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
    {
        1
    } else {
        0
    };

    if let Err(e) = tx.execute(
        r#"
        INSERT INTO "DeliveryOrder" (
          id, vendorId, clientId, agentId, warehouseId,
          pickupContactName, pickupContactPhone, pickupInstructions,
          deliveryContactName, deliveryContactPhone, deliveryContactEmail,
          deliveryInstructions, deliveryAddress,
          serviceCharge, amountReceived, additionalCharge,
          collectPayment, status
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, 'PENDING')
        "#,
        params![
            order_id,
            vendor_id,
            client_id,
            agent_id,
            warehouse_id,
            pickup_contact_name,
            pickup_contact_phone,
            pickup_instructions,
            delivery_contact_name,
            delivery_contact_phone,
            delivery_contact_email,
            delivery_instructions,
            delivery_address,
            service_charge,
            amount_received,
            additional_charge,
            collect_payment,
        ],
    ) {
        eprintln!("orders_create insert error: {e}");
        return fail("Failed to create order");
    }

    // 4. Insert DeliveryOrderProduct
    for product_id in &products {
        let qty = resolve_product_qty(data.get("quantity"), product_id);
        if tx
            .execute(
                r#"INSERT INTO "DeliveryOrderProduct" (id, orderId, productId, quantity) VALUES (?1, ?2, ?3, ?4)"#,
                params![Uuid::new_v4().to_string(), order_id, product_id, qty],
            )
            .is_err()
        {
            return fail("Failed to create order");
        }
    }

    // 5. Link Remittance
    if vendor_id.is_some() || client_id.is_some() {
        let existing_rem_id: Option<String> = if let Some(ref vid) = vendor_id {
            tx.query_row(
                r#"SELECT id FROM "Remittance" WHERE vendorId = ?1 AND status = 'PENDING' ORDER BY createdAt DESC LIMIT 1"#,
                params![vid],
                |r| r.get(0),
            )
            .optional()
            .unwrap_or(None)
        } else {
            None
        };

        let rem_id = match existing_rem_id {
            Some(rid) => rid,
            None => {
                let rid = Uuid::new_v4().to_string();
                let _ = tx.execute(
                    r#"INSERT INTO "Remittance" (id, vendorId, status) VALUES (?1, ?2, 'PENDING')"#,
                    params![rid, vendor_id],
                );
                rid
            }
        };

        let _ = tx.execute(
            r#"INSERT INTO "RemittanceOrder" (id, remittanceId, orderId, amountCharged, receivedAmount) VALUES (?1, ?2, ?3, ?4, ?5)"#,
            params![
                Uuid::new_v4().to_string(),
                rem_id,
                order_id,
                service_charge,
                amount_received
            ],
        );
    }

    if let Err(e) = tx.commit() {
        eprintln!("orders_create commit error: {e}");
        return fail("Failed to create order");
    }

    let Some(mut order) = query_one(
        &conn,
        r#"SELECT * FROM "DeliveryOrder" WHERE id = ?1"#,
        params![order_id],
    )
    .ok()
    .flatten() else {
        return fail("Failed to create order");
    };

    let vendor = vendor_id
        .and_then(|id| query_one(&conn, r#"SELECT * FROM "Vendor" WHERE id = ?1"#, params![id]).ok().flatten());
    let client = client_id
        .and_then(|id| query_one(&conn, r#"SELECT * FROM "Client" WHERE id = ?1"#, params![id]).ok().flatten());
    let agent = agent_id
        .and_then(|id| query_one(&conn, r#"SELECT * FROM "Agent" WHERE id = ?1"#, params![id]).ok().flatten());
    let order_products = query_all(
        &conn,
        r#"
        SELECT p.*, dop.quantity
        FROM "DeliveryOrderProduct" dop
        JOIN "Product" p ON p.id = dop.productId
        WHERE dop.orderId = ?1
        "#,
        params![order_id],
    )
    .unwrap_or_default();

    order.insert("vendor".into(), json!(vendor));
    order.insert("client".into(), json!(client));
    order.insert("agent".into(), json!(agent));
    order.insert("products".into(), json!(order_products));

    ok(order)
}

#[tauri::command]
pub fn orders_update_status(
    state: State<'_, AppState>,
    order_id: String,
    status: String,
) -> Value {
    if order_id.trim().is_empty() || status.trim().is_empty() {
        return fail("Order ID and status are required");
    }
    let normalized = status.trim().to_uppercase();
    let allowed = ["PENDING", "IN-PROGRESS", "DELIVERED", "CANCELLED"];
    if !allowed.contains(&normalized.as_str()) {
        return fail("Invalid order status");
    }

    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let Some(existing) = query_one(
        &conn,
        r#"SELECT * FROM "DeliveryOrder" WHERE id = ?1"#,
        params![order_id],
    )
    .ok()
    .flatten() else {
        return fail("Order not found");
    };

    let current_status = existing
        .get("status")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    if current_status == "COMPLETED" || current_status == "CANCELLED" {
        return fail("Cannot change status of completed or cancelled orders");
    }

    if let Err(e) = conn.execute(
        r#"UPDATE "DeliveryOrder" SET status = ?1, updatedAt = CURRENT_TIMESTAMP WHERE id = ?2"#,
        params![normalized, order_id],
    ) {
        eprintln!("orders_update_status error: {e}");
        return fail("Failed to update order status");
    }

    match query_one(
        &conn,
        r#"SELECT * FROM "DeliveryOrder" WHERE id = ?1"#,
        params![order_id],
    ) {
        Ok(Some(updated)) => ok(updated),
        _ => fail("Failed to update order status"),
    }
}

#[tauri::command]
pub fn orders_client_create(state: State<'_, AppState>, data: Map<String, Value>) -> Value {
    let id = Uuid::new_v4().to_string();
    let vendor_id = val_as_trimmed_non_empty(data.get("vendorId"));
    let client_id = val_as_trimmed_non_empty(data.get("clientId"));
    let agent_id = val_as_trimmed_non_empty(data.get("agentId"));
    let warehouse_id = val_as_trimmed_non_empty(data.get("warehouseId"));

    let service_charge = val_as_f64(data.get("serviceCharge"));
    let amount_received = val_as_f64(data.get("amountReceived"));
    let additional_charge = if data.contains_key("additionalCharge") {
        val_as_f64(data.get("additionalCharge"))
    } else {
        val_as_f64(data.get("additionalCost"))
    };

    let pickup_contact_name = val_as_trimmed_non_empty(data.get("pickupContactName"))
        .or_else(|| val_as_trimmed_non_empty(data.get("pickupName")));
    let pickup_contact_phone = val_as_trimmed_non_empty(data.get("pickupContactPhone"))
        .or_else(|| val_as_trimmed_non_empty(data.get("pickupPhone")));
    let pickup_instructions = val_as_trimmed_non_empty(data.get("pickupInstructions"))
        .or_else(|| val_as_trimmed_non_empty(data.get("pickupAddress")));

    let delivery_contact_name = val_as_trimmed_non_empty(data.get("deliveryContactName"))
        .or_else(|| val_as_trimmed_non_empty(data.get("deliveryName")));
    let delivery_contact_phone = val_as_trimmed_non_empty(data.get("deliveryContactPhone"))
        .or_else(|| val_as_trimmed_non_empty(data.get("deliveryPhone")));
    let delivery_contact_email = val_as_trimmed_non_empty(data.get("deliveryContactEmail"));
    let delivery_instructions = val_as_trimmed_non_empty(data.get("deliveryInstructions"));
    let delivery_address = val_as_trimmed_non_empty(data.get("deliveryAddress"));

    let collect_payment = if data
        .get("collectPayment")
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
    {
        1
    } else {
        0
    };

    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    if let Err(e) = conn.execute(
        r#"
        INSERT INTO "DeliveryOrder" (
          id, vendorId, clientId, agentId, warehouseId,
          serviceCharge, amountReceived,
          pickupContactName, pickupContactPhone, pickupInstructions,
          deliveryContactName, deliveryContactPhone, deliveryContactEmail,
          deliveryInstructions, deliveryAddress,
          collectPayment, additionalCharge,
          status, createdAt, updatedAt
        ) VALUES (
          ?1, ?2, ?3, ?4, ?5,
          ?6, ?7,
          ?8, ?9, ?10,
          ?11, ?12, ?13,
          ?14, ?15,
          ?16, ?17,
          'PENDING', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        )
        "#,
        params![
            id,
            vendor_id,
            client_id,
            agent_id,
            warehouse_id,
            service_charge,
            amount_received,
            pickup_contact_name,
            pickup_contact_phone,
            pickup_instructions,
            delivery_contact_name,
            delivery_contact_phone,
            delivery_contact_email,
            delivery_instructions,
            delivery_address,
            collect_payment,
            additional_charge,
        ],
    ) {
        eprintln!("orders_client_create error: {e}");
        return fail("Failed to create order");
    }

    let Some(mut order) = query_one(
        &conn,
        r#"SELECT * FROM "DeliveryOrder" WHERE id = ?1"#,
        params![id],
    )
    .ok()
    .flatten() else {
        return fail("Failed to create order");
    };

    let client = client_id
        .and_then(|cid| query_one(&conn, r#"SELECT * FROM "Client" WHERE id = ?1"#, params![cid]).ok().flatten());
    order.insert("client".into(), json!(client));

    ok(order)
}

#[tauri::command]
pub fn orders_list(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    let orders = match query_all(
        &conn,
        r#"SELECT * FROM "DeliveryOrder" ORDER BY createdAt DESC"#,
        &[],
    ) {
        Ok(o) => o,
        Err(e) => {
            eprintln!("orders_list error: {e}");
            return fail("Failed to list orders");
        }
    };

    let mut result = Vec::with_capacity(orders.len());
    for mut order in orders {
        let oid = order
            .get("id")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string();
        let vendor = order
            .get("vendorId")
            .and_then(|v| v.as_str())
            .and_then(|id| query_one(&conn, r#"SELECT * FROM "Vendor" WHERE id = ?1"#, params![id]).ok().flatten());
        let client = order
            .get("clientId")
            .and_then(|v| v.as_str())
            .and_then(|id| query_one(&conn, r#"SELECT * FROM "Client" WHERE id = ?1"#, params![id]).ok().flatten());
        let product = order
            .get("productId")
            .and_then(|v| v.as_str())
            .and_then(|id| query_one(&conn, r#"SELECT * FROM "Product" WHERE id = ?1"#, params![id]).ok().flatten());
        let agent = order
            .get("agentId")
            .and_then(|v| v.as_str())
            .and_then(|id| query_one(&conn, r#"SELECT * FROM "Agent" WHERE id = ?1"#, params![id]).ok().flatten());
        let remittance = query_one(
            &conn,
            r#"
            SELECT r.*, ro.amountCharged, ro.receivedAmount
            FROM "RemittanceOrder" ro
            JOIN "Remittance" r ON r.id = ro.remittanceId
            WHERE ro.orderId = ?1
            "#,
            params![oid],
        )
        .ok()
        .flatten();

        order.insert("vendor".into(), json!(vendor));
        order.insert("client".into(), json!(client));
        order.insert("product".into(), json!(product));
        order.insert("agent".into(), json!(agent));
        order.insert("remittance".into(), json!(remittance));
        result.push(order);
    }

    ok(result)
}

#[tauri::command]
pub fn orders_assign_agent(
    state: State<'_, AppState>,
    order_id: String,
    agent_id: Option<String>,
) -> Value {
    let normalized = match agent_id.as_deref() {
        None | Some("") | Some("Unassigned") => None,
        Some(other) => Some(other.to_string()),
    };

    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    if let Err(e) = conn.execute(
        r#"UPDATE "DeliveryOrder" SET agentId = ?1 WHERE id = ?2"#,
        params![normalized, order_id],
    ) {
        eprintln!("orders_assign_agent error: {e}");
        return fail("Failed to assign agent");
    }

    match query_one(
        &conn,
        r#"SELECT * FROM "DeliveryOrder" WHERE id = ?1"#,
        params![order_id],
    ) {
        Ok(Some(updated)) => ok(updated),
        _ => fail("Failed to assign agent"),
    }
}

#[tauri::command]
pub fn orders_update(state: State<'_, AppState>, id: String, data: Map<String, Value>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    if let Err(e) = dynamic_update(&conn, "DeliveryOrder", &id, &data, true) {
        if e == "No data to update" {
            return fail(e);
        }
        eprintln!("orders_update error: {e}");
        return fail("Failed to update order");
    }
    match query_one(
        &conn,
        r#"SELECT * FROM "DeliveryOrder" WHERE id = ?1"#,
        params![id],
    ) {
        Ok(Some(updated)) => ok(updated),
        _ => fail("Failed to update order"),
    }
}

#[tauri::command]
pub fn orders_delete(state: State<'_, AppState>, id: String) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    match conn.execute(r#"DELETE FROM "DeliveryOrder" WHERE id = ?1"#, params![id]) {
        Ok(_) => ok(true),
        Err(_) => fail("Failed to delete order"),
    }
}

#[tauri::command]
pub fn orders_get(state: State<'_, AppState>, id: String) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    match query_one(
        &conn,
        r#"SELECT * FROM "DeliveryOrder" WHERE id = ?1"#,
        params![id],
    ) {
        Ok(Some(order)) => ok(order),
        Ok(None) => fail("Order not found"),
        Err(_) => fail("Failed to get order"),
    }
}

// =============================================================
// REMITTANCES
// =============================================================

#[tauri::command]
pub fn remittances_list(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let remittances = match query_all(
        &conn,
        r#"
        SELECT r.*, v.companyName AS vendorName
        FROM "Remittance" r
        LEFT JOIN "Vendor" v ON v.id = r.vendorId
        ORDER BY r.createdAt DESC
        "#,
        &[],
    ) {
        Ok(r) => r,
        Err(e) => {
            eprintln!("remittances_list error: {e}");
            return fail("Failed to list remittances");
        }
    };

    let mut result = Vec::with_capacity(remittances.len());
    for mut r in remittances {
        let rid = r
            .get("id")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string();
        let orders = query_all(
            &conn,
            r#"SELECT ro.orderId, ro.amountCharged, ro.receivedAmount FROM "RemittanceOrder" ro WHERE ro.remittanceId = ?1"#,
            params![rid],
        )
        .unwrap_or_default();

        let total_charged: f64 = orders
            .iter()
            .map(|o| val_as_f64(o.get("amountCharged")))
            .sum();
        let total_received: f64 = orders
            .iter()
            .map(|o| val_as_f64(o.get("receivedAmount")))
            .sum();
        let amount_left = total_received - total_charged;

        r.insert("orders".into(), json!(orders));
        r.insert("orderCount".into(), json!(orders.len()));
        r.insert("totalCharged".into(), json!(format!("{total_charged:.2}")));
        r.insert("totalReceived".into(), json!(format!("{total_received:.2}")));
        r.insert("amountLeft".into(), json!(format!("{amount_left:.2}")));
        result.push(r);
    }

    ok(result)
}

#[tauri::command]
pub fn remittances_create(state: State<'_, AppState>, payload: Map<String, Value>) -> Value {
    let vendor_id = val_as_trimmed_non_empty(payload.get("vendorId"));
    let Some(Value::Array(orders)) = payload.get("orders") else {
        return fail("No orders provided");
    };
    if orders.is_empty() {
        return fail("No orders provided");
    }

    let mut conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let remittance_id = Uuid::new_v4().to_string();
    let tx_res = (|| -> Result<(), String> {
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        tx.execute(
            r#"INSERT INTO "Remittance" (id, vendorId, status) VALUES (?1, ?2, 'PENDING')"#,
            params![remittance_id, vendor_id],
        )
        .map_err(|e| e.to_string())?;

        for o in orders {
            let Some(obj) = o.as_object() else {
                return Err("Invalid order payload".into());
            };
            let Some(order_id) = val_as_trimmed_non_empty(obj.get("orderId")) else {
                return Err("Invalid order payload".into());
            };
            let amount_charged = if obj.contains_key("amountCharged") {
                val_as_f64(obj.get("amountCharged"))
            } else {
                val_as_f64(obj.get("expectedAmount"))
            };

            tx.execute(
                r#"INSERT INTO "RemittanceOrder" (id, remittanceId, orderId, amountCharged, receivedAmount) VALUES (?1, ?2, ?3, ?4, 0)"#,
                params![Uuid::new_v4().to_string(), remittance_id, order_id, amount_charged],
            )
            .map_err(|e| e.to_string())?;
        }

        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    })();

    if let Err(msg) = tx_res {
        return fail(msg);
    }

    match query_one(
        &conn,
        r#"
        SELECT r.*, COUNT(ro.id) AS orderCount, COALESCE(SUM(ro.amountCharged), 0) AS totalCharged
        FROM "Remittance" r
        LEFT JOIN "RemittanceOrder" ro ON ro.remittanceId = r.id
        WHERE r.id = ?1
        GROUP BY r.id
        "#,
        params![remittance_id],
    ) {
        Ok(Some(rem)) => ok(rem),
        _ => fail("Failed to create remittance"),
    }
}

#[tauri::command]
pub fn remittances_add_payment(state: State<'_, AppState>, payload: Map<String, Value>) -> Value {
    let Some(remittance_id) = val_as_trimmed_non_empty(payload.get("remittanceId")) else {
        return fail("Remittance ID is required");
    };
    let provided_vendor_id = val_as_trimmed_non_empty(payload.get("vendorId"));
    let raw_amount = val_as_f64(payload.get("amount"));
    let method = val_as_trimmed_non_empty(payload.get("method"));
    let reference = val_as_trimmed_non_empty(payload.get("reference"));
    let notes = val_as_trimmed_non_empty(payload.get("notes"));

    let mut conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let payment_id = Uuid::new_v4().to_string();
    let tx_res = (|| -> Result<(Option<String>, f64), String> {
        let tx = conn.transaction().map_err(|e| e.to_string())?;

        let rem_vendor: Option<Option<String>> = tx
            .query_row(
                r#"SELECT vendorId FROM "Remittance" WHERE id = ?1"#,
                params![remittance_id],
                |r| r.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())?;

        let Some(rem_vendor_id) = rem_vendor else {
            return Err("Remittance not found".into());
        };

        if let (Some(ref r_vid), Some(ref p_vid)) = (&rem_vendor_id, &provided_vendor_id) {
            if r_vid != p_vid {
                return Err("Vendor does not match remittance vendor".into());
            }
        }

        let effective_vendor_id = provided_vendor_id.or(rem_vendor_id);

        let orders = query_all(
            &tx,
            r#"SELECT id, amountCharged, receivedAmount FROM "RemittanceOrder" WHERE remittanceId = ?1 ORDER BY createdAt ASC"#,
            params![remittance_id],
        )
        .map_err(|e| e.to_string())?;

        let total_due: f64 = orders
            .iter()
            .map(|o| (val_as_f64(o.get("amountCharged")) - val_as_f64(o.get("receivedAmount"))).max(0.0))
            .sum();

        let amount = if raw_amount > 0.0 { raw_amount } else { total_due };

        tx.execute(
            r#"INSERT INTO "RemittancePayment" (id, remittanceId, vendorId, amount, method, reference, notes) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)"#,
            params![payment_id, remittance_id, effective_vendor_id, amount, method, reference, notes],
        )
        .map_err(|e| e.to_string())?;

        let mut remaining = amount;
        for order in &orders {
            if remaining <= 0.0 {
                break;
            }
            let oid = order.get("id").and_then(|v| v.as_str()).unwrap_or_default();
            let balance =
                val_as_f64(order.get("amountCharged")) - val_as_f64(order.get("receivedAmount"));
            if balance <= 0.0 {
                continue;
            }
            let applied = balance.min(remaining);
            tx.execute(
                r#"UPDATE "RemittanceOrder" SET receivedAmount = receivedAmount + ?1 WHERE id = ?2"#,
                params![applied, oid],
            )
            .map_err(|e| e.to_string())?;
            remaining -= applied;
        }

        let (total_charged, total_received): (f64, f64) = tx
            .query_row(
                r#"
                SELECT COALESCE(SUM(amountCharged), 0), COALESCE(SUM(receivedAmount), 0)
                FROM "RemittanceOrder"
                WHERE remittanceId = ?1
                "#,
                params![remittance_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .map_err(|e| e.to_string())?;

        let status = if total_charged > 0.0 && total_received >= total_charged {
            "PAID"
        } else if total_received > 0.0 {
            "PARTIAL"
        } else {
            "PENDING"
        };

        tx.execute(
            r#"UPDATE "Remittance" SET status = ?1, updatedAt = CURRENT_TIMESTAMP WHERE id = ?2"#,
            params![status, remittance_id],
        )
        .map_err(|e| e.to_string())?;

        tx.commit().map_err(|e| e.to_string())?;
        Ok((effective_vendor_id, amount))
    })();

    match tx_res {
        Ok((vendor_id, amount)) => ok(json!({
            "paymentId": payment_id,
            "remittanceId": remittance_id,
            "vendorId": vendor_id,
            "amount": amount,
            "message": "Payment recorded successfully",
        })),
        Err(msg) => fail(msg),
    }
}

#[tauri::command]
pub fn remittances_get(state: State<'_, AppState>, id: String) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let Some(mut remittance) = query_one(
        &conn,
        r#"
        SELECT r.*, v.companyName AS vendorName
        FROM "Remittance" r
        LEFT JOIN "Vendor" v ON v.id = r.vendorId
        WHERE r.id = ?1
        "#,
        params![id],
    )
    .ok()
    .flatten() else {
        return fail("Remittance not found");
    };

    let orders = query_all(
        &conn,
        r#"
        SELECT ro.id, ro.orderId, ro.amountCharged, ro.receivedAmount, ro.createdAt
        FROM "RemittanceOrder" ro
        WHERE ro.remittanceId = ?1
        ORDER BY ro.createdAt ASC
        "#,
        params![id],
    )
    .unwrap_or_default();

    let payments = query_all(
        &conn,
        r#"
        SELECT id, vendorId, amount, method, reference, notes, createdAt
        FROM "RemittancePayment"
        WHERE remittanceId = ?1
        ORDER BY createdAt ASC
        "#,
        params![id],
    )
    .unwrap_or_default();

    let total_charged: f64 = orders
        .iter()
        .map(|o| val_as_f64(o.get("amountCharged")))
        .sum();
    let total_received: f64 = orders
        .iter()
        .map(|o| val_as_f64(o.get("receivedAmount")))
        .sum();
    let amount_left = total_charged - total_received;

    remittance.insert("orders".into(), json!(orders));
    remittance.insert("payments".into(), json!(payments));
    remittance.insert(
        "summary".into(),
        json!({
            "orderCount": orders.len(),
            "totalCharged": format!("{total_charged:.2}"),
            "totalReceived": format!("{total_received:.2}"),
            "amountLeft": format!("{amount_left:.2}"),
        }),
    );

    ok(remittance)
}

#[tauri::command]
pub fn remittances_delete(state: State<'_, AppState>, id: String) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };
    match conn.execute(r#"DELETE FROM "Remittance" WHERE id = ?1"#, params![id]) {
        Ok(_) => ok(true),
        Err(_) => fail("Failed to delete remittance"),
    }
}

#[tauri::command]
pub fn remittances_metrics(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => {
            return json!({ "totalPending": 0, "completedThisMonth": 0, "serviceFees": 0 })
        }
    };

    let total_pending: f64 = conn
        .query_row(
            r#"
            SELECT COALESCE(SUM(ro.receivedAmount - ro.amountCharged), 0)
            FROM "RemittanceOrder" ro
            INNER JOIN "DeliveryOrder" o ON o.id = ro.orderId
            WHERE o.vendorId IS NOT NULL
              AND o.status NOT IN ('CANCELLED', 'COMPLETED', 'DELIVERED')
            "#,
            [],
            |r| r.get(0),
        )
        .unwrap_or(0.0);

    let completed_this_month: f64 = conn
        .query_row(
            r#"
            SELECT COALESCE(SUM(serviceCharge + COALESCE(additionalCharge, 0)), 0)
            FROM "DeliveryOrder"
            WHERE vendorId IS NOT NULL
              AND status IN ('COMPLETED', 'DELIVERED')
              AND strftime('%Y-%m', createdAt) = strftime('%Y-%m', 'now')
            "#,
            [],
            |r| r.get(0),
        )
        .unwrap_or(0.0);

    let service_fees: f64 = conn
        .query_row(
            r#"
            SELECT COALESCE(SUM(serviceCharge + COALESCE(additionalCharge, 0)), 0)
            FROM "DeliveryOrder"
            WHERE vendorId IS NOT NULL
              AND status IN ('COMPLETED', 'DELIVERED')
            "#,
            [],
            |r| r.get(0),
        )
        .unwrap_or(0.0);

    json!({
        "totalPending": total_pending,
        "completedThisMonth": completed_this_month,
        "serviceFees": service_fees,
    })
}

// =============================================================
// ACCOUNTING
// =============================================================

#[tauri::command]
pub fn accounting_income(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let client_orders = query_all(
        &conn,
        r#"
        SELECT
          o.id AS refId,
          'CLIENT_ORDER' AS source,
          c.fullName AS clientName,
          NULL AS vendorName,
          (o.serviceCharge + COALESCE(o.additionalCharge, 0)) AS amountCharged,
          o.amountReceived AS paymentReceived,
          o.createdAt AS date
        FROM "DeliveryOrder" o
        LEFT JOIN "Client" c ON c.id = o.clientId
        WHERE o.vendorId IS NULL
        "#,
        &[],
    )
    .unwrap_or_default();

    let remittance_orders = query_all(
        &conn,
        r#"
        SELECT
          o.id AS refId,
          'VENDOR_REMITTANCE' AS source,
          NULL AS clientName,
          v.companyName AS vendorName,
          ro.amountCharged AS amountCharged,
          ro.receivedAmount AS paymentReceived,
          ro.createdAt AS date
        FROM "RemittanceOrder" ro
        INNER JOIN "DeliveryOrder" o ON o.id = ro.orderId
        INNER JOIN "Vendor" v ON v.id = o.vendorId
        "#,
        &[],
    )
    .unwrap_or_default();

    let mut normalized: Vec<Value> = client_orders
        .into_iter()
        .chain(remittance_orders)
        .map(|row| {
            let amount_charged = val_as_f64(row.get("amountCharged"));
            let payment_received = val_as_f64(row.get("paymentReceived"));
            let outstanding = amount_charged - payment_received;
            let category = if amount_charged >= 100_000.0 {
                "High Value"
            } else {
                "Standard"
            };
            json!({
                "id": row.get("refId").cloned().unwrap_or(Value::Null),
                "source": row.get("source").cloned().unwrap_or(Value::Null),
                "client": row.get("clientName").cloned().unwrap_or(Value::Null),
                "vendor": row.get("vendorName").cloned().unwrap_or(Value::Null),
                "amountCharged": amount_charged,
                "paymentReceived": payment_received,
                "outstanding": outstanding,
                "date": row.get("date").cloned().unwrap_or(Value::Null),
                "category": category,
            })
        })
        .collect();

    normalized.sort_by(|a, b| {
        let da = a.get("date").and_then(|v| v.as_str()).unwrap_or("");
        let db = b.get("date").and_then(|v| v.as_str()).unwrap_or("");
        db.cmp(da)
    });

    ok(normalized)
}

#[tauri::command]
pub fn accounting_expenses(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return json!([]),
    };

    let rows = query_all(
        &conn,
        r#"SELECT id, type, description, amount, createdAt AS date FROM "Expense" ORDER BY createdAt DESC"#,
        &[],
    )
    .unwrap_or_default();

    json!(rows)
}

#[tauri::command]
pub fn accounting_summary(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let client_income = query_all(
        &conn,
        r#"
        SELECT
          (o.serviceCharge + COALESCE(o.additionalCharge, 0)) AS charged,
          o.amountReceived AS received
        FROM "DeliveryOrder" o
        WHERE o.vendorId IS NULL
        "#,
        &[],
    )
    .unwrap_or_default();

    let vendor_income = query_all(
        &conn,
        r#"
        SELECT
          ro.amountCharged AS charged,
          ro.receivedAmount AS received
        FROM "RemittanceOrder" ro
        INNER JOIN "Remittance" r ON r.id = ro.remittanceId
        "#,
        &[],
    )
    .unwrap_or_default();

    let expense_records = query_all(&conn, r#"SELECT type, amount FROM "Expense""#, &[])
        .unwrap_or_default();

    let mut regular_charged = 0.0f64;
    let mut regular_received = 0.0f64;
    let mut regular_pending = 0.0f64;

    for r in &client_income {
        let charged = val_as_f64(r.get("charged"));
        let received = val_as_f64(r.get("received"));
        regular_charged += charged;
        regular_received += received;
        regular_pending += charged - received;
    }

    let mut vip_charged = 0.0f64;
    let mut vip_received = 0.0f64;
    let mut vip_pending = 0.0f64;

    for r in &vendor_income {
        let charged = val_as_f64(r.get("charged"));
        let received = val_as_f64(r.get("received"));
        vip_charged += charged;
        vip_received += received;
        vip_pending += charged - received;
    }

    let total_charged = regular_charged + vip_charged;
    let total_received = regular_received + vip_received;
    let total_pending = regular_pending + vip_pending;

    let mut expense_types = Map::new();
    let mut total_expenses = 0.0f64;
    for exp in &expense_records {
        let t = exp
            .get("type")
            .and_then(|v| v.as_str())
            .unwrap_or("Other")
            .to_string();
        let amount = val_as_f64(exp.get("amount"));
        let prev = expense_types
            .get(&t)
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        expense_types.insert(t, json!(prev + amount));
        total_expenses += amount;
    }

    let profit = total_received - total_expenses;

    ok(json!({
        "incomeBreakdown": {
            "vip": {
                "charged": vip_charged,
                "received": vip_received,
                "pending": vip_pending,
            },
            "regular": {
                "charged": regular_charged,
                "received": regular_received,
                "pending": regular_pending,
            },
            "totals": {
                "charged": total_charged,
                "received": total_received,
                "pending": total_pending,
            },
        },
        "expenseBreakdown": {
            "byType": expense_types,
            "total": total_expenses,
        },
        "profitLoss": {
            "totalReceived": total_received,
            "totalExpenses": total_expenses,
            "profit": profit,
            "outstanding": total_pending,
        }
    }))
}

#[tauri::command]
pub fn accounting_create_expense(state: State<'_, AppState>, data: Map<String, Value>) -> Value {
    let Some(expense_type) = val_as_trimmed_non_empty(data.get("type")) else {
        return fail("Type and amount are required");
    };
    let amount = val_as_f64(data.get("amount"));
    if amount <= 0.0 {
        return fail("Type and amount are required");
    }
    let description = val_as_trimmed_non_empty(data.get("description"));

    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let id = Uuid::new_v4().to_string();
    if let Err(e) = conn.execute(
        r#"INSERT INTO "Expense" (id, type, description, amount) VALUES (?1, ?2, ?3, ?4)"#,
        params![id, expense_type, description, amount],
    ) {
        eprintln!("accounting_create_expense error: {e}");
        return fail("Failed to create expense");
    }

    match query_one(
        &conn,
        r#"SELECT id, type, description, amount, createdAt FROM "Expense" WHERE id = ?1"#,
        params![id],
    ) {
        Ok(Some(exp)) => ok(exp),
        _ => fail("Failed to create expense"),
    }
}

// =============================================================
// DASHBOARD
// =============================================================

#[tauri::command]
pub fn dashboard_metrics(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let total_shipments: i64 = conn
        .query_row(r#"SELECT COUNT(*) FROM "DeliveryOrder""#, [], |r| r.get(0))
        .unwrap_or(0);
    let deliveries_in_progress: i64 = conn
        .query_row(
            r#"SELECT COUNT(*) FROM "DeliveryOrder" WHERE status != 'DELIVERED'"#,
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let active_agents: i64 = conn
        .query_row(
            r#"SELECT COUNT(DISTINCT agentId) FROM "DeliveryOrder" WHERE status != 'DELIVERED'"#,
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let warehouses: i64 = conn
        .query_row(r#"SELECT COUNT(*) FROM "Warehouse""#, [], |r| r.get(0))
        .unwrap_or(0);

    json!({
        "success": true,
        "data": {
            "totalShipments": total_shipments,
            "deliveriesInProgress": deliveries_in_progress,
            "activeAgents": active_agents,
            "warehouses": warehouses,
        }
    })
}

#[tauri::command]
pub fn dashboard_shipments_analytics(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let rows = query_all(
        &conn,
        r#"
        SELECT 
          CAST(strftime('%m', createdAt) AS INTEGER) AS month,
          COUNT(*) AS totalShipments,
          SUM(CASE WHEN status = 'DELIVERED' THEN 1 ELSE 0 END) AS totalDelivered
        FROM "DeliveryOrder"
        GROUP BY month
        ORDER BY month
        "#,
        &[],
    )
    .unwrap_or_default();

    let month_names = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];

    let chart_data: Vec<Value> = month_names
        .iter()
        .enumerate()
        .map(|(idx, name)| {
            let m = (idx + 1) as i64;
            let found = rows.iter().find(|r| val_as_i64(r.get("month")) == m);
            json!({
                "name": name,
                "shipment": found.map(|r| val_as_i64(r.get("totalShipments"))).unwrap_or(0),
                "delivery": found.map(|r| val_as_i64(r.get("totalDelivered"))).unwrap_or(0),
            })
        })
        .collect();

    json!({ "success": true, "chartData": chart_data })
}

#[tauri::command]
pub fn dashboard_orders_by_location(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let rows = query_all(
        &conn,
        r#"
        SELECT 
          w.name AS warehouse,
          COUNT(o.id) AS totalOrders
        FROM "DeliveryOrder" o
        LEFT JOIN "Warehouse" w ON o.warehouseId = w.id
        GROUP BY w.id
        "#,
        &[],
    )
    .unwrap_or_default();

    let total_orders: i64 = rows.iter().map(|r| val_as_i64(r.get("totalOrders"))).sum();
    let colors = ["#FFD700", "#FF4C4C", "#00FF00", "#00FFFF"];

    let pie_data: Vec<Value> = rows
        .iter()
        .enumerate()
        .map(|(idx, r)| {
            let count = val_as_i64(r.get("totalOrders"));
            let pct = if total_orders > 0 {
                format!("{:.1}", (count as f64 / total_orders as f64) * 100.0)
            } else {
                "0.0".to_string()
            };
            let name = r
                .get("warehouse")
                .and_then(|v| v.as_str())
                .unwrap_or("Other");
            json!({
                "name": name,
                "value": pct,
                "color": colors[idx % colors.len()],
            })
        })
        .collect();

    json!({ "success": true, "pieData": pie_data })
}

#[tauri::command]
pub fn dashboard_recent_entities(state: State<'_, AppState>, limit: Option<i64>) -> Value {
    let lim = limit.unwrap_or(5);
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return fail("Database lock error"),
    };

    let recent_agents = query_all(
        &conn,
        r#"SELECT id, fullName, email, phone, status, createdAt FROM "Agent" ORDER BY createdAt DESC LIMIT ?1"#,
        params![lim],
    )
    .unwrap_or_default();

    let recent_warehouses = query_all(
        &conn,
        r#"SELECT id, name, location, capacity, status, createdAt FROM "Warehouse" ORDER BY createdAt DESC LIMIT ?1"#,
        params![lim],
    )
    .unwrap_or_default();

    ok(json!({
        "recentAgents": recent_agents,
        "recentWarehouses": recent_warehouses,
    }))
}
