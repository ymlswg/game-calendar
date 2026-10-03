import { useEffect, useState } from "react";
import { GameDesktopSettings, GamePreset, LaunchTarget } from "../../domain/settings/settings.types";
import { parseLaunchArgs } from "../../domain/settings/gameActivity";

const empty: GameDesktopSettings = { monitorEnabled: false, monitorPath: "", game: { path: "", args: [] }, assistant: { path: "", args: [] } };

function TargetFields({ label, target, onChange, onValidity }: { label: string; target: LaunchTarget; onChange(target: LaunchTarget): void; onValidity(valid: boolean): void }) {
  const [args, setArgs] = useState(JSON.stringify(target.args));
  const [error, setError] = useState("");
  useEffect(() => { setArgs(JSON.stringify(target.args)); setError(""); }, [target.args]);
  return <>
    <label className="field"><span>{label}路径</span><input value={target.path} placeholder="完整 EXE 路径，不含引号" onChange={event => onChange({ ...target, path: event.target.value })} /></label>
    <label className="field"><span>{label}参数（JSON 数组，通常留空）</span><input value={args} aria-invalid={!!error} placeholder="[]" onChange={event => {
      setArgs(event.target.value);
      try { const next = parseLaunchArgs(event.target.value); onChange({ ...target, args: next }); setError(""); onValidity(true); }
      catch (cause) { setError(String(cause)); onValidity(false); }
    }} /></label>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
  </>;
}

export function GameLaunchSettings({ game, onChange, onValidity }: { game: GamePreset; onChange(desktop: GameDesktopSettings): void; onValidity(key: string, valid: boolean): void }) {
  const desktop = game.desktop ?? empty;
  const assistant = game.provider === "endfield" ? "maaend" : game.provider === "arknights" ? "MAA" : "助手";
  return <details className="game-launch-settings">
    <summary>{game.name || "未命名游戏"} · 启动与检测</summary>
    <div className="game-launch-fields">
      <label className="preset-sync"><input type="checkbox" checked={desktop.monitorEnabled} onChange={event => onChange({ ...desktop, monitorEnabled: event.target.checked })} />记录今天是否启动过</label>
      <label className="field"><span>检测进程的 EXE 路径</span><input value={desktop.monitorPath} placeholder="游戏实际运行进程的完整路径" onChange={event => onChange({ ...desktop, monitorPath: event.target.value })} /></label>
      {game.provider === "arknights" ? <label className="field"><span>明日方舟本体检测 EXE 路径（可选）</span><input value={desktop.nativeMonitorPath ?? ""} placeholder="本体实际运行的 EXE，不是启动器" onChange={event => onChange({ ...desktop, nativeMonitorPath: event.target.value })} /></label> : null}
      <label className="field"><span>每日刷新时间（国服 UTC+8）</span><select value={desktop.resetHour ?? 4} onChange={event => onChange({ ...desktop, resetHour: Number(event.target.value) })}>{Array.from({ length: 24 }, (_, hour) => <option key={hour} value={hour}>{String(hour).padStart(2, "0")}:00</option>)}</select></label>
      <p className="settings-message">刷新前的凌晨启动计入上一游戏日。跨过刷新时间仍在运行也会计入新游戏日；启动记录不代表每日任务完成。</p>
      <p className="settings-message">{game.provider === "arknights" ? "上方原检测路径可保留 MuMu，另填本体路径；本轮刷新后任意一个运行过即算已启动。也可以只填写其中一个。" : "按实际游戏进程的完整路径匹配，不以启动器或助手代替。"}每 10 秒检查；只记录日历运行期间检测到的启动，不代表登录或任务已完成。</p>
      <TargetFields label="游戏启动" target={desktop.game} onChange={target => onChange({ ...desktop, game: target })} onValidity={valid => onValidity(`${game.id}:game`, valid)} />
      <TargetFields label={`${assistant} 启动`} target={desktop.assistant} onChange={target => onChange({ ...desktop, assistant: target })} onValidity={valid => onValidity(`${game.id}:assistant`, valid)} />
      <p className="settings-message">未配置的入口不可启动。参数按独立字符串传入，不执行命令行脚本；设置后点击“保存预设”。</p>
    </div>
  </details>;
}
