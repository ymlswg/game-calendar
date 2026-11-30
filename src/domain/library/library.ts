import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";

export interface LibraryImage { name: string; dataUrl: string; }
export interface LibraryItem {
  id: string;
  title: string;
  content: string;
  gameName: string;
  images: LibraryImage[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}
export const libraryKey = "desktop-calendar-widget:library";
export const maxImageBytes = 8 * 1024 * 1024;
export const maxItemBytes = 16 * 1024 * 1024;

export function validateLibraryItem(item: LibraryItem) {
  if (!item || typeof item.id !== "string" || !item.id || typeof item.title !== "string" || !item.title.trim() || item.title.length > 200 ||
      typeof item.content !== "string" || item.content.length > 100000 || typeof item.gameName !== "string" ||
      typeof item.createdAt !== "string" || typeof item.updatedAt !== "string" ||
      (item.deletedAt != null && typeof item.deletedAt !== "string") ||
      !Array.isArray(item.images) || item.images.length > 8) throw new Error("资料格式无效：请填写标题，正文最多十万字，图片最多 8 张。");
  for (const image of item.images) {
    if (!image || typeof image.name !== "string" || typeof image.dataUrl !== "string" ||
        !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(image.dataUrl) ||
        image.dataUrl.length > Math.ceil(maxImageBytes / 3) * 4 + 30) throw new Error("图片格式无效，仅支持 8 MB 以内的 PNG、JPG、WebP。");
  }
  if (new TextEncoder().encode(JSON.stringify(item)).length > maxItemBytes) throw new Error("单份资料超过 16 MB，请分成多份保存。");
}

export async function listLibraryItems(includeDeleted = false): Promise<LibraryItem[]> {
  const items: LibraryItem[] = "__TAURI_INTERNALS__" in window ? await invoke("list_library_items", { includeDeleted })
    : JSON.parse(localStorage.getItem(libraryKey) || "[]");
  if (!Array.isArray(items)) throw new Error("资料数据格式无效");
  items.forEach(validateLibraryItem);
  return items.filter(item => includeDeleted || !item.deletedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveLibraryItem(item: LibraryItem) {
  validateLibraryItem(item);
  if ("__TAURI_INTERNALS__" in window) { await invoke("upsert_library_item", { item }); await emit("library-data-changed"); }
  else {
    const items = await listLibraryItems(true);
    localStorage.setItem(libraryKey, JSON.stringify([...items.filter(existing => existing.id !== item.id), item]));
  }
}

export async function imageFromFile(file: File): Promise<LibraryImage> {
  if (file.size > maxImageBytes) throw new Error(`${file.name} 超过 8 MB，请缩小后添加。`);
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const mime = header[0] === 137 && header[1] === 80 && header[2] === 78 && header[3] === 71 && header[4] === 13 && header[5] === 10 && header[6] === 26 && header[7] === 10 ? "image/png"
    : header[0] === 255 && header[1] === 216 && header[2] === 255 ? "image/jpeg"
    : String.fromCharCode(...header.slice(0, 4)) === "RIFF" && String.fromCharCode(...header.slice(8, 12)) === "WEBP" ? "image/webp" : "";
  if (!mime) throw new Error(`${file.name} 不是支持的图片，请使用 PNG、JPG 或 WebP。`);
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`无法读取 ${file.name}`));
    reader.readAsDataURL(new Blob([file], { type: mime }));
  });
  // Decode once before storing, so corrupt files never become broken cards.
  await new Promise<void>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve();
    image.onerror = () => reject(new Error(`${file.name} 无法显示，图片可能已损坏。`));
    image.src = dataUrl;
  });
  return { name: file.name || "粘贴的图片.png", dataUrl };
}

export function toggleChecklistLine(content: string, index: number, checked: boolean) {
  return content.split("\n").map((line, i) => i === index ? line.replace(/^(\s*[-*] \[)[ xX](\])/, `$1${checked ? "x" : " "}$2`) : line).join("\n");
}
