import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { CalendarEvent } from "../domain/event/event.types";
import { StickyNote } from "../domain/stickyNote/stickyNote.types";
import { LibraryItem, libraryKey, validateLibraryItem } from "../domain/library/library";

const browserKeys = {
  events: "desktop-calendar-widget:events",
  notes: "desktop-calendar-widget:sticky-notes",
  settings: "desktop-calendar-widget:sqlite-settings"
};

interface BackupPayload {
  version: 1;
  exportedAt: string;
  events: CalendarEvent[];
  stickyNotes: StickyNote[];
  settings: Record<string, string>;
  libraryItems?: LibraryItem[];
}

function isTauriRuntime() {
  return "__TAURI_INTERNALS__" in window;
}

async function mutate(command: string, args: Record<string, unknown>) {
  await invoke<void>(command, args);
  await emit("calendar-data-changed");
}

function readBrowserValue<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function listStoredEvents(includeDeleted = false) {
  if (isTauriRuntime()) return invoke<CalendarEvent[]>("list_events", { includeDeleted });
  return readBrowserValue<CalendarEvent[]>(browserKeys.events, []).filter((event) => includeDeleted || !event.deletedAt);
}

export async function writeStoredEvent(event: CalendarEvent) {
  if (isTauriRuntime()) return mutate("upsert_event", { event });
  const events = readBrowserValue<CalendarEvent[]>(browserKeys.events, []);
  const index = events.findIndex((item) => item.id === event.id);
  if (index === -1) events.push(event);
  else events[index] = event;
  localStorage.setItem(browserKeys.events, JSON.stringify(events));
}

export async function softDeleteStoredEvent(id: string, deletedAt: string) {
  if (isTauriRuntime()) return mutate("delete_event", { id, deletedAt });
  const events = readBrowserValue<CalendarEvent[]>(browserKeys.events, []);
  const event = events.find((item) => item.id === id);
  if (event) {
    event.deletedAt = deletedAt;
    event.updatedAt = deletedAt;
    localStorage.setItem(browserKeys.events, JSON.stringify(events));
  }
}

export async function listStoredStickyNotes() {
  if (isTauriRuntime()) return invoke<StickyNote[]>("list_sticky_notes");
  return readBrowserValue<StickyNote[]>(browserKeys.notes, []).filter((note) => !note.deletedAt);
}

export async function writeStoredStickyNote(note: StickyNote) {
  if (isTauriRuntime()) return mutate("upsert_sticky_note", { note });
  const notes = readBrowserValue<StickyNote[]>(browserKeys.notes, []);
  const index = notes.findIndex((item) => item.id === note.id);
  if (index === -1) notes.push(note);
  else notes[index] = note;
  localStorage.setItem(browserKeys.notes, JSON.stringify(notes));
}

export async function softDeleteStoredStickyNote(id: string, deletedAt: string) {
  if (isTauriRuntime()) return mutate("delete_sticky_note", { id, deletedAt });
  const notes = readBrowserValue<StickyNote[]>(browserKeys.notes, []);
  const note = notes.find((item) => item.id === id);
  if (note) {
    note.deletedAt = deletedAt;
    note.updatedAt = deletedAt;
    localStorage.setItem(browserKeys.notes, JSON.stringify(notes));
  }
}

export async function readStoredSettings() {
  if (isTauriRuntime()) return invoke<Record<string, string>>("get_settings");
  return readBrowserValue<Record<string, string>>(browserKeys.settings, {});
}

export async function writeStoredSetting(key: string, value: string) {
  const updatedAt = new Date().toISOString();
  if (isTauriRuntime()) return mutate("set_setting", { key, value, updatedAt });
  const settings = readBrowserValue<Record<string, string>>(browserKeys.settings, {});
  settings[key] = value;
  localStorage.setItem(browserKeys.settings, JSON.stringify(settings));
}

export async function exportJsonBackup() {
  if (isTauriRuntime()) return invoke<string>("export_backup");

  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    events: readBrowserValue(browserKeys.events, []),
    stickyNotes: readBrowserValue(browserKeys.notes, []),
    settings: readBrowserValue(browserKeys.settings, {}),
    libraryItems: readBrowserValue(libraryKey, [])
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `desktop-calendar-backup-${Date.now()}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
  return anchor.download;
}

export async function importJsonBackup(json: string) {
  if (isTauriRuntime()) return mutate("import_backup_json", { json });
  const payload = JSON.parse(json) as BackupPayload;
  if (payload.version !== 1 || !Array.isArray(payload.events) || !Array.isArray(payload.stickyNotes)) {
    throw new Error("备份文件格式无效");
  }
  if (payload.libraryItems && !Array.isArray(payload.libraryItems)) throw new Error("资料备份格式无效");
  (payload.libraryItems || []).forEach(validateLibraryItem);
  // Write the potentially large image data first; quota failures must not erase
  // existing events/settings before we know that the attachment data fits.
  const keys = [libraryKey, browserKeys.events, browserKeys.notes, browserKeys.settings];
  const previous = keys.map(key => localStorage.getItem(key));
  try {
  localStorage.setItem(libraryKey, JSON.stringify(payload.libraryItems || []));
  localStorage.setItem(browserKeys.events, JSON.stringify(payload.events));
  localStorage.setItem(browserKeys.notes, JSON.stringify(payload.stickyNotes));
  localStorage.setItem(browserKeys.settings, JSON.stringify(payload.settings ?? {}));
  } catch (cause) {
    keys.forEach(key => localStorage.removeItem(key));
    keys.forEach((key, index) => { if (previous[index] !== null) localStorage.setItem(key, previous[index]!); });
    throw cause;
  }
}
