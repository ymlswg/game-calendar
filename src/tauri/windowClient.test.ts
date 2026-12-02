import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { growNativeCalendar } from "./windowClient";

const fixture = vi.hoisted(() => ({ label: "main", height: 700, y: 100, scale: 1, bottom: 1200, setSize: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label: fixture.label, outerSize: async () => ({width: 487, height: fixture.height}),
    outerPosition: async () => ({x: 50, y: fixture.y}), scaleFactor: async () => fixture.scale, setSize: fixture.setSize }),
  currentMonitor: async () => ({ workArea: {position: {x: 0, y: 0}, size: {width: 1920, height: fixture.bottom}} }),
  PhysicalSize: class { constructor(public width: number, public height: number) {} }
}));
beforeEach(() => {
  vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
  Object.assign(fixture, {label: "main", height: 700, y: 100, scale: 1, bottom: 1200});
  fixture.setSize.mockReset();
});
afterEach(() => vi.unstubAllGlobals());
it("adds the hint height while preserving window width", async () => {
  await growNativeCalendar(120);
  expect(fixture.setSize).toHaveBeenCalledWith({width: 487, height: 820});
});
it("respects scaling and stops above the taskbar", async () => {
  fixture.scale = 1.5; fixture.bottom = 900;
  await growNativeCalendar(120);
  expect(fixture.setSize).toHaveBeenCalledWith({width: 487, height: 788});
});
it("does not move or shrink a constrained window, or resize the sidebar", async () => {
  fixture.bottom = 700;
  await growNativeCalendar(120);
  await growNativeCalendar(-120);
  fixture.label = "sidebar"; fixture.bottom = 1200;
  await growNativeCalendar(120);
  expect(fixture.setSize).not.toHaveBeenCalled();
});
