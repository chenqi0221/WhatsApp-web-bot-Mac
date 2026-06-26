use serde::{Deserialize, Serialize};
use serde_json::Value;
use crate::commands::whatsapp::api_get;
use crate::commands::whatsapp::api_post;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutoreplyRule {
    pub keyword: String,
    pub reply: String,
    pub match_type: Option<String>,
}

#[tauri::command]
pub async fn get_autoreply_rules(client_id: Option<String>) -> Result<Value, String> {
    api_get("/api/auto-reply", client_id.as_deref()).await
}

#[tauri::command]
pub async fn add_autoreply_rule(keyword: String, reply: String, match_type: Option<String>, client_id: Option<String>) -> Result<Value, String> {
    let body = serde_json::json!({ "keyword": keyword, "reply": reply, "matchType": match_type });
    api_post("/api/auto-reply", body, client_id.as_deref()).await
}

#[tauri::command]
pub async fn toggle_autoreply(enabled: bool, client_id: Option<String>) -> Result<Value, String> {
    let body = serde_json::json!({ "enabled": enabled });
    api_post("/api/auto-reply/toggle", body, client_id.as_deref()).await
}