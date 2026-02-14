import { supabase } from '../lib/supabaseClient'
import { buildCacheKey, getOrSetCache, invalidateCacheByPrefix } from './cacheStore'
import { applyPagination, toNumber } from './serviceUtils'

const TABLE = 'payments'
const BASE_COLUMNS = 'id, student_id, amount, created_at'
const EXTENDED_COLUMNS = 'id, student_id, amount, payment_type, created_at'
const CACHE_PREFIX = 'payments'

const invalidatePaymentWriteCaches = () => {
  invalidateCacheByPrefix('payments')
  invalidateCacheByPrefix('students')
  invalidateCacheByPrefix('dashboard')
}

const isPaymentTypeColumnMissing = (error) => {
  const code = String(error?.code || '')
  const message = String(error?.message || '').toLowerCase()
  const details = String(error?.details || '').toLowerCase()
  const isPostgrestSchemaCacheError = code.startsWith('PGRST')

  if (code !== '42703' && !isPostgrestSchemaCacheError) return false
  return (
    message.includes('schema cache') ||
    details.includes('schema cache') ||
    message.includes('payment_type') ||
    details.includes('payment_type')
  )
}

const normalizePayment = (row) => ({
  ...row,
  payment_type: row?.payment_type ?? null,
})

const sanitizeLegacyPayload = (payload = {}) => ({
  student_id: payload.student_id,
  amount: payload.amount,
})

const getSelectWithStudent = (columns) => `${columns}, students ( id, first_name, last_name )`

export const listPayments = async ({
  studentId = null,
  fromDate = null,
  toDate = null,
  page = 1,
  pageSize = 20,
  orderBy = 'created_at',
  ascending = false,
} = {}) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:list`, {
    studentId,
    fromDate,
    toDate,
    page,
    pageSize,
    orderBy,
    ascending,
  })

  return getOrSetCache(cacheKey, async () => {
    const runQuery = async (selectColumns) => {
      let query = supabase
        .from(TABLE)
        .select(getSelectWithStudent(selectColumns), { count: 'exact' })
        .order(orderBy, { ascending })

      if (studentId) query = query.eq('student_id', studentId)
      if (fromDate) query = query.gte('created_at', fromDate)
      if (toDate) query = query.lte('created_at', toDate)

      query = applyPagination(query, page, pageSize)
      return query
    }

    const extendedResult = await runQuery(EXTENDED_COLUMNS)
    if (!extendedResult.error) {
      return {
        data: (extendedResult.data ?? []).map(normalizePayment),
        count: extendedResult.count ?? 0,
        page,
        pageSize,
      }
    }

    if (!isPaymentTypeColumnMissing(extendedResult.error)) throw extendedResult.error

    const legacyResult = await runQuery(BASE_COLUMNS)
    if (legacyResult.error) throw legacyResult.error

    return {
      data: (legacyResult.data ?? []).map(normalizePayment),
      count: legacyResult.count ?? 0,
      page,
      pageSize,
    }
  })
}

export const getPaymentById = async (id) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:byId`, { id })

  return getOrSetCache(cacheKey, async () => {
    const extendedResult = await supabase.from(TABLE).select(EXTENDED_COLUMNS).eq('id', id).single()
    if (!extendedResult.error) return normalizePayment(extendedResult.data)

    if (!isPaymentTypeColumnMissing(extendedResult.error)) throw extendedResult.error

    const legacyResult = await supabase.from(TABLE).select(BASE_COLUMNS).eq('id', id).single()
    if (legacyResult.error) throw legacyResult.error

    return normalizePayment(legacyResult.data)
  })
}

export const createPayment = async (payload) => {
  const extendedResult = await supabase.from(TABLE).insert(payload).select(EXTENDED_COLUMNS).single()
  if (!extendedResult.error) {
    invalidatePaymentWriteCaches()
    return normalizePayment(extendedResult.data)
  }

  if (!isPaymentTypeColumnMissing(extendedResult.error)) throw extendedResult.error

  const legacyPayload = sanitizeLegacyPayload(payload)
  const legacyResult = await supabase.from(TABLE).insert(legacyPayload).select(BASE_COLUMNS).single()
  if (legacyResult.error) throw legacyResult.error

  invalidatePaymentWriteCaches()
  return normalizePayment(legacyResult.data)
}

export const updatePayment = async (id, payload) => {
  const extendedResult = await supabase.from(TABLE).update(payload).eq('id', id).select(EXTENDED_COLUMNS).single()
  if (!extendedResult.error) {
    invalidatePaymentWriteCaches()
    return normalizePayment(extendedResult.data)
  }

  if (!isPaymentTypeColumnMissing(extendedResult.error)) throw extendedResult.error

  const legacyPayload = sanitizeLegacyPayload(payload)
  const legacyResult = await supabase.from(TABLE).update(legacyPayload).eq('id', id).select(BASE_COLUMNS).single()
  if (legacyResult.error) throw legacyResult.error

  invalidatePaymentWriteCaches()
  return normalizePayment(legacyResult.data)
}

export const deletePayment = async (id) => {
  const { error } = await supabase.from(TABLE).delete().eq('id', id)
  if (error) throw error
  invalidatePaymentWriteCaches()
}

export const getTotalRevenue = async ({ fromDate = null, toDate = null } = {}) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:totalRevenue`, { fromDate, toDate })

  return getOrSetCache(cacheKey, async () => {
    let query = supabase.from(TABLE).select('amount')

    if (fromDate) query = query.gte('created_at', fromDate)
    if (toDate) query = query.lte('created_at', toDate)

    const { data, error } = await query
    if (error) throw error

    return (data ?? []).reduce((sum, row) => sum + toNumber(row.amount), 0)
  })
}

export const getPaymentsByStudent = async (studentId) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:byStudent`, { studentId })

  return getOrSetCache(cacheKey, async () => {
    const extendedResult = await supabase
      .from(TABLE)
      .select(EXTENDED_COLUMNS)
      .eq('student_id', studentId)
      .order('created_at', { ascending: false })

    if (!extendedResult.error) return (extendedResult.data ?? []).map(normalizePayment)
    if (!isPaymentTypeColumnMissing(extendedResult.error)) throw extendedResult.error

    const legacyResult = await supabase
      .from(TABLE)
      .select(BASE_COLUMNS)
      .eq('student_id', studentId)
      .order('created_at', { ascending: false })

    if (legacyResult.error) throw legacyResult.error
    return (legacyResult.data ?? []).map(normalizePayment)
  })
}

export const getPaymentsByStudentIds = async (studentIds = []) => {
  const ids = [...new Set((studentIds ?? []).filter(Boolean))]
  if (ids.length === 0) return []
  const sortedIds = [...ids].sort()
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:byStudentIds`, { studentIds: sortedIds })

  return getOrSetCache(cacheKey, async () => {
    const extendedResult = await supabase
      .from(TABLE)
      .select(EXTENDED_COLUMNS)
      .in('student_id', ids)
      .order('created_at', { ascending: false })

    if (!extendedResult.error) return (extendedResult.data ?? []).map(normalizePayment)
    if (!isPaymentTypeColumnMissing(extendedResult.error)) throw extendedResult.error

    const legacyResult = await supabase
      .from(TABLE)
      .select(BASE_COLUMNS)
      .in('student_id', ids)
      .order('created_at', { ascending: false })

    if (legacyResult.error) throw legacyResult.error
    return (legacyResult.data ?? []).map(normalizePayment)
  })
}

export const getPaymentSummariesByStudentIds = async (studentIds = []) => {
  const ids = [...new Set((studentIds ?? []).filter(Boolean))]
  if (ids.length === 0) return {}
  const sortedIds = [...ids].sort()
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:summariesByStudentIds`, { studentIds: sortedIds })

  return getOrSetCache(cacheKey, async () => {
    const payments = await getPaymentsByStudentIds(ids)
    const initial = ids.reduce((acc, studentId) => {
      acc[studentId] = {
        totalPaid: 0,
        paymentsCount: 0,
        latestPaymentType: null,
        latestPaymentDate: null,
      }
      return acc
    }, {})

    for (const payment of payments) {
      const studentId = payment.student_id
      const summary = initial[studentId]
      if (!summary) continue

      summary.totalPaid += toNumber(payment.amount)
      summary.paymentsCount += 1

      if (!summary.latestPaymentDate || String(payment.created_at) > String(summary.latestPaymentDate)) {
        summary.latestPaymentDate = payment.created_at
        summary.latestPaymentType = payment.payment_type ?? null
      }
    }

    const normalized = {}
    for (const studentId of ids) {
      const summary = initial[studentId]
      normalized[studentId] = {
        totalPaid: Number(summary.totalPaid.toFixed(2)),
        paymentsCount: summary.paymentsCount,
        latestPaymentType: summary.latestPaymentType,
      }
    }

    return normalized
  })
}

export const getRecentPayments = async (limit = 10) => {
  const safeLimit = Math.max(1, Number(limit) || 10)
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:recent`, { limit: safeLimit })

  return getOrSetCache(cacheKey, async () => {
    const extendedResult = await supabase
      .from(TABLE)
      .select(getSelectWithStudent(EXTENDED_COLUMNS))
      .order('created_at', { ascending: false })
      .limit(safeLimit)

    if (!extendedResult.error) return (extendedResult.data ?? []).map(normalizePayment)
    if (!isPaymentTypeColumnMissing(extendedResult.error)) throw extendedResult.error

    const legacyResult = await supabase
      .from(TABLE)
      .select(getSelectWithStudent(BASE_COLUMNS))
      .order('created_at', { ascending: false })
      .limit(safeLimit)

    if (legacyResult.error) throw legacyResult.error
    return (legacyResult.data ?? []).map(normalizePayment)
  })
}
