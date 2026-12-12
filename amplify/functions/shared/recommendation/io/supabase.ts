// F-17 PLAN-REC-01 PR-F: the smallest structural surface the recommendation
// I/O layer needs from a caller-scoped Supabase client. The handler narrows the
// real client to this interface at the boundary so tests can supply a fake
// without pulling database generics into the engine.

export type RecommendationRow = Record<string, unknown>;

export interface RecommendationQueryError {
  message: string;
  code?: string;
}

export interface RecommendationListResponse {
  data: RecommendationRow[] | null;
  error: RecommendationQueryError | null;
}

export interface RecommendationSingleResponse {
  data: RecommendationRow | null;
  error: RecommendationQueryError | null;
}

export interface RecommendationQuery
  extends PromiseLike<RecommendationListResponse> {
  select(columns: string): RecommendationQuery;
  eq(column: string, value: string | number | boolean | null): RecommendationQuery;
  in(column: string, values: Array<string | number>): RecommendationQuery;
  gte(column: string, value: string): RecommendationQuery;
  order(column: string, options: { ascending: boolean }): RecommendationQuery;
  limit(count: number): RecommendationQuery;
  insert(rows: RecommendationRow | RecommendationRow[]): RecommendationQuery;
  maybeSingle(): PromiseLike<RecommendationSingleResponse>;
}

export interface RecommendationDb {
  from(table: string): RecommendationQuery;
}

export class RecommendationQueryFailure extends Error {
  public readonly code: string | undefined;

  constructor(message: string, code?: string) {
    super(message);
    this.name = 'RecommendationQueryFailure';
    this.code = code;
  }
}

export async function loadRows(
  query: RecommendationQuery,
  reason: string,
): Promise<RecommendationRow[]> {
  const { data, error } = await query;
  if (error) throw new RecommendationQueryFailure(`${reason}: ${error.message}`, error.code);
  return Array.isArray(data) ? data.filter(isRow) : [];
}

export async function loadRow(
  query: RecommendationQuery,
  reason: string,
): Promise<RecommendationRow | null> {
  const { data, error } = await query.maybeSingle();
  if (error) throw new RecommendationQueryFailure(`${reason}: ${error.message}`, error.code);
  return isRow(data) ? data : null;
}

export async function insertRow(
  query: RecommendationQuery,
  reason: string,
): Promise<RecommendationRow | null> {
  const { data, error } = await query.maybeSingle();
  if (error) throw new RecommendationQueryFailure(`${reason}: ${error.message}`, error.code);
  return isRow(data) ? data : null;
}

function isRow(value: unknown): value is RecommendationRow {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
