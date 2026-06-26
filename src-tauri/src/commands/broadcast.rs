use serde_json::Value;
use crate::commands::whatsapp::api_get;
use crate::commands::whatsapp::api_post;
use crate::models::broadcast::BroadcastOptions;

#[tauri::command]
pub async fn start_broadcast(options: BroadcastOptions, client_id: Option<String>) -> Result<Value, String> {
    let body = serde_json::to_value(&options).map_err(|e| e.to_string())?;
    api_post("/api/broadcast", body, client_id.as_deref()).await
}

#[tauri::command]
pub async fn stop_broadcast(client_id: Option<String>) -> Result<Value, String> {
    api_post("/api/broadcast/stop", serde_json::json!({}), client_id.as_deref()).await
}

#[tauri::command]
pub async fn get_broadcast_status(client_id: Option<String>) -> Result<Value, String> {
    api_get("/api/broadcast-status", client_id.as_deref()).await
}