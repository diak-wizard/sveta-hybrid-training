import { useState } from 'react'
import { ANATOMICAL_REGIONS, formatNum } from '../engine/trainingEngine'
import type { AnatomicalRegion, AnatomicalRegionStatus, RecoveryStatus } from '../types/models'

interface AnatomicalAtlasProps {
  anatomy: Record<AnatomicalRegion, AnatomicalRegionStatus>
}

function fillForStatus(status: RecoveryStatus, selected: boolean): string {
  const alpha = selected ? 0.92 : 0.72
  if (status === 'fatigued') return `hsla(12, 77%, 58%, ${alpha})`
  if (status === 'recovering') return `hsla(38, 78%, 54%, ${alpha})`
  return `hsla(156, 56%, 45%, ${alpha})`
}

function statusBadge(status: RecoveryStatus): { label: string; cls: string } {
  if (status === 'fatigued') return { label: 'Устала · отдых', cls: 'badge-coral' }
  if (status === 'recovering') return { label: 'Восстанавливается', cls: 'badge-amber' }
  return { label: 'Свежая · готова', cls: 'badge-mint' }
}

/**
 * Скульптурный анатомический атлас восстановления (17 зон, вид спереди и сзади).
 * Разделяет пучки дельт (передняя / средняя / задняя) и зоны спины (трапеции / широчайшие / середина / поясница).
 */
export function AnatomicalAtlas({ anatomy }: AnatomicalAtlasProps) {
  const [selected, setSelected] = useState<AnatomicalRegion>('glutes')
  const [sideFilter, setSideFilter] = useState<'all' | 'front' | 'back'>('all')

  const active = anatomy[selected]
  const badge = statusBadge(active.status)

  const chipRegions = ANATOMICAL_REGIONS.filter((r) =>
    sideFilter === 'all' ? true : sideFilter === 'front' ? r.isFront : !r.isFront,
  )

  const regionStyle = (region: AnatomicalRegion) => {
    const st = anatomy[region]?.status ?? 'fresh'
    const isSel = selected === region
    return {
      fill: fillForStatus(st, isSel),
      stroke: isSel ? '#ffffff' : 'rgba(255,255,255,0.22)',
      strokeWidth: isSel ? 1.8 : 0.7,
      cursor: 'pointer' as const,
      transition: 'fill 0.2s ease, stroke-width 0.15s ease',
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div>
          <span className="eyebrow">Анатомия · 17 зон</span>
          <h2 className="section-title" style={{ marginTop: 2 }}>
            Карта восстановления мышц
          </h2>
        </div>
        <div className="row-gap" style={{ gap: 6, flexWrap: 'wrap' }}>
          <span className="badge badge-mint">Свежая</span>
          <span className="badge badge-amber">Восст.</span>
          <span className="badge badge-coral">Устала</span>
        </div>
      </div>

      {/* Smooth Vector Front & Back Silhouettes */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 10,
          background: 'var(--bg-elevated)',
          borderRadius: 16,
          padding: '12px 8px 8px',
        }}
      >
        {/* ─── FRONT VIEW ─── */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <span className="label-xs" style={{ fontWeight: 700 }}>
            СПЕРЕДИ
          </span>
          <svg viewBox="0 0 140 270" width="100%" style={{ maxWidth: 162, height: 'auto' }}>
            {/* Silhouette outline */}
            <path
              d="M70 12 C79 12 84 19 84 28 C84 36 79 42 75 44 L76 50 C88 52 100 57 105 68 L113 106 L119 142 C119 146 114 148 111 144 L103 114 L96 86 L92 126 C95 140 101 154 99 175 L93 218 L90 256 C89 261 82 261 81 255 L78 216 L73 166 L70 156 L67 166 L62 216 L59 255 C58 261 51 261 50 256 L47 218 L41 175 C39 154 45 140 48 126 L44 86 L37 114 L29 144 C26 148 21 146 21 142 L27 106 L35 68 C40 57 52 52 64 50 L65 44 C61 42 56 36 56 28 C56 19 61 12 70 12 Z"
              fill="rgba(148,163,184,0.12)"
              stroke="rgba(148,163,184,0.28)"
              strokeWidth="1.2"
            />

            {/* Upper Chest */}
            <path
              d="M52 58 Q70 54 88 58 Q87 67 70 67 Q53 67 52 58 Z"
              {...regionStyle('upper_chest')}
              onClick={() => setSelected('upper_chest')}
            />
            {/* Mid Chest */}
            <path
              d="M50 69 Q60 68 69 70 L69 83 Q58 86 50 78 Z"
              {...regionStyle('mid_chest')}
              onClick={() => setSelected('mid_chest')}
            />
            <path
              d="M90 69 Q80 68 71 70 L71 83 Q82 86 90 78 Z"
              {...regionStyle('mid_chest')}
              onClick={() => setSelected('mid_chest')}
            />

            {/* Front Delts */}
            <path
              d="M42 58 Q49 55 51 64 Q49 74 42 74 Q39 66 42 58 Z"
              {...regionStyle('front_delts')}
              onClick={() => setSelected('front_delts')}
            />
            <path
              d="M98 58 Q91 55 89 64 Q91 74 98 74 Q101 66 98 58 Z"
              {...regionStyle('front_delts')}
              onClick={() => setSelected('front_delts')}
            />

            {/* Side Delts */}
            <path
              d="M35 65 Q39 58 43 60 Q40 72 39 81 Q33 78 35 65 Z"
              {...regionStyle('side_delts')}
              onClick={() => setSelected('side_delts')}
            />
            <path
              d="M105 65 Q101 58 97 60 Q100 72 101 81 Q107 78 105 65 Z"
              {...regionStyle('side_delts')}
              onClick={() => setSelected('side_delts')}
            />

            {/* Biceps */}
            <path
              d="M34 83 Q41 82 43 92 Q41 107 35 110 Q29 104 34 83 Z"
              {...regionStyle('biceps')}
              onClick={() => setSelected('biceps')}
            />
            <path
              d="M106 83 Q99 82 97 92 Q99 107 105 110 Q111 104 106 83 Z"
              {...regionStyle('biceps')}
              onClick={() => setSelected('biceps')}
            />

            {/* Forearms */}
            <path
              d="M28 113 Q34 111 36 119 L31 141 Q26 142 24 137 Z"
              {...regionStyle('forearms')}
              onClick={() => setSelected('forearms')}
            />
            <path
              d="M112 113 Q106 111 104 119 L109 141 Q114 142 116 137 Z"
              {...regionStyle('forearms')}
              onClick={() => setSelected('forearms')}
            />

            {/* Abs / Core */}
            <path
              d="M57 87 Q70 85 83 87 L81 134 Q70 142 59 134 Z"
              {...regionStyle('abs')}
              onClick={() => setSelected('abs')}
            />

            {/* Quads */}
            <path
              d="M46 148 Q57 146 66 158 L62 209 Q53 213 46 205 Q41 178 46 148 Z"
              {...regionStyle('quads')}
              onClick={() => setSelected('quads')}
            />
            <path
              d="M94 148 Q83 146 74 158 L78 209 Q87 213 94 205 Q99 178 94 148 Z"
              {...regionStyle('quads')}
              onClick={() => setSelected('quads')}
            />
          </svg>
        </div>

        {/* ─── BACK VIEW ─── */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <span className="label-xs" style={{ fontWeight: 700 }}>
            СЗАДИ
          </span>
          <svg viewBox="0 0 140 270" width="100%" style={{ maxWidth: 162, height: 'auto' }}>
            {/* Silhouette outline */}
            <path
              d="M70 12 C79 12 84 19 84 28 C84 36 79 42 75 44 L76 50 C88 52 100 57 105 68 L113 106 L119 142 C119 146 114 148 111 144 L103 114 L96 86 L92 126 C95 140 101 154 99 175 L93 218 L90 256 C89 261 82 261 81 255 L78 216 L73 166 L70 156 L67 166 L62 216 L59 255 C58 261 51 261 50 256 L47 218 L41 175 C39 154 45 140 48 126 L44 86 L37 114 L29 144 C26 148 21 146 21 142 L27 106 L35 68 C40 57 52 52 64 50 L65 44 C61 42 56 36 56 28 C56 19 61 12 70 12 Z"
              fill="rgba(148,163,184,0.12)"
              stroke="rgba(148,163,184,0.28)"
              strokeWidth="1.2"
            />

            {/* Traps */}
            <path
              d="M64 46 L76 46 L90 58 L70 76 L50 58 Z"
              {...regionStyle('traps')}
              onClick={() => setSelected('traps')}
            />

            {/* Rear Delts */}
            <path
              d="M36 62 Q43 56 50 61 Q48 74 41 79 Q34 74 36 62 Z"
              {...regionStyle('rear_delts')}
              onClick={() => setSelected('rear_delts')}
            />
            <path
              d="M104 62 Q97 56 90 61 Q92 74 99 79 Q106 74 104 62 Z"
              {...regionStyle('rear_delts')}
              onClick={() => setSelected('rear_delts')}
            />

            {/* Mid Back */}
            <path
              d="M55 72 L70 78 L85 72 L82 103 L70 107 L58 103 Z"
              {...regionStyle('mid_back')}
              onClick={() => setSelected('mid_back')}
            />

            {/* Lats */}
            <path
              d="M46 77 L56 76 L57 110 L49 116 Q44 98 46 77 Z"
              {...regionStyle('lats')}
              onClick={() => setSelected('lats')}
            />
            <path
              d="M94 77 L84 76 L83 110 L91 116 Q96 98 94 77 Z"
              {...regionStyle('lats')}
              onClick={() => setSelected('lats')}
            />

            {/* Lower Back */}
            <path
              d="M55 109 Q70 113 85 109 L86 131 Q70 135 54 131 Z"
              {...regionStyle('lower_back')}
              onClick={() => setSelected('lower_back')}
            />

            {/* Triceps */}
            <path
              d="M33 82 Q40 80 43 92 Q41 108 35 111 Q28 104 33 82 Z"
              {...regionStyle('triceps')}
              onClick={() => setSelected('triceps')}
            />
            <path
              d="M107 82 Q100 80 97 92 Q99 108 105 111 Q112 104 107 82 Z"
              {...regionStyle('triceps')}
              onClick={() => setSelected('triceps')}
            />

            {/* Glutes */}
            <path
              d="M46 134 Q59 132 69 138 L69 164 Q54 170 44 157 Q42 145 46 134 Z"
              {...regionStyle('glutes')}
              onClick={() => setSelected('glutes')}
            />
            <path
              d="M94 134 Q81 132 71 138 L71 164 Q86 170 96 157 Q98 145 94 134 Z"
              {...regionStyle('glutes')}
              onClick={() => setSelected('glutes')}
            />

            {/* Hamstrings */}
            <path
              d="M47 167 Q57 170 67 168 L64 210 Q54 213 48 205 Z"
              {...regionStyle('hamstrings')}
              onClick={() => setSelected('hamstrings')}
            />
            <path
              d="M93 167 Q83 170 73 168 L76 210 Q86 213 92 205 Z"
              {...regionStyle('hamstrings')}
              onClick={() => setSelected('hamstrings')}
            />

            {/* Calves */}
            <path
              d="M49 216 Q56 214 61 218 L58 250 Q53 252 50 247 Z"
              {...regionStyle('calves')}
              onClick={() => setSelected('calves')}
            />
            <path
              d="M91 216 Q84 214 79 218 L82 250 Q87 252 90 247 Z"
              {...regionStyle('calves')}
              onClick={() => setSelected('calves')}
            />
          </svg>
        </div>
      </div>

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
