import { supabase } from '../lib/supabaseClient'
import { buildCacheKey, getOrSetCache, invalidateCacheByPrefix } from './cacheStore'
import { applyPagination, toNumber } from './serviceUtils'

const TABLE = 'grades'
const CACHE_PREFIX = 'grades'

const invalidateGradeWriteCaches = () => {
  invalidateCacheByPrefix('grades')
  invalidateCacheByPrefix('dashboard')
}

export const listGrades = async ({
  studentId = null,
  module = null,
  page = 1,
  pageSize = 20,
  orderBy = 'created_at',
  ascending = false,
} = {}) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:list`, {
    studentId,
    module,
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
        student_id,
        module,
        grade,
        created_at,
        students ( id, first_name, last_name )
      `,
        { count: 'exact' },
      )
      .order(orderBy, { ascending })

    if (studentId) query = query.eq('student_id', studentId)
    if (module) query = query.eq('module', module)

    query = applyPagination(query, page, pageSize)

    const { data, error, count } = await query
    if (error) throw error

    return {
      data: data ?? [],
      count: count ?? 0,
      page,
      pageSize,
    }
  })
}

export const getGradeById = async (id) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:byId`, { id })

  return getOrSetCache(cacheKey, async () => {
    const { data, error } = await supabase
      .from(TABLE)
      .select('id, student_id, module, grade, created_at')
      .eq('id', id)
      .single()

    if (error) throw error
    return data
  })
}

export const createGrade = async (payload) => {
  const { data, error } = await supabase
    .from(TABLE)
    .insert(payload)
    .select('id, student_id, module, grade, created_at')
    .single()

  if (error) throw error
  invalidateGradeWriteCaches()
  return data
}

export const updateGrade = async (id, payload) => {
  const { data, error } = await supabase
    .from(TABLE)
    .update(payload)
    .eq('id', id)
    .select('id, student_id, module, grade, created_at')
    .single()

  if (error) throw error
  invalidateGradeWriteCaches()
  return data
}

export const deleteGrade = async (id) => {
  const { error } = await supabase.from(TABLE).delete().eq('id', id)
  if (error) throw error
  invalidateGradeWriteCaches()
}

export const getGradesByStudent = async (studentId) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:byStudent`, { studentId })

  return getOrSetCache(cacheKey, async () => {
    const { data, error } = await supabase
      .from(TABLE)
      .select('id, student_id, module, grade, created_at')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false })

    if (error) throw error
    return data ?? []
  })
}

export const getStudentAverage = async (studentId) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:studentAverage`, { studentId })

  return getOrSetCache(cacheKey, async () => {
    const grades = await getGradesByStudent(studentId)

    if (!grades.length) {
      return { student_id: studentId, average: null, count: 0 }
    }

    const total = grades.reduce((sum, row) => sum + toNumber(row.grade), 0)
    return {
      student_id: studentId,
      average: Number((total / grades.length).toFixed(2)),
      count: grades.length,
    }
  })
}

export const getGlobalAverage = async () => {
  const cacheKey = `${CACHE_PREFIX}:globalAverage`

  return getOrSetCache(cacheKey, async () => {
    const { data, error } = await supabase.from(TABLE).select('grade')
    if (error) throw error

    const rows = data ?? []
    if (!rows.length) return null

    const total = rows.reduce((sum, row) => sum + toNumber(row.grade), 0)
    return Number((total / rows.length).toFixed(2))
  })
}

export const getRecentGrades = async (limit = 10) => {
  const safeLimit = Math.max(1, Number(limit) || 10)
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:recent`, { limit: safeLimit })

  return getOrSetCache(cacheKey, async () => {
    const { data, error } = await supabase
      .from(TABLE)
      .select(
        `
        id,
        student_id,
        module,
        grade,
        created_at,
        students ( first_name, last_name )
      `,
      )
      .order('created_at', { ascending: false })
      .limit(safeLimit)

    if (error) throw error
    return data ?? []
  })
}
