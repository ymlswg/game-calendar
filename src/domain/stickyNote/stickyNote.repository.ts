import { StickyNote } from "./stickyNote.types";
import {
  listStoredStickyNotes,
  softDeleteStoredStickyNote,
  writeStoredStickyNote
} from "../../tauri/dataClient";

export interface StickyNoteRepository {
  list(): Promise<StickyNote[]>;
  upsert(note: StickyNote): Promise<void>;
  remove(id: string): Promise<void>;
}

export class LocalStickyNoteRepository implements StickyNoteRepository {
  async list() {
    return listStoredStickyNotes();
  }

  async upsert(note: StickyNote) {
    await writeStoredStickyNote(note);
  }

  async remove(id: string) {
    await softDeleteStoredStickyNote(id, new Date().toISOString());
  }
}

export const stickyNoteRepository: StickyNoteRepository = new LocalStickyNoteRepository();
