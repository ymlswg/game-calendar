import { expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GameGroupHeading } from "../../components/sidebar/GameGroupHeading";
import { buildEventGroups } from "../../components/sidebar/EventList";
import { activityLabel, gameDay, parseLaunchArgs } from "./gameActivity";
import { defaultWidgetSettings } from "./settings.service";

const game = { ...defaultWidgetSettings.gamePresets.find(game => game.provider === "arknights")!, desktop: {
  monitorEnabled: true, monitorPath: "C:\\Games\\MuMuPlayer.exe",
  game: { path: "C:\\Games\\MuMuPlayer.exe", args: [] }, assistant: { path: "", args: [] }
} };
it("separates running, previously detected, unknown, disabled and stale daily state", () => {
  const result = { state: "seen" as const, checkedDate: "2026-09-30", message: "" };
  expect(activityLabel(game, result, "2026-09-30", true)).toBe("今日已启动");
  expect(activityLabel(game, result, "2026-10-01", true)).toBe("检测中");
  expect(activityLabel(game, { ...result, state: "running" }, "2026-09-30", true)).toBe("运行中");
  expect(activityLabel(game, { ...result, state: "not_seen" }, "2026-09-30", true)).toBe("今日未启动");
  expect(activityLabel(game, { ...result, state: "error" }, "2026-09-30", true)).toBe("检测异常");
  expect(activityLabel(game, result, "2026-09-30", false)).toBe("桌面版检测");
  expect(activityLabel({ ...game, desktop: undefined }, result, "2026-09-30", true)).toBe("未开启检测");
});
it("uses UTC+8 server reset rather than midnight or the computer timezone", () => {
  expect(gameDay(new Date("2026-10-03T00:30:00+08:00"))).toBe("2026-10-02");
  expect(gameDay(new Date("2026-10-03T03:59:59+08:00"))).toBe("2026-10-02");
  expect(gameDay(new Date("2026-10-03T04:00:00+08:00"))).toBe("2026-10-03");
  expect(gameDay(new Date("2026-10-02T20:00:00Z"))).toBe("2026-10-03");
  expect(gameDay(new Date("2026-01-01T03:00:00+08:00"))).toBe("2025-12-31");
  expect(gameDay(new Date("2026-10-03T04:30:00+08:00"), 5)).toBe("2026-10-02");
});
it("accepts a native-only monitor without requiring MuMu", () => {
  const nativeOnly = { ...game, desktop: { ...game.desktop, monitorPath: "", nativeMonitorPath: "C:\\Games\\Arknights.exe" } };
  expect(activityLabel(nativeOnly, { state: "seen", checkedDate: "2026-10-03", message: "" }, "2026-10-03", true)).toBe("今日已启动");
  expect(activityLabel({ ...nativeOnly, desktop: { ...nativeOnly.desktop, nativeMonitorPath: "" } }, undefined, "2026-10-03", true)).toBe("待配置");
});
it("keeps detection visible without a launch path, including days with no activities", () => {
  const monitorOnly = { ...game, desktop: { ...game.desktop, game: { path: "", args: [] } } };
  vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
  try {
    const html = renderToStaticMarkup(createElement(GameGroupHeading, { name: game.name, game: monitorOnly,
      now: new Date("2026-10-03T12:00:00+08:00"), activity: { state: "seen", checkedDate: "2026-10-03", message: "" } }));
    expect(html).toContain("今日已启动");
    expect(html).not.toContain("未配置");
    expect(html).toContain(`配置 ${game.name} 启动路径`);
    expect(buildEventGroups([], [monitorOnly], true)).toHaveLength(1);
    expect(buildEventGroups([], [monitorOnly], false)).toHaveLength(0);
  } finally { vi.unstubAllGlobals(); }
});
it("preserves each launch argument and rejects non-string arrays", () => {
  expect(parseLaunchArgs('["--profile", "名字 有空格", "& literal"]')).toEqual(["--profile", "名字 有空格", "& literal"]);
  expect(parseLaunchArgs("")).toEqual([]);
  for (const value of ['{"cmd":"x"}', '[1]', '[null]', '["\\u0000"]', '--run']) expect(() => parseLaunchArgs(value)).toThrow();
});
it("ships without personal paths or monitoring enabled", () => {
  expect(defaultWidgetSettings.gamePresets.every(game => !game.desktop)).toBe(true);
});
