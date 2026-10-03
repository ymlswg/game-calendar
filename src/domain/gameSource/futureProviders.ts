import { FutureGameSourceProvider } from "./gameSource.provider";

export class FutureWebGameSourceProvider extends FutureGameSourceProvider {
  readonly id = "future-web";
  readonly label = "游戏官网来源";
}

export class FutureRSSProvider extends FutureGameSourceProvider {
  readonly id = "future-rss";
  readonly label = "RSS 来源";
}

export class FutureApiProvider extends FutureGameSourceProvider {
  readonly id = "future-api";
  readonly label = "公开 API / 自定义 JSON 来源";
}
