import { supabase } from '../lib/supabaseClient'
import { buildCacheKey, getOrSetCache, invalidateCacheByPrefix } from './cacheStore'
import { applyPagination } from './serviceUtils'
import { listStudents } from './students.service'

const TABLE = 'enrollments'
const CACHE_PREFIX = 'enrollments'
const BASE_COLUMNS = 'id, student_id, training_id, status, enrolled_at'
const EXTENDED_COLUMNS = `${BASE_COLUMNS}, created_at`

const isEnrollmentsTableMissing = (error) => {
  const code = String(error?.code || '')
  const message = String(error?.message || '').toLowerCase()
  const details = String(error?.details || '').toLowerCase()

  if (code === '42P01' || code === 'PGRST205') return true
  return (
    message.includes("could not find the table 'public.enrollments'") ||
    message.includes("relation 'public.enrollments' does not exist") ||
    details.includes('public.enrollments')
  )
}

const isEnrollmentsCreatedAtMissing = (error) => {
  const code = String(error?.code || '')
  const message = String(error?.message || '').toLowerCase()
  const details = String(error?.details || '').toLowerCase()
  const isPostgrestSchemaCacheError = code.startsWith('PGRST')

  if (code !== '42703' && !isPostgrestSchemaCacheError) return false
  return (
    message.includes('created_at') ||
    details.includes('created_at') ||
    message.includes('schema cache') ||
    details.includes('schema cache')
  )
}

const invalidateEnrollmentWriteCaches = () => {
  invalidateCacheByPrefix('enrollments')
  invalidateCacheByPrefix('payments')
  invalidateCacheByPrefix('dashboard')
}

export const listEnrollments = async ({
  studentId = null,
  trainingId = null,
  page = 1,
  pageSize = 50,
  orderBy = 'enrolled_at',
  ascending = false,
} = {}) => {
  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:list`, {
    studentId,
    trainingId,
    page,
    pageSize,
    orderBy,
    ascending,
  })

  return getOrSetCache(cacheKey, async () => {
    const runQuery = async (columns) => {
      let query = supabase
        .from(TABLE)
        .select(
          `
          ${columns},
          students ( id, first_name, last_name, phone, training_id ),
          trainings ( id, name, tuition_fee )
        `,
          { count: 'exact' },
        )
        .order(orderBy, { ascending })

      if (studentId) query = query.eq('student_id', studentId)
      if (trainingId) query = query.eq('training_id', trainingId)

      query = applyPagination(query, page, pageSize)
      return query
    }

    const extended = await runQuery(EXTENDED_COLUMNS)

    if (!extended.error) {
      return {
        data: extended.data ?? [],
        count: extended.count ?? 0,
        page,
        pageSize,
      }
    }

    if (!isEnrollmentsTableMissing(extended.error) && !isEnrollmentsCreatedAtMissing(extended.error)) {
      throw extended.error
    }

    if (isEnrollmentsCreatedAtMissing(extended.error)) {
      const compatible = await runQuery(BASE_COLUMNS)
      if (compatible.error) throw compatible.error

      return {
        data: (compatible.data ?? []).map((row) => ({
          ...row,
          created_at: row.created_at ?? row.enrolled_at ?? null,
        })),
        count: compatible.count ?? 0,
        page,
        pageSize,
      }
    }

    // Fallback legacy (single training on students table).
    const studentsResponse = await listStudents({
      page: 1,
      pageSize: 2000,
      orderBy: 'created_at',
      ascending: false,
    })

    const legacyRows = (studentsResponse.data ?? [])
      .filter((student) => Boolean(student.training_id))
      .map((student) => ({
        id: `legacy-${student.id}-${student.training_id}`,
        student_id: student.id,
        training_id: student.training_id,
        status: 'active',
        enrolled_at: student.created_at,
        created_at: student.created_at,
        students: {
          id: student.id,
          first_name: student.first_name,
          last_name: student.last_name,
          phone: student.phone,
          training_id: student.training_id,
        },
        trainings: {
          id: student.trainings?.id ?? student.training_id,
          name: student.trainings?.name ?? 'Formation non assignee',
          tuition_fee: null,
        },
      }))
      .filter((row) => (studentId ? row.student_id === studentId : true))
      .filter((row) => (trainingId ? row.training_id === trainingId : true))

    const from = (Math.max(1, Number(page) || 1) - 1) * Math.max(1, Number(pageSize) || 50)
    const to = from + Math.max(1, Number(pageSize) || 50)

    return {
      data: legacyRows.slice(from, to),
      count: legacyRows.length,
      page,
      pageSize,
    }
  })
}

export const findEnrollment = async ({ studentId, trainingId }) => {
  if (!studentId || !trainingId) return null

  const cacheKey = buildCacheKey(`${CACHE_PREFIX}:find`, { studentId, trainingId })

  return getOrSetCache(cacheKey, async () => {
    const extended = await supabase
      .from(TABLE)
      .select(EXTENDED_COLUMNS)
      .eq('student_id', studentId)
      .eq('training_id', trainingId)
      .limit(1)

    if (!extended.error) return extended.data?.[0] ?? null

    if (isEnrollmentsTableMissing(extended.error)) return null

    if (isEnrollmentsCreatedAtMissing(extended.error)) {
      const compatible = await supabase
        .from(TABLE)
        .select(BASE_COLUMNS)
        .eq('student_id', studentId)
        .eq('training_id', trainingId)
        .limit(1)

      if (compatible.error) throw compatible.error
      const row = compatible.data?.[0]
      if (!row) return null
      return {
        ...row,
        created_at: row.enrolled_at ?? null,
      }
    }

    throw extended.error
  })
}

export const createEnrollment = async (payload) => {
  const extended = await supabase
    .from(TABLE)
    .insert(payload)
    .select(EXTENDED_COLUMNS)
    .single()

  if (!extended.error) {
    invalidateEnrollmentWriteCaches()
    return extended.data
  }

  if (isEnrollmentsTableMissing(extended.error)) {
    throw new Error(
      "Table enrollments absente: applique d'abord la migration many-to-many pour gerer plusieurs formations par etudiant.",
    )
  }

  if (isEnrollmentsCreatedAtMissing(extended.error)) {
    const compatible = await supabase
      .from(TABLE)
      .insert(payload)
      .select(BASE_COLUMNS)
      .single()

    if (compatible.error) {
      if (isEnrollmentsTableMissing(compatible.error)) {
        throw new Error(
          "Table enrollments absente: applique d'abord la migration many-to-many pour gerer plusieurs formations par etudiant.",
        )
      }
      throw compatible.error
    }

    invalidateEnrollmentWriteCaches()
    return {
      ...compatible.data,
      created_at: compatible.data?.enrolled_at ?? null,
    }
  }

  if (extended.error) {
    if (isEnrollmentsTableMissing(extended.error)) {
      throw new Error(
        "Table enrollments absente: applique d'abord la migration many-to-many pour gerer plusieurs formations par etudiant.",
      )
    }
    throw extended.error
  }
}

export const ensureEnrollment = async ({ studentId, trainingId, status = 'active' }) => {
  const existing = await findEnrollment({ studentId, trainingId })
  if (existing) return { enrollment: existing, created: false }

  const created = await createEnrollment({
    student_id: studentId,
    training_id: trainingId,
    status,
  })

  return { enrollment: created, created: true }
}
