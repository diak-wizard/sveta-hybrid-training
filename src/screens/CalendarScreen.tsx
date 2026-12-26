import { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  Bike,
  CheckCircle2,
  Dumbbell,
  Moon,
  Play,
  RotateCcw,
} from 'lucide-react'
import { BIKE_TEMPLATES_BY_ID, PROGRAM_DAYS_BY_KEY } from '../data/svetaProgram'
import { SessionPreviewSheet } from '../components/SessionPreviewSheet'
import {
  DOW_SHORT_RU,
  formatRuDate,
  isoDayOfWeek,
  todayIso,
} from '../engine/trainingEngine'
import { useAppStore } from '../store/useAppStore'
import type { ScheduledSession } from '../types/models'

interface CalendarScreenProps {
  onOpenActiveWorkout: () => void
  onOpenBike: (templateId?: string, scheduledSessionId?: string) => void
}

export function CalendarScreen({
  onOpenActiveWorkout,
  onOpenBike,
}: CalendarScreenProps) {
  const scheduled = useAppStore((s) => s.scheduledSessions)
  const settings = useAppStore((s) => s.settings)
  const swapScheduledDates = useAppStore((s) => s.swapScheduledDates)
  const startScheduledStrength = useAppStore((s) => s.startScheduledStrength)
  const resetScheduleFromToday = useAppStore((s) => s.resetScheduleFromToday)

  const today = todayIso()

  const initialWeek = useMemo(() => {
    const found = scheduled.find((s) => s.date === today)
    return found?.weekNo ?? 1
  }, [scheduled, today])

  const [selectedWeek, setSelectedWeek] = useState(initialWeek)
  const [swapPending, setSwapPending] = useState<ScheduledSession | null>(null)
  const [previewSession, setPreviewSession] = useState<ScheduledSession | null>(null)

  const weekSessions = useMemo(
    () =>
      scheduled
        .filter((s) => s.weekNo === selectedWeek)
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) ||
            (PROGRAM_DAYS_BY_KEY[a.dayKey]?.slot ?? 1) -
              (PROGRAM_DAYS_BY_KEY[b.dayKey]?.slot ?? 1),
        ),
    [scheduled, selectedWeek],
  )

  const totalWeeks = useMemo(
    () => Math.max(1, ...scheduled.map((s) => s.weekNo)),
    [scheduled],
  )

  const nextPreviewSession = useMemo(() => {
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
      <div className="page-header">
        <div>
          <span className="eyebrow">6 дней в неделю · Omni & Зал + BikeErg</span>
          <h1 className="page-title">План и календарь</h1>
        </div>
        <button
          className="btn-icon"
          onClick={() => {
            if (window.confirm('Обновить расписание начиная с текущей недели? История тренировок сохранится.')) {
              resetScheduleFromToday()
              setSelectedWeek(1)
            }
          }}
          title="Перестроить с этой недели"
        >
          <RotateCcw size={17} />
        </button>
      </div>

      {/* Week selector */}
      <div className="h-scroll">
        {Array.from({ length: totalWeeks }, (_, i) => i + 1).map((w) => (
          <button
            key={w}
            className={`chip-btn ${selectedWeek === w ? 'active' : ''}`}
            onClick={() => {
              setSelectedWeek(w)
              setSwapPending(null)
            }}
          >
            Нед {w}
          </button>
        ))}
      </div>

      {/* Swap active banner */}
      {swapPending ? (
        <div
          className="card-subtle"
          style={{
            background: 'var(--accent-coral-soft)',
            borderColor: 'var(--accent-coral)',
          }}
        >
          <div className="row-between">
            <span className="body-sm" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
              Выбери день для обмена с {formatRuDate(swapPending.date)}
            </span>
            <button
              className="btn btn-tonal btn-sm"
              onClick={() => setSwapPending(null)}
            >
              Отмена
            </button>
          </div>
        </div>
      ) : (
        <div className="label-xs">
          Нажми на любой день для полного превью упражнений · ⇄ чтобы поменять даты местами
        </div>
      )}

      {/* Days list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {weekSessions.map((session) => {
          const day = PROGRAM_DAYS_BY_KEY[session.dayKey]
          if (!day) return null
          const isToday = session.date === today
          const isSwapTarget = swapPending?.id === session.id
          const dow = DOW_SHORT_RU[isoDayOfWeek(session.date) - 1] ?? ''
          const bikeTpl = day.bikeTemplateId ? BIKE_TEMPLATES_BY_ID[day.bikeTemplateId] : undefined

          const ssCount = day.exercises
            ? new Set(day.exercises.map((e) => e.supersetPair).filter(Boolean)).size
            : 0

          const metaText =
            day.sessionType === 'strength'
              ? `${day.exercises?.length ?? 0} упр.${ssCount > 0 ? ` · ${ssCount} суперсет.` : ''} · превью`
              : day.sessionType === 'bike' && bikeTpl
                ? `~${bikeTpl.durationMin} мин · ${bikeTpl.zoneLabel} · превью`
                : 'Отдых и восстановление'

          return (
            <div
              key={session.id}
              className="card clickable"
              style={{
                padding: 14,
                borderColor: isSwapTarget
                  ? 'var(--accent-coral)'
                  : isToday
                    ? 'var(--accent-coral)'
                    : 'var(--border-subtle)',
                background: isToday ? 'var(--accent-coral-soft)' : 'var(--bg-surface)',
              }}
              onClick={() => {
                if (swapPending) {
                  if (swapPending.id !== session.id) {
                    swapScheduledDates(swapPending.id, session.id)
                    setSwapPending(null)
                  }
                } else {
                  setPreviewSession(session)
                }
              }}
            >
              <div className="row-between">
                <div className="row-gap" style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 11,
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
                            : 'var(--text-muted)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {day.sessionType === 'bike' ? (
                      <Bike size={18} />
                    ) : day.sessionType === 'strength' ? (
                      <Dumbbell size={18} />
                    ) : (
                      <Moon size={18} />
                    )}
                  </div>

                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      className="label-xs"
                      style={{
                        color: isToday ? 'var(--accent-coral-text)' : 'var(--text-muted)',
                        fontWeight: isToday ? 800 : 600,
                      }}
                    >
                      {dow} · {formatRuDate(session.date)}
                      {isToday ? ' · СЕГОДНЯ' : ''}
                      {day.slot === 2 ? ' · 2-я сессия' : ''}
                    </div>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 14.5,
                        marginTop: 1,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {day.title}
                    </div>
                    <div className="label-xs" style={{ marginTop: 1 }}>
                      {metaText}
                    </div>
                  </div>
                </div>

                {/* Right controls (stopPropagation so they don't also open preview) */}
                <div
                  className="row-gap"
                  style={{ gap: 6, flexShrink: 0 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  {session.status !== 'done' && (
                    <button
                      className={`btn-icon ${isSwapTarget ? 'active' : ''}`}
                      style={{ width: 34, height: 34 }}
                      onClick={() => {
                        if (!swapPending) setSwapPending(session)
                        else if (swapPending.id === session.id) setSwapPending(null)
                        else {
                          swapScheduledDates(swapPending.id, session.id)
                          setSwapPending(null)
                        }
                      }}
                      title="Обменять день"
                    >
                      <ArrowLeftRight size={15} />
                    </button>
                  )}

                  {session.status === 'done' ? (
                    <CheckCircle2 size={21} style={{ color: 'var(--accent-mint-text)' }} />
                  ) : day.sessionType === 'strength' && !swapPending ? (
                    <button
                      className="btn btn-tonal btn-sm"
                      onClick={() => {
                        startScheduledStrength(session, settings.defaultGymMode)
                        onOpenActiveWorkout()
                      }}
                    >
                      <Play size={13} /> Старт
                    </button>
                  ) : day.sessionType === 'bike' && !swapPending ? (
                    <button
                      className="btn btn-tonal btn-sm"
                      onClick={() => onOpenBike(day.bikeTemplateId, session.id)}
                    >
                      Лог
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {previewSession && (
        <SessionPreviewSheet
          session={previewSession}
          nextSession={nextPreviewSession}
          onSelectSession={(s) => {
            setPreviewSession(s)
            setSelectedWeek(s.weekNo)
          }}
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
          onRequestSwap={(sess) => setSwapPending(sess)}
        />
      )}
    </div>
  )
}
