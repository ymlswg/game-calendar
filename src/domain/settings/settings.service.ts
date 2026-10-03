import { WidgetSettings } from "./settings.types";
import { readStoredSettings, writeStoredSetting } from "../../tauri/dataClient";
import { currentGameColor, gameAccentColors } from "../../utils/color";
import { GamePreset } from "./settings.types";

const key = "widget_settings";

const defaults: WidgetSettings = {
  locked: false,
  filters: { work: true, game: true },
  autostart: false,
  gamePresets: [
    { id: "wuthering", name: "鸣潮", color: gameAccentColors["鸣潮"], autoSync: false },
    { id: "arknights", name: "明日方舟", color: gameAccentColors["明日方舟"], provider: "arknights", autoSync: true },
    { id: "endfield", name: "终末地", color: gameAccentColors["终末地"], provider: "endfield", autoSync: true }
  ]
};

export async function loadSettings(): Promise<WidgetSettings> {
  const settings = await readStoredSettings();
  const raw = settings[key];
  if (!raw) return defaults;

  try {
    const stored = JSON.parse(raw);
    return { ...defaults, ...stored, filters: { ...defaults.filters, ...stored.filters },
      gamePresets: Array.isArray(stored.gamePresets) ? stored.gamePresets.map((game: GamePreset) => ({
        ...game, color: currentGameColor(game.name, game.color) || game.color
      })) : defaults.gamePresets };
  } catch {
    return defaults;
  }
}

export async function saveSettings(settings: WidgetSettings) {
  await writeStoredSetting(key, JSON.stringify(settings));
}

export { defaults as defaultWidgetSettings };
