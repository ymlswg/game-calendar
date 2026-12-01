import { ChangeEvent, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ChevronDown, Download, Plus, RefreshCw, RotateCcw, Save, Trash2, Upload } from "lucide-react";
import { SyncReport } from "../../domain/gameSource/officialSync";
import { WidgetSettings } from "../../domain/settings/settings.types";
import { Modal } from "../common/Modal";
import { GameLaunchSettings } from "./GameLaunchSettings";
import { AppUpdateSection } from "./AppUpdateSection";
import type { useAppUpdate } from "./useAppUpdate";

interface SettingsDialogProps {
  appUpdate: ReturnType<typeof useAppUpdate>;
  open: boolean;
  focusGameId?: string;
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

export function SettingsDialog({ open, focusGameId, settings, onClose, onToggleAutostart, onExport, onImport, onSaveSettings, onSync, syncing, syncReports, appUpdate }: SettingsDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<{ name: string; json: string } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [presets, setPresets] = useState(settings.gamePresets);
  const [invalidTargets, setInvalidTargets] = useState<Record<string, boolean>>({});
  const [expandedGames, setExpandedGames] = useState<Record<string, boolean>>({});
  const dirty = JSON.stringify(presets) !== JSON.stringify(settings.gamePresets);
  // Snapshot on opening, not on background sync/autostart updates: those must
  // never replace a game path/name the user is currently typing.
  useEffect(() => { if (open) { setPresets(settings.gamePresets); setInvalidTargets({}); setMessage(""); setPendingImport(null); } }, [open]);
  useEffect(() => { if (open) setExpandedGames(focusGameId ? { [focusGameId]: true } : {}); }, [open, focusGameId]);
  const savePresets = async (quiet = false) => {
    const invalidGame = presets.find(game => Object.entries(invalidTargets).some(([key, invalid]) => invalid && key.startsWith(`${game.id}:`)));
    if (invalidGame) {
      setExpandedGames(current => ({ ...current, [invalidGame.id]: true }));
      setMessage("请在启动与检测详情中修正参数格式");
      requestAnimationFrame(() => {
        const fields = document.getElementById(`game-settings-${invalidGame.id}`);
        const details = fields?.querySelector<HTMLDetailsElement>(".game-launch-details");
        if (details) details.open = true;
        fields?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
      });
      return false;
    }
    if (presets.some((game) => !game.name.trim())) { setMessage("请填写游戏名称"); return false; }
    if (new Set(presets.map((game) => game.name.trim())).size !== presets.length) { setMessage("游戏名称重复"); return false; }
    setBusy(true);
    try {
      const saved = presets.map((game) => ({ ...game, name: game.name.trim() }));
      await onSaveSettings({ ...settings, gamePresets: saved });
      setPresets(saved);
      setMessage(quiet ? "" : "已保存");
      return true;
    } catch (error) { setMessage(String(error)); return false; }
    finally { setBusy(false); }
  };
  const syncPresets = async () => {
    // Persist the displayed draft first: onSync reads saved settings.
    if (!await savePresets(true)) return;
    setBusy(true);
    try { await onSync(); }
    catch (error) { setMessage(String(error)); }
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
    try {
      setPendingImport({ name: file.name, json: await file.text() });
      setMessage("");
    } catch (error) { setMessage(`无法读取备份：${String(error)}`); }
  };

  const confirmImport = async () => {
    if (!pendingImport) return;
    setBusy(true);
    try {
      await onImport(pendingImport.json);
      setPendingImport(null);
      onClose();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title="设置" className="settings-sheet" onClose={() => { if (!busy) onClose(); }}>
      <div className="settings-dialog-content">
        <section className="preset-section">
          <div className="section-heading"><strong>游戏</strong>
            <button className="mini-icon-button" disabled={busy || syncing} title="添加游戏" aria-label="添加游戏" onClick={() => { setMessage(""); setPresets([...presets, { id: crypto.randomUUID(), name: "", color: "#a7c6df", autoSync: false }]); }}><Plus size={15} /></button>
          </div>
          {presets.map((game, index) => {
            const savedName = settings.gamePresets.find(item => item.id === game.id)?.name;
            const report = syncReports.find(item => item.game === savedName);
            return <fieldset className="game-settings-entry" key={game.id} disabled={busy || syncing} onChangeCapture={() => setMessage("")}>
            <legend className="sr-only">{game.name || "新游戏"}</legend>
            <div className="preset-row">
              <input type="color" aria-label={`游戏 ${index + 1} 颜色`} value={game.color} onChange={(event) => setPresets(presets.map((item) => item.id === game.id ? { ...item, color: event.target.value } : item))} />
              <input aria-label={`游戏 ${index + 1} 名称`} value={game.name} maxLength={40} onChange={(event) => setPresets(presets.map((item) => item.id === game.id ? { ...item, name: event.target.value } : item))} />
              {game.provider ? <label className="preset-sync"><input type="checkbox" checked={game.autoSync} onChange={(event) => setPresets(presets.map((item) => item.id === game.id ? { ...item, autoSync: event.target.checked } : item))} />官网同步</label> : <span />}
              <button className="mini-icon-button" title={`移除 ${game.name}；保存后停止同步和检测，已有事项保留`} aria-label={`移除 ${game.name}`} onClick={() => { setMessage(""); setPresets(presets.filter((item) => item.id !== game.id)); }}><Trash2 size={14} /></button>
              <button type="button" className="mini-icon-button preset-expand" aria-expanded={!!expandedGames[game.id]} aria-controls={`game-settings-${game.id}`} title={expandedGames[game.id] ? "收起设置" : "展开设置"} aria-label={`${expandedGames[game.id] ? "收起" : "展开"} ${game.name || "新游戏"} 设置`} onClick={() => setExpandedGames(current => ({ ...current, [game.id]: !current[game.id] }))}><ChevronDown size={15} /></button>
            </div>
            <div id={`game-settings-${game.id}`} hidden={!expandedGames[game.id]}>
            {open ? <GameLaunchSettings game={game} focusRequested={game.id === focusGameId}
              onChange={desktop => setPresets(current => current.map(item => item.id === game.id ? { ...item, desktop } : item))}
              onValidity={(key, valid) => setInvalidTargets(current => ({ ...current, [key]: !valid }))} /> : null}
            {report ? <div className="game-sync-result" role="status"><span>{report.summary ?? (report.ok ? "同步完成" : "同步需处理")}</span><time title={new Date(report.checkedAt).toLocaleString("zh-CN")}>{new Date(report.checkedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}</time></div> : null}
            {game.provider ? <details className="sync-reports">
            <summary>同步详情</summary>
            <p>国服 · UTC+8</p>
            {report ? <p>{report.message}<time>{new Date(report.checkedAt).toLocaleString("zh-CN")}</time></p> : <p>尚未同步</p>}
            {(report?.issues || []).map((issue, index) => <p key={`${issue.sourceUrl}-${index}`}>
              <strong>{issue.title}</strong> · {issue.reason}<br />{issue.text}<br />
              <button type="button" onClick={() => {
                if ("__TAURI_INTERNALS__" in window) void invoke("plugin:opener|open_url", { url: issue.sourceUrl, with: null });
                else window.open(issue.sourceUrl, "_blank", "noopener,noreferrer");
              }}>查看公告</button>
            </p>)}
            </details> : null}
            </div>
          </fieldset>;
          })}
        </section>
        <section className="settings-row">
          <strong>开机启动</strong>
          <button type="button" aria-label="开机启动" disabled={busy} className={`switch-control ${settings.autostart ? "is-on" : ""}`} aria-pressed={settings.autostart} onClick={onToggleAutostart}>
            <span />
          </button>
        </section>

        <section className="backup-actions">
          <button type="button" disabled={busy} onClick={exportBackup}><Download size={15} />导出备份</button>
          <button type="button" disabled={busy} onClick={() => inputRef.current?.click()}><Upload size={15} />导入备份</button>
          <input ref={inputRef} className="sr-only" type="file" accept="application/json,.json" onChange={chooseImport} />
        </section>

        <AppUpdateSection appUpdate={appUpdate} disabled={busy || syncing || !!pendingImport} dirty={dirty} onBusy={setBusy} />

        {pendingImport ? (
          <section className="import-confirmation">
            <RotateCcw size={16} />
            <p>导入 <strong>{pendingImport.name}</strong> 将覆盖当前事项、便利贴、资料夹和设置。</p>
            <div>
              <button type="button" onClick={() => setPendingImport(null)}>取消</button>
              <button type="button" className="danger-action" disabled={busy} onClick={confirmImport}>确认覆盖</button>
            </div>
          </section>
        ) : null}

      </div>
      <footer className="settings-actions">
        {message ? <p className="settings-message" role="status">{message}</p> : null}
        <div className="backup-actions">
          <button disabled={syncing || busy} onClick={() => void syncPresets()}><RefreshCw size={14} className={syncing ? "is-spinning" : ""} />{syncing ? "同步中…" : dirty ? "保存并同步" : "同步活动"}</button>
          <button className="preset-save-action primary-action" disabled={busy || syncing || !dirty} onClick={() => void savePresets()}><Save size={14} />保存</button>
        </div>
      </footer>
    </Modal>
  );
}
