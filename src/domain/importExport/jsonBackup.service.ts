import { exportJsonBackup, importJsonBackup } from "../../tauri/dataClient";

export const jsonBackupService = {
  export: exportJsonBackup,
  import: importJsonBackup
};
