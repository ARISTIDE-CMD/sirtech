import React, { useCallback, useEffect, useState } from 'react'
import { trainingsService } from '../src/services'
import TopBarPortal from './topBarPortal'
import { useUiLanguage } from '../src/hooks/useUiLanguage'

const EMPTY_FORM = {
  name: '',
  description: '',
  code: '',
  level: '',
  durationWeeks: '',
  tuitionFee: '',
  deliveryMode: 'presentiel',
  isActive: true,
}

const formatAmount = (value) => {
  if (value == null || value === '') return '-'

  const number = Number(value)
  if (!Number.isFinite(number)) return '-'

  return `${Math.round(number).toLocaleString('fr-FR')} F CFA`
}

export default function TrainingManagement() {
  const language = useUiLanguage()
  const isEn = language === 'en'
  const t = {
    pageTitle: isEn ? 'Training management' : 'Gestion des formations',
    searchPlaceholder: isEn ? 'Search a training...' : 'Rechercher une formation...',
    refresh: isEn ? 'Refresh' : 'Actualiser',
    loadError: isEn ? 'Failed to load trainings.' : 'Erreur lors du chargement des formations.',
    requiredName: isEn ? 'Training name is required.' : 'Le nom de la formation est obligatoire.',
    saveError: isEn ? 'Unable to save training.' : "Impossible d'enregistrer la formation.",
    deleteConfirm: isEn ? 'Delete this training? This action is irreversible.' : 'Supprimer cette formation ? Cette action est irreversible.',
    deleteError: isEn ? 'Delete failed. Check linked dependencies.' : 'Suppression impossible. Verifiez les dependances liees.',
    listTitle: isEn ? 'Trainings list' : 'Liste des formations',
    trainingCountSuffix: isEn ? 'training(s)' : 'formation(s)',
    colTraining: isEn ? 'Training' : 'Formation',
    colLevelMode: isEn ? 'Level / Mode' : 'Niveau / Mode',
    colDuration: isEn ? 'Duration' : 'Duree',
    colFee: isEn ? 'Fee' : 'Tarif',
    colStatus: isEn ? 'Status' : 'Statut',
    colActions: isEn ? 'Actions' : 'Actions',
    noTrainings: isEn ? 'No trainings found.' : 'Aucune formation trouvee.',
    codeMissing: isEn ? 'Code not set' : 'Code non defini',
    descriptionMissing: isEn ? 'No description' : 'Sans description',
    weeks: isEn ? 'weeks' : 'semaines',
    active: isEn ? 'Active' : 'Active',
    inactive: isEn ? 'Inactive' : 'Inactive',
    edit: isEn ? 'Edit' : 'Modifier',
    remove: isEn ? 'Delete' : 'Supprimer',
    formEditTitle: isEn ? 'Edit training' : 'Modifier la formation',
    formNewTitle: isEn ? 'New training' : 'Nouvelle formation',
    fieldName: isEn ? 'Name' : 'Nom',
    fieldCode: isEn ? 'Code' : 'Code',
    fieldLevel: isEn ? 'Level' : 'Niveau',
    fieldDurationWeeks: isEn ? 'Duration (weeks)' : 'Duree (semaines)',
    fieldTotalFee: isEn ? 'Total fee' : 'Tarif total',
    fieldMode: isEn ? 'Mode' : 'Mode',
    fieldDescription: isEn ? 'Description' : 'Description',
    placeholderName: isEn ? 'Ex: Web Development' : 'Ex: Developpement Web',
    placeholderDescription: isEn ? 'Training description' : 'Description de la formation',
    selectOption: isEn ? 'Select' : 'Selectionner',
    activeTraining: isEn ? 'Active training' : 'Formation active',
    saving: isEn ? 'Saving...' : 'Enregistrement...',
    update: isEn ? 'Update' : 'Mettre a jour',
    create: isEn ? 'Create' : 'Creer',
    cancel: isEn ? 'Cancel' : 'Annuler',
  }
  const levelText = {
    debutant: isEn ? 'Beginner' : 'Debutant',
    intermediaire: isEn ? 'Intermediate' : 'Intermediaire',
    avance: isEn ? 'Advanced' : 'Avance',
    expert: isEn ? 'Expert' : 'Expert',
  }
  const deliveryText = {
    presentiel: isEn ? 'On-site' : 'Presentiel',
    hybride: isEn ? 'Hybrid' : 'Hybride',
    distanciel: isEn ? 'Remote' : 'Distanciel',
  }

  const [searchQuery, setSearchQuery] = useState('')
  const [trainings, setTrainings] = useState([])
  const [totalTrainings, setTotalTrainings] = useState(0)
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingTrainingId, setEditingTrainingId] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const loadTrainings = useCallback(async () => {
    try {
      setIsLoading(true)
      setErrorMessage('')

      const response = await trainingsService.listTrainings({
        search: searchQuery,
        page: 1,
        pageSize: 250,
        orderBy: 'created_at',
        ascending: false,
      })

      setTrainings(response.data ?? [])
      setTotalTrainings(response.count ?? 0)
    } catch (error) {
      setErrorMessage(error?.message || t.loadError)
      setTrainings([])
      setTotalTrainings(0)
    } finally {
      setIsLoading(false)
    }
  }, [searchQuery, t.loadError])

  useEffect(() => {
    loadTrainings()
  }, [loadTrainings])

  const resetForm = () => {
    setForm(EMPTY_FORM)
    setEditingTrainingId('')
  }

  const handleSubmit = async () => {
    const name = form.name.trim()
    const description = form.description.trim()
    const code = form.code.trim()
    const level = form.level.trim()

    if (!name) {
      setErrorMessage(t.requiredName)
      return
    }

    const durationWeeks = Number(form.durationWeeks)
    const tuitionFee = Number(form.tuitionFee)

    try {
      setIsSubmitting(true)
      setErrorMessage('')

      const payload = {
        name,
        description: description || null,
        code: code || null,
        level: level || null,
        duration_weeks: Number.isFinite(durationWeeks) && durationWeeks > 0 ? durationWeeks : null,
        tuition_fee: Number.isFinite(tuitionFee) && tuitionFee >= 0 ? tuitionFee : null,
        delivery_mode: form.deliveryMode || null,
        is_active: Boolean(form.isActive),
      }

      if (editingTrainingId) {
        await trainingsService.updateTraining(editingTrainingId, payload)
      } else {
        await trainingsService.createTraining(payload)
      }

      resetForm()
      await loadTrainings()
    } catch (error) {
      setErrorMessage(error?.message || t.saveError)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleEdit = (training) => {
    setEditingTrainingId(training.id)
    setForm({
      name: training.name || '',
      description: training.description || '',
      code: training.code || '',
      level: training.level || '',
      durationWeeks: training.duration_weeks ?? '',
      tuitionFee: training.tuition_fee ?? '',
      deliveryMode: training.delivery_mode || 'presentiel',
      isActive: training.is_active ?? true,
    })
    setErrorMessage('')
  }

  const handleDelete = async (trainingId) => {
    const isConfirmed = window.confirm(t.deleteConfirm)
    if (!isConfirmed) return

    try {
      setErrorMessage('')
      await trainingsService.deleteTraining(trainingId)

      if (editingTrainingId === trainingId) {
        resetForm()
      }

      await loadTrainings()
    } catch (error) {
      setErrorMessage(error?.message || t.deleteError)
    }
  }

  const skeletonRows = Array.from({ length: 5 })

  return (
    <div className="flex h-full bg-gray-50">
      <div className="w-64 bg-teal-800 text-white flex flex-col" />

      <div className="flex-1 flex flex-col overflow-hidden">
        <TopBarPortal>
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl md:text-2xl font-semibold text-gray-900">{t.pageTitle}</h1>
            <div className="flex items-center gap-3 w-full md:w-auto">
              <input
                type="text"
                placeholder={t.searchPlaceholder}
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="pl-4 pr-4 py-2 w-full md:w-80 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
              />
              <button
                type="button"
                onClick={loadTrainings}
                className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100 whitespace-nowrap"
              >
                {t.refresh}
              </button>
            </div>
          </div>
        </TopBarPortal>

        <main className="flex-1 overflow-y-auto bg-gray-50 p-8">
          {errorMessage && <p className="mb-4 text-sm text-red-600">{errorMessage}</p>}

          <div className="grid grid-cols-3 gap-8">
            <div className="col-span-2 bg-white rounded-lg shadow-sm">
              <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900">{t.listTitle}</h2>
                <span className="text-sm text-gray-500">{totalTrainings} {t.trainingCountSuffix}</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.colTraining}</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.colLevelMode}</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.colDuration}</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.colFee}</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t.colStatus}</th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">{t.colActions}</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {isLoading &&
                      skeletonRows.map((_, index) => (
                        <tr key={`training-skeleton-${index}`}>
                          <td className="px-6 py-4"><div className="h-4 w-40 bg-gray-200 rounded animate-pulse" /></td>
                          <td className="px-6 py-4"><div className="h-4 w-32 bg-gray-200 rounded animate-pulse" /></td>
                          <td className="px-6 py-4"><div className="h-4 w-20 bg-gray-200 rounded animate-pulse" /></td>
                          <td className="px-6 py-4"><div className="h-4 w-24 bg-gray-200 rounded animate-pulse" /></td>
                          <td className="px-6 py-4"><div className="h-6 w-20 bg-gray-200 rounded-full animate-pulse" /></td>
                          <td className="px-6 py-4"><div className="ml-auto h-8 w-24 bg-gray-200 rounded animate-pulse" /></td>
                        </tr>
                      ))}

                    {!isLoading && trainings.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-6 py-8 text-center text-sm text-gray-500">
                          {t.noTrainings}
                        </td>
                      </tr>
                    )}

                    {!isLoading &&
                      trainings.map((training) => (
                        <tr key={training.id} className="hover:bg-gray-50 transition-colors">
                          <td className="px-6 py-4">
                            <div className="text-sm font-semibold text-gray-900">{training.name}</div>
                            <div className="text-xs text-gray-500">
                              {training.code ? `Code: ${training.code}` : t.codeMissing} • {training.description || t.descriptionMissing}
                            </div>
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-600">
                            {(training.level && levelText[training.level]) || training.level || '-'} / {(training.delivery_mode && deliveryText[training.delivery_mode]) || training.delivery_mode || '-'}
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-600">
                            {training.duration_weeks ? `${training.duration_weeks} ${t.weeks}` : '-'}
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-600">{formatAmount(training.tuition_fee)}</td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${training.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                              {training.is_active ? t.active : t.inactive}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm text-right space-x-2">
                            <button
                              type="button"
                              className="px-3 py-1.5 rounded border border-teal-300 text-teal-700 hover:bg-teal-50"
                              onClick={() => handleEdit(training)}
                            >
                              {t.edit}
                            </button>
                            <button
                              type="button"
                              className="px-3 py-1.5 rounded border border-red-300 text-red-700 hover:bg-red-50"
                              onClick={() => handleDelete(training.id)}
                            >
                              {t.remove}
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="col-span-1 bg-white rounded-lg shadow-sm h-fit">
              <div className="px-6 py-4 border-b border-gray-200">
                <h3 className="text-lg font-semibold text-gray-900">
                  {editingTrainingId ? t.formEditTitle : t.formNewTitle}
                </h3>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">{t.fieldName}</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                    placeholder={t.placeholderName}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">{t.fieldCode}</label>
                    <input
                      type="text"
                      value={form.code}
                      onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))}
                      placeholder="WEB-101"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">{t.fieldLevel}</label>
                    <select
                      value={form.level}
                      onChange={(event) => setForm((prev) => ({ ...prev, level: event.target.value }))}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                    >
                      <option value="">{t.selectOption}</option>
                      <option value="debutant">{levelText.debutant}</option>
                      <option value="intermediaire">{levelText.intermediaire}</option>
                      <option value="avance">{levelText.avance}</option>
                      <option value="expert">{levelText.expert}</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">{t.fieldDurationWeeks}</label>
                    <input
                      type="number"
                      min="1"
                      value={form.durationWeeks}
                      onChange={(event) => setForm((prev) => ({ ...prev, durationWeeks: event.target.value }))}
                      placeholder="12"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">{t.fieldTotalFee}</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.tuitionFee}
                      onChange={(event) => setForm((prev) => ({ ...prev, tuitionFee: event.target.value }))}
                      placeholder="1200"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">{t.fieldMode}</label>
                  <select
                    value={form.deliveryMode}
                    onChange={(event) => setForm((prev) => ({ ...prev, deliveryMode: event.target.value }))}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                  >
                    <option value="presentiel">{deliveryText.presentiel}</option>
                    <option value="hybride">{deliveryText.hybride}</option>
                    <option value="distanciel">{deliveryText.distanciel}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">{t.fieldDescription}</label>
                  <textarea
                    rows={4}
                    value={form.description}
                    onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                    placeholder={t.placeholderDescription}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none resize-none"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(event) => setForm((prev) => ({ ...prev, isActive: event.target.checked }))}
                    className="w-4 h-4 text-teal-700 border-gray-300 rounded focus:ring-teal-500"
                  />
                  {t.activeTraining}
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleSubmit}
                    className="flex-1 bg-teal-700 hover:bg-teal-800 text-white font-medium py-2.5 rounded-lg transition-colors disabled:opacity-70"
                  >
                    {isSubmitting ? t.saving : editingTrainingId ? t.update : t.create}
                  </button>
                  {editingTrainingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="px-4 py-2.5 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100"
                    >
                      {t.cancel}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
