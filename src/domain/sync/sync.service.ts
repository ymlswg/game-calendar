import { SyncResult } from "./sync.types";

export interface SyncService {
  readonly id: string;
  readonly available: boolean;
  sync(): Promise<SyncResult>;
}

export class FutureCloudSyncService implements SyncService {
  readonly id = "future-cloud";
  readonly available = false;

  async sync(): Promise<SyncResult> {
    throw new Error("云同步尚未启用；当前版本只保存本地数据");
  }
}
