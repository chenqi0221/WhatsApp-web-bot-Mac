use serde_json::Value;
use crate::commands::whatsapp::api_get;
use crate::commands::whatsapp::api_post;

#[tauri::command]
pub async fn get_scheduled_tasks(client_id: Option<String>) -> Result<Value, String> {
    api_get("/api/scheduled-tasks", client_id.as_deref()).await
}

#[tauri::command]
pub async fn create_scheduled_task(
    name: String,
    task_type: String,
    daily_time: Option<String>,
    time: Option<String>,
    message: String,
    target: String,
    client_id: Option<String>,
) -> Result<Value, String> {
    let body = serde_json::json!({
        "name": name,
        "type": task_type,
        "dailyTime": daily_time,
        "time": time,
        "message": message,
        "target": target,
    });
    api_post("/api/scheduled-tasks", body, client_id.as_deref()).await
}