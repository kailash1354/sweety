// Pagination for list endpoints.
//
// The readings list (and the doctor's patient-readings list) take two
// query parameters:
//   ?page=2&limit=10
// page starts at 1 and defaults to 1; limit defaults to 20 and is capped
// at 100, so one request can never ask for the whole table at once.
//
// This is a small "pure" function — numbers in, numbers out, no database
// — so it is easy to test (see tests/pagination.test.ts).

// The default page size, and the biggest page size we allow.
export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

// One parsed page of results: the page and limit to use, and how many
// rows to skip in the SQL query (OFFSET).
export interface Pagination {
  page: number;
  limit: number;
  offset: number;
}

// Read one whole number from a query value. Returns null when the value
// is missing, not a number, or not a whole number (for example "abc"
// or "2.5").
function parseWholeNumber(raw: unknown): number | null {
  if (typeof raw !== "string" || raw.trim() === "") return null;
  const value = Number(raw);
  if (!Number.isInteger(value)) return null;
  return value;
}

/**
 * Work out the page, limit and offset from the request's query.
 * Bad or missing values fall back to the defaults instead of erroring:
 * page 1 and limit 20. A limit above 100 is clamped to 100, and a
 * limit or page below 1 is treated as missing.
 */
export function parsePagination(query: {
  page?: unknown;
  limit?: unknown;
}): Pagination {
  const rawPage = parseWholeNumber(query.page);
  const rawLimit = parseWholeNumber(query.limit);

  // A page below 1 makes no sense, so fall back to page 1.
  const page = rawPage !== null && rawPage >= 1 ? rawPage : DEFAULT_PAGE;

  // A limit below 1 makes no sense, so fall back to 20. Above 100,
  // clamp it down to 100.
  let limit = rawLimit !== null && rawLimit >= 1 ? rawLimit : DEFAULT_LIMIT;
  if (limit > MAX_LIMIT) limit = MAX_LIMIT;

  // Page 1 skips 0 rows, page 2 skips `limit` rows, and so on.
  return { page, limit, offset: (page - 1) * limit };
}

// Work out how many pages there are in total, from the total row count.
export function totalPages(total: number, limit: number): number {
  if (total === 0) return 0;
  return Math.ceil(total / limit);
}
