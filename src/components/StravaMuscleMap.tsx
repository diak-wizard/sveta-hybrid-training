import { useId } from 'react'
import { FEMALE_ANATOMY_SVG } from '../data/anatomyPaths'
import type { AnatomicalRegion, RecoveryStatus } from '../types/models'

export type MuscleMapMode = 'focus' | 'recovery'

interface StravaMuscleMapProps {
  mode: MuscleMapMode
  focusMap?: Partial<Record<AnatomicalRegion, number>>
  recoveryMap?: Partial<Record<AnatomicalRegion, RecoveryStatus>>
  selected?: AnatomicalRegion | null
  onSelectRegion?: (region: AnatomicalRegion) => void
  compact?: boolean
  legendLabel?: string
}

function lerpHex(c1: string, c2: string, t: number): string {
  const k = Math.min(1, Math.max(0, t))
  const r1 = parseInt(c1.slice(1, 3), 16)
  const g1 = parseInt(c1.slice(3, 5), 16)
  const b1 = parseInt(c1.slice(5, 7), 16)
  const r2 = parseInt(c2.slice(1, 3), 16)
  const g2 = parseInt(c2.slice(3, 5), 16)
  const b2 = parseInt(c2.slice(5, 7), 16)
  const r = Math.round(r1 + (r2 - r1) * k)
  const g = Math.round(g1 + (g2 - g1) * k)
  const b = Math.round(b1 + (b2 - b1) * k)
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
}

function focusStops(intensity: number): [string, string, string] {
  if (intensity <= 0.04) return ['#434750', '#353941', '#2E323A']
  // Нелинейная кривая Strava: умеренный объём — дымчатая бронза, высокий — огненное пламя
  const t = Math.pow(Math.min(1, Math.max(0, intensity)), 1.35)
  if (t < 0.42) {
    const k = t / 0.42
    return [
      lerpHex('#5C3F2E', '#BD5B1E', k),
      lerpHex('#493124', '#8F3E12', k),
      lerpHex('#38261C', '#5E260A', k),
    ]
  }
  const k = (t - 0.42) / 0.58
  return [
    lerpHex('#C46020', '#FF9A2A', k),
    lerpHex('#9A4010', '#FC4C02', k),
    lerpHex('#6B2809', '#BE3200', k),
  ]
}

function recoveryStops(status: RecoveryStatus | undefined, active: boolean): [string, string, string] {
  if (!active && status === 'fresh') return ['#434750', '#353941', '#2E323A']
  if (status === 'fatigued') return ['#FF8B6A', '#E6522C', '#9E2E14']
  if (status === 'recovering') return ['#FFD37A', '#E09B2A', '#8F5F11']
  return ['#6FE3BA', '#2EA87E', '#195F47']
}

/**
 * Скульптурная анатомическая карта в стиле Strava (атлетичный женский силуэт, Спереди + Сзади).
 * Поддерживает режим «Фокус» (дымчатая бронза → огненно-оранжевое пламя) и «Статус восстановления».
 */
export function StravaMuscleMap({
  mode,
  focusMap = {},
  recoveryMap = {},
  selected = null,
  onSelectRegion,
  compact = false,
  legendLabel,
}: StravaMuscleMapProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const label = legendLabel ?? (mode === 'focus' ? 'Фокус' : 'Статус')

  const renderSide = (
    pads: typeof FEMALE_ANATOMY_SVG.frontPads,
    offsetX: number,
    sideKey: string,
  ) => {
    const gradients: Array<{ id: string; stops: [string, string, string] }> = []
    const paths = pads.map((pad, idx) => {
      const gid = `${uid}-${sideKey}-${pad.region}-${idx}`
      const intensity = focusMap[pad.region] ?? 0
      const stops =
        mode === 'focus'
          ? focusStops(intensity)
          : recoveryStops(recoveryMap[pad.region], intensity > 0.04 || recoveryMap[pad.region] !== 'fresh')
      gradients.push({ id: gid, stops })
      const isSel = selected === pad.region
      return (
        <path
          key={gid}
          d={pad.d}
          fill={`url(#${gid})`}
          stroke={isSel ? '#FFFFFF' : 'none'}
          strokeWidth={isSel ? 1.45 : 0}
          strokeLinejoin="round"
          style={onSelectRegion ? { cursor: 'pointer' } : undefined}
          onClick={onSelectRegion ? () => onSelectRegion(pad.region) : undefined}
        />
      )
    })

    return (
      <g transform={`translate(${offsetX},0)`}>
        <defs>
          {gradients.map((g) => (
            <radialGradient key={g.id} id={g.id} cx="50%" cy="48%" r="62%">
              <stop offset="0%" stopColor={g.stops[0]} />
              <stop offset="58%" stopColor={g.stops[1]} />
              <stop offset="100%" stopColor={g.stops[2]} />
            </radialGradient>
          ))}
        </defs>
        <path
          d={FEMALE_ANATOMY_SVG.head}
          fill="#22252B"
          stroke="#969CA6"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <path
          d={FEMALE_ANATOMY_SVG.body}
          fill="#22252B"
          stroke="#969CA6"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        {paths}
      </g>
    )
  }

  return (
    <div
      style={{
        position: 'relative',
        background: '#141517',
        border: '1px solid #262930',
        borderRadius: 20,
        padding: compact ? '8px 6px 28px' : '10px 6px 32px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
      }}
    >
      <svg
        viewBox={FEMALE_ANATOMY_SVG.viewBox}
        style={{
          width: '100%',
          maxHeight: compact ? 240 : 340,
          height: 'auto',
          display: 'block',
        }}
        role="img"
        aria-label="Анатомическая карта мышц"
      >
        {renderSide(FEMALE_ANATOMY_SVG.frontPads, FEMALE_ANATOMY_SVG.frontOffsetX, 'f')}
        {renderSide(FEMALE_ANATOMY_SVG.backPads, FEMALE_ANATOMY_SVG.backOffsetX, 'b')}
      </svg>

      <div
        style={{
          display: 'flex',
          width: '100%',
          justifyContent: 'space-around',
          fontSize: 'var(--fs-compact)',
          color: '#9AA2B1',
          fontWeight: 600,
          marginTop: 2,
        }}
      >
        <span>Спереди</span>
        <span>Сзади</span>
      </div>

      {/* Фирменная пилюля-легенда как в Strava */}
      <div
        style={{
          position: 'absolute',
          left: 10,
          bottom: 8,
          background: 'rgba(32,36,46,0.92)',
          border: '1px solid #343946',
          borderRadius: 99,
          padding: '4px 10px',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 7,
          fontSize: 11,
          fontWeight: 700,
          color: '#E7EAF0',
        }}
      >
        {mode === 'focus' ? (
          <span
            style={{
              width: 30,
              height: 6,
              borderRadius: 3,
              background: 'linear-gradient(90deg, #434750, #8F3E12, #FC4C02, #FF9A2A)',
            }}
          />
        ) : (
          <span style={{ display: 'inline-flex', gap: 4 }}>
            <i style={{ width: 7, height: 7, borderRadius: '50%', background: '#2EA87E', display: 'inline-block' }} />
            <i style={{ width: 7, height: 7, borderRadius: '50%', background: '#E09B2A', display: 'inline-block' }} />
            <i style={{ width: 7, height: 7, borderRadius: '50%', background: '#E6522C', display: 'inline-block' }} />
          </span>
        )}
        <span>{label}</span>
      </div>
    </div>
  )
}
