import { FormEvent, useEffect, useState } from "react";
import { Save, Trash2 } from "lucide-react";
import { CalendarEvent, CalendarEventCategory } from "../../domain/event/event.types";
import { dateKey } from "../../utils/date";
import { gameAccentColors } from "../../utils/color";
import { Modal } from "../common/Modal";
import { GamePreset } from "../../domain/settings/settings.types";
import { remainingEventTimes } from "../../domain/event/remainingTime";

interface EventEditorDialogProps {
  open: boolean;
  selectedDate: Date;
  initial?: Partial<CalendarEvent>;
  gamePresets: GamePreset[];
  onRemoveGamePreset(id: string): Promise<void>;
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
  timeMode: "point" | "range" | "remaining";
  remainingDays: string;
  remainingHours: string;
  note: string;
  gameName: string;
  accentColor: string;
}

const defaultWorkColor = "#68c7c2";
const defaultGameColor = "#f0d2c5";

export function EventEditorDialog({ open, selectedDate, initial, gamePresets, onRemoveGamePreset, onClose, onSave }: EventEditorDialogProps) {
  const [form, setForm] = useState<EventFormState>(() => createFormState(selectedDate, initial));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [customGame, setCustomGame] = useState(false);
  const [removeGame, setRemoveGame] = useState<GamePreset | null>(null);
  const [removing, setRemoving] = useState(false);
  const selectedGame = gamePresets.find(game => game.name === form.gameName);

  useEffect(() => {
    if (open) {
      setForm(createFormState(selectedDate, initial));
      setError("");
      setCustomGame(false);
      setRemoveGame(null);
    }
  }, [initial, open]);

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
    if (saving || removing) return;
    if (!form.title.trim()) { setError("请填写标题"); return; }
    if (form.timeMode !== "remaining" && !form.startDate) {
      setError(form.timeMode === "point" ? "请选择日期" : "请选择开始日期");
      return;
    }
    const endDate = form.timeMode === "range" ? form.endDate : "";
    const officialOpen = initial?.timeInfo?.kind === "open" || initial?.timeInfo?.kind === "unscheduled";
    if (form.timeMode === "range" && !endDate && !officialOpen) {
      setError("请选择结束日期");
      return;
    }
    if (endDate && endDate < form.startDate) {
      setError("结束日期不能早于开始日期");
      return;
    }

    let remaining: ReturnType<typeof remainingEventTimes> | undefined;
    if (form.timeMode === "remaining") {
      try { remaining = remainingEventTimes(form.remainingDays, form.remainingHours); }
      catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); return; }
    }
    setSaving(true);
    setError("");
    const now = new Date().toISOString();
    const startClock = form.allDay ? "00:00:00" : `${form.startTime || "00:00"}:00`;
    const endClock = form.allDay ? "23:59:59" : `${form.endTime || "23:59"}:00`;
    if (endDate && `${endDate}T${endClock}` < `${form.startDate}T${startClock}`) {
      setError("结束时间不能早于开始时间");
      setSaving(false);
      return;
    }
    if (endDate && `${endDate}T${endClock}` === `${form.startDate}T${startClock}`) {
      setError("起止相同，请选择“时间点”");
      setSaving(false);
      return;
    }
    const zone = initial?.sourceType === "game_source" ? "+08:00" : "";
    const savedEvent: CalendarEvent = {
      id: initial?.id ?? crypto.randomUUID(),
      title: form.title.trim(),
      category: form.category,
      startTime: remaining?.startTime ?? `${form.startDate}T${startClock}${zone}`,
      endTime: remaining?.endTime ?? (endDate ? `${endDate}T${endClock}${zone}` : undefined),
      timeInfo: form.timeMode === "point" ? { kind: "milestone" } : remaining || endDate ? undefined : { ...initial?.timeInfo, kind: "open" },
      allDay: remaining ? false : form.allDay,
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
    <Modal open={open} title={initial?.id ? "编辑事项" : "新建事项"} onClose={onClose}>
      <form className="editor-form" onSubmit={submit}>
        <label className="field field-wide">
          <span>标题</span>
          <input value={form.title} autoFocus onChange={(event) => update("title", event.target.value)} />
        </label>

        <fieldset className="field field-wide category-field">
          <legend className="sr-only">分类</legend>
          <div className="segmented-control">
            <button type="button" className={form.category === "work" ? "is-active" : ""} onClick={() => changeCategory("work")}>工作</button>
            <button type="button" className={form.category === "game" ? "is-active" : ""} onClick={() => changeCategory("game")}>游戏</button>
          </div>
        </fieldset>

        <fieldset className="field field-wide category-field">
          <legend className="sr-only">时间类型</legend>
          <div className="segmented-control time-mode-control">
            <button type="button" aria-pressed={form.timeMode === "point"} className={form.timeMode === "point" ? "is-active" : ""} onClick={() => update("timeMode", "point")}>时间点</button>
            <button type="button" aria-pressed={form.timeMode === "range"} className={form.timeMode === "range" ? "is-active" : ""} onClick={() => setForm(current => ({ ...current, timeMode: "range", endDate: current.endDate || current.startDate }))}>时间段</button>
            <button type="button" aria-pressed={form.timeMode === "remaining"} className={form.timeMode === "remaining" ? "is-active" : ""} onClick={() => update("timeMode", "remaining")}>剩余时间</button>
          </div>
        </fieldset>

        {form.timeMode === "remaining" ? <>
          <label className="field" title="从保存时开始计时"><span>天</span><input type="number" min="0" step="1" required value={form.remainingDays} onChange={event => update("remainingDays", event.target.value)} /></label>
          <label className="field" title="从保存时开始计时"><span>小时</span><input type="number" min="0" max="23" step="1" required value={form.remainingHours} onChange={event => update("remainingHours", event.target.value)} /></label>
        </> : <><label className="field">
          <span>{form.timeMode === "point" ? "日期" : "开始日期"}</span>
          <input type="date" value={form.startDate} onChange={(event) => update("startDate", event.target.value)} />
        </label>
        {form.timeMode === "range" ? <label className="field">
          <span>结束日期</span>
          <input type="date" value={form.endDate} onChange={(event) => update("endDate", event.target.value)} />
        </label> : null}

        <label className="field checkbox-field">
          <input type="checkbox" checked={form.allDay} onChange={(event) => update("allDay", event.target.checked)} />
          <span>{form.timeMode === "point" ? "仅日期" : "全天"}</span>
        </label>
        <label className="field">
          <span>{form.timeMode === "point" ? "时间" : "开始时间"}</span>
          <input type="time" disabled={form.allDay} value={form.startTime} onChange={(event) => update("startTime", event.target.value)} />
        </label>
        {form.timeMode === "range" ? <label className="field">
          <span>结束时间</span>
          <input type="time" disabled={form.allDay || !form.endDate} value={form.endTime} onChange={(event) => update("endTime", event.target.value)} />
        </label> : null}
        </>}

        {form.category === "game" ? (
          <div className="field field-wide">
            <label htmlFor="event-game-name">游戏</label>
            <select id="event-game-name" value={customGame || (form.gameName && !gamePresets.some((game) => game.name === form.gameName)) ? "__custom" : form.gameName}
              onChange={(event) => {
                setRemoveGame(null);
                setCustomGame(event.target.value === "__custom");
                changeGameName(event.target.value === "__custom" ? "" : event.target.value);
              }}>
              <option value="">选择游戏</option>
              {gamePresets.map((game) => <option value={game.name} key={game.id}>{game.name}</option>)}
              <option value="__custom">其他游戏…</option>
            </select>
            {customGame || (form.gameName && !gamePresets.some((game) => game.name === form.gameName)) ?
              <input aria-label="自定义游戏名称" value={form.gameName} onChange={(event) => changeGameName(event.target.value)} /> : null}
            {selectedGame && !removeGame ? <button type="button" className="preset-remove-action" disabled={saving || removing} onClick={() => setRemoveGame(selectedGame)}><Trash2 size={14} />移除游戏</button> : null}
            {removeGame ? <div className="preset-remove-confirm">
              <p>移除“{removeGame.name}”？停止该游戏的同步和检测，已有事项保留。</p>
              <div className="backup-actions">
                <button type="button" disabled={removing} onClick={() => setRemoveGame(null)}>取消</button>
                <button type="button" className="danger-action" disabled={removing || saving} onClick={async () => {
                  setRemoving(true);
                  try {
                    await onRemoveGamePreset(removeGame.id);
                    setRemoveGame(null);
                    // Keep this event's game name as a custom value; never delete its content.
                    setCustomGame(true);
                  } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
                  finally { setRemoving(false); }
                }}>{removing ? "移除中…" : "移除"}</button>
              </div>
            </div> : null}
          </div>
        ) : null}

        <label className="field field-wide color-field">
          <span>颜色</span>
          <div className="color-input-row">
            <input type="color" value={form.accentColor} onChange={(event) => update("accentColor", event.target.value)} />
          </div>
        </label>

        <label className="field field-wide">
          <span>备注</span>
          <textarea rows={3} value={form.note} onChange={(event) => update("note", event.target.value)} />
        </label>

        {error ? <p className="form-error field-wide" role="alert">{error}</p> : null}
        <footer className="editor-actions field-wide">
          <button type="button" onClick={onClose}>取消</button>
          <button type="submit" className="primary-action" disabled={saving || removing}>
            <Save size={15} />
            {saving ? "保存中…" : "保存"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}

export function createFormState(selectedDate: Date, initial?: Partial<CalendarEvent>): EventFormState {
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
    timeMode: initial?.timeInfo?.kind === "milestone" ? "point" : initial?.endTime || initial?.timeInfo?.kind === "open" || initial?.timeInfo?.kind === "unscheduled" ? "range" : "point",
    remainingDays: "0",
    remainingHours: "1",
    note: initial?.note ?? "",
    gameName,
    accentColor: initial?.accentColor ?? (gameName ? gameAccentColors[gameName] : undefined) ?? (category === "game" ? defaultGameColor : defaultWorkColor)
  };
}
