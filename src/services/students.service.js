import { supabase } from '../lib/supabaseClient'
import { buildCacheKey, getOrSetCache, invalidateCacheByPrefix } from './cacheStore'
import { applyPagination, buildTextSearchOr, toNumber } from './serviceUtils'

const TABLE = 'students'
const CACHE_PREFIX = 'students'

const invalidateStudentWriteCaches = () => {
  invalidateCacheByPrefix('students')
  invalidateCacheByPrefix('payments')
  invalidateCacheByPrefix('grades')
  invalidateCacheByPrefix('interventions')
  invalidateCacheByPrefix('dashboard')
}

export const listStudents = async ({
  search = '',
  trainingId = null,
  page = 1,
  pageSize = 20,
  orderBy = 'created_at',
  ascending = false,
} = {}) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:list`, {
    search,
    trainingId,
    page,
    pageSize,
    orderBy,
    ascending,
  })

  return getOrSetCache(cacheKey, async () => {
    let query = supabase
      .from(TABLE)
      .select(
        `
        id,
        first_name,
        last_name,
        phone,
        training_id,
        created_at,
        trainings ( id, name )
      `,
        { count: 'exact' },
      )
      .order(orderBy, { ascending })

    const searchFilter = buildTextSearchOr(['first_name', 'last_name', 'phone'], search)
    if (searchFilter) {
      query = query.or(searchFilter)
    }

    if (trainingId) {
      query = query.eq('training_id', trainingId)
    }

    query = applyPagination(query, page, pageSize)

    const { data, error, count } = await query
    if (error) throw error

    const rows = (data ?? []).map((row) => ({
      ...row,
      full_name: `${row.first_name} ${row.last_name}`.trim(),
    }))

    return {
      data: rows,
      count: count ?? 0,
      page,
      pageSize,
    }
  })
}

export const getStudentById = async (id) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:byId`, { id })

  return getOrSetCache(cacheKey, async () => {
    const { data, error } = await supabase
      .from(TABLE)
      .select(
        `
        id,
        first_name,
        last_name,
        phone,
        training_id,
        created_at,
        trainings ( id, name )
      `,
      )
      .eq('id', id)
      .single()

    if (error) throw error

    return {
      ...data,
      full_name: `${data.first_name} ${data.last_name}`.trim(),
    }
  })
}

export const createStudent = async (payload) => {
  const { data, error } = await supabase
    .from(TABLE)
    .insert(payload)
    .select('id, first_name, last_name, phone, training_id, created_at')
    .single()

  if (error) throw error
  invalidateStudentWriteCaches()
  return data
}

export const updateStudent = async (id, payload) => {
  const { data, error } = await supabase
    .from(TABLE)
    .update(payload)
    .eq('id', id)
    .select('id, first_name, last_name, phone, training_id, created_at')
    .single()

  if (error) throw error
  invalidateStudentWriteCaches()
  return data
}

export const deleteStudent = async (id) => {
  const { error } = await supabase.from(TABLE).delete().eq('id', id)
  if (error) throw error
  invalidateStudentWriteCaches()
}

export const countStudents = async () => {
  const cacheKey = `${CACHE_PREFIX}:count`

  return getOrSetCache(cacheKey, async () => {
    const { count, error } = await supabase.from(TABLE).select('id', { count: 'exact', head: true })
    if (error) throw error
    return count ?? 0
  })
}

export const getStudentFinancialSummary = async (studentId) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:financialSummary`, { studentId })

  return getOrSetCache(cacheKey, async () => {
    const { data, error } = await supabase
      .from('payments')
      .select('amount')
      .eq('student_id', studentId)

    if (error) throw error

    const totalPaid = (data ?? []).reduce((sum, row) => sum + toNumber(row.amount), 0)

    return {
      student_id: studentId,
      total_paid: totalPaid,
      payments_count: (data ?? []).length,
    }
  })
}
