import { describe, expect, it } from "vitest";
import { parseActivities, resolveVersionEnd } from "./officialParser";
import { historyFixtures } from "./official-history.fixtures";
import { activityEvent, shouldImport, shouldFilterImported } from "./officialSync";

describe("official history regression", () => {
  for (const fixture of historyFixtures) it(`${fixture.name} — ${fixture.url}`, () => {
    const parsed = parseActivities(fixture.text, { cid: fixture.url.split("/").pop()!, title: fixture.title, displayTime: Date.parse(fixture.published) / 1000 });
    const activity = parsed.activities.find((item) => item.title === fixture.name);
    expect(activity).toBeDefined();
    expect(activity?.startTime).toBe(fixture.start);
    expect(activity?.endTime).toBe(fixture.end);
    expect(parsed.issues).toEqual([]);
  });
});
it("imports Endfield gameplay events and separate season opening days, not supply/sign-in/gifts", () => {
  const text = '■ 更新维护时间\n2026/09/02 06:00 - 2026/09/02 12:00\n1.「集成援助·泡泡出击」集成生产活动\n活动时间：2026/09/16 12:00 - 2026/09/30 16:00\n物资兑换处开放时间：2026/09/16 12:00 - 2026/10/07 04:00\n2.「跑者运动会」趣味活动\n活动时间：2026/10/01 12:00 - 版本更新维护前\n3.「理智补给」限时活动\n活动时间：2026/10/08 04:00 - 2026/10/15 04:00\n4.「领奖」馈赠活动\n活动时间：2026/10/01 12:00 - 版本更新维护前\n5.「跑者补给站」活动\n活动时间：2026/10/01 12:00 - 版本更新维护前\n活动说明：累计完成7日签到可领取奖励\n1.「战争回响」常驻挑战玩法更新\n○「虚像赛季」\n赛季更新：「雪凇幽梦」版本更新后 - 2026/09/24 11:59\n○「错视赛季」\n赛季更新：2026/09/24 12:00 - 版本更新维护前\n2.「影拓丰碑」挑战玩法更新，开放「幽影刻形」系列关卡\n开放时间：2026/10/05 12:00';
  const result = parseActivities(text, { ...news, title: '「雪凇幽梦」版本更新说明' }, 'endfield');
  expect(result.issues).toEqual([]);
  expect(result.activities.find(a => a.title === '集成援助·泡泡出击')?.endTime).toBe('2026-09-30T16:00:00+08:00');
  expect(result.activities.find(a => a.title === '跑者运动会')?.startTime).toBe('2026-10-01T12:00:00+08:00');
  expect(result.activities.filter(a => /理智补给|领奖|跑者补给站/.test(a.title))).toEqual([]);
  for (const title of ['战争回响 · 虚像赛季', '战争回响 · 错视赛季', '影拓丰碑 · 幽影刻形']) {
    expect(result.activities.find(a => a.title === title)).toMatchObject({ timeInfo: { kind: 'milestone' }, endTime: undefined });
  }
});
const news = { cid: "1", title: "「测试版本」版本更新说明", displayTime: Date.parse("2026-09-01") / 1000 };
it("keeps unknown major dates, and distinguishes formatting errors from relative deadlines", () => {
  const result = parseActivities("1.「远征」主题活动\n活动时间：待公布\n2.「主线新章」主线开放\n开放时间：2026年10月01日12:00\n3.「有误」主题活动\n活动时间：09月30日 12:00 - 09月31日 04:00", news);
  expect(result.activities[0]).toMatchObject({ startTime: "", timeInfo: { kind: "unscheduled" } });
  expect(result.activities[1]).toMatchObject({ startTime: "2026-10-01T12:00:00+08:00", timeInfo: { kind: "milestone" } });
  expect(result.issues).toHaveLength(1);
  expect(result.issues[0].title).toBe("有误");
});
it("only resolves a relative end from a different, later official version maintenance START", () => {
  const old = { name: "旧版本", maintenanceStart: "2026-09-02T06:00:00+08:00", startTime: "2026-09-02T12:00:00+08:00" };
  const next = { name: "新版本", maintenanceStart: "2026-10-14T06:00:00+08:00", startTime: "2026-10-14T12:00:00+08:00" };
  const activity = { title: "活动", startTime: old.startTime, estimatedStart: false, timeInfo: { kind: "open" as const, endCondition: "version_end" } };
  expect(resolveVersionEnd(activity, old, [old]).endTime).toBeUndefined();
  expect(resolveVersionEnd(activity, old, [next, old]).endTime).toBe(next.maintenanceStart);
});
it("does not re-import Rust JSON with reordered metadata keys or null optional fields", () => {
  const next = activityEvent({ title: "活动", startTime: "2026-09-29T12:00:00+08:00", estimatedStart: false,
    timeInfo: { kind: "open", endCondition: "version_end", version: "版本" } }, { id: "ef", provider: "endfield", name: "终末地", color: "#ada6ec", autoSync: true }, "https://endfield.hypergryph.com/news/1", "now");
  const persisted = JSON.parse(JSON.stringify({ ...next, endTime: null, timeInfo: { endCondition: "version_end", version: "版本", kind: "open" } }));
  expect(shouldImport(persisted, next)).toBe(false);
});
it("keeps a stable pending identity after official dates arrive", () => {
  const preset = { id: "ef", provider: "endfield" as const, name: "终末地", color: "#ada6ec", autoSync: true };
  const url = "https://endfield.hypergryph.com/news/1";
  const activity = { title: "大型活动", startTime: "2026-09-29T12:00:00+08:00", estimatedStart: false, timeInfo: { kind: "open" as const } };
  const stored = { ...activityEvent(activity, preset, url, "now"), id: "official:endfield:大型活动:pending-1" };
  expect(shouldFilterImported(stored, url, { activities: [activity], excluded: [] }, preset)).toBe(false);
});
it("does not claim a complete playable window when one stage could not be parsed", () => {
  const result = parseActivities("一、SideStory「测试」\n活动时间：09月01日 16:00 - 10月01日 03:59\n活动关卡将进行分段式开启：\n◆一开启时间：09月01日 16:00 - 09月20日 03:59\n◆二开启时间：09月10日 16:00 - 09月31日 03:59", news);
  expect(result.activities).toEqual([]);
  expect(result.issues).toHaveLength(1);
});

describe("Endfield final supply boundary", () => {
  const header = "■ 更新维护时间\n2026/09/02 06:00 - 2026/09/02 12:00\n1.「挽弓试炼」挑战活动\n活动时间：2026/09/09 12:00 - 版本更新维护前\n2.「理智补给」限时活动\n活动时间：\n";
  const first = "2026/09/17 04:00 - 2026/09/24 04:00";
  const last = "2026/10/08 04:00 - 2026/10/15 04:00";
  const parse = (rows: string, provider: "arknights" | "endfield" = "endfield") => parseActivities(header + rows, news, provider);

  it.each([`${first}\n${last}`, `${last}\n${first}`, last])("uses the latest valid end, not list order or a required second period: %s", (rows) => {
    const parsed = parse(rows);
    expect(parsed.version?.supplyEnd).toBe("2026-10-15T04:00:00+08:00");
    const activity = parsed.activities.find(item => item.title === "挽弓试炼")!;
    const resolved = resolveVersionEnd(activity, parsed.version, []);
    expect(resolved).toMatchObject({ endTime: "2026-10-15T04:00:00+08:00", timeInfo: { endBasis: "stamina_supply" } });
    expect(parsed.activities.some(item => item.title === "理智补给")).toBe(false);
    expect(resolveVersionEnd(resolved, parsed.version, [])).toEqual(resolved);
  });
  it("does not infer from invalid, earlier, unrelated, or Arknights supply dates", () => {
    expect(parse(`${first}\n2026/10/08 04:00 - 2026/10/32 04:00`).version?.supplyEnd).toBeUndefined();
    expect(parse("2026/08/01 04:00 - 2026/08/08 04:00").version?.supplyEnd).toBeUndefined();
    expect(parse(last, "arknights").version?.supplyEnd).toBeUndefined();
    expect(parseActivities(header.replace("理智补给", "签到补给") + last, news, "endfield").version?.supplyEnd).toBeUndefined();
  });
  it("preserves explicit deadlines and opening milestones; never adds a maintenance offset", () => {
    const parsed = parse(last);
    const activity = parsed.activities.find(item => item.title === "挽弓试炼")!;
    const explicit = { ...activity, endTime: "2026-10-19T04:00:00+08:00" };
    expect(resolveVersionEnd(explicit, parsed.version, [])).toEqual(explicit);
    const next = { name: "下一版", startTime: "2026-10-15T12:00:00+08:00", maintenanceStart: "2026-10-15T06:00:00+08:00" };
    expect(resolveVersionEnd(activity, parsed.version, [next]).endTime).toBe("2026-10-15T04:00:00+08:00");
    const otherVersion = { ...activity, timeInfo: { ...activity.timeInfo!, version: "另一版本" } };
    expect(resolveVersionEnd(otherVersion, parsed.version, [])).toEqual(otherVersion);
    const milestone = parsed.activities.find(item => item.timeInfo?.kind === "milestone")!;
    expect(resolveVersionEnd(milestone, parsed.version, [])).toEqual(milestone);
    expect(resolveVersionEnd({ ...activity, startTime: "2026-10-16T12:00:00+08:00" }, parsed.version, []).endTime).toBeUndefined();
  });
});
