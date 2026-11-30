import { useEffect, useRef, useState } from "react";
import { GameDesktopSettings, GamePreset, LaunchTarget } from "../../domain/settings/settings.types";
import { parseLaunchArgs } from "../../domain/settings/gameActivity";

const empty: GameDesktopSettings = { monitorEnabled: false, monitorPath: "", game: { path: "", args: [] }, assistant: { path: "", args: [] } };

function TargetArgs({ label, target, onChange, onValidity }: { label: string; target: LaunchTarget; onChange(target: LaunchTarget): void; onValidity(valid: boolean): void }) {
  const [args, setArgs] = useState(JSON.stringify(target.args));
  const [error, setError] = useState("");
  useEffect(() => { setArgs(JSON.stringify(target.args)); setError(""); }, [target.args]);
  return <>
    <label className="field"><span>{label}参数（JSON 数组）</span><input value={args} aria-invalid={!!error} placeholder="[]" onChange={event => {
      setArgs(event.target.value);
      try { const next = parseLaunchArgs(event.target.value); onChange({ ...target, args: next }); setError(""); onValidity(true); }
      catch (cause) { setError(String(cause)); onValidity(false); }
    }} /></label>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
  </>;
}

export function GameLaunchSettings({ game, focusRequested, onChange, onValidity }: { game: GamePreset; focusRequested?: boolean; onChange(desktop: GameDesktopSettings): void; onValidity(key: string, valid: boolean): void }) {
  const fields = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focusRequested) return;
    const frame = requestAnimationFrame(() => {
      const input = fields.current?.querySelector<HTMLInputElement>('input[data-launch-path]');
      input?.focus();
      input?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusRequested]);
  const desktop = game.desktop ?? empty;
  const assistant = game.provider === "endfield" ? "maaend" : game.provider === "arknights" ? "MAA" : "助手";
  return <div className="game-launch-fields" ref={fields}>
    <label className="field"><span>游戏启动路径</span><input data-launch-path value={desktop.game.path} placeholder="完整 EXE 路径，不含引号" onChange={event => onChange({ ...desktop, game: { ...desktop.game, path: event.target.value } })} /></label>
    <label className="field"><span>{assistant} 启动路径</span><input value={desktop.assistant.path} placeholder="完整 EXE 路径，不含引号" onChange={event => onChange({ ...desktop, assistant: { ...desktop.assistant, path: event.target.value } })} /></label>
    <label className="preset-sync"><input type="checkbox" checked={desktop.monitorEnabled} onChange={event => onChange({ ...desktop, monitorEnabled: event.target.checked })} />记录启动状态</label>
    {desktop.monitorEnabled ? <>
      <label className="field"><span>{game.provider === "arknights" ? "MuMu 检测路径" : "检测程序路径"}</span><input value={desktop.monitorPath} placeholder="实际运行程序的 EXE 路径" onChange={event => onChange({ ...desktop, monitorPath: event.target.value })} /></label>
      {game.provider === "arknights" ? <label className="field"><span>本体检测路径</span><input value={desktop.nativeMonitorPath ?? ""} placeholder="实际运行程序的 EXE 路径" onChange={event => onChange({ ...desktop, nativeMonitorPath: event.target.value })} /></label> : null}
    </> : null}
    <details className="game-launch-details">
      <summary>启动与检测详情</summary>
      <div className="game-detail-fields">
        <TargetArgs label="游戏启动" target={desktop.game} onChange={target => onChange({ ...desktop, game: target })} onValidity={valid => onValidity(`${game.id}:game`, valid)} />
        <TargetArgs label={`${assistant} 启动`} target={desktop.assistant} onChange={target => onChange({ ...desktop, assistant: target })} onValidity={valid => onValidity(`${game.id}:assistant`, valid)} />
        <label className="field"><span>每日刷新（UTC+8）</span><select value={desktop.resetHour ?? 4} onChange={event => onChange({ ...desktop, resetHour: Number(event.target.value) })}>{Array.from({ length: 24 }, (_, hour) => <option key={hour} value={hour}>{String(hour).padStart(2, "0")}:00</option>)}</select></label>
        <p className="settings-message">每 10 秒检测一次，按游戏刷新时间计算当天。跨过刷新时间仍在运行，也计入当天。</p>
        {game.provider === "arknights" ? <p className="settings-message">MuMu 与本体任一运行即计入当天。检测路径填写实际运行程序，不是启动器。</p> : null}
      </div>
    </details>
  </div>;
}
