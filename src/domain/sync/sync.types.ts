export type SyncStatus = "local" | "pending" | "synced" | "conflict";

export interface SyncResult {
  status: SyncStatus;
  syncedAt?: string;
  message?: string;
}
