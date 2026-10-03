import { GameSourceContext, GameSourceResult } from "./gameSource.types";

export interface GameSourceProvider {
  readonly id: string;
  readonly label: string;
  readonly available: boolean;
  fetch(context: GameSourceContext): Promise<GameSourceResult>;
}

export abstract class FutureGameSourceProvider implements GameSourceProvider {
  abstract readonly id: string;
  abstract readonly label: string;
  readonly available = false;

  async fetch(_context: GameSourceContext): Promise<GameSourceResult> {
    throw new Error(`${this.label} 尚未在本地版启用`);
  }
}
