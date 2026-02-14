import React, { useEffect, useMemo, useState } from 'react'
import { enrollmentsService, notificationsService, paymentsService, studentsService, trainingsService } from '../src/services'
import TopBarPortal from './topBarPortal'
import { useUiLanguage } from '../src/hooks/useUiLanguage'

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
  const language = useUiLanguage()
  const isEn = language === 'en'
  const t = {
    pageTitle: isEn ? 'Student management' : 'Gestion des etudiants',
    studentsCount: isEn ? 'students' : 'etudiants',
    searchPlaceholder: isEn ? 'Search students by name or contact...' : 'Rechercher des etudiants par nom ou contact...',
    phonePrefix: isEn ? 'Phone' : 'Tel',
    contactMissing: isEn ? 'Contact not provided' : 'Contact non renseigne',
    noTraining: isEn ? 'No training' : 'Sans formation',
    noCohort: isEn ? 'No cohort' : 'Sans cohorte',
    paid: isEn ? 'Paid' : 'Paye',
    pending: isEn ? 'Pending' : 'En attente',
    loadError: isEn ? 'Failed to load students.' : 'Erreur lors du chargement des etudiants.',
    loadTrainingsError: isEn ? 'Failed to load trainings.' : 'Erreur lors du chargement des formations.',
    name: isEn ? 'Name' : 'Nom',
    training: isEn ? 'Training' : 'Formation',
    quarter: isEn ? 'Quarter' : 'Trimestre',
    paymentStatus: isEn ? 'Payment status' : 'Statut paiement',
    actions: isEn ? 'Actions' : 'Actions',
    noStudentFound: isEn ? 'No students found.' : 'Aucun etudiant trouve.',
    showing: isEn ? 'Showing' : 'Affichage de',
    to: isEn ? 'to' : 'a',
    of: isEn ? 'of' : 'sur',
    results: isEn ? 'results' : 'resultats',
    previous: isEn ? 'Previous' : 'Precedent',
    next: isEn ? 'Next' : 'Suivant',
    page: isEn ? 'Page' : 'Page',
    edit: isEn ? 'Edit' : 'Modifier',
    assignTraining: isEn ? 'Assign training' : 'Assigner formation',
    remove: isEn ? 'Delete' : 'Supprimer',
    firstName: isEn ? 'First name' : 'Prenom',
    lastName: isEn ? 'Last name' : 'Nom',
    phone: isEn ? 'Phone' : 'Telephone',
    updateStudent: isEn ? 'Update student' : "Mettre a jour l'etudiant",
    editStudentTitle: isEn ? 'Edit student' : "Modifier l'etudiant",
    assignTrainingTitle: isEn ? 'Assign a training' : 'Assigner une formation',
    chooseTraining: isEn ? 'Choose training' : 'Choisir une formation',
    cancel: isEn ? 'Cancel' : 'Annuler',
    save: isEn ? 'Save' : 'Valider',
    confirmDelete: isEn ? 'Delete this student?' : 'Supprimer cet etudiant ?',
    noTrainingsAvailable: isEn ? 'No trainings available.' : 'Aucune formation disponible.',
    selectTrainingRequired: isEn ? 'Select a training first.' : 'Selectionnez une formation.',
    firstNameRequired: isEn ? 'First name is required.' : 'Le prenom est obligatoire.',
    lastNameRequired: isEn ? 'Last name is required.' : 'Le nom est obligatoire.',
    updateError: isEn ? 'Failed to update student.' : "Impossible de mettre a jour l'etudiant.",
    assignError: isEn ? 'Failed to assign training.' : "Impossible d'assigner la formation.",
    deleteError: isEn ? 'Failed to delete student.' : "Impossible de supprimer l'etudiant.",
    selectedCount: isEn ? 'selected' : 'selectionne(s)',
    bulkAssign: isEn ? 'Assign selected' : 'Assigner la selection',
    bulkDelete: isEn ? 'Delete selected' : 'Supprimer la selection',
    bulkAssignTitle: isEn ? 'Assign training to selected students' : 'Assigner une formation aux etudiants selectionnes',
    selectAtLeastOne: isEn ? 'Select at least one student.' : 'Selectionnez au moins un etudiant.',
    confirmBulkDelete: isEn ? 'Delete selected students' : 'Supprimer les etudiants selectionnes',
    actionError: isEn ? 'Action failed.' : 'Action impossible.',
    notifSuccess: isEn ? 'Action completed' : 'Action terminee',
    notifError: isEn ? 'Action failed' : 'Echec de action',
    notifUpdated: isEn ? 'Student updated' : 'Etudiant mis a jour',
    notifAssigned: isEn ? 'Training assigned' : 'Formation assignee',
    notifDeleted: isEn ? 'Student deleted' : 'Etudiant supprime',
    notifBulkAssigned: isEn ? 'Bulk assignment done' : 'Assignation de masse terminee',
    notifBulkDeleted: isEn ? 'Bulk deletion done' : 'Suppression de masse terminee',
  }

  const [selectedLearners, setSelectedLearners] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [refreshTick, setRefreshTick] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [isActionLoading, setIsActionLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [learners, setLearners] = useState([])
  const [totalLearners, setTotalLearners] = useState(0)
  const [trainings, setTrainings] = useState([])

  const [editingLearner, setEditingLearner] = useState(null)
  const [editForm, setEditForm] = useState({ firstName: '', lastName: '', phone: '' })

  const [assigningLearner, setAssigningLearner] = useState(null)
  const [selectedTrainingId, setSelectedTrainingId] = useState('')
  const [isBulkAssignOpen, setIsBulkAssignOpen] = useState(false)
  const [bulkTrainingId, setBulkTrainingId] = useState('')

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setCurrentPage(1)
    }, 300)

    return () => clearTimeout(timeoutId)
  }, [searchQuery])

  useEffect(() => {
    let isMounted = true

    const loadTrainings = async () => {
      try {
        const response = await trainingsService.listTrainings({
          page: 1,
          pageSize: 500,
          orderBy: 'name',
          ascending: true,
        })

        if (!isMounted) return
        setTrainings(response.data ?? [])
      } catch (error) {
        if (!isMounted) return
        setErrorMessage(error?.message || t.loadTrainingsError)
      }
    }

    loadTrainings()

    return () => {
      isMounted = false
    }
  }, [t.loadTrainingsError])

  useEffect(() => {
    let isMounted = true

    const loadLearners = async () => {
      try {
        setIsLoading(true)
        setErrorMessage('')

        const [{ data, count }, enrollmentsResponse] = await Promise.all([
          studentsService.listStudents({
            search: searchQuery,
            page: currentPage,
            pageSize: PAGE_SIZE,
            orderBy: 'created_at',
            ascending: false,
          }),
          enrollmentsService.listEnrollments({
            page: 1,
            pageSize: 5000,
            orderBy: 'enrolled_at',
            ascending: false,
          }),
        ])

        const studentRows = data ?? []
        const studentIds = studentRows.map((student) => student.id)
        const paymentSummaries = await paymentsService.getPaymentSummariesByStudentIds(studentIds)

        const trainingsByStudent = (enrollmentsResponse.data ?? []).reduce((acc, enrollment) => {
          const studentId = enrollment.student_id
          const trainingName = enrollment.trainings?.name
          if (!studentId || !trainingName) return acc

          if (!acc.has(studentId)) {
            acc.set(studentId, new Set())
          }

          acc.get(studentId).add(trainingName)
          return acc
        }, new Map())

        const enriched = studentRows.map((student) => {
          const trainingSet = trainingsByStudent.get(student.id) ?? new Set()
          const trainingNames = [...trainingSet]
          const fallbackTraining = student.trainings?.name ? [student.trainings.name] : []
          const resolvedTrainings = trainingNames.length ? trainingNames : fallbackTraining
          const summary = paymentSummaries[student.id] ?? { totalPaid: 0 }
          const totalPaid = Number(summary.totalPaid || 0)

          return {
            id: student.id,
            firstName: student.first_name,
            lastName: student.last_name,
            phone: student.phone || '',
            name: `${student.first_name} ${student.last_name}`.trim(),
            email: student.phone ? `${t.phonePrefix}: ${student.phone}` : t.contactMissing,
            initials: getInitials(student.first_name, student.last_name),
            training: resolvedTrainings.length ? resolvedTrainings.join(', ') : t.noTraining,
            cohort: resolvedTrainings.length
              ? isEn
                ? `${resolvedTrainings.length} training(s)`
                : `${resolvedTrainings.length} formation(s)`
              : t.noCohort,
            quarter: getQuarterLabel(student.created_at),
            status: totalPaid > 0 ? t.paid : t.pending,
            statusColor: totalPaid > 0 ? 'green' : 'yellow',
          }
        })

        if (!isMounted) return

        setLearners(enriched)
        setTotalLearners(count ?? 0)
        setSelectedLearners([])
      } catch (error) {
        if (!isMounted) return
        setErrorMessage(error?.message || t.loadError)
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
  }, [
    currentPage,
    isEn,
    refreshTick,
    searchQuery,
    t.contactMissing,
    t.loadError,
    t.noCohort,
    t.noTraining,
    t.paid,
    t.pending,
    t.phonePrefix,
  ])

  const totalPages = useMemo(() => Math.max(1, Math.ceil(totalLearners / PAGE_SIZE)), [totalLearners])
  const selectedLearnerRows = useMemo(() => {
    const selectedSet = new Set(selectedLearners)
    return learners.filter((learner) => selectedSet.has(learner.id))
  }, [learners, selectedLearners])

  const pushActionNotification = ({ type = 'info', title = '', message = '' }) => {
    notificationsService.pushNotification({ type, title, message })
  }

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

  const openEditModal = (learner) => {
    setErrorMessage('')
    setEditingLearner(learner)
    setEditForm({
      firstName: learner.firstName || '',
      lastName: learner.lastName || '',
      phone: learner.phone || '',
    })
  }

  const closeEditModal = () => {
    if (isActionLoading) return
    setEditingLearner(null)
  }

  const handleUpdateStudent = async () => {
    if (!editingLearner) return

    const firstName = editForm.firstName.trim()
    const lastName = editForm.lastName.trim()

    if (!firstName) {
      setErrorMessage(t.firstNameRequired)
      return
    }

    if (!lastName) {
      setErrorMessage(t.lastNameRequired)
      return
    }

    try {
      setIsActionLoading(true)
      setErrorMessage('')

      await studentsService.updateStudent(editingLearner.id, {
        first_name: firstName,
        last_name: lastName,
        phone: editForm.phone.trim() || null,
      })

      pushActionNotification({
        type: 'success',
        title: t.notifUpdated,
        message: `${firstName} ${lastName}`,
      })
      setEditingLearner(null)
      setRefreshTick((value) => value + 1)
    } catch (error) {
      pushActionNotification({
        type: 'error',
        title: t.notifError,
        message: error?.message || t.updateError,
      })
      setErrorMessage(error?.message || t.updateError)
    } finally {
      setIsActionLoading(false)
    }
  }

  const openAssignModal = (learner) => {
    setErrorMessage('')
    setAssigningLearner(learner)
    setSelectedTrainingId('')
  }

  const closeAssignModal = () => {
    if (isActionLoading) return
    setAssigningLearner(null)
    setSelectedTrainingId('')
  }

  const handleAssignTraining = async () => {
    if (!assigningLearner) return

    if (!selectedTrainingId) {
      setErrorMessage(t.selectTrainingRequired)
      return
    }

    try {
      setIsActionLoading(true)
      setErrorMessage('')

      await enrollmentsService.ensureEnrollment({
        studentId: assigningLearner.id,
        trainingId: selectedTrainingId,
      })

      const selectedTraining = trainings.find((training) => training.id === selectedTrainingId)
      pushActionNotification({
        type: 'success',
        title: t.notifAssigned,
        message: `${assigningLearner.name} -> ${selectedTraining?.name || t.training}`,
      })
      setAssigningLearner(null)
      setSelectedTrainingId('')
      setRefreshTick((value) => value + 1)
    } catch (error) {
      pushActionNotification({
        type: 'error',
        title: t.notifError,
        message: error?.message || t.assignError,
      })
      setErrorMessage(error?.message || t.assignError)
    } finally {
      setIsActionLoading(false)
    }
  }

  const handleDeleteLearner = async (learner) => {
    const confirmed = window.confirm(`${t.confirmDelete} ${learner.name} ?`)
    if (!confirmed) return

    try {
      setIsActionLoading(true)
      setErrorMessage('')

      await studentsService.deleteStudent(learner.id)

      pushActionNotification({
        type: 'success',
        title: t.notifDeleted,
        message: learner.name,
      })
      setSelectedLearners((current) => current.filter((id) => id !== learner.id))
      setRefreshTick((value) => value + 1)
    } catch (error) {
      pushActionNotification({
        type: 'error',
        title: t.notifError,
        message: error?.message || t.deleteError,
      })
      setErrorMessage(error?.message || t.deleteError)
    } finally {
      setIsActionLoading(false)
    }
  }

  const openBulkAssignModal = () => {
    if (selectedLearners.length === 0) {
      setErrorMessage(t.selectAtLeastOne)
      return
    }

    setErrorMessage('')
    setBulkTrainingId('')
    setIsBulkAssignOpen(true)
  }

  const closeBulkAssignModal = () => {
    if (isActionLoading) return
    setIsBulkAssignOpen(false)
    setBulkTrainingId('')
  }

  const handleBulkAssignTraining = async () => {
    if (!bulkTrainingId) {
      setErrorMessage(t.selectTrainingRequired)
      return
    }

    if (selectedLearners.length === 0) {
      setErrorMessage(t.selectAtLeastOne)
      return
    }

    const targetIds = [...selectedLearners]
    const selectedTraining = trainings.find((training) => training.id === bulkTrainingId)

    try {
      setIsActionLoading(true)
      setErrorMessage('')

      const results = await Promise.allSettled(
        targetIds.map((studentId) => enrollmentsService.ensureEnrollment({ studentId, trainingId: bulkTrainingId })),
      )

      const successCount = results.filter((result) => result.status === 'fulfilled').length
      const failedCount = targetIds.length - successCount

      pushActionNotification({
        type: failedCount ? 'warning' : 'success',
        title: t.notifBulkAssigned,
        message: `${successCount}/${targetIds.length} - ${selectedTraining?.name || t.training}`,
      })

      if (failedCount > 0) {
        setErrorMessage(`${failedCount} ${t.actionError}`)
      }

      setIsBulkAssignOpen(false)
      setBulkTrainingId('')
      setRefreshTick((value) => value + 1)
    } catch (error) {
      pushActionNotification({
        type: 'error',
        title: t.notifError,
        message: error?.message || t.assignError,
      })
      setErrorMessage(error?.message || t.assignError)
    } finally {
      setIsActionLoading(false)
    }
  }

  const handleBulkDeleteLearners = async () => {
    if (selectedLearners.length === 0) {
      setErrorMessage(t.selectAtLeastOne)
      return
    }

    const confirmed = window.confirm(`${t.confirmBulkDelete} (${selectedLearners.length}) ?`)
    if (!confirmed) return

    const targetIds = [...selectedLearners]
    const selectedNames = selectedLearnerRows.map((row) => row.name).join(', ')

    try {
      setIsActionLoading(true)
      setErrorMessage('')

      const results = await Promise.allSettled(targetIds.map((studentId) => studentsService.deleteStudent(studentId)))
      const successCount = results.filter((result) => result.status === 'fulfilled').length
      const failedCount = targetIds.length - successCount

      pushActionNotification({
        type: failedCount ? 'warning' : 'success',
        title: t.notifBulkDeleted,
        message: `${successCount}/${targetIds.length}${selectedNames ? ` - ${selectedNames}` : ''}`,
      })

      if (failedCount > 0) {
        setErrorMessage(`${failedCount} ${t.actionError}`)
      }

      setSelectedLearners([])
      setRefreshTick((value) => value + 1)
    } catch (error) {
      pushActionNotification({
        type: 'error',
        title: t.notifError,
        message: error?.message || t.deleteError,
      })
      setErrorMessage(error?.message || t.deleteError)
    } finally {
      setIsActionLoading(false)
    }
  }

  const skeletonRows = Array.from({ length: PAGE_SIZE })

  return (
    <div className="flex h-full bg-gray-50">
      <div className="w-64 bg-teal-800 text-white flex flex-col" />

      <div className="flex-1 flex flex-col overflow-hidden">
        <TopBarPortal>
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl md:text-2xl font-semibold text-gray-900">{t.pageTitle}</h1>
              <span className="text-xs md:text-sm text-gray-500">{totalLearners} {t.studentsCount}</span>
            </div>
            <div className="w-full md:w-auto md:min-w-[360px] relative">
              <svg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                placeholder={t.searchPlaceholder}
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
              />
            </div>
          </div>
        </TopBarPortal>

        <main className="flex-1 overflow-y-auto bg-gray-50 p-8">
          <div className="bg-white rounded-lg shadow-sm">
            {errorMessage && <p className="px-6 py-3 text-sm text-red-600">{errorMessage}</p>}
            <div className="px-6 py-3 border-b border-gray-200 flex items-center justify-between gap-3 bg-gray-50">
              <p className="text-sm text-gray-600">
                <span className="font-semibold text-gray-900">{selectedLearners.length}</span> {t.selectedCount}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={openBulkAssignModal}
                  disabled={isActionLoading || selectedLearners.length === 0}
                  className="px-3 py-1.5 rounded border border-teal-300 text-teal-700 hover:bg-teal-50 disabled:opacity-50"
                >
                  {t.bulkAssign}
                </button>
                <button
                  type="button"
                  onClick={handleBulkDeleteLearners}
                  disabled={isActionLoading || selectedLearners.length === 0}
                  className="px-3 py-1.5 rounded border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  {t.bulkDelete}
                </button>
              </div>
            </div>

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
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.name}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.training}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.quarter}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.paymentStatus}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.actions}</th>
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
                        {t.noStudentFound}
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
                        <td className="px-6 py-4 text-sm text-gray-500">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(learner)}
                              disabled={isActionLoading}
                              className="px-2.5 py-1.5 rounded border border-blue-300 text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                            >
                              {t.edit}
                            </button>
                            <button
                              type="button"
                              onClick={() => openAssignModal(learner)}
                              disabled={isActionLoading}
                              className="px-2.5 py-1.5 rounded border border-teal-300 text-teal-700 hover:bg-teal-50 disabled:opacity-50"
                            >
                              {t.assignTraining}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteLearner(learner)}
                              disabled={isActionLoading}
                              className="px-2.5 py-1.5 rounded border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-50"
                            >
                              {t.remove}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between">
              <div className="text-sm text-gray-700">
                {t.showing} <span className="font-medium">{learners.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}</span> {t.to}{' '}
                <span className="font-medium">{Math.min(currentPage * PAGE_SIZE, totalLearners)}</span> {t.of}{' '}
                <span className="font-medium">{totalLearners}</span> {t.results}
              </div>

              <div className="flex items-center space-x-2">
                <button
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                >
                  {t.previous}
                </button>
                <span className="px-2 text-sm text-gray-600">
                  {t.page} {currentPage}/{totalPages}
                </span>
                <button
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                >
                  {t.next}
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>

      {editingLearner && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-lg bg-white shadow-xl">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">{t.editStudentTitle}</h3>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">{t.firstName}</label>
                  <input
                    type="text"
                    value={editForm.firstName}
                    onChange={(event) => setEditForm((prev) => ({ ...prev, firstName: event.target.value }))}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">{t.lastName}</label>
                  <input
                    type="text"
                    value={editForm.lastName}
                    onChange={(event) => setEditForm((prev) => ({ ...prev, lastName: event.target.value }))}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t.phone}</label>
                <input
                  type="text"
                  value={editForm.phone}
                  onChange={(event) => setEditForm((prev) => ({ ...prev, phone: event.target.value }))}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeEditModal}
                disabled={isActionLoading}
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleUpdateStudent}
                disabled={isActionLoading}
                className="px-4 py-2 rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {t.updateStudent}
              </button>
            </div>
          </div>
        </div>
      )}

      {assigningLearner && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-lg bg-white shadow-xl">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">{t.assignTrainingTitle}</h3>
              <p className="text-sm text-gray-500 mt-1">{assigningLearner.name}</p>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t.chooseTraining}</label>
                <select
                  value={selectedTrainingId}
                  onChange={(event) => setSelectedTrainingId(event.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                >
                  <option value="">{t.chooseTraining}</option>
                  {trainings.map((training) => (
                    <option key={training.id} value={training.id}>
                      {training.name}
                    </option>
                  ))}
                </select>
                {trainings.length === 0 && (
                  <p className="mt-2 text-sm text-gray-500">{t.noTrainingsAvailable}</p>
                )}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeAssignModal}
                disabled={isActionLoading}
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleAssignTraining}
                disabled={isActionLoading}
                className="px-4 py-2 rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {t.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {isBulkAssignOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-lg bg-white shadow-xl">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">{t.bulkAssignTitle}</h3>
              <p className="text-sm text-gray-500 mt-1">
                {selectedLearners.length} {t.selectedCount}
              </p>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t.chooseTraining}</label>
                <select
                  value={bulkTrainingId}
                  onChange={(event) => setBulkTrainingId(event.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                >
                  <option value="">{t.chooseTraining}</option>
                  {trainings.map((training) => (
                    <option key={training.id} value={training.id}>
                      {training.name}
                    </option>
                  ))}
                </select>
                {trainings.length === 0 && (
                  <p className="mt-2 text-sm text-gray-500">{t.noTrainingsAvailable}</p>
                )}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeBulkAssignModal}
                disabled={isActionLoading}
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleBulkAssignTraining}
                disabled={isActionLoading}
                className="px-4 py-2 rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {t.save}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
