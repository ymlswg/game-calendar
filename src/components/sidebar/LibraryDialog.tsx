import { ChangeEvent, ClipboardEvent, DragEvent, useEffect, useRef, useState } from "react";
import { ArrowLeft, FilePlus2, ImagePlus, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Modal } from "../common/Modal";
import { GamePreset } from "../../domain/settings/settings.types";
import { imageFromFile, LibraryImage, LibraryItem, listLibraryItems, saveLibraryItem, toggleChecklistLine } from "../../domain/library/library";

const fresh = (): LibraryItem => ({ id: crypto.randomUUID(), title: "", content: "", gameName: "", images: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });

export function LibraryDialog({ open, games, onClose, detailId, editId, onOpenItem, onEditItem }: {
  open: boolean; games: GamePreset[]; onClose(): void; detailId?: string; editId?: string;
  onOpenItem?(id: string): Promise<unknown>; onEditItem?(id: string): Promise<unknown>;
}) {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [query, setQuery] = useState("");
  const [game, setGame] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | undefined>(detailId);
  const [draft, setDraft] = useState<LibraryItem>();
  const [zoomImage, setZoomImage] = useState<LibraryImage>();
  const [zoom, setZoom] = useState(100);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const active = items.find(item => item.id === selected);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(""); setSelected(detailId); setDraft(undefined); setZoomImage(undefined); setDeleting(false); setQuery(""); setGame(null);
    working.current = true; setBusy(true);
    listLibraryItems().then(next => { if (!cancelled) {
      setItems(next);
      if (editId) setDraft(next.find(item => item.id === editId));
    } }).catch(cause => { if (!cancelled) setError(String(cause)); })
      .finally(() => { working.current = false; if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
  }, [open, detailId, editId]);

  useEffect(() => {
    if (!open || !("__TAURI_INTERNALS__" in window)) return;
    let disposed = false;
    let unlisten = () => {};
    const refresh = () => { void listLibraryItems().then(next => { if (!disposed) setItems(next); }).catch(cause => { if (!disposed) setError(String(cause)); }); };
    void listen("library-data-changed", refresh).then(cleanup => { if (disposed) cleanup(); else { unlisten = cleanup; refresh(); } }).catch(cause => { if (!disposed) setError(String(cause)); });
    return () => { disposed = true; unlisten(); };
  }, [open]);

  const persist = async (item: LibraryItem) => {
    if (working.current) return;
    working.current = true; setBusy(true); setError("");
    const updated = { ...item, updatedAt: new Date().toISOString() };
    try {
      await saveLibraryItem(updated);
      setItems(current => [updated, ...current.filter(entry => entry.id !== updated.id)].filter(entry => !entry.deletedAt));
      setDraft(undefined); setDeleting(false); setSelected(updated.deletedAt || onOpenItem ? undefined : updated.id);
      if (detailId && updated.deletedAt) onClose();
    } catch (cause) { setError(String(cause)); }
    finally { working.current = false; setBusy(false); }
  };

  const addFiles = async (files: File[]) => {
    if (!files.length || working.current) return;
    working.current = true; setBusy(true); setError("");
    try {
      const next = { ...(draft || fresh()), images: [...(draft?.images || [])] };
      if (files.filter(file => !/\.(txt|md)$/i.test(file.name)).length + next.images.length > 8) throw new Error("每份资料最多 8 张图片，请分开保存。");
      for (const file of files) {
        if (/\.(txt|md)$/i.test(file.name)) {
          if (file.size > 300000) throw new Error(`${file.name} 超过 300 KB，请拆分文件。`);
          const content = await file.text();
          next.content += `${next.content ? "\n\n" : ""}${content}`;
        } else next.images.push(await imageFromFile(file));
        if (!next.title) next.title = file.name.replace(/\.[^.]+$/, "") || "图片资料";
      }
      if (next.content.length > 100000) throw new Error("内容超过十万字，请分开保存。");
      setDraft(next); setZoomImage(undefined); setDeleting(false);
    } catch (cause) { setError(String(cause)); }
    finally { working.current = false; setBusy(false); }
  };
  const chooseFiles = (event: ChangeEvent<HTMLInputElement>) => { const files = Array.from(event.target.files || []); event.target.value = ""; void addFiles(files); };
  const drop = (event: DragEvent) => { event.preventDefault(); void addFiles(Array.from(event.dataTransfer.files)); };
  const paste = (event: ClipboardEvent) => {
    const images = Array.from(event.clipboardData.files).filter(file => file.type.startsWith("image/"));
    if (images.length) { event.preventDefault(); void addFiles(images); }
  };
  const back = () => { if (busy) return; setError(""); setDeleting(false); if (zoomImage) setZoomImage(undefined); else if (draft) setDraft(undefined); else if (detailId) onClose(); else setSelected(undefined); };
  const gameNames = [...new Set([...games.map(entry => entry.name), ...items.map(item => item.gameName)].filter(Boolean))];
  const visible = items.filter(item => (game === null || item.gameName === game) && `${item.title}\n${item.content}\n${item.gameName}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));

  return <Modal open={open} title="资料夹" className="library-dialog" nativeWindow={!!detailId} onClose={() => { if (!busy) onClose(); }}>
    <div className="library-content" onDragOver={event => { if (!detailId && event.dataTransfer.types.includes("Files")) event.preventDefault(); }} onDrop={detailId ? undefined : drop} onPaste={detailId ? undefined : paste} aria-busy={busy}>
      <div className="library-toolbar">
        {selected || draft || zoomImage ? <button type="button" disabled={busy} onClick={back}><ArrowLeft size={14} />返回</button> : null}
        {!detailId && !zoomImage && !draft ? <button type="button" disabled={busy} onClick={() => { setDraft(fresh()); setError(""); setDeleting(false); }}><Plus size={14} />新建</button> : null}
        {!detailId && !zoomImage ? <button type="button" disabled={busy} title="TXT、Markdown 或图片；单张图片不超过 8 MB" onClick={() => fileInput.current?.click()}><FilePlus2 size={14} />{draft ? "添加文件" : "导入文件"}</button> : null}
        <input ref={fileInput} type="file" className="sr-only" multiple accept=".txt,.md,.png,.jpg,.jpeg,.webp" aria-label="导入资料文件" onChange={chooseFiles} />
        {busy ? <span role="status">处理中…</span> : null}
      </div>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {zoomImage ? <section className="library-image-view">
        <label><input type="range" aria-label="图片缩放" min="25" max="300" step="25" value={zoom} onChange={event => setZoom(Number(event.target.value))} />{zoom}%</label>
        <div className="library-image-scroll"><img src={zoomImage.dataUrl} alt={zoomImage.name} style={{ width: `${zoom}%`, maxWidth: "none" }} /></div>
      </section> : draft ? <form className="editor-form library-editor" onSubmit={event => { event.preventDefault(); void persist({ ...draft, title: draft.title.trim() }); }}>
        <label className="field field-wide"><span>标题</span><input autoFocus required disabled={busy} maxLength={200} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} /></label>
        <label className="field field-wide"><span>所属游戏</span><select disabled={busy} value={draft.gameName} onChange={event => setDraft({ ...draft, gameName: event.target.value })}>
          <option value="">通用资料</option>{[...new Set([...games.map(entry => entry.name), ...(draft.gameName ? [draft.gameName] : [])])].filter(Boolean).map(name => <option value={name} key={name}>{name}</option>)}
        </select></label>
        <label className="field field-wide"><span>内容</span><textarea disabled={busy} rows={7} maxLength={100000} placeholder="写下清单、攻略或链接" value={draft.content} onChange={event => setDraft({ ...draft, content: event.target.value })} /></label>
        <div className="field-wide"><button type="button" disabled={busy} onClick={() => setDraft({ ...draft, content: `${draft.content}${draft.content && !draft.content.endsWith("\n") ? "\n" : ""}- [ ] ` })}>添加清单项</button></div>
        <div className="library-images field-wide">{draft.images.map((picture, index) => <figure key={index}>
          <img src={picture.dataUrl} alt={picture.name} /><figcaption>{picture.name}</figcaption>
          <button type="button" disabled={busy} aria-label={`移除图片 ${picture.name}`} onClick={() => setDraft({ ...draft, images: draft.images.filter((_, i) => i !== index) })}><Trash2 size={13} /></button>
        </figure>)}</div>
        {!draft.images.length ? <p className="empty-copy field-wide">拖入或粘贴图片</p> : null}
        <footer className="editor-actions field-wide"><button type="button" disabled={busy} onClick={back}>取消</button><button type="submit" className="primary-action" disabled={busy}><Save size={14} />保存</button></footer>
      </form> : active ? <section className="library-detail">
        <div className="section-heading"><h3>{active.title}</h3><div className="library-toolbar">
          <button type="button" disabled={busy} onClick={() => { if (onEditItem) void onEditItem(active.id).catch(cause => setError(String(cause))); else { setDraft({ ...active, images: [...active.images] }); setDeleting(false); } }}><Pencil size={14} />编辑</button>
          <button type="button" disabled={busy} onClick={() => setDeleting(true)}><Trash2 size={14} />删除</button>
        </div></div>
        {deleting ? <div className="import-confirmation"><p>删除“{active.title}”？</p><button disabled={busy} onClick={() => setDeleting(false)}>取消</button><button className="danger-action" disabled={busy} onClick={() => void persist({ ...active, deletedAt: new Date().toISOString() })}>删除</button></div> : null}
        {active.gameName ? <p className="empty-copy">{active.gameName}</p> : null}
        <div className="library-text">{active.content.split("\n").map((line, index) => {
          const check = /^\s*[-*] \[([ xX])\]\s?(.*)$/.exec(line);
          if (check) return <label className="library-check" key={index}><input type="checkbox" disabled={busy} checked={check[1].toLowerCase() === "x"} onChange={event => void persist({ ...active, content: toggleChecklistLine(active.content, index, event.target.checked) })} /><span>{check[2]}</span></label>;
          if (/^https?:\/\/\S+$/.test(line.trim())) return <p key={index}><a href={line.trim()} target="_blank" rel="noreferrer" onClick={event => {
            if ("__TAURI_INTERNALS__" in window) { event.preventDefault(); void invoke("plugin:opener|open_url", { url: line.trim(), with: null }).catch(cause => setError(String(cause))); }
          }}>{line}</a></p>;
          return <p key={index}>{line || "\u00a0"}</p>;
        })}</div>
        <div className="library-detail-images">{active.images.map((picture, index) => <button key={index} type="button" className="library-picture" aria-label={`放大 ${picture.name}`} onClick={() => { setZoomImage(picture); setZoom(100); }}><img src={picture.dataUrl} alt={picture.name} /></button>)}</div>
      </section> : detailId ? <p className="empty-copy">{busy ? "正在读取资料…" : "该资料已删除或不存在"}</p> : <>
        <div className="library-search"><input aria-label="搜索资料" placeholder="搜索资料" value={query} onChange={event => setQuery(event.target.value)} /><select aria-label="筛选资料游戏" value={game === null ? "all" : JSON.stringify(game)} onChange={event => setGame(event.target.value === "all" ? null : JSON.parse(event.target.value))}><option value="all">全部资料</option><option value={'""'}>通用资料</option>{gameNames.map(name => <option value={JSON.stringify(name)} key={name}>{name}</option>)}</select></div>
        <div className="library-list">{visible.map(item => <button type="button" className="library-card" key={item.id} aria-label={`打开资料 ${item.title}`} onClick={() => { setDeleting(false); setError(""); if (onOpenItem) void onOpenItem(item.id).catch(cause => setError(String(cause))); else setSelected(item.id); }}>
          {item.images[0] ? <img loading="lazy" src={item.images[0].dataUrl} alt="" /> : <ImagePlus size={24} aria-hidden="true" />}
          <strong>{item.title}</strong>{game === null ? <span>{item.gameName || "通用资料"}</span> : null}<p>{item.content.slice(0, 80)}</p>
        </button>)}</div>
        {!busy && !visible.length ? <p className="empty-copy">{query || game !== null ? "未找到资料" : "拖入文件或新建资料"}</p> : null}
      </>}
    </div>
  </Modal>;
}
