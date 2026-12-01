import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

interface UpdateInfo {
  currentVersion: string;
  update: { version: string; notes: string } | null;
}

export function useAppUpdate(checkAtStartup: boolean, notify: (message: string) => void) {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [checking, setChecking] = useState(false);
  const pending = useRef<Promise<UpdateInfo> | null>(null);

  const check = useCallback(() => {
    if (pending.current) return pending.current;
    setChecking(true);
    setInfo(null);
    pending.current = invoke<UpdateInfo>("check_app_update")
      .then(result => { setInfo(result); return result; })
      .finally(() => { pending.current = null; setChecking(false); });
    return pending.current;
  }, []);

  useEffect(() => {
    if (!checkAtStartup) return;
    let active = true;
    void check().then(({ update }) => {
      if (active && update) notify(`发现日历新版 ${update.version}，可在设置中更新`);
    }).catch(() => { /* The manual check reports connection errors. */ });
    return () => { active = false; };
  }, [checkAtStartup, check, notify]);

  return { info, checking, check };
}
