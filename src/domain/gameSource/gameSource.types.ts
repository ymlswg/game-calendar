import { CalendarEvent } from "../event/event.types";

export interface GameSourceContext {
  gameName: string;
  sourceUrl?: string;
}

export interface GameSourceResult {
  providerId: string;
  fetchedAt: string;
  events: CalendarEvent[];
}
