import { useMemo, useState } from 'react'
import { Search, Sparkles, X } from 'lucide-react'
import { EXERCISES_CATALOG } from '../data/svetaProgram'
import {
  getOmniSetup,
  MUSCLE_LABELS_RU,
  rankReplacementCandidates,
} from '../engine/trainingEngine'
import type { Exercise, WorkoutMode } from '../types/models'

interface ExerciseSwapSheetProps {
  currentExercise?: Exercise
  gymMode: WorkoutMode
  preferredReplacements: Record<string, string>
  title?: string
  onSelect: (exerciseId: string) => void
  onClose: () => void
}

export function ExerciseSwapSheet({
  currentExercise,
  gymMode,
  preferredReplacements,
  title,
  onSelect,
  onClose,
}: ExerciseSwapSheetProps) {
  const [query, setQuery] = useState('')

  const smartMatches = useMemo(() => {
    if (!currentExercise) return []
    return rankReplacementCandidates(currentExercise, preferredReplacements)
  }, [currentExercise, preferredReplacements])

  const filteredAll = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return EXERCISES_CATALOG.filter(
      (e) =>
        e.id !== currentExercise?.id &&
        (e.nameRu.toLowerCase().includes(q) ||
          MUSCLE_LABELS_RU[e.muscleGroup].toLowerCase().includes(q)),
    ).slice(0, 15)
  }, [query, currentExercise])

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-body">
          <div className="row-between">
            <div>
              <span className="eyebrow">
                {currentExercise ? 'Умная замена' : 'Добавить упражнение'}
              </span>
              <h2 style={{ fontSize: 'var(--fs-section)', fontWeight: 800 }}>
                {title ?? (currentExercise ? `Вместо: ${currentExercise.nameRu}` : 'Каталог упражнений')}
              </h2>
            </div>
            <button className="btn-icon" onClick={onClose} aria-label="Закрыть">
              <X size={20} />
            </button>
          </div>

          <div style={{ position: 'relative' }}>
            <Search
              size={18}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              className="field-input"
              style={{ paddingLeft: 38 }}
              placeholder="Поиск по названию или мышце..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          {query.trim() === '' && currentExercise && smartMatches.length > 0 && (
            <>
              <div className="label-xs" style={{ fontWeight: 700 }}>
                ЛУЧШИЕ АНАЛОГИ (СОХРАНЯЮТ ПРОФИЛЬ МЫШЦ)
              </div>
              {smartMatches.map((cand) => {
                const setup = gymMode === 'omni_x1_pro' ? getOmniSetup(cand.exercise) : null
                return (
                  <button
                    key={cand.exercise.id}
                    className="card-subtle clickable"
                    style={{ textAlign: 'left', width: '100%' }}
                    onClick={() => onSelect(cand.exercise.id)}
                  >
                    <div className="row-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 6 }}>
                      <div style={{ fontWeight: 700, fontSize: 'var(--fs-item-title)', flex: 1, minWidth: 160 }}>
                        {cand.exercise.nameRu}
                      </div>
                      {cand.isPreferred && (
                        <span className="badge badge-mint">
                          <Sparkles size={12} /> Частый выбор
                        </span>
                      )}
                    </div>
                    <div className="label-xs" style={{ color: 'var(--accent-sky-text)', fontWeight: 700 }}>
                      {cand.shiftNote}
                    </div>
                    {setup && (
                      <div className="label-xs">
                        Omni: {setup.attachmentLabel}
                        {setup.anchor !== 'none' ? ` · ${setup.anchorLabel}` : ''}
                      </div>
                    )}
                  </button>
                )
              })}
            </>
          )}

          {(query.trim() !== '' || !currentExercise) && (
            <>
              <div className="label-xs" style={{ fontWeight: 700 }}>
                {query.trim() ? 'РЕЗУЛЬТАТЫ ПОИСКА' : 'ВСЕ УПРАЖНЕНИЯ'}
              </div>
              {(query.trim() ? filteredAll : EXERCISES_CATALOG).map((ex) => {
                const setup = gymMode === 'omni_x1_pro' ? getOmniSetup(ex) : null
                return (
                  <button
                    key={ex.id}
                    className="card-subtle clickable"
                    style={{ textAlign: 'left', width: '100%' }}
                    onClick={() => onSelect(ex.id)}
                  >
                    <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
                      <div style={{ fontWeight: 700, fontSize: 'var(--fs-item-title)', flex: 1, minWidth: 160 }}>
                        {ex.nameRu}
                      </div>
                      <span className="badge badge-neutral">{MUSCLE_LABELS_RU[ex.muscleGroup]}</span>
                    </div>
                    {setup && (
                      <div className="label-xs">
                        Omni: {setup.attachmentLabel}
                        {setup.anchor !== 'none' ? ` · ${setup.anchorLabel}` : ''}
                      </div>
                    )}
                  </button>
                )
              })}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
