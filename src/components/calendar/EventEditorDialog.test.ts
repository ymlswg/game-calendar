import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { createFormState, EventEditorDialog } from "./EventEditorDialog";
import { CalendarEvent } from "../../domain/event/event.types";
import { eventEnd, formatCountdown, isEndingSoon, isUpcomingEvent } from "../../domain/event/event.time";
import { getUpcomingWeeks } from "../../utils/date";
import { getWeekEventSegments } from "./CalendarGrid";

const today = new Date(2026, 9, 13);
const point: CalendarEvent = { id: "point", title: "版本更新", category: "game", startTime: "2026-10-18T16:00:00", allDay: false, sourceType: "manual", timeInfo: { kind: "milestone" }, createdAt: "", updatedAt: "" };
const markup = (initial?: Partial<CalendarEvent>) => renderToStaticMarkup(createElement(EventEditorDialog, {
  open: true, selectedDate: today, initial, gamePresets: [{ id: "wu", name: "鸣潮", color: "#68c7c2", autoSync: false }],
  onClose() {}, async onSave() {}, async onRemoveGamePreset() {}
}));

it("defaults to a date-only point with no required end fields", () => {
  expect(createFormState(today)).toMatchObject({ timeMode: "point", allDay: true, startDate: "2026-10-13", endDate: "", accentColor: "#68c7c2" });
  const html = markup();
  expect(html).toContain("时间点");
  expect(html).toContain("<span>日期</span>");
  expect(html).not.toContain("结束日期");
  expect(html).not.toContain("结束时间");
});

it("recognizes existing ranges, unknown-end official activities and stale milestone ends", () => {
  expect(createFormState(today, { ...point, timeInfo: undefined, endTime: "2026-10-20T04:00:00" }).timeMode).toBe("range");
  expect(createFormState(today, { ...point, timeInfo: { kind: "open" } }).timeMode).toBe("range");
  expect(createFormState(today, { ...point, endTime: "2026-10-20T04:00:00" }).timeMode).toBe("point");
  expect(markup({ ...point, timeInfo: undefined, endTime: "2026-10-20T04:00:00" })).toContain("结束日期");
});

it("keeps a point visible on its date but never makes a duration or deadline warning", () => {
  expect(formatCountdown(point, new Date(2026, 9, 13, 16))).toBe("距开始5天");
  expect(formatCountdown(point, new Date(2026, 9, 18, 17))).toBe("今日事项");
  expect(isEndingSoon(point, new Date(2026, 9, 18, 17))).toBe(false);
  expect(eventEnd(point)).toBe(new Date(2026, 9, 19).getTime());
  expect(isUpcomingEvent(point, new Date(2026, 9, 19))).toBe(false);
  const segments = getUpcomingWeeks(today).flatMap(week => getWeekEventSegments([point], week[0], week[6]).segments);
  expect(segments).toHaveLength(1);
  expect(segments[0]).toMatchObject({ spanDays: 1, continuesBefore: false, continuesAfter: false });
});

it("offers removal for a selected saved preset, not arbitrary custom names", () => {
  expect(markup({ ...point, gameName: "鸣潮" })).toContain("移除游戏");
  expect(markup({ ...point, gameName: "自填游戏" })).not.toContain("移除游戏");
});
