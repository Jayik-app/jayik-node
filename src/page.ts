import type { JayikRecord } from './types';

/** One page of a list endpoint (Laravel-style page object). */
export class Page<T = JayikRecord> implements Iterable<T> {
  /** The raw page object as returned by the API. */
  readonly raw: Record<string, any>;

  constructor(raw: unknown) {
    this.raw = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, any>) : {};
  }

  get items(): T[] {
    const data = this.raw.data;

    if (Array.isArray(data)) {
      return data;
    }

    return data !== null && typeof data === 'object' ? (Object.values(data) as T[]) : [];
  }

  get currentPage(): number {
    return Number(this.raw.current_page ?? 1);
  }

  get perPage(): number {
    return Number(this.raw.per_page ?? this.items.length);
  }

  /** Null when the list was requested with `simple` (no total count). */
  get total(): number | null {
    return this.raw.total != null ? Number(this.raw.total) : null;
  }

  get lastPage(): number | null {
    return this.raw.last_page != null ? Number(this.raw.last_page) : null;
  }

  get hasMorePages(): boolean {
    const last = this.lastPage;

    if (last !== null) {
      return this.currentPage < last;
    }

    if ('next_page_url' in this.raw) {
      return this.raw.next_page_url !== null;
    }

    return this.perPage > 0 && this.items.length >= this.perPage;
  }

  get isEmpty(): boolean {
    return this.items.length === 0;
  }

  /** Number of items on this page. */
  get length(): number {
    return this.items.length;
  }

  [Symbol.iterator](): Iterator<T> {
    return this.items[Symbol.iterator]();
  }

  toJSON(): Record<string, any> {
    return this.raw;
  }
}
