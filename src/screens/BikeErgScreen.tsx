import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bike,
  CheckCircle2,
  Clock,
  Flame,
  Heart,
  Pause,
  Play,
  Plus,
  Square,
  Trash2,
  Zap,
} from 'lucide-react'
import { BIKE_TEMPLATES_BY_ID, BIKE_WORKOUT_LIBRARY } from '../data/svetaProgram'
import { playTimerChime, unlockAudioForIos, wakeLockManager } from '../engine/audioAndWakeLock'
import {
  addDaysIso,
  bikeErgPaceSecPer1000m,
  calculateHrZones,
  estimateBikeErgDistanceKm,
  estimateConcept2Calories,
  estimateMaxHr,
  formatPace,
  formatRuDate,
  todayIso,
  weekStartMonday,
} from '../engine/trainingEngine'
import { useAppStore } from '../store/useAppStore'
import type { BikeWorkoutTemplate } from '../types/models'

interface BikeErgScreenProps {
  initialTemplateId?: string
  initialScheduledSessionId?: string
  onClearInitial?: () => void
}

export function BikeErgScreen({
  initialTemplateId,
  initialScheduledSessionId,
  onClearInitial,
}: BikeErgScreenProps) {
  const settings = useAppStore((s) => s.settings)
  const bikeSessions = useAppStore((s) => s.bikeSessions)
  const logBikeSession = useAppStore((s) => s.logBikeSession)
  const deleteBikeSession = useAppStore((s) => s.deleteBikeSession)

  const today = todayIso()
  const monday = weekStartMonday(today)
  const weekEnd = addDaysIso(monday, 6)

  const hrZones = useMemo(
    () => calculateHrZones(settings.age, settings.maxHrOverride),
    [settings.age, settings.maxHrOverride],
  )
  const maxHr = estimateMaxHr(settings.age, settings.maxHrOverride)
  const z2 = hrZones.find((z) => z.zone === 2)!

  const weekBikeMinutes = useMemo(
    () =>
      bikeSessions
        .filter((b) => b.date >= monday && b.date <= weekEnd)
        .reduce((acc, b) => acc + b.durationMin, 0),
    [bikeSessions, monday, weekEnd],
  )
  const weekBikeKcal = useMemo(
    () =>
      bikeSessions
        .filter((b) => b.date >= monday && b.date <= weekEnd)
        .reduce((acc, b) => acc + b.caloriesEst, 0),
    [bikeSessions, monday, weekEnd],
  )

  const [selectedTplId, setSelectedTplId] = useState<string>(
    initialTemplateId || BIKE_WORKOUT_LIBRARY[0].id,
  )
  const [linkedScheduledId, setLinkedScheduledId] = useState<string | undefined>(
    initialScheduledSessionId,
  )
  const [prevInitialTpl, setPrevInitialTpl] = useState(initialTemplateId)
  const [prevInitialSched, setPrevInitialSched] = useState(initialScheduledSessionId)

  if (initialTemplateId !== prevInitialTpl) {
    setPrevInitialTpl(initialTemplateId)
    if (initialTemplateId && BIKE_TEMPLATES_BY_ID[initialTemplateId]) {
      setSelectedTplId(initialTemplateId)
    }
  }
  if (initialScheduledSessionId !== prevInitialSched) {
    setPrevInitialSched(initialScheduledSessionId)
    setLinkedScheduledId(initialScheduledSessionId)
  }

  // Live guided Concept2 BikeErg timer
  const [guidedRunning, setGuidedRunning] = useState(false)
  const [guidedPaused, setGuidedPaused] = useState(false)
  const [guidedElapsedSec, setGuidedElapsedSec] = useState(0)
  const lastPhaseIndexRef = useRef<number>(0)

  const activeTpl: BikeWorkoutTemplate =
    BIKE_TEMPLATES_BY_ID[selectedTplId] ?? BIKE_WORKOUT_LIBRARY[0]

  // Quick PM5 logger form
  const [showLogForm, setShowLogForm] = useState(false)
  const [durationMin, setDurationMin] = useState(String(activeTpl.durationMin))
  const [avgWatts, setAvgWatts] = useState('95')
  const [distanceKm, setDistanceKm] = useState('')
  const [avgHr, setAvgHr] = useState(String(Math.round((z2.minBpm + z2.maxBpm) / 2)))
  const [avgRpm, setAvgRpm] = useState('84')
  const [damper, setDamper] = useState('3.5')
  const [notes, setNotes] = useState('')

  const totalGuidedSec = activeTpl.durationMin * 60

  // Compute current phase in guided timer
  let currentPhaseIdx = activeTpl.phases.length - 1
  let phaseLeftSec = 0
  let phaseAcc = 0
  for (let i = 0; i < activeTpl.phases.length; i++) {
    const dur = activeTpl.phases[i].minutes * 60
    if (guidedElapsedSec < phaseAcc + dur) {
      currentPhaseIdx = i
      phaseLeftSec = phaseAcc + dur - guidedElapsedSec
      break
    }
    phaseAcc += dur
  }

  useEffect(() => {
    if (!guidedRunning || guidedPaused) return
    void wakeLockManager.enable()
    const id = window.setInterval(() => {
      setGuidedElapsedSec((prev) => {
        const next = prev + 1
        if (next >= totalGuidedSec) {
          setGuidedRunning(false)
          void wakeLockManager.disable()
          if (useAppStore.getState().settings.soundEnabled) {
            playTimerChime()
          }
          setDurationMin(String(activeTpl.durationMin))
          setShowLogForm(true)
          return totalGuidedSec
        }
        return next
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [guidedRunning, guidedPaused, totalGuidedSec, activeTpl.durationMin])

  // Chime on phase change
  useEffect(() => {
    if (!guidedRunning) {
      lastPhaseIndexRef.current = 0
      return
    }
    if (currentPhaseIdx !== lastPhaseIndexRef.current) {
      lastPhaseIndexRef.current = currentPhaseIdx
      if (settings.soundEnabled) playTimerChime()
    }
  }, [currentPhaseIdx, guidedRunning, settings.soundEnabled])

  const parsedDur = Math.max(1, parseInt(durationMin, 10) || activeTpl.durationMin)
  const parsedWatts = Math.max(30, parseInt(avgWatts, 10) || 95)
  const autoDist = estimateBikeErgDistanceKm(parsedDur, parsedWatts)
  const autoKcal = estimateConcept2Calories(parsedDur, parsedWatts)
  const autoPace = formatPace(bikeErgPaceSecPer1000m(parsedWatts))

  const goalPct = Math.min(100, Math.round((weekBikeMinutes / settings.weeklyBikeGoalMin) * 100))

  return (
    <div className="page-scroll">
      <div className="page-header">
        <div>
          <span className="eyebrow eyebrow-sky">Concept2 BikeErg · PM5</span>
          <h1 className="page-title">Аэробная база и Z2</h1>
        </div>
        <button
          className="btn btn-sky btn-sm"
          onClick={() => {
            setDurationMin(String(activeTpl.durationMin))
            setShowLogForm((v) => !v)
          }}
        >
          <Plus size={15} /> Записать
        </button>
      </div>

      {/* Personalized HR Zone 2 & Weekly Base Card */}
      <div className="card">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div style={{ minWidth: 0, flex: '1 1 200px' }}>
            <span className="eyebrow eyebrow-mint">
              Зона жиросжигания ({settings.age} лет · ЧССмакс ~{maxHr})
            </span>
            <div className="row-gap" style={{ marginTop: 4 }}>
              <Heart size={20} style={{ color: 'var(--accent-mint-text)', flexShrink: 0 }} />
              <span
                className="tabular"
                style={{ fontSize: 'var(--fs-metric)', fontWeight: 800, color: 'var(--accent-mint-text)' }}
              >
                {z2.minBpm} – {z2.maxBpm} уд/мин
              </span>
            </div>
          </div>
          <span className="badge badge-sky tabular">
            {weekBikeMinutes}/{settings.weeklyBikeGoalMin} мин
          </span>
        </div>

        <div className="rest-progress-track" style={{ height: 7, marginTop: 0 }}>
          <div
            className="rest-progress-fill"
            style={{ width: `${goalPct}%`, background: 'var(--accent-sky)' }}
          />
        </div>

        <div className="row-between label-xs" style={{ flexWrap: 'wrap', gap: 4 }}>
          <span>На этой неделе: ~{weekBikeKcal} ккал на BikeErg</span>
          <span>Damper: 3–4 (DF 85–100)</span>
        </div>

        {/* Compact HR Zone Reference */}
        <div className="grid-3" style={{ gap: 6 }}>
          {hrZones.slice(0, 3).map((z) => (
            <div key={z.zone} className="card-subtle" style={{ padding: '9px 7px', gap: 3 }}>
              <div
                className="label-xs"
                style={{
                  fontSize: 'var(--fs-compact)',
                  fontWeight: 800,
                  color:
                    z.zone === 2
                      ? 'var(--accent-mint-text)'
                      : z.zone === 1
                        ? 'var(--accent-sky-text)'
                        : 'var(--accent-amber-text)',
                }}
              >
                {z.shortLabel} · {z.zone === 1 ? 'Восст.' : z.zone === 2 ? 'Жир.' : 'Темп'}
              </div>
              <div className="tabular" style={{ fontWeight: 800, fontSize: 'var(--fs-sm)' }}>
                {z.minBpm}–{z.maxBpm}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Guided BikeErg Timer */}
      {guidedRunning && (
        <div
          className="card"
          style={{
            background: 'var(--accent-sky-soft)',
            borderColor: 'var(--accent-sky)',
          }}
        >
          <div className="row-between" style={{ flexWrap: 'wrap' }}>
            <span className="badge badge-sky">
              Фаза {currentPhaseIdx + 1}/{activeTpl.phases.length} · Z
              {activeTpl.phases[currentPhaseIdx].zone}
            </span>
            <span className="tabular" style={{ fontWeight: 800, fontSize: 'var(--fs-metric)' }}>
              {Math.floor(phaseLeftSec / 60)}:{String(phaseLeftSec % 60).padStart(2, '0')}
            </span>
          </div>

          <div>
            <div style={{ fontWeight: 800, fontSize: 'var(--fs-card-title)' }}>
              {activeTpl.phases[currentPhaseIdx].label}
            </div>
            <p className="body-sm" style={{ marginTop: 3, color: 'var(--text-primary)' }}>
              {activeTpl.phases[currentPhaseIdx].cue}
            </p>
            <div className="row-gap label-xs" style={{ marginTop: 6, fontWeight: 700, flexWrap: 'wrap' }}>
              <span>RPM: {activeTpl.phases[currentPhaseIdx].rpmTarget}</span>
              <span>· Damper: {activeTpl.phases[currentPhaseIdx].damper}</span>
              <span>
                · Всего: {Math.floor(guidedElapsedSec / 60)}:
                {String(guidedElapsedSec % 60).padStart(2, '0')} / {activeTpl.durationMin}:00
              </span>
            </div>
          </div>

          <div className="row-gap" style={{ flexWrap: 'wrap' }}>
            <button
              className="btn btn-tonal btn-sm"
              style={{ flex: '1 1 120px' }}
              onClick={() => setGuidedPaused((p) => !p)}
            >
              {guidedPaused ? <Play size={15} /> : <Pause size={15} />}
              {guidedPaused ? 'Продолжить' : 'Пауза'}
            </button>
            <button
              className="btn btn-sky btn-sm"
              style={{ flex: '1 1 160px' }}
              onClick={() => {
                const minsDone = Math.max(1, Math.round(guidedElapsedSec / 60))
                setGuidedRunning(false)
                setGuidedPaused(false)
                void wakeLockManager.disable()
                setDurationMin(String(minsDone))
                setShowLogForm(true)
              }}
            >
              <Square size={14} /> Завершить
            </button>
          </div>
        </div>
      )}

      {/* Quick PM5 Log Form */}
      {showLogForm && (
        <div className="card">
          <div className="row-between">
            <h2 className="section-title">Записать заезд (PM5)</h2>
            <button className="label-xs" style={{ fontWeight: 700 }} onClick={() => setShowLogForm(false)}>
              Скрыть
            </button>
          </div>

          <div className="grid-2">
            <div className="field-group">
              <label className="field-label">Минуты</label>
              <input
                className="field-input tabular"
                inputMode="numeric"
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label">Средние Ватты (PM5)</label>
              <input
                className="field-input tabular"
                inputMode="numeric"
                value={avgWatts}
                onChange={(e) => setAvgWatts(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label">Средний пульс (уд/м)</label>
              <input
                className="field-input tabular"
                inputMode="numeric"
                value={avgHr}
                onChange={(e) => setAvgHr(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label">Дистанция км (авто: {autoDist})</label>
              <input
                className="field-input tabular"
                inputMode="decimal"
                placeholder={String(autoDist)}
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label">Каденс (RPM)</label>
              <input
                className="field-input tabular"
                inputMode="numeric"
                value={avgRpm}
                onChange={(e) => setAvgRpm(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label">Damper (1–10)</label>
              <input
                className="field-input tabular"
                inputMode="decimal"
                value={damper}
                onChange={(e) => setDamper(e.target.value)}
              />
            </div>
          </div>

          <div className="card-subtle" style={{ padding: '10px 12px' }}>
            <div className="row-between label-xs" style={{ flexWrap: 'wrap', gap: 4 }}>
              <span>Расчёт PM5 по мощности:</span>
              <span className="tabular" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                {autoPace}/1000м · ~{autoKcal} ккал
              </span>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">Заметка (самочувствие, ноги)</label>
            <input
              className="field-input"
              placeholder="Например: легко в Z2, ноги свежие"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <button
            className="btn btn-mint btn-full"
            onClick={() => {
              const dist = parseFloat(distanceKm.replace(',', '.')) || autoDist
              logBikeSession({
                scheduledSessionId: linkedScheduledId,
                templateId: activeTpl.id,
                title: activeTpl.title,
                kind: activeTpl.kind,
                durationMin: parsedDur,
                distanceKm: dist,
                avgWatts: parsedWatts,
                avgHr: parseInt(avgHr, 10) || undefined,
                avgRpm: parseInt(avgRpm, 10) || undefined,
                damper: parseFloat(damper.replace(',', '.')) || undefined,
                notes: notes.trim() || undefined,
              })
              setShowLogForm(false)
              setDistanceKm('')
              setNotes('')
              setLinkedScheduledId(undefined)
              onClearInitial?.()
            }}
          >
            <CheckCircle2 size={18} /> Сохранить заезд
          </button>
        </div>
      )}

      {/* Structured Concept2 BikeErg Library */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 className="section-title">Тренировки Concept2 BikeErg</h2>
        {BIKE_WORKOUT_LIBRARY.map((tpl) => {
          const isSelected = tpl.id === activeTpl.id
          return (
            <div
              key={tpl.id}
              className="card"
              style={{
                borderColor: isSelected ? 'var(--accent-sky)' : 'var(--border-subtle)',
                padding: 15,
              }}
              onClick={() => setSelectedTplId(tpl.id)}
            >
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="row-gap" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <span className="badge badge-sky">{tpl.zoneLabel}</span>
                    <span className="label-xs tabular" style={{ fontWeight: 700 }}>
                      <Clock size={13} style={{ verticalAlign: 'middle' }} /> {tpl.durationMin} мин
                    </span>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 'var(--fs-card-title)', marginTop: 5, lineHeight: 1.25 }}>
                    {tpl.title}
                  </div>
                  <div className="body-sm" style={{ marginTop: 3 }}>
                    {tpl.subtitle}
                  </div>
                </div>
                <Bike size={20} style={{ color: 'var(--accent-sky-text)', flexShrink: 0 }} />
              </div>

              <div className="row-gap label-xs" style={{ flexWrap: 'wrap', gap: 10 }}>
                <span>Damper {tpl.damperRange}</span>
                <span>· {tpl.rpmRange}</span>
                <span>· {tpl.paceTargetPer1000m}</span>
              </div>

              {isSelected && (
                <>
                  <p className="body-sm">{tpl.benefits}</p>
                  <div className="card-subtle" style={{ gap: 8 }}>
                    {tpl.phases.map((p, i) => (
                      <div key={i} className="row-between" style={{ alignItems: 'flex-start' }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 'var(--fs-sm)' }}>
                            {p.label} ({p.minutes} мин)
                          </div>
                          <div className="label-xs">{p.cue}</div>
                        </div>
                        <span className="badge badge-neutral">Z{p.zone}</span>
                      </div>
                    ))}
                  </div>
                  <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                    <button
                      className="btn btn-sky btn-sm"
                      style={{ flex: '1 1 170px' }}
                      onClick={(e) => {
                        e.stopPropagation()
                        unlockAudioForIos()
                        setGuidedElapsedSec(0)
                        setGuidedPaused(false)
                        setGuidedRunning(true)
                      }}
                    >
                      <Play size={15} /> Запустить гид-таймер
                    </button>
                    <button
                      className="btn btn-tonal btn-sm"
                      style={{ flex: '1 1 120px' }}
                      onClick={(e) => {
                        e.stopPropagation()
                        setDurationMin(String(tpl.durationMin))
                        setShowLogForm(true)
                      }}
                    >
                      Записать в лог
                    </button>
                  </div>
                </>
              )}
            </div>
          )
        })}
      </div>

      {/* BikeErg History */}
      {bikeSessions.length > 0 && (
        <div className="card">
          <h2 className="section-title">История Concept2 ({bikeSessions.length})</h2>
          {bikeSessions.slice(0, 12).map((b) => (
            <div key={b.id} className="card-subtle">
              <div className="row-between">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="label-xs">{formatRuDate(b.date)}</div>
                  <div style={{ fontWeight: 700, fontSize: 'var(--fs-item-title)', marginTop: 2 }}>
                    {b.title}
                  </div>
                </div>
                <button
                  className="btn-icon"
                  style={{ width: 36, height: 36 }}
                  onClick={() => deleteBikeSession(b.id)}
                  aria-label="Удалить заезд"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="row-gap label-xs tabular" style={{ flexWrap: 'wrap', gap: 10 }}>
                <span>{b.durationMin} мин</span>
                <span>· {b.distanceKm} км</span>
                <span>
                  <Zap size={11} style={{ verticalAlign: 'middle' }} /> {b.avgWatts} Вт
                </span>
                {b.avgHr && (
                  <span>
                    <Heart size={11} style={{ verticalAlign: 'middle' }} /> {b.avgHr} уд/м
                  </span>
                )}
                <span>
                  <Flame size={11} style={{ verticalAlign: 'middle' }} /> ~{b.caloriesEst} ккал
                </span>
              </div>
              {b.notes && <div className="body-sm">{b.notes}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
