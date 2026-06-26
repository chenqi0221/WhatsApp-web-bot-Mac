use serde_json::Value;
use crate::commands::whatsapp::api_get;

#[tauri::command]
pub async fn get_chats(client_id: Option<String>) -> Result<Value, String> {
    api_get("/api/chats", client_id.as_deref()).await
}

#[tauri::command]
pub async fn get_contacts(client_id: Option<String>) -> Result<Value, String> {
    api_get("/api/contacts-list", client_id.as_deref()).await
}

#[tauri::command]
pub async fn export_contacts(client_id: Option<String>) -> Result<Value, String> {
    api_get("/api/export-contacts", client_id.as_deref()).await
}

#[tauri::command]
pub async fn get_unchatted_contacts(client_id: Option<String>) -> Result<Value, String> {
    api_get("/api/contacts/unchatted", client_id.as_deref()).await
}

#[tauri::command]
pub async fn get_profile(client_id: Option<String>) -> Result<Value, String> {
    let mut data = api_get("/api/profile", client_id.as_deref()).await?;
    if let Some(obj) = data.as_object_mut() {
        obj.insert("_rust_client_id".to_string(), serde_json::json!(client_id));
    }
    Ok(data)
}