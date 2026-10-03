import { FormEvent, useEffect, useState } from "react";
import { Save } from "lucide-react";
import { CalendarEvent, CalendarEventCategory } from "../../domain/event/event.types";
import { dateKey } from "../../utils/date";
import { gameAccentColors } from "../../utils/color";
import { Modal } from "../common/Modal";
import { GamePreset } from "../../domain/settings/settings.types";

interface EventEditorDialogProps {
  open: boolean;
  selectedDate: Date;
  initial?: Partial<CalendarEvent>;
  gamePresets: GamePreset[];
  onClose(): void;
  onSave(event: CalendarEvent): Promise<void>;
}

interface EventFormState {
  title: string;
  category: CalendarEventCategory;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  allDay: boolean;
  note: string;
  gameName: string;
  accentColor: string;
}

const defaultWorkColor = "#68c7c2";
const defaultGameColor = "#f0d2c5";

export function EventEditorDialog({ open, selectedDate, initial, gamePresets, onClose, onSave }: EventEditorDialogProps) {
  const [form, setForm] = useState<EventFormState>(() => createFormState(selectedDate, initial));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [customGame, setCustomGame] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(createFormState(selectedDate, initial));
      setError("");
      setCustomGame(false);
    }
  }, [initial, open, selectedDate]);

  const update = <K extends keyof EventFormState>(key: K, value: EventFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const changeCategory = (category: CalendarEventCategory) => {
    setForm((current) => ({
      ...current,
      category,
      accentColor: category === "game" ? defaultGameColor : defaultWorkColor,
      gameName: category === "work" ? "" : current.gameName
    }));
  };

  const changeGameName = (gameName: string) => {
    setForm((current) => ({
      ...current,
      gameName,
      accentColor: gamePresets.find((game) => game.name === gameName)?.color ?? current.accentColor
    }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.title.trim() || !form.startDate) {
      setError("请填写标题和开始日期");
      return;
    }
    if (form.endDate && form.endDate < form.startDate) {
      setError("结束日期不能早于开始日期");
      return;
    }

    setSaving(true);
    setError("");
    const now = new Date().toISOString();
    const startClock = form.allDay ? "00:00:00" : `${form.startTime || "00:00"}:00`;
    const endClock = form.allDay ? "23:59:59" : `${form.endTime || "23:59"}:00`;
    if (form.endDate && `${form.endDate}T${endClock}` < `${form.startDate}T${startClock}`) {
      setError("结束时间不能早于开始时间");
      setSaving(false);
      return;
    }
    const zone = initial?.sourceType === "game_source" ? "+08:00" : "";
    const savedEvent: CalendarEvent = {
      id: initial?.id ?? crypto.randomUUID(),
      title: form.title.trim(),
      category: form.category,
      startTime: `${form.startDate}T${startClock}${zone}`,
      endTime: form.endDate ? `${form.endDate}T${endClock}${zone}` : undefined,
      timeInfo: form.endDate ? undefined : initial?.timeInfo ? { ...initial.timeInfo, kind: initial.timeInfo.kind === "milestone" ? "milestone" : "open" } : undefined,
      allDay: form.allDay,
      note: form.note.trim() || undefined,
      sourceType: initial?.sourceType ?? "manual",
      sourceUrl: initial?.sourceUrl,
      gameName: form.category === "game" ? form.gameName.trim() || undefined : undefined,
      accentColor: form.accentColor,
      syncStatus: initial?.sourceType === "game_source" ? "manual_override" : initial?.syncStatus,
      createdAt: initial?.createdAt ?? now,
      updatedAt: now,
      deletedAt: initial?.deletedAt
    };

    try {
      await onSave(savedEvent);
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} title={initial?.id ? "编辑事项" : "补充事项信息"} onClose={onClose}>
      <form className="editor-form" onSubmit={submit}>
        <label className="field field-wide">
          <span>标题</span>
          <input value={form.title} autoFocus onChange={(event) => update("title", event.target.value)} />
        </label>

        <fieldset className="field field-wide category-field">
          <legend>分类</legend>
          <div className="segmented-control">
            <button type="button" className={form.category === "work" ? "is-active" : ""} onClick={() => changeCategory("work")}>工作</button>
            <button type="button" className={form.category === "game" ? "is-active" : ""} onClick={() => changeCategory("game")}>游戏</button>
          </div>
        </fieldset>

        <label className="field">
          <span>开始日期</span>
          <input type="date" value={form.startDate} onChange={(event) => update("startDate", event.target.value)} />
        </label>
        <label className="field">
          <span>结束日期</span>
          <input type="date" value={form.endDate} onChange={(event) => update("endDate", event.target.value)} />
        </label>

        <label className="field checkbox-field">
          <input type="checkbox" checked={form.allDay} onChange={(event) => update("allDay", event.target.checked)} />
          <span>全天事项</span>
        </label>
        <label className="field">
          <span>开始时间</span>
          <input type="time" disabled={form.allDay} value={form.startTime} onChange={(event) => update("startTime", event.target.value)} />
        </label>
        <label className="field">
          <span>结束时间</span>
          <input type="time" disabled={form.allDay || !form.endDate} value={form.endTime} onChange={(event) => update("endTime", event.target.value)} />
        </label>

        {form.category === "game" ? (
          <label className="field field-wide">
            <span>游戏名称</span>
            <select value={customGame || (form.gameName && !gamePresets.some((game) => game.name === form.gameName)) ? "__custom" : form.gameName}
              onChange={(event) => {
                setCustomGame(event.target.value === "__custom");
                changeGameName(event.target.value === "__custom" ? "" : event.target.value);
              }}>
              <option value="">选择游戏</option>
              {gamePresets.map((game) => <option value={game.name} key={game.id}>{game.name}</option>)}
              <option value="__custom">自定义游戏</option>
            </select>
            {customGame || (form.gameName && !gamePresets.some((game) => game.name === form.gameName)) ?
              <input aria-label="自定义游戏名称" value={form.gameName} onChange={(event) => changeGameName(event.target.value)} /> : null}
          </label>
        ) : null}

        <label className="field field-wide color-field">
          <span>事项颜色</span>
          <div className="color-input-row">
            <input type="color" value={form.accentColor} onChange={(event) => update("accentColor", event.target.value)} />
            <code>{form.accentColor}</code>
          </div>
        </label>

        <label className="field field-wide">
          <span>备注</span>
          <textarea rows={3} value={form.note} onChange={(event) => update("note", event.target.value)} />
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

function createFormState(selectedDate: Date, initial?: Partial<CalendarEvent>): EventFormState {
  const start = initial?.startTime?.slice(0, 10) ?? dateKey(selectedDate);
  const startClock = initial?.startTime?.slice(11, 16) ?? "09:00";
  const category = initial?.category ?? "work";
  const gameName = initial?.gameName ?? "";
  return {
    title: initial?.title ?? "",
    category,
    startDate: start,
    startTime: startClock,
    endDate: initial?.endTime?.slice(0, 10) ?? "",
    endTime: initial?.endTime?.slice(11, 16) ?? "23:59",
    allDay: initial?.allDay ?? !initial?.startTime?.includes("T"),
    note: initial?.note ?? "",
    gameName,
    accentColor: initial?.accentColor ?? (gameName && gameAccentColors[gameName]) ?? (category === "game" ? defaultGameColor : defaultWorkColor)
  };
}
