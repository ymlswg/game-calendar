import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { Modal } from "./Modal";

interface DeleteConfirmDialogProps {
  title: string;
  kind: "event" | "note";
  official?: boolean;
  onClose(): void;
  onConfirm(): Promise<void>;
}

export function DeleteConfirmDialog({ title, kind, official, onClose, onConfirm }: DeleteConfirmDialogProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const close = () => { if (!submitting.current) onClose(); };
  const confirm = async () => {
    if (submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setError("");
    try { await onConfirm(); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { submitting.current = false; setSaving(false); }
  };

  return (
    <Modal open title={kind === "event" ? "删除事项" : "删除便利贴"} className="delete-confirm-sheet" onClose={close}>
      <div className="delete-confirm-content" aria-busy={saving}>
        <div className="delete-confirm-heading">
          <span className="delete-confirm-icon" aria-hidden="true"><Trash2 size={20} strokeWidth={1.6} /></span>
          <div><p>从日历中移除</p><strong>{title}</strong></div>
        </div>
        <p className="delete-confirm-copy">删除后将不再显示，数据仍以删除标记保留在备份中。{official ? "后续官网同步不会重新添加。" : ""}</p>
        {error ? <p className="form-error" role="alert">删除失败：{error}</p> : null}
        <footer className="editor-actions">
          <button type="button" data-initial-focus disabled={saving} onClick={close}>取消</button>
          <button type="button" className="danger-action" disabled={saving} onClick={confirm}><Trash2 size={14} />{saving ? "删除中…" : "确认删除"}</button>
        </footer>
      </div>
    </Modal>
  );
}
