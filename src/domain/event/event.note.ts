import { CalendarEvent } from "./event.types";

export const uncertainEndNote = "未公布准确结束日期，以游戏内为准";

// Present old cached imports immediately, including while offline. Replace only
// generated wording; never overwrite stored notes or discard user additions.
export function formatEventNote(event: CalendarEvent): string {
  let note = event.note ?? "";
  if (event.sourceType !== "game_source") return note;
  for (const old of [
    "截止按本版本最后一期理智补给结束边界推定；活动自身明确截止时间优先。",
    "结束时间按下一版本官方维护开始时间补齐。",
    "官网结束条件：本版本更新维护前；具体日期未明确。日历仅标开始日，不延伸未定期限。",
    "官网未给出结束日期。日历仅标开始日，不延伸未定期限。"
  ]) note = note.split(old).join(uncertainEndNote);
  note = note.split("开始时间按预计维护结束时间，实际开服可能调整。").join("预计开服时间");
  note = note.split("；官网尚未给出可确认的开始时刻，不绘制推测日期。").join("")
    .split("官网尚未给出可确认的开始时刻，不绘制推测日期。").join("");
  // Hide only the generated prefix; preserve stored data and user additions.
  return note.replace(/^国服 · UTC\+8(?:；\s*)?/, "");
}
