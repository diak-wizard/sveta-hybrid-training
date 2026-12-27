import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeftRight,
  Bike,
  Calendar,
  CheckCircle2,
  Dumbbell,
  Layers,
  Moon,
  SkipForward,
  X,
} from 'lucide-react'
import { PROGRAM_DAYS_BY_KEY } from '../data/svetaProgram'
import {
  addDaysIso,
  DOW_SHORT_RU,
  formatRuDate,
  isoDayOfWeek,
  previewMoveConflictHint,
  resolveSessionTitle,
  todayIso,
  weekStartMonday,
} from '../engine/trainingEngine'
import type { RescheduleStrategy } from '../engine/trainingEngine'
import { useAppStore } from '../store/useAppStore'
import type { ScheduledSession } from '../types/models'

interface RescheduleSheetProps {
  session: ScheduledSession
  onClose: () => void
}

/**
 * Универсальная шторка гибкого управления расписанием для любой даты:
 * 1. Если выбран тренировочный день:
 *    - «Назначить день отдыха» (с умным сдвигом плана +1 дн. до ближайшего выходного, либо обмен с выходным, либо пропуск при плохом самочувствии).
 *    - «Взять сюда другую тренировку» или перенести эту тренировку на любую дату текущей/следующей недели.
 *    - Мягкое тренерское предупреждение, если два дня ног окажутся подряд.
 * 2. Если выбран день отдыха:
 *    - «Взять любую тренировку на этот день» (например, перетянуть завтрашнюю «1. Спина + Грудь» на сегодня, а завтра сделать отдыхом).
 */
export function RescheduleSheet({ session, onClose }: RescheduleSheetProps) {
  const scheduled = useAppStore((s) => s.scheduledSessions)
  const programStartMonday = useAppStore((s) => s.programStartMonday)
  const rescheduleSession = useAppStore((s) => s.rescheduleSession)
  const swapDates = useAppStore((s) => s.swapDates)
  const makeRestDay = useAppStore((s) => s.makeRestDay)
  const markScheduledStatus = useAppStore((s) => s.markScheduledStatus)

  const [strategy, setStrategy] = useState<RescheduleStrategy>('swap')

  const today = todayIso()
  const dayDef = PROGRAM_DAYS_BY_KEY[session.dayKey]
  const isRestDay = dayDef?.sessionType === 'rest'
  const sessionTitle = resolveSessionTitle(session)
  const sessionDow = DOW_SHORT_RU[isoDayOfWeek(session.date) - 1] ?? ''

  // 14-day window starting from Monday of the session's week (current + next week)
  const startMonday = useMemo(() => weekStartMonday(session.date), [session.date])
  const candidateDays = useMemo(() => {
    return Array.from({ length: 14 }, (_, i) => {
      const date = addDaysIso(startMonday, i)
      const dowIdx = isoDayOfWeek(date) - 1
      const daySessions = scheduled.filter((s) => s.date === date && s.id !== session.id)
      const hasRestOnly =
        daySessions.length === 0 ||
        daySessions.every((s) => PROGRAM_DAYS_BY_KEY[s.dayKey]?.sessionType === 'rest')
      const summary =
        daySessions.length === 0
          ? 'Свободно'
          : daySessions.map((s) => resolveSessionTitle(s)).join(' + ')
      const isWeekend = dowIdx === 5 || dowIdx === 6
      const conflict =
        date !== session.date && !isRestDay
          ? previewMoveConflictHint(scheduled, programStartMonday, session.id, date, strategy)
          : null

      return {
        date,
        dow: DOW_SHORT_RU[dowIdx] ?? '',
        isToday: date === today,
        isCurrent: date === session.date,
        isWeekend,
        hasRestOnly,
        daySessions,
        summary,
        conflict,
      }
    })
  }, [startMonday, scheduled, session.id, session.date, today, isRestDay, programStartMonday, strategy])

  // Upcoming non-rest workouts to pull into a Rest day (e.g. "Хочу сегодня сделать Спину+Грудь, которая стоит завтра!")
  const pullableWorkouts = useMemo(() => {
    return scheduled
      .filter((s) => {
        const d = PROGRAM_DAYS_BY_KEY[s.dayKey]
        return (
          s.date !== session.date &&
          s.date >= addDaysIso(session.date, -1) &&
          s.date <= addDaysIso(session.date, 10) &&
          s.status !== 'done' &&
          d &&
          d.sessionType !== 'rest'
        )
      })
      .sort((a, b) => a.date.localeCompare(b.date))
  }, [scheduled, session.date])

  const applyMove = (targetDate: string, overrideStrategy?: RescheduleStrategy) => {
    if (isRestDay) {
      swapDates(session.date, targetDate)
    } else {
      rescheduleSession(session.id, targetDate, overrideStrategy ?? strategy)
    }
    onClose()
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-body">
          {/* Header */}
          <div className="row-between" style={{ alignItems: 'flex-start' }}>
            <div style={{ flex: 1 }}>
              <span className="eyebrow">
                {isRestDay ? 'Взять тренировку на этот день' : 'Гибкое расписание'}
              </span>
              <h2 style={{ fontSize: 18, fontWeight: 800, marginTop: 2 }}>{sessionTitle}</h2>
              <div className="label-xs" style={{ marginTop: 2 }}>
                Дата: {sessionDow} · {formatRuDate(session.date)}
              </div>
            </div>
            <button className="btn-icon" onClick={onClose} aria-label="Закрыть">
              <X size={18} />
            </button>
          </div>

          {/* ─── REST DAY MODE: Pull ANY upcoming workout onto today! ─── */}
          {isRestDay ? (
            <>
              <p className="body-sm">
                Выбери любую тренировку из ближайших дней — она переедет на{' '}
                <strong>
                  {sessionDow} ({formatRuDate(session.date)})
                </strong>
                , а её прежний день автоматически станет днём отдыха.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {pullableWorkouts.map((wSess) => {
                  const wDay = PROGRAM_DAYS_BY_KEY[wSess.dayKey]
                  const wDow = DOW_SHORT_RU[isoDayOfWeek(wSess.date) - 1] ?? ''
                  const isTomorrow = wSess.date === addDaysIso(session.date, 1)
                  return (
                    <button
                      key={wSess.id}
                      className="card-subtle clickable"
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '11px 12px',
                        borderColor: isTomorrow ? 'var(--accent-coral)' : 'var(--border-subtle)',
                      }}
                      onClick={() => {
                        swapDates(session.date, wSess.date)
                        onClose()
                      }}
                    >
                      <div className="row-between">
                        <div className="row-gap" style={{ flex: 1, minWidth: 0 }}>
                          {wDay?.sessionType === 'bike' ? (
                            <Bike size={17} style={{ color: 'var(--accent-sky-text)', flexShrink: 0 }} />
                          ) : (
                            <Dumbbell size={17} style={{ color: 'var(--accent-coral-text)', flexShrink: 0 }} />
                          )}
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="row-gap" style={{ gap: 6 }}>
                              <span style={{ fontWeight: 700, fontSize: 14 }}>
                                {resolveSessionTitle(wSess)}
                              </span>
                            </div>
                            <div className="label-xs" style={{ marginTop: 1 }}>
                              Стоит: {wDow} · {formatRuDate(wSess.date)}
                              {isTomorrow ? ' (завтра)' : ''} → станет днём отдыха
                            </div>
                          </div>
                        </div>
                        <ArrowLeftRight size={15} style={{ color: 'var(--accent-coral-text)', flexShrink: 0 }} />
                      </div>
                    </button>
                  )
                })}
              </div>
            </>
          ) : (
            <>
              {/* ─── WORKOUT DAY: 1-tap Make Rest Day (feeling unwell / tired) ─── */}
              <div
                className="card-subtle"
                style={{
                  borderColor: 'var(--accent-mint)',
                  gap: 9,
                }}
              >
                <div className="row-gap" style={{ gap: 6 }}>
                  <Moon size={16} style={{ color: 'var(--accent-mint-text)' }} />
                  <span style={{ fontWeight: 800, fontSize: 14 }}>
                    Сделать {session.date === today ? 'сегодня' : formatRuDate(session.date)} днём отдыха
                  </span>
                </div>
                <p className="label-xs">
                  Устала, нехорошо себя чувствуешь или не успеваешь — выбери, как сохранить баланс программы:
                </p>
                <button
                  className="btn btn-mint btn-sm btn-full"
                  onClick={() => {
                    makeRestDay(session.date, 'cascade')
                    onClose()
                  }}
                >
                  <ArrowDownRight size={15} /> Отдых + сдвиг плана (+1 день)
                </button>
                <div className="label-xs" style={{ marginTop: -4 }}>
                  Рекомендуется: эта и следующие тренировки сдвинутся на +1 день до ближайшего выходного, порядок 1→2→3→4 и 72ч между ногами сохранятся.
                </div>
                <div className="row-gap" style={{ gap: 6 }}>
                  <button
                    className="btn btn-tonal btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => {
                      makeRestDay(session.date, 'swap_nearest_rest')
                      onClose()
                    }}
                  >
                    <ArrowLeftRight size={14} /> Обменять с выходным
                  </button>
                  <button
                    className="btn btn-danger-soft btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => {
                      makeRestDay(session.date, 'skip')
                      onClose()
                    }}
                  >
                    <SkipForward size={14} /> Просто пропустить
                  </button>
                </div>
              </div>

              {/* Mode selector for swapping / combining with any other day */}
              <div className="segmented">
                <button
                  className={`seg-option ${strategy === 'swap' ? 'active-omni' : ''}`}
                  onClick={() => setStrategy('swap')}
                >
                  <ArrowLeftRight size={14} /> Обменять с датой
                </button>
                <button
                  className={`seg-option ${strategy === 'combine' ? 'active-gym' : ''}`}
                  onClick={() => setStrategy('combine')}
                >
                  <Layers size={14} /> В тот же день
                </button>
              </div>

              {/* 14-day interactive picker */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="label-xs" style={{ fontWeight: 700, marginTop: 2 }}>
                  ВЫБЕРИ ДАТУ (ТЕКУЩАЯ И СЛЕДУЮЩАЯ НЕДЕЛЯ)
                </div>
                {candidateDays.map((d, idx) => {
                  const firstSession = d.daySessions[0]
                  const firstType = firstSession
                    ? PROGRAM_DAYS_BY_KEY[firstSession.dayKey]?.sessionType
                    : 'rest'

                  return (
                    <div key={d.date} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {idx === 7 && (
                        <div className="label-xs" style={{ fontWeight: 700, marginTop: 6 }}>
                          СЛЕДУЮЩАЯ НЕДЕЛЯ
                        </div>
                      )}
                      <button
                        disabled={d.isCurrent}
                        className="card-subtle clickable"
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '10px 12px',
                          opacity: d.isCurrent ? 0.45 : 1,
                          borderColor:
                            d.hasRestOnly && !d.isCurrent
                              ? 'var(--accent-mint)'
                              : d.conflict
                                ? 'var(--accent-amber)'
                                : 'var(--border-subtle)',
                        }}
                        onClick={() => applyMove(d.date)}
                      >
                        <div className="row-between">
                          <div className="row-gap" style={{ flex: 1, minWidth: 0 }}>
                            {d.hasRestOnly ? (
                              <Moon size={16} style={{ color: 'var(--accent-mint-text)', flexShrink: 0 }} />
                            ) : firstType === 'bike' ? (
                              <Bike size={16} style={{ color: 'var(--accent-sky-text)', flexShrink: 0 }} />
                            ) : (
                              <Dumbbell size={16} style={{ color: 'var(--accent-coral-text)', flexShrink: 0 }} />
                            )}
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div className="row-gap" style={{ gap: 6, flexWrap: 'wrap' }}>
                                <span style={{ fontWeight: 700, fontSize: 13.5 }}>
                                  {d.dow} · {formatRuDate(d.date)}
                                </span>
                                {d.isToday && <span className="badge badge-coral">СЕГОДНЯ</span>}
                                {d.isCurrent && <span className="badge badge-neutral">СЕЙЧАС</span>}
                                {d.hasRestOnly && !d.isCurrent && (
                                  <span className="badge badge-mint">ОТДЫХ</span>
                                )}
                              </div>
                              <div
                                className="label-xs"
                                style={{
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  marginTop: 1,
                                }}
                              >
                                {d.summary}
                              </div>
                              {d.conflict && (
                                <div
                                  className="row-gap label-xs"
                                  style={{ color: 'var(--accent-amber-text)', marginTop: 3, gap: 4 }}
                                >
                                  <AlertTriangle size={12} style={{ flexShrink: 0 }} />
                                  <span>{d.conflict}</span>
                                </div>
                              )}
                            </div>
                          </div>
                          {!d.isCurrent && (
                            <Calendar size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                          )}
                        </div>
                      </button>
                    </div>
                  )
                })}
              </div>

              {session.status === 'skipped' && (
                <button
                  className="btn btn-tonal btn-full"
                  onClick={() => {
                    markScheduledStatus(session.id, 'planned')
                    onClose()
                  }}
                >
                  <CheckCircle2 size={16} /> Вернуть тренировку в план
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
