import { useEffect, useState } from 'react'
import { Activity, Bike, Calendar, CheckCircle2, Home } from 'lucide-react'
import { ActiveWorkoutScreen } from './screens/ActiveWorkoutScreen'
import { BikeErgScreen } from './screens/BikeErgScreen'
import { CalendarScreen } from './screens/CalendarScreen'
import { InsightsScreen } from './screens/InsightsScreen'
import { TodayScreen } from './screens/TodayScreen'
import { StravaMuscleMap } from './components/StravaMuscleMap'
import { modeBadge, modeUnit } from './engine/trainingEngine'
import { useAppStore } from './store/useAppStore'

type TabId = 'today' | 'calendar' | 'bike' | 'insights'

export function App() {
  const theme = useAppStore((s) => s.settings.theme)
  const fontScale = useAppStore((s) => s.settings.fontScale ?? 'large')
  const activeWorkout = useAppStore((s) => s.activeWorkout)
  const lastFinished = useAppStore((s) => s.lastFinishedSummary)
  const clearFinishedSummary = useAppStore((s) => s.clearFinishedSummary)
  const ensureEndlessHorizon = useAppStore((s) => s.ensureEndlessHorizon)

  const [tab, setTab] = useState<TabId>('today')
  const [showActiveOverlay, setShowActiveOverlay] = useState(false)
  const [bikeLaunch, setBikeLaunch] = useState<{
    templateId?: string
    scheduledSessionId?: string
  }>({})

  useEffect(() => {
    ensureEndlessHorizon()
  }, [ensureEndlessHorizon])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#121316' : '#f7f5f2')
    }
  }, [theme])

  useEffect(() => {
    document.documentElement.setAttribute('data-font-scale', fontScale)
  }, [fontScale])

  const openBike = (templateId?: string, scheduledSessionId?: string) => {
    setBikeLaunch({ templateId, scheduledSessionId })
    setTab('bike')
  }

  return (
    <div className="app-shell">
      {tab === 'today' && (
        <TodayScreen
          onOpenActiveWorkout={() => setShowActiveOverlay(true)}
          onOpenBike={openBike}
          onGoCalendar={() => setTab('calendar')}
        />
      )}
      {tab === 'calendar' && (
        <CalendarScreen
          onOpenActiveWorkout={() => setShowActiveOverlay(true)}
          onOpenBike={openBike}
        />
      )}
      {tab === 'bike' && (
        <BikeErgScreen
          initialTemplateId={bikeLaunch.templateId}
          initialScheduledSessionId={bikeLaunch.scheduledSessionId}
          onClearInitial={() => setBikeLaunch({})}
        />
      )}
      {tab === 'insights' && <InsightsScreen />}

      {/* Bottom Tab Bar */}
      <nav className="tab-bar" aria-label="Основная навигация">
        <button
          className={`tab-btn ${tab === 'today' ? 'active' : ''}`}
          onClick={() => setTab('today')}
        >
          <Home size={22} />
          <span>Сегодня</span>
        </button>
        <button
          className={`tab-btn ${tab === 'calendar' ? 'active' : ''}`}
          onClick={() => setTab('calendar')}
        >
          <Calendar size={22} />
          <span>План</span>
        </button>
        <button
          className={`tab-btn ${tab === 'bike' ? 'active' : ''}`}
          onClick={() => setTab('bike')}
        >
          <Bike size={22} />
          <span>BikeErg</span>
        </button>
        <button
          className={`tab-btn ${tab === 'insights' ? 'active' : ''}`}
          onClick={() => setTab('insights')}
        >
          <Activity size={22} />
          <span>Инсайты</span>
        </button>
      </nav>

      {/* Full-screen Active Workout Overlay */}
      {showActiveOverlay && activeWorkout.isActive && (
        <ActiveWorkoutScreen
          onMinimize={() => setShowActiveOverlay(false)}
          onFinished={() => {
            setShowActiveOverlay(false)
            setTab('today')
          }}
        />
      )}

      {/* Celebratory Workout Completion Sheet */}
      {lastFinished && (
        <div className="sheet-backdrop" onClick={clearFinishedSummary}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="sheet-body" style={{ alignItems: 'center', textAlign: 'center' }}>
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 18,
                  background: 'var(--accent-mint-soft)',
                  color: 'var(--accent-mint-text)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <CheckCircle2 size={30} />
              </div>
              <span className="eyebrow eyebrow-mint">Тренировка сохранена</span>
              <h2 style={{ fontSize: 'var(--fs-page-title)', fontWeight: 800 }}>
                {lastFinished.title}
              </h2>
              <div className="row-gap" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
                <span className="badge badge-coral">{modeBadge(lastFinished.gymMode)}</span>
                <span className="badge badge-neutral tabular">{lastFinished.durationMin} мин</span>
                <span className="badge badge-mint tabular">{lastFinished.totalSets} подх.</span>
                <span className="badge badge-sky tabular">
                  {lastFinished.totalTonnage} {modeUnit(lastFinished.gymMode)}
                </span>
              </div>
              {lastFinished.regionFocus && Object.keys(lastFinished.regionFocus).length > 0 && (
                <div style={{ width: '100%' }}>
                  <StravaMuscleMap mode="focus" focusMap={lastFinished.regionFocus} compact />
                </div>
              )}
              <p className="body-sm" style={{ maxWidth: 340 }}>
                Анатомическая карта восстановления обновлена, а веса и повторы учтены для прогрессии на следующей тренировке.
              </p>
              <button className="btn btn-primary btn-full" onClick={clearFinishedSummary}>
                Отлично!
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
