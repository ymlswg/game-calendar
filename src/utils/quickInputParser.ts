import { CalendarEventCategory } from "../domain/event/event.types";
import { addDays, dateKey, startOfDay } from "./date";

export interface ParsedQuickInput {
  title: string;
  category: CalendarEventCategory;
  startTime: string;
  endTime?: string;
  allDay: boolean;
  gameName?: string;
}

export type QuickInputParseResult =
  | { ok: true; value: ParsedQuickInput }
  | { ok: false; reason: string; partial: Partial<ParsedQuickInput> };

interface ParsedDateRange {
  start: Date;
  end?: Date;
  matchedText: string;
}

const gameNames = ["明日方舟：终末地", "明日方舟:终末地", "终末地", "明日方舟", "鸣潮"];

export function parseQuickInput(input: string, now = new Date()): QuickInputParseResult {
  const normalized = input.trim().replace(/\s+/g, " ");
  if (!normalized) return { ok: false, reason: "请输入事项内容", partial: {} };

  const category = parseCategory(normalized);
  const dateRange = parseDateRange(normalized, now);
  const time = parseTime(normalized);
  const title = extractTitle(normalized, dateRange?.matchedText, time?.matchedText);
  const gameName = category === "game" ? gameNames.find((name) => normalized.includes(name)) : undefined;
  const partial: Partial<ParsedQuickInput> = { title, category, gameName };

  if (dateRange && (!Number.isFinite(dateRange.start.getTime()) || dateRange.end && !Number.isFinite(dateRange.end.getTime()))) {
    return { ok: false, reason: "日期无效，请重新选择", partial };
  }
  if (time && (time.hour > 23 || time.minute > 59)) {
    return { ok: false, reason: "时间无效，请使用 00:00–23:59", partial };
  }
  if (dateRange) {
    partial.startTime = toDateTime(dateRange.start, time?.hour ?? 0, time?.minute ?? 0);
    partial.allDay = !time;
    if (dateRange.end && dateRange.end < dateRange.start) return { ok: false, reason: "结束日期不能早于开始日期", partial };
    if (dateRange.end) partial.endTime = toDateTime(dateRange.end, 23, 59, 59);
  }

  const missing: string[] = [];
  if (!title) missing.push("标题");
  if (!category) missing.push("分类");
  if (!dateRange) missing.push("日期");
  if (missing.length) {
    return { ok: false, reason: `需要补充：${missing.join("、")}`, partial };
  }

  return {
    ok: true,
    value: {
      title,
      category: category!,
      startTime: partial.startTime!,
      endTime: partial.endTime,
      allDay: partial.allDay!,
      gameName
    }
  };
}

function parseCategory(input: string): CalendarEventCategory | undefined {
  if (/(?:^|\s)工作(?:\s|$)/.test(input)) return "work";
  if (/(?:^|\s)游戏(?:\s|$)/.test(input)) return "game";
  return undefined;
}

function parseDateRange(input: string, now: Date): ParsedDateRange | undefined {
  const structuredRange = input.match(/(\d{4}-\d{1,2}-\d{1,2})\s*[~～至到]\s*(\d{4}-\d{1,2}-\d{1,2})/);
  if (structuredRange) {
    return {
      start: parseYmd(structuredRange[1]),
      end: parseYmd(structuredRange[2]),
      matchedText: structuredRange[0]
    };
  }

  const structuredDate = input.match(/\d{4}-\d{1,2}-\d{1,2}/);
  if (structuredDate) {
    return { start: parseYmd(structuredDate[0]), matchedText: structuredDate[0] };
  }

  const chineseRange = input.match(/(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日?\s*(?:到|至|~|～)\s*(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日?/);
  if (chineseRange) {
    const startYear = Number(chineseRange[1] ?? now.getFullYear());
    const endYear = Number(chineseRange[4] ?? startYear);
    return {
      start: checkedDate(startYear, Number(chineseRange[2]), Number(chineseRange[3])),
      end: checkedDate(endYear, Number(chineseRange[5]), Number(chineseRange[6])),
      matchedText: chineseRange[0]
    };
  }

  if (input.includes("明天")) return { start: addDays(startOfDay(now), 1), matchedText: "明天" };
  if (input.includes("今天")) return { start: startOfDay(now), matchedText: "今天" };
  if (input.includes("后天")) return { start: addDays(startOfDay(now), 2), matchedText: "后天" };

  const nextWeek = input.match(/下周([一二三四五六日天])/);
  if (nextWeek) {
    const weekday = "日一二三四五六".indexOf(nextWeek[1] === "天" ? "日" : nextWeek[1]);
    const daysUntilNextMonday = ((8 - now.getDay()) % 7) || 7;
    return {
      start: addDays(startOfDay(now), daysUntilNextMonday + (weekday === 0 ? 6 : weekday - 1)),
      matchedText: nextWeek[0]
    };
  }

  const chineseDate = input.match(/(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日?/);
  if (chineseDate) {
    return {
      start: checkedDate(Number(chineseDate[1] ?? now.getFullYear()), Number(chineseDate[2]), Number(chineseDate[3])),
      matchedText: chineseDate[0]
    };
  }
  return undefined;
}

function parseTime(input: string) {
  const clock = input.match(/(?:^|\s)(\d{1,2}):(\d{2})(?:\s|$)/);
  if (clock) return { hour: Number(clock[1]), minute: Number(clock[2]), matchedText: clock[0].trim() };

  const chinese = input.match(/(上午|中午|下午|晚上)?\s*(\d{1,2})点(?:(\d{1,2})分)?/);
  if (!chinese) return undefined;
  let hour = Number(chinese[2]);
  if ((chinese[1] === "下午" || chinese[1] === "晚上") && hour < 12) hour += 12;
  if (chinese[1] === "中午" && hour < 11) hour += 12;
  return { hour, minute: Number(chinese[3] ?? 0), matchedText: chinese[0] };
}

function extractTitle(input: string, dateText?: string, timeText?: string) {
  let title = input;
  if (dateText) title = title.replace(dateText, " ");
  if (timeText) title = title.replace(timeText, " ");
  title = title.replace(/(?:^|\s)(工作|游戏)(?:\s|$)/g, " ");
  return title.replace(/\s+/g, " ").trim();
}

function parseYmd(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return checkedDate(year, month, day);
}

function checkedDate(year: number, month: number, day: number) {
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : new Date(NaN);
}

function toDateTime(date: Date, hour: number, minute: number, second = 0) {
  return `${dateKey(date)}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}`;
}
