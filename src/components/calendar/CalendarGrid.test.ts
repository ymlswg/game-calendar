import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CalendarEvent } from "../../domain/event/event.types";
import { addDays, dateKey } from "../../utils/date";
import { getWeekEventSegments } from "./CalendarGrid";
import { EventBar } from "./EventBar";

const start = new Date(2026, 9, 20);
const event: CalendarEvent = {
  id: "event", title: "昨日海", category: "game", sourceType: "game_source", allDay: false,
  startTime: "2026-10-10T12:00:00+08:00", endTime: "2026-10-23T03:59:00+08:00", createdAt: "", updatedAt: ""
};
const segments = (item: Partial<CalendarEvent> = {}, week = start) => getWeekEventSegments([{ ...event, ...item }], week, addDays(week, 6)).segments;

it("ends a 03:59 deadline about one sixth into its day, not at the day end", () => {
  const bar = segments()[0];
  expect(bar.startOffset).toBe(0);
  expect(bar.endOffset).toBeCloseTo(3 + 239 / 1440);
  expect(parseFloat(bar.width)).toBeCloseTo((3 + 239 / 1440) / 7 * 100);
  expect(bar.continuesAfter).toBe(false);
});

it("places timed starts proportionally and keeps civil day coordinates", () => {
  const bar = segments({ startTime: "2026-10-20T16:00:00+08:00", endTime: "2026-10-21T04:00:00+08:00" })[0];
  expect(bar.startOffset).toBeCloseTo(2 / 3);
  expect(bar.dayFraction).toBeCloseTo(2 / 3);
  expect(bar.spanDays).toBeCloseTo(0.5);
  expect(dateKey(bar.startDate)).toBe("2026-10-20");
});

it("does not draw a ghost day or a ghost week when an event ends at midnight", () => {
  expect(segments({ endTime: "2026-10-20T00:00:00+08:00" })).toEqual([]);
  const next = addDays(start, 7);
  const item = { endTime: "2026-10-27T00:00:00+08:00" };
  expect(segments(item)[0]).toMatchObject({ spanDays: 7, continuesAfter: false });
  expect(segments(item, next)).toEqual([]);
});

it("keeps all-day and legacy date-only ends inclusive", () => {
  expect(segments({ allDay: true })[0]).toMatchObject({ spanDays: 4 });
  expect(segments({ startTime: "2026-10-20", endTime: "2026-10-23" })[0]).toMatchObject({ spanDays: 4 });
});

it("retains point/open-day markers and displays only the event title in the tooltip", () => {
  for (const timeInfo of [{ kind: "milestone" as const }, { kind: "open" as const }]) {
    const bar = segments({ startTime: "2026-10-23T16:00:00+08:00", endTime: undefined, timeInfo })[0];
    expect(bar).toMatchObject({ startOffset: 3, spanDays: 1, dayFraction: 0 });
    const html = renderToStaticMarkup(createElement(EventBar, { ...bar, showLabel: true, onInspectDate() {} }));
    expect(html).toContain('title="昨日海"');
    expect(html).not.toMatch(/不表示持续时间|仅标开始日/);
  }
});

it("clips both ends correctly across weeks and year boundaries", () => {
  const week = new Date(2026, 11, 29);
  const bar = segments({ startTime: "2026-12-30T12:00:00", endTime: "2027-01-05T04:00:00" }, week)[0];
  expect(bar).toMatchObject({ startOffset: 1.5, endOffset: 7, continuesAfter: true });
  expect(segments({ startTime: "2026-12-30T12:00:00", endTime: "2027-01-05T04:00:00" }, addDays(week, 7))[0].spanDays).toBeCloseTo(1 / 6);
});

it("rejects inverted/empty/invalid ranges without corrupting the calendar layout", () => {
  expect(segments({ startTime: "bad" })).toEqual([]);
  expect(segments({ endTime: "bad" })).toEqual([]);
  expect(segments({ startTime: event.endTime })).toEqual([]);
  expect(segments({ startTime: "2026-10-24T10:00:00" })).toEqual([]);
});
