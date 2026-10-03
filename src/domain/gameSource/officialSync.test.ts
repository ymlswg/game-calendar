import { describe, expect, it } from "vitest";
import { activityEvent, parseActivities, parseNewsIndex, shouldImport, shouldFilterImported } from "./officialSync";

const news = { cid: "2819", title: "[活动预告]「逐影集趣」限时活动即将开启", displayTime: Date.parse("2026-09-15T12:00:00+08:00") / 1000 };
describe("official news", () => {
  it("uses the concise uncertainty note for inferred or unpublished ends, not explicit dates or milestones", () => {
    const make = (timeInfo: import("../event/event.types").EventTimeInfo | undefined, endTime?: string) => activityEvent({ title: "活动", startTime: "2026-10-01T12:00:00+08:00", estimatedStart: false, endTime, timeInfo }, { id: "ef", name: "终末地", color: "#ada6ec", autoSync: true, provider: "endfield" }, "https://endfield.hypergryph.com/news/2653", "now");
    for (const basis of ["stamina_supply", "maintenance"] as const) expect(make({ kind: "open", endBasis: basis }, "2026-10-15T04:00:00+08:00").note).toContain("未公布准确结束日期，以游戏内为准");
    expect(make({ kind: "open" }).note).toContain("未公布准确结束日期，以游戏内为准");
    expect(make({ kind: "milestone" }).note).not.toContain("未公布");
    expect(make(undefined, "2026-10-15T04:00:00+08:00").note).not.toContain("未公布");
  });
  it("decodes JSON flight records without evaluating scripts", () => {
    const payload = `7:${JSON.stringify({ items: [news, news] })}\n`;
    expect(parseNewsIndex(`<script>self.__next_f.push(${JSON.stringify([1, payload])})</script>`)).toEqual([news]);
    expect(parseNewsIndex("<script>alert('bad')</script>")).toEqual([]);
  });
  it("uses stage dates, not reward or shop windows", () => {
    const text = "一、「逐影集趣」限时活动开启\n关卡开放时间：\n09月20日 16:00 - 09月30日 03:59\n【逐影之礼】开放时间：\n09月20日 16:00 - 10月03日 03:59\n二、组合包限时上架\n活动时间：\n09月20日 16:00 - 10月04日 03:59";
    expect(parseActivities(text, news).activities).toEqual([{ title: "逐影集趣", startTime: "2026-09-20T16:00:00+08:00", endTime: "2026-09-30T03:59:00+08:00", estimatedStart: false }]);
  });
  it("handles Endfield explicit ranges and refuses unknown version end dates", () => {
    const result = parseActivities("4.「集成援助·泡泡出击」集成生产活动\n· 活动时间：2026/09/16 12:00 - 2026/09/30 16:00（服务器时间）\n· 物资兑换处开放时间：2026/09/16 12:00 - 2026/10/07 04:00\n6.「我们的大菲林！来袭！」馈赠活动\n· 活动时间：2026/09/24 12:00（服务器时间） - 版本更新维护前", news);
    expect(result.activities).toHaveLength(0);
    expect(result.excluded[0].endTime).toBe("2026-09-30T16:00:00+08:00");
    expect(result.unresolved).toBe(0);
  });
  it("marks version starts inferred from scheduled maintenance", () => {
    const result = parseActivities("■ 更新维护时间\n2026/09/02 06:00 - 2026/09/02 12:00（UTC+8）\n2.「雪降深林」引入活动\n· 活动时间：「雪凇幽梦」版本更新后 - 2026/09/30 12:00", news);
    expect(result.activities[0]).toMatchObject({ title: "雪降深林", estimatedStart: true, startTime: "2026-09-02T12:00:00+08:00" });
  });
  it("handles year rollover and rejects impossible dates", () => {
    expect(parseActivities("一、「跨年」主题活动\n活动时间：12月29日 16:00 - 01月05日 03:59", news).activities[0].endTime).toBe("2027-01-05T03:59:00+08:00");
    expect(parseActivities("活动时间：02月30日 16:00 - 03月05日 03:59", news).activities).toEqual([]);
  });
  it("filters small imports without deleting manual corrections and adds explicit version milestones", () => {
    const parsed = parseActivities("■ 更新维护时间\n2026/09/23 06:00 - 2026/09/23 12:00\n2.「理智补给」活动\n活动时间：2026/09/23 12:00 - 2026/09/30 04:00\n3.「中秋」签到活动\n活动时间：2026/09/23 12:00 - 2026/09/30 04:00", { ...news, title: "「雪凇幽梦」版本更新说明" });
    expect(parsed.activities).toHaveLength(1);
    expect(parsed.activities[0].timeInfo?.kind).toBe("milestone");
    expect(parsed.activities[0].endTime).toBeUndefined();
    expect(parsed.excluded).toHaveLength(2);
    const preset = { id: "ef", provider: "endfield" as const, name: "终末地", color: "#ada6ec", autoSync: true };
    const url = "https://endfield.hypergryph.com/news/2653";
    const small = activityEvent(parsed.excluded[0], preset, url, "now");
    expect(shouldFilterImported(small, url, parsed, preset)).toBe(true);
    expect(shouldFilterImported({ ...small, sourceType: "manual" }, url, parsed, preset)).toBe(false);
    expect(shouldFilterImported({ ...small, syncStatus: "manual_override" }, url, parsed, preset)).toBe(false);
    expect(shouldFilterImported(small, url, { activities: [], excluded: [], unresolved: 1 }, preset)).toBe(false);
  });
  it("is idempotent and preserves deletions and manual corrections", () => {
    const next = activityEvent({ title: "逐影集趣", startTime: "2026-09-20T16:00:00+08:00", endTime: "2026-09-30T03:59:00+08:00", estimatedStart: false }, { id: "ak", provider: "arknights", name: "明日方舟", color: "#e9cc78", autoSync: true }, "https://ak.hypergryph.com/news/2819", "2026-09-22T00:00:00Z");
    expect(shouldImport(undefined, next)).toBe(true);
    expect(shouldImport(next, { ...next, updatedAt: "later" })).toBe(false);
    expect(shouldImport({ ...next, deletedAt: "today" }, next)).toBe(false);
    expect(shouldImport({ ...next, syncStatus: "manual_override" }, next)).toBe(false);
    expect(shouldImport(next, { ...next, endTime: "2026-10-01T03:59:00+08:00" })).toBe(true);
  });
});
