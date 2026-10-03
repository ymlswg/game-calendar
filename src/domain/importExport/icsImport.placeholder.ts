import { CalendarEvent } from "../event/event.types";

export interface IcsImportService {
  readonly available: boolean;
  parse(content: string, sourceUrl?: string): Promise<CalendarEvent[]>;
}

export class FutureIcsImportService implements IcsImportService {
  readonly available = false;

  async parse(_content: string, _sourceUrl?: string): Promise<CalendarEvent[]> {
    throw new Error(".ics 导入将在后续版本启用");
  }
}
