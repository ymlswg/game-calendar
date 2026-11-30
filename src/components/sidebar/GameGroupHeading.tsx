import { Bot, Play } from "lucide-react";
import { GamePreset } from "../../domain/settings/settings.types";
import { activityLabel, gameDay, GameActivity } from "../../domain/settings/gameActivity";

export function GameGroupHeading({ name, game, activity, now, launching, onLaunch, onConfigure }: {
  name: string; game?: GamePreset; activity?: GameActivity; now: Date; launching?: string;
  onLaunch?(id: string, target: "game" | "assistant"): void;
  onConfigure?(id: string): void;
}) {
  const assistant = game?.provider === "endfield" ? "maaend" : game?.provider === "arknights" ? "MAA" : "助手";
  const cycle = gameDay(now, game?.desktop?.resetHour);
  return <div className="event-group-heading">
    <h3>{name}</h3>
    {game ? <div className="game-group-tools">
      <span className={`game-activity ${game.desktop?.monitorEnabled && activity?.checkedDate === cycle && (activity.state === "running" || activity.state === "seen") ? "is-seen" : ""}`} title={activity?.message || `每日 ${String(game.desktop?.resetHour ?? 4).padStart(2, "0")}:00 刷新（UTC+8）`}>
        {activityLabel(game, activity, cycle, "__TAURI_INTERNALS__" in window)}
      </span>
      <button type="button" className="mini-icon-button" disabled={!!launching} title={game.desktop?.game.path.trim() ? `启动 ${name}` : "设置游戏启动路径"} aria-label={game.desktop?.game.path.trim() ? `启动 ${name}` : `配置 ${name} 启动路径`} onClick={() => game.desktop?.game.path.trim() ? onLaunch?.(game.id, "game") : onConfigure?.(game.id)}><Play size={12} /></button>
      <button type="button" className="mini-icon-button" disabled={!!launching} title={game.desktop?.assistant.path.trim() ? `启动 ${assistant}` : `设置 ${assistant} 路径`} aria-label={game.desktop?.assistant.path.trim() ? `启动 ${name} ${assistant}` : `配置 ${name} ${assistant} 路径`} onClick={() => game.desktop?.assistant.path.trim() ? onLaunch?.(game.id, "assistant") : onConfigure?.(game.id)}><Bot size={13} /></button>
    </div> : null}
  </div>;
}
