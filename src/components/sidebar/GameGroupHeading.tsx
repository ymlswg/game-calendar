import { Bot, Play } from "lucide-react";
import { GamePreset } from "../../domain/settings/settings.types";
import { activityLabel, gameDay, GameActivity } from "../../domain/settings/gameActivity";

export function GameGroupHeading({ name, game, activity, now, launching, onLaunch }: {
  name: string; game?: GamePreset; activity?: GameActivity; now: Date; launching?: string;
  onLaunch?(id: string, target: "game" | "assistant"): void;
}) {
  const assistant = game?.provider === "endfield" ? "maaend" : game?.provider === "arknights" ? "MAA" : "助手";
  const cycle = gameDay(now, game?.desktop?.resetHour);
  return <div className="event-group-heading">
    <h3>{name}</h3>
    {game ? <div className="game-group-tools">
      <span className={`game-activity ${activity?.checkedDate === cycle && (activity.state === "running" || activity.state === "seen") ? "is-seen" : ""}`} title={activity?.message || `按国服 UTC+8 每日 ${String(game.desktop?.resetHour ?? 4).padStart(2, "0")}:00 分界；仅表示检测到运行，不代表每日任务完成。刷新时仍运行也会计入。`}>
        {activityLabel(game, activity, cycle, "__TAURI_INTERNALS__" in window)}
      </span>
      <button type="button" className="mini-icon-button" disabled={!game.desktop?.game.path.trim() || !!launching} title={game.desktop?.game.path ? `启动 ${name}` : "请先在设置中配置游戏启动路径"} aria-label={`启动 ${name}`} onClick={() => onLaunch?.(game.id, "game")}><Play size={12} /></button>
      <button type="button" className="mini-icon-button" disabled={!game.desktop?.assistant.path.trim() || !!launching} title={game.desktop?.assistant.path ? `启动 ${assistant}` : `请先在设置中配置 ${assistant} 路径`} aria-label={`启动 ${name} ${assistant}`} onClick={() => onLaunch?.(game.id, "assistant")}><Bot size={13} /></button>
    </div> : null}
  </div>;
}
