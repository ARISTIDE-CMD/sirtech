import React, { useCallback, useEffect, useState } from 'react'
import { trainingsService } from '../src/services'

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

  return number.toLocaleString('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
  })
}

const deliveryLabels = {
  presentiel: 'Presentiel',
  hybride: 'Hybride',
  distanciel: 'Distanciel',
}

const levelLabels = {
  debutant: 'Debutant',
  intermediaire: 'Intermediaire',
  avance: 'Avance',
  expert: 'Expert',
}

export default function TrainingManagement() {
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
      setErrorMessage(error?.message || 'Erreur lors du chargement des formations.')
      setTrainings([])
      setTotalTrainings(0)
    } finally {
      setIsLoading(false)
    }
  }, [searchQuery])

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
      setErrorMessage('Le nom de la formation est obligatoire.')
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
      setErrorMessage(error?.message || 'Impossible d\'enregistrer la formation.')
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
    const isConfirmed = window.confirm('Supprimer cette formation ? Cette action est irreversible.')
    if (!isConfirmed) return

    try {
      setErrorMessage('')
      await trainingsService.deleteTraining(trainingId)

      if (editingTrainingId === trainingId) {
        resetForm()
      }

      await loadTrainings()
    } catch (error) {
      setErrorMessage(error?.message || 'Suppression impossible. Verifiez les dependances liees.')
    }
  }

  const skeletonRows = Array.from({ length: 5 })

  return (
    <div className="flex h-screen bg-gray-50">
      <div className="w-64 bg-teal-800 text-white flex flex-col" />

      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="bg-white border-b border-gray-200 px-8 py-4">
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-2xl font-semibold text-gray-900">Gestion des formations</h1>
            <div className="flex items-center gap-3">
              <input
                type="text"
                placeholder="Rechercher une formation..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="pl-4 pr-4 py-2 w-72 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
              />
              <button
                type="button"
                onClick={loadTrainings}
                className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100"
              >
                Actualiser
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto bg-gray-50 p-8">
          {errorMessage && <p className="mb-4 text-sm text-red-600">{errorMessage}</p>}

          <div className="grid grid-cols-3 gap-8">
            <div className="col-span-2 bg-white rounded-lg shadow-sm">
              <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900">Liste des formations</h2>
                <span className="text-sm text-gray-500">{totalTrainings} formation(s)</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Formation</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Niveau / Mode</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Duree</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tarif</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Statut</th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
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
                          Aucune formation trouvee.
                        </td>
                      </tr>
                    )}

                    {!isLoading &&
                      trainings.map((training) => (
                        <tr key={training.id} className="hover:bg-gray-50 transition-colors">
                          <td className="px-6 py-4">
                            <div className="text-sm font-semibold text-gray-900">{training.name}</div>
                            <div className="text-xs text-gray-500">
                              {training.code ? `Code: ${training.code}` : 'Code non defini'} • {training.description || 'Sans description'}
                            </div>
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-600">
                            {(training.level && levelLabels[training.level]) || training.level || '-'} / {(training.delivery_mode && deliveryLabels[training.delivery_mode]) || training.delivery_mode || '-'}
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-600">
                            {training.duration_weeks ? `${training.duration_weeks} semaines` : '-'}
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-600">{formatAmount(training.tuition_fee)}</td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${training.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                              {training.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm text-right space-x-2">
                            <button
                              type="button"
                              className="px-3 py-1.5 rounded border border-teal-300 text-teal-700 hover:bg-teal-50"
                              onClick={() => handleEdit(training)}
                            >
                              Modifier
                            </button>
                            <button
                              type="button"
                              className="px-3 py-1.5 rounded border border-red-300 text-red-700 hover:bg-red-50"
                              onClick={() => handleDelete(training.id)}
                            >
                              Supprimer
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
                  {editingTrainingId ? 'Modifier la formation' : 'Nouvelle formation'}
                </h3>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Nom</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                    placeholder="Ex: Developpement Web"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Code</label>
                    <input
                      type="text"
                      value={form.code}
                      onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))}
                      placeholder="WEB-101"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Niveau</label>
                    <select
                      value={form.level}
                      onChange={(event) => setForm((prev) => ({ ...prev, level: event.target.value }))}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                    >
                      <option value="">Selectionner</option>
                      <option value="debutant">Debutant</option>
                      <option value="intermediaire">Intermediaire</option>
                      <option value="avance">Avance</option>
                      <option value="expert">Expert</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Duree (semaines)</label>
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
                    <label className="block text-sm font-medium text-gray-700 mb-2">Tarif total</label>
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
                  <label className="block text-sm font-medium text-gray-700 mb-2">Mode</label>
                  <select
                    value={form.deliveryMode}
                    onChange={(event) => setForm((prev) => ({ ...prev, deliveryMode: event.target.value }))}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                  >
                    <option value="presentiel">Presentiel</option>
                    <option value="hybride">Hybride</option>
                    <option value="distanciel">Distanciel</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
                  <textarea
                    rows={4}
                    value={form.description}
                    onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                    placeholder="Description de la formation"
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
                  Formation active
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleSubmit}
                    className="flex-1 bg-teal-700 hover:bg-teal-800 text-white font-medium py-2.5 rounded-lg transition-colors disabled:opacity-70"
                  >
                    {isSubmitting ? 'Enregistrement...' : editingTrainingId ? 'Mettre a jour' : 'Creer'}
                  </button>
                  {editingTrainingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="px-4 py-2.5 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100"
                    >
                      Annuler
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
