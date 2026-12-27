import { useMemo, useState } from 'react'
import { Trash2 } from 'lucide-react'
import {
  buildBodyCompositionTrend,
  calculateFemaleBodyComposition,
  formatNum,
  formatRuDate,
  todayIso,
} from '../engine/trainingEngine'
import { useAppStore } from '../store/useAppStore'

const ZONE_META = [
  { label: 'Атлет', color: '#38BDF8' },
  { label: 'Фитнес', color: '#34D399' },
  { label: 'Норма', color: '#FBBF24' },
  { label: 'Выше', color: '#FC4C02' },
] as const

function parseOptNum(raw: string): number | undefined {
  const n = parseFloat(raw.replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : undefined
}

function fmtSignedDelta(delta: number, unit: string): string {
  const sign = delta > 0.001 ? '+' : delta < -0.001 ? '−' : ''
  return `${sign}${formatNum(Math.abs(delta))} ${unit}`
}

function DualAxisOverlaySvg(props: {
  bfPoints: Array<{ date: string; value: number }>
  weightPoints: Array<{ date: string; value: number }>
}) {
  const { bfPoints, weightPoints } = props
  const allDates = useMemo(() => {
    const set = new Set<string>()
    bfPoints.forEach((p) => set.add(p.date))
    weightPoints.forEach((p) => set.add(p.date))
    return Array.from(set).sort().slice(-24)
  }, [bfPoints, weightPoints])

  if (allDates.length === 0) {
    return (
      <div
        className="body-sm"
        style={{
          textAlign: 'center',
          padding: '18px 8px',
          background: 'var(--bg-elevated)',
          borderRadius: 12,
        }}
      >
        Сохрани первые замеры (% жира и вес) — здесь появится наложенный график динамики
      </div>
    )
  }

  const dSet = new Set(allDates)
  const bf = bfPoints.filter((p) => dSet.has(p.date)).sort((a, b) => a.date.localeCompare(b.date))
  const wt = weightPoints.filter((p) => dSet.has(p.date)).sort((a, b) => a.date.localeCompare(b.date))

  const padded = (vals: number[]): [number, number] => {
    if (vals.length === 0) return [0, 1]
    const mn = Math.min(...vals)
    const mx = Math.max(...vals)
    const raw = mx - mn
    const pad = raw < 0.05 ? 1.0 : raw * 0.14
    return [mn - pad, mx + pad]
  }

  const [bfMin, bfMax] = padded(bf.map((p) => p.value))
  const [wtMin, wtMax] = padded(wt.map((p) => p.value))
  const bfSpan = Math.max(0.1, bfMax - bfMin)
  const wtSpan = Math.max(0.1, wtMax - wtMin)

  const W = 320
  const H = 152
  const padX = 12
  const padY = 14
  const plotW = W - padX * 2
  const plotH = H - padY * 2

  const toDay = (iso: string) => Math.floor(Date.parse(`${iso}T12:00:00Z`) / 86400000)
  const minDay = toDay(allDates[0])
  const maxDay = toDay(allDates[allDates.length - 1])
  const daySpan = Math.max(1, maxDay - minDay)

  const xFor = (iso: string) =>
    allDates.length === 1 ? padX + plotW * 0.5 : padX + ((toDay(iso) - minDay) / daySpan) * plotW

  const bfCoords = bf.map((p) => ({
    x: xFor(p.date),
    y: padY + plotH * (1 - Math.min(1, Math.max(0, (p.value - bfMin) / bfSpan))),
  }))
  const wtCoords = wt.map((p) => ({
    x: xFor(p.date),
    y: padY + plotH * (1 - Math.min(1, Math.max(0, (p.value - wtMin) / wtSpan))),
  }))

  const bfLineD = bfCoords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ')
  const bfAreaD =
    bfCoords.length >= 2
      ? `${bfLineD} L${bfCoords[bfCoords.length - 1].x.toFixed(1)} ${(padY + plotH).toFixed(1)} L${bfCoords[0].x.toFixed(1)} ${(padY + plotH).toFixed(1)} Z`
      : ''
  const wtLineD = wtCoords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ')

  const bfLast = bf.length > 0 ? bf[bf.length - 1].value : null
  const bfDelta = bf.length >= 2 ? bf[bf.length - 1].value - bf[0].value : null
  const wtLast = wt.length > 0 ? wt[wt.length - 1].value : null
  const wtDelta = wt.length >= 2 ? wt[wt.length - 1].value - wt[0].value : null

  const shortDate = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {/* Legend pills with deltas */}
      <div className="row-gap" style={{ flexWrap: 'wrap', gap: 6 }}>
        {bfLast !== null && (
          <span
            className="badge tabular"
            style={{ background: 'rgba(252,76,2,0.18)', color: '#FF8A3D', fontWeight: 700 }}
          >
            <i style={{ width: 8, height: 8, borderRadius: '50%', background: '#FC4C02', display: 'inline-block', marginRight: 5 }} />
            % жира: {formatNum(bfLast)}%{bfDelta !== null ? ` (${fmtSignedDelta(bfDelta, '%')})` : ''}
          </span>
        )}
        {wtLast !== null && (
          <span
            className="badge tabular"
            style={{ background: 'rgba(52,211,153,0.16)', color: '#34D399', fontWeight: 700 }}
          >
            <i style={{ width: 8, height: 8, borderRadius: '50%', background: '#34D399', display: 'inline-block', marginRight: 5 }} />
            Вес: {formatNum(wtLast)} кг{wtDelta !== null ? ` (${fmtSignedDelta(wtDelta, 'кг')})` : ''}
          </span>
        )}
      </div>

      {/* Dual axis top bounds */}
      <div className="row-between label-xs tabular" style={{ fontSize: 'var(--fs-compact)' }}>
        <span style={{ color: '#FF8A3D' }}>{bf.length ? `Макс: ${formatNum(bfMax)}%` : '% жира: —'}</span>
        <span style={{ color: '#34D399' }}>{wt.length ? `Макс: ${formatNum(wtMax)} кг` : 'Вес: —'}</span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 'auto', display: 'block', background: 'var(--bg-elevated)', borderRadius: 12 }}
        role="img"
        aria-label="Наложенный график процента жира и веса"
      >
        <defs>
          <linearGradient id="sv-bf-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FC4C02" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FC4C02" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((f) => {
          const y = padY + plotH * f
          return (
            <line
              key={f}
              x1={padX}
              x2={W - padX}
              y1={y}
              y2={y}
              stroke="rgba(148,163,184,0.22)"
              strokeWidth="1"
            />
          )
        })}

        {bfAreaD && <path d={bfAreaD} fill="url(#sv-bf-fill)" />}
        {bfCoords.length >= 2 && (
          <path d={bfLineD} fill="none" stroke="#FC4C02" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        )}
        {wtCoords.length >= 2 && (
          <path
            d={wtLineD}
            fill="none"
            stroke="#34D399"
            strokeWidth="2.2"
            strokeDasharray="6 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {bfCoords.map((c, i) => (
          <g key={`bf-${i}`}>
            <circle cx={c.x} cy={c.y} r="4.2" fill="#FC4C02" />
            <circle cx={c.x} cy={c.y} r="1.7" fill="#FFFFFF" />
          </g>
        ))}
        {wtCoords.map((c, i) => (
          <g key={`wt-${i}`}>
            <circle cx={c.x} cy={c.y} r="3.8" fill="#34D399" />
            <circle cx={c.x} cy={c.y} r="1.7" fill="#141517" />
          </g>
        ))}
      </svg>

      {/* Dual axis bottom bounds + dates */}
      <div className="row-between label-xs tabular" style={{ fontSize: 'var(--fs-compact)' }}>
        <span style={{ color: '#FF8A3D' }}>{bf.length ? `Мин: ${formatNum(bfMin)}%` : ''}</span>
        <span style={{ color: '#34D399' }}>{wt.length ? `Мин: ${formatNum(wtMin)} кг` : ''}</span>
      </div>
      <div className="row-between label-xs tabular" style={{ fontSize: 'var(--fs-compact)' }}>
        <span>{shortDate(allDates[0])}</span>
        {(bf.length < 2 || wt.length < 2) && (
          <span style={{ opacity: 0.75 }}>Добавь ещё замер — появится линия</span>
        )}
        {allDates.length > 1 && <span>{shortDate(allDates[allDates.length - 1])}</span>}
      </div>
    </div>
  )
}

export function BodyCompositionCard() {
  const settings = useAppStore((s) => s.settings)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const bodyMeasurements = useAppStore((s) => s.bodyMeasurements)
  const saveBodyMeasurement = useAppStore((s) => s.saveBodyMeasurement)
  const deleteBodyMeasurement = useAppStore((s) => s.deleteBodyMeasurement)

  const latestWaist = useMemo(
    () => [...bodyMeasurements].sort((a, b) => b.date.localeCompare(a.date)).find((m) => m.waistCm)?.waistCm,
    [bodyMeasurements],
  )
  const latestNeck = useMemo(
    () => [...bodyMeasurements].sort((a, b) => b.date.localeCompare(a.date)).find((m) => m.neckCm)?.neckCm,
    [bodyMeasurements],
  )
  const latestHips = useMemo(
    () => [...bodyMeasurements].sort((a, b) => b.date.localeCompare(a.date)).find((m) => m.hipsCm)?.hipsCm,
    [bodyMeasurements],
  )
  const latestWeight = useMemo(
    () => [...bodyMeasurements].sort((a, b) => b.date.localeCompare(a.date)).find((m) => m.weightKg)?.weightKg,
    [bodyMeasurements],
  )

  const [heightDraft, setHeightDraft] = useState(settings.heightCm ? String(settings.heightCm) : '')
  const [waistDraft, setWaistDraft] = useState(latestWaist ? String(latestWaist) : '')
  const [neckDraft, setNeckDraft] = useState(latestNeck ? String(latestNeck) : '')
  const [hipsDraft, setHipsDraft] = useState(latestHips ? String(latestHips) : '')
  const [weightDraft, setWeightDraft] = useState(latestWeight ? String(latestWeight) : '')
  const [notice, setNotice] = useState<string | null>(null)

  const trend = useMemo(
    () => buildBodyCompositionTrend(bodyMeasurements, settings.heightCm),
    [bodyMeasurements, settings.heightCm],
  )

  const liveResult = useMemo(() => {
    const h = parseOptNum(heightDraft) ?? settings.heightCm ?? null
    const wa = parseOptNum(waistDraft) ?? latestWaist ?? null
    const ne = parseOptNum(neckDraft) ?? latestNeck ?? null
    const hi = parseOptNum(hipsDraft) ?? latestHips ?? null
    const wt = parseOptNum(weightDraft) ?? latestWeight ?? null
    return (
      calculateFemaleBodyComposition({
        heightCm: h,
        waistCm: wa,
        neckCm: ne,
        hipsCm: hi,
        weightKg: wt,
      }) ?? (trend.length > 0 ? trend[trend.length - 1].result : null)
    )
  }, [heightDraft, waistDraft, neckDraft, hipsDraft, weightDraft, settings.heightCm, latestWaist, latestNeck, latestHips, latestWeight, trend])

  const bfPoints = useMemo(
    () => trend.map((t) => ({ date: t.date, value: t.result.bodyFatPct })),
    [trend],
  )
  const weightPoints = useMemo(
    () =>
      [...bodyMeasurements]
        .filter((m): m is typeof m & { weightKg: number } => typeof m.weightKg === 'number' && m.weightKg > 0)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((m) => ({ date: m.date, value: m.weightKg })),
    [bodyMeasurements],
  )

  const handleSave = () => {
    const h = parseOptNum(heightDraft)
    const wa = parseOptNum(waistDraft)
    const ne = parseOptNum(neckDraft)
    const hi = parseOptNum(hipsDraft)
    const wt = parseOptNum(weightDraft)
    if (!h && !wa && !ne && !hi && !wt) {
      setNotice('Введи рост, талию, шею и бёдра (см)')
      return
    }
    if (h && h >= 130 && h <= 220) {
      updateSettings({ heightCm: Math.round(h) })
    }
    if (wa || ne || hi || wt) {
      saveBodyMeasurement({
        date: todayIso(),
        weightKg: wt,
        waistCm: wa,
        neckCm: ne,
        hipsCm: hi,
      })
    }
    setNotice(`✓ Сохранено на ${formatRuDate(todayIso())}`)
  }

  return (
    <div className="card">
      <div className="row-between" style={{ alignItems: 'flex-start', gap: 10 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <span className="eyebrow">Состав тела · U.S. Navy</span>
          <h2 className="section-title" style={{ marginTop: 2 }}>
            Процент жира и вес
          </h2>
          <div className="label-xs" style={{ marginTop: 2 }}>
            {liveResult?.methodLabelRu ?? 'Формула U.S. Navy (Hodgdon–Beckett)'}
          </div>
        </div>
        {liveResult && (
          <div
            style={{
              background: `${ZONE_META[liveResult.zoneIndex].color}22`,
              color: ZONE_META[liveResult.zoneIndex].color,
              borderRadius: 12,
              padding: '6px 12px',
              textAlign: 'center',
              flexShrink: 0,
            }}
          >
            <div className="tabular" style={{ fontSize: 'var(--fs-metric)', fontWeight: 800, lineHeight: 1.1 }}>
              {formatNum(liveResult.bodyFatPct)}%
            </div>
            <div style={{ fontSize: 'var(--fs-compact)', fontWeight: 700 }}>{liveResult.categoryLabelRu}</div>
          </div>
        )}
      </div>

      {liveResult && (
        <>
          {/* 4-segment ACE zone bar */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
            {ZONE_META.map((z, idx) => {
              const active = idx === liveResult.zoneIndex
              return (
                <div key={z.label} style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'center' }}>
                  <div
                    style={{
                      width: '100%',
                      height: active ? 8 : 5,
                      borderRadius: 4,
                      background: active ? z.color : `${z.color}40`,
                    }}
                  />
                  <span
                    style={{
                      fontSize: 'var(--fs-compact)',
                      color: active ? z.color : 'var(--text-secondary)',
                      fontWeight: active ? 800 : 500,
                    }}
                  >
                    {z.label}
                  </span>
                </div>
              )
            })}
          </div>

          <div className="grid-3">
            <div className="card-subtle" style={{ padding: '9px 8px', gap: 2 }}>
              <span className="label-xs" style={{ fontSize: 'var(--fs-compact)' }}>Сухая масса</span>
              <span className="tabular" style={{ fontWeight: 800, color: 'var(--accent-mint-text)' }}>
                {liveResult.leanMassKg !== null ? `${formatNum(liveResult.leanMassKg)} кг` : '—'}
              </span>
            </div>
            <div className="card-subtle" style={{ padding: '9px 8px', gap: 2 }}>
              <span className="label-xs" style={{ fontSize: 'var(--fs-compact)' }}>Жировая</span>
              <span className="tabular" style={{ fontWeight: 800, color: 'var(--accent-coral-text)' }}>
                {liveResult.fatMassKg !== null ? `${formatNum(liveResult.fatMassKg)} кг` : '—'}
              </span>
            </div>
            <div className="card-subtle" style={{ padding: '9px 8px', gap: 2 }}>
              <span className="label-xs" style={{ fontSize: 'var(--fs-compact)' }}>Талия/рост</span>
              <span
                className="tabular"
                style={{
                  fontWeight: 800,
                  color: liveResult.waistToHeightRatio < 0.5 ? 'var(--accent-mint-text)' : 'var(--accent-amber-text)',
                }}
              >
                {formatNum(liveResult.waistToHeightRatio)}
              </span>
            </div>
          </div>

          {liveResult.missingForBestAccuracy && (
            <div className="label-xs" style={{ color: 'var(--accent-amber-text)', fontWeight: 700 }}>
              ⚠ {liveResult.missingForBestAccuracy}
            </div>
          )}
        </>
      )}

      <p className="body-sm">
        Как мерить: <strong>талия</strong> — в самом узком месте · <strong>шея</strong> — чуть ниже гортани ·{' '}
        <strong>бёдра</strong> — по самой широкой точке ягодиц (обязательно для женской формулы U.S. Navy).
      </p>

      <div className="grid-2">
        <div className="field-group">
          <label className="field-label">Рост (см)</label>
          <input
            className="field-input tabular"
            inputMode="numeric"
            placeholder="166"
            value={heightDraft}
            onChange={(e) => setHeightDraft(e.target.value)}
          />
        </div>
        <div className="field-group">
          <label className="field-label">Вес (кг)</label>
          <input
            className="field-input tabular"
            inputMode="decimal"
            placeholder="62"
            value={weightDraft}
            onChange={(e) => setWeightDraft(e.target.value)}
          />
        </div>
      </div>

      <div className="grid-3">
        <div className="field-group">
          <label className="field-label">Талия</label>
          <input
            className="field-input tabular"
            inputMode="decimal"
            placeholder="72"
            value={waistDraft}
            onChange={(e) => setWaistDraft(e.target.value)}
          />
        </div>
        <div className="field-group">
          <label className="field-label">Шея</label>
          <input
            className="field-input tabular"
            inputMode="decimal"
            placeholder="33"
            value={neckDraft}
            onChange={(e) => setNeckDraft(e.target.value)}
          />
        </div>
        <div className="field-group">
          <label className="field-label">Бёдра</label>
          <input
            className="field-input tabular"
            inputMode="decimal"
            placeholder="98"
            value={hipsDraft}
            onChange={(e) => setHipsDraft(e.target.value)}
          />
        </div>
      </div>

      <button className="btn btn-primary btn-full" onClick={handleSave}>
        Рассчитать и сохранить
      </button>

      {notice && (
        <div className="label-xs" style={{ color: 'var(--accent-mint-text)', fontWeight: 700 }}>
          {notice}
        </div>
      )}

      <div className="divider" />

      <div style={{ fontWeight: 700, fontSize: 'var(--fs-item-title)' }}>
        График % жира и снижения веса
      </div>
      <DualAxisOverlaySvg bfPoints={bfPoints} weightPoints={weightPoints} />

      {bodyMeasurements.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
          {[...bodyMeasurements]
            .sort((a, b) => b.date.localeCompare(a.date))
            .slice(0, 6)
            .map((m) => (
              <div key={m.id} className="row-between card-subtle" style={{ padding: '8px 10px' }}>
                <div className="label-xs tabular" style={{ flex: 1 }}>
                  <strong>{formatRuDate(m.date)}</strong>
                  {m.weightKg ? ` · ${formatNum(m.weightKg)} кг` : ''}
                  {m.waistCm ? ` · Т ${formatNum(m.waistCm)}` : ''}
                  {m.neckCm ? ` · Ш ${formatNum(m.neckCm)}` : ''}
                  {m.hipsCm ? ` · Б ${formatNum(m.hipsCm)}` : ''}
                </div>
                <button
                  className="btn-icon"
                  style={{ width: 32, height: 32 }}
                  onClick={() => deleteBodyMeasurement(m.id)}
                  aria-label="Удалить замер"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
        </div>
      )}
    </div>
  )
}
