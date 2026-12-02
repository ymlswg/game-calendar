import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { currentMonitor, getCurrentWindow, PhysicalSize } from "@tauri-apps/api/window";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";

export interface StoredWindowState {
  locked: boolean;
  width?: number;
  height?: number;
  x?: number;
  y?: number;
  placementVersion?: number;
}

function isTauriRuntime() {
  return "__TAURI_INTERNALS__" in window;
}

export async function loadStoredWindowState(): Promise<StoredWindowState | null> {
  if (!isTauriRuntime()) return null;
  return invoke<StoredWindowState | null>("load_window_state");
}

export async function setNativeWindowLocked(locked: boolean) {
  if (!isTauriRuntime()) return;
  await invoke("set_window_locked", { locked });
}

export async function setNativePanelRegions(rects: { x: number; y: number; width: number; height: number }[]) {
  if (!isTauriRuntime()) return;
  await invoke("set_panel_regions", { rects });
}

// Grow downward for newly added hints, without moving the user's window or
// crossing the taskbar. Deleting a hint does not undo a manually chosen size.
export async function growNativeCalendar(logicalDelta: number) {
  if (!isTauriRuntime() || !Number.isFinite(logicalDelta) || logicalDelta <= 0) return;
  const appWindow = getCurrentWindow();
  if (appWindow.label !== "main") return;
  const [size, position, scale, monitor] = await Promise.all([
    appWindow.outerSize(), appWindow.outerPosition(), appWindow.scaleFactor(), currentMonitor()
  ]);
  const available = monitor ? monitor.workArea.position.y + monitor.workArea.size.height - position.y - 8 * scale : 1600 * scale;
  const height = Math.max(size.height, Math.min(Math.round(size.height + logicalDelta * scale), Math.floor(available), 1600 * scale));
  if (height > size.height) {
    await appWindow.setSize(new PhysicalSize(size.width, height));
    await invoke("remember_calendar_height");
  }
}

export async function openSettingsPanel() {
  if (!isTauriRuntime()) return;
  await invoke("open_settings_panel");
}

export async function toggleAutostart() {
  if (!isTauriRuntime()) return false;
  const enabled = await isEnabled();
  if (enabled) {
    await disable();
    return false;
  }

  await enable();
  return true;
}

export async function getAutostartEnabled(): Promise<boolean | null> {
  if (!isTauriRuntime()) return null;
  return isEnabled();
}

export async function setAutostartEnabled(enabled: boolean) {
  if (!isTauriRuntime()) return enabled;
  const current = await isEnabled();
  if (current === enabled) return current;
  if (enabled) await enable();
  else await disable();
  return enabled;
}

export async function listenToWindowMenuEvents(handlers: {
  onToggleLock(): void;
  onSettings(): void;
  onAutostart(): void;
}): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};

  const unlistenToggle = await listen("toggle-lock-requested", handlers.onToggleLock);
  const unlistenSettings = await listen("settings-requested", handlers.onSettings);
  const unlistenAutostart = await listen("autostart-requested", handlers.onAutostart);

  return () => {
    unlistenToggle();
    unlistenSettings();
    unlistenAutostart();
  };
}
