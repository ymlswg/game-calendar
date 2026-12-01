import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { CalendarView } from "../components/calendar/CalendarView";
import { EventEditorDialog } from "../components/calendar/EventEditorDialog";
import { Sidebar } from "../components/sidebar/Sidebar";
import { SettingsDialog } from "../components/sidebar/SettingsDialog";
import { useAppUpdate } from "../components/sidebar/useAppUpdate";
import { StickyNoteEditorDialog } from "../components/sidebar/StickyNoteEditorDialog";
import { StickyNoteList } from "../components/sidebar/StickyNoteList";
import { LibraryDialog } from "../components/sidebar/LibraryDialog";
import { WindowControls } from "../components/window/WindowControls";
import { DeleteConfirmDialog } from "../components/common/DeleteConfirmDialog";
import { eventRepository } from "../domain/event/event.repository";
import { CalendarEvent, CalendarEventCategory } from "../domain/event/event.types";
import { defaultWidgetSettings, loadSettings, saveSettings } from "../domain/settings/settings.service";
import { WidgetSettings } from "../domain/settings/settings.types";
import { stickyNoteRepository } from "../domain/stickyNote/stickyNote.repository";
import { StickyNote } from "../domain/stickyNote/stickyNote.types";
import { exportJsonBackup, importJsonBackup } from "../tauri/dataClient";
import { getAutostartEnabled, toggleAutostart, setNativePanelRegions, growNativeCalendar } from "../tauri/windowClient";
import { addDays, dateKey, startOfDay } from "../utils/date";
import { getActiveEvents } from "../domain/event/event.order";
import { SyncReport, syncOfficialGames } from "../domain/gameSource/officialSync";
import { GameActivities, gameDay, launchGameTarget, readGameActivity } from "../domain/settings/gameActivity";

type Filters = Record<CalendarEventCategory, boolean>;

interface EditorState<T> {
  open: boolean;
  initial?: T;
}

export function App() {
  const native = "__TAURI_INTERNALS__" in window;
  const panel = native ? getCurrentWindow().label : new URLSearchParams(location.search).get("panel") || "combined";
  const isSidebar = panel === "sidebar";
  const requestMain = (request: Record<string, unknown>) => invoke("request_main", { request }).catch(cause => setNotice(String(cause)));
  const [now, setNow] = useState(() => new Date());
  const today = startOfDay(now);
  const [selectedDate, setSelectedDate] = useState(today);
  const [highlight, setHighlight] = useState<{ id: string; nonce: number }>();
  const selectionRef = useRef({ date: dateKey(selectedDate), highlight });
  selectionRef.current = { date: dateKey(selectedDate), highlight };
  const selectDate = (date: Date) => { setSelectedDate(date); setHighlight(undefined); };
  const inspectEvent = (event: CalendarEvent, date: Date) => { setSelectedDate(date); setHighlight({ id: event.id, nonce: Date.now() }); };
  // null follows the real day at midnight; browsing a future page stays put.
  const [calendarStart, setCalendarStart] = useState<Date | null>(null);
  const viewStart = calendarStart && calendarStart > today ? calendarStart : today;
  const navigateCalendar = (date: Date) => {
    if (!Number.isFinite(date.getTime())) return;
    const next = new Date(Math.min(startOfDay(date).getTime(), new Date(9999, 10, 20).getTime()));
    setCalendarStart(next > today ? next : null);
    selectDate(next > today ? next : today);
  };
  const revealDate = (date: Date) => {
    selectDate(date);
    if (date < viewStart || date >= addDays(viewStart, 42)) setCalendarStart(date > today ? date : null);
  };
  const [settings, setSettings] = useState<WidgetSettings>(defaultWidgetSettings);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [stickyNotes, setStickyNotes] = useState<StickyNote[]>([]);
  const [eventEditor, setEventEditor] = useState<EditorState<Partial<CalendarEvent>>>({ open: false });
  const [noteEditor, setNoteEditor] = useState<EditorState<StickyNote> & { pinned?: boolean }>({ open: false });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [focusGameId, setFocusGameId] = useState<string>();
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryEdit, setLibraryEdit] = useState<{ id: string; nonce: number }>();
  const configureGame = (id: string) => {
    if (native && isSidebar) { void requestMain({ type: "configure-game", id }); return; }
    setFocusGameId(id); setSettingsOpen(true);
  };
  const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string; kind: "event" | "note" | "pinned"; official?: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const appUpdate = useAppUpdate(native && panel === "main", setNotice);
  const panelRef = useRef<HTMLElement>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncReports, setSyncReports] = useState<SyncReport[]>([]);
  const syncingRef = useRef(false);
  const [gameActivities, setGameActivities] = useState<GameActivities>({});
  const [launching, setLaunching] = useState("");
  const launchingRef = useRef(false);

  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    let pending = false;
    const check = async () => {
      if (pending) return;
      pending = true;
      try { const result = await readGameActivity(); if (!cancelled) setGameActivities(result); }
      catch (cause) {
        if (!cancelled) setGameActivities(Object.fromEntries(settings.gamePresets.map(game => [game.id, { state: "error", checkedDate: gameDay(new Date(), game.desktop?.resetHour), message: String(cause) }])));
      } finally { pending = false; }
    };
    void check();
    const timer = window.setInterval(check, 10000);
    window.addEventListener("focus", check);
    return () => { cancelled = true; window.clearInterval(timer); window.removeEventListener("focus", check); };
  }, [loading, settings.gamePresets]);

  const launchTarget = async (id: string, target: "game" | "assistant") => {
    if (launchingRef.current) return;
    launchingRef.current = true;
    setLaunching(`${id}:${target}`);
    try { await launchGameTarget(id, target); }
    catch (cause) { setNotice(String(cause)); }
    finally { launchingRef.current = false; setLaunching(""); }
  };

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  useEffect(() => {
    setSelectedDate((selected) => selected < startOfDay(now) ? startOfDay(now) : selected);
  }, [now]);

  const refreshContent = useCallback(async () => {
    const [nextEvents, nextNotes] = await Promise.all([eventRepository.list(), stickyNoteRepository.list()]);
    setEvents(nextEvents);
    setStickyNotes(nextNotes);
  }, []);

  const runSync = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      const current = await loadSettings();
      setSyncReports(await syncOfficialGames(current.gamePresets));
      await refreshContent();
    } catch (error) { setError(String(error)); }
    finally { syncingRef.current = false; setSyncing(false); }
  }, [refreshContent]);

  const loadApplication = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [storedSettings, nativeAutostart] = await Promise.all([
        loadSettings(),
        getAutostartEnabled(),
        refreshContent()
      ]);
      const nextSettings = nativeAutostart === null ? storedSettings : { ...storedSettings, autostart: nativeAutostart };
      setSettings(nextSettings);
      // Persist the user-supplied launch defaults for the native background monitor.
      if (!isSidebar) await saveSettings(nextSettings);
    } catch (loadError) {
      if (native) void invoke("startup_diagnostic", { message: String(loadError) }).catch(() => {});
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setLoading(false);
    }
  }, [refreshContent]);

  useEffect(() => {
    loadApplication();
  }, [loadApplication]);

  useEffect(() => {
    if (loading || isSidebar) return;
    void runSync();
    const timer = window.setInterval(() => void runSync(), 6 * 60 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [loading, runSync]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 2800);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || typeof ResizeObserver === "undefined") return;
    let frame = 0;
    const fit = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(async () => {
        const calendar = panel.querySelector<HTMLElement>(".calendar-pane");
        const sidebar = panel.querySelector<HTMLElement>(".sidebar");
        if (!calendar && !sidebar) return;
        if (calendar) panel.style.setProperty("--calendar-height", `${calendar.getBoundingClientRect().height}px`);
        try {
          await setNativePanelRegions(eventEditor.open || noteEditor.open || settingsOpen || libraryOpen || pendingDelete ? [] : [calendar, sidebar].filter((element): element is HTMLElement => !!element).map((element) => {
            const rect = element.getBoundingClientRect();
            return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
          }));
        } catch (error) { console.error(error); }
      });
    };
    const observer = new ResizeObserver(fit);
    observer.observe(panel);
    panel.querySelectorAll(".calendar-pane, .sidebar").forEach((element) => observer.observe(element));
    fit();
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [loading, eventEditor.open, noteEditor.open, settingsOpen, libraryOpen, pendingDelete]);

  useEffect(() => {
    if (!native || isSidebar || loading) return;
    const hints = panelRef.current?.querySelector<HTMLElement>(".pinned-notes");
    if (!hints) return;
    let height = hints.getBoundingClientRect().height;
    let cancelled = false;
    let pending = Promise.resolve();
    const observer = new ResizeObserver(() => {
      const next = hints.getBoundingClientRect().height;
      const delta = next - height;
      height = next;
      if (delta > 0) pending = pending.then(() => cancelled ? undefined : growNativeCalendar(delta)).catch(console.error);
    });
    observer.observe(hints);
    return () => { cancelled = true; observer.disconnect(); };
  }, [native, isSidebar, loading]);

  const visibleEvents = useMemo(
    () => getActiveEvents(events.filter((event) => settings.filters[event.category]), settings.gamePresets.map((game) => game.name), now),
    [events, settings.filters, settings.gamePresets, now]
  );

  const toggleFilter = async (category: CalendarEventCategory) => {
    const next: WidgetSettings = {
      ...settings,
      filters: { ...settings.filters, [category]: !settings.filters[category] }
    };
    try {
      await saveSettings(next);
      setSettings(next);
    } catch (cause) { setNotice(`筛选保存失败：${String(cause)}`); }
  };

  const saveEvent = async (event: CalendarEvent) => {
    await eventRepository.upsert(event);
    await refreshContent();
    revealDate(new Date(`${event.startTime.slice(0, 10)}T00:00:00`));
  };

  const deleteEvent = (id: string) => {
    if (isSidebar && native) { void requestMain({ type: "delete-event", id }); return; }
    const event = events.find((item) => item.id === id);
    if (event) setPendingDelete({ id, title: event.title, kind: "event", official: event.sourceType === "game_source" });
  };

  const saveStickyNote = async (note: StickyNote) => {
    await stickyNoteRepository.upsert(note);
    await refreshContent();
    if (!note.pinned) revealDate(new Date(`${note.startDate}T00:00:00`));
  };

  const deleteStickyNote = (id: string) => {
    if (isSidebar && native) { void requestMain({ type: "delete-note", id }); return; }
    const note = stickyNotes.find((item) => item.id === id);
    if (note) setPendingDelete({ id, title: note.title, kind: note.pinned ? "pinned" : "note" });
  };

  const handleToggleAutostart = useCallback(async (feedback = true) => {
    try {
      const autostart = await toggleAutostart();
      const current = await loadSettings();
      const next = { ...current, autostart };
      setSettings(next);
      await saveSettings(next);
      if (feedback) setNotice(autostart ? "已开启开机启动" : "已关闭开机启动");
    } catch (autostartError) {
      setError(autostartError instanceof Error ? autostartError.message : String(autostartError));
    }
  }, []);

  const openSettings = useCallback(() => { setFocusGameId(undefined); setSettingsOpen(true); }, []);

  useEffect(() => {
    if (!native) return;
    let disposed = false;
    const cleanups: (() => void)[] = [];
    const keep = (cleanup: () => void) => disposed ? cleanup() : cleanups.push(cleanup);
    void listen("calendar-data-changed", () => { void refreshContent(); void loadSettings().then(setSettings); }).then(keep);
    void listen<string>("window-action-error", event => setNotice(event.payload)).then(keep);
    if (isSidebar) {
      void listen<{ date: string; highlight?: { id: string; nonce: number } }>("calendar-selection", ({ payload }) => {
        setSelectedDate(new Date(`${payload.date}T00:00:00`)); setHighlight(payload.highlight);
      }).then(cleanup => { keep(cleanup); if (!disposed) void emit("calendar-selection-request"); });
    } else {
      void listen("calendar-selection-request", () => { void emit("calendar-selection", selectionRef.current); })
        .then(cleanup => { keep(cleanup); if (!disposed) void emit("calendar-selection", selectionRef.current); });
    }
    return () => { disposed = true; cleanups.forEach(cleanup => cleanup()); };
  }, [native, isSidebar, refreshContent]);
  useEffect(() => {
    if (native && !isSidebar) void emit("calendar-selection", { date: dateKey(selectedDate), highlight });
  }, [native, isSidebar, selectedDate, highlight]);
  useEffect(() => {
    if (!native || isSidebar) return;
    let disposed = false;
    let unlisten = () => {};
    void listen<{ type: string; id?: string; event?: Partial<CalendarEvent>; note?: StickyNote; date?: string }>("editor-requested", ({ payload: request }) => {
      if (request.date) setSelectedDate(new Date(`${request.date}T00:00:00`));
      if (request.type === "event") setEventEditor({ open: true, initial: request.event });
      if (request.type === "configure-game" && request.id) configureGame(request.id);
      if (request.type === "note") setNoteEditor({ open: true, initial: request.note });
      if (request.type === "library-edit" && request.id) { setLibraryEdit({ id: request.id, nonce: Date.now() }); setLibraryOpen(true); }
      if (request.type === "delete-event" && request.id) deleteEvent(request.id);
      if (request.type === "delete-note" && request.id) deleteStickyNote(request.id);
    }).then(cleanup => { if (disposed) cleanup(); else unlisten = cleanup; });
    return () => { disposed = true; unlisten(); };
  }, [native, isSidebar, events, stickyNotes]);

  return (
    <main className={`widget-shell ${native ? "is-native" : "is-browser"} ${panel !== "combined" ? "is-detached" : ""} panel-${panel}`}>
      <section className="widget-panel" ref={panelRef}>

        {loading ? <div className="app-state app-loading">正在读取本地日历…</div> : null}
        {error ? <div className="app-state app-error">{error}<button onClick={loadApplication}>重试</button></div> : null}

        {!isSidebar ? <CalendarView
          windowControls={<WindowControls
            onOpenSettings={openSettings}
            onToggleAutostart={handleToggleAutostart}
            onResetWidth={native ? () => { void invoke("reset_calendar_width").catch(cause => setNotice(String(cause))); } : undefined}
          />}
          today={today}
          viewStart={viewStart}
          onNavigate={navigateCalendar}
          selectedDate={selectedDate}
          events={visibleEvents}
          stickyNotes={stickyNotes}
          onSelectDate={selectDate}
          onInspectEvent={inspectEvent}
          onOpenLibrary={() => { setLibraryEdit(undefined); setLibraryOpen(true); }}
          permanentNotes={<StickyNoteList pinned notes={stickyNotes} selectedDate={selectedDate} onAdd={() => setNoteEditor({ open: true, pinned: true })} onEdit={note => setNoteEditor({ open: true, initial: note })} onDelete={deleteStickyNote} />}
          onCreateEvent={saveEvent}
          onNeedManualInput={(initial) => setEventEditor({ open: true, initial })}
          onToday={() => {
            setCalendarStart(null);
            selectDate(today);
          }}
        /> : <WindowControls controls={false} onOpenSettings={openSettings} onToggleAutostart={handleToggleAutostart} />}

        {panel !== "main" ? <Sidebar
          now={now}
          gameOrder={settings.gamePresets.map((game) => game.name)}
          gamePresets={settings.gamePresets}
          gameActivities={gameActivities}
          launching={launching}
          onLaunch={launchTarget}
          onConfigure={configureGame}
          highlight={highlight}
          today={today}
          selectedDate={selectedDate}
          filters={settings.filters as Filters}
          events={visibleEvents}
          stickyNotes={stickyNotes}
          onToggleFilter={toggleFilter}
          onAddEvent={() => native ? void requestMain({ type: "event", date: dateKey(selectedDate), event: { startTime: `${dateKey(selectedDate)}T00:00:00`, allDay: true } }) : setEventEditor({ open: true, initial: { startTime: `${dateKey(selectedDate)}T00:00:00`, allDay: true } })}
          onEditEvent={(event) => native ? void requestMain({ type: "event", event }) : setEventEditor({ open: true, initial: event })}
          onDeleteEvent={deleteEvent}
          onAddStickyNote={() => native ? void requestMain({ type: "note", date: dateKey(selectedDate) }) : setNoteEditor({ open: true })}
          onEditStickyNote={(note) => native ? void requestMain({ type: "note", note }) : setNoteEditor({ open: true, initial: note })}
          onDeleteStickyNote={deleteStickyNote}
        /> : null}

        {notice ? <div className="toast-message" role="status">{notice}</div> : null}
      </section>

      {pendingDelete ? <DeleteConfirmDialog
        {...pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={async () => {
          await (pendingDelete.kind === "event" ? eventRepository : stickyNoteRepository).remove(pendingDelete.id);
          await refreshContent();
          setNotice(`${{ event: "事项", note: "便利贴", pinned: "提示" }[pendingDelete.kind]}已删除`);
        }}
      /> : null}
      <EventEditorDialog
        open={eventEditor.open}
        selectedDate={selectedDate}
        initial={eventEditor.initial}
        gamePresets={settings.gamePresets}
        onClose={() => setEventEditor({ open: false })}
        onRemoveGamePreset={async (id) => {
          const current = await loadSettings();
          const next = { ...current, gamePresets: current.gamePresets.filter(game => game.id !== id) };
          await saveSettings(next);
          setSettings(next);
        }}
        onSave={saveEvent}
      />
      <StickyNoteEditorDialog
        open={noteEditor.open}
        selectedDate={selectedDate}
        initial={noteEditor.initial}
        pinned={noteEditor.pinned}
        onClose={() => setNoteEditor({ open: false })}
        onSave={saveStickyNote}
      />
      <SettingsDialog
        appUpdate={appUpdate}
        focusGameId={focusGameId}
        open={settingsOpen}
        settings={settings}
        syncing={syncing}
        syncReports={syncReports}
        onSync={runSync}
        onSaveSettings={async (next) => { await saveSettings(next); setSettings(next); }}
        onClose={() => setSettingsOpen(false)}
        onToggleAutostart={() => handleToggleAutostart(false)}
        onExport={exportJsonBackup}
        onImport={async (json) => {
          await importJsonBackup(json);
          await loadApplication();
          setNotice("备份已导入");
        }}
      />
      <LibraryDialog key={libraryEdit?.nonce ?? "list"} open={libraryOpen} games={settings.gamePresets} editId={libraryEdit?.id}
        onOpenItem={native ? id => invoke("open_library", { itemId: id }) : undefined}
        onClose={() => { setLibraryOpen(false); setLibraryEdit(undefined); }} />
    </main>
  );
}
