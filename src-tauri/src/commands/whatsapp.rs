use serde::{Deserialize, Serialize};
use serde_json::Value;
use crate::services::node_process::get_node_api_url;
use tauri::{Manager, WebviewWindowBuilder, WebviewUrl};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StatusResponse {
    pub status: String,
    pub message: Option<String>,
    pub client_id: Option<String>,
    pub qr: Option<String>,
    pub last_active: Option<String>,
    pub current_account: Option<String>,
    pub account_level: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectRequest {
    pub force_new: bool,
    pub client_id: Option<String>,
    pub account_name: Option<String>,
    pub instance_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateWindowRequest {
    pub client_id: String,
    pub account_name: Option<String>,
}

/// 通用 HTTP GET 请求，返回 JSON Value
pub(crate) async fn api_get(path: &str, client_id: Option<&str>) -> Result<Value, String> {
    let client = reqwest::Client::builder().no_proxy().build().expect("reqwest client");
    let url = if let Some(cid) = client_id {
        let sep = if path.contains('?') { '&' } else { '?' };
        format!("{}{}{}clientId={}", get_node_api_url(), path, sep, cid)
    } else {
        format!("{}{}", get_node_api_url(), path)
    };
    let response = client.get(&url).send().await.map_err(|e| format!("[REQWEST] connect failed: {}", e))?;
    let status = response.status();
    let body_text = response.text().await.map_err(|e| format!("[REQWEST] read body failed: {}", e))?;
    let data: Value = serde_json::from_str(&body_text).map_err(|e| {
        format!("[REQWEST] JSON parse fail (status={}): {} | body={}", status, e, &body_text[..body_text.len().min(300)])
    })?;
    Ok(data)
}

/// 通用 HTTP POST 请求，返回 JSON Value
pub(crate) async fn api_post(path: &str, body: serde_json::Value, client_id: Option<&str>) -> Result<Value, String> {
    let client = reqwest::Client::builder().no_proxy().build().expect("reqwest client");
    let url = if let Some(cid) = client_id {
        let sep = if path.contains('?') { '&' } else { '?' };
        format!("{}{}{}clientId={}", get_node_api_url(), path, sep, cid)
    } else {
        format!("{}{}", get_node_api_url(), path)
    };
    let response = client.post(&url).json(&body).send().await.map_err(|e| e.to_string())?;
    let data = response.json().await.map_err(|e| e.to_string())?;
    Ok(data)
}

/// 通用 HTTP PUT 请求，返回 JSON Value
pub(crate) async fn api_put(path: &str, body: serde_json::Value, client_id: Option<&str>) -> Result<Value, String> {
    let client = reqwest::Client::builder().no_proxy().build().expect("reqwest client");
    let url = if let Some(cid) = client_id {
        let sep = if path.contains('?') { '&' } else { '?' };
        format!("{}{}{}clientId={}", get_node_api_url(), path, sep, cid)
    } else {
        format!("{}{}", get_node_api_url(), path)
    };
    let response = client.put(&url).json(&body).send().await.map_err(|e| e.to_string())?;
    let data = response.json().await.map_err(|e| e.to_string())?;
    Ok(data)
}

/// 通用 HTTP DELETE 请求，返回 JSON Value
pub(crate) async fn api_delete(path: &str, client_id: Option<&str>) -> Result<Value, String> {
    let client = reqwest::Client::builder().no_proxy().build().expect("reqwest client");
    let url = if let Some(cid) = client_id {
        let sep = if path.contains('?') { '&' } else { '?' };
        format!("{}{}{}clientId={}", get_node_api_url(), path, sep, cid)
    } else {
        format!("{}{}", get_node_api_url(), path)
    };
    let response = client.delete(&url).send().await.map_err(|e| e.to_string())?;
    let data = response.json().await.map_err(|e| e.to_string())?;
    Ok(data)
}

#[tauri::command]
pub async fn connect(client_id: Option<String>, request: ConnectRequest) -> Result<Value, String> {
    let effective_cid = request.client_id.clone().or(client_id);
    let body = serde_json::json!({
        "forceNew": request.force_new,
        "clientId": effective_cid,
        "accountName": request.account_name,
        "instanceId": request.instance_id,
    });
    api_post("/api/connect", body, effective_cid.as_deref()).await
}

#[tauri::command]
pub async fn disconnect(client_id: Option<String>) -> Result<Value, String> {
    api_post("/api/logout", serde_json::json!({}), client_id.as_deref()).await
}

#[tauri::command]
pub async fn get_status(client_id: Option<String>) -> Result<Value, String> {
    let mut data = api_get("/api/status", client_id.as_deref()).await?;
    if let Some(obj) = data.as_object_mut() {
        obj.insert("_rust_client_id".to_string(), serde_json::json!(client_id));
    }
    Ok(data)
}

#[tauri::command]
pub async fn create_account_window(app: tauri::AppHandle, request: CreateWindowRequest) -> Result<Value, String> {
    let label = format!("account_{}", request.client_id);

    if let Some(window) = app.get_webview_window(&label) {
        window.set_focus().map_err(|e| e.to_string())?;
        return Ok(serde_json::json!({"success": true, "label": label, "existed": true}));
    }

    // 生成唯一的 instanceId，确保每个窗口有独立的浏览器环境
    let instance_id = format!("win_{}_{}", 
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis(),
        rand::random::<u16>()
    );

    let url = WebviewUrl::App(
        format!("index.html?clientId={}&instanceId={}", request.client_id, instance_id).into(),
    );

    let title = format!(
        "WhatsApp Bot - {}",
        request.account_name.as_deref().unwrap_or(&request.client_id)
    );

    WebviewWindowBuilder::new(&app, &label, url)
        .title(title)
        .inner_size(1400.0, 900.0)
        .min_inner_size(800.0, 600.0)
        .build()
        .map_err(|e| e.to_string())?;

    Ok(serde_json::json!({"success": true, "label": label, "instanceId": instance_id}))
}
