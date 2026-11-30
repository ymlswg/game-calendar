import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StickyNoteList } from "./StickyNoteList";
import { StickyNoteEditorDialog } from "./StickyNoteEditorDialog";
import { EventList } from "./EventList";
import { StickyNote } from "../../domain/stickyNote/stickyNote.types";
import { CalendarEvent } from "../../domain/event/event.types";
import { formatCountdown } from "../../domain/event/event.time";

const pinned: StickyNote = { id:"p",title:"皮肤愿望",content:"长期保存",pinned:true,startDate:"",colorKey:"cyan",createdAt:"",updatedAt:"" };
describe("常驻内容界面", () => {
  it("常驻便利贴不依赖所选日期，也不混进日期便利贴", () => {
    const props = {notes:[pinned],selectedDate:new Date(2028,0,1),onAdd(){},onEdit(){},onDelete(){}};
    expect(renderToStaticMarkup(createElement(StickyNoteList,{...props,pinned:true}))).toContain("皮肤愿望");
    expect(renderToStaticMarkup(createElement(StickyNoteList,props))).not.toContain("皮肤愿望");
    const form = renderToStaticMarkup(createElement(StickyNoteEditorDialog,{open:true,pinned:true,selectedDate:props.selectedDate,onClose(){},async onSave(){}}));
    expect(form).toContain("新建提示");
    expect(form).not.toContain("常驻便利贴");
    expect(form).not.toContain("开始日期");
    expect(form).not.toContain("结束日期");
  });
  it("日期筛选只改变列表，不改变倒计时基准", () => {
    const now = new Date(2026,9,23,12);
    const current: CalendarEvent = {id:"a",title:"本周活动",category:"work",allDay:true,sourceType:"manual",startTime:"2026-10-22",endTime:"2026-10-28",createdAt:"",updatedAt:""};
    const future = {...current,id:"b",title:"下月活动",startTime:"2026-11-01",endTime:"2026-11-10"};
    const html = renderToStaticMarkup(createElement(EventList,{now,events:[current,future],selectedDate:new Date(2026,9,26),onAdd(){},onEdit(){},onDelete(){}}));
    expect(html).toContain("本周活动"); expect(html).not.toContain("下月活动");
    expect(html).toContain(formatCountdown(current,now));
  });
});
