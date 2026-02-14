import { supabase } from '../lib/supabaseClient'
import { buildCacheKey, getOrSetCache, invalidateCacheByPrefix } from './cacheStore'
import { applyPagination, buildTextSearchOr, toNumber } from './serviceUtils'

const TABLE = 'students'
const CACHE_PREFIX = 'students'

const invalidateStudentWriteCaches = () => {
  invalidateCacheByPrefix('students')
  invalidateCacheByPrefix('payments')
  invalidateCacheByPrefix('enrollments')
  invalidateCacheByPrefix('grades')
  invalidateCacheByPrefix('interventions')
  invalidateCacheByPrefix('dashboard')
}

const isMissingTableError = (error) => {
  const code = String(error?.code || '')
  const message = String(error?.message || '').toLowerCase()
  const details = String(error?.details || '').toLowerCase()

  if (code === '42P01' || code === 'PGRST205') return true
  return message.includes('does not exist') || details.includes('does not exist')
}

const deleteByStudentId = async (table, studentId, { optional = false } = {}) => {
  const { error } = await supabase.from(table).delete().eq('student_id', studentId)

  if (!error) return
  if (optional && isMissingTableError(error)) return
  throw error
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

export const findStudentByIdentity = async ({ firstName = '', lastName = '', phone = '' } = {}) => {
  const normalizedPhone = String(phone || '').trim()
  const normalizedFirstName = String(firstName || '').trim()
  const normalizedLastName = String(lastName || '').trim()

  if (!normalizedPhone && (!normalizedFirstName || !normalizedLastName)) {
    return null
  }

  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:findByIdentity`, {
    phone: normalizedPhone || null,
    firstName: normalizedFirstName.toLowerCase() || null,
    lastName: normalizedLastName.toLowerCase() || null,
  })

  return getOrSetCache(cacheKey, async () => {
    if (normalizedPhone) {
      const { data, error } = await supabase
        .from(TABLE)
        .select('id, first_name, last_name, phone, training_id, created_at')
        .eq('phone', normalizedPhone)
        .limit(1)

      if (error) throw error
      if (data?.[0]) {
        return {
          ...data[0],
          full_name: `${data[0].first_name} ${data[0].last_name}`.trim(),
        }
      }
    }

    const { data, error } = await supabase
      .from(TABLE)
      .select('id, first_name, last_name, phone, training_id, created_at')
      .ilike('first_name', normalizedFirstName)
      .ilike('last_name', normalizedLastName)
      .limit(1)

    if (error) throw error

    if (!data?.[0]) return null

    return {
      ...data[0],
      full_name: `${data[0].first_name} ${data[0].last_name}`.trim(),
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
  // Delete dependencies first to avoid FK constraint failures.
  await deleteByStudentId('payments', id)
  await deleteByStudentId('grades', id)
  await deleteByStudentId('enrollments', id, { optional: true })
  await deleteByStudentId('intervention_logs', id, { optional: true })
  await deleteByStudentId('notifications', id, { optional: true })
  await deleteByStudentId('invoices', id, { optional: true })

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
