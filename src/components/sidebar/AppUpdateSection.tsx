import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Download, RefreshCw } from "lucide-react";

interface Update { version: string; notes: string }
interface Info { currentVersion: string; update: Update | null }
interface Progress { received: number; total: number; phase: "download" | "install" }

export function AppUpdateSection({ disabled, dirty, onBusy }: { disabled: boolean; dirty: boolean; onBusy(value: boolean): void }) {
  const native = "__TAURI_INTERNALS__" in window;
  const [version, setVersion] = useState("");
  const [update, setUpdate] = useState<Update | null>(null);
  const [stage, setStage] = useState<"idle" | "checking" | "downloading" | "installing">("idle");
  const [message, setMessage] = useState("");
  const [percent, setPercent] = useState(0);
  const busy = stage !== "idle";
  useEffect(() => {
    if (!native) return;
    void getVersion().then(setVersion).catch(() => {});
    const unlisten = listen<Progress>("app-update-progress", ({ payload }) => {
      if (payload.phase === "install") setStage("installing");
      else setPercent(Math.min(100, Math.floor(payload.received / payload.total * 100)));
    });
    return () => { void unlisten.then(stop => stop()); };
  }, [native]);
  const check = async () => {
    setStage("checking"); setMessage(""); setUpdate(null);
    try {
      const info = await invoke<Info>("check_app_update");
      setVersion(info.currentVersion); setUpdate(info.update);
      if (!info.update) setMessage("已是最新版本");
    } catch (error) { setMessage(String(error)); }
    finally { setStage("idle"); }
  };
  const install = async () => {
    if (dirty) { setMessage("请先保存设置"); return; }
    setStage("downloading"); setMessage(""); setPercent(0); onBusy(true);
    try { await invoke("install_app_update"); }
    catch (error) { setMessage(String(error)); setStage("idle"); onBusy(false); }
  };
  return <section className="app-update-section">
    <div className="section-heading"><strong>版本{version ? ` ${version}` : ""}</strong>
      <button type="button" disabled={!native || disabled || busy} onClick={() => void check()}>
        <RefreshCw size={14} className={stage === "checking" ? "is-spinning" : ""} />{stage === "checking" ? "检查中…" : "检查更新"}
      </button>
    </div>
    {update ? <div className="app-update-offer"><strong>新版本 {update.version}</strong>
      <p className="app-update-notes">{update.notes}</p>
      <button type="button" className="primary-action" disabled={disabled || busy || dirty} onClick={() => void install()}>
        <Download size={14} />{stage === "downloading" ? `下载中 ${percent}%` : stage === "installing" ? "正在重启…" : "更新并重启"}
      </button>
      {dirty ? <p className="settings-message">请先保存设置</p> : null}
    </div> : null}
    {message ? <p className="settings-message" role="status">{message}</p> : null}
  </section>;
}
