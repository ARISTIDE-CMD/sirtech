import React, { useEffect, useMemo, useState } from 'react'
import { dashboardService, studentsService } from '../src/services'

const COLORS = ['#1e5a7a', '#3b82f6', '#60a5fa', '#f97316', '#14b8a6', '#ef4444']

const formatRelativeDate = (isoDate) => {
  if (!isoDate) return '-'

  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return '-'

  const diffMs = Date.now() - date.getTime()
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60))

  if (diffHours < 1) return 'il y a quelques minutes'
  if (diffHours < 24) return `il y a ${diffHours} h`

  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 7) return `il y a ${diffDays} j`

  return date.toLocaleDateString('fr-FR')
}

const getPaymentTypeLabel = (value) => {
  if (value === 'complet') return 'Paiement complet'
  if (value === 'avance') return 'Avance'
  return 'Paiement'
}

export default function DashboardOverview() {
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [stats, setStats] = useState([])
  const [trainingData, setTrainingData] = useState([])
  const [actionItems, setActionItems] = useState([])
  const [recentEnrollments, setRecentEnrollments] = useState([])

  useEffect(() => {
    let isMounted = true

    const loadDashboard = async () => {
      try {
        setIsLoading(true)
        setErrorMessage('')

        const [summary, studentsResponse] = await Promise.all([
          dashboardService.getDashboardSummary({ recentPaymentsLimit: 4, recentGradesLimit: 4 }),
          studentsService.listStudents({ page: 1, pageSize: 200, orderBy: 'created_at', ascending: false }),
        ])

        if (!isMounted) return

        const students = studentsResponse.data ?? []
        const totalStudents = summary.kpis.totalStudents ?? 0
        const totalTrainings = summary.kpis.totalTrainings ?? 0
        const averageGrade = summary.kpis.averageGrade
        const successRate = averageGrade == null ? null : `${((averageGrade / 20) * 100).toFixed(1)}%`

        setStats([
          {
            title: 'Total etudiants',
            value: String(totalStudents),
            trendLabel: 'enregistrements',
          },
          {
            title: 'Formations actives',
            value: String(totalTrainings),
            trendLabel: 'programmes',
          },
          {
            title: 'Taux de reussite',
            value: successRate ?? '--',
            trendLabel: averageGrade == null ? 'pas de notes' : `moyenne ${averageGrade}/20`,
          },
        ])

        const byTraining = students.reduce((acc, student) => {
          const label = student.trainings?.name ?? 'Sans formation'
          acc[label] = (acc[label] ?? 0) + 1
          return acc
        }, {})

        const totalForDistribution = Object.values(byTraining).reduce((sum, value) => sum + value, 0) || 1

        const trainingRows = Object.entries(byTraining).map(([name, count], index) => ({
          name,
          sessions: count,
          percentage: Math.round((count / totalForDistribution) * 100),
          color: COLORS[index % COLORS.length],
        }))

        setTrainingData(trainingRows)

        const paymentActions = (summary.recentPayments ?? []).slice(0, 2).map((payment) => {
          const studentName = payment.students
            ? `${payment.students.first_name ?? ''} ${payment.students.last_name ?? ''}`.trim()
            : 'Etudiant inconnu'

          return {
            id: `pay-${payment.id}`,
            title: getPaymentTypeLabel(payment.payment_type),
            description: `${Number(payment.amount || 0).toFixed(2)} pour ${studentName}`,
            time: formatRelativeDate(payment.created_at),
          }
        })

        const gradeActions = (summary.recentGrades ?? []).slice(0, 2).map((grade) => {
          const studentName = grade.students
            ? `${grade.students.first_name ?? ''} ${grade.students.last_name ?? ''}`.trim()
            : 'Etudiant inconnu'

          return {
            id: `grade-${grade.id}`,
            title: 'Note ajoutee',
            description: `${studentName} - ${grade.module}: ${grade.grade}/20`,
            time: formatRelativeDate(grade.created_at),
          }
        })

        setActionItems([...paymentActions, ...gradeActions])

        const enrollments = students.slice(0, 5).map((student) => ({
          id: student.id,
          learner: `${student.first_name} ${student.last_name}`.trim(),
          course: student.trainings?.name ?? 'Sans formation',
          status: 'Actif',
          date: student.created_at ? new Date(student.created_at).toLocaleDateString('fr-FR') : '-',
        }))

        setRecentEnrollments(enrollments)
      } catch (error) {
        if (!isMounted) return
        setErrorMessage(error?.message || 'Erreur lors du chargement du tableau de bord.')
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    loadDashboard()

    return () => {
      isMounted = false
    }
  }, [])

  const filteredEnrollments = useMemo(() => {
    if (!searchQuery.trim()) return recentEnrollments

    const term = searchQuery.toLowerCase()
    return recentEnrollments.filter((row) => {
      return row.learner.toLowerCase().includes(term) || row.course.toLowerCase().includes(term)
    })
  }, [recentEnrollments, searchQuery])

  const trainingDistribution = useMemo(() => {
    const total = trainingData.reduce((sum, item) => sum + Number(item.sessions || 0), 0)
    if (!total) return []

    let cursor = 0
    return trainingData.map((item, index) => {
      const value = Number(item.sessions || 0)
      const share = (value / total) * 100
      const start = cursor
      const end = index === trainingData.length - 1 ? 100 : cursor + share
      cursor = end

      return {
        ...item,
        start,
        end,
        share,
      }
    })
  }, [trainingData])

  const pieChartStyle = useMemo(() => {
    if (!trainingDistribution.length) return {}

    const segments = trainingDistribution.map((item) => {
      return `${item.color} ${item.start.toFixed(2)}% ${item.end.toFixed(2)}%`
    })

    return {
      background: `conic-gradient(${segments.join(', ')})`,
    }
  }, [trainingDistribution])

  const skeletonRows = Array.from({ length: 5 })

  return (
    <div className="flex h-screen bg-gray-50">
      <div className="w-64 bg-teal-800 text-white flex flex-col" />

      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="bg-white border-b border-gray-200 px-8 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-semibold text-gray-900">Tableau de bord analytique</h1>
            <input
              type="text"
              placeholder="Rechercher etudiants, formations..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="pl-4 pr-4 py-2 w-80 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
            />
          </div>
        </header>

        <main className="flex-1 overflow-y-auto bg-gray-50 p-8 space-y-8">
          {errorMessage && <p className="text-sm text-red-600">{errorMessage}</p>}

          <div className="grid grid-cols-3 gap-6">
            {isLoading &&
              skeletonRows.slice(0, 3).map((_, index) => (
                <div key={`stat-skeleton-${index}`} className="bg-white rounded-lg shadow-sm p-6 border-l-4 border-teal-300 animate-pulse">
                  <div className="h-4 w-32 bg-gray-200 rounded mb-3" />
                  <div className="h-8 w-16 bg-gray-200 rounded mb-2" />
                  <div className="h-4 w-24 bg-gray-200 rounded" />
                </div>
              ))}

            {!isLoading &&
              stats.map((stat) => (
                <div key={stat.title} className="bg-white rounded-lg shadow-sm p-6 border-l-4 border-teal-500">
                  <div className="text-sm text-gray-500 mb-1">{stat.title}</div>
                  <div className="text-3xl font-bold text-gray-900 mb-2">{stat.value}</div>
                  <div className="text-sm text-gray-500">{stat.trendLabel}</div>
                </div>
              ))}
          </div>

          <div className="grid grid-cols-3 gap-8">
            <div className="col-span-2 bg-white rounded-lg shadow-sm p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Distribution des formations</h2>

              {isLoading && (
                <div className="flex flex-col md:flex-row md:items-center gap-6">
                  <div className="mx-auto h-48 w-48 rounded-full bg-gray-200 animate-pulse" />
                  <div className="flex-1 space-y-3">
                    {skeletonRows.slice(0, 4).map((_, index) => (
                      <div key={`distribution-skeleton-${index}`} className="animate-pulse">
                        <div className="h-4 w-36 bg-gray-200 rounded mb-2" />
                        <div className="h-2 w-full bg-gray-200 rounded" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {!isLoading && trainingData.length === 0 && (
                <p className="text-sm text-gray-500">Aucune donnee disponible.</p>
              )}

              {!isLoading && (
                <div className="flex flex-col md:flex-row md:items-center gap-6">
                  <div className="mx-auto relative h-52 w-52">
                    <div className="absolute inset-0 rounded-full shadow-inner" style={pieChartStyle} />
                    <div className="absolute inset-8 rounded-full bg-white border border-gray-100 flex flex-col items-center justify-center">
                      <span className="text-xs uppercase text-gray-500">Total</span>
                      <span className="text-2xl font-bold text-gray-900">
                        {trainingDistribution.reduce((sum, item) => sum + item.sessions, 0)}
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 space-y-3">
                    {trainingDistribution.map((item) => (
                      <div key={item.name} className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: item.color }} />
                          <span className="text-sm font-medium text-gray-900 truncate">{item.name}</span>
                        </div>
                        <div className="text-xs text-gray-500 whitespace-nowrap">
                          {item.share.toFixed(1)}% ({item.sessions})
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="col-span-1 bg-white rounded-lg shadow-sm p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Actions recentes</h2>
              <div className="space-y-4">
                {isLoading &&
                  skeletonRows.slice(0, 3).map((_, index) => (
                    <div key={`actions-skeleton-${index}`} className="border border-gray-100 rounded-lg p-3 animate-pulse">
                      <div className="h-4 w-28 bg-gray-200 rounded mb-2" />
                      <div className="h-4 w-full bg-gray-200 rounded mb-2" />
                      <div className="h-3 w-16 bg-gray-200 rounded" />
                    </div>
                  ))}

                {!isLoading && actionItems.length === 0 && <p className="text-sm text-gray-500">Aucune activite recente.</p>}
                {!isLoading &&
                  actionItems.map((item) => (
                    <div key={item.id} className="border border-gray-100 rounded-lg p-3">
                      <div className="text-sm font-semibold text-gray-900">{item.title}</div>
                      <div className="text-sm text-gray-600">{item.description}</div>
                      <div className="text-xs text-gray-400 mt-1">{item.time}</div>
                    </div>
                  ))}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Inscriptions recentes</h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Etudiant</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Formation</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Statut</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {isLoading &&
                    skeletonRows.map((_, index) => (
                      <tr key={`enrollment-skeleton-${index}`}>
                        <td className="px-6 py-4"><div className="h-4 w-32 bg-gray-200 rounded animate-pulse" /></td>
                        <td className="px-6 py-4"><div className="h-4 w-24 bg-gray-200 rounded animate-pulse" /></td>
                        <td className="px-6 py-4"><div className="h-4 w-14 bg-gray-200 rounded animate-pulse" /></td>
                        <td className="px-6 py-4"><div className="h-4 w-20 bg-gray-200 rounded animate-pulse" /></td>
                      </tr>
                    ))}

                  {!isLoading &&
                    filteredEnrollments.map((row) => (
                      <tr key={row.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-4 text-sm text-gray-900">{row.learner}</td>
                        <td className="px-6 py-4 text-sm text-gray-600">{row.course}</td>
                        <td className="px-6 py-4 text-sm text-gray-600">{row.status}</td>
                        <td className="px-6 py-4 text-sm text-gray-600">{row.date}</td>
                      </tr>
                    ))}

                  {!isLoading && filteredEnrollments.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-6 py-6 text-center text-sm text-gray-500">
                        Aucune inscription trouvee.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
