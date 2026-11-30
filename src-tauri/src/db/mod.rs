use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    fs,
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager, State};

pub struct Database(Mutex<Connection>);
pub mod library;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarEventRecord {
    pub id: String,
    pub title: String,
    pub category: String,
    pub start_time: String,
    pub end_time: Option<String>,
    pub time_info: Option<serde_json::Value>,
    pub all_day: bool,
    pub note: Option<String>,
    pub source_type: String,
    pub source_url: Option<String>,
    pub game_name: Option<String>,
    pub accent_color: Option<String>,
    pub sync_status: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StickyNoteRecord {
    pub id: String,
    pub title: String,
    pub content: Option<String>,
    #[serde(default)]
    pub pinned: bool,
    pub start_date: String,
    pub end_date: Option<String>,
    pub linked_event_id: Option<String>,
    pub color_key: String,
    pub sync_status: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupPayload {
    version: u32,
    exported_at: String,
    events: Vec<CalendarEventRecord>,
    sticky_notes: Vec<StickyNoteRecord>,
    settings: HashMap<String, String>,
    #[serde(default)]
    library_items: Vec<library::LibraryItem>,
}

impl Database {
    pub fn snapshot(&self, path: &std::path::Path) -> Result<(), String> {
        self.connection()?.execute("VACUUM INTO ?1", [path.to_string_lossy().as_ref()])
            .map_err(|error| format!("无法备份数据：{error}"))?;
        Ok(())
    }

    pub fn initialize(app: &AppHandle) -> Result<Self, Box<dyn std::error::Error>> {
        let dir = crate::data_directory(app)?;
        fs::create_dir_all(&dir)?;
        let connection = Connection::open(dir.join("calendar-widget.sqlite3"))?;
        connection.execute_batch(
            r#"
            PRAGMA foreign_keys = ON;
            PRAGMA journal_mode = WAL;

            CREATE TABLE IF NOT EXISTS events (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                category TEXT NOT NULL CHECK (category IN ('work', 'game')),
                start_time TEXT NOT NULL,
                end_time TEXT,
                all_day INTEGER NOT NULL DEFAULT 0,
                note TEXT,
                source_type TEXT NOT NULL,
                source_url TEXT,
                game_name TEXT,
                accent_color TEXT,
                sync_status TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                deleted_at TEXT
            );

            CREATE INDEX IF NOT EXISTS events_date_index
                ON events(start_time, end_time, deleted_at);

            CREATE TABLE IF NOT EXISTS sticky_notes (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                content TEXT,
                start_date TEXT NOT NULL,
                end_date TEXT,
                linked_event_id TEXT,
                color_key TEXT NOT NULL,
                sync_status TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                deleted_at TEXT,
                FOREIGN KEY(linked_event_id) REFERENCES events(id) ON DELETE SET NULL
            );

            CREATE INDEX IF NOT EXISTS sticky_notes_date_index
                ON sticky_notes(start_date, end_date, deleted_at);

            CREATE TABLE IF NOT EXISTS library_items (id TEXT PRIMARY KEY, payload TEXT NOT NULL);

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            "#,
        )?;

        migrate_event_time_info(&connection)?;
        migrate_pinned_notes(&connection)?;
        Ok(Self(Mutex::new(connection)))
    }

    pub(crate) fn connection(&self) -> Result<std::sync::MutexGuard<'_, Connection>, String> {
        self.0.lock().map_err(|_| "数据库连接锁定失败".to_string())
    }
}

fn migrate_event_time_info(connection: &Connection) -> rusqlite::Result<()> {
    let exists: bool = connection.query_row(
        "SELECT EXISTS(SELECT 1 FROM pragma_table_info('events') WHERE name = 'time_info')",
        [], |row| row.get(0),
    )?;
    if !exists { connection.execute("ALTER TABLE events ADD COLUMN time_info TEXT", [])?; }
    Ok(())
}

fn migrate_pinned_notes(connection: &Connection) -> rusqlite::Result<()> {
    let exists: bool = connection.query_row("SELECT EXISTS(SELECT 1 FROM pragma_table_info('sticky_notes') WHERE name='pinned')", [], |row| row.get(0))?;
    if !exists { connection.execute("ALTER TABLE sticky_notes ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0", [])?; }
    Ok(())
}

#[tauri::command]
pub fn list_events(database: State<'_, Database>, include_deleted: Option<bool>) -> Result<Vec<CalendarEventRecord>, String> {
    let connection = database.connection()?;
    query_events(&connection, include_deleted.unwrap_or(false))
}

#[tauri::command]
pub fn upsert_event(
    database: State<'_, Database>,
    event: CalendarEventRecord,
) -> Result<(), String> {
    validate_event(&event)?;
    let connection = database.connection()?;
    write_event(&connection, &event)
}

#[tauri::command]
pub fn delete_event(
    database: State<'_, Database>,
    id: String,
    deleted_at: String,
) -> Result<(), String> {
    database
        .connection()?
        .execute(
            "UPDATE events SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2",
            params![deleted_at, id],
        )
        .map_err(|error| error.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn list_sticky_notes(database: State<'_, Database>) -> Result<Vec<StickyNoteRecord>, String> {
    let connection = database.connection()?;
    query_sticky_notes(&connection, false)
}

#[tauri::command]
pub fn upsert_sticky_note(
    database: State<'_, Database>,
    note: StickyNoteRecord,
) -> Result<(), String> {
    validate_sticky_note(&note)?;
    let connection = database.connection()?;
    write_sticky_note(&connection, &note)
}

#[tauri::command]
pub fn delete_sticky_note(
    database: State<'_, Database>,
    id: String,
    deleted_at: String,
) -> Result<(), String> {
    database
        .connection()?
        .execute(
            "UPDATE sticky_notes SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2",
            params![deleted_at, id],
        )
        .map_err(|error| error.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_settings(database: State<'_, Database>) -> Result<HashMap<String, String>, String> {
    let connection = database.connection()?;
    query_settings(&connection)
}

#[tauri::command]
pub fn set_setting(
    database: State<'_, Database>,
    key: String,
    value: String,
    updated_at: String,
) -> Result<(), String> {
    database
        .connection()?
        .execute(
            "INSERT INTO settings(key, value, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
            params![key, value, updated_at],
        )
        .map_err(|error| error.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn export_backup(app: AppHandle, database: State<'_, Database>) -> Result<String, String> {
    let connection = database.connection()?;
    let exported_at = unix_timestamp_string();
    let payload = BackupPayload {
        version: 1,
        exported_at: exported_at.clone(),
        events: query_events(&connection, true)?,
        sticky_notes: query_sticky_notes(&connection, true)?,
        settings: query_settings(&connection)?,
        library_items: library::query(&connection, true)?,
    };
    let json = serde_json::to_string_pretty(&payload).map_err(|error| error.to_string())?;
    let directory = app
        .path()
        .download_dir()
        .map_err(|error| error.to_string())?;
    fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
    let path = directory.join(format!("desktop-calendar-backup-{exported_at}.json"));
    fs::write(&path, json).map_err(|error| error.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn import_backup_json(database: State<'_, Database>, json: String) -> Result<(), String> {
    let payload: BackupPayload =
        serde_json::from_str(&json).map_err(|error| format!("备份 JSON 无效：{error}"))?;
    if payload.version != 1 {
        return Err(format!("不支持的备份版本：{}", payload.version));
    }
    for event in &payload.events {
        validate_event(event)?;
    }
    for note in &payload.sticky_notes {
        validate_sticky_note(note)?;
    }
    for item in &payload.library_items { library::validate(item)?; }

    let mut connection = database.connection()?;
    let transaction = connection
        .transaction()
        .map_err(|error| error.to_string())?;
    transaction.execute("DELETE FROM library_items", []).map_err(|e| e.to_string())?;
    for item in &payload.library_items { library::write(&transaction, item)?; }
    transaction
        .execute("DELETE FROM sticky_notes", [])
        .map_err(|error| error.to_string())?;
    transaction
        .execute("DELETE FROM events", [])
        .map_err(|error| error.to_string())?;
    transaction
        .execute("DELETE FROM settings", [])
        .map_err(|error| error.to_string())?;

    for event in &payload.events {
        write_event(&transaction, event)?;
    }
    for note in &payload.sticky_notes {
        write_sticky_note(&transaction, note)?;
    }
    for (key, value) in payload.settings {
        transaction
            .execute(
                "INSERT INTO settings(key, value, updated_at) VALUES (?1, ?2, ?3)",
                params![key, value, payload.exported_at],
            )
            .map_err(|error| error.to_string())?;
    }
    transaction.commit().map_err(|error| error.to_string())
}

fn validate_event(event: &CalendarEventRecord) -> Result<(), String> {
    let unscheduled = event.source_type == "game_source" && event.time_info.as_ref()
        .and_then(|value| value.get("kind")).and_then(|value| value.as_str()) == Some("unscheduled");
    if event.title.trim().is_empty() || (event.start_time.trim().is_empty() && !unscheduled) {
        return Err("事项必须包含标题和开始时间".to_string());
    }
    if event.category != "work" && event.category != "game" {
        return Err("事项分类必须是 work 或 game".to_string());
    }
    Ok(())
}

fn validate_sticky_note(note: &StickyNoteRecord) -> Result<(), String> {
    if note.title.trim().is_empty() || (!note.pinned && note.start_date.trim().is_empty()) {
        return Err("便利贴必须包含标题和开始日期".to_string());
    }
    Ok(())
}

fn write_event(connection: &Connection, event: &CalendarEventRecord) -> Result<(), String> {
    connection
        .execute(
            r#"INSERT INTO events (
                id, title, category, start_time, end_time, all_day, note, source_type,
                source_url, game_name, accent_color, sync_status, created_at, updated_at, deleted_at, time_info
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
            ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                category = excluded.category,
                start_time = excluded.start_time,
                end_time = excluded.end_time,
                time_info = excluded.time_info,
                all_day = excluded.all_day,
                note = excluded.note,
                source_type = excluded.source_type,
                source_url = excluded.source_url,
                game_name = excluded.game_name,
                accent_color = excluded.accent_color,
                sync_status = excluded.sync_status,
                updated_at = excluded.updated_at,
                deleted_at = excluded.deleted_at"#,
            params![
                event.id,
                event.title,
                event.category,
                event.start_time,
                event.end_time,
                event.all_day,
                event.note,
                event.source_type,
                event.source_url,
                event.game_name,
                event.accent_color,
                event.sync_status,
                event.created_at,
                event.updated_at,
                event.deleted_at,
                event.time_info.as_ref().map(|value| value.to_string()),
            ],
        )
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn write_sticky_note(connection: &Connection, note: &StickyNoteRecord) -> Result<(), String> {
    connection
        .execute(
            r#"INSERT INTO sticky_notes (
                id, title, content, start_date, end_date, linked_event_id, color_key,
                sync_status, created_at, updated_at, deleted_at, pinned
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
            ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                content = excluded.content,
                pinned = excluded.pinned,
                start_date = excluded.start_date,
                end_date = excluded.end_date,
                linked_event_id = excluded.linked_event_id,
                color_key = excluded.color_key,
                sync_status = excluded.sync_status,
                updated_at = excluded.updated_at,
                deleted_at = excluded.deleted_at"#,
            params![
                note.id,
                note.title,
                note.content,
                note.start_date,
                note.end_date,
                note.linked_event_id,
                note.color_key,
                note.sync_status,
                note.created_at,
                note.updated_at,
                note.deleted_at,
                note.pinned,
            ],
        )
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn query_events(
    connection: &Connection,
    include_deleted: bool,
) -> Result<Vec<CalendarEventRecord>, String> {
    let where_clause = if include_deleted {
        ""
    } else {
        "WHERE deleted_at IS NULL"
    };
    let sql = format!(
        "SELECT id, title, category, start_time, end_time, all_day, note, source_type,
         source_url, game_name, accent_color, sync_status, created_at, updated_at, deleted_at, time_info
         FROM events {where_clause} ORDER BY start_time, created_at"
    );
    let mut statement = connection
        .prepare(&sql)
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map([], |row| {
            Ok(CalendarEventRecord {
                id: row.get(0)?,
                title: row.get(1)?,
                category: row.get(2)?,
                start_time: row.get(3)?,
                end_time: row.get(4)?,
                time_info: row.get::<_, Option<String>>(15)?.map(|value| serde_json::from_str(&value)
                    .map_err(|error| rusqlite::Error::FromSqlConversionFailure(15, rusqlite::types::Type::Text, Box::new(error)))).transpose()?,
                all_day: row.get(5)?,
                note: row.get(6)?,
                source_type: row.get(7)?,
                source_url: row.get(8)?,
                game_name: row.get(9)?,
                accent_color: row.get(10)?,
                sync_status: row.get(11)?,
                created_at: row.get(12)?,
                updated_at: row.get(13)?,
                deleted_at: row.get(14)?,
            })
        })
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

fn query_sticky_notes(
    connection: &Connection,
    include_deleted: bool,
) -> Result<Vec<StickyNoteRecord>, String> {
    let where_clause = if include_deleted {
        ""
    } else {
        "WHERE deleted_at IS NULL"
    };
    let sql = format!(
        "SELECT id, title, content, start_date, end_date, linked_event_id, color_key,
         sync_status, created_at, updated_at, deleted_at, pinned
         FROM sticky_notes {where_clause} ORDER BY start_date, created_at"
    );
    let mut statement = connection
        .prepare(&sql)
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map([], |row| {
            Ok(StickyNoteRecord {
                id: row.get(0)?,
                title: row.get(1)?,
                content: row.get(2)?,
                start_date: row.get(3)?,
                end_date: row.get(4)?,
                linked_event_id: row.get(5)?,
                color_key: row.get(6)?,
                sync_status: row.get(7)?,
                created_at: row.get(8)?,
                updated_at: row.get(9)?,
                deleted_at: row.get(10)?,
                pinned: row.get(11)?,
            })
        })
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

fn query_settings(connection: &Connection) -> Result<HashMap<String, String>, String> {
    let mut statement = connection
        .prepare("SELECT key, value FROM settings")
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<HashMap<_, _>, _>>()
        .map_err(|error| error.to_string())
}

fn unix_timestamp_string() -> String {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
        .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pinned_notes_migrate_and_preserve_legacy_backups() {
        let connection = Connection::open_in_memory().unwrap();
        connection.execute_batch("CREATE TABLE sticky_notes (
            id TEXT PRIMARY KEY, title TEXT NOT NULL, content TEXT, start_date TEXT NOT NULL,
            end_date TEXT, linked_event_id TEXT, color_key TEXT NOT NULL, sync_status TEXT,
            created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
        );").unwrap();
        let legacy = serde_json::json!({"id":"note", "title":"长期内容", "startDate":"2026-10-23", "colorKey":"cyan", "createdAt":"now", "updatedAt":"now"});
        let mut note: StickyNoteRecord = serde_json::from_value(legacy.clone()).unwrap();
        assert!(!note.pinned);
        migrate_pinned_notes(&connection).unwrap();
        migrate_pinned_notes(&connection).unwrap();
        write_sticky_note(&connection, &note).unwrap();
        assert!(!query_sticky_notes(&connection, false).unwrap()[0].pinned);
        note.pinned = true;
        note.start_date.clear();
        assert!(validate_sticky_note(&note).is_ok());
        write_sticky_note(&connection, &note).unwrap();
        let saved = query_sticky_notes(&connection, false).unwrap();
        assert!(saved[0].pinned);
        assert_eq!(saved[0].start_date, "");
        let backup: BackupPayload = serde_json::from_value(serde_json::json!({
            "version":1, "exportedAt":"now", "events":[], "stickyNotes":[legacy], "settings":{}
        })).unwrap();
        assert!(backup.library_items.is_empty());
        assert!(!backup.sticky_notes[0].pinned);
        let mut backup = backup;
        backup.sticky_notes = saved;
        backup.library_items.push(library::LibraryItem {
            id: "picture".into(), title: "攻略图".into(), content: "- [x] 清单".into(),
            game_name: "终末地".into(), created_at: "now".into(), updated_at: "now".into(), deleted_at: None,
            images: vec![library::LibraryImage { name: "图.png".into(), data_url: "data:image/png;base64,iVBORw0KGgo=".into() }],
        });
        let round_trip: BackupPayload = serde_json::from_str(&serde_json::to_string(&backup).unwrap()).unwrap();
        assert!(round_trip.sticky_notes[0].pinned);
        assert_eq!(round_trip.library_items[0].content, "- [x] 清单");
        assert_eq!(round_trip.library_items[0].images[0].data_url, backup.library_items[0].images[0].data_url);
    }

    #[test]
    fn creates_schema_and_round_trips_event() {
        let connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch(
                "CREATE TABLE events (
                    id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL,
                    start_time TEXT NOT NULL, end_time TEXT, all_day INTEGER NOT NULL,
                    note TEXT, source_type TEXT NOT NULL, source_url TEXT, game_name TEXT,
                    accent_color TEXT, sync_status TEXT, created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL, deleted_at TEXT
                );",
            )
            .unwrap();
        let event = CalendarEventRecord {
            id: "event-1".into(),
            title: "测试事项".into(),
            category: "work".into(),
            start_time: "2026-07-11T09:00:00".into(),
            end_time: None,
            time_info: Some(serde_json::json!({"kind":"open","endCondition":"version_end"})),
            all_day: false,
            note: None,
            source_type: "manual".into(),
            source_url: None,
            game_name: None,
            accent_color: Some("#50d8d0".into()),
            sync_status: None,
            created_at: "now".into(),
            updated_at: "now".into(),
            deleted_at: None,
        };
        migrate_event_time_info(&connection).unwrap();
        migrate_event_time_info(&connection).unwrap();
        write_event(&connection, &event).unwrap();
        let events = query_events(&connection, false).unwrap();
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].title, "测试事项");
        assert_eq!(events[0].time_info, event.time_info);
        let mut pending = event.clone();
        pending.start_time.clear();
        pending.source_type = "game_source".into();
        pending.time_info = Some(serde_json::json!({"kind":"unscheduled"}));
        assert!(validate_event(&pending).is_ok());
        let legacy = serde_json::to_value(&event).unwrap();
        let mut legacy = legacy.as_object().unwrap().clone();
        legacy.remove("timeInfo");
        assert!(serde_json::from_value::<CalendarEventRecord>(legacy.into()).unwrap().time_info.is_none());
    }
}
