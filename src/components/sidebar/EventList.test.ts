import { describe, expect, it } from "vitest";
import { CalendarEvent } from "../../domain/event/event.types";
import { EventList, getActiveEvents } from "./EventList";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { formatEventNote, uncertainEndNote } from "../../domain/event/event.note";

const base: Omit<CalendarEvent, "id" | "title" | "startTime"> = {
  category: "work",
  allDay: true,
  sourceType: "manual",
  createdAt: "2026-07-01T00:00:00",
  updatedAt: "2026-07-01T00:00:00"
};

describe("getActiveEvents", () => {
  it("shows only activity titles and simplifies cached generated notes without altering user notes", () => {
    const event: CalendarEvent = { ...base, id: "inferred", title: "融合山国团", category: "game", gameName: "终末地", sourceType: "game_source",
      startTime: "2026-10-01T12:00:00+08:00", endTime: "2026-10-15T04:00:00+08:00", timeInfo: { kind: "open", endBasis: "stamina_supply" },
      note: "国服 · UTC+8；截止按本版本最后一期理智补给结束边界推定；活动自身明确截止时间优先。；自定义备注" };
    const html = renderToStaticMarkup(createElement(EventList, { now: new Date("2026-10-03T12:00:00+08:00"), events: [event], onAdd() {}, onEdit() {}, onDelete() {} }));
    expect(html).toContain("<strong>融合山国团</strong>");
    expect(html).toContain(uncertainEndNote);
    expect(html).toContain("自定义备注");
    expect(html).not.toContain(" · 官网");
    expect(html).not.toContain("截止按");
    expect(formatEventNote({ ...event, sourceType: "manual" })).toBe(event.note);
    expect(formatEventNote({ ...event, note: "仅用户自定义备注" })).toBe("仅用户自定义备注");
    expect(formatEventNote({ ...event, note: "国服 · UTC+8；开始时间按预计维护结束时间，实际开服可能调整。；我的提醒" })).toBe("预计开服时间；我的提醒");
    expect(formatEventNote({ ...event, note: "国服 · UTC+8；官网尚未给出可确认的开始时刻，不绘制推测日期。；我的提醒" })).toBe("我的提醒");
    expect(formatEventNote({ ...event, note: "国服 · UTC+8" })).toBe("");
  });
  it("groups games in preset order before sorting by end time", () => {
    const event = (id: string, gameName: string, endTime: string): CalendarEvent => ({
      ...base, id, title: id, category: "game", gameName, startTime: "2026-09-01T00:00:00", endTime
    });
    const events = [
      event("ak-late", "明日方舟", "2026-09-30T03:59:00"),
      event("ef-early", "终末地", "2026-09-24T04:00:00"),
      event("ak-early", "明日方舟", "2026-09-25T03:59:00")
    ];
    const now = new Date("2026-09-22T12:00:00");
    expect(getActiveEvents(events, undefined, now).map((event) => event.id)).toEqual(["ak-early", "ak-late", "ef-early"]);
    expect(getActiveEvents(events, ["终末地", "明日方舟"], now).map((event) => event.id)).toEqual(["ef-early", "ak-early", "ak-late"]);
  });
  it("hides past and deleted events without changing stored data", () => {
    const events: CalendarEvent[] = [
      { ...base, id: "future-end", title: "跨日事项", startTime: "2026-07-17T00:00:00", endTime: "2026-07-20T23:59:59" },
      { ...base, id: "expired", title: "已结束", startTime: "2026-07-01T00:00:00", endTime: "2026-07-17T23:59:59" },
      { ...base, id: "today-end", title: "今天结束", startTime: "2026-07-10T00:00:00", endTime: "2026-07-18T18:00:00" },
      { ...base, id: "single", title: "单日事项", startTime: "2026-07-18T09:00:00", allDay: false },
      { ...base, id: "deleted", title: "已删除", startTime: "2026-07-16T00:00:00", deletedAt: "2026-07-18T10:00:00" }
    ];

    expect(getActiveEvents(events, undefined, new Date("2026-07-18T08:00:00")).map((event) => event.id)).toEqual([
      "single",
      "today-end",
      "future-end"
    ]);
  });
});
