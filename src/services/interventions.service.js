import { supabase } from '../lib/supabaseClient'
import { buildCacheKey, getOrSetCache, invalidateCacheByPrefix } from './cacheStore'
import { applyPagination } from './serviceUtils'

const TABLE = 'intervention_logs'
const CACHE_PREFIX = 'interventions'

export const listInterventions = async ({
  studentId = null,
  page = 1,
  pageSize = 20,
  orderBy = 'created_at',
  ascending = false,
} = {}) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:list`, {
    studentId,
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
        author_staff_id,
        category,
        note,
        flagged_for_review,
        created_at,
        students ( id, first_name, last_name )
      `,
        { count: 'exact' },
      )
      .order(orderBy, { ascending })

    if (studentId) {
      query = query.eq('student_id', studentId)
    }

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

export const createIntervention = async (payload) => {
  const { data, error } = await supabase
    .from(TABLE)
    .insert(payload)
    .select('id, student_id, category, note, flagged_for_review, created_at')
    .single()

  if (error) throw error
  invalidateCacheByPrefix(CACHE_PREFIX)
  return data
}
