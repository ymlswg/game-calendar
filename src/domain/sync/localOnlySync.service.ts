import { SyncService } from "./sync.service";
import { SyncResult } from "./sync.types";

export class LocalOnlySyncService implements SyncService {
  readonly id = "local-only";
  readonly available = true;

  async sync(): Promise<SyncResult> {
    return { status: "local", syncedAt: new Date().toISOString(), message: "数据仅保存在本机" };
  }
}
