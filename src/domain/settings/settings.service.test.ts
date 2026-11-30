import { beforeEach, expect, it, vi } from "vitest";
const storage = vi.hoisted(() => ({ values: {} as Record<string, string> }));
vi.mock("../../tauri/dataClient", () => ({
  readStoredSettings: async () => storage.values,
  writeStoredSetting: async (key: string, value: string) => { storage.values[key] = value; }
}));
import { defaultWidgetSettings, loadSettings, saveSettings } from "./settings.service";

beforeEach(() => { storage.values = {}; });
it("does not reinsert a removed default game after saving and loading", async () => {
  await saveSettings({ ...defaultWidgetSettings, gamePresets: defaultWidgetSettings.gamePresets.filter(game => game.id !== "wuthering") });
  expect((await loadSettings()).gamePresets.map(game => game.name)).toEqual(["明日方舟", "终末地"]);
});
it("allows deleting every preset without restoring defaults on restart", async () => {
  await saveSettings({ ...defaultWidgetSettings, gamePresets: [] });
  expect((await loadSettings()).gamePresets).toEqual([]);
});
