import { ReactNode, useEffect, useRef } from "react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  title: string;
  children: ReactNode;
  className?: string;
  onClose(): void;
}

export function Modal({ open, title, children, onClose, className = "" }: ModalProps) {
  const sheetRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const sheet = sheetRef.current;
    if (!sheet) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const focusable = () => Array.from(sheet.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]'
    )).filter((element) => element.getClientRects().length > 0);
    if (!sheet.contains(document.activeElement)) {
      (sheet.querySelector<HTMLElement>("[data-initial-focus]") ?? focusable()[0] ?? sheet).focus();
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key === "Tab") {
        const controls = focusable();
        const first = controls[0] ?? sheet;
        const last = controls[controls.length - 1] ?? sheet;
        if (!sheet.contains(document.activeElement) || event.shiftKey && document.activeElement === first || !event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (previousFocus?.isConnected && !sheet.contains(previousFocus)) previousFocus.focus();
    };
  }, [open]);
  if (!open) return null;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section ref={sheetRef} tabIndex={-1} className={`modal-sheet ${className}`} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(event) => event.stopPropagation()}>
        <header className="modal-header">
          <h2>{title}</h2>
          <button type="button" className="modal-close" aria-label="关闭" title="关闭" onClick={onClose}>
            <X size={17} strokeWidth={1.8} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
