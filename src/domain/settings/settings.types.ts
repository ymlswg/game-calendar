import { CalendarEventCategory } from "../event/event.types";

export interface LaunchTarget { path: string; args: string[]; }
export interface GameDesktopSettings {
  monitorEnabled: boolean;
  monitorPath: string;
  nativeMonitorPath?: string;
  resetHour?: number;
  game: LaunchTarget;
  assistant: LaunchTarget;
}

export interface GamePreset {
  id: string;
  name: string;
  color: string;
  provider?: "arknights" | "endfield";
  autoSync: boolean;
  desktop?: GameDesktopSettings;
}

export interface WidgetSettings {
  locked: boolean;
  filters: Record<CalendarEventCategory, boolean>;
  autostart: boolean;
  gamePresets: GamePreset[];
}
