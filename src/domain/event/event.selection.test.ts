import { describe, expect, it } from "vitest";
import { occursOnDate } from "./event.order";
import { CalendarEvent } from "./event.types";
import { buildEventGroups } from "../../components/sidebar/EventList";
import { toggleChecklistLine, validateLibraryItem } from "../library/library";

const event: CalendarEvent = { id: "a", title: "活动", category: "game", gameName: "明日方舟", startTime: "2026-10-22T16:00:00", endTime: "2026-10-23T03:59:00", allDay: false, sourceType: "manual", createdAt: "", updatedAt: "" };
describe("日历选择与常驻入口", () => {
  it("覆盖起止日但不覆盖外部日期，午夜结束不多占一天", () => {
    expect(occursOnDate(event, new Date(2026,9,22))).toBe(true);
    expect(occursOnDate(event, new Date(2026,9,23))).toBe(true);
    expect(occursOnDate(event, new Date(2026,9,24))).toBe(false);
    expect(occursOnDate({ ...event, endTime: "2026-10-23T00:00:00" }, new Date(2026,9,23))).toBe(false);
  });
  it("单点不沿用旧持续时间，全天结束日仍可见", () => {
    expect(occursOnDate({ ...event, timeInfo: {kind:"milestone"} },new Date(2026,9,23))).toBe(false);
    expect(occursOnDate({ ...event, allDay:true, endTime:"2026-10-23" },new Date(2026,9,23))).toBe(true);
  });
  it("没有活动仍保留已配置游戏，不生成空工作组", () => {
    const games = [{ id:"ak", name:"明日方舟", color:"#ffffff", autoSync:false, desktop:{ monitorEnabled:false, monitorPath:"", game:{path:"C:\\game.exe",args:[]}, assistant:{path:"",args:[]} } }];
    expect(buildEventGroups([],games,true)).toEqual([{key:"game:明日方舟", name:"明日方舟",events:[]}]);
    expect(buildEventGroups([],games,false)).toEqual([]);
  });
  it("清单仅修改选中行，拒绝可执行图片类型", () => {
    expect(toggleChecklistLine("- [ ] 皮肤\n文字",0,true)).toBe("- [x] 皮肤\n文字");
    expect(() => validateLibraryItem({id:"x",title:"资料",content:"",gameName:"",createdAt:"",updatedAt:"",images:[{name:"a.svg",dataUrl:"data:image/svg+xml;base64,PHN2Zz4="}]})).toThrow();
  });
});
