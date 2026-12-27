import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronUp,
  History,
  Info,
  Link2,
  NotebookPen,
  Plus,
  RefreshCw,
  RotateCcw,
  Sun,
  Timer,
  Trash2,
  TrendingUp,
  Unlink,
  X,
} from 'lucide-react'
import { EXERCISES_BY_ID } from '../data/svetaProgram'
import { ExerciseSwapSheet } from '../components/ExerciseSwapSheet'
import { playTimerChime, unlockAudioForIos, wakeLockManager } from '../engine/audioAndWakeLock'
import {
  analyzeProgressiveOverload,
  formatNum,
  formatPreviousSetsSummary,
  getOmniSetup,
  getPreviousSessionSets,
  modeUnit,
  todayIso,
} from '../engine/trainingEngine'
import { useAppStore } from '../store/useAppStore'
import type { ActiveExerciseItem } from '../types/models'

interface ActiveWorkoutScreenProps {
  onMinimize: () => void
  onFinished: () => void
}

type ExerciseBlock =
  | { type: 'solo'; index: number; item: ActiveExerciseItem }
  | { type: 'superset'; groupId: string; tag: string; items: { index: number; item: ActiveExerciseItem }[] }

function buildBlocks(exercises: ActiveExerciseItem[]): ExerciseBlock[] {
  const blocks: ExerciseBlock[] = []
  let i = 0
  while (i < exercises.length) {
    const cur = exercises[i]
    if (cur.supersetGroup) {
      const gid = cur.supersetGroup
      const tag = cur.supersetTag ?? 'S'
      const items: { index: number; item: ActiveExerciseItem }[] = []
      while (i < exercises.length && exercises[i].supersetGroup === gid) {
        items.push({ index: i, item: exercises[i] })
        i++
      }
      if (items.length >= 2) {
        blocks.push({ type: 'superset', groupId: gid, tag, items })
      } else {
        blocks.push({ type: 'solo', index: items[0].index, item: items[0].item })
      }
    } else {
      blocks.push({ type: 'solo', index: i, item: cur })
      i++
    }
  }
  return blocks
}

const RPE_OPTIONS = [6, 7, 8, 9, 10] as const

function rpePillClass(rpe: number, selected: boolean): string {
  if (!selected) return 'rpe-pill'
  if (rpe <= 6.5) return 'rpe-pill selected-easy'
  if (rpe <= 8) return 'rpe-pill selected-mid'
  if (rpe <= 9) return 'rpe-pill selected-hard'
  return 'rpe-pill selected-max'
}

export function ActiveWorkoutScreen({ onMinimize, onFinished }: ActiveWorkoutScreenProps) {
  const aw = useAppStore((s) => s.activeWorkout)
  const settings = useAppStore((s) => s.settings)
  const workouts = useAppStore((s) => s.workouts)
  const loggedSets = useAppStore((s) => s.loggedSets)
  const exerciseNotes = useAppStore((s) => s.exerciseNotes)

  const switchActiveMode = useAppStore((s) => s.switchActiveMode)
  const updateActiveSet = useAppStore((s) => s.updateActiveSet)
  const toggleSetCompleted = useAppStore((s) => s.toggleSetCompleted)
  const addSetToExercise = useAppStore((s) => s.addSetToExercise)
  const removeSetFromExercise = useAppStore((s) => s.removeSetFromExercise)
  const toggleSupersetWithNext = useAppStore((s) => s.toggleSupersetWithNext)
  const unlinkSuperset = useAppStore((s) => s.unlinkSuperset)
  const replaceActiveExercise = useAppStore((s) => s.replaceActiveExercise)
  const revertReplacedExercise = useAppStore((s) => s.revertReplacedExercise)
  const addExerciseToActive = useAppStore((s) => s.addExerciseToActive)
  const removeExerciseFromActive = useAppStore((s) => s.removeExerciseFromActive)
  const startRestTimer = useAppStore((s) => s.startRestTimer)
  const adjustRestTimer = useAppStore((s) => s.adjustRestTimer)
  const clearRestTimer = useAppStore((s) => s.clearRestTimer)
  const finishActiveWorkout = useAppStore((s) => s.finishActiveWorkout)
  const cancelActiveWorkout = useAppStore((s) => s.cancelActiveWorkout)
  const saveExerciseNote = useAppStore((s) => s.saveExerciseNote)
  const deleteExerciseNote = useAppStore((s) => s.deleteExerciseNote)

  const [nowMs, setNowMs] = useState(() => Date.now())
  const [wakeLocked, setWakeLocked] = useState(false)
  const [swapRowId, setSwapRowId] = useState<string | null>(null)
  const [showAddPicker, setShowAddPicker] = useState(false)
  const [showOverview, setShowOverview] = useState(false)
  const [expandedCueIds, setExpandedCueIds] = useState<Record<string, boolean>>({})
  const [expandedCompletedIds, setExpandedCompletedIds] = useState<Record<string, boolean>>({})
  const [editingNoteIds, setEditingNoteIds] = useState<Record<string, boolean>>({})
  const chimeFiredForEndAt = useRef<number | null>(null)

  // Always-On Screen while active workout screen is mounted
  useEffect(() => {
    if (!aw.isActive) return
    let mounted = true
    void wakeLockManager.enable().then((ok) => {
      if (mounted) setWakeLocked(ok)
    })
    return () => {
      mounted = false
      // Only disable if workout is no longer active
      if (!useAppStore.getState().activeWorkout.isActive) {
        void wakeLockManager.disable()
      }
    }
  }, [aw.isActive])

  // 1-second ticker for elapsed time & rest timer chime
  useEffect(() => {
    if (!aw.isActive) return
    const id = window.setInterval(() => {
      const t = Date.now()
      setNowMs(t)
      const endAt = useAppStore.getState().activeWorkout.restTimerEndAt
      if (endAt && t >= endAt && chimeFiredForEndAt.current !== endAt) {
        chimeFiredForEndAt.current = endAt
        if (useAppStore.getState().settings.soundEnabled) {
          playTimerChime()
        }
        useAppStore.getState().clearRestTimer()
      }
    }, 500)
    return () => window.clearInterval(id)
  }, [aw.isActive])

  const blocks = useMemo(() => buildBlocks(aw.exercises), [aw.exercises])

  if (!aw.isActive) return null

  const elapsedSec = Math.max(0, Math.floor((nowMs - Date.parse(aw.startedAt)) / 1000))
  const elapsedMin = Math.floor(elapsedSec / 60)
  const elapsedRemSec = elapsedSec % 60
  const elapsedLabel = `${elapsedMin}:${String(elapsedRemSec).padStart(2, '0')}`

  const restLeftSec = aw.restTimerEndAt
    ? Math.max(0, Math.ceil((aw.restTimerEndAt - nowMs) / 1000))
    : 0
  const restClockLabel = `${Math.floor(restLeftSec / 60)}:${String(restLeftSec % 60).padStart(2, '0')}`
  const restProgressPct =
    aw.restTimerEndAt && aw.restTimerTotalSec > 0
      ? Math.max(0, Math.min(100, (restLeftSec / aw.restTimerTotalSec) * 100))
      : 0

  const unit = modeUnit(aw.gymMode)
  const totalCompletedSets = aw.exercises.reduce(
    (acc, ex) => acc + ex.sets.filter((s) => s.completed && !s.isWarmup).length,
    0,
  )
  const totalPlannedSets = aw.exercises.reduce((acc, ex) => acc + ex.sets.length, 0)

  const swapTargetEx = swapRowId
    ? (() => {
        const row = aw.exercises.find((e) => e.rowId === swapRowId)
        return row ? EXERCISES_BY_ID[row.exerciseId] : undefined
      })()
    : undefined

  const renderExerciseCard = (item: ActiveExerciseItem, index: number, insideSuperset: boolean) => {
    const ex = EXERCISES_BY_ID[item.exerciseId]
    if (!ex) return null
    const setup = aw.gymMode === 'omni_x1_pro' ? getOmniSetup(ex) : null
    const prevSets = getPreviousSessionSets(ex.id, aw.gymMode, workouts, loggedSets)
    const prevSummary = formatPreviousSetsSummary(prevSets, unit)
    const prog = analyzeProgressiveOverload({
      exercise: ex,
      gymMode: aw.gymMode,
      targetRepsPerSet: item.sets.map((s) => s.targetReps),
      targetRpe: item.targetRpe,
      previousSets: prevSets,
    })

    const nextItem = aw.exercises[index + 1]
    const linkedWithNext = Boolean(
      item.supersetGroup && nextItem && item.supersetGroup === nextItem.supersetGroup,
    )

    const cueText =
      aw.gymMode === 'omni_x1_pro' && item.omniCue
        ? `${item.coachCue ? `${item.coachCue} ` : ''}${item.omniCue}`
        : item.coachCue || ex.techniqueHint

    const hasInstructions = Boolean(setup || cueText)
    const isCueExpanded = Boolean(expandedCueIds[item.rowId])

    const indexedSets = item.sets.map((s, setIdx) => ({
      s,
      setIdx,
      prevForSet: !s.isWarmup ? prevSets[setIdx] : undefined,
    }))
    const completedEntries = indexedSets.filter((e) => e.s.completed)
    const pendingEntries = indexedSets.filter((e) => !e.s.completed)
    const isCompletedExpanded = Boolean(expandedCompletedIds[item.rowId])
    const completedSummaryText = completedEntries
      .map(({ s }) => {
        const w = s.weight.trim() || '0'
        const r = s.reps.trim() || String(s.targetReps)
        return `${w}×${r}`
      })
      .join(' · ')
    const showSetHeaders = pendingEntries.length > 0 || isCompletedExpanded

    const renderSetEntry = ({
      s,
      prevForSet,
    }: {
      s: ActiveExerciseItem['sets'][number]
      setIdx: number
      prevForSet: (typeof prevSets)[number] | undefined
    }) => {
      const prevWeightStr = prevForSet && prevForSet.weight > 0 ? formatNum(prevForSet.weight) : null
      const currentWeightNum = parseFloat(s.weight.replace(',', '.'))
      const canApplyPrev =
        Boolean(prevForSet && prevForSet.weight > 0 && !s.completed) &&
        (Number.isNaN(currentWeightNum) || Math.abs(currentWeightNum - (prevForSet?.weight ?? 0)) >= 0.05)

      return (
        <div
          key={s.id}
          style={{
            opacity: s.completed ? 0.8 : 1,
            transition: 'opacity 0.15s ease',
          }}
        >
          <div className="set-grid">
            <div style={{ textAlign: 'center' }}>
              <span
                className={`badge ${s.isSpecialSet ? 'badge-amber' : 'badge-neutral'} tabular`}
                style={{ padding: '5px 8px' }}
              >
                {s.setIndex}
              </span>
            </div>

            <input
              className="set-input"
              type="text"
              inputMode="decimal"
              placeholder={prevWeightStr ?? unit}
              value={s.weight}
              onChange={(e) =>
                updateActiveSet(item.rowId, s.id, { weight: e.target.value })
              }
            />

            <input
              className="set-input"
              type="text"
              inputMode="numeric"
              placeholder={String(s.targetReps)}
              value={s.reps}
              onChange={(e) =>
                updateActiveSet(item.rowId, s.id, { reps: e.target.value })
              }
            />

            <button
              className={`set-check-btn ${s.completed ? 'done' : ''}`}
              onClick={() => toggleSetCompleted(item.rowId, s.id)}
              aria-label="Отметить подход"
            >
              <Check size={20} strokeWidth={2.8} />
            </button>
          </div>

          {/* Per-set previous workout weight & reps reference */}
          {prevForSet && (prevForSet.weight > 0 || prevForSet.reps > 0) && (
            <div className="prev-set-row tabular">
              <span>
                Прошлый раз: {formatNum(prevForSet.weight)} {unit} × {prevForSet.reps}
                {prevForSet.rpe ? ` · RPE ${prevForSet.rpe}` : ''}
              </span>
              {canApplyPrev && (
                <button
                  className="prev-set-apply-btn"
                  onClick={() =>
                    updateActiveSet(item.rowId, s.id, {
                      weight: formatNum(prevForSet.weight).replace(',', '.'),
                    })
                  }
                >
                  Взять {formatNum(prevForSet.weight)}
                </button>
              )}
            </div>
          )}

          {/* Special 5th-set / pyramid cue */}
          {s.isSpecialSet && (
            <div
              className="label-xs"
              style={{
                color: 'var(--accent-amber-text)',
                fontWeight: 700,
                marginTop: 5,
              }}
            >
              Спец-подход: цель {s.targetReps} повт. (смотри инструкцию выше)
            </div>
          )}

          {/* 1-tap RPE selector per set */}
          <div className="rpe-row">
            <span className="label-xs" style={{ fontWeight: 700, minWidth: 32 }}>
              RPE
            </span>
            {RPE_OPTIONS.map((r) => (
              <button
                key={r}
                className={rpePillClass(r, s.rpe === r)}
                onClick={() =>
                  updateActiveSet(item.rowId, s.id, {
                    rpe: s.rpe === r ? null : r,
                  })
                }
              >
                {r}
              </button>
            ))}
            {item.sets.length > 1 && !s.completed && (
              <button
                className="label-xs"
                style={{ marginLeft: 'auto', padding: '4px 10px', fontWeight: 700 }}
                onClick={() => removeSetFromExercise(item.rowId, s.id)}
                title="Убрать подход"
              >
                ×
              </button>
            )}
          </div>
        </div>
      )
    }

    return (
      <div
        key={item.rowId}
        className={insideSuperset ? 'card-subtle' : 'card'}
        style={{ gap: 11, padding: insideSuperset ? 13 : 15 }}
      >
        {/* Exercise Title & Collapsible Instructions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <div className="row-between" style={{ alignItems: 'flex-start' }}>
            <div style={{ fontWeight: 800, fontSize: 'var(--fs-card-title)', lineHeight: 1.25, flex: 1, minWidth: 0 }}>
              {index + 1}. {ex.nameRu}
            </div>
            <button
              className="btn-icon"
              style={{ width: 34, height: 34 }}
              onClick={() => {
                if (window.confirm(`Удалить «${ex.nameRu}» из текущей тренировки?`)) {
                  removeExerciseFromActive(item.rowId)
                }
              }}
              aria-label="Удалить упражнение"
            >
              <Trash2 size={16} />
            </button>
          </div>

          {/* Action pills row: Collapsible Instructions + Personal Diary Note */}
          {(() => {
            const savedNote = exerciseNotes[ex.id]
            const hasSavedNote = Boolean(savedNote?.text.trim())
            const isEditingNote = Boolean(editingNoteIds[item.rowId])
            const formatDayMonth = (iso: string) =>
              iso.length >= 10 ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}` : ''
            const noteDateShort = savedNote?.updatedAt
              ? formatDayMonth(savedNote.updatedAt.slice(0, 10))
              : ''
            const todayShort = formatDayMonth(todayIso())

            return (
              <>
                <div className="row-gap" style={{ flexWrap: 'wrap', gap: 7 }}>
                  {hasInstructions && (
                    <button
                      type="button"
                      className={`cue-toggle-btn ${isCueExpanded ? 'open' : ''}`}
                      onClick={() =>
                        setExpandedCueIds((prev) => ({
                          ...prev,
                          [item.rowId]: !prev[item.rowId],
                        }))
                      }
                      aria-expanded={isCueExpanded}
                    >
                      <Info size={15} />
                      <span>{setup ? 'Инструкция и сетап' : 'Инструкция'}</span>
                      {isCueExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                  )}

                  {!hasSavedNote && !isEditingNote && (
                    <button
                      type="button"
                      className="cue-toggle-btn"
                      onClick={() =>
                        setEditingNoteIds((prev) => ({
                          ...prev,
                          [item.rowId]: true,
                        }))
                      }
                    >
                      <NotebookPen size={15} />
                      <span>Заметка</span>
                    </button>
                  )}
                </div>

                {hasInstructions && isCueExpanded && (
                  <div className="cue-panel">
                    {setup && (
                      <div className="label-xs" style={{ color: 'var(--accent-coral-text)', fontWeight: 700 }}>
                        Omni: {setup.attachmentLabel}
                        {setup.anchor !== 'none' ? ` · ${setup.anchorLabel}` : ''}
                        {setup.usesBench ? ' · Скамья' : ''}
                        {setup.defaultMode === 'assisted' ? ' · Assisted' : ''}
                      </div>
                    )}
                    {cueText && (
                      <div className="body-sm" style={{ color: 'var(--text-primary)' }}>
                        {cueText}
                      </div>
                    )}
                  </div>
                )}

                {/* Saved personal diary note — always visible next time on this exercise */}
                {hasSavedNote && !isEditingNote && (
                  <div className="diary-note-banner">
                    <div className="row-between" style={{ gap: 8 }}>
                      <span
                        className="row-gap label-xs"
                        style={{ color: 'var(--accent-amber-text)', fontWeight: 800, gap: 5 }}
                      >
                        <NotebookPen size={15} />
                        Моя заметка{noteDateShort ? ` · ${noteDateShort}` : ''}
                      </span>
                      <button
                        type="button"
                        className="label-xs"
                        style={{
                          color: 'var(--accent-amber-text)',
                          fontWeight: 800,
                          padding: '3px 8px',
                          borderRadius: 8,
                          background: 'var(--bg-surface)',
                        }}
                        onClick={() =>
                          setEditingNoteIds((prev) => ({
                            ...prev,
                            [item.rowId]: true,
                          }))
                        }
                      >
                        Дополнить
                      </button>
                    </div>
                    <div className="diary-note-text">{savedNote?.text}</div>
                  </div>
                )}

                {/* Inline auto-saving diary editor */}
                {isEditingNote && (
                  <div className="diary-editor">
                    <div className="row-between">
                      <span
                        className="row-gap label-xs"
                        style={{ color: 'var(--accent-amber-text)', fontWeight: 800, gap: 5 }}
                      >
                        <NotebookPen size={15} />
                        Дневник по упражнению
                      </span>
                      <span className="label-xs" style={{ opacity: 0.85 }}>
                        Сохраняется автоматически
                      </span>
                    </div>
                    <textarea
                      className="diary-textarea"
                      rows={3}
                      placeholder="Например: сиденье на 4, локти ближе к корпусу, в следующий раз попробовать +1..."
                      value={savedNote?.text ?? ''}
                      onChange={(e) => saveExerciseNote(ex.id, e.target.value)}
                    />
                    <div className="row-gap" style={{ flexWrap: 'wrap', gap: 7 }}>
                      <button
                        type="button"
                        className="btn btn-tonal btn-sm"
                        onClick={() => {
                          const cur = savedNote?.text ?? ''
                          const prefix = cur.trim().length > 0 ? `${cur.trimEnd()}\n${todayShort}: ` : `${todayShort}: `
                          saveExerciseNote(ex.id, prefix)
                        }}
                      >
                        + {todayShort}
                      </button>
                      {hasSavedNote && (
                        <button
                          type="button"
                          className="btn btn-danger-soft btn-sm"
                          onClick={() => {
                            if (window.confirm('Удалить заметку к этому упражнению?')) {
                              deleteExerciseNote(ex.id)
                              setEditingNoteIds((prev) => ({
                                ...prev,
                                [item.rowId]: false,
                              }))
                            }
                          }}
                        >
                          Очистить
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-mint btn-sm"
                        style={{ marginLeft: 'auto' }}
                        onClick={() =>
                          setEditingNoteIds((prev) => ({
                            ...prev,
                            [item.rowId]: false,
                          }))
                        }
                      >
                        Готово
                      </button>
                    </div>
                  </div>
                )}
              </>
            )
          })()}

          {/* Previous workout weight summary — always clearly visible! */}
          {prevSummary && (
            <div className="prev-weight-banner tabular">
              <History size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>Прошлый раз: {prevSummary}</span>
            </div>
          )}

          {item.replacedFromExerciseId && (
            <div className="row-between" style={{ gap: 6, flexWrap: 'wrap' }}>
              <span className="badge badge-sky">{item.replacedShiftNote ?? 'Замена'}</span>
              <button
                className="label-xs"
                style={{ color: 'var(--accent-coral-text)', fontWeight: 700 }}
                onClick={() => revertReplacedExercise(item.rowId)}
              >
                <RotateCcw size={13} style={{ verticalAlign: 'middle' }} /> Вернуть
              </button>
            </div>
          )}

          {prog.action !== 'none' && prog.headline && (
            <div
              className="row-gap"
              style={{
                gap: 6,
                fontSize: 'var(--fs-sm)',
                fontWeight: 700,
                color:
                  prog.action === 'increase_weight'
                    ? 'var(--accent-mint-text)'
                    : 'var(--accent-sky-text)',
                alignItems: 'flex-start',
              }}
            >
              <TrendingUp size={17} style={{ flexShrink: 0, marginTop: 3 }} />
              <span>{prog.headline}</span>
            </div>
          )}
        </div>

        {/* Auto-collapsed completed sets summary bar */}
        {completedEntries.length > 0 && (
          <button
            type="button"
            className="completed-sets-summary"
            onClick={() =>
              setExpandedCompletedIds((prev) => ({
                ...prev,
                [item.rowId]: !prev[item.rowId],
              }))
            }
            aria-expanded={isCompletedExpanded}
          >
            <div className="completed-sets-summary-main">
              <span className="completed-sets-summary-title">
                <Check size={16} strokeWidth={2.8} />
                {pendingEntries.length === 0
                  ? `Все подходы выполнены (${item.sets.length}/${item.sets.length})`
                  : `Выполнено ${completedEntries.length} из ${item.sets.length}`}
              </span>
              {completedSummaryText && (
                <span className="completed-sets-summary-meta tabular">
                  {completedSummaryText} {unit}
                </span>
              )}
            </div>
            <span className="row-gap" style={{ gap: 3, fontSize: 'var(--fs-xs)', fontWeight: 800, flexShrink: 0 }}>
              {isCompletedExpanded ? 'Свернуть' : 'Открыть'}
              {isCompletedExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </span>
          </button>
        )}

        {/* Column headers (hidden when all sets are completed and collapsed) */}
        {showSetHeaders && (
          <div className="set-grid label-xs" style={{ fontWeight: 700, textAlign: 'center' }}>
            <span>#</span>
            <span>{aw.gymMode === 'omni_x1_pro' ? 'Магн.' : 'Кг'}</span>
            <span>Повт.</span>
            <span>✓</span>
          </div>
        )}

        {/* Sets (completed shown only when expanded; pending always shown) */}
        {(isCompletedExpanded || pendingEntries.length > 0) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {isCompletedExpanded && completedEntries.map(renderSetEntry)}
            {pendingEntries.map(renderSetEntry)}
          </div>
        )}

        {/* Footer actions: +Set, Fast Replacement, 1-tap Superset link/unlink */}
        <div className="row-gap" style={{ flexWrap: 'wrap', gap: 7, paddingTop: 2 }}>
          <button
            className="btn btn-tonal btn-sm"
            onClick={() => addSetToExercise(item.rowId)}
          >
            <Plus size={15} /> Подход
          </button>

          <button
            className="btn btn-tonal btn-sm"
            onClick={() => setSwapRowId(item.rowId)}
          >
            <RefreshCw size={14} /> Замена
          </button>

          {!insideSuperset && (
            <button
              className="btn btn-tonal btn-sm"
              onClick={() => startRestTimer(item.restSeconds, `Отдых · ${ex.nameRu}`)}
            >
              <Timer size={14} /> {item.restSeconds}с
            </button>
          )}

          {nextItem && (
            <button
              className={`btn btn-sm ${linkedWithNext ? 'btn-outline' : 'btn-tonal'}`}
              style={{ marginLeft: 'auto' }}
              onClick={() => toggleSupersetWithNext(index)}
            >
              {linkedWithNext ? (
                <>
                  <Unlink size={14} /> Разделить
                </>
              ) : (
                <>
                  <Link2 size={14} /> Суперсет
                </>
              )}
            </button>
          )}

          {!nextItem && item.supersetGroup && (
            <button
              className="btn btn-outline btn-sm"
              style={{ marginLeft: 'auto' }}
              onClick={() => unlinkSuperset(item.rowId)}
            >
              <Unlink size={14} /> Разделить
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="active-workout-overlay">
      {/* Pinned Top Header + Live Rest Timer (always visible while scrolling) */}
      <div className="active-sticky-top">
        <div className="active-header">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="row-gap" style={{ gap: 6, flexWrap: 'wrap' }}>
              <span className="badge badge-coral tabular">{elapsedLabel}</span>
              <span className="badge badge-mint tabular">
                {totalCompletedSets}/{totalPlannedSets} подх.
              </span>
              {aw.restTimerEndAt && (
                <span className="badge badge-coral tabular" style={{ fontWeight: 800 }}>
                  <Timer size={13} /> {restClockLabel}
                </span>
              )}
              {wakeLocked && (
                <span className="label-xs" title="Экран не гаснет во время тренировки">
                  <Sun size={13} style={{ verticalAlign: 'middle' }} /> On
                </span>
              )}
            </div>
            <div
              style={{
                fontWeight: 800,
                fontSize: 'var(--fs-card-title)',
                marginTop: 4,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {aw.title}
            </div>
          </div>

          <div className="row-gap" style={{ gap: 6, flexShrink: 0 }}>
            <button
              className="btn btn-mint btn-sm"
              onClick={() => {
                if (
                  totalCompletedSets === 0 &&
                  !window.confirm('Пока нет отмеченных подходов. Всё равно завершить?')
                ) {
                  return
                }
                finishActiveWorkout()
                onFinished()
              }}
            >
              Финиш
            </button>
            <button className="btn-icon" onClick={onMinimize} aria-label="Свернуть">
              <ChevronDown size={18} />
            </button>
          </div>
        </div>

        {/* Live Rest Timer Banner — pinned right below header */}
        {aw.restTimerEndAt && (
          <div className="rest-banner">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="row-between" style={{ alignItems: 'baseline' }}>
                <span
                  className="label-xs"
                  style={{
                    fontWeight: 700,
                    color: 'var(--accent-coral-text)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {aw.restTimerLabel}
                </span>
                <span className="rest-countdown-big tabular">{restClockLabel}</span>
              </div>
              <div className="rest-progress-track">
                <div className="rest-progress-fill" style={{ width: `${restProgressPct}%` }} />
              </div>
            </div>

            <div className="row-gap" style={{ gap: 5, flexShrink: 0 }}>
              <button className="btn btn-tonal btn-sm" style={{ padding: '6px 9px' }} onClick={() => adjustRestTimer(-15)}>
                -15
              </button>
              <button className="btn btn-tonal btn-sm" style={{ padding: '6px 9px' }} onClick={() => adjustRestTimer(15)}>
                +15
              </button>
              <button className="btn-icon" style={{ width: 38, height: 38 }} onClick={clearRestTimer} aria-label="Пропустить отдых">
                <X size={18} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Scrollable Workout Content */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          WebkitOverflowScrolling: 'touch',
          padding: '12px 14px calc(env(safe-area-inset-bottom, 16px) + 40px)',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {/* Live Mode Switcher (Omni X1 ↔ Зал) */}
        <div className="segmented">
          <button
            className={`seg-option ${aw.gymMode === 'omni_x1_pro' ? 'active-omni' : ''}`}
            onClick={() => {
              unlockAudioForIos()
              switchActiveMode('omni_x1_pro')
            }}
          >
            Omni X1 (магн.)
          </button>
          <button
            className={`seg-option ${aw.gymMode === 'free_weights' ? 'active-gym' : ''}`}
            onClick={() => {
              unlockAudioForIos()
              switchActiveMode('free_weights')
            }}
          >
            Зал (кг)
          </button>
        </div>

        {/* Coach Overview collapsible card */}
        {aw.coachOverview && (
          <div className="card-subtle" style={{ padding: '11px 13px' }}>
            <button
              className="row-between"
              style={{ width: '100%' }}
              onClick={() => setShowOverview((v) => !v)}
            >
              <span className="row-gap label-xs" style={{ fontWeight: 700, color: 'var(--accent-amber-text)' }}>
                <Info size={16} /> Правила тренировки
              </span>
              {showOverview ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
            </button>
            {showOverview && <p className="body-sm">{aw.coachOverview}</p>}
          </div>
        )}

        {/* Exercises & Grouped Supersets/Trisets */}
        {blocks.map((block) => {
          if (block.type === 'solo') {
            return renderExerciseCard(block.item, block.index, false)
          }

          const maxRest = Math.max(...block.items.map((x) => x.item.restSeconds))
          const groupTitle =
            block.items.length >= 3 ? `ТРИСЕТ ${block.tag}` : `СУПЕРСЕТ ${block.tag}`

          return (
            <div key={block.groupId} className="card" style={{ padding: 12, gap: 10 }}>
              <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
                <div className="row-gap" style={{ gap: 6 }}>
                  <Link2 size={16} style={{ color: 'var(--accent-coral-text)' }} />
                  <span
                    style={{
                      fontWeight: 800,
                      fontSize: 'var(--fs-eyebrow)',
                      color: 'var(--accent-coral-text)',
                      letterSpacing: '0.04em',
                    }}
                  >
                    {groupTitle}
                  </span>
                </div>
                <button
                  className="btn btn-tonal btn-sm"
                  onClick={() =>
                    startRestTimer(
                      maxRest,
                      `Отдых после ${block.items.length >= 3 ? 'трисета' : 'суперсета'} ${block.tag}`,
                    )
                  }
                >
                  <Timer size={15} /> Отдых {maxRest}с
                </button>
              </div>

              <div className="superset-group">
                {block.items.map((entry) =>
                  renderExerciseCard(entry.item, entry.index, true),
                )}
              </div>
            </div>
          )
        })}

        {/* Bottom Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 6 }}>
          <button
            className="btn btn-tonal btn-full"
            onClick={() => setShowAddPicker(true)}
          >
            <Plus size={16} /> Добавить упражнение
          </button>

          <button
            className="btn btn-danger-soft btn-full"
            onClick={() => {
              if (window.confirm('Отменить текущую тренировку без сохранения?')) {
                cancelActiveWorkout()
                onMinimize()
              }
            }}
          >
            Отменить тренировку
          </button>
        </div>
      </div>

      {/* Fast Exercise Replacement Sheet */}
      {swapRowId && (
        <ExerciseSwapSheet
          currentExercise={swapTargetEx}
          gymMode={aw.gymMode}
          preferredReplacements={settings.preferredReplacements}
          onSelect={(newExId) => {
            replaceActiveExercise(swapRowId, newExId)
            setSwapRowId(null)
          }}
          onClose={() => setSwapRowId(null)}
        />
      )}

      {/* Add Extra Exercise Sheet */}
      {showAddPicker && (
        <ExerciseSwapSheet
          gymMode={aw.gymMode}
          preferredReplacements={settings.preferredReplacements}
          title="Добавить в тренировку"
          onSelect={(newExId) => {
            addExerciseToActive(newExId)
            setShowAddPicker(false)
          }}
          onClose={() => setShowAddPicker(false)}
        />
      )}
    </div>
  )
}
