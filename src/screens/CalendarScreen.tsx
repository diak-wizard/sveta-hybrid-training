import { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  Bike,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Infinity as InfinityIcon,
  Moon,
  Play,
  RotateCcw,
} from 'lucide-react'
import { PROGRAM_DAYS_BY_KEY } from '../data/svetaProgram'
import { RescheduleSheet } from '../components/RescheduleSheet'
import { SessionPreviewSheet } from '../components/SessionPreviewSheet'
import {
  bikeRotationForWeek,
  DOW_SHORT_RU,
  formatRuDate,
  isoDayOfWeek,
  resolveBikeTemplateForSession,
  resolveSessionTitle,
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
  const appendMoreWeeks = useAppStore((s) => s.appendMoreWeeks)
  const resetScheduleFromToday = useAppStore((s) => s.resetScheduleFromToday)

  const today = todayIso()

  const currentWeekNo = useMemo(() => {
    const found = scheduled.find((s) => s.date === today)
    return found?.weekNo ?? 1
  }, [scheduled, today])

  const [selectedWeek, setSelectedWeek] = useState(currentWeekNo)
  const [previewSession, setPreviewSession] = useState<ScheduledSession | null>(null)
  const [rescheduleTarget, setRescheduleTarget] = useState<ScheduledSession | null>(null)

  const totalWeeks = useMemo(
    () => Math.max(1, ...scheduled.map((s) => s.weekNo)),
    [scheduled],
  )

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

  const weekRotation = bikeRotationForWeek(selectedWeek)

  // Quick 1-tap Saturday <-> Sunday weekend swap for the selected week!
  const satSession = weekSessions.find((s) => isoDayOfWeek(s.date) === 6)
  const sunSession = weekSessions.find((s) => isoDayOfWeek(s.date) === 7)
  const canSwapWeekend = Boolean(
    satSession &&
      sunSession &&
      satSession.status !== 'done' &&
      sunSession.status !== 'done',
  )

  const goToWeek = (nextWeek: number) => {
    const target = Math.max(1, nextWeek)
    if (target >= totalWeeks - 1) {
      appendMoreWeeks(4)
    }
    setSelectedWeek(target)
  }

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
          <span className="eyebrow">Бесконечный цикл · 4 силовые + 2 Concept2</span>
          <h1 className="page-title">План и календарь</h1>
        </div>
        <button
          className="btn-icon"
          onClick={() => {
            if (
              window.confirm(
                'Перестроить цикл начиная с текущей недели? Вся история тренировок сохранится.',
              )
            ) {
              resetScheduleFromToday()
              setSelectedWeek(1)
            }
          }}
          title="Перестроить с этой недели"
        >
          <RotateCcw size={17} />
        </button>
      </div>

      {/* Endless Week Pager + Cardio Rotation Phase + 1-tap Weekend Swap */}
      <div className="card" style={{ padding: 12, gap: 10 }}>
        <div className="row-between">
          <button
            className="btn-icon"
            disabled={selectedWeek <= 1}
            onClick={() => goToWeek(selectedWeek - 1)}
            aria-label="Предыдущая неделя"
          >
            <ChevronLeft size={18} />
          </button>

          <div style={{ textAlign: 'center', flex: 1 }}>
            <div className="row-gap" style={{ justifyContent: 'center', gap: 6 }}>
              <span style={{ fontWeight: 800, fontSize: 16 }}>Неделя {selectedWeek}</span>
              <span className="badge badge-neutral" title="Бесконечный цикл">
                <InfinityIcon size={12} /> цикл
              </span>
              {selectedWeek === currentWeekNo && (
                <span className="badge badge-coral">текущая</span>
              )}
            </div>
            <div
              className="label-xs"
              style={{ color: 'var(--accent-sky-text)', fontWeight: 700, marginTop: 2 }}
            >
              {weekRotation.label}
            </div>
          </div>

          <button
            className="btn-icon"
            onClick={() => goToWeek(selectedWeek + 1)}
            aria-label="Следующая неделя"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        {/* Quick week pills */}
        <div className="h-scroll">
          {Array.from({ length: totalWeeks }, (_, i) => i + 1).map((w) => {
            const rot = bikeRotationForWeek(w)
            return (
              <button
                key={w}
                className={`chip-btn ${selectedWeek === w ? 'active' : ''}`}
                onClick={() => goToWeek(w)}
              >
                Н{w} · {rot.code}
              </button>
            )
          })}
          <button
            className="chip-btn"
            style={{ color: 'var(--accent-coral-text)', fontWeight: 700 }}
            onClick={() => appendMoreWeeks(4)}
          >
            + 4 нед.
          </button>
        </div>

        {/* 1-tap Weekend Swap (Sat <-> Sun) */}
        {canSwapWeekend && satSession && sunSession && (
          <button
            className="btn btn-tonal btn-sm btn-full"
            onClick={() => swapScheduledDates(satSession.id, sunSession.id)}
          >
            <ArrowLeftRight size={14} /> Поменять выходные: Сб ⇄ Вс (
            {PROGRAM_DAYS_BY_KEY[satSession.dayKey]?.sessionType === 'rest'
              ? 'перенести отдых на Вс'
              : 'перенести тренировку на Вс'}
            )
          </button>
        )}
      </div>

      <div className="label-xs">
        Нажми на день для превью · кнопка ⇄ открывает гибкий перенос на любую дату
      </div>

      {/* Days list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {weekSessions.map((session) => {
          const day = PROGRAM_DAYS_BY_KEY[session.dayKey]
          if (!day) return null
          const isToday = session.date === today
          const dow = DOW_SHORT_RU[isoDayOfWeek(session.date) - 1] ?? ''
          const bikeTpl = resolveBikeTemplateForSession(session)
          const title = resolveSessionTitle(session)

          const ssCount = day.exercises
            ? new Set(day.exercises.map((e) => e.supersetPair).filter(Boolean)).size
            : 0

          const metaText =
            session.status === 'skipped'
              ? 'Пропущено · нажми ⇄ чтобы перенести или вернуть'
              : day.sessionType === 'strength'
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
                opacity: session.status === 'skipped' ? 0.6 : 1,
                borderColor: isToday ? 'var(--accent-coral)' : 'var(--border-subtle)',
                background: isToday ? 'var(--accent-coral-soft)' : 'var(--bg-surface)',
              }}
              onClick={() => setPreviewSession(session)}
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
                      {title}
                    </div>
                    <div className="label-xs" style={{ marginTop: 1 }}>
                      {metaText}
                    </div>
                  </div>
                </div>

                {/* Right controls */}
                <div
                  className="row-gap"
                  style={{ gap: 6, flexShrink: 0 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  {session.status !== 'done' && (
                    <button
                      className="btn-icon"
                      style={{ width: 34, height: 34 }}
                      onClick={() => setRescheduleTarget(session)}
                      title="Перенести на другой день"
                    >
                      <ArrowLeftRight size={15} />
                    </button>
                  )}

                  {session.status === 'done' ? (
                    <CheckCircle2 size={21} style={{ color: 'var(--accent-mint-text)' }} />
                  ) : day.sessionType === 'strength' ? (
                    <button
                      className="btn btn-tonal btn-sm"
                      onClick={() => {
                        startScheduledStrength(session, settings.defaultGymMode)
                        onOpenActiveWorkout()
                      }}
                    >
                      <Play size={13} /> Старт
                    </button>
                  ) : day.sessionType === 'bike' ? (
                    <button
                      className="btn btn-tonal btn-sm"
                      onClick={() => onOpenBike(bikeTpl?.id ?? day.bikeTemplateId, session.id)}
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
            goToWeek(s.weekNo)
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
