import type { EventTimeInfo } from "../event/event.types";
import type { NewsItem } from "./officialSync";

export interface Activity {
  title: string;
  startTime: string;
  endTime?: string;
  estimatedStart: boolean;
  timeInfo?: EventTimeInfo;
}
export interface VersionWindow { name: string; startTime: string; maintenanceStart: string; supplyEnd?: string }
export interface ParseIssue { title: string; reason: string; text: string }

const clocks = /(?:(\d{4})[\/年.-])?(\d{1,2})[\/月.-](\d{1,2})日?\s*(\d{1,2}):(\d{2})/g;
const sectionHeading = /^(?:[一二三四五六七八九十]+[、．.]|\d+[.、．]|■)\s*/;
const minorHeading = /签到|补给|馈赠|赠送|赠礼|登录|集成生产|留名|上架|组合包|时装|采购|补偿|征集|寻访|申领|资源收集|常驻活动/;
const majorHeading = /SideStory|故事集|主题活动|剧情活动|引入活动|叙事活动|挑战活动|主线|危机合约|大型活动|版本.*更新/i;
const titleOf = (heading: string) => {
  const quoted = [...heading.matchAll(/[「【]([^」】]+)[」】]/g)];
  return quoted[quoted.length - 1]?.[1] ?? heading.replace(/(?:签到)?活动(?:即将)?(?:开启|开放)?$/, "");
};

function timestamp(match: RegExpMatchArray, year: number): string | undefined {
  const [y, m, d, h, min] = [Number(match[1] || year), ...match.slice(2, 6).map(Number)];
  const date = new Date(Date.UTC(y, m - 1, d, h, min));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d || h > 23 || min > 59) return;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}T${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}:00+08:00`;
}

function readRange(value: string, year: number, versionStart?: string): Omit<Activity, "title"> | undefined {
  const matches = [...value.matchAll(clocks)];
  const relativeIndex = value.search(/版本(?:更新|开启)后|更新维护后/);
  const relativeStart = relativeIndex >= 0 && (!matches[0] || matches[0].index! > relativeIndex);
  const versionEnd = /版本(?:更新)?维护前|版本(?:结束|期间)/.test(value);
  if (matches.length >= 2) {
    const startTime = timestamp(matches[0], year);
    let endTime = timestamp(matches[1], Number(startTime?.slice(0, 4) || year));
    if (startTime && endTime && endTime < startTime && !matches[1][1] && Number(matches[1][2]) < Number(startTime.slice(5, 7))) {
      endTime = timestamp(matches[1], Number(startTime.slice(0, 4)) + 1);
    }
    if (!startTime || !endTime || endTime < startTime) return;
    return { startTime, endTime, estimatedStart: false };
  }
  if (matches.length === 1 && !timestamp(matches[0], year)) return;
  const startTime = relativeStart || (!matches.length && /版本期间/.test(value)) ? versionStart || "" : matches[0] ? timestamp(matches[0], year)! : "";
  const endTime = relativeStart && matches[0] ? timestamp(matches[0], year) : undefined;
  if (startTime && endTime && endTime < startTime) return;
  if (startTime && endTime) return { startTime, endTime, estimatedStart: true };
  // A dangling/invalid numeric date range is a parse error, not an open-ended activity.
  if (!relativeStart && !versionEnd && /[-–—~～至]/.test(value.replace(clocks, "")) && !/待定|待公布|另行/.test(value)) return;
  if (!startTime && !relativeStart && !versionEnd && !/待定|待公布|另行|即将/.test(value)) return;
  return { startTime, endTime, estimatedStart: relativeStart,
    timeInfo: { kind: startTime ? "open" : "unscheduled", ...(versionEnd ? { endCondition: "version_end" } : {}) } };
}

export function parseActivities(text: string, news: NewsItem, provider: "arknights" | "endfield" = "arknights") {
  const year = new Date(news.displayTime * 1000).getUTCFullYear();
  const lines = text.normalize("NFKC").split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const maintenanceIndex = lines.findIndex((line) => /(?:更新|版本)维护时间/.test(line));
  const maintenance = maintenanceIndex < 0 ? [] : [...lines.slice(maintenanceIndex, maintenanceIndex + 3).join(" ").matchAll(clocks)];
  const maintenanceStart = maintenance[0] ? timestamp(maintenance[0], year) : undefined;
  const versionStart = maintenance[1] ? timestamp(maintenance[1], year) : undefined;
  const versionName = /版本.*(?:更新|预告)/.test(news.title) ? [...news.title.matchAll(/「([^」]+)」/g)][0]?.[1] : undefined;
  const version: VersionWindow | undefined = versionName && versionStart && maintenanceStart ? { name: versionName, startTime: versionStart, maintenanceStart } : undefined;
  const activities: Activity[] = [];
  const excluded: Activity[] = [];
  const issues: ParseIssue[] = [];
  if (versionName && versionStart) activities.push({ title: `「${versionName}」版本更新`, startTime: versionStart,
    estimatedStart: true, timeInfo: { kind: "milestone", version: versionName } });

  const blocks: { heading: string; lines: string[] }[] = [{ heading: news.title, lines: [] }];
  for (const line of lines) {
    const season = provider === "endfield" && /^○「.*赛季」/.test(line) && /战争回响/.test(blocks[blocks.length - 1].heading);
    if (season) {
      blocks.push({ heading: `战争回响 · ${line.slice(1)}赛季开放`, lines: [] });
    } else if (sectionHeading.test(line) || /^同时.*[「【].*[」】].*活动/.test(line)) {
      blocks.push({ heading: line.replace(sectionHeading, ""), lines: [] });
    } else blocks[blocks.length - 1].lines.push(line);
  }
  for (const block of blocks) {
    if (provider === "endfield" && version && titleOf(block.heading) === "理智补给") {
      // ponytail: latest published supply window is the user-approved version-end fallback,
      // not a fixed version length or a maintenance-time offset. Reject malformed date rows.
      const dateRows = block.lines.filter((line) => /^(?:[·•]\s*)?活动时间|^\d/.test(line))
        .filter((line) => !/活动时间\s*[:：]\s*$/.test(line));
      const ranges = dateRows.map((line) => readRange(line, year));
      if (ranges.length && ranges.every((range) => range?.endTime && range.startTime >= version.startTime)) {
        const ends = ranges.map((range) => range!.endTime!).sort();
        version.supplyEnd = ends[ends.length - 1];
      }
    }
    const modeUpdate = provider === "endfield" && !/^同时/.test(block.heading) && /影拓丰碑|战争回响|玩法.*更新|空间组更新/.test(block.heading);
    const title = modeUpdate ? `${/战争回响/.test(block.heading) ? "战争回响" : /影拓丰碑/.test(block.heading) ? "影拓丰碑" : "玩法更新"} · ${titleOf(block.heading)}` : titleOf(block.heading);
    const hasStage = block.lines.some((line) => /关卡(?:开放时间|.*(?:分段|开启时间))/.test(line));
    // ponytail: explicit official activity types, not reward amounts or guessed importance.
    const major = provider === "endfield"
      ? !/理智补给|签到|馈赠|寻访|申领|采购|组合包/.test(block.heading) &&
        !block.lines.some((line) => /活动说明.*累计.*签到/.test(line)) && (/活动|主线/.test(block.heading) || modeUpdate)
      : !minorHeading.test(block.heading) && (majorHeading.test(block.heading) || hasStage);
    const normal: Omit<Activity, "title">[] = [], stages: Omit<Activity, "title">[] = [];
    let inStages = false;
    let stageError = false;
    for (let i = 0; i < block.lines.length; i++) {
      const line = block.lines[i];
      if (/^(?:〖|【)/.test(line) || /^(?:[·•]\s*)?(?:物资兑换|商店|兑换时间|领取时间)/.test(line)) inStages = false;
      const stageHeader = /^(?:活动)?关卡(?:开放时间|.*(?:分段|开启时间))/.test(line);
      if (stageHeader) inStages = true;
      const dateField = /^(?:[·•]\s*)?(?:活动(?:开放)?时间|关卡开放时间|开放时间|开启时间|更新时间|赛季更新)\s*[:：]/.test(line);
      const stageDate = inStages && /(?:开放时间|开启时间|[:：]).*\d/.test(line) && !/活动说明|奖励|兑换|解锁条件/.test(line);
      if (!dateField && !stageDate) continue;
      if (!inStages && !/活动(?:开放)?时间|关卡开放时间/.test(line) && !/主线|版本/.test(block.heading) && !modeUpdate) continue;
      let value = line;
      if (/[:：]\s*$/.test(line) && /^(?:\d|「.*版本)/.test(block.lines[i + 1] || "")) value += ` ${block.lines[++i]}`;
      if (/长期|常驻/.test(value)) continue;
      const range = readRange(value, year, versionStart);
      if (!range) {
        if (major) issues.push({ title, reason: "未识别时间格式", text: value });
        if (inStages) stageError = true;
        continue;
      }
      if (modeUpdate && range.startTime) { range.endTime = undefined; range.timeInfo = { kind: "milestone" }; }
      if (/主线|版本/.test(block.heading) && !range.endTime && range.startTime && !range.timeInfo?.endCondition) range.timeInfo = { kind: "milestone" };
      (inStages ? stages : normal).push(range);
    }
    let selected = stageError ? [] : stages.length ? stages : normal;
    if (!stageError && stages.length > 1) {
      // One event, earliest stage opening through the last stage closing; never shop/reward dates.
      const starts = stages.map((stage) => stage.startTime).filter(Boolean).sort();
      const ends = stages.map((stage) => stage.endTime).filter((value): value is string => Boolean(value)).sort();
      const completeStart = stages.every((stage) => stage.startTime);
      selected = [{ startTime: completeStart ? starts[0] : "", endTime: ends.length === stages.length ? ends[ends.length - 1] : undefined,
        estimatedStart: stages.some((stage) => stage.estimatedStart),
        ...(!completeStart ? { timeInfo: { kind: "unscheduled" as const } } : ends.length !== stages.length ? { timeInfo: { kind: "open" as const } } : {}) }];
    }
    if (major && !selected.length && !stageError && /活动|主线/.test(block.heading) && /待公布|待定|另行公布|即将开放/.test(block.lines.join(" "))) {
      selected = [{ startTime: "", estimatedStart: false, timeInfo: { kind: "unscheduled" } }];
    }
    for (const range of selected) {
      if (range.timeInfo && versionName) range.timeInfo = { ...range.timeInfo, version: versionName };
      const target = major ? activities : excluded;
      if (!target.some((item) => item.title === title && item.startTime === range.startTime)) target.push({ title, ...range });
    }
  }
  return { activities, excluded, unresolved: issues.length, issues, version };
}

export function resolveVersionEnd(activity: Activity, version: VersionWindow | undefined, versions: VersionWindow[]): Activity {
  if (activity.timeInfo?.endCondition !== "version_end" || activity.timeInfo.kind === "milestone" || !version ||
      (activity.timeInfo.version && activity.timeInfo.version !== version.name) ||
      (activity.endTime && !activity.timeInfo.endBasis)) return activity;
  const supplyEnd = version.supplyEnd;
  if (supplyEnd && supplyEnd > version.startTime && (!activity.startTime || supplyEnd > activity.startTime)) {
    return { ...activity, endTime: supplyEnd, timeInfo: { ...activity.timeInfo, endBasis: "stamina_supply" } };
  }
  const next = versions.filter((item) => item.name !== version.name && item.maintenanceStart > version.startTime)
    .sort((a, b) => a.maintenanceStart.localeCompare(b.maintenanceStart))[0];
  return next && (!activity.startTime || next.maintenanceStart > activity.startTime)
    ? { ...activity, endTime: next.maintenanceStart, timeInfo: { ...activity.timeInfo, endBasis: "maintenance" } } : activity;
}
