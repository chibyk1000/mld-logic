use crate::db::{is_valid_identifier, json_to_sql_value, query_all, AppState};
use rusqlite::{params, params_from_iter, types::Value as SqlValue, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::time::Duration;
use tauri::State;
use uuid::Uuid;

const STATIC_SERVER_URL: &str = match option_env!("MLD_SERVER_URL") {
    Some(url) if !url.is_empty() => url,
    _ => "http://localhost:3000",
};

const SYNC_TABLES: &[&str] = &[
    "Warehouse",
    "Vendor",
    "Client",
    "Agent",
    "VendorOnWarehouse",
    "Product",
    "Inventory",
    "DeliveryOrder",
    "DeliveryOrderProduct",
    "Remittance",
    "RemittanceOrder",
    "RemittancePayment",
    "Expense",
    "StockTransferLog",
];

fn server_url() -> String {
    STATIC_SERVER_URL.trim().trim_end_matches('/').to_string()
}

fn get_meta(conn: &Connection, key: &str) -> Option<String> {
    conn.query_row(
        r#"SELECT value FROM "SyncState" WHERE key = ?1"#,
        params![key],
        |r| r.get(0),
    )
    .optional()
    .ok()
    .flatten()
}

fn set_meta(conn: &Connection, key: &str, value: &str) {
    let _ = conn.execute(
        r#"
        INSERT INTO "SyncState" (key, value, updatedAt)
        VALUES (?1, ?2, CURRENT_TIMESTAMP)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = CURRENT_TIMESTAMP
        "#,
        params![key, value],
    );
}

fn delete_meta(conn: &Connection, key: &str) {
    let _ = conn.execute(r#"DELETE FROM "SyncState" WHERE key = ?1"#, params![key]);
}

fn http_client(timeout_secs: u64) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(timeout_secs))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))
}

#[derive(Deserialize)]
struct RemoteLoginUser {
    id: String,
    email: String,
    name: String,
    #[serde(default)]
    role: Option<String>,
    #[serde(default)]
    status: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RemoteLoginResponse {
    success: bool,
    token: Option<String>,
    user: Option<RemoteLoginUser>,
    error: Option<String>,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SyncRecord {
    entity_type: String,
    record_id: String,
    payload: Map<String, Value>,
    #[serde(default)]
    deleted: bool,
    #[serde(default)]
    updated_at: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PullResponse {
    success: bool,
    server_time: Option<String>,
    #[serde(default)]
    user: Option<RemoteLoginUser>,
    records: Option<Vec<SyncRecord>>,
    error: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PushResponse {
    success: bool,
    synced_at: Option<String>,
    count: Option<usize>,
    error: Option<String>,
}

fn collect_local_records(conn: &Connection) -> Vec<SyncRecord> {
    let mut records = Vec::new();
    for &table in SYNC_TABLES {
        let sql = format!("SELECT * FROM \"{table}\"");
        if let Ok(rows) = query_all(conn, &sql, &[]) {
            for row in rows {
                let Some(record_id) = row.get("id").and_then(|v| v.as_str()).map(String::from) else {
                    continue;
                };
                let updated_at = row
                    .get("updatedAt")
                    .or_else(|| row.get("createdAt"))
                    .and_then(|v| v.as_str())
                    .map(String::from);
                records.push(SyncRecord {
                    entity_type: table.to_string(),
                    record_id,
                    payload: row,
                    deleted: false,
                    updated_at,
                });
            }
        }
    }
    records
}

fn apply_pulled_records(conn: &mut Connection, records: &[SyncRecord]) -> Result<usize, String> {
    if records.is_empty() {
        return Ok(0);
    }

    conn.execute_batch("PRAGMA foreign_keys = OFF;")
        .map_err(|e| e.to_string())?;

    let mut applied = 0usize;
    let res = (|| -> Result<(), String> {
        let tx = conn.transaction().map_err(|e| e.to_string())?;

        // Apply in topological table order so parent rows land before children
        for &table in SYNC_TABLES {
            for rec in records.iter().filter(|r| r.entity_type == table) {
                if !is_valid_identifier(table) {
                    continue;
                }

                if rec.deleted {
                    let _ = tx.execute(
                        &format!("DELETE FROM \"{table}\" WHERE id = ?1"),
                        params![rec.record_id],
                    );
                    applied += 1;
                    continue;
                }

                // Fetch valid columns for this SQLite table
                let mut valid_cols = Vec::new();
                {
                    let mut pragma_stmt = tx
                        .prepare(&format!("PRAGMA table_info(\"{table}\")"))
                        .map_err(|e| e.to_string())?;
                    let cols = pragma_stmt
                        .query_map([], |r| r.get::<_, String>(1))
                        .map_err(|e| e.to_string())?;
                    for c in cols.flatten() {
                        valid_cols.push(c);
                    }
                }

                let mut cols_to_write = Vec::new();
                let mut sql_values: Vec<SqlValue> = Vec::new();
                for (k, v) in &rec.payload {
                    if valid_cols.contains(k) {
                        cols_to_write.push(format!("\"{k}\""));
                        sql_values.push(json_to_sql_value(v));
                    }
                }

                if cols_to_write.is_empty() {
                    continue;
                }

                let placeholders = vec!["?"; cols_to_write.len()].join(", ");
                let sql = format!(
                    "INSERT OR REPLACE INTO \"{table}\" ({}) VALUES ({})",
                    cols_to_write.join(", "),
                    placeholders
                );

                tx.execute(&sql, params_from_iter(sql_values))
                    .map_err(|e| format!("Sync apply error on {table}/{}: {e}", rec.record_id))?;
                applied += 1;
            }
        }

        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    })();

    let _ = conn.execute_batch("PRAGMA foreign_keys = ON;");
    res?;
    Ok(applied)
}

async fn perform_sync(
    state: &AppState,
    server_url: &str,
    token: &str,
) -> Result<(usize, usize, String), String> {
    let client = http_client(20)?;

    let since = {
        let conn = state.db.lock().map_err(|_| "Database lock error".to_string())?;
        get_meta(&conn, "last_synced_at")
    };

    // 1. Pull remote records
    let mut pull_url = format!("{server_url}/api/desktop/sync/pull");
    if let Some(ref s) = since {
        if !s.is_empty() {
            pull_url.push_str(&format!("?since={s}"));
        }
    }

    let pull_resp = client
        .get(&pull_url)
        .bearer_auth(token)
        .send()
        .await
        .map_err(|e| format!("Unable to reach sync server: {e}"))?;

    if pull_resp.status().as_u16() == 401 {
        return Err("Session expired. Please sign in again.".to_string());
    }

    let pull_data: PullResponse = pull_resp
        .json()
        .await
        .map_err(|e| format!("Invalid pull response: {e}"))?;

    if !pull_data.success {
        return Err(pull_data
            .error
            .unwrap_or_else(|| "Failed to pull cloud data".to_string()));
    }

    let pulled_records = pull_data.records.unwrap_or_default();
    let pulled_user = pull_data.user;
    let pulled_count = {
        let mut conn = state.db.lock().map_err(|_| "Database lock error".to_string())?;
        if let Some(ref u) = pulled_user {
            set_meta(&conn, "user_name", &u.name);
            if let Some(ref r) = u.role {
                set_meta(&conn, "user_role", r);
            }
            if let Some(ref s) = u.status {
                set_meta(&conn, "user_status", s);
            }
        }
        apply_pulled_records(&mut conn, &pulled_records)?
    };

    // 2. Push local records to cloud
    let local_records = {
        let conn = state.db.lock().map_err(|_| "Database lock error".to_string())?;
        collect_local_records(&conn)
    };

    let push_url = format!("{server_url}/api/desktop/sync/push");
    let push_resp = client
        .post(&push_url)
        .bearer_auth(token)
        .header("x-client-source", "desktop")
        .json(&json!({ "records": local_records }))
        .send()
        .await
        .map_err(|e| format!("Failed to push to sync server: {e}"))?;

    if push_resp.status().as_u16() == 401 {
        return Err("Session expired. Please sign in again.".to_string());
    }

    let push_data: PushResponse = push_resp
        .json()
        .await
        .map_err(|e| format!("Invalid push response: {e}"))?;

    if !push_data.success {
        return Err(push_data
            .error
            .unwrap_or_else(|| "Failed to push local data".to_string()));
    }

    let synced_at = push_data
        .synced_at
        .or(pull_data.server_time)
        .unwrap_or_default();
    let pushed_count = push_data.count.unwrap_or(local_records.len());

    // 3. Flush unsynced local activity logs to cloud
    let unsynced_logs = {
        let conn = state.db.lock().map_err(|_| "Database lock error".to_string())?;
        query_all(
            &conn,
            r#"SELECT id, action, entityType, entityId, source, details, createdAt FROM "ActivityLog" WHERE synced = 0 ORDER BY createdAt ASC LIMIT 200"#,
            &[],
        )
        .unwrap_or_default()
    };

    if !unsynced_logs.is_empty() {
        let payload_logs: Vec<Value> = unsynced_logs
            .iter()
            .map(|r| {
                json!({
                    "action": r.get("action").and_then(|v| v.as_str()).unwrap_or("desktop.action"),
                    "entityType": r.get("entityType").and_then(|v| v.as_str()).unwrap_or("System"),
                    "entityId": r.get("entityId").and_then(|v| v.as_str()),
                    "source": r.get("source").and_then(|v| v.as_str()).unwrap_or("desktop"),
                    "details": r.get("details").and_then(|v| v.as_str()),
                    "createdAt": r.get("createdAt").and_then(|v| v.as_str()),
                })
            })
            .collect();

        let activity_url = format!("{server_url}/api/desktop/activity");
        if let Ok(resp) = client
            .post(&activity_url)
            .bearer_auth(token)
            .json(&json!({ "logs": payload_logs }))
            .send()
            .await
        {
            if resp.status().is_success() {
                if let Ok(conn) = state.db.lock() {
                    for row in &unsynced_logs {
                        if let Some(id) = row.get("id").and_then(|v| v.as_str()) {
                            let _ = conn.execute(
                                r#"UPDATE "ActivityLog" SET synced = 1 WHERE id = ?1"#,
                                params![id],
                            );
                        }
                    }
                }
            }
        }
    }

    {
        let conn = state.db.lock().map_err(|_| "Database lock error".to_string())?;
        if !synced_at.is_empty() {
            set_meta(&conn, "last_synced_at", &synced_at);
        }
        set_meta(&conn, "auth_mode", "online");
    }

    Ok((pulled_count, pushed_count, synced_at))
}

// =============================================================
// TAURI COMMANDS
// =============================================================

#[tauri::command]
pub fn auth_get_session(state: State<'_, AppState>) -> Value {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return json!({ "authenticated": false }),
    };

    let email = get_meta(&conn, "user_email");
    let user_id = get_meta(&conn, "user_id");
    let name = get_meta(&conn, "user_name");
    let role = get_meta(&conn, "user_role").unwrap_or_else(|| "admin".to_string());
    let status = get_meta(&conn, "user_status").unwrap_or_else(|| "active".to_string());
    let mode = get_meta(&conn, "auth_mode").unwrap_or_else(|| "offline".to_string());
    let last_synced_at = get_meta(&conn, "last_synced_at");
    let has_token = get_meta(&conn, "auth_token").is_some();

    if let Some(user_email) = email {
        json!({
            "authenticated": true,
            "mode": mode,
            "hasToken": has_token,
            "lastSyncedAt": last_synced_at,
            "user": {
                "id": user_id.unwrap_or_default(),
                "email": user_email,
                "name": name.unwrap_or_else(|| user_email.clone()),
                "role": role,
                "status": status,
            }
        })
    } else {
        json!({
            "authenticated": false,
            "lastSyncedAt": last_synced_at,
        })
    }
}

#[tauri::command]
pub async fn auth_check_connection() -> Result<Value, String> {
    let url = server_url();

    let Ok(client) = http_client(4) else {
        return Ok(json!({ "online": false }));
    };

    let health_url = format!("{url}/api/health");
    let online = match client.get(&health_url).send().await {
        Ok(resp) => resp.status().is_success(),
        Err(_) => false,
    };

    Ok(json!({ "online": online }))
}

#[tauri::command]
pub async fn auth_login(
    state: State<'_, AppState>,
    email: String,
    password: String,
) -> Result<Value, String> {
    let trimmed_email = email.trim().to_lowercase();
    if trimmed_email.is_empty() || password.is_empty() {
        return Ok(json!({ "success": false, "error": "Email and password are required." }));
    }

    let resolved_url = server_url();

    // 1. Attempt Online Sign-In against mld-logistic
    if let Ok(client) = http_client(8) {
        let login_url = format!("{resolved_url}/api/desktop/auth/login");
        match client
            .post(&login_url)
            .json(&json!({ "email": trimmed_email, "password": password, "source": "desktop" }))
            .send()
            .await
        {
            Ok(resp) => {
                let status = resp.status();
                let body = resp.json::<RemoteLoginResponse>().await.ok();

                if status.is_success() {
                    if let Some(RemoteLoginResponse {
                        success: true,
                        token: Some(token),
                        user: Some(user),
                        ..
                    }) = body
                    {
                        let user_role = user.role.clone().unwrap_or_else(|| "admin".to_string());
                        let user_status = user.status.clone().unwrap_or_else(|| "active".to_string());
                        // Cache credentials locally for future offline sign-in
                        let cached_hash = bcrypt::hash(&password, 10).ok();
                        {
                            if let Ok(conn) = state.db.lock() {
                                set_meta(&conn, "auth_token", &token);
                                set_meta(&conn, "user_id", &user.id);
                                set_meta(&conn, "user_email", &user.email);
                                set_meta(&conn, "user_name", &user.name);
                                set_meta(&conn, "user_role", &user_role);
                                set_meta(&conn, "user_status", &user_status);
                                set_meta(&conn, "auth_mode", "online");

                                if let Some(hash) = cached_hash {
                                    let existing_id: Option<String> = conn
                                        .query_row(
                                            r#"SELECT id FROM "User" WHERE LOWER(email) = LOWER(?1)"#,
                                            params![user.email],
                                            |r| r.get(0),
                                        )
                                        .optional()
                                        .unwrap_or(None);

                                    if existing_id.is_some() {
                                        let _ = conn.execute(
                                            r#"UPDATE "User" SET password = ?1, updatedAt = CURRENT_TIMESTAMP WHERE LOWER(email) = LOWER(?2)"#,
                                            params![hash, user.email],
                                        );
                                    } else {
                                        let _ = conn.execute(
                                            r#"INSERT INTO "User" (id, email, password) VALUES (?1, ?2, ?3)"#,
                                            params![Uuid::new_v4().to_string(), user.email, hash],
                                        );
                                    }
                                }
                            }
                        }

                        // Automatically sync cloud data on login (pulls remote data on new device + pushes local)
                        let sync_result = perform_sync(&state, &resolved_url, &token).await;
                        let (synced, sync_info) = match sync_result {
                            Ok((pulled, pushed, synced_at)) => (
                                true,
                                json!({ "pulled": pulled, "pushed": pushed, "lastSyncedAt": synced_at }),
                            ),
                            Err(e) => (false, json!({ "error": e })),
                        };

                        return Ok(json!({
                            "success": true,
                            "mode": "online",
                            "synced": synced,
                            "sync": sync_info,
                            "user": {
                                "id": user.id,
                                "email": user.email,
                                "name": user.name,
                                "role": user_role,
                                "status": user_status,
                            }
                        }));
                    }
                }

                // Server responded explicitly with an auth error (400 / 401 / 429) — do NOT bypass!
                let err_msg = body
                    .and_then(|b| b.error)
                    .unwrap_or_else(|| format!("Authentication failed ({status})"));
                return Ok(json!({ "success": false, "error": err_msg }));
            }
            Err(_) => {
                // Network unreachable — fall through to offline login
            }
        }
    }

    // 2. Offline Fallback: verify against locally cached credentials in SQLite
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return Ok(json!({ "success": false, "error": "Database lock error" })),
    };

    let local_user: Option<(String, String, String)> = conn
        .query_row(
            r#"SELECT id, email, password FROM "User" WHERE LOWER(email) = LOWER(?1)"#,
            params![trimmed_email],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()
        .unwrap_or(None);

    let Some((id, user_email, hash)) = local_user else {
        return Ok(json!({
            "success": false,
            "offline": true,
            "error": "Server unreachable and no offline credentials cached for this account. Connect online for your first sign-in."
        }));
    };

    match bcrypt::verify(&password, &hash) {
        Ok(true) => {
            let name = get_meta(&conn, "user_name").unwrap_or_else(|| user_email.clone());
            set_meta(&conn, "user_id", &id);
            set_meta(&conn, "user_email", &user_email);
            set_meta(&conn, "user_name", &name);
            set_meta(&conn, "auth_mode", "offline");

            Ok(json!({
                "success": true,
                "mode": "offline",
                "synced": false,
                "user": {
                    "id": id,
                    "email": user_email,
                    "name": name,
                }
            }))
        }
        _ => Ok(json!({
            "success": false,
            "offline": true,
            "error": "Incorrect password (offline mode)."
        })),
    }
}

#[tauri::command]
pub async fn auth_logout(state: State<'_, AppState>) -> Result<Value, String> {
    let url = server_url();
    let token = {
        let conn = match state.db.lock() {
            Ok(c) => c,
            Err(_) => return Ok(json!({ "success": false, "error": "Database lock error" })),
        };
        get_meta(&conn, "auth_token")
    };

    if let (Some(tok), Ok(client)) = (token, http_client(4)) {
        let _ = client
            .post(format!("{url}/api/desktop/auth/logout"))
            .bearer_auth(tok)
            .send()
            .await;
    }

    if let Ok(conn) = state.db.lock() {
        delete_meta(&conn, "auth_token");
        delete_meta(&conn, "user_id");
        delete_meta(&conn, "user_email");
        delete_meta(&conn, "user_name");
        delete_meta(&conn, "auth_mode");
    }

    Ok(json!({ "success": true }))
}

#[tauri::command]
pub async fn sync_now(state: State<'_, AppState>) -> Result<Value, String> {
    let url = server_url();
    let token = {
        let conn = match state.db.lock() {
            Ok(c) => c,
            Err(_) => return Ok(json!({ "success": false, "error": "Database lock error" })),
        };
        get_meta(&conn, "auth_token")
    };

    let Some(token) = token else {
        return Ok(json!({
            "success": false,
            "error": "You are in offline mode. Sign in while online to sync with the cloud."
        }));
    };

    match perform_sync(&state, &url, &token).await {
        Ok((pulled, pushed, last_synced_at)) => Ok(json!({
            "success": true,
            "pulled": pulled,
            "pushed": pushed,
            "lastSyncedAt": last_synced_at,
        })),
        Err(err) => Ok(json!({
            "success": false,
            "error": err,
        })),
    }
}

// =============================================================
// REMOTE USER MANAGEMENT & ACTIVITY LOGS
// =============================================================

fn get_auth_token(state: &State<'_, AppState>) -> Result<Option<String>, String> {
    let conn = state.db.lock().map_err(|_| "Database lock error".to_string())?;
    Ok(get_meta(&conn, "auth_token"))
}

#[tauri::command]
pub async fn remote_users_list(state: State<'_, AppState>) -> Result<Value, String> {
    let Some(token) = get_auth_token(&state)? else {
        return Ok(json!({
            "success": false,
            "offline": true,
            "error": "Sign in while online to manage users."
        }));
    };

    let client = http_client(12)?;
    let url = format!("{}/api/desktop/users", server_url());
    match client.get(&url).bearer_auth(&token).send().await {
        Ok(resp) => match resp.json::<Value>().await {
            Ok(val) => Ok(val),
            Err(e) => Ok(json!({ "success": false, "error": format!("Invalid server response: {e}") })),
        },
        Err(_) => Ok(json!({
            "success": false,
            "offline": true,
            "error": "Unable to reach cloud server."
        })),
    }
}

#[tauri::command]
pub async fn remote_users_create(state: State<'_, AppState>, data: Value) -> Result<Value, String> {
    let Some(token) = get_auth_token(&state)? else {
        return Ok(json!({ "success": false, "error": "Sign in while online to create users." }));
    };

    let mut payload = data.as_object().cloned().unwrap_or_default();
    payload.insert("source".to_string(), Value::String("desktop".to_string()));

    let client = http_client(12)?;
    let url = format!("{}/api/desktop/users", server_url());
    match client
        .post(&url)
        .bearer_auth(&token)
        .json(&Value::Object(payload))
        .send()
        .await
    {
        Ok(resp) => match resp.json::<Value>().await {
            Ok(val) => Ok(val),
            Err(e) => Ok(json!({ "success": false, "error": format!("Invalid server response: {e}") })),
        },
        Err(e) => Ok(json!({ "success": false, "error": format!("Server unreachable: {e}") })),
    }
}

#[tauri::command]
pub async fn remote_users_update(
    state: State<'_, AppState>,
    id: String,
    data: Value,
) -> Result<Value, String> {
    let Some(token) = get_auth_token(&state)? else {
        return Ok(json!({ "success": false, "error": "Sign in while online to update users." }));
    };

    let mut payload = data.as_object().cloned().unwrap_or_default();
    payload.insert("source".to_string(), Value::String("desktop".to_string()));

    let client = http_client(12)?;
    let url = format!("{}/api/desktop/users/{id}", server_url());
    match client
        .patch(&url)
        .bearer_auth(&token)
        .json(&Value::Object(payload))
        .send()
        .await
    {
        Ok(resp) => match resp.json::<Value>().await {
            Ok(val) => Ok(val),
            Err(e) => Ok(json!({ "success": false, "error": format!("Invalid server response: {e}") })),
        },
        Err(e) => Ok(json!({ "success": false, "error": format!("Server unreachable: {e}") })),
    }
}

#[tauri::command]
pub async fn remote_users_delete(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    let Some(token) = get_auth_token(&state)? else {
        return Ok(json!({ "success": false, "error": "Sign in while online to delete users." }));
    };

    let client = http_client(12)?;
    let url = format!("{}/api/desktop/users/{id}?source=desktop", server_url());
    match client.delete(&url).bearer_auth(&token).send().await {
        Ok(resp) => match resp.json::<Value>().await {
            Ok(val) => Ok(val),
            Err(e) => Ok(json!({ "success": false, "error": format!("Invalid server response: {e}") })),
        },
        Err(e) => Ok(json!({ "success": false, "error": format!("Server unreachable: {e}") })),
    }
}

#[tauri::command]
pub async fn activity_list(
    state: State<'_, AppState>,
    source: Option<String>,
    query: Option<String>,
    limit: Option<usize>,
) -> Result<Value, String> {
    let lim = limit.unwrap_or(100).min(300);

    // 1. Try cloud server first if authenticated online
    if let Some(token) = get_auth_token(&state)? {
        if let Ok(client) = http_client(10) {
            let mut url = format!("{}/api/desktop/activity?limit={lim}", server_url());
            if let Some(ref s) = source {
                if !s.is_empty() && s != "all" {
                    url.push_str(&format!("&source={s}"));
                }
            }
            if let Some(ref q) = query {
                if !q.trim().is_empty() {
                    let encoded = q.trim().replace(' ', "%20");
                    url.push_str(&format!("&q={encoded}"));
                }
            }
            if let Ok(resp) = client.get(&url).bearer_auth(&token).send().await {
                if resp.status().is_success() {
                    if let Ok(mut val) = resp.json::<Value>().await {
                        if let Some(obj) = val.as_object_mut() {
                            obj.insert("mode".to_string(), Value::String("online".to_string()));
                        }
                        return Ok(val);
                    }
                }
            }
        }
    }

    // 2. Fallback to local SQLite ActivityLog
    let conn = state.db.lock().map_err(|_| "Database lock error".to_string())?;
    let rows = query_all(
        &conn,
        &format!(
            r#"SELECT id, userId, actorEmail, actorName, action, entityType, entityId, source, details, createdAt
               FROM "ActivityLog"
               ORDER BY createdAt DESC
               LIMIT {lim}"#
        ),
        &[],
    )
    .unwrap_or_default();

    let logs: Vec<Value> = rows.into_iter().map(Value::Object).collect();
    Ok(json!({
        "success": true,
        "mode": "offline",
        "logs": logs
    }))
}

#[tauri::command]
pub async fn activity_record(
    state: State<'_, AppState>,
    action: String,
    entity_type: String,
    entity_id: Option<String>,
    details: Option<String>,
) -> Result<Value, String> {
    let id = Uuid::new_v4().to_string();
    let (token, user_id, actor_email, actor_name) = {
        let conn = state.db.lock().map_err(|_| "Database lock error".to_string())?;
        let tok = get_meta(&conn, "auth_token");
        let uid = get_meta(&conn, "user_id");
        let email = get_meta(&conn, "user_email").unwrap_or_else(|| "local@desktop".to_string());
        let name = get_meta(&conn, "user_name").unwrap_or_else(|| email.clone());

        let _ = conn.execute(
            r#"INSERT INTO "ActivityLog" (id, userId, actorEmail, actorName, action, entityType, entityId, source, details, synced)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'desktop', ?8, 0)"#,
            params![id, uid, email, name, action, entity_type, entity_id, details],
        );
        (tok, uid, email, name)
    };

    if let (Some(tok), Ok(client)) = (token, http_client(6)) {
        let url = format!("{}/api/desktop/activity", server_url());
        if let Ok(resp) = client
            .post(&url)
            .bearer_auth(&tok)
            .json(&json!({
                "action": action,
                "entityType": entity_type,
                "entityId": entity_id,
                "source": "desktop",
                "details": details,
            }))
            .send()
            .await
        {
            if resp.status().is_success() {
                if let Ok(conn) = state.db.lock() {
                    let _ = conn.execute(
                        r#"UPDATE "ActivityLog" SET synced = 1 WHERE id = ?1"#,
                        params![id],
                    );
                }
            }
        }
    }

    Ok(json!({
        "success": true,
        "id": id,
        "userId": user_id,
        "actorEmail": actor_email,
        "actorName": actor_name
    }))
}

#[tauri::command]
pub async fn auth_update_profile(state: State<'_, AppState>, data: Value) -> Result<Value, String> {
    let Some(token) = get_auth_token(&state)? else {
        return Ok(json!({
            "success": false,
            "error": "Sign in while online to update your profile or password."
        }));
    };

    let mut payload = data.as_object().cloned().unwrap_or_default();
    payload.insert("source".to_string(), Value::String("desktop".to_string()));

    let client = http_client(12)?;
    let url = format!("{}/api/desktop/auth/profile", server_url());
    match client
        .patch(&url)
        .bearer_auth(&token)
        .json(&Value::Object(payload))
        .send()
        .await
    {
        Ok(resp) => match resp.json::<Value>().await {
            Ok(val) => {
                if val.get("success").and_then(|v| v.as_bool()) == Some(true) {
                    if let Ok(conn) = state.db.lock() {
                        if let Some(new_token) = val.get("token").and_then(|v| v.as_str()) {
                            set_meta(&conn, "auth_token", new_token);
                        }
                        if let Some(user) = val.get("user") {
                            if let Some(name) = user.get("name").and_then(|v| v.as_str()) {
                                set_meta(&conn, "user_name", name);
                            }
                            if let Some(email) = user.get("email").and_then(|v| v.as_str()) {
                                set_meta(&conn, "user_email", email);
                            }
                            if let Some(role) = user.get("role").and_then(|v| v.as_str()) {
                                set_meta(&conn, "user_role", role);
                            }
                            if let Some(status) = user.get("status").and_then(|v| v.as_str()) {
                                set_meta(&conn, "user_status", status);
                            }
                        }
                    }
                }
                Ok(val)
            }
            Err(e) => Ok(json!({ "success": false, "error": format!("Invalid server response: {e}") })),
        },
        Err(e) => Ok(json!({ "success": false, "error": format!("Server unreachable: {e}") })),
    }
}


#[tauri::command]
pub async fn web_data_list(state: State<'_, AppState>, data_type: String) -> Result<Value, String> {
    let Some(token) = get_auth_token(&state)? else {
        return Ok(json!({
            "success": false,
            "offline": true,
            "error": "Sign in while online to view website data."
        }));
    };

    let client = http_client(12)?;
    let url = format!("{}/api/desktop/web-data?type={}", server_url(), data_type);
    match client.get(&url).bearer_auth(&token).send().await {
        Ok(resp) => match resp.json::<Value>().await {
            Ok(val) => Ok(val),
            Err(e) => Ok(json!({ "success": false, "error": format!("Invalid server response: {e}") })),
        },
        Err(_) => Ok(json!({
            "success": false,
            "offline": true,
            "error": "Unable to reach cloud server."
        })),
    }
}
