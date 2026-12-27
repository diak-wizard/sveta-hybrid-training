import { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  Bike,
  Check,
  CheckCircle2,
  ChevronRight,
  Dumbbell,
  Flame,
  Moon,
  Play,
  Sun,
} from 'lucide-react'
import {
  EXERCISES_BY_ID,
  PROGRAM_DAYS_BY_KEY,
} from '../data/svetaProgram'
import { RescheduleSheet } from '../components/RescheduleSheet'
import { SessionPreviewSheet } from '../components/SessionPreviewSheet'
import {
  addDaysIso,
  bikeRotationForWeek,
  calculateHrZones,
  DOW_SHORT_RU,
  formatRuDate,
  isoDayOfWeek,
  modeBadge,
  modeUnit,
  resolveBikeTemplateForSession,
  resolveSessionTitle,
  todayIso,
  weekStartMonday,
} from '../engine/trainingEngine'
import { useAppStore } from '../store/useAppStore'
import type { ScheduledSession, WorkoutMode } from '../types/models'

interface TodayScreenProps {
  onOpenActiveWorkout: () => void
  onOpenBike: (templateId?: string, scheduledSessionId?: string) => void
  onGoCalendar: () => void
}

export function TodayScreen({
  onOpenActiveWorkout,
  onOpenBike,
  onGoCalendar,
}: TodayScreenProps) {
  const settings = useAppStore((s) => s.settings)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const scheduled = useAppStore((s) => s.scheduledSessions)
  const workouts = useAppStore((s) => s.workouts)
  const bikeSessions = useAppStore((s) => s.bikeSessions)
  const activeWorkout = useAppStore((s) => s.activeWorkout)
  const startScheduledStrength = useAppStore((s) => s.startScheduledStrength)

  const today = todayIso()
  const monday = useMemo(() => weekStartMonday(today), [today])
  const todayDowIdx = isoDayOfWeek(today) - 1

  const [todayMode, setTodayMode] = useState<WorkoutMode>(settings.defaultGymMode)
  const [previewSession, setPreviewSession] = useState<ScheduledSession | null>(null)
  const [rescheduleTarget, setRescheduleTarget] = useState<ScheduledSession | null>(null)

  const hrZones = useMemo(
    () => calculateHrZones(settings.age, settings.maxHrOverride),
    [settings.age, settings.maxHrOverride],
  )
  const z2 = hrZones.find((z) => z.zone === 2)!

  const todaySessions = useMemo(
    () =>
      scheduled
        .filter((s) => s.date === today)
        .sort(
          (a, b) =>
            (PROGRAM_DAYS_BY_KEY[a.dayKey]?.slot ?? 1) -
            (PROGRAM_DAYS_BY_KEY[b.dayKey]?.slot ?? 1),
        ),
    [scheduled, today],
  )

  const upcomingSessions = useMemo(
    () =>
      scheduled
        .filter((s) => {
          const d = PROGRAM_DAYS_BY_KEY[s.dayKey]
          return s.date > today && d && d.sessionType !== 'rest'
        })
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) ||
            (PROGRAM_DAYS_BY_KEY[a.dayKey]?.slot ?? 1) -
              (PROGRAM_DAYS_BY_KEY[b.dayKey]?.slot ?? 1),
        )
        .slice(0, 3),
    [scheduled, today],
  )

  // Weekly stats (Mon..Sun of current week)
  const weekEnd = addDaysIso(monday, 6)
  const weekStrengthDone = useMemo(
    () =>
      workouts.filter((w) => {
        const d = w.startedAt.slice(0, 10)
        return d >= monday && d <= weekEnd
      }).length,
    [workouts, monday, weekEnd],
  )
  const weekBikeMin = useMemo(
    () =>
      bikeSessions
        .filter((b) => b.date >= monday && b.date <= weekEnd)
        .reduce((sum, b) => sum + b.durationMin, 0),
    [bikeSessions, monday, weekEnd],
  )

  const weekStrip = useMemo(() => {
    return DOW_SHORT_RU.map((label, idx) => {
      const date = addDaysIso(monday, idx)
      const daySessions = scheduled.filter((s) => s.date === date)
      const primarySession =
        daySessions.find((s) => PROGRAM_DAYS_BY_KEY[s.dayKey]?.sessionType !== 'rest') ??
        daySessions[0]
      const hasDoneStrength =
        workouts.some((w) => w.startedAt.slice(0, 10) === date) ||
        daySessions.some(
          (s) => s.status === 'done' && PROGRAM_DAYS_BY_KEY[s.dayKey]?.sessionType === 'strength',
        )
      const hasDoneBike =
        bikeSessions.some((b) => b.date === date) ||
        daySessions.some(
          (s) => s.status === 'done' && PROGRAM_DAYS_BY_KEY[s.dayKey]?.sessionType === 'bike',
        )

      let stateClass = ''
      if (hasDoneStrength && hasDoneBike) stateClass = 'done-both'
      else if (hasDoneStrength) stateClass = 'done-strength'
      else if (hasDoneBike) stateClass = 'done-bike'
      else if (primarySession) {
        const st = PROGRAM_DAYS_BY_KEY[primarySession.dayKey]?.sessionType
        if (st === 'strength') stateClass = 'planned-strength'
        else if (st === 'bike') stateClass = 'planned-bike'
      }

      return {
        label,
        date,
        primarySession,
        hasDone: hasDoneStrength || hasDoneBike,
        stateClass,
      }
    })
  }, [monday, scheduled, workouts, bikeSessions])

  const nextPreviewPair = useMemo(() => {
    if (!previewSession) return null
    return (
      scheduled
        .filter((s) => {
          const d = PROGRAM_DAYS_BY_KEY[s.dayKey]
          return s.date > previewSession.date && d && d.sessionType !== 'rest'
        })
        .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null
    )
  }, [previewSession, scheduled])

  return (
    <div className="page-scroll">
      {/* Header */}
      <div className="page-header">
        <div>
          <div className="eyebrow">
            Сегодня · {DOW_SHORT_RU[todayDowIdx]}, {formatRuDate(today)}
          </div>
          <h1 className="page-title">Sveta Hybrid</h1>
        </div>
        <button
          className="btn-icon"
          onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
          aria-label="Сменить тему"
          title="Тёмная / Светлая тема"
        >
          {settings.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>

      {/* Resume Active Workout Banner */}
      {activeWorkout.isActive && (
        <button
          className="card clickable"
          style={{
            background: 'var(--accent-coral-soft)',
            borderColor: 'var(--accent-coral)',
            textAlign: 'left',
          }}
          onClick={onOpenActiveWorkout}
        >
          <div className="row-between">
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="eyebrow">ИДЁТ ТРЕНИРОВКА · {modeBadge(activeWorkout.gymMode)}</div>
              <div style={{ fontWeight: 800, fontSize: 'var(--fs-card-title)', marginTop: 3 }}>
                {activeWorkout.title}
              </div>
              <div className="body-sm" style={{ marginTop: 3 }}>
                Выполнено подходов:{' '}
                {activeWorkout.exercises.reduce(
                  (acc, e) => acc + e.sets.filter((s) => s.completed && !s.isWarmup).length,
                  0,
                )}{' '}
                · Вернуться
              </div>
            </div>
            <Play size={22} style={{ color: 'var(--accent-coral-text)', flexShrink: 0 }} />
          </div>
        </button>
      )}

      {/* Weekly Rhythm Hero */}
      <div className="card">
        <div className="row-between">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="row-gap" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span className="section-title">Неделя · 6 дней</span>
              <span className="badge badge-coral">
                <Flame size={13} /> {weekStrengthDone}/4 сил.
              </span>
            </div>
            <div className="body-sm" style={{ marginTop: 4 }}>
              Concept2 Z2: <strong className="tabular">{weekBikeMin}</strong> /{' '}
              {settings.weeklyBikeGoalMin} мин · пульс Z2{' '}
              <span className="tabular" style={{ color: 'var(--accent-mint-text)', fontWeight: 700 }}>
                {z2.minBpm}–{z2.maxBpm}
              </span>
            </div>
          </div>
        </div>

        {/* Interactive 7-day strip: tap any day -> preview! */}
        <div className="week-strip">
          {weekStrip.map((item, idx) => (
            <button
              key={item.date}
              className="week-day-pill"
              onClick={() => item.primarySession && setPreviewSession(item.primarySession)}
            >
              <span
                className="label-xs"
                style={{
                  fontWeight: idx === todayDowIdx ? 800 : 700,
                  color: idx === todayDowIdx ? 'var(--accent-coral-text)' : 'var(--text-secondary)',
                }}
              >
                {item.label}
              </span>
              <span
                className={`week-day-dot ${item.stateClass} ${idx === todayDowIdx ? 'today' : ''}`}
              >
                {item.hasDone ? (
                  <Check size={15} strokeWidth={3} />
                ) : !item.primarySession ||
                  PROGRAM_DAYS_BY_KEY[item.primarySession.dayKey]?.sessionType === 'rest' ? (
                  '–'
                ) : PROGRAM_DAYS_BY_KEY[item.primarySession.dayKey]?.sessionType === 'bike' ? (
                  <Bike size={15} />
                ) : (
                  <Dumbbell size={15} />
                )}
              </span>
            </button>
          ))}
        </div>
        <div className="label-xs" style={{ textAlign: 'center' }}>
          Нажми на любой день недели, чтобы открыть превью или перенести
        </div>
      </div>

      {/* Empty today fallback (e.g. if user combined today's workout onto another day) */}
      {todaySessions.length === 0 && (
        <div className="card">
          <div className="row-between">
            <div style={{ minWidth: 0, flex: 1 }}>
              <span className="eyebrow eyebrow-mint">Сегодня свободно</span>
              <h2 className="section-title" style={{ marginTop: 2 }}>
                День без тренировок (перенесено)
              </h2>
            </div>
            <Moon size={22} style={{ color: 'var(--accent-mint-text)', flexShrink: 0 }} />
          </div>
          <p className="body-sm">
            Запланированная тренировка перенесена на другой день. Отдыхай, восстанавливайся или загляни в календарь.
          </p>
          <button className="btn btn-outline btn-sm" onClick={onGoCalendar}>
            Открыть календарь
          </button>
        </div>
      )}

      {/* Today's Planned Session(s) */}
      {todaySessions.map((session) => {
        const day = PROGRAM_DAYS_BY_KEY[session.dayKey]
        if (!day) return null

        if (day.sessionType === 'rest') {
          return (
            <div key={session.id} className="card">
              <div className="row-between">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <span className="eyebrow eyebrow-mint">Выходной · Отдых</span>
                  <h2 className="section-title" style={{ marginTop: 2 }}>
                    {day.title}
                  </h2>
                </div>
                <Moon size={22} style={{ color: 'var(--accent-mint-text)', flexShrink: 0 }} />
              </div>
              <p className="body-sm">{day.subtitle}</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  className="btn btn-primary btn-full"
                  onClick={() => setRescheduleTarget(session)}
                >
                  <ArrowLeftRight size={17} /> Взять тренировку на сегодня
                </button>
                <button
                  className="btn btn-tonal btn-sm btn-full"
                  onClick={() => onOpenBike('bike-recovery-30')}
                >
                  <Bike size={16} /> Лёгкий заезд на Concept2
                </button>
              </div>
            </div>
          )
        }

        if (day.sessionType === 'bike') {
          const bikeTpl = resolveBikeTemplateForSession(session)
          const bikeTitle = resolveSessionTitle(session)
          const rotLabel = session.bikeCycleLabel ?? bikeRotationForWeek(session.weekNo).label
          return (
            <div key={session.id} className="card">
              <button
                className="row-between clickable"
                style={{ width: '100%', textAlign: 'left' }}
                onClick={() => setPreviewSession(session)}
              >
                <div className="row-gap" style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 12,
                      background: 'var(--accent-sky-soft)',
                      color: 'var(--accent-sky-text)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Bike size={21} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span className="eyebrow eyebrow-sky">
                      {rotLabel}
                      {session.status === 'skipped' ? ' · ПРОПУЩЕНО' : ''}
                    </span>
                    <div style={{ fontWeight: 800, fontSize: 'var(--fs-card-title)', lineHeight: 1.25 }}>
                      {bikeTitle}
                    </div>
                  </div>
                </div>
                {session.status === 'done' ? (
                  <CheckCircle2 size={22} style={{ color: 'var(--accent-mint-text)', flexShrink: 0 }} />
                ) : (
                  <ChevronRight size={20} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                )}
              </button>

              {bikeTpl && (
                <div className="row-gap" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <span className="badge badge-mint">Z2: {z2.minBpm}–{z2.maxBpm} уд/м</span>
                  <span className="badge badge-sky">Damper {bikeTpl.damperRange}</span>
                  <span className="badge badge-neutral">{bikeTpl.rpmRange}</span>
                </div>
              )}

              <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                <button
                  className="btn btn-sky"
                  style={{ flex: '1 1 190px' }}
                  onClick={() => onOpenBike(bikeTpl?.id ?? day.bikeTemplateId, session.id)}
                >
                  <Bike size={18} />
                  {session.status === 'done' ? 'Заезд записан · открыть' : 'Начать / Записать'}
                </button>
                {session.status !== 'done' && (
                  <button
                    className="btn btn-outline"
                    style={{ flex: '0 1 auto' }}
                    onClick={() => setRescheduleTarget(session)}
                    title="Перенести на другой день"
                  >
                    <ArrowLeftRight size={17} /> Перенести
                  </button>
                )}
              </div>
            </div>
          )
        }

        // Strength session card
        const slots = day.exercises ?? []
        return (
          <div key={session.id} className="card">
            <button
              className="row-between clickable"
              style={{ width: '100%', textAlign: 'left' }}
              onClick={() => setPreviewSession(session)}
            >
              <div className="row-gap" style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 12,
                    background: 'var(--accent-coral-soft)',
                    color: 'var(--accent-coral-text)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Dumbbell size={21} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <span className="eyebrow">
                    Силовая по плану{session.status === 'skipped' ? ' · ПРОПУЩЕНО' : ''}
                  </span>
                  <div style={{ fontWeight: 800, fontSize: 'var(--fs-section)', lineHeight: 1.22 }}>
                    {day.title}
                  </div>
                </div>
              </div>
              {session.status === 'done' ? (
                <CheckCircle2 size={22} style={{ color: 'var(--accent-mint-text)', flexShrink: 0 }} />
              ) : (
                <ChevronRight size={20} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              )}
            </button>

            <div className="segmented">
              <button
                className={`seg-option ${todayMode === 'omni_x1_pro' ? 'active-omni' : ''}`}
                onClick={() => setTodayMode('omni_x1_pro')}
              >
                Omni X1 ({modeUnit('omni_x1_pro')})
              </button>
              <button
                className={`seg-option ${todayMode === 'free_weights' ? 'active-gym' : ''}`}
                onClick={() => setTodayMode('free_weights')}
              >
                Зал ({modeUnit('free_weights')})
              </button>
            </div>

            <button
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                textAlign: 'left',
                width: '100%',
              }}
              onClick={() => setPreviewSession(session)}
            >
              {slots.slice(0, 5).map((slot) => {
                const exId = todayMode === 'omni_x1_pro' ? slot.omniExerciseId : slot.gymExerciseId
                const ex = EXERCISES_BY_ID[exId]
                const ssTag = slot.supersetPair ? `[SS ${slot.supersetPair}] ` : ''
                return (
                  <div key={slot.id} className="body-sm clamp-2">
                    • {ssTag}
                    {ex?.nameRu ?? exId} — {slot.targetRepsPerSet.length}×{slot.targetRepsPerSet[0]}
                  </div>
                )
              })}
              <div
                className="label-xs"
                style={{ color: 'var(--accent-coral-text)', fontWeight: 700, marginTop: 2 }}
              >
                {slots.length > 5
                  ? `+ ещё ${slots.length - 5} упр. · открыть полное превью →`
                  : 'Открыть превью с насадками Omni и техникой →'}
              </div>
            </button>

            <div className="row-gap">
              <button
                className={`btn ${todayMode === 'omni_x1_pro' ? 'btn-primary' : 'btn-sky'}`}
                style={{ flex: 1 }}
                onClick={() => {
                  startScheduledStrength(session, todayMode)
                  onOpenActiveWorkout()
                }}
              >
                <Play size={18} />
                Начать ({modeBadge(todayMode)})
              </button>
              {session.status !== 'done' && (
                <button
                  className="btn btn-outline"
                  onClick={() => setRescheduleTarget(session)}
                  title="Перенести на другой день"
                >
                  <ArrowLeftRight size={18} />
                </button>
              )}
            </div>
          </div>
        )
      })}

      {/* Upcoming Workouts Card (tap any title -> full preview!) */}
      {upcomingSessions.length > 0 && (
        <div className="card">
          <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
            <h2 className="section-title">Ближайшие по плану</h2>
            <button
              className="label-xs"
              style={{ color: 'var(--accent-coral-text)', fontWeight: 700 }}
              onClick={onGoCalendar}
            >
              Весь календарь →
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {upcomingSessions.map((sess) => {
              const d = PROGRAM_DAYS_BY_KEY[sess.dayKey]
              if (!d) return null
              const dow = DOW_SHORT_RU[isoDayOfWeek(sess.date) - 1] ?? ''
              return (
                <button
                  key={sess.id}
                  className="card-subtle clickable"
                  style={{ width: '100%', textAlign: 'left', padding: '12px 13px' }}
                  onClick={() => setPreviewSession(sess)}
                >
                  <div className="row-between">
                    <div className="row-gap" style={{ flex: 1, minWidth: 0 }}>
                      {d.sessionType === 'bike' ? (
                        <Bike size={19} style={{ color: 'var(--accent-sky-text)', flexShrink: 0 }} />
                      ) : (
                        <Dumbbell size={19} style={{ color: 'var(--accent-coral-text)', flexShrink: 0 }} />
                      )}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="label-xs">
                          {dow} · {formatRuDate(sess.date)}
                        </div>
                        <div
                          className="clamp-2"
                          style={{
                            fontWeight: 700,
                            fontSize: 'var(--fs-item-title)',
                            lineHeight: 1.25,
                            marginTop: 2,
                          }}
                        >
                          {resolveSessionTitle(sess)}
                        </div>
                      </div>
                    </div>
                    <ChevronRight size={18} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {previewSession && (
        <SessionPreviewSheet
          session={previewSession}
          nextSession={nextPreviewPair}
          onSelectSession={(s) => setPreviewSession(s)}
          onClose={() => setPreviewSession(null)}
          onStartStrength={(sess, mode) => {
            setPreviewSession(null)
            startScheduledStrength(sess, mode)
            onOpenActiveWorkout()
          }}
          onOpenBike={(tplId, schedId) => {
            setPreviewSession(null)
            onOpenBike(tplId, schedId)
          }}
          onRequestSwap={(sess) => setRescheduleTarget(sess)}
        />
      )}

      {rescheduleTarget && (
        <RescheduleSheet
          session={rescheduleTarget}
          onClose={() => setRescheduleTarget(null)}
        />
      )}
    </div>
  )
}
