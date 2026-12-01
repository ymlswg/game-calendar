import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Download, RefreshCw } from "lucide-react";
import { Button } from "../common/Button";
import type { useAppUpdate } from "./useAppUpdate";

interface Progress { received: number; total: number; phase: "download" | "install" }

export function AppUpdateSection({ appUpdate, disabled, dirty, onBusy }: {
  appUpdate: ReturnType<typeof useAppUpdate>; disabled: boolean; dirty: boolean; onBusy(value: boolean): void;
}) {
  const native = "__TAURI_INTERNALS__" in window;
  const [installedVersion, setInstalledVersion] = useState("");
  const version = appUpdate.info?.currentVersion ?? installedVersion;
  const update = appUpdate.info?.update;
  const [stage, setStage] = useState<"idle" | "downloading" | "installing">("idle");
  const [message, setMessage] = useState("");
  const [percent, setPercent] = useState(0);
  const busy = appUpdate.checking || stage !== "idle";
  useEffect(() => {
    if (!native) return;
    void getVersion().then(setInstalledVersion).catch(() => {});
    const unlisten = listen<Progress>("app-update-progress", ({ payload }) => {
      if (payload.phase === "install") setStage("installing");
      else setPercent(Math.min(100, Math.floor(payload.received / payload.total * 100)));
    });
    return () => { void unlisten.then(stop => stop()); };
  }, [native]);
  const check = async () => {
    setMessage("");
    try {
      const info = await appUpdate.check();
      if (!info.update) setMessage("已是最新版本");
    } catch (error) { setMessage(String(error)); }
  };
  const install = async () => {
    if (dirty) { setMessage("请先保存设置"); return; }
    setStage("downloading"); setMessage(""); setPercent(0); onBusy(true);
    try { await invoke("install_app_update"); }
    catch (error) { setMessage(String(error)); setStage("idle"); onBusy(false); }
  };
  return <section className="app-update-section">
    <div className="section-heading"><strong>版本{version ? ` ${version}` : ""}</strong>
      <Button type="button" disabled={!native || disabled || busy} onClick={() => void check()}>
        <RefreshCw size={14} className={appUpdate.checking ? "is-spinning" : ""} />{appUpdate.checking ? "检查中…" : "检查更新"}
      </Button>
    </div>
    {update ? <div className="app-update-offer"><strong>新版本 {update.version}</strong>
      <p className="app-update-notes">{update.notes}</p>
      <Button type="button" className="primary-action" disabled={disabled || busy || dirty} onClick={() => void install()}>
        <Download size={14} />{stage === "downloading" ? `下载中 ${percent}%` : stage === "installing" ? "正在重启…" : "更新并重启"}
      </Button>
      {dirty ? <p className="settings-message">请先保存设置</p> : null}
    </div> : null}
    {message ? <p className="settings-message" role="status">{message}</p> : null}
  </section>;
}
