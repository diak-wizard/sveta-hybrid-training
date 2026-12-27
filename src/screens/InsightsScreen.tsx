import { useMemo, useRef, useState } from 'react'
import {
  Download,
  Smartphone,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { AnatomicalAtlas } from '../components/AnatomicalAtlas'
import { BodyCompositionCard } from '../components/BodyCompositionCard'
import { playTimerChime, unlockAudioForIos } from '../engine/audioAndWakeLock'
import {
  calculateHrZones,
  computeDetailedAnatomy,
  formatRuDate,
  modeBadge,
  modeUnit,
} from '../engine/trainingEngine'
import { useAppStore } from '../store/useAppStore'

export function InsightsScreen() {
  const settings = useAppStore((s) => s.settings)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const workouts = useAppStore((s) => s.workouts)
  const loggedSets = useAppStore((s) => s.loggedSets)
  const bikeSessions = useAppStore((s) => s.bikeSessions)
  const deleteWorkout = useAppStore((s) => s.deleteWorkout)
  const exportBackupJson = useAppStore((s) => s.exportBackupJson)
  const importBackupJson = useAppStore((s) => s.importBackupJson)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [backupNotice, setBackupNotice] = useState<string | null>(null)
  const [ageDraft, setAgeDraft] = useState(String(settings.age))
  const [maxHrDraft, setMaxHrDraft] = useState(
    settings.maxHrOverride ? String(settings.maxHrOverride) : '',
  )

  const anatomy = useMemo(
    () =>
      computeDetailedAnatomy({
        workouts,
        loggedSets,
        bikeSessions,
      }),
    [workouts, loggedSets, bikeSessions],
  )

  const hrZones = useMemo(
    () => calculateHrZones(settings.age, settings.maxHrOverride),
    [settings.age, settings.maxHrOverride],
  )
  const z2 = hrZones.find((z) => z.zone === 2)!

  const totalBikeMin = useMemo(
    () => bikeSessions.reduce((acc, b) => acc + b.durationMin, 0),
    [bikeSessions],
  )
  const totalWorkingSets = useMemo(
    () => loggedSets.filter((s) => !s.isWarmup).length,
    [loggedSets],
  )

  const handleExport = () => {
    const json = exportBackupJson()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `sveta-hybrid-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    setBackupNotice('Бэкап сохранён в Файлы iPhone')
  }

  return (
    <div className="page-scroll">
      <div className="page-header">
        <div>
          <span className="eyebrow">Восстановление и профиль</span>
          <h1 className="page-title">Инсайты</h1>
        </div>
      </div>

      {/* 17-region Strava Anatomical Atlas */}
      <AnatomicalAtlas anatomy={anatomy} />

      {/* Female U.S. Navy Body Composition & Dual-Axis Overlaid Chart */}
      <BodyCompositionCard />

      {/* Summary Stats */}
      <div className="grid-3">
        <div className="card" style={{ padding: '11px 9px', gap: 4 }}>
          <span className="label-xs" style={{ fontSize: 'var(--fs-compact)' }}>Силовых</span>
          <span className="tabular" style={{ fontSize: 'var(--fs-metric)', fontWeight: 800 }}>
            {workouts.length}
          </span>
        </div>
        <div className="card" style={{ padding: '11px 9px', gap: 4 }}>
          <span className="label-xs" style={{ fontSize: 'var(--fs-compact)' }}>Подходов</span>
          <span className="tabular" style={{ fontSize: 'var(--fs-metric)', fontWeight: 800 }}>
            {totalWorkingSets}
          </span>
        </div>
        <div className="card" style={{ padding: '11px 9px', gap: 4 }}>
          <span className="label-xs" style={{ fontSize: 'var(--fs-compact)' }}>BikeErg</span>
          <span
            className="tabular"
            style={{ fontSize: 'var(--fs-metric)', fontWeight: 800, color: 'var(--accent-sky-text)' }}
          >
            {totalBikeMin}м
          </span>
        </div>
      </div>

      {/* Workout History */}
      <div className="card">
        <h2 className="section-title">История силовых ({workouts.length})</h2>
        {workouts.length === 0 ? (
          <p className="body-sm">
            Завершённые силовые тренировки появятся здесь. Веса на Omni X1 (магн.) и в Зале (кг) хранятся строго раздельно для точной прогрессии.
          </p>
        ) : (
          workouts.slice(0, 12).map((w) => (
            <div key={w.id} className="card-subtle">
              <div className="row-between">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="row-gap" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <span className="label-xs">{formatRuDate(w.startedAt.slice(0, 10))}</span>
                    <span
                      className={`badge ${w.gymMode === 'omni_x1_pro' ? 'badge-coral' : 'badge-sky'}`}
                    >
                      {modeBadge(w.gymMode)}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 'var(--fs-item-title)', marginTop: 3 }}>
                    {w.title}
                  </div>
                </div>
                <button
                  className="btn-icon"
                  style={{ width: 36, height: 36 }}
                  onClick={() => {
                    if (window.confirm('Удалить запись об этой тренировке?')) {
                      deleteWorkout(w.id)
                    }
                  }}
                  aria-label="Удалить тренировку"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="label-xs tabular">
                {w.durationMin} мин · {w.totalSets} подх. · тоннаж {w.totalTonnage}{' '}
                {modeUnit(w.gymMode)}
              </div>
              {w.substitutions && w.substitutions.length > 0 && (
                <div className="label-xs" style={{ color: 'var(--accent-sky-text)' }}>
                  Замены: {w.substitutions.map((s) => `${s.replacementName}`).join(', ')}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Settings */}
      <div className="card">
        <h2 className="section-title">Настройки профиля</h2>

        <div className="field-group">
          <label className="field-label">Размер шрифта</label>
          <div className="segmented segmented-3">
            <button
              className={`seg-option ${(settings.fontScale ?? 'large') === 'normal' ? 'active-omni' : ''}`}
              onClick={() => updateSettings({ fontScale: 'normal' })}
            >
              Обычный
            </button>
            <button
              className={`seg-option ${(settings.fontScale ?? 'large') === 'large' ? 'active-omni' : ''}`}
              onClick={() => updateSettings({ fontScale: 'large' })}
            >
              Крупный
            </button>
            <button
              className={`seg-option ${(settings.fontScale ?? 'large') === 'xlarge' ? 'active-omni' : ''}`}
              onClick={() => updateSettings({ fontScale: 'xlarge' })}
            >
              Макс.
            </button>
          </div>
        </div>

        <div className="field-group">
          <label className="field-label">Режим по умолчанию</label>
          <div className="segmented">
            <button
              className={`seg-option ${settings.defaultGymMode === 'omni_x1_pro' ? 'active-omni' : ''}`}
              onClick={() => updateSettings({ defaultGymMode: 'omni_x1_pro' })}
            >
              Omni X1 (магн.)
            </button>
            <button
              className={`seg-option ${settings.defaultGymMode === 'free_weights' ? 'active-gym' : ''}`}
              onClick={() => updateSettings({ defaultGymMode: 'free_weights' })}
            >
              Зал (кг)
            </button>
          </div>
        </div>

        <div className="grid-2">
          <div className="field-group">
            <label className="field-label">Возраст (для зон ЧСС)</label>
            <input
              className="field-input tabular"
              inputMode="numeric"
              value={ageDraft}
              onChange={(e) => {
                setAgeDraft(e.target.value)
                const n = parseInt(e.target.value, 10)
                if (n >= 18 && n <= 85) updateSettings({ age: n })
              }}
            />
          </div>
          <div className="field-group">
            <label className="field-label">Своя ЧССмакс (опц.)</label>
            <input
              className="field-input tabular"
              inputMode="numeric"
              placeholder="Авто: 174"
              value={maxHrDraft}
              onChange={(e) => {
                setMaxHrDraft(e.target.value)
                const n = parseInt(e.target.value, 10)
                updateSettings({
                  maxHrOverride: n >= 130 && n <= 210 ? n : null,
                })
              }}
            />
          </div>
        </div>

        <div className="label-xs">
          Текущая зона Z2 (жиросжигание / аэробная база):{' '}
          <strong style={{ color: 'var(--accent-mint-text)' }}>
            {z2.minBpm}–{z2.maxBpm} уд/мин
          </strong>
        </div>

        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 180px' }}>
            <div style={{ fontWeight: 700, fontSize: 'var(--fs-item-title)' }}>
              Звук таймера отдыха
            </div>
            <div className="label-xs">Мягкий 3-нотный сигнал по окончании отдыха</div>
          </div>
          <div className="row-gap">
            <button
              className="btn btn-tonal btn-sm"
              onClick={() => {
                unlockAudioForIos()
                playTimerChime()
              }}
            >
              Тест
            </button>
            <button
              className={`btn-icon ${settings.soundEnabled ? 'active' : ''}`}
              onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
              aria-label="Переключить звук"
            >
              {settings.soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
          </div>
        </div>

        <div className="divider" />

        {/* Backup Export / Import */}
        <div className="row-gap" style={{ flexWrap: 'wrap' }}>
          <button
            className="btn btn-tonal btn-sm"
            style={{ flex: '1 1 140px' }}
            onClick={handleExport}
          >
            <Download size={16} /> Экспорт JSON
          </button>
          <button
            className="btn btn-outline btn-sm"
            style={{ flex: '1 1 140px' }}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={16} /> Восстановить
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (!file) return
              const reader = new FileReader()
              reader.onload = () => {
                const res = importBackupJson(String(reader.result || ''))
                setBackupNotice(res.ok ? 'Данные восстановлены!' : res.error || 'Ошибка импорта')
              }
              reader.readAsText(file)
              e.target.value = ''
            }}
          />
        </div>
        {backupNotice && (
          <div className="label-xs" style={{ color: 'var(--accent-mint-text)', fontWeight: 700 }}>
            {backupNotice}
          </div>
        )}
      </div>

      {/* iPhone Home Screen Install Guide */}
      <div className="card-subtle">
        <div className="row-gap">
          <Smartphone size={19} style={{ color: 'var(--accent-coral-text)', flexShrink: 0 }} />
          <span style={{ fontWeight: 700, fontSize: 'var(--fs-item-title)' }}>
            Установка на iPhone (как приложение)
          </span>
        </div>
        <p className="body-sm">
          1. Открой сайт в <strong>Safari</strong>.<br />
          2. Нажми кнопку <strong>«Поделиться»</strong> (квадрат со стрелкой вверх внизу).<br />
          3. Выбери <strong>«На экран Домой»</strong> → «Добавить». Приложение будет открываться на весь экран и работать офлайн.
        </p>
      </div>

      <div className="label-xs" style={{ textAlign: 'center', opacity: 0.8 }}>
        Sveta Hybrid Training · v1.8 (Strava-силуэт + % жира U.S. Navy)
      </div>
    </div>
  )
}
