import { useMemo, useState } from 'react'
import {
  AlertTriangle,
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
  X,
} from 'lucide-react'
import { PROGRAM_DAYS_BY_KEY } from '../data/svetaProgram'
import { RescheduleSheet } from '../components/RescheduleSheet'
import { SessionPreviewSheet } from '../components/SessionPreviewSheet'
import {
  bikeRotationForWeek,
  DOW_SHORT_RU,
  evaluateScheduleWarningForWeek,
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
  const swapDates = useAppStore((s) => s.swapDates)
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
  // Direct 2-date visual swap mode: tap any Date 1, then any Date 2 (even in another week!)
  const [swapModeActive, setSwapModeActive] = useState(false)
  const [firstSwapDate, setFirstSwapDate] = useState<string | null>(null)
  const [swapToast, setSwapToast] = useState<string | null>(null)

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
  const weekWarning = useMemo(
    () => evaluateScheduleWarningForWeek(scheduled, selectedWeek),
    [scheduled, selectedWeek],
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

  const handleCardTap = (session: ScheduledSession) => {
    if (!swapModeActive) {
      setPreviewSession(session)
      return
    }
    if (!firstSwapDate) {
      setFirstSwapDate(session.date)
      setSwapToast(null)
      return
    }
    if (firstSwapDate === session.date) {
      setFirstSwapDate(null)
      return
    }
    swapDates(firstSwapDate, session.date)
    setSwapToast(`Обменяли ${formatRuDate(firstSwapDate)} ⇄ ${formatRuDate(session.date)}`)
    setFirstSwapDate(null)
    setSwapModeActive(false)
  }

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
              setSwapModeActive(false)
              setFirstSwapDate(null)
            }
          }}
          title="Перестроить с этой недели"
        >
          <RotateCcw size={17} />
        </button>
      </div>

      {/* Endless Week Pager + Cardio Rotation Phase + 2-Date Swap Toggle */}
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

          <div style={{ textAlign: 'center', flex: 1, minWidth: 0 }}>
            <div className="row-gap" style={{ justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 800, fontSize: 'var(--fs-card-title)' }}>
                Неделя {selectedWeek}
              </span>
              <span className="badge badge-neutral" title="Бесконечный цикл">
                <InfinityIcon size={13} /> цикл
              </span>
              {selectedWeek === currentWeekNo && (
                <span className="badge badge-coral">текущая</span>
              )}
            </div>
            <div
              className="label-xs"
              style={{ color: 'var(--accent-sky-text)', fontWeight: 700, marginTop: 3 }}
            >
              {weekRotation.label}
            </div>
          </div>

          <button
            className="btn-icon"
            onClick={() => goToWeek(selectedWeek + 1)}
            aria-label="Следующая неделя"
          >
            <ChevronRight size={20} />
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

        {/* Prominent 2-Date Visual Swap button */}
        <button
          className={`btn btn-sm btn-full ${swapModeActive ? 'btn-primary' : 'btn-tonal'}`}
          onClick={() => {
            if (swapModeActive) {
              setSwapModeActive(false)
              setFirstSwapDate(null)
            } else {
              setSwapModeActive(true)
              setFirstSwapDate(null)
              setSwapToast(null)
            }
          }}
        >
          {swapModeActive ? <X size={16} /> : <ArrowLeftRight size={16} />}
          {swapModeActive
            ? 'Отменить выбор дат'
            : 'Выбрать 2 любые даты и обменять'}
        </button>
      </div>

      {/* Active 2-date selection banner */}
      {swapModeActive && (
        <div
          className="card-subtle"
          style={{
            background: 'var(--accent-coral-soft)',
            borderColor: 'var(--accent-coral)',
          }}
        >
          <div className="body-sm" style={{ color: 'var(--text-primary)', fontWeight: 700 }}>
            {firstSwapDate
              ? `Выбрана дата 1: ${DOW_SHORT_RU[isoDayOfWeek(firstSwapDate) - 1]} · ${formatRuDate(firstSwapDate)}. Теперь нажми на 2-ю дату (можно перелистнуть неделю!)`
              : 'Шаг 1/2: Нажми на первый день, который хочешь обменять (например, сегодня или день отдыха)'}
          </div>
        </div>
      )}

      {swapToast && (
        <div
          className="card-subtle"
          style={{
            background: 'var(--accent-mint-soft)',
            borderColor: 'var(--accent-mint)',
          }}
        >
          <div className="row-between">
            <span className="body-sm" style={{ color: 'var(--accent-mint-text)', fontWeight: 700 }}>
              ✓ {swapToast}
            </span>
            <button className="label-xs" onClick={() => setSwapToast(null)}>
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Coach non-blocking recovery guardrail */}
      {weekWarning && (
        <div
          className="card-subtle"
          style={{
            background: 'var(--accent-amber-soft)',
            borderColor: 'var(--accent-amber)',
          }}
        >
          <div className="row-gap" style={{ alignItems: 'flex-start', gap: 8 }}>
            <AlertTriangle size={18} style={{ color: 'var(--accent-amber-text)', flexShrink: 0, marginTop: 2 }} />
            <span className="body-sm" style={{ color: 'var(--text-primary)' }}>
              {weekWarning}
            </span>
          </div>
        </div>
      )}

      {!swapModeActive && (
        <div className="label-xs">
          Нажми на день для превью · кнопка ⇄ открывает перенос, выбор тренировки или «Сделать днём отдыха»
        </div>
      )}

      {/* Days list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {weekSessions.map((session) => {
          const day = PROGRAM_DAYS_BY_KEY[session.dayKey]
          if (!day) return null
          const isToday = session.date === today
          const isFirstSelected = swapModeActive && firstSwapDate === session.date
          const dow = DOW_SHORT_RU[isoDayOfWeek(session.date) - 1] ?? ''
          const bikeTpl = resolveBikeTemplateForSession(session)
          const title = resolveSessionTitle(session)

          const ssCount = day.exercises
            ? new Set(day.exercises.map((e) => e.supersetPair).filter(Boolean)).size
            : 0

          const metaText =
            session.status === 'skipped'
              ? 'Пропущено (отдых) · нажми ⇄ чтобы вернуть'
              : day.sessionType === 'strength'
                ? `${day.exercises?.length ?? 0} упр.${ssCount > 0 ? ` · ${ssCount} суперсет.` : ''} · превью`
                : day.sessionType === 'bike' && bikeTpl
                  ? `~${bikeTpl.durationMin} мин · ${bikeTpl.zoneLabel}`
                  : 'Отдых · нажми ⇄ чтобы поставить тренировку'

          return (
            <div
              key={session.id}
              className="card clickable"
              style={{
                padding: 14,
                gap: 10,
                opacity: session.status === 'skipped' ? 0.65 : 1,
                borderWidth: isFirstSelected ? 2 : 1,
                borderColor: isFirstSelected
                  ? 'var(--accent-coral)'
                  : swapModeActive
                    ? 'var(--accent-sky)'
                    : isToday
                      ? 'var(--accent-coral)'
                      : 'var(--border-subtle)',
                background: isFirstSelected
                  ? 'var(--accent-coral-soft)'
                  : isToday
                    ? 'var(--accent-coral-soft)'
                    : 'var(--bg-surface)',
              }}
              onClick={() => handleCardTap(session)}
            >
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div className="row-gap" style={{ flex: 1, minWidth: 0, alignItems: 'flex-start' }}>
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 11,
                      marginTop: 2,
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
                      <Bike size={19} />
                    ) : day.sessionType === 'strength' ? (
                      <Dumbbell size={19} />
                    ) : (
                      <Moon size={19} />
                    )}
                  </div>

                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      className="label-xs"
                      style={{
                        color: isFirstSelected || isToday ? 'var(--accent-coral-text)' : 'var(--text-secondary)',
                        fontWeight: isFirstSelected || isToday ? 800 : 600,
                      }}
                    >
                      {dow} · {formatRuDate(session.date)}
                      {isToday ? ' · СЕГОДНЯ' : ''}
                      {isFirstSelected ? ' · ВЫБРАНО' : ''}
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
                      {title}
                    </div>
                    <div className="label-xs" style={{ marginTop: 3 }}>
                      {metaText}
                    </div>
                  </div>
                </div>

                {/* Right controls */}
                {!swapModeActive && (
                  <div
                    className="row-gap"
                    style={{ gap: 6, flexShrink: 0 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {session.status !== 'done' && (
                      <button
                        className="btn-icon"
                        style={{ width: 38, height: 38 }}
                        onClick={() => setRescheduleTarget(session)}
                        title="Перенести / сделать отдыхом"
                      >
                        <ArrowLeftRight size={17} />
                      </button>
                    )}

                    {session.status === 'done' ? (
                      <CheckCircle2 size={22} style={{ color: 'var(--accent-mint-text)' }} />
                    ) : day.sessionType === 'strength' ? (
                      <button
                        className="btn btn-tonal btn-sm"
                        style={{ padding: '6px 10px' }}
                        onClick={() => {
                          startScheduledStrength(session, settings.defaultGymMode)
                          onOpenActiveWorkout()
                        }}
                      >
                        <Play size={14} /> Старт
                      </button>
                    ) : day.sessionType === 'bike' ? (
                      <button
                        className="btn btn-tonal btn-sm"
                        style={{ padding: '6px 10px' }}
                        onClick={() => onOpenBike(bikeTpl?.id ?? day.bikeTemplateId, session.id)}
                      >
                        Лог
                      </button>
                    ) : null}
                  </div>
                )}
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
