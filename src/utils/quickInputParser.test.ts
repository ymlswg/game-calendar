import { describe, expect, it } from "vitest";
import { parseQuickInput } from "./quickInputParser";
import { createCalendarEvent } from "../domain/event/event.service";

const now = new Date(2026, 6, 11, 10, 0, 0);

describe("parseQuickInput", () => {
  it.each(["2026-02-30", "2026-13-01", "2026年2月30日", "今天 25:00", "明天 09:75", "2026-10-23~2026-10-20"])("does not silently save invalid date/time input: %s", text => {
    expect(parseQuickInput(`${text} 测试事项 工作`, now).ok).toBe(false);
  });

  it("gives quick single-time events the same point semantics as the editor", () => {
    const parsed = parseQuickInput("明天 16:00 版本更新 游戏", now);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(createCalendarEvent(parsed.value)).toMatchObject({ timeInfo: { kind: "milestone" }, endTime: undefined });
    expect(parseQuickInput("2028-02-29 闰日 工作", now).ok).toBe(true);
  });
  it("parses a structured multi-day game event", () => {
    const result = parseQuickInput("2026-07-01~2026-07-15 明日方舟夏活 游戏", now);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({
      title: "明日方舟夏活",
      category: "game",
      startTime: "2026-07-01T00:00:00",
      endTime: "2026-07-15T23:59:59",
      allDay: true,
      gameName: "明日方舟"
    });
  });

  it("parses tomorrow afternoon in Chinese", () => {
    const result = parseQuickInput("明天下午3点 论文修改 工作", now);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.startTime).toBe("2026-07-12T15:00:00");
    expect(result.value.title).toBe("论文修改");
    expect(result.value.allDay).toBe(false);
  });

  it("parses next Friday evening", () => {
    const result = parseQuickInput("下周五晚上8点 组会汇报 工作", now);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.startTime).toBe("2026-07-17T20:00:00");
  });

  it("parses a Chinese date range", () => {
    const result = parseQuickInput("7月1日到7月15日 鸣潮活动 游戏", now);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.endTime).toBe("2026-07-15T23:59:59");
    expect(result.value.gameName).toBe("鸣潮");
  });

  it("returns a manual-edit result when category is absent", () => {
    const result = parseQuickInput("8月28日 黑神话DLC发售", now);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toContain("分类");
    expect(result.partial.title).toBe("黑神话DLC发售");
  });
});
