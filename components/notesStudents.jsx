import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { gradesService, interventionsService, studentsService } from '../src/services'
import TopBarPortal from './topBarPortal'
import { useUiLanguage } from '../src/hooks/useUiLanguage'

const moduleAliases = {
  module1: ['module 1', 'module1'],
  module2: ['module 2', 'module2'],
  midterm: ['midterm', 'mi-session'],
  final: ['final', 'finale'],
}

const INTERVENTION_CATEGORIES = [
  {
    value: "Plan d'accompagnement academique",
    fr: "Plan d'accompagnement academique",
    en: 'Support plan',
  },
  {
    value: 'Alerte academique',
    fr: 'Alerte academique',
    en: 'Academic alert',
  },
  {
    value: 'Felicitations',
    fr: 'Felicitations',
    en: 'Congratulations',
  },
  {
    value: 'Contact parent',
    fr: 'Contact parent',
    en: 'Parent contact',
  },
  {
    value: 'Preoccupation comportementale',
    fr: 'Preoccupation comportementale',
    en: 'Behavior concern',
  },
]

const getCategoryLabel = (category, language) => {
  const item = INTERVENTION_CATEGORIES.find((option) => option.value === category)
  if (!item) return category
  return language === 'en' ? item.en : item.fr
}

const toRelative = (isoDate, language) => {
  if (!isoDate) return '-'

  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return '-'

  const diffMs = Date.now() - date.getTime()
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60))

  if (diffHours < 1) return language === 'en' ? 'a few minutes ago' : 'il y a quelques minutes'
  if (diffHours < 24) return language === 'en' ? `${diffHours}h ago` : `il y a ${diffHours} h`

  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 7) return language === 'en' ? `${diffDays}d ago` : `il y a ${diffDays} j`

  return date.toLocaleDateString(language === 'en' ? 'en-GB' : 'fr-FR')
}

const findGradeByAliases = (grades, aliases) => {
  const match = grades.find((grade) => {
    const moduleValue = String(grade.module || '').toLowerCase()
    return aliases.some((alias) => moduleValue.includes(alias))
  })

  return match ? Number(match.grade) : null
}

const isInterventionTableMissingError = (error) => {
  const code = String(error?.code || '')
  const message = String(error?.message || '').toLowerCase()
  const details = String(error?.details || '').toLowerCase()

  if (code === '42P01' || code === 'PGRST205') return true

  return (
    message.includes("could not find the table 'public.intervention_logs'") ||
    message.includes('schema cache') ||
    details.includes('intervention_logs')
  )
}

export default function GradesProgressEntry() {
  const language = useUiLanguage()
  const isEn = language === 'en'
  const t = useMemo(() => ({
    pageTitle: isEn ? 'Grades and progress tracking' : 'Notes et suivi de progression',
    pageSubtitle: isEn ? 'Manage grades, alerts and academic follow-up.' : 'Gestion des notes, alertes et suivi academique.',
    refresh: isEn ? 'Refresh' : 'Actualiser',
    searchPlaceholder: isEn ? 'Search student, category or note...' : 'Rechercher etudiant, categorie ou note...',
    loadError: isEn ? 'Failed to load grades.' : 'Erreur lors du chargement des notes.',
    selectStudentError: isEn ? 'Select a student before saving a note.' : 'Selectionnez un etudiant avant de valider une note.',
    noteRequiredError: isEn ? 'The note content is required.' : 'Le contenu de la note est obligatoire.',
    noteAddError: isEn ? 'Failed to add the note.' : "Impossible d'ajouter la note.",
    missingLogsTable: isEn ? 'Missing intervention_logs table: note added locally only.' : 'Table intervention_logs absente: entree ajoutee localement seulement.',
    gradebookTitle: isEn ? 'Gradebook' : 'Carnet de notes',
    studentsUpper: isEn ? 'STUDENTS' : 'ETUDIANTS',
    student: isEn ? 'Student' : 'Etudiant',
    module1: isEn ? 'Module 1' : 'Module 1',
    module2: isEn ? 'Module 2' : 'Module 2',
    midterm: isEn ? 'Midterm' : 'Mi-session',
    final: isEn ? 'Final' : 'Finale',
    average: isEn ? 'Average' : 'Moyenne',
    status: isEn ? 'Status' : 'Statut',
    statusNoGrade: isEn ? 'No grade' : 'Sans note',
    statusOnTrack: isEn ? 'On track' : 'Sur la bonne voie',
    statusRisk: isEn ? 'At risk' : 'A risque',
    interventionJournal: isEn ? 'Intervention log' : "Journal d'intervention",
    category: isEn ? 'Category' : 'Categorie',
    note: isEn ? 'Note' : 'Note',
    select: isEn ? 'Select...' : 'Selectionner...',
    notePlaceholder: isEn ? 'Write a note...' : 'Saisissez une note...',
    notePlaceholderForStudent: isEn ? 'Write a note for' : 'Saisissez une note pour',
    markForReview: isEn ? 'Mark for review' : 'Marquer pour revision',
    clear: isEn ? 'Clear' : 'Effacer',
    addNote: isEn ? '+ Add note' : '+ Ajouter une note',
    recentLogs: isEn ? 'Recent logs' : 'Journaux recents',
    noLogs: isEn ? 'No recent logs.' : 'Aucun journal recent.',
    noStudents: isEn ? 'No students found.' : 'Aucun etudiant trouve.',
    unknownStudent: isEn ? 'Unknown student' : 'Etudiant inconnu',
    now: isEn ? 'Just now' : "A l'instant",
    noteSaved: isEn ? 'Grade recorded' : 'Note enregistree',
    unsavedChanges: isEn ? 'Unsaved changes pending.' : 'Modifications non enregistrees en attente.',
    cancel: isEn ? 'Cancel' : 'Annuler',
    reloadData: isEn ? 'Reload data' : 'Recharger les donnees',
    studentFallback: isEn ? 'Student' : 'Etudiant',
    idLabel: 'ID',
  }), [isEn])
  const categories = useMemo(() => (
    INTERVENTION_CATEGORIES.map((item) => ({
      value: item.value,
      label: isEn ? item.en : item.fr,
    }))
  ), [isEn])

  const [students, setStudents] = useState([])
  const [recentLogs, setRecentLogs] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [selectedCategory, setSelectedCategory] = useState(INTERVENTION_CATEGORIES[0].value)
  const [progressNotes, setProgressNotes] = useState('')
  const [flagForReview, setFlagForReview] = useState(false)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true)
      setErrorMessage('')

      const [studentsResponse, gradesResponse] = await Promise.all([
        studentsService.listStudents({ page: 1, pageSize: 200, orderBy: 'created_at', ascending: false }),
        gradesService.listGrades({ page: 1, pageSize: 1000, orderBy: 'created_at', ascending: false }),
      ])

      const studentsRows = studentsResponse.data ?? []
      const gradesRows = gradesResponse.data ?? []

      const gradebook = studentsRows.map((student) => {
        const studentGrades = gradesRows.filter((grade) => grade.student_id === student.id)

        const module1 = findGradeByAliases(studentGrades, moduleAliases.module1)
        const module2 = findGradeByAliases(studentGrades, moduleAliases.module2)
        const midterm = findGradeByAliases(studentGrades, moduleAliases.midterm)
        const final = findGradeByAliases(studentGrades, moduleAliases.final)

        const allGrades = studentGrades.map((grade) => Number(grade.grade)).filter((value) => Number.isFinite(value))
        const average = allGrades.length
          ? Number((allGrades.reduce((sum, value) => sum + value, 0) / allGrades.length).toFixed(2))
          : null

        return {
          id: student.id,
          name: `${student.first_name} ${student.last_name}`.trim(),
          studentId: student.id,
          module1,
          module2,
          midterm,
          final,
          calculated: average,
          status: average == null ? t.statusNoGrade : average >= 10 ? t.statusOnTrack : t.statusRisk,
          statusColor: average == null ? 'gray' : average >= 10 ? 'green' : 'red',
        }
      })

      setStudents(gradebook)

      setSelectedStudentId((currentValue) => currentValue || gradebook[0]?.id || '')

      let logs = []

      try {
        const interventions = await interventionsService.listInterventions({ page: 1, pageSize: 20 })
        logs = (interventions.data ?? []).map((log) => ({
          id: log.id,
          student: log.students
            ? `${log.students.first_name ?? ''} ${log.students.last_name ?? ''}`.trim()
            : t.unknownStudent,
          time: toRelative(log.created_at, language),
          category: getCategoryLabel(log.category, language),
          categoryColor: log.flagged_for_review ? 'orange' : 'blue',
          note: log.note,
        }))
      } catch (error) {
        if (isInterventionTableMissingError(error)) {
          logs = (gradesRows ?? []).slice(0, 10).map((grade) => ({
            id: grade.id,
            student: grade.students
              ? `${grade.students.first_name ?? ''} ${grade.students.last_name ?? ''}`.trim()
              : t.unknownStudent,
            time: toRelative(grade.created_at, language),
            category: t.noteSaved,
            categoryColor: 'blue',
            note: `${grade.module}: ${grade.grade}/20`,
          }))
        } else {
          throw error
        }
      }

      setRecentLogs(logs)
    } catch (error) {
      setErrorMessage(error?.message || t.loadError)
      setStudents([])
      setRecentLogs([])
    } finally {
      setIsLoading(false)
    }
  }, [language, t.loadError, t.noteSaved, t.statusNoGrade, t.statusOnTrack, t.statusRisk, t.unknownStudent])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleSaveChanges = async () => {
    await loadData()
    setHasUnsavedChanges(false)
  }

  const handleCancel = () => {
    setProgressNotes('')
    setFlagForReview(false)
    setHasUnsavedChanges(false)
  }

  const handleAddNote = async () => {
    if (!selectedStudentId) {
      setErrorMessage(t.selectStudentError)
      return
    }

    if (!progressNotes.trim()) {
      setErrorMessage(t.noteRequiredError)
      return
    }

    try {
      setErrorMessage('')

      const created = await interventionsService.createIntervention({
        student_id: selectedStudentId,
        category: selectedCategory,
        note: progressNotes.trim(),
        flagged_for_review: flagForReview,
      })

      const selectedStudent = students.find((student) => student.id === selectedStudentId)

      setRecentLogs((prev) => [
        {
          id: created.id,
          student: selectedStudent?.name ?? t.studentFallback,
          time: t.now,
          category: getCategoryLabel(selectedCategory, language),
          categoryColor: flagForReview ? 'orange' : 'blue',
          note: progressNotes.trim(),
        },
        ...prev,
      ])

      setProgressNotes('')
      setFlagForReview(false)
      setHasUnsavedChanges(false)
    } catch (error) {
      if (isInterventionTableMissingError(error)) {
        const selectedStudent = students.find((student) => student.id === selectedStudentId)

        setRecentLogs((prev) => [
          {
            id: `local-${Date.now()}`,
            student: selectedStudent?.name ?? t.studentFallback,
            time: t.now,
            category: getCategoryLabel(selectedCategory, language),
            categoryColor: flagForReview ? 'orange' : 'blue',
            note: progressNotes.trim(),
          },
          ...prev,
        ])

        setErrorMessage(t.missingLogsTable)
        setProgressNotes('')
        setFlagForReview(false)
        setHasUnsavedChanges(false)
      } else {
        setErrorMessage(error?.message || t.noteAddError)
      }
    }
  }

  const selectedStudent = useMemo(() => {
    return students.find((student) => student.id === selectedStudentId)
  }, [students, selectedStudentId])

  const filteredStudents = useMemo(() => {
    const term = searchQuery.trim().toLowerCase()
    if (!term) return students

    return students.filter((student) => (
      student.name.toLowerCase().includes(term) ||
      String(student.studentId || '').toLowerCase().includes(term) ||
      String(student.status || '').toLowerCase().includes(term)
    ))
  }, [searchQuery, students])

  const filteredRecentLogs = useMemo(() => {
    const term = searchQuery.trim().toLowerCase()
    if (!term) return recentLogs

    return recentLogs.filter((log) => (
      String(log.student || '').toLowerCase().includes(term) ||
      String(log.category || '').toLowerCase().includes(term) ||
      String(log.note || '').toLowerCase().includes(term)
    ))
  }, [recentLogs, searchQuery])

  const skeletonRows = Array.from({ length: 5 })

  const getCategoryColor = (color) => {
    switch (color) {
      case 'red':
        return 'bg-red-100 text-red-700'
      case 'blue':
        return 'bg-blue-100 text-blue-700'
      case 'orange':
        return 'bg-orange-100 text-orange-700'
      default:
        return 'bg-gray-100 text-gray-700'
    }
  }

  return (
    <div className="flex h-full bg-gray-50">
      <div className="w-64 bg-teal-800 text-white flex flex-col" />

      <div className="flex-1 flex flex-col overflow-hidden">
        <TopBarPortal>
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl md:text-2xl font-semibold text-gray-900">{t.pageTitle}</h1>
              <p className="hidden md:block text-xs text-gray-500 mt-0.5">{t.pageSubtitle}</p>
            </div>
            <div className="flex items-center gap-3 w-full md:w-auto md:min-w-[430px]">
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
              />
              <button onClick={loadData} className="px-4 py-2 text-sm text-teal-700 border border-teal-700 rounded-lg whitespace-nowrap">
                {t.refresh}
              </button>
            </div>
          </div>
        </TopBarPortal>

        <main className="flex-1 overflow-y-auto bg-gray-50 p-8">
          {errorMessage && <p className="mb-4 text-sm text-red-600">{errorMessage}</p>}

          <div className="grid grid-cols-3 gap-8">
            <div className="col-span-2 space-y-8">
              <div className="bg-white rounded-lg shadow-sm">
                <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-gray-900">{t.gradebookTitle}</h2>
                  <span className="text-sm text-gray-500">{filteredStudents.length} {t.studentsUpper}</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.student}</th>
                        <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">{t.module1}</th>
                        <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">{t.module2}</th>
                        <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">{t.midterm}</th>
                        <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">{t.final}</th>
                        <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">{t.average}</th>
                        <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">{t.status}</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {isLoading &&
                        skeletonRows.map((_, index) => (
                          <tr key={`grades-skeleton-${index}`}>
                            <td className="px-6 py-4">
                              <div className="h-4 w-32 bg-gray-200 rounded animate-pulse mb-2" />
                              <div className="h-3 w-40 bg-gray-200 rounded animate-pulse" />
                            </td>
                            <td className="px-6 py-4"><div className="h-4 w-8 mx-auto bg-gray-200 rounded animate-pulse" /></td>
                            <td className="px-6 py-4"><div className="h-4 w-8 mx-auto bg-gray-200 rounded animate-pulse" /></td>
                            <td className="px-6 py-4"><div className="h-4 w-8 mx-auto bg-gray-200 rounded animate-pulse" /></td>
                            <td className="px-6 py-4"><div className="h-4 w-8 mx-auto bg-gray-200 rounded animate-pulse" /></td>
                            <td className="px-6 py-4"><div className="h-4 w-10 mx-auto bg-gray-200 rounded animate-pulse" /></td>
                            <td className="px-6 py-4"><div className="h-6 w-24 mx-auto bg-gray-200 rounded-full animate-pulse" /></td>
                          </tr>
                        ))}

                      {!isLoading &&
                        filteredStudents.map((student) => (
                          <tr key={student.id} className="hover:bg-gray-50 transition-colors">
                            <td className="px-6 py-4">
                              <div className="text-sm font-medium text-gray-900">{student.name}</div>
                              <div className="text-xs text-gray-500">{t.idLabel}: {student.studentId}</div>
                            </td>
                            <td className="px-6 py-4 text-center text-sm text-gray-900">{student.module1 ?? '-'}</td>
                            <td className="px-6 py-4 text-center text-sm text-gray-900">{student.module2 ?? '-'}</td>
                            <td className="px-6 py-4 text-center text-sm text-gray-900">{student.midterm ?? '-'}</td>
                            <td className="px-6 py-4 text-center text-sm text-gray-900">{student.final ?? '-'}</td>
                            <td className="px-6 py-4 text-center text-sm font-semibold text-gray-900">
                              {student.calculated == null ? '-' : `${student.calculated}/20`}
                            </td>
                            <td className="px-6 py-4 text-center">
                              <span
                                className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${
                                  student.statusColor === 'green'
                                    ? 'bg-green-100 text-green-700'
                                    : student.statusColor === 'red'
                                      ? 'bg-red-100 text-red-700'
                                      : 'bg-gray-100 text-gray-700'
                                }`}
                              >
                                {student.status}
                              </span>
                            </td>
                          </tr>
                        ))}

                      {!isLoading && filteredStudents.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-6 py-8 text-center text-sm text-gray-500">
                            {t.noStudents}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white rounded-lg shadow-sm">
                <div className="px-6 py-4 border-b border-gray-200">
                  <h2 className="text-lg font-semibold text-gray-900">{t.interventionJournal}</h2>
                </div>

                <div className="p-6 space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">{t.student}</label>
                    <select
                      value={selectedStudentId}
                      onChange={(event) => {
                        setSelectedStudentId(event.target.value)
                        setHasUnsavedChanges(true)
                      }}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                    >
                      <option value="">{t.select}</option>
                      {filteredStudents.map((student) => (
                        <option key={student.id} value={student.id}>
                          {student.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">{t.category}</label>
                    <select
                      value={selectedCategory}
                      onChange={(event) => {
                        setSelectedCategory(event.target.value)
                        setHasUnsavedChanges(true)
                      }}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                    >
                      {categories.map((category) => (
                        <option key={category.value} value={category.value}>
                          {category.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">{t.note}</label>
                    <textarea
                      value={progressNotes}
                      onChange={(event) => {
                        setProgressNotes(event.target.value)
                        setHasUnsavedChanges(true)
                      }}
                      placeholder={
                        selectedStudent
                          ? `${t.notePlaceholderForStudent} ${selectedStudent.name}...`
                          : t.notePlaceholder
                      }
                      rows={5}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <label className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        checked={flagForReview}
                        onChange={(event) => {
                          setFlagForReview(event.target.checked)
                          setHasUnsavedChanges(true)
                        }}
                        className="w-4 h-4 text-teal-700 border-gray-300 rounded focus:ring-teal-500"
                      />
                      <span className="text-sm text-gray-700">{t.markForReview}</span>
                    </label>
                  </div>

                  <div className="flex items-center justify-end space-x-3 pt-4">
                    <button
                      onClick={handleCancel}
                      className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      {t.clear}
                    </button>
                    <button
                      onClick={handleAddNote}
                      className="px-6 py-2 bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors"
                    >
                      {t.addNote}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-span-1">
              <div className="bg-white rounded-lg shadow-sm sticky top-0">
                <div className="px-6 py-4 border-b border-gray-200">
                  <h3 className="text-sm font-semibold text-gray-900 uppercase tracking-wider">{t.recentLogs}</h3>
                </div>

                <div className="divide-y divide-gray-200">
                  {isLoading &&
                    skeletonRows.slice(0, 4).map((_, index) => (
                      <div key={`logs-skeleton-${index}`} className="p-6 animate-pulse">
                        <div className="h-4 w-24 bg-gray-200 rounded mb-3" />
                        <div className="h-5 w-32 bg-gray-200 rounded-full mb-3" />
                        <div className="h-4 w-full bg-gray-200 rounded mb-2" />
                        <div className="h-4 w-5/6 bg-gray-200 rounded" />
                      </div>
                    ))}

                  {!isLoading && filteredRecentLogs.length === 0 && (
                    <div className="p-6 text-sm text-gray-500">{t.noLogs}</div>
                  )}

                  {!isLoading &&
                    filteredRecentLogs.map((log) => (
                    <div key={log.id} className="p-6 hover:bg-gray-50 transition-colors">
                      <div className="flex items-start justify-between mb-2">
                        <h4 className="text-sm font-semibold text-gray-900">{log.student}</h4>
                        <span className="text-xs text-gray-400">{log.time}</span>
                      </div>
                      <div className="mb-3">
                        <span className={`inline-block px-2 py-1 rounded text-xs font-medium ${getCategoryColor(log.categoryColor)}`}>
                          {log.category}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600 leading-relaxed">{log.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </main>

        {hasUnsavedChanges && (
          <div className="bg-white border-t border-gray-200 px-8 py-4">
            <div className="flex items-center justify-between">
              <div className="text-sm text-gray-600">
                <span className="font-medium">{t.unsavedChanges}</span>
              </div>
              <div className="flex items-center space-x-3">
                <button
                  onClick={handleCancel}
                  className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  {t.cancel}
                </button>
                <button
                  onClick={handleSaveChanges}
                  className="px-6 py-2 bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors"
                >
                  {t.reloadData}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
