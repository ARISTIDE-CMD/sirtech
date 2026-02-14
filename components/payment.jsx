import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { paymentsService, studentsService, trainingsService } from '../src/services'

const paymentTypeLabels = {
  complet: 'Paiement complet',
  avance: 'Avance',
}

const StatIcon = ({ type }) => {
  switch (type) {
    case 'revenue':
      return (
        <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 2v20M7.5 7.5c0-1.93 2.01-3.5 4.5-3.5s4.5 1.57 4.5 3.5S14.49 11 12 11s-4.5 1.57-4.5 3.5S9.51 18 12 18s4.5-1.57 4.5-3.5" />
        </svg>
      )
    case 'paid':
      return (
        <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M20 7 9 18l-5-5" />
        </svg>
      )
    case 'advance':
      return (
        <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M3 12h18" />
          <path d="m13 6 6 6-6 6" />
        </svg>
      )
    default:
      return null
  }
}

const PanelIcon = ({ type }) => {
  if (type === 'payment') {
    return (
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M3 7h18v10H3z" />
        <path d="M3 11h18M7 15h3" />
      </svg>
    )
  }

  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

const ActionIcon = ({ type }) => {
  if (type === 'pay') {
    return (
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M3 7h18v10H3z" />
        <path d="M3 11h18" />
      </svg>
    )
  }

  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M4 7h16" />
      <path d="M10 11v6M14 11v6" />
      <path d="M6 7l1 12h10l1-12" />
      <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  )
}

const formatAmount = (value) => {
  return Number(value || 0).toLocaleString('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
  })
}

const splitFullName = (fullName) => {
  const parts = fullName.trim().split(/\s+/)
  if (!parts.length) return { firstName: '', lastName: '' }

  return {
    firstName: parts[0] ?? '',
    lastName: parts.slice(1).join(' ') || 'Non renseigne',
  }
}

const toPositiveNumber = (value) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

const getPaymentTypeLabel = (value) => {
  return paymentTypeLabels[value] || 'Non defini'
}

const paymentStatusLabels = {
  paye: 'Paye',
  avance: 'Avance',
  non_paye: 'Non paye',
  tarif_manquant: 'Tarif manquant',
}

const getPaymentStatus = ({ trainingFee, amountPaid }) => {
  const fee = toPositiveNumber(trainingFee)
  const paid = Number(amountPaid || 0)

  if (!fee) return 'tarif_manquant'
  if (paid >= fee) return 'paye'
  if (paid > 0) return 'avance'
  return 'non_paye'
}

const getPaymentStatusClass = (status) => {
  if (status === 'paye') return 'bg-green-100 text-green-700'
  if (status === 'avance') return 'bg-amber-100 text-amber-700'
  if (status === 'non_paye') return 'bg-red-100 text-red-700'
  return 'bg-gray-100 text-gray-600'
}

const getRemainingClass = (remainingDue, trainingFee) => {
  if (remainingDue == null || !trainingFee) return 'bg-gray-100 text-gray-600'
  if (remainingDue <= 0) return 'bg-green-100 text-green-700'
  if (remainingDue <= trainingFee / 2) return 'bg-amber-100 text-amber-700'
  return 'bg-red-100 text-red-700'
}

export default function FinancialOverview() {
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('')

  const [fullName, setFullName] = useState('')
  const [contact, setContact] = useState('')
  const [selectedTrainingId, setSelectedTrainingId] = useState('')
  const [isCreating, setIsCreating] = useState(false)

  const [selectedPaymentStudentId, setSelectedPaymentStudentId] = useState('')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentType, setPaymentType] = useState('avance')
  const [isPaying, setIsPaying] = useState(false)

  const [activeEntryPanel, setActiveEntryPanel] = useState('payment')

  const [financialStats, setFinancialStats] = useState([])
  const [studentFinancials, setStudentFinancials] = useState([])
  const [studentsCatalog, setStudentsCatalog] = useState([])
  const [recentActivity, setRecentActivity] = useState([])
  const [trainings, setTrainings] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery.trim())
    }, 250)

    return () => clearTimeout(timeoutId)
  }, [searchQuery])

  const loadFinancialData = useCallback(async () => {
    try {
      setIsLoading(true)
      setErrorMessage('')

      const [totalRevenue, studentsResponse, trainingsResponse, recentPayments] = await Promise.all([
        paymentsService.getTotalRevenue(),
        studentsService.listStudents({
          search: debouncedSearchQuery,
          page: 1,
          pageSize: 50,
          orderBy: 'created_at',
          ascending: false,
        }),
        trainingsService.listTrainings({ page: 1, pageSize: 300, orderBy: 'name', ascending: true }),
        paymentsService.getRecentPayments(8),
      ])

      const trainingsRows = trainingsResponse.data ?? []
      const trainingFeeMap = new Map(
        trainingsRows.map((training) => [training.id, toPositiveNumber(training.tuition_fee)]),
      )

      const students = studentsResponse.data ?? []
      const studentCatalogRows = students.map((student) => ({
        id: student.id,
        name: `${student.first_name} ${student.last_name}`.trim(),
        trainingId: student.training_id,
        trainingName: student.trainings?.name ?? 'Sans formation',
        trainingFee: trainingFeeMap.get(student.training_id) ?? null,
      }))

      setStudentsCatalog(studentCatalogRows)

      const studentIds = students.map((student) => student.id)
      const paymentSummariesByStudent = await paymentsService.getPaymentSummariesByStudentIds(studentIds)

      const financialRows = students.map((student) => {
        const summary = paymentSummariesByStudent[student.id] ?? {
          totalPaid: 0,
          paymentsCount: 0,
          latestPaymentType: null,
        }
        const totalPaid = Number(summary.totalPaid || 0)
        const trainingFee = trainingFeeMap.get(student.training_id) ?? null
        const remainingDue = trainingFee == null ? null : Number(Math.max(0, trainingFee - totalPaid).toFixed(2))
        const paymentStatus = getPaymentStatus({ trainingFee, amountPaid: totalPaid })

        return {
          id: student.id,
          name: `${student.first_name} ${student.last_name}`.trim(),
          course: student.trainings?.name ?? 'Sans formation',
          amountPaid: totalPaid,
          trainingFee,
          remainingDue,
          paymentStatus,
          latestPaymentType: summary.latestPaymentType,
          paymentsCount: summary.paymentsCount,
          isFullyPaid: paymentStatus === 'paye',
        }
      })

      const paidStudents = financialRows.filter((row) => row.amountPaid > 0).length
      const advancesCount = (recentPayments ?? []).filter((payment) => payment.payment_type === 'avance').length

      setFinancialStats([
        {
          title: 'Revenu total',
          value: formatAmount(totalRevenue),
          iconType: 'revenue',
        },
        {
          title: 'Etudiants payeurs',
          value: String(paidStudents),
          iconType: 'paid',
        },
        {
          title: 'Avances recentes',
          value: String(advancesCount),
          iconType: 'advance',
        },
      ])

      setStudentFinancials(financialRows)
      setTrainings(trainingsRows)

      const recentRows = (recentPayments ?? []).map((payment) => {
        const studentName = payment.students
          ? `${payment.students.first_name ?? ''} ${payment.students.last_name ?? ''}`.trim()
          : 'Etudiant inconnu'

        const typeLabel = getPaymentTypeLabel(payment.payment_type)

        return {
          id: payment.id,
          text: `${typeLabel} de ${formatAmount(payment.amount)} enregistre pour ${studentName}`,
          time: payment.created_at ? new Date(payment.created_at).toLocaleString('fr-FR') : '-',
        }
      })

      setRecentActivity(recentRows)
    } catch (error) {
      setErrorMessage(error?.message || 'Erreur lors du chargement des finances.')
      setStudentFinancials([])
      setStudentsCatalog([])
      setRecentActivity([])
      setFinancialStats([])
    } finally {
      setIsLoading(false)
    }
  }, [debouncedSearchQuery])

  useEffect(() => {
    loadFinancialData()
  }, [loadFinancialData])

  const selectedPaymentStudent = useMemo(() => {
    return studentsCatalog.find((student) => student.id === selectedPaymentStudentId) || null
  }, [studentsCatalog, selectedPaymentStudentId])

  const selectedStudentFinancial = useMemo(() => {
    return studentFinancials.find((student) => student.id === selectedPaymentStudentId) || null
  }, [studentFinancials, selectedPaymentStudentId])

  const selectedTrainingFee = useMemo(() => {
    return toPositiveNumber(selectedPaymentStudent?.trainingFee)
  }, [selectedPaymentStudent])

  const selectedRemainingDue = useMemo(() => {
    if (!selectedStudentFinancial) return selectedTrainingFee
    return selectedStudentFinancial.remainingDue
  }, [selectedStudentFinancial, selectedTrainingFee])

  const minimumAdvance = useMemo(() => {
    if (!selectedTrainingFee) return null
    return Number((selectedTrainingFee / 4).toFixed(2))
  }, [selectedTrainingFee])

  useEffect(() => {
    if (!selectedPaymentStudentId) return

    if (paymentType === 'complet') {
      if (selectedRemainingDue != null) {
        setPaymentAmount(String(selectedRemainingDue))
      } else {
        setPaymentAmount('')
      }
    }
  }, [paymentType, selectedPaymentStudentId, selectedRemainingDue])

  const handleCreateStudent = async () => {
    const { firstName, lastName } = splitFullName(fullName)

    if (!firstName) {
      setErrorMessage('Le nom complet est obligatoire pour creer un etudiant.')
      return
    }

    try {
      setIsCreating(true)
      setErrorMessage('')

      await studentsService.createStudent({
        first_name: firstName,
        last_name: lastName,
        phone: contact || null,
        training_id: selectedTrainingId || null,
      })

      setFullName('')
      setContact('')
      setSelectedTrainingId('')
      await loadFinancialData()
    } catch (error) {
      setErrorMessage(error?.message || 'Impossible de creer l\'etudiant.')
    } finally {
      setIsCreating(false)
    }
  }

  const handleCreatePayment = async () => {
    if (!selectedPaymentStudentId) {
      setErrorMessage('Selectionnez un etudiant avant de valider le paiement.')
      return
    }

    if (!selectedTrainingFee) {
      setErrorMessage('La formation de cet etudiant ne contient pas de tarif.')
      return
    }

    let amount = Number(paymentAmount)

    if (paymentType === 'complet') {
      if (selectedRemainingDue == null) {
        setErrorMessage('Impossible de calculer le reste a payer pour cet etudiant.')
        return
      }

      if (selectedRemainingDue <= 0) {
        setErrorMessage('Cet etudiant a deja solde sa formation.')
        return
      }

      amount = selectedRemainingDue
      setPaymentAmount(String(selectedRemainingDue))
    } else {
      if (!Number.isFinite(amount) || amount <= 0) {
        setErrorMessage('Le montant du paiement doit etre superieur a 0.')
        return
      }

      if (minimumAdvance && amount < minimumAdvance) {
        setErrorMessage(`Pour une avance, le minimum est ${formatAmount(minimumAdvance)}.`)
        return
      }

      if (selectedRemainingDue != null && amount > selectedRemainingDue) {
        setErrorMessage(`Le montant ne peut pas depasser le reste a payer (${formatAmount(selectedRemainingDue)}).`)
        return
      }
    }

    try {
      setIsPaying(true)
      setErrorMessage('')

      await paymentsService.createPayment({
        student_id: selectedPaymentStudentId,
        amount,
        payment_type: paymentType,
      })

      setSelectedPaymentStudentId('')
      setPaymentAmount('')
      setPaymentType('avance')
      await loadFinancialData()
    } catch (error) {
      setErrorMessage(error?.message || 'Impossible d\'enregistrer le paiement.')
    } finally {
      setIsPaying(false)
    }
  }

  const handlePreparePayment = (student) => {
    if (student.isFullyPaid) return

    if (!student.trainingFee) {
      setErrorMessage('Impossible de payer: tarif de formation manquant pour cet etudiant.')
      return
    }

    setActiveEntryPanel('payment')
    setSelectedPaymentStudentId(student.id)
    setPaymentType('complet')
  }

  const handleDeleteStudent = async (student) => {
    const isConfirmed = window.confirm(`Supprimer ${student.name} ?`)
    if (!isConfirmed) return

    try {
      setErrorMessage('')
      await studentsService.deleteStudent(student.id)

      if (selectedPaymentStudentId === student.id) {
        setSelectedPaymentStudentId('')
        setPaymentAmount('')
      }

      await loadFinancialData()
    } catch (error) {
      setErrorMessage(error?.message || 'Suppression impossible pour cet etudiant.')
    }
  }

  const filteredStudentFinancials = useMemo(() => {
    if (!searchQuery.trim()) return studentFinancials

    const term = searchQuery.toLowerCase()
    return studentFinancials.filter((row) => {
      return row.name.toLowerCase().includes(term) || row.course.toLowerCase().includes(term)
    })
  }, [studentFinancials, searchQuery])

  const skeletonRows = Array.from({ length: 5 })

  return (
    <div className="flex h-screen bg-gray-50">
      <div className="w-64 bg-white border-r border-gray-200 flex flex-col" />

      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="bg-white border-b border-gray-200 px-8 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-semibold text-gray-900">Apercu financier</h1>
            <input
              type="text"
              placeholder="Rechercher un etudiant..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="pl-4 pr-4 py-2 w-72 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
            />
          </div>
        </header>

        <main className="flex-1 overflow-y-auto bg-gray-50 p-8 space-y-8">
          {errorMessage && <p className="text-sm text-red-600">{errorMessage}</p>}

          <div className="grid grid-cols-3 gap-6">
            {isLoading &&
              skeletonRows.slice(0, 3).map((_, index) => (
                <div key={`stats-skeleton-${index}`} className="bg-white rounded-lg shadow-sm p-6 animate-pulse">
                  <div className="h-4 w-28 bg-gray-200 rounded mb-3" />
                  <div className="h-8 w-24 bg-gray-200 rounded" />
                </div>
              ))}

            {!isLoading &&
              financialStats.map((stat) => (
                <div key={stat.title} className="bg-white rounded-lg shadow-sm p-6">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-sm text-gray-500 mb-1">{stat.title}</div>
                      <div className="text-2xl font-bold text-gray-900">{stat.value}</div>
                    </div>
                    <div className="text-teal-700">
                      <StatIcon type={stat.iconType} />
                    </div>
                  </div>
                </div>
              ))}
          </div>

          <div className="grid grid-cols-3 gap-8">
            <div className="col-span-2 bg-white rounded-lg shadow-sm">
              <div className="px-6 py-4 border-b border-gray-200">
                <h2 className="text-lg font-semibold text-gray-900">Finances des etudiants</h2>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Etudiant</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Formation</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Montant verse</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Statut</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Reste</th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {isLoading &&
                      skeletonRows.map((_, index) => (
                        <tr key={`payment-table-skeleton-${index}`}>
                          <td className="px-6 py-4"><div className="h-4 w-32 bg-gray-200 rounded animate-pulse" /></td>
                          <td className="px-6 py-4"><div className="h-4 w-24 bg-gray-200 rounded animate-pulse" /></td>
                          <td className="px-6 py-4"><div className="h-4 w-20 bg-gray-200 rounded animate-pulse" /></td>
                          <td className="px-6 py-4"><div className="h-6 w-24 bg-gray-200 rounded-full animate-pulse" /></td>
                          <td className="px-6 py-4"><div className="h-4 w-8 bg-gray-200 rounded animate-pulse" /></td>
                          <td className="px-6 py-4"><div className="ml-auto h-8 w-24 bg-gray-200 rounded animate-pulse" /></td>
                        </tr>
                      ))}

                    {!isLoading && filteredStudentFinancials.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-6 py-8 text-center text-sm text-gray-500">
                          Aucun etudiant trouve.
                        </td>
                      </tr>
                    )}

                    {!isLoading &&
                      filteredStudentFinancials.map((student) => (
                        <tr key={student.id} className="hover:bg-gray-50 transition-colors">
                          <td className="px-6 py-4 text-sm text-gray-900">{student.name}</td>
                          <td className="px-6 py-4 text-sm text-gray-600">{student.course}</td>
                          <td className={`px-6 py-4 text-sm font-semibold ${student.amountPaid > 0 ? 'text-teal-700' : 'text-gray-500'}`}>
                            {formatAmount(student.amountPaid)}
                          </td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${getPaymentStatusClass(student.paymentStatus)}`}>
                              {paymentStatusLabels[student.paymentStatus]}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${getRemainingClass(student.remainingDue, student.trainingFee)}`}>
                              {student.remainingDue == null ? 'Tarif non defini' : formatAmount(student.remainingDue)}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm">
                            <div className="flex items-center justify-end gap-2">
                              {!student.isFullyPaid && (
                                <button
                                  type="button"
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border ${
                                    student.trainingFee
                                      ? 'border-teal-300 text-teal-700 hover:bg-teal-50'
                                      : 'border-gray-300 text-gray-400 cursor-not-allowed'
                                  }`}
                                  onClick={() => handlePreparePayment(student)}
                                  disabled={!student.trainingFee}
                                >
                                  <ActionIcon type="pay" />
                                  Payer
                                </button>
                              )}
                              <button
                                type="button"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-red-300 text-red-700 hover:bg-red-50"
                                onClick={() => handleDeleteStudent(student)}
                              >
                                <ActionIcon type="delete" />
                                Supprimer
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="col-span-1 space-y-8">
              <div className="bg-white rounded-lg shadow-sm p-4">
                <p className="text-xs uppercase tracking-wide text-gray-500 mb-3">Blocs d'enregistrement</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-sm ${
                      activeEntryPanel === 'payment'
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : 'border-gray-300 text-gray-700 hover:bg-gray-100'
                    }`}
                    onClick={() => setActiveEntryPanel('payment')}
                  >
                    <PanelIcon type="payment" />
                    Paiement
                  </button>
                  <button
                    type="button"
                    className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-sm ${
                      activeEntryPanel === 'student'
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : 'border-gray-300 text-gray-700 hover:bg-gray-100'
                    }`}
                    onClick={() => setActiveEntryPanel('student')}
                  >
                    <PanelIcon type="student" />
                    Etudiant
                  </button>
                </div>
              </div>

              {activeEntryPanel === 'payment' && (
                <div className="bg-white rounded-lg shadow-sm">
                  <div className="px-6 py-4 border-b border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900">Enregistrer un paiement</h3>
                  </div>

                  <div className="p-6 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Etudiant</label>
                      <select
                        value={selectedPaymentStudentId}
                        onChange={(event) => setSelectedPaymentStudentId(event.target.value)}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                      >
                        <option value="">Selectionner</option>
                        {studentsCatalog.map((student) => (
                          <option key={student.id} value={student.id}>
                            {student.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedPaymentStudent && (
                      <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
                        <p>
                          Formation: <span className="font-medium">{selectedPaymentStudent.trainingName}</span>
                        </p>
                        <p>
                          Tarif: <span className="font-medium">{selectedTrainingFee ? formatAmount(selectedTrainingFee) : 'Non defini'}</span>
                        </p>
                        <p>
                          Statut: <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${getPaymentStatusClass(selectedStudentFinancial?.paymentStatus)}`}>
                            {paymentStatusLabels[selectedStudentFinancial?.paymentStatus] || 'Non defini'}
                          </span>
                        </p>
                        <p>
                          Reste: <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${getRemainingClass(selectedRemainingDue, selectedTrainingFee)}`}>
                            {selectedRemainingDue == null ? 'Tarif non defini' : formatAmount(selectedRemainingDue)}
                          </span>
                        </p>
                        {paymentType === 'avance' && minimumAdvance && (
                          <p>
                            Minimum avance: <span className="font-medium">{formatAmount(minimumAdvance)}</span>
                          </p>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Type de paiement</label>
                      <div className="space-y-2">
                        <label className="flex items-center gap-2 text-sm text-gray-700">
                          <input
                            type="radio"
                            name="paymentType"
                            value="complet"
                            checked={paymentType === 'complet'}
                            onChange={(event) => setPaymentType(event.target.value)}
                            className="w-4 h-4 text-teal-700 border-gray-300 focus:ring-teal-500"
                          />
                          Paiement complet
                        </label>
                        <label className="flex items-center gap-2 text-sm text-gray-700">
                          <input
                            type="radio"
                            name="paymentType"
                            value="avance"
                            checked={paymentType === 'avance'}
                            onChange={(event) => setPaymentType(event.target.value)}
                            className="w-4 h-4 text-teal-700 border-gray-300 focus:ring-teal-500"
                          />
                          Avance
                        </label>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Montant</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={paymentAmount}
                        onChange={(event) => setPaymentAmount(event.target.value)}
                        placeholder="ex. 350"
                        readOnly={paymentType === 'complet'}
                        className={`w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none ${
                          paymentType === 'complet' ? 'bg-gray-100 text-gray-700' : ''
                        }`}
                      />
                    </div>

                    <button
                      onClick={handleCreatePayment}
                      disabled={isPaying}
                      className="w-full bg-teal-700 hover:bg-teal-800 text-white font-medium py-3 rounded-lg transition-colors disabled:opacity-70"
                    >
                      {isPaying ? 'Enregistrement...' : 'Valider le paiement'}
                    </button>
                  </div>
                </div>
              )}

              {activeEntryPanel === 'student' && (
                <div className="bg-white rounded-lg shadow-sm">
                  <div className="px-6 py-4 border-b border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900">Ajouter un etudiant</h3>
                  </div>

                  <div className="p-6 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Nom complet</label>
                      <input
                        type="text"
                        placeholder="ex. Marie Dupont"
                        value={fullName}
                        onChange={(event) => setFullName(event.target.value)}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Telephone</label>
                      <input
                        type="text"
                        placeholder="ex. +33 6 00 00 00 00"
                        value={contact}
                        onChange={(event) => setContact(event.target.value)}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Formation</label>
                      <select
                        value={selectedTrainingId}
                        onChange={(event) => setSelectedTrainingId(event.target.value)}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                      >
                        <option value="">Aucune</option>
                        {trainings.map((training) => (
                          <option key={training.id} value={training.id}>
                            {training.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      onClick={handleCreateStudent}
                      disabled={isCreating}
                      className="w-full bg-teal-700 hover:bg-teal-800 text-white font-medium py-3 rounded-lg transition-colors disabled:opacity-70"
                    >
                      {isCreating ? 'Creation...' : 'Creer etudiant'}
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-lg shadow-sm">
                <div className="px-6 py-4 border-b border-gray-200">
                  <h3 className="text-sm font-semibold text-gray-900">Activite recente</h3>
                </div>

                <div className="divide-y divide-gray-200">
                  {isLoading &&
                    skeletonRows.slice(0, 3).map((_, index) => (
                      <div key={`recent-activity-skeleton-${index}`} className="p-6 animate-pulse">
                        <div className="h-4 w-full bg-gray-200 rounded mb-2" />
                        <div className="h-4 w-24 bg-gray-200 rounded" />
                      </div>
                    ))}

                  {!isLoading && recentActivity.length === 0 && (
                    <div className="p-6 text-sm text-gray-500">Aucune activite recente.</div>
                  )}
                  {!isLoading &&
                    recentActivity.map((activity) => (
                      <div key={activity.id} className="p-6">
                        <p className="text-sm text-gray-900">{activity.text}</p>
                        <p className="text-xs text-gray-500 mt-1">{activity.time}</p>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
