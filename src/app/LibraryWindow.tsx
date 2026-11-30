import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import { LibraryDialog } from "../components/sidebar/LibraryDialog";
import { loadSettings } from "../domain/settings/settings.service";
import { GamePreset } from "../domain/settings/settings.types";

export function LibraryWindow() {
  const detailId = new URLSearchParams(location.search).get("item") || "";
  const [games, setGames] = useState<GamePreset[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    let disposed = false;
    let unlisten = () => {};
    const refresh = async () => {
      try {
        const settings = await loadSettings();
        if (!disposed) { setGames(settings.gamePresets); setError(""); }
      } catch (cause) { if (!disposed) setError(String(cause)); }
    };
    void listen("calendar-data-changed", refresh).then(cleanup => {
      if (disposed) cleanup();
      else { unlisten = cleanup; void refresh(); }
    }).catch(cause => { if (!disposed) setError(String(cause)); });
    window.addEventListener("focus", refresh);
    return () => { disposed = true; unlisten(); window.removeEventListener("focus", refresh); };
  }, []);
  return <main className="library-window">
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {games && detailId ? <LibraryDialog open games={games} detailId={detailId}
      onEditItem={async id => { await invoke("request_main", { request: { type: "library-edit", id } }); await getCurrentWindow().close(); }}
      onClose={() => { void getCurrentWindow().close().catch(cause => setError(String(cause))); }} />
      : !error ? <p role="status">正在读取资料夹…</p> : null}
    <div className="window-edges library-window-edges" aria-hidden="true">{(["North", "South", "East", "West", "NorthEast", "NorthWest", "SouthEast", "SouthWest"] as const).map(edge =>
      <div key={edge} className={`window-edge edge-${edge}`} onPointerDown={event => {
        if (event.button !== 0) return;
        event.preventDefault();
        void getCurrentWindow().startResizeDragging(edge).catch(cause => setError(String(cause)));
      }} />)}</div>
  </main>;
}
