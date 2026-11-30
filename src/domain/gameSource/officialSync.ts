import { invoke } from "@tauri-apps/api/core";
import { CalendarEvent } from "../event/event.types";
import { uncertainEndNote } from "../event/event.note";
import { GamePreset } from "../settings/settings.types";
import { listStoredEvents, writeStoredEvent } from "../../tauri/dataClient";

export const officialHosts = { arknights: "https://ak.hypergryph.com", endfield: "https://endfield.hypergryph.com" };
export interface NewsItem { cid: string; title: string; displayTime: number }
import { Activity, parseActivities, resolveVersionEnd, VersionWindow } from "./officialParser";
export { parseActivities } from "./officialParser";
export type { Activity } from "./officialParser";
export interface SyncReport { game: string; message: string; summary?: string; checkedAt: string; sourceUrl: string; ok: boolean;
  issues?: { title: string; reason: string; text: string; sourceUrl: string }[] }

// Decode only JSON data envelopes. Never execute scripts supplied by a news page.
export function parseNewsIndex(html: string): NewsItem[] {
  const chunks = [...html.matchAll(/<script>self\.__next_f\.push\((.*?)\)<\/script>/gs)]
    .map((match) => {
      try { const chunk = JSON.parse(match[1]); return chunk[0] === 1 && typeof chunk[1] === "string" ? chunk[1] : ""; }
      catch { return ""; }
    }).join("");
  const found = new Map<string, NewsItem>();
  const walk = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    const item = value as Record<string, unknown>;
    if (typeof item.cid === "string" && /^\d+$/.test(item.cid) && typeof item.title === "string" && typeof item.displayTime === "number") {
      found.set(item.cid, { cid: item.cid, title: item.title, displayTime: item.displayTime });
    }
    Object.values(item).forEach(walk);
  };
  for (const line of chunks.split("\n")) {
    try { walk(JSON.parse(line.slice(line.indexOf(":") + 1))); } catch { /* Non-JSON React flight records. */ }
  }
  return [...found.values()].sort((a, b) => b.displayTime - a.displayTime);
}

export function articleText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, style, svg, nav, footer").forEach((node) => node.remove());
  doc.querySelectorAll("br").forEach((node) => node.replaceWith(doc.createTextNode("\n")));
  return [...doc.querySelectorAll("p, h1, h2, h3, h4, h5, h6")].map((node) => node.textContent?.trim()).filter(Boolean).join("\n");
}

async function fetchOfficial(provider: "arknights" | "endfield", path: string): Promise<string> {
  if ("__TAURI_INTERNALS__" in window) return invoke("fetch_official_news", { provider, path });
  const response = await fetch(`/official/${provider}${path}`, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`官网请求失败 (${response.status})`);
  const html = await response.text();
  if (html.length > 3_000_000) throw new Error("官网响应过大");
  return html;
}

export function activityEvent(activity: Activity, preset: GamePreset, sourceUrl: string, now: string): CalendarEvent {
  return {
    id: `official:${preset.provider}:${encodeURIComponent(activity.title)}:${activity.startTime.slice(0, 10) || `pending-${sourceUrl.split("/").pop()}`}`,
    title: activity.title, category: "game", startTime: activity.startTime, endTime: activity.endTime,
    allDay: false, sourceType: "game_source", sourceUrl, gameName: preset.name, accentColor: preset.color,
    timeInfo: activity.timeInfo,
    syncStatus: "synced", createdAt: now, updatedAt: now,
    note: ["国服 · UTC+8", activity.estimatedStart ? "预计开服时间" : "",
      activity.timeInfo?.endBasis || (activity.timeInfo?.kind === "open" && !activity.endTime) ? uncertainEndNote : ""].filter(Boolean).join("；")
  };
}

export function shouldImport(existing: CalendarEvent | undefined, next: CalendarEvent) {
  if (existing?.deletedAt || existing?.syncStatus === "manual_override") return false;
  return !existing || ["title", "startTime", "endTime", "accentColor", "gameName", "note", "syncStatus"].some(
    (key) => (existing[key as keyof CalendarEvent] ?? null) !== (next[key as keyof CalendarEvent] ?? null)) ||
    (["kind", "endCondition", "version", "endBasis"] as const).some((key) => (existing.timeInfo?.[key] ?? null) !== (next.timeInfo?.[key] ?? null));
}

// Only retire previously auto-imported entries whose exact window was recognized.
// Do not touch manual entries, corrections, tombstones, or data from a failed parse.
export function shouldFilterImported(existing: CalendarEvent, sourceUrl: string, parsed: { activities: Activity[]; excluded: Activity[]; unresolved?: number }, preset: GamePreset) {
  if (existing.sourceType !== "game_source" || existing.sourceUrl !== sourceUrl || existing.deletedAt ||
      existing.syncStatus === "manual_override" || existing.syncStatus === "filtered") return false;
  if (parsed.activities.some((activity) => activityEvent(activity, preset, sourceUrl, "").id === existing.id ||
      (activity.title === existing.title && existing.id.endsWith(`:pending-${sourceUrl.split("/").pop()}`)))) return false;
  return [...parsed.activities, ...parsed.excluded].some((activity) =>
    (activity.title === existing.title || Boolean(activity.startTime)) &&
    activity.startTime === existing.startTime && (activity.endTime ?? null) === (existing.endTime ?? null));
}

export async function syncOfficialGames(presets: GamePreset[]): Promise<SyncReport[]> {
  const reports: SyncReport[] = [];
  const now = new Date();
  for (const preset of presets.filter((game) => game.provider && game.autoSync)) {
    const provider = preset.provider!;
    const sourceUrl = `${officialHosts[provider]}/news`;
    try {
      const index = parseNewsIndex(await fetchOfficial(provider, "/news"));
      if (!index.length) throw new Error("官网公告结构已变化，暂无法读取");
      const candidates = index.filter((item) => item.displayTime * 1000 >= now.getTime() - 70 * 86400000 &&
        (provider === "arknights" ? /活动预告|版本.*更新/.test(item.title) : /版本.*(?:更新说明|更新预告)|活动.*(?:说明|开启)/.test(item.title))).slice(0, 20);
      let updated = 0, unresolved = 0, failed = 0, recognized = 0;
      let pending = 0;
      const issues: NonNullable<SyncReport["issues"]> = [];
      const documents: { news: NewsItem; parsed: ReturnType<typeof parseActivities> }[] = [];
      for (const news of candidates) {
        try {
          const parsed = parseActivities(articleText(await fetchOfficial(provider, `/news/${news.cid}`)), news, provider);
          documents.push({ news, parsed });
          issues.push(...parsed.issues.map((issue) => ({ ...issue, sourceUrl: `${sourceUrl}/${news.cid}` })));
        } catch {
          failed++;
          issues.push({ title: news.title, reason: "官网读取失败，已保留本地数据", text: "网络请求或公告结构异常", sourceUrl: `${sourceUrl}/${news.cid}` });
        }
      }
      const versions = documents.map((doc) => doc.parsed.version).filter((version): version is VersionWindow => Boolean(version));
      const seen = new Set<string>();
      for (const { news, parsed } of documents) {
        try {
          unresolved += parsed.unresolved;
          recognized += parsed.activities.length + parsed.excluded.length;
          const articleUrl = `${sourceUrl}/${news.cid}`;
          for (const existing of await listStoredEvents(true)) {
            if (shouldFilterImported(existing, articleUrl, parsed, preset)) {
              await writeStoredEvent({ ...existing, syncStatus: "filtered", updatedAt: now.toISOString() });
              updated++;
            }
          }
          for (const raw of parsed.activities) {
            const activity = resolveVersionEnd(raw, parsed.version, versions);
            const next = activityEvent(activity, preset, `${sourceUrl}/${news.cid}`, now.toISOString());
            if (seen.has(next.id)) continue;
            seen.add(next.id);
            // Read just before writing so a deletion made during a network request stays deleted.
            const stored = await listStoredEvents(true);
            const existing = stored.find((item) => item.id === next.id) ?? stored.find((item) =>
              item.sourceType === "game_source" && item.sourceUrl === next.sourceUrl && item.title === next.title &&
              (!item.startTime || item.id.endsWith(`:pending-${news.cid}`)));
            if (existing) next.id = existing.id;
            // Existing open-ended records must receive resolved deadlines even after expiry,
            // otherwise the old local record would remain visible indefinitely.
            if (!existing && ((activity.endTime && new Date(activity.endTime) <= now) ||
                (activity.timeInfo?.kind === "milestone" && activity.startTime.slice(0, 10) < now.toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" })) ||
                (activity.startTime && new Date(activity.startTime).getTime() > now.getTime() + 42 * 86400000))) continue;
            if (!activity.endTime && activity.timeInfo?.kind !== "milestone") pending++;
            if (shouldImport(existing, next)) {
              await writeStoredEvent({ ...next, createdAt: existing?.createdAt ?? next.createdAt });
              updated++;
            }
          }
        } catch (error) {
          failed++;
          issues.push({ title: news.title, reason: "保存同步结果失败", text: String(error), sourceUrl: `${sourceUrl}/${news.cid}` });
        }
      }
      const summary = !candidates.length ? "暂无新公告" : failed === candidates.length ? "同步失败" : failed ? "部分同步失败" : !recognized || unresolved ? "活动时间待核对" : "同步完成";
      const message = !candidates.length ? "暂无新公告" : !recognized ? "未识别活动时间" :
        `已更新 ${updated} 项${pending ? ` · ${pending} 项日期待公布` : ""}${unresolved ? ` · ${unresolved} 处待核对` : ""}${failed ? ` · ${failed} 篇处理失败` : ""}`;
      reports.push({ game: preset.name, message, summary, sourceUrl, checkedAt: now.toISOString(), ok: recognized > 0 && failed === 0 && unresolved === 0, issues });
    } catch (error) {
      reports.push({ game: preset.name, sourceUrl, checkedAt: now.toISOString(), ok: false, summary: "同步失败",
        message: `${error instanceof Error ? error.message : String(error)}；已保留本地事项` });
    }
  }
  return reports;
}
