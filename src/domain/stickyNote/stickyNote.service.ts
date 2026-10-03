import { addDays, dateKey } from "../../utils/date";
import { StickyNote } from "./stickyNote.types";
import { CalendarEvent } from "../event/event.types";
import { stickyNoteColors } from "../../utils/color";

export function createStickyNote(input: Omit<StickyNote, "id" | "createdAt" | "updatedAt">): StickyNote {
  const now = new Date().toISOString();
  return {
    ...input,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now
  };
}

export function stickyNoteToCalendarEvent(note: StickyNote): CalendarEvent {
  return {
    id: `sticky-note:${note.id}`,
    title: note.title,
    category: "work",
    startTime: `${note.startDate}T00:00:00`,
    endTime: note.endDate ? `${note.endDate}T23:59:59` : undefined,
    allDay: true,
    note: note.content,
    sourceType: "manual",
    accentColor: stickyNoteColors[note.colorKey],
    createdAt: note.createdAt,
    updatedAt: note.updatedAt
  };
}

export function createMockStickyNotes(today: Date): StickyNote[] {
  const now = new Date().toISOString();

  return [
    {
      id: "note-week",
      title: "本周备忘",
      content: "窗口视觉确认后再接 SQLite 和快捷输入。",
      startDate: dateKey(today),
      endDate: dateKey(addDays(today, 6)),
      colorKey: "cyan",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "note-game",
      title: "游戏源占位",
      content: "后续预留官网、RSS、API、自定义 JSON。",
      startDate: dateKey(addDays(today, 8)),
      colorKey: "violet",
      createdAt: now,
      updatedAt: now
    }
  ];
}
