import { ChangeEvent, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Download, Plus, RefreshCw, RotateCcw, Save, Trash2, Upload } from "lucide-react";
import { SyncReport } from "../../domain/gameSource/officialSync";
import { WidgetSettings } from "../../domain/settings/settings.types";
import { Modal } from "../common/Modal";
import { GameLaunchSettings } from "./GameLaunchSettings";

interface SettingsDialogProps {
  open: boolean;
  settings: WidgetSettings;
  onClose(): void;
  onToggleAutostart(): Promise<void>;
  onExport(): Promise<string>;
  onImport(json: string): Promise<void>;
  onSaveSettings(settings: WidgetSettings): Promise<void>;
  onSync(): Promise<void>;
  syncing: boolean;
  syncReports: SyncReport[];
}

export function SettingsDialog({ open, settings, onClose, onToggleAutostart, onExport, onImport, onSaveSettings, onSync, syncing, syncReports }: SettingsDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<{ name: string; json: string } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [presets, setPresets] = useState(settings.gamePresets);
  const [invalidTargets, setInvalidTargets] = useState<Record<string, boolean>>({});
  useEffect(() => { if (open) { setPresets(settings.gamePresets); setInvalidTargets({}); } }, [open, settings.gamePresets]);
  const savePresets = async () => {
    if (Object.entries(invalidTargets).some(([key, invalid]) => invalid && presets.some(game => key.startsWith(`${game.id}:`)))) { setMessage("请先修正启动参数格式"); return; }
    if (presets.some((game) => !game.name.trim()) || new Set(presets.map((game) => game.name.trim())).size !== presets.length) {
      setMessage("游戏名称不能为空或重复"); return;
    }
    setBusy(true);
    try {
      await onSaveSettings({ ...settings, gamePresets: presets.map((game) => ({ ...game, name: game.name.trim() })) });
      setMessage("游戏预设已保存");
    } catch (error) { setMessage(String(error)); }
    finally { setBusy(false); }
  };

  const exportBackup = async () => {
    setBusy(true);
    setMessage("");
    try {
      const path = await onExport();
      setMessage(`备份已导出：${path}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const chooseImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPendingImport({ name: file.name, json: await file.text() });
    setMessage("");
  };

  const confirmImport = async () => {
    if (!pendingImport) return;
    setBusy(true);
    try {
      await onImport(pendingImport.json);
      setMessage(`已从 ${pendingImport.name} 恢复数据`);
      setPendingImport(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title="设置与备份" onClose={onClose}>
      <div className="settings-dialog-content">
        <section className="preset-section">
          <div className="section-heading"><strong>游戏预设</strong>
            <button className="mini-icon-button" title="添加游戏" aria-label="添加游戏" onClick={() => setPresets([...presets, { id: crypto.randomUUID(), name: "", color: "#a7c6df", autoSync: false }])}><Plus size={15} /></button>
          </div>
          {presets.map((game, index) => (
            <div className="preset-row" key={game.id}>
              <input type="color" aria-label={`游戏 ${index + 1} 颜色`} value={game.color} onChange={(event) => setPresets(presets.map((item) => item.id === game.id ? { ...item, color: event.target.value } : item))} />
              <input aria-label={`游戏 ${index + 1} 名称`} value={game.name} maxLength={40} onChange={(event) => setPresets(presets.map((item) => item.id === game.id ? { ...item, name: event.target.value } : item))} />
              {game.provider ? <label className="preset-sync"><input type="checkbox" checked={game.autoSync} onChange={(event) => setPresets(presets.map((item) => item.id === game.id ? { ...item, autoSync: event.target.checked } : item))} />官网同步</label> : <span className="preset-manual">手动</span>}
              <button className="mini-icon-button" title={`移除预设 ${game.name}`} aria-label={`移除预设 ${game.name}`} onClick={() => setPresets(presets.filter((item) => item.id !== game.id))}><Trash2 size={14} /></button>
            </div>
          ))}
          {open ? presets.map(game => <GameLaunchSettings key={game.id} game={game}
            onChange={desktop => setPresets(current => current.map(item => item.id === game.id ? { ...item, desktop } : item))}
            onValidity={(key, valid) => setInvalidTargets(current => ({ ...current, [key]: !valid }))} />) : null}
          <div className="backup-actions"><button disabled={busy || syncing} onClick={savePresets}><Save size={14} />保存预设</button><button disabled={syncing || busy} onClick={onSync}><RefreshCw size={14} className={syncing ? "is-spinning" : ""} />{syncing ? "同步中" : "同步已保存的游戏"}</button></div>
          <div className="sync-reports" role="status">{syncReports.map((report) => <p key={report.game}><strong>{report.game}</strong> · {report.message}<time>{new Date(report.checkedAt).toLocaleString("zh-CN")}</time></p>)}</div>
          {syncReports.some((report) => report.issues?.length) ? <details className="sync-reports">
            <summary>查看同步详情</summary>
            {syncReports.flatMap((report) => report.issues || []).map((issue, index) => <p key={`${issue.sourceUrl}-${index}`}>
              <strong>{issue.title}</strong> · {issue.reason}<br />{issue.text}<br />
              <button type="button" onClick={() => {
                if ("__TAURI_INTERNALS__" in window) void invoke("plugin:opener|open_url", { url: issue.sourceUrl, with: null });
                else window.open(issue.sourceUrl, "_blank", "noopener,noreferrer");
              }}>查看对应公告</button>
            </p>)}
          </details> : null}
        </section>
        <section className="settings-row">
          <div>
            <strong>开机自启动</strong>
            <p>登录 Windows 后自动显示桌面挂件。</p>
          </div>
          <button type="button" className={`switch-control ${settings.autostart ? "is-on" : ""}`} aria-pressed={settings.autostart} onClick={onToggleAutostart}>
            <span />
          </button>
        </section>

        <section className="backup-actions">
          <button type="button" disabled={busy} onClick={exportBackup}><Download size={15} />导出 JSON</button>
          <button type="button" disabled={busy} onClick={() => inputRef.current?.click()}><Upload size={15} />导入 JSON</button>
          <input ref={inputRef} className="sr-only" type="file" accept="application/json,.json" onChange={chooseImport} />
        </section>

        {pendingImport ? (
          <section className="import-confirmation">
            <RotateCcw size={16} />
            <p>导入 <strong>{pendingImport.name}</strong> 将覆盖当前事项、便利贴和设置。</p>
            <div>
              <button type="button" onClick={() => setPendingImport(null)}>取消</button>
              <button type="button" className="danger-action" disabled={busy} onClick={confirmImport}>确认覆盖</button>
            </div>
          </section>
        ) : null}

        {message ? <p className="settings-message">{message}</p> : null}
      </div>
    </Modal>
  );
}
