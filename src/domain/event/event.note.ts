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
  return note;
}
