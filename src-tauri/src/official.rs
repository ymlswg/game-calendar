use std::time::Duration;

fn official_url(provider: &str, path: &str) -> Result<String, String> {
    let host = match provider {
        "arknights" => "ak.hypergryph.com",
        "endfield" => "endfield.hypergryph.com",
        _ => return Err("不支持的官方来源".into()),
    };
    let valid_path = path == "/news" || path.strip_prefix("/news/")
        .is_some_and(|id| !id.is_empty() && id.len() <= 12 && id.bytes().all(|c| c.is_ascii_digit()));
    if !valid_path { return Err("不支持的公告路径".into()); }
    Ok(format!("https://{host}{path}"))
}

#[tauri::command]
pub async fn fetch_official_news(provider: String, path: String) -> Result<String, String> {
    let url = official_url(&provider, &path)?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("DesktopCalendar/0.1 official-activity-reader")
        .build().map_err(|e| e.to_string())?;
    let mut response = client.get(url).send().await.map_err(|e| e.to_string())?
        .error_for_status().map_err(|e| e.to_string())?;
    if !response.status().is_success() { return Err("官网返回了非成功响应".into()); }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|e| e.to_string())? {
        if bytes.len() + chunk.len() > 3_000_000 { return Err("官网响应过大".into()); }
        bytes.extend_from_slice(&chunk);
    }
    String::from_utf8(bytes).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_official_news_paths_are_allowed() {
        assert!(official_url("arknights", "/news/2819").is_ok());
        for path in ["//evil.test", "/news/../account", "/news/1?redirect=x", "/news/"] {
            assert!(official_url("endfield", path).is_err());
        }
        assert!(official_url("other", "/news").is_err());
    }
}
