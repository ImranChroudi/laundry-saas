/**
 * Minimal in-memory stand-in for the parts of the Supabase JS client used by
 * `src/actions/orders.ts`.
 *
 * The real client builds PostgREST queries lazily and only executes them when
 * awaited (or when `single` / `maybeSingle` is called). This fake mirrors that:
 * every builder is a thenable, and the scripted result for the
 * `${table}:${operation}` pair is consumed the moment the operation is chosen.
 *
 * Nothing here touches the network, a database, or Supabase.
 */

export type DbError = {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
};

export type DbResult = {
  data?: unknown;
  error?: DbError | null;
  count?: number | null;
};

const EMPTY_RESULT: DbResult = { data: null, error: null, count: 0 };

export type FilterCall = { method: string; args: unknown[] };

/** A scripted query builder. Awaiting it resolves to the scripted result. */
export class FakeQuery implements PromiseLike<DbResult> {
  readonly table: string;
  /** `select` | `insert` | `update` | `delete`, set by the first such call. */
  operation: string | null = null;
  /** Payload passed to `insert` / `update`. */
  payload: unknown;
  /** Every filter/transform call made on the builder, in order. */
  readonly filters: FilterCall[] = [];
  /** Columns requested by `select(...)`. */
  selected: unknown[] | null = null;

  private readonly db: FakeDb;
  private result: DbResult | null = null;

  constructor(db: FakeDb, table: string) {
    this.db = db;
    this.table = table;
  }

  private start(operation: string, payload?: unknown): this {
    if (!this.operation) {
      this.operation = operation;
      this.payload = payload;
      this.result = this.db.take(`${this.table}:${operation}`);
      this.db.register(this);
    }
    return this;
  }

  select(...args: unknown[]): this {
    if (!this.operation) this.start("select");
    this.selected = args;
    return this;
  }

  insert(values: unknown): this {
    return this.start("insert", values);
  }

  update(values: unknown): this {
    return this.start("update", values);
  }

  delete(): this {
    return this.start("delete");
  }

  eq(column: string, value: unknown): this {
    return this.record("eq", column, value);
  }

  neq(column: string, value: unknown): this {
    return this.record("neq", column, value);
  }

  is(column: string, value: unknown): this {
    return this.record("is", column, value);
  }

  not(column: string, operator: string, value: unknown): this {
    return this.record("not", column, operator, value);
  }

  in(column: string, values: unknown[]): this {
    return this.record("in", column, values);
  }

  contains(column: string, value: unknown): this {
    return this.record("contains", column, value);
  }

  or(filter: string): this {
    return this.record("or", filter);
  }

  gte(column: string, value: unknown): this {
    return this.record("gte", column, value);
  }

  lte(column: string, value: unknown): this {
    return this.record("lte", column, value);
  }

  lt(column: string, value: unknown): this {
    return this.record("lt", column, value);
  }

  order(column: string, options?: unknown): this {
    return this.record("order", column, options);
  }

  limit(count: number): this {
    return this.record("limit", count);
  }

  range(from: number, to: number): this {
    return this.record("range", from, to);
  }

  single(): Promise<DbResult> {
    return Promise.resolve(this.resultOrEmpty());
  }

  maybeSingle(): Promise<DbResult> {
    return Promise.resolve(this.resultOrEmpty());
  }

  then<TResult1 = DbResult, TResult2 = never>(
    onfulfilled?:
      | ((value: DbResult) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.resultOrEmpty()).then(onfulfilled, onrejected);
  }

  /** Values passed to a given filter method for a given column. */
  filterValues(method: string, column: string): unknown[] {
    return this.filters
      .filter((call) => call.method === method && call.args[0] === column)
      .map((call) => call.args[1]);
  }

  hasFilter(method: string, column: string, value: unknown): boolean {
    return this.filterValues(method, column).some(
      (candidate) => candidate === value,
    );
  }

  private record(method: string, ...args: unknown[]): this {
    this.filters.push({ method, args });
    return this;
  }

  private resultOrEmpty(): DbResult {
    return this.result ?? EMPTY_RESULT;
  }
}

/** Scriptable fake client: `from`, `rpc` and an audit trail of queries. */
export class FakeDb {
  private readonly queues = new Map<string, DbResult[]>();
  private readonly rpcQueues = new Map<string, DbResult[]>();
  readonly queries: FakeQuery[] = [];
  readonly rpcCalls: Array<{ name: string; args: unknown }> = [];

  /** Replace the scripted results for a `${table}:${operation}` key. */
  script(key: string, ...results: DbResult[]): this {
    this.queues.set(key, [...results]);
    return this;
  }

  /** Replace the scripted results for an RPC call. */
  scriptRpc(name: string, ...results: DbResult[]): this {
    this.rpcQueues.set(name, [...results]);
    return this;
  }

  take(key: string): DbResult {
    const queue = this.queues.get(key);
    if (queue && queue.length > 0) return queue.shift() as DbResult;
    return EMPTY_RESULT;
  }

  register(query: FakeQuery): void {
    this.queries.push(query);
  }

  from(table: string): FakeQuery {
    return new FakeQuery(this, table);
  }

  rpc(name: string, args?: unknown): Promise<DbResult> {
    this.rpcCalls.push({ name, args });
    const queue = this.rpcQueues.get(name);
    if (queue && queue.length > 0) return Promise.resolve(queue.shift() as DbResult);
    return Promise.resolve({ data: null, error: null });
  }

  /** All recorded queries, optionally filtered by table and operation. */
  find(table: string, operation?: string): FakeQuery[] {
    return this.queries.filter(
      (query) =>
        query.table === table &&
        (operation === undefined || query.operation === operation),
    );
  }

  last(table: string, operation?: string): FakeQuery | undefined {
    const matches = this.find(table, operation);
    return matches[matches.length - 1];
  }

  /** The single recorded query for `table:operation`, failing the test if absent. */
  expectOne(table: string, operation: string): FakeQuery {
    const matches = this.find(table, operation);
    if (matches.length !== 1) {
      throw new Error(
        `Expected exactly one ${operation} query on "${table}", found ${matches.length}`,
      );
    }
    return matches[0];
  }

  /** Payloads of every recorded insert/update for a table. */
  payloads(table: string, operation: "insert" | "update"): unknown[] {
    return this.find(table, operation).map((query) => query.payload);
  }
}
