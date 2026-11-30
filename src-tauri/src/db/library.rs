use super::{Database, Connection, params};
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryImage { pub name: String, pub data_url: String }

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryItem {
    pub id: String,
    pub title: String,
    pub content: String,
    pub game_name: String,
    pub images: Vec<LibraryImage>,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

pub fn validate(item: &LibraryItem) -> Result<(), String> {
    if item.id.is_empty() || item.title.trim().is_empty() || item.title.chars().count() > 200 || item.content.chars().count() > 100000 || item.images.len() > 8 {
        return Err("资料标题或内容无效".into());
    }
    for image in &item.images {
        let raw = ["data:image/png;base64,", "data:image/jpeg;base64,", "data:image/webp;base64,"]
            .iter().find_map(|prefix| image.data_url.strip_prefix(prefix)).ok_or("不支持的图片格式")?;
        if raw.is_empty() || raw.len() > (8 * 1024 * 1024_usize).div_ceil(3) * 4 || !raw.bytes().all(|c| c.is_ascii_alphanumeric() || b"+/=".contains(&c)) {
            return Err("图片数据无效或超过 8 MB".into());
        }
    }
    if serde_json::to_vec(item).map_err(|e| e.to_string())?.len() > 16 * 1024 * 1024 {
        return Err("单份资料超过 16 MB，请分成多份保存".into());
    }
    Ok(())
}

pub fn query(connection: &Connection, include_deleted: bool) -> Result<Vec<LibraryItem>, String> {
    let mut statement = connection.prepare("SELECT payload FROM library_items").map_err(|e| e.to_string())?;
    let rows = statement.query_map([], |row| row.get::<_, String>(0)).map_err(|e| e.to_string())?;
    let mut items = Vec::new();
    for row in rows {
        let item: LibraryItem = serde_json::from_str(&row.map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        if include_deleted || item.deleted_at.is_none() { items.push(item); }
    }
    Ok(items)
}

pub fn write(connection: &Connection, item: &LibraryItem) -> Result<(), String> {
    validate(item)?;
    let json = serde_json::to_string(item).map_err(|e| e.to_string())?;
    connection.execute("INSERT INTO library_items(id,payload) VALUES (?1,?2) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload", params![item.id, json]).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn list_library_items(database: State<'_, Database>, include_deleted: Option<bool>) -> Result<Vec<LibraryItem>, String> {
    let connection = database.connection()?;
    query(&connection, include_deleted.unwrap_or(false))
}

#[tauri::command]
pub fn upsert_library_item(database: State<'_, Database>, item: LibraryItem) -> Result<(), String> {
    let connection = database.connection()?;
    write(&connection, &item)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn library_round_trip_and_validation() {
        let connection = Connection::open_in_memory().unwrap();
        connection.execute("CREATE TABLE library_items(id TEXT PRIMARY KEY, payload TEXT NOT NULL)", []).unwrap();
        let mut item = LibraryItem { id: "skin".into(), title: "皮肤清单".into(), content: "- [ ] 皮肤".into(), game_name: "明日方舟".into(), images: vec![LibraryImage { name: "图.png".into(), data_url: "data:image/png;base64,iVBORw0KGgo=".into() }], created_at: "now".into(), updated_at: "now".into(), deleted_at: None };
        write(&connection, &item).unwrap();
        assert_eq!(query(&connection, false).unwrap()[0].images[0].data_url, item.images[0].data_url);
        item.deleted_at = Some("later".into()); write(&connection, &item).unwrap();
        assert_eq!(query(&connection, false).unwrap().len(), 0);
        assert_eq!(query(&connection, true).unwrap().len(), 1);
        item.images[0].data_url = "data:image/svg+xml;base64,PHN2Zz4=".into();
        assert!(write(&connection, &item).is_err());
    }
}
