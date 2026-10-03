import { CalendarEvent } from "./event.types";
import { listStoredEvents, softDeleteStoredEvent, writeStoredEvent } from "../../tauri/dataClient";

export interface EventRepository {
  list(): Promise<CalendarEvent[]>;
  upsert(event: CalendarEvent): Promise<void>;
  remove(id: string): Promise<void>;
}

export class LocalEventRepository implements EventRepository {
  async list() {
    return listStoredEvents();
  }

  async upsert(event: CalendarEvent) {
    await writeStoredEvent(event);
  }

  async remove(id: string) {
    await softDeleteStoredEvent(id, new Date().toISOString());
  }
}

export const eventRepository: EventRepository = new LocalEventRepository();
