import { useMemo, useState } from 'react'
import {
  ArrowRight,
  ArrowLeftRight,
  Bike,
  CheckCircle2,
  Clock,
  Dumbbell,
  History,
  Link2,
  Moon,
  Play,
  TrendingUp,
  X,
} from 'lucide-react'
import {
  EXERCISES_BY_ID,
  PROGRAM_DAYS_BY_KEY,
} from '../data/svetaProgram'
import { RescheduleSheet } from './RescheduleSheet'
import { StravaMuscleMap } from './StravaMuscleMap'
import {
  analyzeProgressiveOverload,
  bikeRotationForWeek,
  calculateHrZones,
  computeSessionFocus,
  DOW_SHORT_RU,
  formatPreviousSetsSummary,
  formatRuDate,
  getOmniSetup,
  getPreviousSessionSets,
  isoDayOfWeek,
  modeBadge,
  modeUnit,
  MUSCLE_LABELS_RU,
  resolveBikeTemplateForSession,
  resolveSessionTitle,
  todayIso,
} from '../engine/trainingEngine'
import { useAppStore } from '../store/useAppStore'
import type { PlannedExerciseSlot, ScheduledSession, WorkoutMode } from '../types/models'

interface SessionPreviewSheetProps {
  session: ScheduledSession
  nextSession?: ScheduledSession | null
  onSelectSession?: (session: ScheduledSession) => void
  onClose: () => void
  onStartStrength: (session: ScheduledSession, mode: WorkoutMode) => void
  onOpenBike: (templateId?: string, scheduledSessionId?: string) => void
  onRequestSwap?: (session: ScheduledSession) => void
}

type PreviewBlock =
  | { type: 'solo'; order: number; slot: PlannedExerciseSlot }
  | { type: 'superset'; tag: string; items: { order: number; slot: PlannedExerciseSlot }[] }

function groupSlots(slots: PlannedExerciseSlot[]): PreviewBlock[] {
  const sorted = [...slots].sort((a, b) => a.orderIndex - b.orderIndex)
  const counts: Record<string, number> = {}
  for (const s of sorted) {
    if (s.supersetPair) counts[s.supersetPair] = (counts[s.supersetPair] ?? 0) + 1
  }
  const out: PreviewBlock[] = []
  let i = 0
  while (i < sorted.length) {
    const cur = sorted[i]
    if (cur.supersetPair && counts[cur.supersetPair] >= 2) {
      const tag = cur.supersetPair
      const items: { order: number; slot: PlannedExerciseSlot }[] = []
      while (i < sorted.length && sorted[i].supersetPair === tag) {
        items.push({ order: i + 1, slot: sorted[i] })
        i++
      }
      out.push({ type: 'superset', tag, items })
    } else {
      out.push({ type: 'solo', order: i + 1, slot: cur })
      i++
    }
  }
  return out
}

function formatRepsSummary(slot: PlannedExerciseSlot): string {
  const arr = slot.targetRepsPerSet
  const allSame = arr.every((v) => v === arr[0])
  if (allSame) {
    const maxPart = slot.targetRepsMax && slot.targetRepsMax > arr[0] ? `–${slot.targetRepsMax}` : ''
    return `${arr.length} × ${arr[0]}${maxPart}`
  }
  return `${arr.length} подх.: ${arr.join(' / ')}`
}

export function SessionPreviewSheet({
  session,
  nextSession,
  onSelectSession,
  onClose,
  onStartStrength,
  onOpenBike,
  onRequestSwap,
}: SessionPreviewSheetProps) {
  const settings = useAppStore((s) => s.settings)
  const workouts = useAppStore((s) => s.workouts)
  const loggedSets = useAppStore((s) => s.loggedSets)
  const exerciseNotes = useAppStore((s) => s.exerciseNotes)

  const [previewMode, setPreviewMode] = useState<WorkoutMode>(settings.defaultGymMode)
  const [showReschedule, setShowReschedule] = useState(false)

  const day = PROGRAM_DAYS_BY_KEY[session.dayKey]
  const today = todayIso()
  const isToday = session.date === today
  const isDone = session.status === 'done'
  const dow = DOW_SHORT_RU[isoDayOfWeek(session.date) - 1] ?? ''

  const blocks = useMemo(
    () => (day?.exercises ? groupSlots(day.exercises) : []),
    [day],
  )
  const totalSets = useMemo(
    () => (day?.exercises ?? []).reduce((acc, s) => acc + s.targetRepsPerSet.length, 0),
    [day],
  )
  const hrZones = useMemo(
    () => calculateHrZones(settings.age, settings.maxHrOverride),
    [settings.age, settings.maxHrOverride],
  )
  const z2 = hrZones.find((z) => z.zone === 2)!

  if (!day) return null

  const bikeTpl = resolveBikeTemplateForSession(session)
  const sessionTitle = resolveSessionTitle(session)
  const bikeCycleLabel = session.bikeCycleLabel ?? bikeRotationForWeek(session.weekNo).label
  const nextDay = nextSession ? PROGRAM_DAYS_BY_KEY[nextSession.dayKey] : undefined

  const renderSlot = (order: number, slot: PlannedExerciseSlot, insideSuperset: boolean) => {
    const exId = previewMode === 'omni_x1_pro' ? slot.omniExerciseId : slot.gymExerciseId
    const ex = EXERCISES_BY_ID[exId]
    if (!ex) return null

    const setup = previewMode === 'omni_x1_pro' ? getOmniSetup(ex) : null
    const prevSets = getPreviousSessionSets(ex.id, previewMode, workouts, loggedSets)
    const prevSummary = formatPreviousSetsSummary(prevSets, modeUnit(previewMode))
    const prog = analyzeProgressiveOverload({
      exercise: ex,
      gymMode: previewMode,
      targetRepsPerSet: slot.targetRepsPerSet,
      targetRepsMax: slot.targetRepsMax,
      targetRpe: slot.targetRpe,
      previousSets: prevSets,
    })

    const inner = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="row-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 6 }}>
          <div style={{ fontWeight: 700, fontSize: 'var(--fs-item-title)', lineHeight: 1.25, flex: 1, minWidth: 160 }}>
            {order}. {ex.nameRu}
          </div>
          <span className="badge badge-neutral">{MUSCLE_LABELS_RU[ex.muscleGroup]}</span>
        </div>

        <div className="row-gap" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span className="tabular" style={{ fontSize: 'var(--fs-sm)', fontWeight: 700 }}>
            {formatRepsSummary(slot)}
          </span>
          <span className="badge badge-neutral">отдых {slot.restSeconds}с</span>
          {slot.targetRpe && <span className="badge badge-neutral">RPE {slot.targetRpe}</span>}
        </div>

        {setup && (
          <div className="label-xs" style={{ color: 'var(--accent-coral-text)', fontWeight: 700 }}>
            Omni: {setup.attachmentLabel}
            {setup.anchor !== 'none' ? ` · ${setup.anchorLabel}` : ''}
            {setup.usesBench ? ' · Скамья' : ''}
            {setup.defaultMode === 'assisted' ? ' · Assisted' : ''}
          </div>
        )}

        {prevSummary && (
          <div className="prev-weight-banner tabular">
            <History size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>Прошлый раз: {prevSummary}</span>
          </div>
        )}

        {(() => {
          const savedNote = exerciseNotes[ex.id]
          if (!savedNote?.text.trim()) return null
          const iso = savedNote.updatedAt?.slice(0, 10) ?? ''
          const noteDate = iso.length >= 10 ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}` : ''
          return (
            <div className="diary-note-banner">
              <div className="label-xs" style={{ color: 'var(--accent-amber-text)', fontWeight: 800 }}>
                ✎ Моя заметка{noteDate ? ` · ${noteDate}` : ''}
              </div>
              <div className="diary-note-text">{savedNote.text}</div>
            </div>
          )
        })()}

        {(previewMode === 'omni_x1_pro' ? slot.omniCue || slot.coachCue : slot.coachCue) && (
          <div className="body-sm" style={{ color: 'var(--text-primary)' }}>
            {previewMode === 'omni_x1_pro' && slot.omniCue
              ? `${slot.coachCue ? `${slot.coachCue} ` : ''}${slot.omniCue}`
              : slot.coachCue}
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
    )

    if (insideSuperset) return inner

    return (
      <div key={slot.id} className="card-subtle">
        {inner}
      </div>
    )
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-body">
          {/* Header */}
          <div className="row-between" style={{ alignItems: 'flex-start' }}>
            <div className="row-gap" style={{ alignItems: 'flex-start', flex: 1 }}>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 13,
                  background:
                    day.sessionType === 'bike'
                      ? 'var(--accent-sky-soft)'
                      : day.sessionType === 'strength'
                        ? 'var(--accent-coral-soft)'
                        : 'var(--bg-interactive)',
                  color:
                    day.sessionType === 'bike'
                      ? 'var(--accent-sky-text)'
                      : day.sessionType === 'strength'
                        ? 'var(--accent-coral-text)'
                        : 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {day.sessionType === 'bike' ? (
                  <Bike size={21} />
                ) : day.sessionType === 'strength' ? (
                  <Dumbbell size={21} />
                ) : (
                  <Moon size={21} />
                )}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row-gap" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <span className="label-xs" style={{ fontWeight: 700 }}>
                    Нед {session.weekNo} · {dow} · {formatRuDate(session.date)}
                  </span>
                  {isToday && <span className="badge badge-coral">СЕГОДНЯ</span>}
                  {isDone && (
                    <span className="badge badge-mint">
                      <CheckCircle2 size={12} /> ГОТОВО
                    </span>
                  )}
                </div>
                <h2 style={{ fontSize: 'var(--fs-section)', fontWeight: 800, marginTop: 3 }}>
                  {sessionTitle}
                </h2>
                <p className="body-sm" style={{ marginTop: 2 }}>
                  {day.sessionType === 'strength'
                    ? `${day.exercises?.length ?? 0} упр. · ${totalSets} подх. · ${day.subtitle}`
                    : day.sessionType === 'bike' && bikeTpl
                      ? `${bikeCycleLabel} · ${bikeTpl.subtitle}`
                      : day.subtitle}
                </p>
              </div>
            </div>
            <button className="btn-icon" onClick={onClose} aria-label="Закрыть">
              <X size={18} />
            </button>
          </div>

          {/* ─── STRENGTH PREVIEW ─── */}
          {day.sessionType === 'strength' && (
            <>
              {day.exercises && day.exercises.length > 0 && (
                <StravaMuscleMap
                  mode="focus"
                  focusMap={computeSessionFocus(
                    day.exercises.map((s) => ({
                      exerciseId: previewMode === 'omni_x1_pro' ? s.omniExerciseId : s.gymExerciseId,
                      sets: s.targetRepsPerSet.length,
                    })),
                  )}
                  compact
                />
              )}
              <div className="segmented">
                <button
                  className={`seg-option ${previewMode === 'omni_x1_pro' ? 'active-omni' : ''}`}
                  onClick={() => setPreviewMode('omni_x1_pro')}
                >
                  Omni X1 (магн.)
                </button>
                <button
                  className={`seg-option ${previewMode === 'free_weights' ? 'active-gym' : ''}`}
                  onClick={() => setPreviewMode('free_weights')}
                >
                  Зал (кг)
                </button>
              </div>

              {day.coachOverview && (
                <div
                  className="card-subtle"
                  style={{ borderLeft: '3px solid var(--accent-amber)', paddingLeft: 12 }}
                >
                  <span className="eyebrow" style={{ color: 'var(--accent-amber-text)' }}>
                    Правила тренировки
                  </span>
                  <p className="body-sm" style={{ color: 'var(--text-primary)' }}>
                    {day.coachOverview}
                  </p>
                </div>
              )}

              {blocks.map((block) => {
                if (block.type === 'solo') {
                  return renderSlot(block.order, block.slot, false)
                }
                const label = block.items.length >= 3 ? `ТРИСЕТ ${block.tag}` : `СУПЕРСЕТ ${block.tag}`
                return (
                  <div key={`ss-${block.tag}`} className="card-subtle">
                    <div className="row-gap" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <Link2 size={15} style={{ color: 'var(--accent-coral-text)', flexShrink: 0 }} />
                      <span
                        style={{
                          fontSize: 'var(--fs-eyebrow)',
                          fontWeight: 800,
                          color: 'var(--accent-coral-text)',
                          letterSpacing: '0.04em',
                        }}
                      >
                        {label}
                      </span>
                      <span className="label-xs">· без отдыха внутри, таймер после круга</span>
                    </div>
                    <div className="superset-group">
                      {block.items.map((it, idx) => (
                        <div key={it.slot.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {idx > 0 && <div className="divider" />}
                          {renderSlot(it.order, it.slot, true)}
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}

              <div className="row-gap" style={{ paddingTop: 4, flexWrap: 'wrap' }}>
                <button
                  className={`btn ${previewMode === 'omni_x1_pro' ? 'btn-primary' : 'btn-sky'}`}
                  style={{ flex: '1 1 180px' }}
                  onClick={() => onStartStrength(session, previewMode)}
                >
                  <Play size={17} />
                  {isDone ? `Повторить (${modeBadge(previewMode)})` : `Начать (${modeBadge(previewMode)})`}
                </button>
                {!isDone && (
                  <button
                    className="btn btn-outline"
                    style={{ flex: '0 1 auto' }}
                    onClick={() => {
                      if (onRequestSwap) {
                        onClose()
                        onRequestSwap(session)
                      } else {
                        setShowReschedule(true)
                      }
                    }}
                  >
                    <ArrowLeftRight size={17} />
                    Перенести
                  </button>
                )}
              </div>
            </>
          )}

          {/* ─── CONCEPT2 BIKEERG PREVIEW ─── */}
          {day.sessionType === 'bike' && bikeTpl && (
            <>
              <div className="card-subtle">
                <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <span className="badge badge-sky">{bikeTpl.zoneLabel}</span>
                  <span className="row-gap label-xs tabular" style={{ gap: 4, fontWeight: 700 }}>
                    <Clock size={14} /> {bikeTpl.durationMin} мин
                  </span>
                </div>
                <div className="grid-3" style={{ marginTop: 4 }}>
                  <div>
                    <div className="label-xs">Пульс Z2</div>
                    <div className="tabular" style={{ fontWeight: 800, fontSize: 'var(--fs-sm)', color: 'var(--accent-mint-text)' }}>
                      {z2.minBpm}–{z2.maxBpm}
                    </div>
                  </div>
                  <div>
                    <div className="label-xs">Damper</div>
                    <div className="tabular" style={{ fontWeight: 800, fontSize: 'var(--fs-sm)' }}>
                      {bikeTpl.damperRange}
                    </div>
                  </div>
                  <div>
                    <div className="label-xs">Каденс</div>
                    <div className="tabular" style={{ fontWeight: 800, fontSize: 'var(--fs-sm)' }}>
                      {bikeTpl.rpmRange}
                    </div>
                  </div>
                </div>
                <p className="body-sm">{bikeTpl.benefits}</p>
              </div>

              <div className="card-subtle">
                <span className="eyebrow eyebrow-sky">Структура заезда</span>
                {bikeTpl.phases.map((p, idx) => (
                  <div key={idx} className="row-between" style={{ alignItems: 'flex-start', paddingTop: 4 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 'var(--fs-sm)' }}>
                        {p.label} · {p.minutes} мин
                      </div>
                      <div className="label-xs">{p.cue}</div>
                    </div>
                    <span className="badge badge-sky">Z{p.zone}</span>
                  </div>
                ))}
              </div>

              <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                <button
                  className="btn btn-sky"
                  style={{ flex: '1 1 180px' }}
                  onClick={() => {
                    onClose()
                    onOpenBike(bikeTpl.id, session.id)
                  }}
                >
                  <Bike size={18} />
                  {isDone ? 'Открыть Concept2' : 'Запустить / Записать'}
                </button>
                {!isDone && (
                  <button
                    className="btn btn-outline"
                    style={{ flex: '0 1 auto' }}
                    onClick={() => {
                      if (onRequestSwap) {
                        onClose()
                        onRequestSwap(session)
                      } else {
                        setShowReschedule(true)
                      }
                    }}
                  >
                    <ArrowLeftRight size={17} />
                    Перенести
                  </button>
                )}
              </div>
            </>
          )}

          {/* ─── REST DAY PREVIEW ─── */}
          {day.sessionType === 'rest' && (
            <div className="card-subtle">
              <div style={{ fontWeight: 700, fontSize: 'var(--fs-card-title)' }}>
                Полное восстановление
              </div>
              <p className="body-sm">
                Заслуженный выходной после 6 тренировочных дней (4 силовые + 2 Concept2 BikeErg). Мышцы и связки восстанавливаются именно сейчас: прогулка 8–10 тыс. шагов, сон 8 ч, мягкая растяжка бёдер и плеч.
              </p>
              <button
                className="btn btn-outline btn-sm btn-full"
                style={{ marginTop: 4 }}
                onClick={() => {
                  if (onRequestSwap) {
                    onClose()
                    onRequestSwap(session)
                  } else {
                    setShowReschedule(true)
                  }
                }}
              >
                <ArrowLeftRight size={16} /> Поменять выходной с другим днём
              </button>
            </div>
          )}

          {/* Next Upcoming Workout Jumper */}
          {nextSession && nextDay && onSelectSession && (
            <button
              className="card-subtle clickable"
              style={{ textAlign: 'left', width: '100%' }}
              onClick={() => onSelectSession(nextSession)}
            >
              <div className="row-between">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="eyebrow">
                    Следующая · {DOW_SHORT_RU[isoDayOfWeek(nextSession.date) - 1]} ·{' '}
                    {formatRuDate(nextSession.date)}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 'var(--fs-item-title)', marginTop: 2 }}>
                    {resolveSessionTitle(nextSession)}
                  </div>
                </div>
                <ArrowRight size={20} style={{ color: 'var(--accent-coral-text)', flexShrink: 0 }} />
              </div>
            </button>
          )}
        </div>
      </div>

      {showReschedule && (
        <RescheduleSheet
          session={session}
          onClose={() => {
            setShowReschedule(false)
            onClose()
          }}
        />
      )}
    </div>
  )
}
