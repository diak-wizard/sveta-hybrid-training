import { useMemo, useState } from 'react'
import { ANATOMICAL_REGIONS, formatNum } from '../engine/trainingEngine'
import type { AnatomicalRegion, AnatomicalRegionStatus, RecoveryStatus } from '../types/models'
import { StravaMuscleMap, type MuscleMapMode } from './StravaMuscleMap'

interface AnatomicalAtlasProps {
  anatomy: Record<AnatomicalRegion, AnatomicalRegionStatus>
}

function statusBadge(status: RecoveryStatus): { label: string; cls: string } {
  if (status === 'fatigued') return { label: 'Устала · отдых', cls: 'badge-coral' }
  if (status === 'recovering') return { label: 'Восстанавливается', cls: 'badge-amber' }
  return { label: 'Свежая · готова', cls: 'badge-mint' }
}

/**
 * Скульптурный анатомический атлас в стиле Strava (17 зон, атлетичный женский силуэт).
 * Переключается между режимом «Фокус (7 дн.)» и «Восстановление».
 */
export function AnatomicalAtlas({ anatomy }: AnatomicalAtlasProps) {
  const [selected, setSelected] = useState<AnatomicalRegion>('glutes')
  const [mode, setMode] = useState<MuscleMapMode>('focus')
  const [sideFilter, setSideFilter] = useState<'all' | 'front' | 'back'>('all')

  const active = anatomy[selected]
  const badge = statusBadge(active.status)

  const focusMap = useMemo(() => {
    const out: Partial<Record<AnatomicalRegion, number>> = {}
    const vals = ANATOMICAL_REGIONS.map((r) => anatomy[r.region]?.weeklySets ?? 0)
    const maxSets = Math.max(6, ...vals)
    for (const r of ANATOMICAL_REGIONS) {
      const s = anatomy[r.region]?.weeklySets ?? 0
      out[r.region] = s < 0.25 ? 0 : Math.min(1, s / maxSets)
    }
    return out
  }, [anatomy])

  const recoveryMap = useMemo(() => {
    const out: Partial<Record<AnatomicalRegion, RecoveryStatus>> = {}
    for (const r of ANATOMICAL_REGIONS) {
      out[r.region] = anatomy[r.region]?.status ?? 'fresh'
    }
    return out
  }, [anatomy])

  const chipRegions = ANATOMICAL_REGIONS.filter((r) =>
    sideFilter === 'all' ? true : sideFilter === 'front' ? r.isFront : !r.isFront,
  )

  return (
    <div className="card">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div>
          <span className="eyebrow">Анатомия · 17 зон</span>
          <h2 className="section-title" style={{ marginTop: 2 }}>
            Атлас мышц
          </h2>
        </div>
        <div className="row-gap" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button
            className={`chip-btn ${mode === 'focus' ? 'active' : ''}`}
            onClick={() => setMode('focus')}
          >
            Фокус (7 дн.)
          </button>
          <button
            className={`chip-btn ${mode === 'recovery' ? 'active' : ''}`}
            onClick={() => setMode('recovery')}
          >
            Восстановление
          </button>
        </div>
      </div>

      <StravaMuscleMap
        mode={mode}
        focusMap={focusMap}
        recoveryMap={recoveryMap}
        selected={selected}
        onSelectRegion={setSelected}
      />

      {/* Selected Region Detail Strip */}
      <div className="card-subtle">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
          <div style={{ minWidth: 0, flex: '1 1 180px' }}>
            <div style={{ fontWeight: 700, fontSize: 'var(--fs-card-title)' }}>{active.labelRu}</div>
            <div className="label-xs" style={{ marginTop: 2 }}>
              {active.hoursSinceLast === null
                ? 'За последние дни не нагружалась'
                : `Последняя нагрузка: ${active.hoursSinceLast} ч назад`}
              {' · '}
              {formatNum(active.weeklySets)} подх. за 7 дн.
            </div>
          </div>
          <span className={`badge ${badge.cls}`}>{badge.label}</span>
        </div>
        <p className="body-sm">{active.hintRu}</p>
      </div>

      {/* Filter + Region Chips */}
      <div className="row-gap" style={{ gap: 6 }}>
        {(['all', 'front', 'back'] as const).map((f) => (
          <button
            key={f}
            className={`chip-btn ${sideFilter === f ? 'active' : ''}`}
            onClick={() => setSideFilter(f)}
          >
            {f === 'all' ? 'Все 17' : f === 'front' ? 'Спереди' : 'Сзади'}
          </button>
        ))}
      </div>

      <div className="h-scroll">
        {chipRegions.map((meta) => {
          const st = anatomy[meta.region]
          const dotColor =
            st.status === 'fatigued'
              ? 'var(--accent-coral)'
              : st.status === 'recovering'
                ? 'var(--accent-amber)'
                : 'var(--accent-mint)'
          return (
            <button
              key={meta.region}
              className={`chip-btn ${selected === meta.region ? 'active' : ''}`}
              onClick={() => setSelected(meta.region)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: dotColor,
                  flexShrink: 0,
                }}
              />
              {meta.labelRu}
            </button>
          )
        })}
      </div>
    </div>
  )
}
