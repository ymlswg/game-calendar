//! Signed, stable-channel updates for the single-EXE portable distribution.
use base64::{engine::general_purpose::STANDARD, Engine};
use minisign_verify::{PublicKey, Signature};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{fs, io::Write, sync::{atomic::{AtomicBool, Ordering}, Mutex}, time::Duration};
use tauri::{AppHandle, Emitter, Manager, State};

const RELEASES: &str = "https://github.com/ymlswg/game-calendar/releases";
const MAX_MANIFEST: usize = 128 * 1024;
const MAX_EXE: u64 = 128 * 1024 * 1024;
const PUBLIC_KEY: &str = include_str!("../updater.pub");

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Manifest {
    pub format: u32,
    pub version: String,
    pub platform: String,
    pub notes: String,
    pub url: String,
    pub sha256: String,
    pub size: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo { current_version: String, update: Option<Manifest> }

#[derive(Default)]
pub struct Updater { manifest: Mutex<Option<Manifest>>, busy: AtomicBool }

struct BusyGuard<'a>(&'a AtomicBool);
impl Drop for BusyGuard<'_> { fn drop(&mut self) { self.0.store(false, Ordering::Release); } }
impl Updater {
    fn begin(&self) -> Result<BusyGuard<'_>, String> {
        self.busy.compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .map_err(|_| "更新正在进行，请稍候".to_string())?;
        Ok(BusyGuard(&self.busy))
    }
}

fn http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder().user_agent(concat!("game-calendar/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(15)).timeout(Duration::from_secs(300))
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            let url = attempt.url();
            if attempt.previous().len() >= 5 || url.scheme() != "https" || !matches!(url.host_str(),
                Some("github.com" | "release-assets.githubusercontent.com" | "objects.githubusercontent.com")) {
                attempt.error("更新下载地址不受信任")
            } else { attempt.follow() }
        })).build().map_err(|e| e.to_string())
}

async fn read_small(client: &reqwest::Client, url: &str, limit: usize) -> Result<Vec<u8>, String> {
    let mut response = client.get(url).timeout(Duration::from_secs(30)).send().await
        .map_err(|_| "无法连接 GitHub，请稍后重试".to_string())?;
    if response.status() == reqwest::StatusCode::NOT_FOUND {
        return Err("更新包尚未发布，请稍后重试".into());
    }
    response = response.error_for_status().map_err(|_| "GitHub 暂时无法提供更新，请稍后重试".to_string())?;
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|e| e.to_string())? {
        if bytes.len() + chunk.len() > limit { return Err("更新信息大小异常".into()); }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

fn decode_base64_text(text: &str) -> Result<String, String> {
    String::from_utf8(STANDARD.decode(text.trim()).map_err(|_| "更新签名格式错误".to_string())?)
        .map_err(|_| "更新签名格式错误".to_string())
}

fn verify_manifest(bytes: &[u8], signature: &str, public_key: &str) -> Result<Manifest, String> {
    let key = PublicKey::decode(&decode_base64_text(public_key)?).map_err(|_| "更新公钥无效".to_string())?;
    let sig = Signature::decode(&decode_base64_text(signature)?).map_err(|_| "更新签名格式错误".to_string())?;
    key.verify(bytes, &sig, false).map_err(|_| "更新签名校验失败".to_string())?;
    let manifest: Manifest = serde_json::from_slice(bytes).map_err(|_| "更新信息格式错误".to_string())?;
    validate_manifest(&manifest)?;
    Ok(manifest)
}

fn validate_manifest(manifest: &Manifest) -> Result<(), String> {
    let version = semver::Version::parse(&manifest.version).map_err(|_| "更新版本格式错误".to_string())?;
    if manifest.format != 1 || manifest.platform != "windows-x86_64" || !version.pre.is_empty()
        || !version.build.is_empty() || version.to_string() != manifest.version
        || manifest.url != format!("{RELEASES}/download/v{version}/desktop-calendar-widget.exe")
        || manifest.sha256.len() != 64 || !manifest.sha256.bytes().all(|c| c.is_ascii_hexdigit())
        || manifest.size == 0 || manifest.size > MAX_EXE || manifest.notes.len() > 32 * 1024 {
        return Err("更新信息不适用于此日历".into());
    }
    Ok(())
}

fn is_newer(manifest: &Manifest, current: &str) -> bool {
    match (semver::Version::parse(&manifest.version), semver::Version::parse(current)) {
        (Ok(next), Ok(current)) => next > current,
        _ => false,
    }
}

#[tauri::command]
pub async fn check_app_update(updater: State<'_, Updater>) -> Result<UpdateInfo, String> {
    let _guard = updater.begin()?;
    // A failed check must not leave an older, previously checked offer installable.
    *updater.manifest.lock().map_err(|e| e.to_string())? = None;
    let client = http_client()?;
    let bytes = read_small(&client, &format!("{RELEASES}/latest/download/game-calendar-update.json"), MAX_MANIFEST).await?;
    let sig = read_small(&client, &format!("{RELEASES}/latest/download/game-calendar-update.json.sig"), 8192).await?;
    let manifest = verify_manifest(&bytes, std::str::from_utf8(&sig).map_err(|e| e.to_string())?, PUBLIC_KEY)?;
    let update = is_newer(&manifest, env!("CARGO_PKG_VERSION")).then_some(manifest);
    *updater.manifest.lock().map_err(|e| e.to_string())? = update.clone();
    Ok(UpdateInfo { current_version: env!("CARGO_PKG_VERSION").into(), update })
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Progress { received: u64, total: u64, phase: &'static str }

fn verify_executable(path: &std::path::Path, manifest: &Manifest) -> Result<(), String> {
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    if bytes.len() as u64 != manifest.size || !bytes.starts_with(b"MZ")
        || format!("{:x}", Sha256::digest(&bytes)) != manifest.sha256.to_ascii_lowercase() {
        return Err("更新文件校验失败，请重新下载".into());
    }
    Ok(())
}

/// The signed manifest authenticates the hash, version and download URL together.
/// No path, URL, or hash is accepted from the WebView for installation.
#[tauri::command]
pub async fn install_app_update(app: AppHandle, updater: State<'_, Updater>) -> Result<(), String> {
    let _guard = updater.begin()?;
    let manifest = updater.manifest.lock().map_err(|e| e.to_string())?.clone()
        .ok_or("请先检查更新")?;
    if !is_newer(&manifest, env!("CARGO_PKG_VERSION")) { return Err("当前已是最新版本".into()); }
    let data = crate::data_directory(&app).map_err(|e| e.to_string())?;
    let updates = data.join("updates");
    fs::create_dir_all(&updates).map_err(|e| format!("无法写入更新目录：{e}"))?;
    let download = tempfile::Builder::new().prefix("download-").tempdir_in(&updates).map_err(|e| e.to_string())?;
    let path = download.path().join("calendar.exe");
    let mut file = fs::File::create(&path).map_err(|e| e.to_string())?;
    let mut response = http_client()?.get(&manifest.url).send().await
        .and_then(|r| r.error_for_status()).map_err(|_| "下载失败，请检查网络后重试".to_string())?;
    if response.content_length().is_some_and(|length| length != manifest.size) { return Err("更新文件大小异常".into()); }
    let mut received = 0;
    let mut progress = std::time::Instant::now();
    while let Some(chunk) = response.chunk().await.map_err(|_| "下载中断，请重试".to_string())? {
        received += chunk.len() as u64;
        if received > manifest.size { return Err("更新文件大小异常".into()); }
        file.write_all(&chunk).map_err(|e| e.to_string())?;
        if progress.elapsed() >= Duration::from_millis(150) || received == manifest.size {
            let _ = app.emit("app-update-progress", Progress { received, total: manifest.size, phase: "download" });
            progress = std::time::Instant::now();
        }
    }
    file.sync_all().map_err(|e| e.to_string())?;
    drop(file);
    verify_executable(&path, &manifest)?;
    let _ = app.emit("app-update-progress", Progress { received, total: manifest.size, phase: "install" });
    // Keep one complete pre-update snapshot per attempt. SQLite VACUUM includes WAL data.
    let backup = tempfile::Builder::new().prefix(&format!("backup-{}-", env!("CARGO_PKG_VERSION")))
        .tempdir_in(&updates).map_err(|e| e.to_string())?.keep();
    let current = tauri::process::current_binary(&app.env()).map_err(|e| e.to_string())?;
    let previous = backup.join("desktop-calendar-widget.exe");
    fs::copy(&current, &previous).map_err(|e| format!("无法备份程序：{e}"))?;
    app.state::<crate::db::Database>().snapshot(&backup.join("calendar-widget.sqlite3"))?;
    if let Err(error) = self_replace::self_replace(&path) {
        // self-replace may already have moved the old executable aside on Windows.
        if !current.is_file() {
            fs::copy(&previous, &current).map_err(|restore| format!("更新失败：{error}；请从 {} 恢复程序：{restore}", previous.display()))?;
        }
        return Err(format!("程序替换失败：{error}"));
    }
    // Drop temporary download before restart (restart exits without Rust destructors).
    drop(download);
    app.restart();
}

#[cfg(test)]
mod tests {
    use super::*;
    fn manifest() -> Manifest {
        Manifest { format: 1, version: "1.5.0".into(), platform: "windows-x86_64".into(), notes: "检查更新".into(),
            url: format!("{RELEASES}/download/v1.5.0/desktop-calendar-widget.exe"), sha256: "0".repeat(64), size: 123 }
    }
    #[test]
    fn rejects_wrong_platform_urls_and_prereleases_and_downgrades() {
        let valid = manifest();
        validate_manifest(&valid).unwrap();
        assert!(is_newer(&valid, "1.4.0"));
        assert!(!is_newer(&valid, "1.5.0"));
        assert!(!is_newer(&valid, "1.10.0"));
        for (version, url, platform) in [
            ("1.5.0-beta", valid.url.as_str(), "windows-x86_64"),
            ("1.5.0", "https://github.com/attacker/update.exe", "windows-x86_64"),
            ("1.5.0", valid.url.as_str(), "linux-x86_64")
        ] {
            let mut m = valid.clone(); m.version = version.into(); m.url = url.into(); m.platform = platform.into();
            assert!(validate_manifest(&m).is_err());
        }
    }
    #[test]
    fn rejects_corrupt_downloads_and_invalid_signatures() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("update.exe");
        fs::write(&path, b"MZsigned content").unwrap();
        let mut m = manifest(); m.size = 16; m.sha256 = format!("{:x}", Sha256::digest(b"MZsigned content"));
        m.size = fs::metadata(&path).unwrap().len();
        verify_executable(&path, &m).unwrap();
        fs::write(&path, b"MZtampered file!").unwrap();
        assert!(verify_executable(&path, &m).is_err());
        assert!(verify_manifest(b"{}", "invalid", PUBLIC_KEY).is_err());
    }
    #[test]
    fn verifies_signed_release_metadata_and_rejects_tampering() {
        let bytes = include_bytes!("../tests/fixtures/update.json");
        let sig = include_str!("../tests/fixtures/update.json.sig");
        assert_eq!(verify_manifest(bytes, sig, PUBLIC_KEY).unwrap().version, "1.5.0");
        let mut changed = bytes.to_vec(); changed[0] ^= 1;
        assert!(verify_manifest(&changed, sig, PUBLIC_KEY).is_err());
    }
    #[test]
    fn operations_are_serialized_and_error_releases_lock() {
        let state = Updater::default();
        let guard = state.begin().unwrap();
        assert!(state.begin().is_err());
        drop(guard);
        assert!(state.begin().is_ok());
    }
}
