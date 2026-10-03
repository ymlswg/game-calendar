import { CalendarEvent } from "../event/event.types";
import { GameSourceProvider } from "./gameSource.provider";
import { GameSourceContext, GameSourceResult } from "./gameSource.types";

export class ManualGameSourceProvider implements GameSourceProvider {
  readonly id = "manual";
  readonly label = "手动录入";
  readonly available = true;

  constructor(private readonly events: CalendarEvent[]) {}

  async fetch(context: GameSourceContext): Promise<GameSourceResult> {
    return {
      providerId: this.id,
      fetchedAt: new Date().toISOString(),
      events: this.events.filter((event) => event.category === "game" && event.gameName === context.gameName)
    };
  }
}
