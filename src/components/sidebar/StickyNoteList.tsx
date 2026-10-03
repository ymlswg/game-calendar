import { StickyNote } from "../../domain/stickyNote/stickyNote.types";
import { stickyNoteColors } from "../../utils/color";
import type { CSSProperties } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { isDateWithin, parseDate } from "../../utils/date";
import { formatDateLabel } from "../../utils/date";

interface StickyNoteListProps {
  notes: StickyNote[];
  selectedDate: Date;
  onAdd(): void;
  onEdit(note: StickyNote): void;
  onDelete(id: string): void;
}

export function StickyNoteList({ notes, selectedDate, onAdd, onEdit, onDelete }: StickyNoteListProps) {
  const selectedNotes = notes.filter((note) => {
    const start = parseDate(note.startDate);
    const end = parseDate(note.endDate ?? note.startDate);
    return isDateWithin(selectedDate, start, end);
  });

  return (
    <section className="sidebar-section">
      <div className="section-heading">
        <div className="section-title">便利贴 · {formatDateLabel(selectedDate)}</div>
        <button type="button" className="mini-icon-button" title="新建便利贴" aria-label="新建便利贴" onClick={onAdd}><Plus size={14} /></button>
      </div>
      <div className="sticky-list">
        {selectedNotes.map((note) => (
          <article
            key={note.id}
            className="sticky-note"
            style={{ "--note-color": stickyNoteColors[note.colorKey] } as CSSProperties}
          >
            <strong>{note.title}</strong>
            <p>{note.content}</p>
            <div className="item-actions">
              <button type="button" title="编辑便利贴" aria-label={`编辑 ${note.title}`} onClick={() => onEdit(note)}><Pencil size={13} /></button>
              <button type="button" title="删除便利贴" aria-label={`删除 ${note.title}`} onClick={() => onDelete(note.id)}><Trash2 size={13} /></button>
            </div>
          </article>
        ))}
        {!selectedNotes.length ? <p className="empty-copy">这一天没有便利贴。</p> : null}
      </div>
    </section>
  );
}
