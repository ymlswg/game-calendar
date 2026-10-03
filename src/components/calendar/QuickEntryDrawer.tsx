import { ChevronDown, ChevronUp, Plus, SquarePen } from "lucide-react";
import { FormEvent, useRef, useState } from "react";
import { CalendarEvent } from "../../domain/event/event.types";
import { createCalendarEvent } from "../../domain/event/event.service";
import { parseQuickInput } from "../../utils/quickInputParser";

interface QuickEntryDrawerProps {
  onCreateEvent(event: CalendarEvent): Promise<void>;
  onNeedManualInput(initial: Partial<CalendarEvent>): void;
}

export function QuickEntryDrawer({ onCreateEvent, onNeedManualInput }: QuickEntryDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [value, setValue] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const toggle = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const next = value.trim();
    if (!next) return;

    const parsed = parseQuickInput(next);
    if (!parsed.ok) {
      setMessage(parsed.reason);
      onNeedManualInput({
        ...parsed.partial,
        title: parsed.partial.title || next,
        sourceType: "manual"
      });
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      await onCreateEvent(createCalendarEvent(parsed.value));
      setValue("");
      setMessage("已保存");
      inputRef.current?.focus();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`quick-drawer ${isOpen ? "is-open" : ""}`}>
      <button
        className="quick-drawer-trigger"
        type="button"
        aria-expanded={isOpen}
        aria-controls="quick-entry-sheet"
        onClick={toggle}
      >
        <span className="quick-drawer-label">
          <SquarePen size={15} strokeWidth={1.8} />
          手动输入
        </span>
        <span className="quick-drawer-meta">快捷添加</span>
        {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
      </button>

      <div className="quick-drawer-reveal">
        <section className="quick-drawer-sheet" id="quick-entry-sheet" aria-hidden={!isOpen}>
          <div className="quick-entry-stream">
            <form className="quick-entry quick-entry-compose" onSubmit={submit}>
              <span>＋</span>
              <div className="quick-compose-field">
                <input
                  ref={inputRef}
                  value={value}
                  placeholder="输入后回车，继续下一行"
                  autoComplete="off"
                  tabIndex={isOpen ? 0 : -1}
                  onChange={(event) => setValue(event.target.value)}
                />
                <button type="submit" disabled={saving} tabIndex={isOpen ? 0 : -1} aria-label="添加事项" title="添加事项">
                  <Plus size={15} strokeWidth={1.8} />
                </button>
              </div>
            </form>
            {message ? <p className="quick-input-message">{message}</p> : null}
          </div>
        </section>
      </div>
    </div>
  );
}
