import { invoke } from "@tauri-apps/api/core";
import { GamePreset } from "./settings.types";

export interface GameActivity { state: "running" | "seen" | "not_seen" | "error"; checkedDate: string; message: string; }
export type GameActivities = Record<string, GameActivity>;
export function gameDay(now: Date, resetHour = 4): string {
  const hour = Number.isInteger(resetHour) && resetHour >= 0 && resetHour <= 23 ? resetHour : 4;
  return new Date(now.getTime() + (8 - hour) * 3600000).toISOString().slice(0, 10);
}
export async function readGameActivity(): Promise<GameActivities> {
  return "__TAURI_INTERNALS__" in window ? invoke("get_game_activity") : {};
}
export async function launchGameTarget(gameId: string, target: "game" | "assistant") {
  if (!("__TAURI_INTERNALS__" in window)) throw new Error("快捷启动仅在 Windows 桌面版可用");
  await invoke("launch_game_target", { gameId, target });
}
export function activityLabel(game: GamePreset, activity: GameActivity | undefined, today: string, native: boolean) {
  if (!game.desktop?.monitorEnabled) return "未开启检测";
  if (!game.desktop.monitorPath.trim() && !game.desktop.nativeMonitorPath?.trim()) return "待配置";
  if (!native) return "桌面版检测";
  if (!activity || activity.checkedDate !== today) return "检测中";
  return { running: "运行中", seen: "今日已启动", not_seen: "今日未启动", error: "检测异常" }[activity.state];
}

export function parseLaunchArgs(value: string): string[] {
  const args: unknown = JSON.parse(value.trim() || "[]");
  if (!Array.isArray(args) || args.length > 64 || args.some(arg => typeof arg !== "string" || arg.length > 8192 || arg.includes("\0"))) throw new Error('启动参数应为字符串数组，例如 ["--profile", "默认"]');
  return args;
}
