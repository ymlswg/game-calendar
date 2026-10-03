import { CSSProperties, Fragment } from "react";
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { CalendarEvent } from "../../domain/event/event.types";
import { eventCategoryMeta, getEventAccent } from "../../utils/color";
import { formatCountdown, isEndingSoon } from "../../domain/event/event.time";
import { eventGroupKey as groupKey, getActiveEvents } from "../../domain/event/event.order";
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
  onAdd(): void;
  onEdit(event: CalendarEvent): void;
  onDelete(id: string): void;
}

export function EventList({ now, events, gameOrder, gamePresets, gameActivities, launching, onLaunch, onAdd, onEdit, onDelete }: EventListProps) {
  const activeEvents = getActiveEvents(events, gameOrder, now);

  return (
    <section className="sidebar-section">
      <div className="section-heading">
        <div className="section-title">当前事项</div>
        <button type="button" className="mini-icon-button" title="新建事项" aria-label="新建事项" onClick={onAdd}><Plus size={14} /></button>
      </div>
      <div className="event-list">
        {activeEvents.length ? (
          activeEvents.map((event, index) => (
            <Fragment key={event.id}>
            {index === 0 || groupKey(activeEvents[index - 1]) !== groupKey(event) ? (
              <GameGroupHeading name={event.category === "game" ? event.gameName || "其他游戏" : "工作"}
                game={event.category === "game" ? gamePresets?.find(game => game.name === event.gameName) : undefined}
                activity={gameActivities?.[gamePresets?.find(game => game.name === event.gameName)?.id || ""]}
                now={now} launching={launching} onLaunch={onLaunch} />
            ) : null}
            <article
              key={event.id}
              className={`sidebar-event ${eventCategoryMeta[event.category].className}`}
              style={{ "--event-color": getEventAccent(event) } as CSSProperties}
            >
              <div className="sidebar-event-row">
                <div>
                  <strong>{event.title}</strong>
                </div>
                <time className={isEndingSoon(event, now) ? "countdown-urgent" : undefined} title={`${isEndingSoon(event, now) ? "距结束不足48小时 · " : ""}${event.startTime || "开始日期待公布"}${event.endTime ? ` → ${event.endTime}` : ""}`}>{formatCountdown(event, now)}</time>
              </div>
              {event.note ? <p>{formatEventNote(event)}</p> : null}
              <div className="item-actions">
                {event.sourceUrl && /^https:\/\/(ak|endfield)\.hypergryph\.com\/news\/\d+$/.test(event.sourceUrl) ? <button type="button" title="查看官方公告" aria-label={`查看 ${event.title} 官方公告`} onClick={() => {
                  if ("__TAURI_INTERNALS__" in window) void invoke("plugin:opener|open_url", { url: event.sourceUrl, with: null });
                  else window.open(event.sourceUrl, "_blank", "noopener,noreferrer");
                }}><ExternalLink size={13} /></button> : null}
                <button type="button" title="编辑事项" aria-label={`编辑 ${event.title}`} onClick={() => onEdit(event)}><Pencil size={13} /></button>
                <button type="button" title="删除事项" aria-label={`删除 ${event.title}`} onClick={() => onDelete(event.id)}><Trash2 size={13} /></button>
              </div>
            </article>
            </Fragment>
          ))
        ) : (
          <p className="empty-copy">当前还没有事项。</p>
        )}
      </div>
    </section>
  );
}
