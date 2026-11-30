import { expect, it } from "vitest";
import { remainingEventTimes } from "./remainingTime";
import { createFormState } from "../../components/calendar/EventEditorDialog";
import { CalendarEvent } from "./event.types";
import { formatCountdown, isEndingSoon } from "./event.time";

it("turns remaining days and hours into a fixed deadline across months and years", () => {
  const now = new Date(2026, 11, 31, 23, 30);
  const times = remainingEventTimes("1", "2", now);
  expect(new Date(times.endTime).getTime() - new Date(times.startTime).getTime()).toBe(26 * 3600000);
  expect(new Date(times.endTime)).toEqual(new Date(2027, 0, 2, 1, 30));
  const event: CalendarEvent = { ...times, id: "remaining", title: "截止", category: "game", allDay: false, sourceType: "manual", createdAt: "", updatedAt: "" };
  expect(formatCountdown(event, now)).toBe("剩余1天2小时");
  expect(isEndingSoon(event, now)).toBe(true);
  // Opening an existing countdown edits the saved dates, never restarts it.
  const form = createFormState(new Date(2027, 0, 1), event);
  expect(form).toMatchObject({ timeMode: "range", endDate: "2027-01-02", endTime: "01:30", allDay: false });
});

it.each([["", "1"], ["0", "0"], ["-1", "2"], ["1.5", "0"], ["1", "24"], ["a", "2"], ["99999999999999999999", "0"]])("rejects invalid remaining time %s days %s hours", (days, hours) => {
  expect(() => remainingEventTimes(days, hours)).toThrow();
});

it("supports only hours or only days", () => {
  const now = new Date(2026, 10, 3, 20);
  expect(new Date(remainingEventTimes("0", "5", now).endTime)).toEqual(new Date(2026, 10, 4, 1));
  expect(new Date(remainingEventTimes("5", "0", now).endTime)).toEqual(new Date(2026, 10, 8, 20));
});
