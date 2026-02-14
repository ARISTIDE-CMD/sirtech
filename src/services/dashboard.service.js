import { countStudents, getStudentById } from './students.service'
import { countTrainings } from './trainings.service'
import { getGlobalAverage, getGradesByStudent, getRecentGrades } from './grades.service'
import { getPaymentsByStudent, getRecentPayments, getTotalRevenue } from './payments.service'
import { buildCacheKey, getOrSetCache } from './cacheStore'

export const getDashboardSummary = async ({
  recentPaymentsLimit = 5,
  recentGradesLimit = 5,
} = {}) => {
  const cacheKey = buildCacheKey('dashboard:summary', { recentPaymentsLimit, recentGradesLimit })

  return getOrSetCache(cacheKey, async () => {
    const [totalStudents, totalTrainings, totalRevenue, averageGrade, recentPayments, recentGrades] =
      await Promise.all([
        countStudents(),
        countTrainings(),
        getTotalRevenue(),
        getGlobalAverage(),
        getRecentPayments(recentPaymentsLimit),
        getRecentGrades(recentGradesLimit),
      ])

    return {
      kpis: {
        totalStudents,
        totalTrainings,
        totalRevenue,
        averageGrade,
      },
      recentPayments,
      recentGrades,
    }
  })
}

export const getStudentOverview = async (studentId) => {
  const cacheKey = buildCacheKey('dashboard:studentOverview', { studentId })

  return getOrSetCache(cacheKey, async () => {
    const [student, grades, payments] = await Promise.all([
      getStudentById(studentId),
      getGradesByStudent(studentId),
      getPaymentsByStudent(studentId),
    ])

    const totalPaid = payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0)
    const averageGrade = grades.length
      ? Number((grades.reduce((sum, grade) => sum + Number(grade.grade || 0), 0) / grades.length).toFixed(2))
      : null

    return {
      student,
      stats: {
        totalPaid,
        paymentsCount: payments.length,
        gradesCount: grades.length,
        averageGrade,
      },
      grades,
      payments,
    }
  })
}
