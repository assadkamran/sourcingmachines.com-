const BATCH = 1000;

// The API returns at most 1000 rows at a time. The query needs a fixed order.
export async function allRows<Row>(
  fetchRange: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: Row[] | null; error: unknown }>,
): Promise<Row[]> {
  const rows: Row[] = [];
  while (true) {
    const { data, error } = await fetchRange(
      rows.length,
      rows.length + BATCH - 1,
    );
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < BATCH) return rows;
  }
}
