export interface DesktopModeAdapter {
  readonly id: string;
  readonly available: boolean;
  attach(): Promise<void>;
  detach(): Promise<void>;
}

export class PseudoDesktopModeAdapter implements DesktopModeAdapter {
  readonly id = "frameless-window";
  readonly available = true;

  async attach() {}
  async detach() {}
}

export class FutureWorkerWDesktopModeAdapter implements DesktopModeAdapter {
  readonly id = "workerw";
  readonly available = false;

  async attach() {
    throw new Error("WorkerW 桌面层集成尚未启用");
  }

  async detach() {}
}
