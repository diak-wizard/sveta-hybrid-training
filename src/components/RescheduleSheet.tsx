import { useMemo, useState } from 'react'
import {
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
 * Гибкий перенос любой тренировки на другой день:
 * - В 1 тап меняет местами выходные (например, Сб кардио ↔ Вс отдых) или переносит на завтра.
 * - Позволяет выбрать любой день текущей или следующей недели (обменять местами или совместить в один день).
 */
export function RescheduleSheet({ session, onClose }: RescheduleSheetProps) {
  const scheduled = useAppStore((s) => s.scheduledSessions)
  const rescheduleSession = useAppStore((s) => s.rescheduleSession)
  const markScheduledStatus = useAppStore((s) => s.markScheduledStatus)

  const [strategy, setStrategy] = useState<RescheduleStrategy>('swap')

  const today = todayIso()
  const sessionTitle = resolveSessionTitle(session)
  const sessionDow = DOW_SHORT_RU[isoDayOfWeek(session.date) - 1] ?? ''

  // Build 14-day window starting from Monday of the session's week (current week + next week)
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
      return {
        date,
        dow: DOW_SHORT_RU[dowIdx] ?? '',
        isToday: date === today,
        isCurrent: date === session.date,
        isWeekend,
        hasRestOnly,
        daySessions,
        summary,
      }
    })
  }, [startMonday, scheduled, session.id, session.date, today])

  // Smart 1-tap quick suggestion:
  // If Saturday -> highlight Sunday (weekend swap!); if Sunday -> highlight Saturday;
  // otherwise highlight tomorrow or nearest Rest day!
  const quickTarget = useMemo(() => {
    const dow = isoDayOfWeek(session.date)
    if (dow === 6) {
      return candidateDays.find((d) => d.date === addDaysIso(session.date, 1))
    }
    if (dow === 7) {
      return candidateDays.find((d) => d.date === addDaysIso(session.date, -1))
    }
    const tomorrow = candidateDays.find((d) => d.date === addDaysIso(session.date, 1))
    if (tomorrow && tomorrow.hasRestOnly) return tomorrow
    const upcomingRest = candidateDays.find((d) => d.date > session.date && d.hasRestOnly)
    return upcomingRest ?? tomorrow
  }, [session.date, candidateDays])

  const applyMove = (targetDate: string, overrideStrategy?: RescheduleStrategy) => {
    rescheduleSession(session.id, targetDate, overrideStrategy ?? strategy)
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
              <span className="eyebrow">Гибкий перенос</span>
              <h2 style={{ fontSize: 18, fontWeight: 800, marginTop: 2 }}>{sessionTitle}</h2>
              <div className="label-xs" style={{ marginTop: 2 }}>
                Сейчас стоит: {sessionDow} · {formatRuDate(session.date)}
              </div>
            </div>
            <button className="btn-icon" onClick={onClose} aria-label="Закрыть">
              <X size={18} />
            </button>
          </div>

          {/* Smart 1-tap quick button (especially Saturday <-> Sunday!) */}
          {quickTarget && !quickTarget.isCurrent && (
            <button
              className="btn btn-mint btn-full"
              onClick={() => applyMove(quickTarget.date, 'swap')}
            >
              <ArrowLeftRight size={16} />
              {quickTarget.date === addDaysIso(session.date, 1)
                ? `На завтра (${quickTarget.dow} · ${formatRuDate(quickTarget.date)})`
                : `На ${quickTarget.dow} · ${formatRuDate(quickTarget.date)}`}
              {quickTarget.hasRestOnly ? ' · выходной станет сегодня' : ''}
            </button>
          )}

          {/* Mode selector for non-rest target days */}
          <div className="segmented">
            <button
              className={`seg-option ${strategy === 'swap' ? 'active-omni' : ''}`}
              onClick={() => setStrategy('swap')}
            >
              <ArrowLeftRight size={14} /> Поменять местами
            </button>
            <button
              className={`seg-option ${strategy === 'combine' ? 'active-gym' : ''}`}
              onClick={() => setStrategy('combine')}
            >
              <Layers size={14} /> В тот же день
            </button>
          </div>
          <div className="label-xs">
            {strategy === 'swap'
              ? 'Обменяет дату с выбранным днём (если там Отдых — сегодня станет выходным).'
              : 'Поставит тренировку на выбранный день дополнительно (можно сделать Силовая + BikeErg вместе).'}
          </div>

          {/* 14-day interactive picker */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="label-xs" style={{ fontWeight: 700, marginTop: 2 }}>
              ТЕКУЩАЯ И СЛЕДУЮЩАЯ НЕДЕЛЯ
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
                      borderColor: d.hasRestOnly && !d.isCurrent
                        ? 'var(--accent-mint)'
                        : d.isWeekend && !d.isCurrent
                          ? 'var(--accent-sky)'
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
                          <div className="row-gap" style={{ gap: 6 }}>
                            <span style={{ fontWeight: 700, fontSize: 13.5 }}>
                              {d.dow} · {formatRuDate(d.date)}
                            </span>
                            {d.isToday && <span className="badge badge-coral">СЕГОДНЯ</span>}
                            {d.isCurrent && <span className="badge badge-neutral">СЕЙЧАС</span>}
                            {d.hasRestOnly && !d.isCurrent && (
                              <span className="badge badge-mint">СВОБОДНО</span>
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

          {/* Skip / Restore option */}
          <div className="divider" />
          {session.status === 'skipped' ? (
            <button
              className="btn btn-tonal btn-full"
              onClick={() => {
                markScheduledStatus(session.id, 'planned')
                onClose()
              }}
            >
              <CheckCircle2 size={16} /> Вернуть тренировку в план
            </button>
          ) : (
            <button
              className="btn btn-danger-soft btn-full"
              onClick={() => {
                markScheduledStatus(session.id, 'skipped')
                onClose()
              }}
            >
              <SkipForward size={16} /> Пропустить в этот раз (без переноса)
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
