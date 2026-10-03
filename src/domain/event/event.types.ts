export type CalendarEventCategory = "work" | "game";
export type CalendarEventSourceType = "manual" | "game_source" | "future_ics" | "future_sync";

export interface EventTimeInfo {
  kind: "open" | "milestone" | "unscheduled";
  endCondition?: string;
  version?: string;
  endBasis?: "stamina_supply" | "maintenance";
}

export interface CalendarEvent {
  id: string;
  title: string;
  category: CalendarEventCategory;
  startTime: string;
  endTime?: string;
  timeInfo?: EventTimeInfo;
  allDay: boolean;
  note?: string;
  sourceType: CalendarEventSourceType;
  sourceUrl?: string;
  gameName?: string;
  accentColor?: string;
  syncStatus?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}
