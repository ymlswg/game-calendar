import { FormEvent, useEffect, useState } from "react";
import { Save } from "lucide-react";
import { StickyNote, StickyNoteColorKey } from "../../domain/stickyNote/stickyNote.types";
import { dateKey } from "../../utils/date";
import { stickyNoteColors } from "../../utils/color";
import { Modal } from "../common/Modal";

interface StickyNoteEditorDialogProps {
  open: boolean;
  selectedDate: Date;
  initial?: StickyNote;
  onClose(): void;
  onSave(note: StickyNote): Promise<void>;
}

export function StickyNoteEditorDialog({ open, selectedDate, initial, onClose, onSave }: StickyNoteEditorDialogProps) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [startDate, setStartDate] = useState(dateKey(selectedDate));
  const [endDate, setEndDate] = useState("");
  const [colorKey, setColorKey] = useState<StickyNoteColorKey>("cyan");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(initial?.title ?? "");
    setContent(initial?.content ?? "");
    setStartDate(initial?.startDate ?? dateKey(selectedDate));
    setEndDate(initial?.endDate ?? "");
    setColorKey(initial?.colorKey ?? "cyan");
    setError("");
  }, [initial, open, selectedDate]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !startDate) {
      setError("请填写标题和开始日期");
      return;
    }
    if (endDate && endDate < startDate) {
      setError("结束日期不能早于开始日期");
      return;
    }
    const now = new Date().toISOString();
    setSaving(true);
    try {
      await onSave({
        id: initial?.id ?? crypto.randomUUID(),
        title: title.trim(),
        content: content.trim() || undefined,
        startDate,
        endDate: endDate || undefined,
        linkedEventId: initial?.linkedEventId,
        colorKey,
        syncStatus: initial?.syncStatus,
        createdAt: initial?.createdAt ?? now,
        updatedAt: now,
        deletedAt: initial?.deletedAt
      });
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} title={initial ? "编辑便利贴" : "新建便利贴"} onClose={onClose}>
      <form className="editor-form" onSubmit={submit}>
        <label className="field field-wide">
          <span>标题</span>
          <input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label className="field">
          <span>开始日期</span>
          <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
        </label>
        <label className="field">
          <span>结束日期</span>
          <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
        </label>
        <fieldset className="field field-wide color-swatches">
          <legend>颜色</legend>
          <div>
            {(Object.keys(stickyNoteColors) as StickyNoteColorKey[]).map((key) => (
              <button
                type="button"
                key={key}
                className={colorKey === key ? "is-active" : ""}
                style={{ "--swatch-color": stickyNoteColors[key] } as React.CSSProperties}
                aria-label={`选择 ${key} 颜色`}
                onClick={() => setColorKey(key)}
              />
            ))}
          </div>
        </fieldset>
        <label className="field field-wide">
          <span>内容</span>
          <textarea rows={4} value={content} onChange={(event) => setContent(event.target.value)} />
        </label>
        {error ? <p className="form-error field-wide">{error}</p> : null}
        <footer className="editor-actions field-wide">
          <button type="button" onClick={onClose}>取消</button>
          <button type="submit" className="primary-action" disabled={saving}>
            <Save size={15} />
            {saving ? "保存中" : "保存"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
