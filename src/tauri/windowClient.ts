import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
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

export async function saveNativeWindowState(locked: boolean) {
  if (!isTauriRuntime()) return;
  const appWindow = getCurrentWindow();
  const [position, size] = await Promise.all([appWindow.outerPosition(), appWindow.outerSize()]);
  await invoke("save_window_state", {
    state: {
      locked,
      x: position.x,
      y: position.y,
      width: size.width,
      height: size.height,
      placementVersion: 4
    }
  });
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

export async function listenToNativeWindowChanges(getLocked: () => boolean): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  const appWindow = getCurrentWindow();
  let timeout: number | undefined;
  const persist = () => {
    window.clearTimeout(timeout);
    timeout = window.setTimeout(() => {
      saveNativeWindowState(getLocked()).catch(console.error);
    }, 260);
  };
  const [unlistenMoved, unlistenResized] = await Promise.all([
    appWindow.onMoved(persist),
    appWindow.onResized(persist)
  ]);
  return () => {
    window.clearTimeout(timeout);
    unlistenMoved();
    unlistenResized();
  };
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
