import React, { useEffect, useMemo, useState } from 'react'
import { paymentsService, studentsService } from '../src/services'

const PAGE_SIZE = 5

const getInitials = (firstName = '', lastName = '') => {
  const first = firstName.trim().charAt(0)
  const last = lastName.trim().charAt(0)
  return `${first}${last}`.toUpperCase() || '--'
}

const getQuarterLabel = (isoDate) => {
  if (!isoDate) return '-'

  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return '-'

  const month = date.getMonth() + 1
  const quarter = Math.ceil(month / 3)
  return `T${quarter} ${date.getFullYear()}`
}

const getStatusBadgeClass = (color) => {
  const baseClass = 'px-3 py-1 rounded-full text-xs font-medium inline-flex items-center'

  switch (color) {
    case 'green':
      return `${baseClass} bg-green-100 text-green-700`
    case 'yellow':
      return `${baseClass} bg-yellow-100 text-yellow-700`
    case 'red':
      return `${baseClass} bg-red-100 text-red-700`
    default:
      return `${baseClass} bg-gray-100 text-gray-700`
  }
}

export default function LearnerManagement() {
  const [selectedLearners, setSelectedLearners] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [learners, setLearners] = useState([])
  const [totalLearners, setTotalLearners] = useState(0)

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setCurrentPage(1)
    }, 300)

    return () => clearTimeout(timeoutId)
  }, [searchQuery])

  useEffect(() => {
    let isMounted = true

    const loadLearners = async () => {
      try {
        setIsLoading(true)
        setErrorMessage('')

        const { data, count } = await studentsService.listStudents({
          search: searchQuery,
          page: currentPage,
          pageSize: PAGE_SIZE,
          orderBy: 'created_at',
          ascending: false,
        })

        const enriched = await Promise.all(
          (data ?? []).map(async (student) => {
            const payments = await paymentsService.getPaymentsByStudent(student.id)
            const totalPaid = payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0)

            return {
              id: student.id,
              name: `${student.first_name} ${student.last_name}`.trim(),
              email: student.phone ? `Tel: ${student.phone}` : 'Contact non renseigne',
              avatar: null,
              initials: getInitials(student.first_name, student.last_name),
              training: student.trainings?.name ?? 'Formation non assignee',
              cohort: student.training_id ? 'Cohorte active' : 'Sans cohorte',
              quarter: getQuarterLabel(student.created_at),
              status: totalPaid > 0 ? 'Paye' : 'En attente',
              statusColor: totalPaid > 0 ? 'green' : 'yellow',
            }
          }),
        )

        if (!isMounted) return

        setLearners(enriched)
        setTotalLearners(count ?? 0)
        setSelectedLearners([])
      } catch (error) {
        if (!isMounted) return
        setErrorMessage(error?.message || 'Erreur lors du chargement des etudiants.')
        setLearners([])
        setTotalLearners(0)
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    loadLearners()

    return () => {
      isMounted = false
    }
  }, [searchQuery, currentPage])

  const totalPages = useMemo(() => Math.max(1, Math.ceil(totalLearners / PAGE_SIZE)), [totalLearners])

  const handleSelectAll = (event) => {
    if (event.target.checked) {
      setSelectedLearners(learners.map((learner) => learner.id))
    } else {
      setSelectedLearners([])
    }
  }

  const handleSelectLearner = (id) => {
    if (selectedLearners.includes(id)) {
      setSelectedLearners(selectedLearners.filter((learnerId) => learnerId !== id))
    } else {
      setSelectedLearners([...selectedLearners, id])
    }
  }

  const skeletonRows = Array.from({ length: PAGE_SIZE })

  return (
    <div className="flex h-screen bg-gray-50">
      <div className="w-64 bg-teal-800 text-white flex flex-col" />

      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="bg-white border-b border-gray-200 px-8 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-semibold text-gray-900">Gestion des etudiants</h1>
            <span className="text-sm text-gray-500">{totalLearners} etudiants</span>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto bg-gray-50 p-8">
          <div className="bg-white rounded-lg shadow-sm">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center space-x-4">
                <div className="flex-1 relative">
                  <svg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <input
                    type="text"
                    placeholder="Rechercher des etudiants par nom ou contact..."
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                  />
                </div>
              </div>
            </div>

            {errorMessage && <p className="px-6 py-3 text-sm text-red-600">{errorMessage}</p>}

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left">
                      <input
                        type="checkbox"
                        checked={learners.length > 0 && selectedLearners.length === learners.length}
                        onChange={handleSelectAll}
                        className="w-4 h-4 text-teal-700 border-gray-300 rounded focus:ring-teal-500"
                      />
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nom</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Formation</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Trimestre</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Statut paiement</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {isLoading &&
                    skeletonRows.map((_, index) => (
                      <tr key={`learner-skeleton-${index}`}>
                        <td className="px-6 py-4"><div className="h-4 w-4 rounded bg-gray-200 animate-pulse" /></td>
                        <td className="px-6 py-4"><div className="h-4 w-40 rounded bg-gray-200 animate-pulse" /></td>
                        <td className="px-6 py-4"><div className="h-4 w-28 rounded bg-gray-200 animate-pulse" /></td>
                        <td className="px-6 py-4"><div className="h-4 w-16 rounded bg-gray-200 animate-pulse" /></td>
                        <td className="px-6 py-4"><div className="h-6 w-24 rounded-full bg-gray-200 animate-pulse" /></td>
                        <td className="px-6 py-4"><div className="h-4 w-8 rounded bg-gray-200 animate-pulse" /></td>
                      </tr>
                    ))}

                  {!isLoading && learners.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-sm text-gray-500 text-center">
                        Aucun etudiant trouve.
                      </td>
                    </tr>
                  )}

                  {!isLoading &&
                    learners.map((learner) => (
                      <tr key={learner.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-4">
                          <input
                            type="checkbox"
                            checked={selectedLearners.includes(learner.id)}
                            onChange={() => handleSelectLearner(learner.id)}
                            className="w-4 h-4 text-teal-700 border-gray-300 rounded focus:ring-teal-500"
                          />
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center space-x-3">
                            <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-medium bg-teal-600">
                              {learner.initials}
                            </div>
                            <div>
                              <div className="text-sm font-medium text-gray-900">{learner.name}</div>
                              <div className="text-sm text-gray-500">{learner.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm text-gray-900">{learner.training}</div>
                          <div className="text-sm text-gray-500">{learner.cohort}</div>
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-900">{learner.quarter}</td>
                        <td className="px-6 py-4">
                          <span className={getStatusBadgeClass(learner.statusColor)}>{learner.status}</span>
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-500">...</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between">
              <div className="text-sm text-gray-700">
                Affichage de <span className="font-medium">{learners.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}</span> a{' '}
                <span className="font-medium">{Math.min(currentPage * PAGE_SIZE, totalLearners)}</span> sur{' '}
                <span className="font-medium">{totalLearners}</span> resultats
              </div>

              <div className="flex items-center space-x-2">
                <button
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                >
                  Precedent
                </button>
                <span className="px-2 text-sm text-gray-600">
                  Page {currentPage}/{totalPages}
                </span>
                <button
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                >
                  Suivant
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
