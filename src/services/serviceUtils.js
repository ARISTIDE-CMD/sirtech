export const applyPagination = (query, page = 1, pageSize = 20) => {
  const safePage = Math.max(1, Number(page) || 1)
  const safeSize = Math.max(1, Number(pageSize) || 20)
  const from = (safePage - 1) * safeSize
  const to = from + safeSize - 1

  return query.range(from, to)
}

export const buildTextSearchOr = (columns = [], value = '') => {
  const term = String(value || '').trim()

  if (!term || columns.length === 0) return null

  const escaped = term.replace(/,/g, '\\,')
  return columns.map((column) => `${column}.ilike.%${escaped}%`).join(',')
}

export const toNumber = (value, fallback = 0) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}
