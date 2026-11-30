import { CSSProperties, useEffect, useRef } from "react";
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { CalendarEvent } from "../../domain/event/event.types";
import { eventCategoryMeta, getEventAccent } from "../../utils/color";
import { formatCountdown, isEndingSoon } from "../../domain/event/event.time";
import { eventGroupKey as groupKey, getActiveEvents, occursOnDate } from "../../domain/event/event.order";
import { GamePreset } from "../../domain/settings/settings.types";
import { GameActivities } from "../../domain/settings/gameActivity";
import { GameGroupHeading } from "./GameGroupHeading";
import { formatEventNote } from "../../domain/event/event.note";
export { getActiveEvents } from "../../domain/event/event.order";

interface EventListProps {
  now: Date;
  events: CalendarEvent[];
  gameOrder?: string[];
  gamePresets?: GamePreset[];
  gameActivities?: GameActivities;
  launching?: string;
  onLaunch?(id: string, target: "game" | "assistant"): void;
  onConfigure?(id: string): void;
  selectedDate?: Date;
  showGames?: boolean;
  highlight?: { id: string; nonce: number };
  onAdd(): void;
  onEdit(event: CalendarEvent): void;
  onDelete(id: string): void;
}

export function buildEventGroups(events: CalendarEvent[], presets: GamePreset[], showGames: boolean) {
  const keys = [...new Set([
    ...presets.filter(game => showGames && (game.desktop?.monitorEnabled || game.desktop?.game.path.trim() || game.desktop?.assistant.path.trim() || events.some(event => event.category === "game" && event.gameName === game.name))).map(game => `game:${game.name}`),
    ...events.map(groupKey)
  ])];
  return keys.map(key => ({ key, name: key === "work" ? "工作" : key.slice(5), events: events.filter(event => groupKey(event) === key) }));
}

export function EventList({ now, events, gameOrder, gamePresets = [], gameActivities, launching, onLaunch, onConfigure, selectedDate, showGames = true, highlight, onAdd, onEdit, onDelete }: EventListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const activeEvents = getActiveEvents(events, gameOrder, now).filter(event => !selectedDate || occursOnDate(event, selectedDate));
  const groups = buildEventGroups(activeEvents, gamePresets, showGames);
  useEffect(() => {
    if (!highlight) return;
    const card = Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-event-id]") ?? []).find(node => node.dataset.eventId === highlight.id);
    card?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [highlight]);

  return (
    <section className="sidebar-section">
      <div className="section-heading">
        <div className="section-title">事项</div>
        <button type="button" className="mini-icon-button" title="新建事项" aria-label="新建事项" onClick={onAdd}><Plus size={14} /></button>
      </div>
      <div className="event-list" ref={listRef}>
        {groups.map(group => <div key={group.key} className="event-group">
          <GameGroupHeading name={group.name || "其他游戏"}
            game={group.key === "work" ? undefined : gamePresets.find(game => game.name === group.name)}
            activity={gameActivities?.[gamePresets.find(game => game.name === group.name)?.id || ""]}
            now={now} launching={launching} onLaunch={onLaunch} onConfigure={onConfigure} />
          {group.events.map(event => (
            <article
              key={`${event.id}:${highlight?.id === event.id ? highlight.nonce : ""}`}
              data-event-id={event.id}
              className={`sidebar-event ${eventCategoryMeta[event.category].className} ${highlight?.id === event.id ? "is-event-highlighted" : ""}`}
              style={{ "--event-color": getEventAccent(event) } as CSSProperties}
            >
              <div className="sidebar-event-row">
                <div>
                  <strong>{event.title}</strong>
                </div>
                <time className={isEndingSoon(event, now) ? "countdown-urgent" : undefined} title={`${isEndingSoon(event, now) ? "距结束不足48小时 · " : ""}${event.startTime || "开始日期待公布"}${event.endTime ? ` → ${event.endTime}` : ""}`}>{formatCountdown(event, now)}</time>
              </div>
              {formatEventNote(event) ? <p>{formatEventNote(event)}</p> : null}
              <div className="item-actions">
                {event.sourceUrl && /^https:\/\/(ak|endfield)\.hypergryph\.com\/news\/\d+$/.test(event.sourceUrl) ? <button type="button" title="查看官方公告" aria-label={`查看 ${event.title} 官方公告`} onClick={() => {
                  if ("__TAURI_INTERNALS__" in window) void invoke("plugin:opener|open_url", { url: event.sourceUrl, with: null });
                  else window.open(event.sourceUrl, "_blank", "noopener,noreferrer");
                }}><ExternalLink size={13} /></button> : null}
                <button type="button" title="编辑事项" aria-label={`编辑 ${event.title}`} onClick={() => onEdit(event)}><Pencil size={13} /></button>
                <button type="button" title="删除事项" aria-label={`删除 ${event.title}`} onClick={() => onDelete(event.id)}><Trash2 size={13} /></button>
              </div>
            </article>
          ))}
        </div>)}
        {!groups.length ? <p className="empty-copy">{selectedDate ? "这一天没有事项。" : "当前还没有事项。"}</p> : null}
      </div>
    </section>
  );
}
