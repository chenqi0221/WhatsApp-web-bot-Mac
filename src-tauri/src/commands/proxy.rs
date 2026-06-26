use serde_json::Value;
use crate::commands::whatsapp::api_get;
use crate::commands::whatsapp::api_post;
use crate::commands::whatsapp::api_put;
use crate::commands::whatsapp::api_delete;

#[tauri::command]
pub async fn proxy_get(path: String, client_id: Option<String>) -> Result<Value, String> {
    api_get(&path, client_id.as_deref()).await
}

#[tauri::command]
pub async fn proxy_post(path: String, body: Option<serde_json::Value>, client_id: Option<String>) -> Result<Value, String> {
    let b = body.unwrap_or(serde_json::json!({}));
    api_post(&path, b, client_id.as_deref()).await
}

#[tauri::command]
pub async fn proxy_put(path: String, body: Option<serde_json::Value>, client_id: Option<String>) -> Result<Value, String> {
    let b = body.unwrap_or(serde_json::json!({}));
    api_put(&path, b, client_id.as_deref()).await
}

#[tauri::command]
pub async fn proxy_delete(path: String, client_id: Option<String>) -> Result<Value, String> {
    api_delete(&path, client_id.as_deref()).await
}