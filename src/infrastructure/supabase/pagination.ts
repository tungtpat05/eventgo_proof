export const BATCH_CHUNK_SIZE = 200;
export const POSTGREST_PAGE_SIZE = 1000;

export type PaginatedQueryResult<T> = {
  data: T[] | null;
  count: number | null;
  error: { message: string } | null;
};

export function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Fetches all rows matching a chunked PostgREST query using `{ count: 'exact' }`
 * and deterministic `.range()` pagination so server row caps (e.g. db-max-rows=1000)
 * cannot silently truncate counts.
 */
export async function fetchAllChunkRows<T>(
  tableLabel: string,
  fetchPage: (from: number, to: number) => PromiseLike<PaginatedQueryResult<T>>,
  pageSize = POSTGREST_PAGE_SIZE
): Promise<T[]> {
  const allRows: T[] = [];
  let offset = 0;

  while (true) {
    const { data, count, error } = await fetchPage(offset, offset + pageSize - 1);
    if (error) throw new Error(error.message);

    const page = data ?? [];
    allRows.push(...page);
    offset += page.length;

    if (count != null) {
      if (allRows.length >= count) {
        return allRows;
      }
      if (page.length === 0) {
        throw new Error(
          `Incomplete paginated result for ${tableLabel}: received ${allRows.length} of ${count} rows`
        );
      }
    } else if (page.length < pageSize) {
      return allRows;
    }
  }
}
