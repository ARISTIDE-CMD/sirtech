import { supabase } from '../lib/supabaseClient'
import { buildCacheKey, getOrSetCache, invalidateCacheByPrefix } from './cacheStore'
import { applyPagination, toNumber } from './serviceUtils'

const TABLE = 'payments'
const BASE_COLUMNS = 'id, student_id, amount, created_at'
const ENROLLMENT_BASE_COLUMNS = 'id, student_id, enrollment_id, amount, created_at'
const TYPE_COLUMNS = 'id, student_id, amount, payment_type, created_at'
const EXTENDED_COLUMNS = 'id, student_id, enrollment_id, amount, payment_type, created_at'
const CACHE_PREFIX = 'payments'

const invalidatePaymentWriteCaches = () => {
  invalidateCacheByPrefix('payments')
  invalidateCacheByPrefix('students')
  invalidateCacheByPrefix('enrollments')
  invalidateCacheByPrefix('dashboard')
}

const isMissingColumn = (error, column) => {
  const code = String(error?.code || '')
  const message = String(error?.message || '').toLowerCase()
  const details = String(error?.details || '').toLowerCase()
  const isPostgrestSchemaCacheError = code.startsWith('PGRST')

  if (code !== '42703' && !isPostgrestSchemaCacheError) return false
  return (
    message.includes('schema cache') ||
    details.includes('schema cache') ||
    message.includes(column) ||
    details.includes(column)
  )
}

const normalizePayment = (row) => ({
  ...row,
  payment_type: row?.payment_type ?? null,
  enrollment_id: row?.enrollment_id ?? null,
})

const sanitizeTypePayload = (payload = {}) => ({
  student_id: payload.student_id,
  amount: payload.amount,
  payment_type: payload.payment_type,
})

const sanitizeEnrollmentPayload = (payload = {}) => ({
  student_id: payload.student_id,
  enrollment_id: payload.enrollment_id,
  amount: payload.amount,
})

const sanitizeLegacyPayload = (payload = {}) => ({
  student_id: payload.student_id,
  amount: payload.amount,
})

const getSelectWithStudent = (columns) => `${columns}, students ( id, first_name, last_name )`

const runListWithFallback = async (buildQuery) => {
  const extendedResult = await buildQuery(EXTENDED_COLUMNS)
  if (!extendedResult.error) {
    return {
      data: (extendedResult.data ?? []).map(normalizePayment),
      count: extendedResult.count ?? 0,
    }
  }

  const enrollmentMissing = isMissingColumn(extendedResult.error, 'enrollment_id')
  const typeMissing = isMissingColumn(extendedResult.error, 'payment_type')

  if (!enrollmentMissing && !typeMissing) throw extendedResult.error

  if (!enrollmentMissing && typeMissing) {
    const enrollmentResult = await buildQuery(ENROLLMENT_BASE_COLUMNS)
    if (enrollmentResult.error) throw enrollmentResult.error
    return {
      data: (enrollmentResult.data ?? []).map(normalizePayment),
      count: enrollmentResult.count ?? 0,
    }
  }

  if (enrollmentMissing) {
    const typeResult = await buildQuery(TYPE_COLUMNS)
    if (!typeResult.error) {
      return {
        data: (typeResult.data ?? []).map(normalizePayment),
        count: typeResult.count ?? 0,
      }
    }

    if (!isMissingColumn(typeResult.error, 'payment_type')) throw typeResult.error
  }

  const legacyResult = await buildQuery(BASE_COLUMNS)
  if (legacyResult.error) throw legacyResult.error

  return {
    data: (legacyResult.data ?? []).map(normalizePayment),
    count: legacyResult.count ?? 0,
  }
}

const runSingleWithFallback = async (buildQuery) => {
  const extendedResult = await buildQuery(EXTENDED_COLUMNS)
  if (!extendedResult.error) return normalizePayment(extendedResult.data)

  const enrollmentMissing = isMissingColumn(extendedResult.error, 'enrollment_id')
  const typeMissing = isMissingColumn(extendedResult.error, 'payment_type')

  if (!enrollmentMissing && !typeMissing) throw extendedResult.error

  if (!enrollmentMissing && typeMissing) {
    const enrollmentResult = await buildQuery(ENROLLMENT_BASE_COLUMNS)
    if (enrollmentResult.error) throw enrollmentResult.error
    return normalizePayment(enrollmentResult.data)
  }

  if (enrollmentMissing) {
    const typeResult = await buildQuery(TYPE_COLUMNS)
    if (!typeResult.error) return normalizePayment(typeResult.data)
    if (!isMissingColumn(typeResult.error, 'payment_type')) throw typeResult.error
  }

  const legacyResult = await buildQuery(BASE_COLUMNS)
  if (legacyResult.error) throw legacyResult.error
  return normalizePayment(legacyResult.data)
}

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
    const buildQuery = async (columns) => {
      let query = supabase
        .from(TABLE)
        .select(getSelectWithStudent(columns), { count: 'exact' })
        .order(orderBy, { ascending })

      if (studentId) query = query.eq('student_id', studentId)
      if (fromDate) query = query.gte('created_at', fromDate)
      if (toDate) query = query.lte('created_at', toDate)

      query = applyPagination(query, page, pageSize)
      return query
    }

    const { data, count } = await runListWithFallback(buildQuery)

    return {
      data,
      count,
      page,
      pageSize,
    }
  })
}

export const getPaymentById = async (id) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:byId`, { id })

  return getOrSetCache(cacheKey, async () => {
    return runSingleWithFallback((columns) =>
      supabase
        .from(TABLE)
        .select(columns)
        .eq('id', id)
        .single(),
    )
  })
}

export const createPayment = async (payload) => {
  const extendedResult = await supabase.from(TABLE).insert(payload).select(EXTENDED_COLUMNS).single()
  if (!extendedResult.error) {
    invalidatePaymentWriteCaches()
    return normalizePayment(extendedResult.data)
  }

  const enrollmentMissing = isMissingColumn(extendedResult.error, 'enrollment_id')
  const typeMissing = isMissingColumn(extendedResult.error, 'payment_type')

  if (!enrollmentMissing && !typeMissing) throw extendedResult.error

  if (!enrollmentMissing && typeMissing) {
    const enrollmentPayload = sanitizeEnrollmentPayload(payload)
    const enrollmentResult = await supabase.from(TABLE).insert(enrollmentPayload).select(ENROLLMENT_BASE_COLUMNS).single()
    if (enrollmentResult.error) throw enrollmentResult.error
    invalidatePaymentWriteCaches()
    return normalizePayment(enrollmentResult.data)
  }

  if (enrollmentMissing) {
    const typePayload = sanitizeTypePayload(payload)
    const typeResult = await supabase.from(TABLE).insert(typePayload).select(TYPE_COLUMNS).single()
    if (!typeResult.error) {
      invalidatePaymentWriteCaches()
      return normalizePayment(typeResult.data)
    }
    if (!isMissingColumn(typeResult.error, 'payment_type')) throw typeResult.error
  }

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

  const enrollmentMissing = isMissingColumn(extendedResult.error, 'enrollment_id')
  const typeMissing = isMissingColumn(extendedResult.error, 'payment_type')

  if (!enrollmentMissing && !typeMissing) throw extendedResult.error

  if (!enrollmentMissing && typeMissing) {
    const enrollmentPayload = sanitizeEnrollmentPayload(payload)
    const enrollmentResult = await supabase
      .from(TABLE)
      .update(enrollmentPayload)
      .eq('id', id)
      .select(ENROLLMENT_BASE_COLUMNS)
      .single()

    if (enrollmentResult.error) throw enrollmentResult.error
    invalidatePaymentWriteCaches()
    return normalizePayment(enrollmentResult.data)
  }

  if (enrollmentMissing) {
    const typePayload = sanitizeTypePayload(payload)
    const typeResult = await supabase.from(TABLE).update(typePayload).eq('id', id).select(TYPE_COLUMNS).single()
    if (!typeResult.error) {
      invalidatePaymentWriteCaches()
      return normalizePayment(typeResult.data)
    }
    if (!isMissingColumn(typeResult.error, 'payment_type')) throw typeResult.error
  }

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
    const { data } = await runListWithFallback((columns) =>
      supabase
        .from(TABLE)
        .select(columns)
        .eq('student_id', studentId)
        .order('created_at', { ascending: false }),
    )
    return data
  })
}

export const getPaymentsByStudentIds = async (studentIds = []) => {
  const ids = [...new Set((studentIds ?? []).filter(Boolean))]
  if (ids.length === 0) return []

  const sortedIds = [...ids].sort()
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:byStudentIds`, { studentIds: sortedIds })

  return getOrSetCache(cacheKey, async () => {
    const { data } = await runListWithFallback((columns) =>
      supabase
        .from(TABLE)
        .select(columns)
        .in('student_id', ids)
        .order('created_at', { ascending: false }),
    )
    return data
  })
}

export const getPaymentsByEnrollmentIds = async (enrollmentIds = []) => {
  const ids = [...new Set((enrollmentIds ?? []).filter(Boolean))]
  if (ids.length === 0) return []

  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  const validIds = ids.filter((id) => uuidPattern.test(String(id)))
  if (validIds.length === 0) return []

  const sortedIds = [...validIds].sort()
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:byEnrollmentIds`, { enrollmentIds: sortedIds })

  return getOrSetCache(cacheKey, async () => {
    const extendedResult = await supabase
      .from(TABLE)
      .select(EXTENDED_COLUMNS)
      .in('enrollment_id', validIds)
      .order('created_at', { ascending: false })

    if (!extendedResult.error) return (extendedResult.data ?? []).map(normalizePayment)

    if (isMissingColumn(extendedResult.error, 'enrollment_id')) return []

    if (isMissingColumn(extendedResult.error, 'payment_type')) {
      const compatibleResult = await supabase
        .from(TABLE)
        .select(ENROLLMENT_BASE_COLUMNS)
        .in('enrollment_id', validIds)
        .order('created_at', { ascending: false })

      if (compatibleResult.error) throw compatibleResult.error
      return (compatibleResult.data ?? []).map(normalizePayment)
    }

    throw extendedResult.error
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

export const getPaymentSummariesByEnrollmentIds = async (enrollmentIds = []) => {
  const ids = [...new Set((enrollmentIds ?? []).filter(Boolean))]
  if (ids.length === 0) return {}

  const sortedIds = [...ids].sort()
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:summariesByEnrollmentIds`, { enrollmentIds: sortedIds })

  return getOrSetCache(cacheKey, async () => {
    const payments = await getPaymentsByEnrollmentIds(ids)
    const initial = ids.reduce((acc, enrollmentId) => {
      acc[enrollmentId] = {
        totalPaid: 0,
        paymentsCount: 0,
        latestPaymentType: null,
        latestPaymentDate: null,
      }
      return acc
    }, {})

    for (const payment of payments) {
      const enrollmentId = payment.enrollment_id
      const summary = initial[enrollmentId]
      if (!summary) continue

      summary.totalPaid += toNumber(payment.amount)
      summary.paymentsCount += 1

      if (!summary.latestPaymentDate || String(payment.created_at) > String(summary.latestPaymentDate)) {
        summary.latestPaymentDate = payment.created_at
        summary.latestPaymentType = payment.payment_type ?? null
      }
    }

    const normalized = {}
    for (const enrollmentId of ids) {
      const summary = initial[enrollmentId]
      normalized[enrollmentId] = {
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
    const { data } = await runListWithFallback((columns) =>
      supabase
        .from(TABLE)
        .select(getSelectWithStudent(columns))
        .order('created_at', { ascending: false })
        .limit(safeLimit),
    )

    return data
  })
}
