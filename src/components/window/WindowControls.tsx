import { useEffect, useRef, useState } from "react";
import { FoldHorizontal, Lock, Settings, Unlock } from "lucide-react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { IconButton } from "../common/IconButton";
import { loadStoredWindowState, listenToNativeWindowChanges, listenToWindowMenuEvents, setNativeWindowLocked } from "../../tauri/windowClient";

export function WindowControls({ onOpenSettings, onToggleAutostart, onResetWidth, controls = true }: {
  onOpenSettings(): void; onToggleAutostart(): void; onResetWidth?(): void; controls?: boolean;
}) {
  const [locked, setLocked] = useState(false);
  const lockedRef = useRef(false);
  const native = "__TAURI_INTERNALS__" in window;
  const updateLock = (value: boolean) => { lockedRef.current = value; setLocked(value); document.body.dataset.windowLocked = String(value); };
  const toggle = () => {
    const value = !lockedRef.current;
    if (native) void setNativeWindowLocked(value).catch(console.error);
    else updateLock(value);
  };
  useEffect(() => {
    let cancelled = false;
    const disposers: (() => void)[] = [];
    const keep = (dispose: () => void) => cancelled ? dispose() : disposers.push(dispose);
    void loadStoredWindowState().then(state => { if (!cancelled) updateLock(state?.locked ?? false); }).catch(console.error);
    if (native) void listen<boolean>("window-lock-changed", event => updateLock(event.payload)).then(keep);
    void listenToNativeWindowChanges(() => lockedRef.current).then(keep);
    if (controls) void listenToWindowMenuEvents({ onToggleLock: toggle, onSettings: onOpenSettings, onAutostart: onToggleAutostart }).then(keep);
    return () => { cancelled = true; disposers.forEach(dispose => dispose()); };
  }, [onOpenSettings, onToggleAutostart, controls, native]);
  useEffect(() => {
    const down = (event: PointerEvent) => {
      if (!native || lockedRef.current || event.button !== 0 || !(event.target instanceof Element)) return;
      if (event.target.closest(".modal-backdrop")) return;
      const edge = event.target.closest<HTMLElement>("[data-window-edge]");
      const title = event.target.closest("[data-drag-handle]");
      if (!edge && (!title || event.target.closest("button,input,select,textarea,a"))) return;
      event.preventDefault();
      if (edge) void getCurrentWindow().startResizeDragging(edge.dataset.windowEdge as Parameters<ReturnType<typeof getCurrentWindow>["startResizeDragging"]>[0]).catch(console.error);
      else void getCurrentWindow().startDragging().catch(console.error);
    };
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [native]);
  return <>
    {controls ? <div className="window-controls">
      {onResetWidth && <IconButton label="恢复默认宽度" onClick={onResetWidth}><FoldHorizontal size={16} strokeWidth={1.8} /></IconButton>}
      <IconButton label={locked ? "解锁窗口" : "锁定窗口"} title={locked ? "解锁两栏：拖动标题移动，拖动边缘缩放" : "锁定两栏的位置和尺寸"} onClick={toggle}>
        {locked ? <Lock size={16} strokeWidth={1.8} /> : <Unlock size={16} strokeWidth={1.8} />}
      </IconButton>
      <IconButton label="设置" onClick={onOpenSettings}><Settings size={16} strokeWidth={1.8} /></IconButton>
    </div> : null}
    {native && !locked ? <div className="window-edges" aria-hidden="true">{["North", "South", "East", "West", "NorthEast", "NorthWest", "SouthEast", "SouthWest"].map(edge => <div key={edge} className={`window-edge edge-${edge}`} data-window-edge={edge} />)}</div> : null}
  </>;
}
