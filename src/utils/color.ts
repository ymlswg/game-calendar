import { CalendarEvent, CalendarEventCategory } from "../domain/event/event.types";

export const eventCategoryMeta: Record<
  CalendarEventCategory,
  { label: string; className: string; accent: string }
> = {
  work: {
    label: "工作",
    className: "event-work",
    accent: "#50d8d0"
  },
  game: {
    label: "游戏",
    className: "event-game",
    accent: "#f0d2c5"
  }
};

export const stickyNoteColors = {
  cyan: "#50d8d0",
  violet: "#f0d2c5",
  amber: "#f5d797"
} as const;

export const gameAccentColors: Record<string, string> = {
  "鸣潮": "#62c6b4",
  "明日方舟": "#e1bd68",
  "终末地": "#ada6ec"
};

// Upgrade only previous built-in colors; preserve user-selected custom colors.
export function currentGameColor(name: string, color?: string) {
  const previous: Record<string, string[]> = {
    "鸣潮": ["#59c8c4", "#81ccc8"],
    "明日方舟": ["#f0c84b", "#e9cc78"],
    "终末地": ["#e67e4b", "#eaaa89"]
  };
  return !color || previous[name]?.includes(color.toLowerCase()) ? gameAccentColors[name] ?? color : color;
}

export function getEventAccent(event: CalendarEvent) {
  const base = (event.category === "game" ? currentGameColor(event.gameName || "", event.accentColor) : event.accentColor)
    || eventCategoryMeta[event.category].accent;
  if (event.category !== "game" || !/^#[0-9a-f]{6}$/i.test(base)) return base;
  // Stable per-event tint: calendar segments and the sidebar always agree.
  let hash = 0;
  for (const char of event.id) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  const mix = (hash % 13 - 6) / 24;
  const channels = [1, 3, 5].map((offset) => {
    const value = parseInt(base.slice(offset, offset + 2), 16);
    return Math.round(value + (mix >= 0 ? 255 - value : value) * mix).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}
