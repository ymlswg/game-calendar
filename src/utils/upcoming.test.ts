import { expect, it } from "vitest";
import { dateKey, formatCalendarRange, getUpcomingWeeks } from "./date";
import { formatCountdown, isUpcomingEvent, isEndingSoon } from "../domain/event/event.time";
import { getWeekEventSegments } from "../components/calendar/CalendarGrid";
import { CalendarEvent } from "../domain/event/event.types";
import { getActiveEvents } from "../domain/event/event.order";

const event: CalendarEvent = { id: "test", title: "活动", category: "game", sourceType: "manual", allDay: false,
  startTime: "2026-09-20T12:00:00+08:00", endTime: "2026-09-25T14:00:00+08:00", createdAt: "", updatedAt: "" };

it("always starts at today, including cross-year and leap-day windows", () => {
  for (const start of [new Date(2026, 8, 22), new Date(2026, 11, 29), new Date(2028, 1, 28)]) {
    const days = getUpcomingWeeks(start).flat();
    expect(days).toHaveLength(42);
    expect(dateKey(days[0])).toBe(dateKey(start));
    expect(new Set(days.map(dateKey)).size).toBe(42);
  }
  expect(dateKey(getUpcomingWeeks(new Date(2028, 1, 28))[0][1])).toBe("2028-02-29");
});

it("shows years when browsing distant or cross-year pages", () => {
  expect(formatCalendarRange(new Date(2028, 8, 30))).toBe("2028年9月30日 — 11月10日");
  expect(formatCalendarRange(new Date(2027, 11, 20))).toBe("2027年12月20日 — 2028年1月30日");
  const leapPage = getUpcomingWeeks(new Date(2028, 1, 28)).flat().map(dateKey);
  expect(leapPage.slice(0, 3)).toEqual(["2028-02-28", "2028-02-29", "2028-03-01"]);
});

it("highlights only definite deadlines below 48h, not starts or unknown ends", () => {
  const end = new Date(event.endTime!).getTime();
  expect(isEndingSoon(event, new Date(end - 48 * 3600000))).toBe(false);
  expect(isEndingSoon(event, new Date(end - 48 * 3600000 + 1))).toBe(true);
  expect(isEndingSoon(event, new Date(end - 10 * 3600000))).toBe(true);
  expect(isEndingSoon(event, new Date(end))).toBe(false);
  const future = { ...event, startTime: new Date(end - 3600000).toISOString() };
  expect(isEndingSoon(future, new Date(end - 2 * 3600000))).toBe(false);
  expect(isEndingSoon({ ...event, endTime: undefined, timeInfo: { kind: "open" } }, new Date(end - 1))).toBe(false);
});

it("keeps open activities and represents milestones without a fabricated duration", () => {
  const now = new Date("2026-09-29T12:00:00+08:00");
  const open = { ...event, endTime: undefined, timeInfo: { kind: "open" as const, endCondition: "version_end" } };
  expect(isUpcomingEvent(open, now)).toBe(true);
  expect(formatCountdown(open, now)).toBe("至本版本结束");
  const milestone = { ...open, sourceType: "game_source" as const, startTime: "2026-09-29T10:00:00+08:00", timeInfo: { kind: "milestone" as const } };
  expect(formatCountdown(milestone, now)).toBe("今日更新");
  expect(isEndingSoon(milestone, now)).toBe(false);
  expect(isUpcomingEvent(milestone, new Date(2026, 8, 29, 23, 59, 59))).toBe(true);
  expect(isUpcomingEvent(milestone, new Date(2026, 8, 30))).toBe(false);
  const pending = { ...open, startTime: "", timeInfo: { kind: "unscheduled" as const } };
  expect(formatCountdown(pending, now)).toBe("日期待公布");
  expect(getWeekEventSegments([pending], now, new Date("2026-10-05T12:00:00+08:00")).segments).toEqual([]);
  expect(getWeekEventSegments([open], now, new Date("2026-10-05T12:00:00+08:00")).segments).toEqual([]);
  const futureOpen = { ...open, startTime: "2026-10-01T12:00:00+08:00" };
  expect(getWeekEventSegments([futureOpen], now, new Date("2026-10-05T12:00:00+08:00")).segments[0]).toMatchObject({ spanDays: 1, continuesAfter: false });
});

it("clips an ongoing bar at today and labels each following row", () => {
  const weeks = getUpcomingWeeks(new Date(2026, 8, 22));
  const long = { ...event, endTime: "2026-10-05T14:00:00+08:00" };
  const first = getWeekEventSegments([long], weeks[0][0], weeks[0][6]).segments[0];
  const second = getWeekEventSegments([long], weeks[1][0], weeks[1][6]).segments[0];
  expect(first).toMatchObject({ startOffset: 0, spanDays: 7, continuesBefore: true, continuesAfter: true });
  expect(second).toMatchObject({ startOffset: 0, continuesBefore: true, continuesAfter: false });
  expect(second.spanDays).toBeCloseTo(6 + 14 / 24);
});

it("keeps the sidebar game/time order on every week instead of repacking by start date", () => {
  const events: CalendarEvent[] = [
    { ...event, id: "ef-early", gameName: "终末地", startTime: "2026-09-01T12:00:00+08:00", endTime: "2026-10-01T12:00:00+08:00" },
    { ...event, id: "ak-late", gameName: "明日方舟", startTime: "2026-09-29T16:00:00+08:00", endTime: "2026-10-20T03:59:00+08:00" },
    { ...event, id: "ak-early", gameName: "明日方舟", startTime: "2026-09-28T12:00:00+08:00", endTime: "2026-09-30T03:59:00+08:00" },
    { ...event, id: "ef-future", gameName: "终末地", startTime: "2026-10-04T12:00:00+08:00", endTime: "2026-10-15T04:00:00+08:00" }
  ];
  const now = new Date(2026, 8, 29);
  for (const gameOrder of [["明日方舟", "终末地"], ["终末地", "明日方舟"]]) {
    const sorted = getActiveEvents(events, gameOrder, now);
    const weeks = getUpcomingWeeks(now);
    for (const week of weeks) {
      const { segments, laneCount } = getWeekEventSegments(sorted, week[0], week[6]);
      expect(segments.map(segment => segment.event.id)).toEqual(sorted.filter(item => segments.some(segment => segment.event.id === item.id)).map(item => item.id));
      expect(segments.map(segment => segment.lane)).toEqual(segments.map((_, index) => index));
      expect(laneCount).toBe(segments.length);
    }
    if (gameOrder[0] === "明日方舟") expect(sorted.map(item => item.id).slice(0, 2)).toEqual(["ak-early", "ak-late"]);
  }
  expect(events.map(item => item.id)).toEqual(["ef-early", "ak-late", "ak-early", "ef-future"]);
});

it("draws 影拓丰碑 only on its opening day even when old data has an end date", () => {
  const milestone: CalendarEvent = { ...event, title: "影拓丰碑 · 幽影刻形", startTime: "2026-10-05T12:00:00+08:00", endTime: "2026-10-20T04:00:00+08:00", timeInfo: { kind: "milestone" } };
  const segments = getUpcomingWeeks(new Date(2026, 8, 29)).flatMap(week => getWeekEventSegments([milestone], week[0], week[6]).segments);
  expect(segments).toHaveLength(1);
  expect(segments[0]).toMatchObject({ spanDays: 1, startOffset: 6, continuesBefore: false, continuesAfter: false });
});

it("counts down to start or end and hides expired, not today's all-day events", () => {
  expect(formatCountdown(event, new Date("2026-09-25T04:00:00+08:00"))).toBe("剩余10小时");
  expect(formatCountdown(event, new Date("2026-09-24T14:00:00+08:00"))).toBe("剩余1天");
  expect(formatCountdown(event, new Date("2026-09-22T12:00:00+08:00"))).toBe("剩余3天2小时");
  expect(formatCountdown(event, new Date("2026-09-19T10:00:00+08:00"))).toBe("距开始1天2小时");
  expect(formatCountdown(event, new Date("2026-09-25T13:30:00+08:00"))).toBe("剩余不足1小时");
  expect(isUpcomingEvent(event, new Date(event.endTime!))).toBe(false);
  expect(isUpcomingEvent({ ...event, allDay: true, startTime: "2026-09-22T00:00:00", endTime: undefined }, new Date("2026-09-22T23:59:00"))).toBe(true);
  expect(isUpcomingEvent({ ...event, syncStatus: "filtered" }, new Date("2026-09-22"))).toBe(false);
});

it("shows the inferred supply deadline, finite bars, and no activity after that boundary", () => {
  const inferred: CalendarEvent = { ...event, endTime: "2026-10-15T04:00:00+08:00", timeInfo: { kind: "open", endCondition: "version_end", endBasis: "stamina_supply" } };
  expect(formatCountdown(inferred, new Date("2026-09-29T22:00:00+08:00"))).toBe("预计剩余15天6小时");
  expect(isEndingSoon(inferred, new Date("2026-10-14T12:00:00+08:00"))).toBe(true);
  expect(isUpcomingEvent(inferred, new Date(inferred.endTime!))).toBe(false);
  const weeks = getUpcomingWeeks(new Date(2026, 8, 29));
  expect(getWeekEventSegments([inferred], weeks[2][0], weeks[2][6]).segments[0].spanDays).toBeCloseTo(2 + 4 / 24);
  expect(getWeekEventSegments([inferred], weeks[3][0], weeks[3][6]).segments).toEqual([]);
});
