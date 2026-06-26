use serde_json::Value;
use crate::commands::whatsapp::api_get;
use crate::commands::whatsapp::api_post;

#[tauri::command]
pub async fn send_message_direct(to: String, message: String, client_id: Option<String>) -> Result<Value, String> {
    let body = serde_json::json!({ "to": to, "message": message });
    api_post("/api/send", body, client_id.as_deref()).await
}

#[tauri::command]
pub async fn get_chat_messages(chat_id: String, _limit: Option<u32>, client_id: Option<String>) -> Result<Value, String> {
    let path = format!("/api/chat/{}", chat_id);
    api_get(&path, client_id.as_deref()).await
}