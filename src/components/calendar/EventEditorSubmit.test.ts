import { expect, it, vi } from "vitest";
import { createFormState, EventEditorDialog } from "./EventEditorDialog";
import { CalendarEvent } from "../../domain/event/event.types";

const snapshot = vi.hoisted(() => ({ states: [] as unknown[] }));
vi.mock("react", async importOriginal => ({
  ...await importOriginal<typeof import("react")>(),
  useState: () => [snapshot.states.shift(), () => {}],
  useEffect: () => {}
}));

it("saves remaining time from submission, ignoring an old selected date and point metadata", async () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date(2026, 10, 3, 22));
    const initial: Partial<CalendarEvent> = { title: "更新", startTime: "2026-10-01", allDay: true, timeInfo: { kind: "milestone" } };
    snapshot.states = [{ ...createFormState(new Date(2026, 9, 1), initial), timeMode: "remaining", remainingDays: "2", remainingHours: "3" }, "", false, false, null, false];
    const onSave = vi.fn(async (_event: CalendarEvent) => {});
    const onClose = vi.fn();
    const dialog = EventEditorDialog({ open: true, selectedDate: new Date(2026, 9, 1), initial, gamePresets: [], onClose, onSave, async onRemoveGamePreset() {} });
    await dialog.props.children.props.onSubmit({ preventDefault() {} });
    expect(onSave).toHaveBeenCalledOnce();
    const saved = onSave.mock.calls[0][0];
    expect(new Date(saved.startTime)).toEqual(new Date(2026, 10, 3, 22));
    expect(new Date(saved.endTime!)).toEqual(new Date(2026, 10, 6, 1));
    expect(saved.allDay).toBe(false);
    expect(saved.timeInfo).toBeUndefined();
    expect(onClose).toHaveBeenCalledOnce();
  } finally { vi.useRealTimers(); }
});
