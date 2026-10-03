use std::{collections::{HashMap, HashSet}, path::{Path, PathBuf}, sync::Mutex, time::Duration};
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::{Manager, State};
use crate::db::Database;

#[derive(Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct LaunchTarget { path: String, args: Vec<String> }
#[derive(Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct DesktopSettings { monitor_enabled: bool, monitor_path: String, native_monitor_path: String, reset_hour: Option<u8>, game: LaunchTarget, assistant: LaunchTarget }
#[derive(Deserialize)]
struct Preset { id: String, desktop: Option<DesktopSettings> }
#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Settings { game_presets: Vec<Preset> }
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Seen { date: String, path: String }
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Activity { state: String, checked_date: String, message: String }
#[derive(Default)]
pub struct ActivityMonitor(Mutex<()>);

fn presets(database: &Database) -> Result<Vec<Preset>, String> {
    let raw: Option<String> = database.connection()?.query_row("SELECT value FROM settings WHERE key='widget_settings'", [], |r| r.get(0)).optional().map_err(|e| e.to_string())?;
    match raw { Some(raw) => serde_json::from_str::<Settings>(&raw).map(|s| s.game_presets).map_err(|e| format!("启动设置无法读取：{e}")), None => Ok(vec![]) }
}

fn normalized(path: &str) -> String { path.trim_start_matches(r"\\?\").replace('/', "\\").to_lowercase() }
fn executable(path: &str) -> Result<PathBuf, String> {
    // Local absolute executable only; never pass a configured string to a shell.
    let bytes = path.as_bytes();
    if bytes.len() < 3 || !bytes[0].is_ascii_alphabetic() || bytes[1] != b':' || !matches!(bytes[2], b'\\' | b'/') || path.contains('\0') || path.contains('"') {
        return Err("请填写本地 EXE 的完整路径，不含引号；不支持命令、快捷方式或网络路径".into());
    }
    let path = Path::new(path);
    if !path.extension().is_some_and(|e| e.eq_ignore_ascii_case("exe")) || !path.is_file() { return Err("EXE 文件不存在，请检查路径".into()); }
    path.canonicalize().map_err(|e| e.to_string())
}

fn game_date(connection: &rusqlite::Connection, unix_seconds: i64, reset_hour: Option<u8>) -> Result<String, String> {
    let hour = reset_hour.filter(|h| *h <= 23).unwrap_or(4);
    connection.query_row("SELECT date(?1, 'unixepoch', ?2)", params![unix_seconds, format!("{:+} hours", 8i32 - hour as i32)], |row| row.get(0)).map_err(|e| e.to_string())
}

#[cfg(windows)]
fn running_paths(names: &HashSet<String>) -> Result<(HashSet<String>, HashSet<String>), String> {
    use windows::{core::PWSTR, Win32::{Foundation::CloseHandle, System::{Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS}, Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_NAME_WIN32}}}};
    let mut paths = HashSet::new();
    let mut unreadable = HashSet::new();
    if names.is_empty() { return Ok((paths, unreadable)); }
    unsafe {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0).map_err(|e| e.to_string())?;
        let mut entry = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut more = Process32FirstW(snapshot, &mut entry).is_ok();
        while more {
            let len = entry.szExeFile.iter().position(|c| *c == 0).unwrap_or(entry.szExeFile.len());
            let name = String::from_utf16_lossy(&entry.szExeFile[..len]).to_lowercase();
            if names.contains(&name) {
                if let Ok(process) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, entry.th32ProcessID) {
                    let mut buffer = vec![0u16; 32768];
                    let mut size = buffer.len() as u32;
                    if QueryFullProcessImageNameW(process, PROCESS_NAME_WIN32, PWSTR(buffer.as_mut_ptr()), &mut size).is_ok() {
                        paths.insert(normalized(&String::from_utf16_lossy(&buffer[..size as usize])));
                    } else { unreadable.insert(name); }
                    let _ = CloseHandle(process);
                } else { unreadable.insert(name); }
            }
            more = Process32NextW(snapshot, &mut entry).is_ok();
        }
        let _ = CloseHandle(snapshot);
    }
    Ok((paths, unreadable))
}
#[cfg(not(windows))]
fn running_paths(_: &HashSet<String>) -> Result<(HashSet<String>, HashSet<String>), String> { Err("仅支持 Windows 桌面版".into()) }

fn status(running: bool, seen: &Seen, date: &str, path: &str) -> &'static str {
    if running { "running" } else if seen.date == date && seen.path == path { "seen" } else { "not_seen" }
}

fn record_activity(connection: &rusqlite::Connection, id: &str, date: &str, identity: &str, active: bool) -> Result<String, String> {
    // Legacy midnight-only records have no timestamp: never reuse them as proof
    // of a launch after the server reset. Retain old records for backups.
    let key = format!("game_activity_v2:{id}");
    let raw: Option<String> = connection.query_row("SELECT value FROM settings WHERE key=?1", [&key], |r| r.get(0)).optional().map_err(|e| e.to_string())?;
    let seen: Seen = raw.and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default();
    if active && (seen.date != date || seen.path != identity) {
        let value = serde_json::to_string(&Seen { date: date.into(), path: identity.into() }).map_err(|e| e.to_string())?;
        connection.execute("INSERT INTO settings(key,value,updated_at) VALUES(?1,?2,?3) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at", params![key, value, date]).map_err(|e| e.to_string())?;
    }
    Ok(status(active, &seen, date, identity).into())
}

fn monitor_targets(desktop: &DesktopSettings) -> Vec<(&'static str, Result<PathBuf, String>)> {
    let mut targets = Vec::new();
    if !desktop.monitor_path.trim().is_empty() || desktop.native_monitor_path.trim().is_empty() {
        targets.push(("", executable(desktop.monitor_path.trim())));
    }
    if !desktop.native_monitor_path.trim().is_empty() { targets.push((":native", executable(desktop.native_monitor_path.trim()))); }
    targets
}

fn scan_targets(connection: &rusqlite::Connection, record_id: &str, date: &str, targets: &[(&str, Result<PathBuf, String>)], running: &HashSet<String>, unreadable: &HashSet<String>) -> Result<Activity, String> {
    let mut activity = Activity { state: "not_seen".into(), checked_date: date.into(), message: String::new() };
    for (suffix, target) in targets {
        match target {
            Ok(path) => {
                let identity = normalized(&path.to_string_lossy());
                let state = record_activity(connection, &format!("{record_id}{suffix}"), date, &identity, running.contains(&identity))?;
                if state == "running" || (state == "seen" && activity.state != "running") { activity.state = state; }
                let name = path.file_name().unwrap_or_default().to_string_lossy().to_lowercase();
                if unreadable.contains(&name) { activity.message = "同名进程无法读取，可能权限不同；无法确认是否运行".into(); }
            }
            Err(error) => activity.message = error.clone(),
        }
    }
    // Positive evidence from either process wins over a missing/denied other
    // path. Keep per-path history so a changed path cannot inherit old evidence.
    if activity.state == "not_seen" && !activity.message.is_empty() { activity.state = "error".into(); }
    if activity.state == "seen" || activity.state == "running" { activity.message.clear(); }
    Ok(activity)
}

fn scan(database: &Database) -> Result<HashMap<String, Activity>, String> {
    let games = presets(database)?;
    let unix_seconds = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e| e.to_string())?.as_secs() as i64;
    let targets: Vec<_> = games.iter().filter_map(|game| game.desktop.as_ref().filter(|d| d.monitor_enabled).map(|d| (&game.id, d.reset_hour, monitor_targets(d)))).collect();
    let names = targets.iter().flat_map(|(_, _, targets)| targets.iter()).filter_map(|(_, target)| target.as_ref().ok()?.file_name()?.to_str().map(|s| s.to_lowercase())).collect();
    let snapshot = running_paths(&names);
    let connection = database.connection()?;
    let mut result = HashMap::new();
    for (id, reset_hour, target) in targets {
        let date = game_date(&connection, unix_seconds, reset_hour)?;
        let record_id = format!("{id}:reset{}", reset_hour.filter(|h| *h <= 23).unwrap_or(4));
        let activity = match &snapshot {
            Ok((running, unreadable)) => scan_targets(&connection, &record_id, &date, &target, running, unreadable)?,
            Err(error) => Activity { state: "error".into(), checked_date: date, message: error.clone() },
        };
        result.insert(id.clone(), activity);
    }
    Ok(result)
}

#[tauri::command]
pub fn get_game_activity(database: State<'_, Database>, monitor: State<'_, ActivityMonitor>) -> Result<HashMap<String, Activity>, String> {
    let _guard = monitor.0.lock().map_err(|_| "检测繁忙")?;
    scan(&database)
}

pub fn start(app: tauri::AppHandle) {
    std::thread::spawn(move || loop {
        if let Ok(_guard) = app.state::<ActivityMonitor>().0.lock() { let _ = scan(&app.state::<Database>()); }
        std::thread::sleep(Duration::from_secs(10));
    });
}

#[tauri::command]
pub fn launch_game_target(database: State<'_, Database>, game_id: String, target: String) -> Result<(), String> {
    let desktop = presets(&database)?.into_iter().find(|game| game.id == game_id).and_then(|g| g.desktop).ok_or("请先在设置中保存启动路径")?;
    let launch = match target.as_str() { "game" => desktop.game, "assistant" => desktop.assistant, _ => return Err("无效的启动入口".into()) };
    let mut child = spawn_target(launch)?;
    std::thread::spawn(move || { let _ = child.wait(); });
    // A successful spawn is not proof the game actually reached its own process.
    Ok(())
}

fn spawn_target(launch: LaunchTarget) -> Result<std::process::Child, String> {
    let path = executable(launch.path.trim())?;
    if launch.args.len() > 64 || launch.args.iter().any(|arg| arg.len() > 8192 || arg.contains('\0')) { return Err("启动参数过长或无效".into()); }
    let mut command = std::process::Command::new(&path);
    command.args(&launch.args).current_dir(path.parent().ok_or("无效目录")?).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null()).stdin(std::process::Stdio::null());
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; command.creation_flags(0x08000000); }
    command.spawn().map_err(|e| format!("启动失败：{e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn either_monitor_counts_and_history_survives_exit_but_resets_with_server_day() {
        let db = rusqlite::Connection::open_in_memory().unwrap();
        db.execute_batch("CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT,updated_at TEXT)").unwrap();
        let targets = vec![("", Ok(PathBuf::from(r"C:\Games\MuMu.exe"))), (":native", Ok(PathBuf::from(r"C:\Games\Arknights.exe")))];
        let none = HashSet::new();
        let scan = |date: &str, running: &HashSet<String>| scan_targets(&db, "ak:reset4", date, &targets, running, &none).unwrap().state;
        assert_eq!(scan("2026-10-03", &none), "not_seen");
        assert_eq!(scan("2026-10-03", &HashSet::from([normalized(r"C:\Games\MuMu.exe")])), "running");
        assert_eq!(scan("2026-10-03", &none), "seen");
        assert_eq!(scan("2026-10-04", &none), "not_seen");
        assert_eq!(scan("2026-10-04", &HashSet::from([normalized(r"C:\Games\Arknights.exe")])), "running");
        assert_eq!(scan("2026-10-04", &none), "seen");
        let broken_mumu = vec![("", Err("MuMu 路径不存在".into())), targets[1].clone()];
        assert_eq!(scan_targets(&db, "ak:reset4", "2026-10-04", &broken_mumu, &none, &none).unwrap().state, "seen");
        assert_eq!(scan_targets(&db, "ak:reset4", "2026-10-05", &broken_mumu, &none, &none).unwrap().state, "error");
        let changed = vec![(":native", Ok(PathBuf::from(r"C:\Other\Arknights.exe")))];
        assert_eq!(scan_targets(&db, "ak:reset4", "2026-10-04", &changed, &none, &none).unwrap().state, "not_seen");
        let current = std::env::current_exe().unwrap().to_string_lossy().into_owned();
        let native_only = DesktopSettings { native_monitor_path: current, ..Default::default() };
        assert_eq!(monitor_targets(&native_only).len(), 1);
        assert!(monitor_targets(&native_only)[0].1.is_ok());
    }
    #[test]
    fn server_day_rolls_at_four_not_midnight_and_does_not_reuse_legacy_history() {
        let db = rusqlite::Connection::open_in_memory().unwrap();
        let timestamp = |date: &str| db.query_row("SELECT unixepoch(?1)", [date], |row| row.get::<_, i64>(0)).unwrap();
        for (time, expected) in [("2026-10-03T00:30:00+08:00", "2026-10-02"), ("2026-10-03T03:59:59+08:00", "2026-10-02"), ("2026-10-03T04:00:00+08:00", "2026-10-03"), ("2026-01-01T00:00:00+08:00", "2025-12-31")] {
            assert_eq!(game_date(&db, timestamp(time), None).unwrap(), expected);
        }
        assert_eq!(game_date(&db, timestamp("2026-10-03T04:59:59+08:00"), Some(5)).unwrap(), "2026-10-02");
        db.execute_batch("CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT,updated_at TEXT); INSERT INTO settings VALUES('game_activity:test', '{\"date\":\"2026-10-03\",\"path\":\"game.exe\"}', '2026-10-03');").unwrap();
        assert_eq!(record_activity(&db, "test", "2026-10-03", "game.exe", false).unwrap(), "not_seen");
        assert_eq!(record_activity(&db, "test", "2026-10-03", "game.exe", true).unwrap(), "running");
        assert_eq!(record_activity(&db, "test", "2026-10-03", "game.exe", false).unwrap(), "seen");
    }
    #[test]
    fn daily_history_is_bound_to_target_not_launcher() {
        let seen = Seen { date: "2026-09-30".into(), path: "game.exe".into() };
        assert_eq!(status(false, &seen, "2026-09-30", "game.exe"), "seen");
        assert_eq!(status(false, &seen, "2026-10-01", "game.exe"), "not_seen");
        assert_eq!(status(false, &seen, "2026-09-30", "other.exe"), "not_seen");
        assert_eq!(status(true, &seen, "2026-10-01", "game.exe"), "running");
    }
    #[test]
    fn launch_never_accepts_commands_or_network_paths() {
        for path in ["game.exe", r"C:\game.exe --run", r"\\server\game.exe", r"C:\game.cmd", "https://example.com/game.exe"] { assert!(executable(path).is_err()); }
    }
    #[test]
    #[cfg(windows)]
    fn detects_own_process_by_full_path() {
        let path = std::env::current_exe().unwrap().canonicalize().unwrap();
        let names = HashSet::from([path.file_name().unwrap().to_string_lossy().to_lowercase()]);
        assert!(running_paths(&names).unwrap().0.contains(&normalized(&path.to_string_lossy())));
    }
    #[test]
    fn persists_seen_after_reopening_database_and_resets_on_next_day() {
        let path = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().join(format!(".runtime/game-activity-test-{}.sqlite3", std::process::id()));
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let connection = rusqlite::Connection::open(&path).unwrap();
        connection.execute_batch("CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT,updated_at TEXT)").unwrap();
        assert_eq!(record_activity(&connection, "test", "2026-09-30", "test.exe", true).unwrap(), "running");
        drop(connection);
        let connection = rusqlite::Connection::open(path).unwrap();
        assert_eq!(record_activity(&connection, "test", "2026-09-30", "test.exe", false).unwrap(), "seen");
        assert_eq!(record_activity(&connection, "test", "2026-10-01", "test.exe", false).unwrap(), "not_seen");
        assert_eq!(record_activity(&connection, "test", "2026-09-30", "changed.exe", false).unwrap(), "not_seen");
    }
    #[test]
    #[cfg(windows)]
    fn launches_harmless_test_binary_without_a_shell() {
        // Only lists this test suite; does not launch the user's game or assistant.
        let mut child = spawn_target(LaunchTarget { path: std::env::current_exe().unwrap().to_string_lossy().into(), args: vec!["--list".into()] }).unwrap();
        assert!(child.wait().unwrap().success());
        assert!(spawn_target(LaunchTarget { path: "C:\\missing-calendar-test.exe".into(), args: vec![] }).is_err());
    }
}
