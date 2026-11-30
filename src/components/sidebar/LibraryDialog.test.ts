import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LibraryDialog } from "./LibraryDialog";
import type { LibraryItem } from "../../domain/library/library";

// Render the editor at an explicit busy/idle snapshot without browser storage.
const snapshot = vi.hoisted(() => ({ states: [] as unknown[] }));
vi.mock("react", async importOriginal => {
  const react = await importOriginal<typeof import("react")>();
  return { ...react, useState: (initial: unknown) => snapshot.states.length
    ? [snapshot.states.shift(), () => {}] : react.useState(initial) };
});

it("offers saved custom presets and general material when editing", () => {
  const draft: LibraryItem = { id: "test", title: "攻略", content: "", gameName: "阿斯顿", images: [], createdAt: "", updatedAt: "" };
  snapshot.states = [[], "", null, undefined, draft, undefined, 100, false, false, ""];
  const html = renderToStaticMarkup(createElement(LibraryDialog, { open: true,
    games: [{ id: "custom", name: "阿斯顿", color: "#a7c6df", autoSync: false }], onClose() {} }));
  expect(html).toContain('<option value="">通用资料</option>');
  expect(html).toContain('<option value="阿斯顿" selected="">阿斯顿</option>');
  expect(html).not.toContain("鸣潮");
});

it("can filter just general material without including game-specific items", () => {
  const base = { content: "", images: [], createdAt: "", updatedAt: "" };
  snapshot.states = [[{ ...base, id: "general", title: "通用攻略", gameName: "" }, { ...base, id: "game", title: "游戏攻略", gameName: "阿斯顿" }], "", "", undefined, undefined, undefined, 100, false, false, ""];
  const html = renderToStaticMarkup(createElement(LibraryDialog, { open: true, games: [], onClose() {} }));
  expect(html).toContain("打开资料 通用攻略");
  expect(html).not.toContain("打开资料 游戏攻略");
});

it.each([true, false])("locks every draft mutation only while processing (busy=%s)", busy => {
  const draft: LibraryItem = { id: "test", title: "皮肤", content: "- [ ] 想买", gameName: "",
    images: [{ name: "test.png", dataUrl: "data:image/png;base64,iVBORw0KGgo=" }], createdAt: "", updatedAt: "" };
  // items, query, game, selection, draft, image, zoom, deletion, busy, error
  snapshot.states = [[], "", "", undefined, draft, undefined, 100, false, busy, ""];
  const html = renderToStaticMarkup(createElement(LibraryDialog, { open: true, games: [], onClose() {} }));
  const form = html.match(/<form\b[\s\S]*?<\/form>/)?.[0];
  expect(form).toBeDefined();
  const controls = form!.match(/<(?:input|textarea|select|button)\b[^>]*>/g)!;
  expect(controls).toHaveLength(7);
  for (const control of controls) expect(/\bdisabled=""/.test(control)).toBe(busy);
  expect(form).toContain("想买");
});

it("shows a single detail header and text above full-width images in the viewer", () => {
  const item: LibraryItem = { id: "detail", title: "波形数据", content: "波形长这样", gameName: "", images: [{ name: "chart.jpg", dataUrl: "data:image/jpeg;base64,/9j/" }], createdAt: "", updatedAt: "" };
  snapshot.states = [[item], "", null, item.id, undefined, undefined, 100, false, false, ""];
  const html = renderToStaticMarkup(createElement(LibraryDialog, { open: true, games: [], detailId: item.id, onClose() {} }));
  expect(html.match(/class="modal-header"/g)).toHaveLength(1);
  expect(html).toContain('aria-label="最大化或还原"');
  expect(html).not.toContain("新建资料");
  expect(html).not.toContain("导入文字或图片");
  expect(html.indexOf("波形长这样")).toBeLessThan(html.indexOf('class="library-detail-images"'));
  expect(html).toContain('alt="chart.jpg"');
  expect(html).not.toContain('<span>chart.jpg</span>');
});
