import type { Client, Query } from '../client';
import { Page } from '../page';
import type { JayikRecord } from '../types';

export abstract class Resource {
  constructor(protected readonly client: Client) {}

  protected async paginate(uri: string, query: Query = {}): Promise<Page> {
    return new Page(await this.client.get(uri, query));
  }

  /** Walk every page lazily, one request per page. */
  protected async *lazyPages(uri: string, query: Query = {}): AsyncGenerator<JayikRecord, void, undefined> {
    const current: Query = { ...query, take: query.take ?? 100 };
    let pageNumber = Math.trunc(Number(query.page ?? 1)) || 1;
    let page: Page;

    do {
      page = await this.paginate(uri, { ...current, page: pageNumber });

      yield* page.items;

      pageNumber++;
    } while (!page.isEmpty && page.hasMorePages);
  }

  protected async allPages(uri: string, query: Query = {}): Promise<JayikRecord[]> {
    const items: JayikRecord[] = [];

    for await (const item of this.lazyPages(uri, query)) {
      items.push(item);
    }

    return items;
  }
}
