import { afterEach, describe, expect, it, vi } from "vitest";
import { libraryKey, listLibraryItems, saveLibraryItem, LibraryItem } from "./library";
import { importJsonBackup } from "../../tauri/dataClient";

const item: LibraryItem = { id: "skin", title: "皮肤清单", content: "- [ ] 皮肤", gameName: "明日方舟", images: [{ name: "tiny.png", dataUrl: "data:image/png;base64,iVBORw0KGgo=" }], createdAt: "2026-10-23", updatedAt: "2026-10-23" };
function storage() {
  const data = new Map<string,string>();
  const local = { getItem: (key:string) => data.get(key) ?? null, removeItem: (key:string) => { data.delete(key); }, setItem: (key:string,value:string) => { data.set(key,value); } };
  vi.stubGlobal("window", {}); vi.stubGlobal("localStorage", local);
  return { data, local };
}
afterEach(() => vi.unstubAllGlobals());
describe("资料保存与备份", () => {
  it("文字、图片、清单保存后可回读，删除只保留在备份中", async () => {
    storage(); await saveLibraryItem(item);
    expect(await listLibraryItems()).toEqual([item]);
    await saveLibraryItem({ ...item, content:"- [x] 皮肤" });
    expect((await listLibraryItems())[0].content).toBe("- [x] 皮肤");
    await saveLibraryItem({ ...item, deletedAt:"2026-10-24" });
    expect(await listLibraryItems()).toEqual([]);
    expect(await listLibraryItems(true)).toHaveLength(1);
  });
  it("备份导入保留图片和常驻标志", async () => {
    const { data } = storage();
    await importJsonBackup(JSON.stringify({version:1, events:[], stickyNotes:[{ id:"note",title:"长期",pinned:true,startDate:"" }],settings:{},libraryItems:[item]}));
    expect(JSON.parse(data.get(libraryKey)!)).toEqual([item]);
    expect([...data.values()].some(value => value.includes('"pinned":true'))).toBe(true);
  });
  it("图片格式错误时导入不改动旧资料", async () => {
    const { data } = storage(); await saveLibraryItem(item);
    const before = [...data];
    await expect(importJsonBackup(JSON.stringify({version:1,events:[],stickyNotes:[],libraryItems:[{...item,images:[{name:"x",dataUrl:"javascript:alert(1)"}]}]}))).rejects.toThrow();
    expect([...data]).toEqual(before);
  });
  it("中途容量错误时恢复所有原内容", async () => {
    const { data, local } = storage(); await saveLibraryItem(item);
    const before = [...data]; const write = local.setItem; let writes = 0;
    local.setItem = (key,value) => { if (++writes === 2) throw new Error("quota"); write(key,value); };
    await expect(importJsonBackup(JSON.stringify({version:1,events:[],stickyNotes:[],libraryItems:[]}))).rejects.toThrow("quota");
    expect([...data]).toEqual(before);
  });
});
