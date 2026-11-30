export type StickyNoteColorKey = "cyan" | "violet" | "amber";

export interface StickyNote {
  id: string;
  title: string;
  content?: string;
  pinned?: boolean;
  startDate: string;
  endDate?: string;
  linkedEventId?: string;
  colorKey: StickyNoteColorKey;
  syncStatus?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}
