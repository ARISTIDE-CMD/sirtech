import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { enrollmentsService, paymentsService, studentsService, trainingsService } from '../src/services'
import TopBarPortal from './topBarPortal'
import { useUiLanguage } from '../src/hooks/useUiLanguage'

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
  const amount = Number(value || 0)
  if (!Number.isFinite(amount)) return '0 F CFA'
  return `${Math.round(amount).toLocaleString('fr-FR')} F CFA`
}

const splitFullName = (fullName) => {
  const parts = fullName.trim().split(/\s+/)
  if (!parts.length) return { firstName: '', lastName: '' }

  return {
    firstName: parts[0] ?? '',
    lastName: parts.slice(1).join(' ') || 'N/A',
  }
}

const toPositiveNumber = (value) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const isUuid = (value) => UUID_PATTERN.test(String(value || ''))

const emptyPaymentSummary = () => ({
  totalPaid: 0,
  paymentsCount: 0,
  latestPaymentType: null,
  latestPaymentDate: null,
})

const updateSummary = (summary, payment) => {
  summary.totalPaid += Number(payment.amount || 0)
  summary.paymentsCount += 1

  if (!summary.latestPaymentDate || String(payment.created_at) > String(summary.latestPaymentDate)) {
    summary.latestPaymentDate = payment.created_at
    summary.latestPaymentType = payment.payment_type ?? null
  }
}

const countRecentAdvances = (recentPayments = [], financialRows = []) => {
  const rowsByEnrollmentId = new Map(financialRows.map((row) => [row.enrollmentId, row]))
  const rowsByStudentId = financialRows.reduce((acc, row) => {
    const studentId = row.studentId
    if (!studentId) return acc
    if (!acc.has(studentId)) acc.set(studentId, [])
    acc.get(studentId).push(row)
    return acc
  }, new Map())

  return recentPayments.reduce((total, payment) => {
    if (payment.payment_type === 'avance') return total + 1
    if (payment.payment_type === 'complet') return total

    const amount = Number(payment.amount || 0)
    if (!Number.isFinite(amount) || amount <= 0) return total

    let row = null
    if (payment.enrollment_id && rowsByEnrollmentId.has(payment.enrollment_id)) {
      row = rowsByEnrollmentId.get(payment.enrollment_id)
    } else if (payment.student_id) {
      const studentRows = rowsByStudentId.get(payment.student_id) ?? []
      if (studentRows.length === 1) {
        row = studentRows[0]
      }
    }

    if (!row || row.trainingFee == null || row.remainingDue == null) return total

    const remainingBeforePayment = Number(row.remainingDue || 0) + amount
    if (remainingBeforePayment > amount) return total + 1

    return total
  }, 0)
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

const toDateKey = (value) => {
  if (!value) return ''

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toISOString().slice(0, 10)
}

export default function FinancialOverview() {
  const language = useUiLanguage()
  const isEn = language === 'en'
  const t = {
    pageTitle: isEn ? 'Financial overview' : 'Apercu financier',
    searchPlaceholder: isEn ? 'Search a student...' : 'Rechercher un etudiant...',
    financeStudents: isEn ? 'Student finances' : 'Finances des etudiants',
    allStatuses: isEn ? 'All statuses' : 'Tous les statuts',
    unpaid: isEn ? 'Unpaid' : 'Non paye',
    advance: isEn ? 'Advance' : 'Avance',
    paid: isEn ? 'Paid' : 'Paye',
    missingFee: isEn ? 'Fee missing' : 'Tarif manquant',
    allTrainings: isEn ? 'All trainings' : 'Toutes les formations',
    results: isEn ? 'result(s)' : 'resultat(s)',
    resetFilters: isEn ? 'Reset filters' : 'Reinitialiser les filtres',
    student: isEn ? 'Student' : 'Etudiant',
    training: isEn ? 'Training' : 'Formation',
    amountPaid: isEn ? 'Amount paid' : 'Montant verse',
    status: isEn ? 'Status' : 'Statut',
    remaining: isEn ? 'Remaining' : 'Reste',
    actions: isEn ? 'Actions' : 'Actions',
    noStudentFound: isEn ? 'No students found.' : 'Aucun etudiant trouve.',
    pay: isEn ? 'Pay' : 'Payer',
    delete: isEn ? 'Delete' : 'Supprimer',
    feeNotSet: isEn ? 'Fee not set' : 'Tarif non defini',
    entryBlocks: isEn ? 'Entry blocks' : "Blocs d'enregistrement",
    payment: isEn ? 'Payment' : 'Paiement',
    studentLabel: isEn ? 'Student' : 'Etudiant',
    savePayment: isEn ? 'Record payment' : 'Enregistrer un paiement',
    select: isEn ? 'Select' : 'Selectionner',
    fee: isEn ? 'Fee' : 'Tarif',
    paymentType: isEn ? 'Payment type' : 'Type de paiement',
    fullPayment: isEn ? 'Full payment' : 'Paiement complet',
    amount: isEn ? 'Amount' : 'Montant',
    save: isEn ? 'Save payment' : 'Valider le paiement',
    saving: isEn ? 'Saving...' : 'Enregistrement...',
    addStudent: isEn ? 'Add student' : 'Ajouter un etudiant',
    existingStudent: isEn ? 'Existing student' : 'Etudiant existant',
    selectStudent: isEn ? 'Select student' : "Selectionner l'etudiant",
    currentTraining: isEn ? 'Current training' : 'Formation actuelle',
    fullName: isEn ? 'Full name' : 'Nom complet',
    phone: isEn ? 'Phone' : 'Telephone',
    none: isEn ? 'None' : 'Aucune',
    assignTraining: isEn ? 'Assign training' : 'Assigner la formation',
    createStudent: isEn ? 'Create student' : 'Creer etudiant',
    noTraining: isEn ? 'No training' : 'Sans formation',
    unknownStudent: isEn ? 'Unknown student' : 'Etudiant inconnu',
    unassignedTraining: isEn ? 'Unassigned training' : 'Formation non assignee',
    unnamedTraining: isEn ? 'Unnamed training' : 'Formation sans nom',
    loadError: isEn ? 'Failed to load finances.' : 'Erreur lors du chargement des finances.',
    existingStudentRequired: isEn ? 'Select an existing student.' : 'Selectionnez un etudiant existant.',
    selectTrainingRequired: isEn ? 'Select the training to assign.' : 'Selectionnez la formation a assigner.',
    fullNameRequired: isEn ? 'Full name is required to create a student.' : 'Le nom complet est obligatoire pour creer un etudiant.',
    addOrAssignError: isEn ? 'Failed to add or assign this student.' : "Impossible d'ajouter ou d'associer cet etudiant.",
    selectEnrollmentRequired: isEn ? 'Select a student/training enrollment before recording payment.' : 'Selectionnez une inscription etudiant/formation avant de valider le paiement.',
    missingStudentFee: isEn ? 'This student enrollment has no fee configured.' : 'La formation de cet etudiant ne contient pas de tarif.',
    cannotComputeRemaining: isEn ? 'Unable to compute remaining amount for this student.' : 'Impossible de calculer le reste a payer pour cet etudiant.',
    alreadySettled: isEn ? 'This student has already fully paid this training.' : 'Cet etudiant a deja solde sa formation.',
    paymentAmountPositive: isEn ? 'Payment amount must be greater than 0.' : 'Le montant du paiement doit etre superieur a 0.',
    minimumAdvanceError: isEn ? 'For an advance, the minimum is' : 'Pour une avance, le minimum est',
    maxRemainingError: isEn ? 'Amount cannot exceed remaining due' : 'Le montant ne peut pas depasser le reste a payer',
    savePaymentError: isEn ? 'Failed to save payment.' : "Impossible d'enregistrer le paiement.",
    cannotPayMissingFee: isEn ? 'Cannot pay: missing training fee for this student.' : 'Impossible de payer: tarif de formation manquant pour cet etudiant.',
    confirmDelete: isEn ? 'Delete' : 'Supprimer',
    deleteStudentError: isEn ? 'Unable to delete this student.' : 'Suppression impossible pour cet etudiant.',
    minAdvanceLabel: isEn ? 'Minimum advance' : 'Minimum avance',
    amountPlaceholder: isEn ? 'e.g. 350' : 'ex. 350',
    fullNamePlaceholder: isEn ? 'e.g. Marie Dupont' : 'ex. Marie Dupont',
    phonePlaceholder: isEn ? 'e.g. +33 6 00 00 00 00' : 'ex. +33 6 00 00 00 00',
  }
  const paymentStatusText = {
    paye: t.paid,
    avance: t.advance,
    non_paye: t.unpaid,
    tarif_manquant: t.missingFee,
  }

  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('')
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all')
  const [trainingFilter, setTrainingFilter] = useState('all')
  const [dateFromFilter, setDateFromFilter] = useState('')
  const [dateToFilter, setDateToFilter] = useState('')

  const [fullName, setFullName] = useState('')
  const [contact, setContact] = useState('')
  const [selectedTrainingId, setSelectedTrainingId] = useState('')
  const [useExistingStudent, setUseExistingStudent] = useState(false)
  const [selectedExistingStudentId, setSelectedExistingStudentId] = useState('')
  const [isCreating, setIsCreating] = useState(false)

  const [selectedPaymentEnrollmentId, setSelectedPaymentEnrollmentId] = useState('')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentType, setPaymentType] = useState('avance')
  const [isPaying, setIsPaying] = useState(false)

  const [activeEntryPanel, setActiveEntryPanel] = useState('payment')

  const [financialStats, setFinancialStats] = useState([])
  const [studentFinancials, setStudentFinancials] = useState([])
  const [studentsCatalog, setStudentsCatalog] = useState([])
  const [enrollmentsCatalog, setEnrollmentsCatalog] = useState([])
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

      const [totalRevenue, studentsResponse, trainingsResponse, enrollmentsResponse, recentPayments] = await Promise.all([
        paymentsService.getTotalRevenue(),
        studentsService.listStudents({
          search: debouncedSearchQuery,
          page: 1,
          pageSize: 50,
          orderBy: 'created_at',
          ascending: false,
        }),
        trainingsService.listTrainings({ page: 1, pageSize: 300, orderBy: 'name', ascending: true }),
        enrollmentsService.listEnrollments({ page: 1, pageSize: 1000, orderBy: 'enrolled_at', ascending: false }),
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
        trainingName: student.trainings?.name ?? t.noTraining,
        trainingFee: trainingFeeMap.get(student.training_id) ?? null,
      }))

      setStudentsCatalog(studentCatalogRows)

      const enrollmentsRows = enrollmentsResponse.data ?? []
      const enrollmentCatalogRows = enrollmentsRows.map((enrollment) => {
        const studentName = enrollment.students
          ? `${enrollment.students.first_name ?? ''} ${enrollment.students.last_name ?? ''}`.trim()
          : t.unknownStudent

        return {
          enrollmentId: enrollment.id,
          studentId: enrollment.student_id,
          studentName,
          trainingId: enrollment.training_id,
          trainingName: enrollment.trainings?.name ?? t.unassignedTraining,
          trainingFee: toPositiveNumber(enrollment.trainings?.tuition_fee) ?? trainingFeeMap.get(enrollment.training_id) ?? null,
          enrolledAt: enrollment.enrolled_at ?? enrollment.created_at ?? null,
        }
      })

      setEnrollmentsCatalog(enrollmentCatalogRows)

      const enrollmentIds = enrollmentCatalogRows.map((enrollment) => enrollment.enrollmentId).filter(isUuid)
      const studentIds = [...new Set(enrollmentCatalogRows.map((enrollment) => enrollment.studentId).filter(Boolean))]
      const enrollmentsCountByStudent = enrollmentCatalogRows.reduce((acc, enrollment) => {
        acc[enrollment.studentId] = (acc[enrollment.studentId] ?? 0) + 1
        return acc
      }, {})

      const paymentsRows = studentIds.length
        ? await paymentsService.getPaymentsByStudentIds(studentIds)
        : []

      const enrollmentIdSet = new Set(enrollmentIds)
      const paymentSummariesByEnrollment = {}
      const fallbackPaymentSummariesByStudent = {}
      const studentHasEnrollmentPayments = {}

      for (const payment of paymentsRows) {
        const studentId = payment.student_id
        if (!studentId) continue

        const rawEnrollmentId = payment.enrollment_id
        const matchedEnrollmentId = rawEnrollmentId && enrollmentIdSet.has(rawEnrollmentId) ? rawEnrollmentId : null

        if (matchedEnrollmentId) {
          if (!paymentSummariesByEnrollment[matchedEnrollmentId]) {
            paymentSummariesByEnrollment[matchedEnrollmentId] = emptyPaymentSummary()
          }
          updateSummary(paymentSummariesByEnrollment[matchedEnrollmentId], payment)
          studentHasEnrollmentPayments[studentId] = true
          continue
        }

        if (!fallbackPaymentSummariesByStudent[studentId]) {
          fallbackPaymentSummariesByStudent[studentId] = emptyPaymentSummary()
        }
        updateSummary(fallbackPaymentSummariesByStudent[studentId], payment)
      }

      const financialRows = enrollmentCatalogRows.map((enrollment) => {
        const enrollmentSummary = isUuid(enrollment.enrollmentId)
          ? paymentSummariesByEnrollment[enrollment.enrollmentId] ?? null
          : null
        const studentSummary = fallbackPaymentSummariesByStudent[enrollment.studentId] ?? emptyPaymentSummary()
        const hasEnrollmentScopedPayments = Boolean(studentHasEnrollmentPayments[enrollment.studentId])
        const canUseStudentSummary = (
          !isUuid(enrollment.enrollmentId) ||
          !hasEnrollmentScopedPayments ||
          (enrollmentsCountByStudent[enrollment.studentId] ?? 0) <= 1
        )
        const summary = enrollmentSummary ?? (canUseStudentSummary ? studentSummary : emptyPaymentSummary())

        const totalPaid = Number(summary.totalPaid || 0)
        const trainingFee = enrollment.trainingFee
        const remainingDue = trainingFee == null ? null : Number(Math.max(0, trainingFee - totalPaid).toFixed(2))
        const paymentStatus = getPaymentStatus({ trainingFee, amountPaid: totalPaid })
        const referenceDate = summary.latestPaymentDate ?? enrollment.enrolledAt ?? null

        return {
          id: enrollment.enrollmentId,
          enrollmentId: enrollment.enrollmentId,
          studentId: enrollment.studentId,
          trainingId: enrollment.trainingId,
          name: enrollment.studentName,
          course: enrollment.trainingName,
          amountPaid: totalPaid,
          trainingFee,
          remainingDue,
          paymentStatus,
          latestPaymentType: summary.latestPaymentType,
          latestPaymentDate: summary.latestPaymentDate,
          referenceDateKey: toDateKey(referenceDate),
          paymentsCount: summary.paymentsCount,
          isFullyPaid: paymentStatus === 'paye',
        }
      })

      const paidStudents = new Set(
        financialRows.filter((row) => row.amountPaid > 0).map((row) => row.studentId),
      ).size
      const advancesCount = countRecentAdvances(recentPayments ?? [], financialRows)

      setFinancialStats([
        {
                          title: isEn ? 'Total revenue' : 'Revenu total',
          value: formatAmount(totalRevenue),
          iconType: 'revenue',
        },
        {
          title: isEn ? 'Paying students' : 'Etudiants payeurs',
          value: String(paidStudents),
          iconType: 'paid',
        },
        {
          title: isEn ? 'Recent advances' : 'Avances recentes',
          value: String(advancesCount),
          iconType: 'advance',
        },
      ])

      setStudentFinancials(financialRows)
      setTrainings(trainingsRows)
    } catch (error) {
      setErrorMessage(error?.message || t.loadError)
      setStudentFinancials([])
      setStudentsCatalog([])
      setEnrollmentsCatalog([])
      setFinancialStats([])
    } finally {
      setIsLoading(false)
    }
  }, [debouncedSearchQuery, isEn, t.loadError, t.noTraining, t.unassignedTraining, t.unknownStudent])

  useEffect(() => {
    loadFinancialData()
  }, [loadFinancialData])

  const selectedPaymentEnrollment = useMemo(() => {
    return enrollmentsCatalog.find((enrollment) => enrollment.enrollmentId === selectedPaymentEnrollmentId) || null
  }, [enrollmentsCatalog, selectedPaymentEnrollmentId])

  const selectedStudentFinancial = useMemo(() => {
    return studentFinancials.find((student) => student.enrollmentId === selectedPaymentEnrollmentId) || null
  }, [studentFinancials, selectedPaymentEnrollmentId])

  const selectedExistingStudent = useMemo(() => {
    return studentsCatalog.find((student) => student.id === selectedExistingStudentId) || null
  }, [studentsCatalog, selectedExistingStudentId])

  const selectedTrainingFee = useMemo(() => {
    return toPositiveNumber(selectedPaymentEnrollment?.trainingFee)
  }, [selectedPaymentEnrollment])

  const selectedRemainingDue = useMemo(() => {
    if (!selectedStudentFinancial) return selectedTrainingFee
    return selectedStudentFinancial.remainingDue
  }, [selectedStudentFinancial, selectedTrainingFee])

  const minimumAdvance = useMemo(() => {
    if (!selectedTrainingFee) return null
    return Number((selectedTrainingFee / 4).toFixed(2))
  }, [selectedTrainingFee])

  useEffect(() => {
    if (!selectedPaymentEnrollmentId) return

    if (paymentType === 'complet') {
      if (selectedRemainingDue != null) {
        setPaymentAmount(String(selectedRemainingDue))
      } else {
        setPaymentAmount('')
      }
    }
  }, [paymentType, selectedPaymentEnrollmentId, selectedRemainingDue])

  const handleCreateStudent = async () => {
    if (useExistingStudent) {
      if (!selectedExistingStudentId) {
        setErrorMessage(t.existingStudentRequired)
        return
      }

      if (!selectedTrainingId) {
        setErrorMessage(t.selectTrainingRequired)
        return
      }
    }

    const { firstName, lastName } = splitFullName(fullName)

    if (!useExistingStudent && !firstName) {
      setErrorMessage(t.fullNameRequired)
      return
    }

    try {
      setIsCreating(true)
      setErrorMessage('')

      if (useExistingStudent) {
        const { enrollment } = await enrollmentsService.ensureEnrollment({
          studentId: selectedExistingStudentId,
          trainingId: selectedTrainingId,
        })
        setSelectedPaymentEnrollmentId(enrollment.id)
        setActiveEntryPanel('payment')
      } else {
        const existingStudent = await studentsService.findStudentByIdentity({
          firstName,
          lastName,
          phone: contact,
        })

        if (existingStudent) {
          const shouldUpdatePhone = Boolean(contact) && !existingStudent.phone

          if (shouldUpdatePhone) {
            await studentsService.updateStudent(existingStudent.id, {
              phone: contact,
            })
          }

          if (selectedTrainingId) {
            const { enrollment } = await enrollmentsService.ensureEnrollment({
              studentId: existingStudent.id,
              trainingId: selectedTrainingId,
            })
            setSelectedPaymentEnrollmentId(enrollment.id)
          } else {
            setSelectedPaymentEnrollmentId('')
          }

          setActiveEntryPanel('payment')
        } else {
          const createdStudent = await studentsService.createStudent({
            first_name: firstName,
            last_name: lastName,
            phone: contact || null,
            training_id: null,
          })

          if (selectedTrainingId) {
            const { enrollment } = await enrollmentsService.ensureEnrollment({
              studentId: createdStudent.id,
              trainingId: selectedTrainingId,
            })
            setSelectedPaymentEnrollmentId(enrollment.id)
          } else {
            setSelectedPaymentEnrollmentId('')
          }

          setActiveEntryPanel('payment')
        }
      }

      setFullName('')
      setContact('')
      setSelectedTrainingId('')
      setSelectedExistingStudentId('')
      setUseExistingStudent(false)
      await loadFinancialData()
    } catch (error) {
      setErrorMessage(error?.message || t.addOrAssignError)
    } finally {
      setIsCreating(false)
    }
  }

  const handleCreatePayment = async () => {
    if (!selectedPaymentEnrollmentId || !selectedPaymentEnrollment) {
      setErrorMessage(t.selectEnrollmentRequired)
      return
    }

    if (!selectedTrainingFee) {
      setErrorMessage(t.missingStudentFee)
      return
    }

    let amount = Number(paymentAmount)

    if (paymentType === 'complet') {
      if (selectedRemainingDue == null) {
        setErrorMessage(t.cannotComputeRemaining)
        return
      }

      if (selectedRemainingDue <= 0) {
        setErrorMessage(t.alreadySettled)
        return
      }

      amount = selectedRemainingDue
      setPaymentAmount(String(selectedRemainingDue))
    } else {
      if (!Number.isFinite(amount) || amount <= 0) {
        setErrorMessage(t.paymentAmountPositive)
        return
      }

      if (minimumAdvance && amount < minimumAdvance) {
        setErrorMessage(`${t.minimumAdvanceError} ${formatAmount(minimumAdvance)}.`)
        return
      }

      if (selectedRemainingDue != null && amount > selectedRemainingDue) {
        setErrorMessage(`${t.maxRemainingError} (${formatAmount(selectedRemainingDue)}).`)
        return
      }
    }

    try {
      setIsPaying(true)
      setErrorMessage('')

      const paymentPayload = {
        student_id: selectedPaymentEnrollment.studentId,
        amount,
        payment_type: paymentType,
      }

      if (isUuid(selectedPaymentEnrollmentId)) {
        paymentPayload.enrollment_id = selectedPaymentEnrollmentId
      }

      await paymentsService.createPayment(paymentPayload)

      setSelectedPaymentEnrollmentId('')
      setPaymentAmount('')
      setPaymentType('avance')
      await loadFinancialData()
    } catch (error) {
      setErrorMessage(error?.message || t.savePaymentError)
    } finally {
      setIsPaying(false)
    }
  }

  const handlePreparePayment = (student) => {
    if (student.isFullyPaid) return

    if (!student.trainingFee) {
      setErrorMessage(t.cannotPayMissingFee)
      return
    }

    setActiveEntryPanel('payment')
    setSelectedPaymentEnrollmentId(student.enrollmentId)
    setPaymentType('complet')
  }

  const handleDeleteStudent = async (student) => {
    const isConfirmed = window.confirm(`${t.confirmDelete} ${student.name} ?`)
    if (!isConfirmed) return

    const studentIdToDelete = student.studentId || student.id

    try {
      setErrorMessage('')
      await studentsService.deleteStudent(studentIdToDelete)

      if (selectedPaymentEnrollment?.studentId === studentIdToDelete) {
        setSelectedPaymentEnrollmentId('')
        setPaymentAmount('')
      }

      await loadFinancialData()
    } catch (error) {
      setErrorMessage(error?.message || t.deleteStudentError)
    }
  }

  const trainingFilterOptions = useMemo(() => {
    const options = new Map()

    for (const training of trainings) {
      if (!training?.id) continue
      options.set(training.id, training.name ?? t.unnamedTraining)
    }

    for (const row of studentFinancials) {
      if (!row?.trainingId || !row?.course) continue
      if (!options.has(row.trainingId)) {
        options.set(row.trainingId, row.course)
      }
    }

    return [...options.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  }, [studentFinancials, t.unnamedTraining, trainings])

  const filteredStudentFinancials = useMemo(() => {
    const term = searchQuery.trim().toLowerCase()
    return studentFinancials.filter((row) => {
      if (term && !row.name.toLowerCase().includes(term) && !row.course.toLowerCase().includes(term)) {
        return false
      }

      if (paymentStatusFilter !== 'all' && row.paymentStatus !== paymentStatusFilter) {
        return false
      }

      if (trainingFilter !== 'all' && row.trainingId !== trainingFilter) {
        return false
      }

      if (dateFromFilter || dateToFilter) {
        if (!row.referenceDateKey) return false
        if (dateFromFilter && row.referenceDateKey < dateFromFilter) return false
        if (dateToFilter && row.referenceDateKey > dateToFilter) return false
      }

      return true
    })
  }, [studentFinancials, searchQuery, paymentStatusFilter, trainingFilter, dateFromFilter, dateToFilter])

  const clearTableFilters = () => {
    setPaymentStatusFilter('all')
    setTrainingFilter('all')
    setDateFromFilter('')
    setDateToFilter('')
  }

  const skeletonRows = Array.from({ length: 5 })

  return (
    <div className="flex h-full bg-gray-50">
      <div className="w-64 bg-white border-r border-gray-200 flex flex-col" />

      <div className="flex-1 flex flex-col overflow-hidden">
        <TopBarPortal>
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl md:text-2xl font-semibold text-gray-900">{t.pageTitle}</h1>
            <input
              type="text"
              placeholder={t.searchPlaceholder}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="pl-4 pr-4 py-2 w-full md:w-80 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
            />
          </div>
        </TopBarPortal>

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
                <h2 className="text-lg font-semibold text-gray-900">{t.financeStudents}</h2>
              </div>
              <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/60">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <select
                    value={paymentStatusFilter}
                    onChange={(event) => setPaymentStatusFilter(event.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                  >
                    <option value="all">{t.allStatuses}</option>
                    <option value="non_paye">{t.unpaid}</option>
                    <option value="avance">{t.advance}</option>
                    <option value="paye">{t.paid}</option>
                    <option value="tarif_manquant">{t.missingFee}</option>
                  </select>

                  <select
                    value={trainingFilter}
                    onChange={(event) => setTrainingFilter(event.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                  >
                    <option value="all">{t.allTrainings}</option>
                    {trainingFilterOptions.map((training) => (
                      <option key={training.id} value={training.id}>
                        {training.name}
                      </option>
                    ))}
                  </select>

                  <input
                    type="date"
                    value={dateFromFilter}
                    onChange={(event) => setDateFromFilter(event.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                  />

                  <input
                    type="date"
                    value={dateToFilter}
                    onChange={(event) => setDateToFilter(event.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                  />
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <p className="text-xs text-gray-500">
                    {filteredStudentFinancials.length} {t.results}
                  </p>
                  <button
                    type="button"
                    onClick={clearTableFilters}
                    className="text-xs font-medium text-teal-700 hover:text-teal-800"
                  >
                    {t.resetFilters}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.student}</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.training}</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.amountPaid}</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.status}</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.remaining}</th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">{t.actions}</th>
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
                          {t.noStudentFound}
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
                              {paymentStatusText[student.paymentStatus]}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${getRemainingClass(student.remainingDue, student.trainingFee)}`}>
                              {student.remainingDue == null ? t.feeNotSet : formatAmount(student.remainingDue)}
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
                                  {t.pay}
                                </button>
                              )}
                              <button
                                type="button"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-red-300 text-red-700 hover:bg-red-50"
                                onClick={() => handleDeleteStudent(student)}
                              >
                                <ActionIcon type="delete" />
                                {t.delete}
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
                <p className="text-xs uppercase tracking-wide text-gray-500 mb-3">{t.entryBlocks}</p>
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
                    {t.payment}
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
                    {t.studentLabel}
                  </button>
                </div>
              </div>

              {activeEntryPanel === 'payment' && (
                <div className="bg-white rounded-lg shadow-sm">
                  <div className="px-6 py-4 border-b border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900">{t.savePayment}</h3>
                  </div>

                  <div className="p-6 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">{t.student}</label>
                      <select
                        value={selectedPaymentEnrollmentId}
                        onChange={(event) => setSelectedPaymentEnrollmentId(event.target.value)}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                      >
                        <option value="">{t.select}</option>
                        {enrollmentsCatalog.map((enrollment) => (
                          <option key={enrollment.enrollmentId} value={enrollment.enrollmentId}>
                            {enrollment.studentName} - {enrollment.trainingName}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedPaymentEnrollment && (
                      <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
                        <p>
                          {t.training}: <span className="font-medium">{selectedPaymentEnrollment.trainingName}</span>
                        </p>
                        <p>
                          {t.fee}: <span className="font-medium">{selectedTrainingFee ? formatAmount(selectedTrainingFee) : t.feeNotSet}</span>
                        </p>
                        <p>
                          {t.status}: <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${getPaymentStatusClass(selectedStudentFinancial?.paymentStatus)}`}>
                            {paymentStatusText[selectedStudentFinancial?.paymentStatus] || t.feeNotSet}
                          </span>
                        </p>
                        <p>
                          {t.remaining}: <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${getRemainingClass(selectedRemainingDue, selectedTrainingFee)}`}>
                            {selectedRemainingDue == null ? t.feeNotSet : formatAmount(selectedRemainingDue)}
                          </span>
                        </p>
                        {paymentType === 'avance' && minimumAdvance && (
                          <p>
                            {t.minAdvanceLabel}: <span className="font-medium">{formatAmount(minimumAdvance)}</span>
                          </p>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">{t.paymentType}</label>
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
                          {t.fullPayment}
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
                          {t.advance}
                        </label>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">{t.amount}</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={paymentAmount}
                        onChange={(event) => setPaymentAmount(event.target.value)}
                        placeholder={t.amountPlaceholder}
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
                      {isPaying ? t.saving : t.save}
                    </button>
                  </div>
                </div>
              )}

              {activeEntryPanel === 'student' && (
                <div className="bg-white rounded-lg shadow-sm">
                  <div className="px-6 py-4 border-b border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900">{t.addStudent}</h3>
                  </div>

                  <div className="p-6 space-y-4">
                    <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        checked={useExistingStudent}
                        onChange={(event) => {
                          const checked = event.target.checked
                          setUseExistingStudent(checked)
                          setErrorMessage('')
                          if (checked) {
                            setFullName('')
                            setContact('')
                          } else {
                            setSelectedExistingStudentId('')
                          }
                        }}
                        className="w-4 h-4 text-teal-700 border-gray-300 rounded focus:ring-teal-500"
                      />
                      {t.existingStudent}
                    </label>

                    {useExistingStudent ? (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">{t.selectStudent}</label>
                        <select
                          value={selectedExistingStudentId}
                          onChange={(event) => setSelectedExistingStudentId(event.target.value)}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                        >
                          <option value="">{t.select}</option>
                          {studentsCatalog.map((student) => (
                            <option key={student.id} value={student.id}>
                              {student.name}
                            </option>
                          ))}
                        </select>
                        {selectedExistingStudent && (
                          <p className="mt-2 text-xs text-gray-500">
                            {t.currentTraining}: {selectedExistingStudent.trainingName}
                          </p>
                        )}
                      </div>
                    ) : (
                      <>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">{t.fullName}</label>
                          <input
                            type="text"
                            placeholder={t.fullNamePlaceholder}
                            value={fullName}
                            onChange={(event) => setFullName(event.target.value)}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">{t.phone}</label>
                          <input
                            type="text"
                            placeholder={t.phonePlaceholder}
                            value={contact}
                            onChange={(event) => setContact(event.target.value)}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                          />
                        </div>
                      </>
                    )}

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">{t.training}</label>
                      <select
                        value={selectedTrainingId}
                        onChange={(event) => setSelectedTrainingId(event.target.value)}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                      >
                        <option value="">{t.none}</option>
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
                      {isCreating ? t.saving : useExistingStudent ? t.assignTraining : t.createStudent}
                    </button>
                  </div>
                </div>
              )}

            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
