import { supabase } from '../lib/supabaseClient'
import { buildCacheKey, getOrSetCache, invalidateCacheByPrefix } from './cacheStore'
import { applyPagination, buildTextSearchOr } from './serviceUtils'

const TABLE = 'trainings'
const BASE_COLUMNS = 'id, name, description, created_at'
const EXTENDED_COLUMNS =
  'id, name, description, code, level, duration_weeks, tuition_fee, delivery_mode, is_active, created_at'
const CACHE_PREFIX = 'trainings'

const invalidateTrainingWriteCaches = () => {
  invalidateCacheByPrefix('trainings')
  invalidateCacheByPrefix('students')
  invalidateCacheByPrefix('payments')
  invalidateCacheByPrefix('dashboard')
}

const isExtendedTrainingSchemaMissing = (error) => {
  const code = String(error?.code || '')
  const message = String(error?.message || '').toLowerCase()
  const details = String(error?.details || '').toLowerCase()
  const isPostgrestSchemaCacheError = code.startsWith('PGRST')

  if (code !== '42703' && !isPostgrestSchemaCacheError) return false

  return (
    message.includes('schema cache') ||
    details.includes('schema cache') ||
    message.includes('code') ||
    message.includes('level') ||
    message.includes('duration_weeks') ||
    message.includes('tuition_fee') ||
    message.includes('delivery_mode') ||
    message.includes('is_active') ||
    details.includes('code') ||
    details.includes('level') ||
    details.includes('duration_weeks') ||
    details.includes('tuition_fee') ||
    details.includes('delivery_mode') ||
    details.includes('is_active')
  )
}

const normalizeTraining = (row) => ({
  id: row.id,
  name: row.name,
  description: row.description,
  code: row.code ?? null,
  level: row.level ?? null,
  duration_weeks: row.duration_weeks ?? null,
  tuition_fee: row.tuition_fee ?? null,
  delivery_mode: row.delivery_mode ?? null,
  is_active: row.is_active ?? true,
  created_at: row.created_at,
})

const sanitizeLegacyPayload = (payload = {}) => {
  return {
    name: payload.name,
    description: payload.description ?? null,
  }
}

export const listTrainings = async ({
  search = '',
  page = 1,
  pageSize = 20,
  orderBy = 'created_at',
  ascending = false,
} = {}) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:list`, {
    search,
    page,
    pageSize,
    orderBy,
    ascending,
  })

  return getOrSetCache(cacheKey, async () => {
    const runQuery = async ({ selectColumns, searchColumns }) => {
      let query = supabase
        .from(TABLE)
        .select(selectColumns, { count: 'exact' })
        .order(orderBy, { ascending })

      const searchFilter = buildTextSearchOr(searchColumns, search)
      if (searchFilter) query = query.or(searchFilter)

      query = applyPagination(query, page, pageSize)

      const { data, error, count } = await query
      return { data, error, count }
    }

    const extendedResult = await runQuery({
      selectColumns: EXTENDED_COLUMNS,
      searchColumns: ['name', 'description', 'code', 'level', 'delivery_mode'],
    })

    if (!extendedResult.error) {
      return {
        data: (extendedResult.data ?? []).map(normalizeTraining),
        count: extendedResult.count ?? 0,
        page,
        pageSize,
      }
    }

    if (!isExtendedTrainingSchemaMissing(extendedResult.error)) {
      throw extendedResult.error
    }

    const legacyResult = await runQuery({
      selectColumns: BASE_COLUMNS,
      searchColumns: ['name', 'description'],
    })

    if (legacyResult.error) throw legacyResult.error

    return {
      data: (legacyResult.data ?? []).map(normalizeTraining),
      count: legacyResult.count ?? 0,
      page,
      pageSize,
    }
  })
}

export const getTrainingById = async (id) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:byId`, { id })

  return getOrSetCache(cacheKey, async () => {
    const extendedQuery = await supabase.from(TABLE).select(EXTENDED_COLUMNS).eq('id', id).single()

    if (!extendedQuery.error) return normalizeTraining(extendedQuery.data)

    if (!isExtendedTrainingSchemaMissing(extendedQuery.error)) throw extendedQuery.error

    const legacyQuery = await supabase.from(TABLE).select(BASE_COLUMNS).eq('id', id).single()
    if (legacyQuery.error) throw legacyQuery.error

    return normalizeTraining(legacyQuery.data)
  })
}

export const createTraining = async (payload) => {
  const extendedQuery = await supabase.from(TABLE).insert(payload).select(EXTENDED_COLUMNS).single()

  if (!extendedQuery.error) {
    invalidateTrainingWriteCaches()
    return normalizeTraining(extendedQuery.data)
  }

  if (!isExtendedTrainingSchemaMissing(extendedQuery.error)) throw extendedQuery.error

  const legacyPayload = sanitizeLegacyPayload(payload)
  const legacyQuery = await supabase.from(TABLE).insert(legacyPayload).select(BASE_COLUMNS).single()
  if (legacyQuery.error) throw legacyQuery.error

  invalidateTrainingWriteCaches()
  return normalizeTraining(legacyQuery.data)
}

export const updateTraining = async (id, payload) => {
  const extendedQuery = await supabase.from(TABLE).update(payload).eq('id', id).select(EXTENDED_COLUMNS).single()

  if (!extendedQuery.error) {
    invalidateTrainingWriteCaches()
    return normalizeTraining(extendedQuery.data)
  }

  if (!isExtendedTrainingSchemaMissing(extendedQuery.error)) throw extendedQuery.error

  const legacyPayload = sanitizeLegacyPayload(payload)
  const legacyQuery = await supabase.from(TABLE).update(legacyPayload).eq('id', id).select(BASE_COLUMNS).single()
  if (legacyQuery.error) throw legacyQuery.error

  invalidateTrainingWriteCaches()
  return normalizeTraining(legacyQuery.data)
}

export const deleteTraining = async (id) => {
  const { error } = await supabase.from(TABLE).delete().eq('id', id)
  if (error) throw error
  invalidateTrainingWriteCaches()
}

export const countTrainings = async () => {
  const cacheKey = `${CACHE_PREFIX}:count`

  return getOrSetCache(cacheKey, async () => {
    const { count, error } = await supabase.from(TABLE).select('id', { count: 'exact', head: true })
    if (error) throw error
    return count ?? 0
  })
}
