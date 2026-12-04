import type {
  MockFilter,
  MockOrder,
  MockQueryPayload,
  TableName,
} from "./mock-store";

type MockResult<T = unknown> = {
  data: T;
  error: Error | null;
  count?: number | null;
};

export type MockExecutor = {
  query: (payload: MockQueryPayload) => Promise<{
    data: unknown;
    error: { message: string } | null;
    count?: number | null;
  }>;
  rpc: (
    fn: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
  auth: (
    action:
      | "getUser"
      | "getClaims"
      | "signInWithPassword"
      | "signOut"
      | "resetPasswordForEmail"
      | "updateUser"
      | "exchangeCodeForSession",
    extra?: { email?: string },
  ) => Promise<{ data?: unknown; error: { message: string } | null }>;
};

function toError(err: { message: string } | null): Error | null {
  return err ? new Error(err.message) : null;
}

class MockQueryBuilder implements PromiseLike<MockResult> {
  private payload: MockQueryPayload;
  private executor: MockExecutor;

  constructor(table: TableName, executor: MockExecutor) {
    this.executor = executor;
    this.payload = {
      table,
      operation: "select",
      filters: [],
      orders: [],
      returning: false,
    };
  }

  select(columns?: string, options?: { count?: "exact" }) {
    if (this.payload.operation === "select") {
      this.payload.columns = columns;
      this.payload.count = options?.count ?? null;
    } else {
      this.payload.returning = true;
      this.payload.columns = columns;
    }
    return this;
  }

  insert(values: Record<string, unknown> | Record<string, unknown>[]) {
    this.payload.operation = "insert";
    this.payload.values = values;
    return this;
  }

  update(values: Record<string, unknown>) {
    this.payload.operation = "update";
    this.payload.values = values;
    return this;
  }

  upsert(
    values: Record<string, unknown> | Record<string, unknown>[],
    options?: { onConflict?: string },
  ) {
    this.payload.operation = "upsert";
    this.payload.values = values;
    this.payload.onConflict = options?.onConflict;
    return this;
  }

  delete() {
    this.payload.operation = "delete";
    return this;
  }

  eq(column: string, value: unknown) {
    this.addFilter({ type: "eq", column, value });
    return this;
  }

  is(column: string, value: unknown) {
    this.addFilter({ type: "is", column, value });
    return this;
  }

  not(column: string, operator: string, value: unknown) {
    this.addFilter({ type: "not", column, operator, value });
    return this;
  }

  in(column: string, values: unknown[]) {
    this.addFilter({ type: "in", column, values });
    return this;
  }

  gte(column: string, value: unknown) {
    this.addFilter({ type: "gte", column, value });
    return this;
  }

  lte(column: string, value: unknown) {
    this.addFilter({ type: "lte", column, value });
    return this;
  }

  lt(column: string, value: unknown) {
    this.addFilter({ type: "lt", column, value });
    return this;
  }

  ilike(column: string, pattern: string) {
    this.addFilter({ type: "ilike", column, pattern });
    return this;
  }

  or(expression: string) {
    this.addFilter({ type: "or", expression });
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    const order: MockOrder = {
      column,
      ascending: options?.ascending ?? true,
    };
    this.payload.orders.push(order);
    return this;
  }

  range(from: number, to: number) {
    this.payload.range = [from, to];
    return this;
  }

  limit(count: number) {
    this.payload.limit = count;
    return this;
  }

  single() {
    this.payload.single = "single";
    this.payload.returning = true;
    return this;
  }

  maybeSingle() {
    this.payload.single = "maybeSingle";
    this.payload.returning = true;
    return this;
  }

  private addFilter(filter: MockFilter) {
    this.payload.filters.push(filter);
  }

  private async execute(): Promise<MockResult> {
    const raw = await this.executor.query(this.payload);
    return {
      data: raw.data,
      error: toError(raw.error),
      count: raw.count ?? null,
    };
  }

  then<TResult1 = MockResult, TResult2 = never>(
    onfulfilled?: ((value: MockResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

export function createMockSupabaseClient(executor: MockExecutor) {
  return {
    from(table: TableName) {
      return new MockQueryBuilder(table, executor);
    },
    async rpc(fn: string, args: Record<string, unknown> = {}) {
      const raw = await executor.rpc(fn, args);
      return { data: raw.data, error: toError(raw.error) };
    },
    auth: {
      async getUser() {
        const raw = await executor.auth("getUser");
        return { data: raw.data, error: toError(raw.error) };
      },
      async getClaims() {
        const raw = await executor.auth("getClaims");
        return { data: raw.data, error: toError(raw.error) };
      },
      async signInWithPassword({ email }: { email: string; password: string }) {
        const raw = await executor.auth("signInWithPassword", { email });
        return { data: raw.data, error: toError(raw.error) };
      },
      async signOut() {
        const raw = await executor.auth("signOut");
        return { error: toError(raw.error) };
      },
      async resetPasswordForEmail(email: string) {
        const raw = await executor.auth("resetPasswordForEmail", { email });
        return { data: raw.data, error: toError(raw.error) };
      },
      async updateUser() {
        const raw = await executor.auth("updateUser");
        return { data: raw.data, error: toError(raw.error) };
      },
      async exchangeCodeForSession() {
        const raw = await executor.auth("exchangeCodeForSession");
        return { data: raw.data, error: toError(raw.error) };
      },
    },
  };
}
