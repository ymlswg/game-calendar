import { StickyNote } from "../../domain/stickyNote/stickyNote.types";
import { stickyNoteColors } from "../../utils/color";
import type { CSSProperties } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { isDateWithin, parseDate } from "../../utils/date";

interface StickyNoteListProps {
  notes: StickyNote[];
  selectedDate: Date;
  pinned?: boolean;
  onAdd(): void;
  onEdit(note: StickyNote): void;
  onDelete(id: string): void;
}

export function StickyNoteList({ notes, selectedDate, pinned = false, onAdd, onEdit, onDelete }: StickyNoteListProps) {
  const selectedNotes = notes.filter((note) => {
    if (pinned) return !!note.pinned;
    if (note.pinned) return false;
    const start = parseDate(note.startDate);
    const end = parseDate(note.endDate ?? note.startDate);
    return isDateWithin(selectedDate, start, end);
  });

  return (
    <section className={`sidebar-section ${pinned ? "pinned-notes" : ""}`} aria-label={pinned ? "提示" : "日期便利贴"}>
      <div className="section-heading">
        <div className="section-title">{pinned ? "提示" : "便利贴"}</div>
        <button type="button" className="mini-icon-button" title={pinned ? "新建提示" : "新建便利贴"} aria-label={pinned ? "新建提示" : "新建便利贴"} onClick={onAdd}><Plus size={14} /></button>
      </div>
      <div className="sticky-list">
        {selectedNotes.map((note) => (
          <article
            key={note.id}
            className="sticky-note"
            style={{ "--note-color": stickyNoteColors[note.colorKey] } as CSSProperties}
          >
            <strong title={pinned ? note.title : undefined}>{note.title}</strong>
            <p title={pinned ? note.content : undefined}>{note.content}</p>
            <div className="item-actions">
              <button type="button" title={pinned ? "编辑提示" : "编辑便利贴"} aria-label={`编辑 ${note.title}`} onClick={() => onEdit(note)}><Pencil size={13} /></button>
              <button type="button" title={pinned ? "删除提示" : "删除便利贴"} aria-label={`删除 ${note.title}`} onClick={() => onDelete(note.id)}><Trash2 size={13} /></button>
            </div>
          </article>
        ))}
        {!selectedNotes.length ? <p className="empty-copy">{pinned ? "记下随时要看的内容。" : "这一天没有便利贴。"}</p> : null}
      </div>
    </section>
  );
}
