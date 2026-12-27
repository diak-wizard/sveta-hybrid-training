import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  BIKE_TEMPLATES_BY_ID,
  EXERCISES_BY_ID,
  PROGRAM_DAYS_BY_KEY,
} from '../data/svetaProgram'
import { playTimerChime, unlockAudioForIos, wakeLockManager } from '../engine/audioAndWakeLock'
import {
  analyzeProgressiveOverload,
  applySvetaDec27Adjustment,
  computeRestAfterSetComplete,
  computeSessionFocus,
  describeReplacementShift,
  ensureEndlessScheduleHorizon,
  estimateConcept2Calories,
  formatNum,
  generateScheduleWeeks,
  generateSingleScheduleWeek,
  getPreviousSessionSets,
  makeDateRestDay,
  rescheduleScheduledSessions,
  swapAllSessionsBetweenDates,
  todayIso,
  weekStartMonday,
} from '../engine/trainingEngine'
import type { RescheduleStrategy, RestDayMode } from '../engine/trainingEngine'
import type {
  ActiveExerciseItem,
  ActiveWorkoutState,
  BikeSession,
  BikeWorkoutKind,
  BodyMeasurement,
  ExerciseNote,
  LoggedSet,
  ScheduledSession,
  UserSettings,
  Workout,
  WorkoutMode,
  WorkoutSubstitution,
} from '../types/models'

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

const EMPTY_ACTIVE_WORKOUT: ActiveWorkoutState = {
  isActive: false,
  workoutId: '',
  title: '',
  gymMode: 'omni_x1_pro',
  startedAt: '',
  exercises: [],
  restTimerEndAt: null,
  restTimerTotalSec: 60,
  restTimerLabel: 'Отдых',
}

const DEFAULT_SETTINGS: UserSettings = {
  userName: 'Света',
  age: 49,
  maxHrOverride: null,
  heightCm: null,
  defaultGymMode: 'omni_x1_pro',
  theme: 'dark',
  fontScale: 'large',
  soundEnabled: true,
  weeklyBikeGoalMin: 75, // 2 заезда Concept2 в неделю (30–50 мин)
  preferredReplacements: {},
}

export interface AppState {
  settings: UserSettings
  programStartMonday: string
  scheduledSessions: ScheduledSession[]
  workouts: Workout[]
  loggedSets: LoggedSet[]
  bikeSessions: BikeSession[]
  exerciseNotes: Record<string, ExerciseNote>
  bodyMeasurements: BodyMeasurement[]
  activeWorkout: ActiveWorkoutState
  lastFinishedSummary: Workout | null

  // Settings & theme
  updateSettings: (patch: Partial<UserSettings>) => void
  clearFinishedSummary: () => void

  // Personal exercise diary notes (persisted per exercise across workouts)
  saveExerciseNote: (exerciseId: string, text: string) => void
  deleteExerciseNote: (exerciseId: string) => void

  // Body measurements (U.S. Navy body fat % + weight overlay chart)
  saveBodyMeasurement: (input: Omit<BodyMeasurement, 'id'>) => void
  deleteBodyMeasurement: (id: string) => void

  // Schedule (endless rolling weekly cycle)
  swapScheduledDates: (idA: string, idB: string) => void
  swapDates: (dateA: string, dateB: string) => void
  rescheduleSession: (sessionId: string, targetDateIso: string, strategy?: RescheduleStrategy) => void
  makeRestDay: (targetDateIso: string, mode?: RestDayMode) => void
  markScheduledStatus: (id: string, status: 'planned' | 'done' | 'skipped') => void
  ensureEndlessHorizon: () => void
  appendMoreWeeks: (count?: number) => void
  resetScheduleFromToday: () => void

  // Strength active workout
  startScheduledStrength: (session: ScheduledSession, mode?: WorkoutMode) => void
  startDayTemplateStrength: (dayKey: string, mode?: WorkoutMode) => void
  switchActiveMode: (targetMode: WorkoutMode) => void
  updateActiveSet: (
    rowId: string,
    setId: string,
    patch: Partial<{ weight: string; reps: string; rpe: number | null; isWarmup: boolean }>,
  ) => void
  toggleSetCompleted: (rowId: string, setId: string) => void
  addSetToExercise: (rowId: string) => void
  removeSetFromExercise: (rowId: string, setId: string) => void
  toggleSupersetWithNext: (rowIndex: number) => void
  unlinkSuperset: (rowId: string) => void
  replaceActiveExercise: (rowId: string, newExerciseId: string) => void
  revertReplacedExercise: (rowId: string) => void
  addExerciseToActive: (exerciseId: string) => void
  removeExerciseFromActive: (rowId: string) => void
  startRestTimer: (seconds: number, label?: string) => void
  adjustRestTimer: (deltaSeconds: number) => void
  clearRestTimer: () => void
  finishActiveWorkout: () => void
  cancelActiveWorkout: () => void

  // Concept2 BikeErg
  logBikeSession: (input: {
    scheduledSessionId?: string
    templateId?: string
    date?: string
    title: string
    kind: BikeWorkoutKind
    durationMin: number
    distanceKm: number
    avgWatts: number
    avgHr?: number
    avgRpm?: number
    damper?: number
    rpe?: number
    notes?: string
  }) => void
  deleteBikeSession: (id: string) => void
  deleteWorkout: (id: string) => void

  // Backup
  exportBackupJson: () => string
  importBackupJson: (jsonText: string) => { ok: boolean; error?: string }
}

function buildActiveExercisesForDay(
  dayKey: string,
  mode: WorkoutMode,
  workouts: Workout[],
  loggedSets: LoggedSet[],
): ActiveExerciseItem[] {
  const day = PROGRAM_DAYS_BY_KEY[dayKey]
  if (!day?.exercises?.length) return []

  const sorted = [...day.exercises].sort((a, b) => a.orderIndex - b.orderIndex)
  const pairCounts: Record<string, number> = {}
  for (const slot of sorted) {
    if (slot.supersetPair) {
      pairCounts[slot.supersetPair] = (pairCounts[slot.supersetPair] ?? 0) + 1
    }
  }

  return sorted.map((slot) => {
    const exerciseId = mode === 'omni_x1_pro' ? slot.omniExerciseId : slot.gymExerciseId
    const ex = EXERCISES_BY_ID[exerciseId]
    const prevSets = getPreviousSessionSets(exerciseId, mode, workouts, loggedSets)
    const prog = ex
      ? analyzeProgressiveOverload({
          exercise: ex,
          gymMode: mode,
          targetRepsPerSet: slot.targetRepsPerSet,
          targetRepsMax: slot.targetRepsMax,
          targetRpe: slot.targetRpe,
          previousSets: prevSets,
        })
      : null

    const pairTag = slot.supersetPair && pairCounts[slot.supersetPair] >= 2 ? slot.supersetPair : null
    const supersetGroup = pairTag ? `ss-${dayKey}-${pairTag}` : null

    const sets = slot.targetRepsPerSet.map((targetReps, idx) => {
      const prevForIdx = prevSets[idx] ?? prevSets[prevSets.length - 1]
      const suggestedWeight =
        prog?.suggestedWeight && prog.suggestedWeight > 0
          ? prog.suggestedWeight
          : prevForIdx?.weight ?? 0

      // Detect special 5th set (drop-set 40 or pump 25-30 or pyramid)
      const isSpecial =
        idx === slot.targetRepsPerSet.length - 1 &&
        slot.targetRepsPerSet.length >= 5 &&
        targetReps >= 20 &&
        targetReps > slot.targetRepsPerSet[0]

      return {
        id: uid('set'),
        setIndex: idx + 1,
        targetReps,
        targetRepsMax: slot.targetRepsMax,
        weight: suggestedWeight > 0 ? formatNum(suggestedWeight).replace(',', '.') : '',
        reps: String(targetReps),
        rpe: null,
        isWarmup: false,
        completed: false,
        isSpecialSet: isSpecial,
      }
    })

    return {
      rowId: uid('row'),
      slotId: slot.id,
      exerciseId,
      omniExerciseId: slot.omniExerciseId,
      gymExerciseId: slot.gymExerciseId,
      supersetGroup,
      supersetTag: pairTag,
      restSeconds: slot.restSeconds,
      targetRpe: slot.targetRpe ?? 8.5,
      coachCue: slot.coachCue,
      omniCue: slot.omniCue,
      sets,
    }
  })
}

const initialToday = todayIso()
const initialMonday = weekStartMonday(initialToday)
const initialSchedule =
  initialToday <= '2026-12-29'
    ? applySvetaDec27Adjustment(generateScheduleWeeks(initialMonday, 12), initialMonday)
    : generateScheduleWeeks(initialMonday, 12)

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_SETTINGS,
      programStartMonday: initialMonday,
      scheduledSessions: initialSchedule,
      workouts: [],
      loggedSets: [],
      bikeSessions: [],
      exerciseNotes: {},
      bodyMeasurements: [],
      activeWorkout: EMPTY_ACTIVE_WORKOUT,
      lastFinishedSummary: null,

      updateSettings: (patch) =>
        set((state) => {
          const next = { ...state.settings, ...patch }
          if (typeof document !== 'undefined') {
            if (patch.theme) {
              document.documentElement.setAttribute('data-theme', patch.theme)
            }
            if (patch.fontScale) {
              document.documentElement.setAttribute('data-font-scale', patch.fontScale)
            }
          }
          return { settings: next }
        }),

      clearFinishedSummary: () => set({ lastFinishedSummary: null }),

      saveBodyMeasurement: (input) =>
        set((state) => {
          const existing = state.bodyMeasurements.find((m) => m.date === input.date)
          if (existing) {
            return {
              bodyMeasurements: state.bodyMeasurements.map((m) =>
                m.id === existing.id
                  ? {
                      ...m,
                      weightKg: input.weightKg ?? m.weightKg,
                      waistCm: input.waistCm ?? m.waistCm,
                      neckCm: input.neckCm ?? m.neckCm,
                      hipsCm: input.hipsCm ?? m.hipsCm,
                    }
                  : m,
              ),
            }
          }
          return {
            bodyMeasurements: [
              { id: uid('bm'), ...input },
              ...state.bodyMeasurements,
            ],
          }
        }),

      deleteBodyMeasurement: (id) =>
        set((state) => ({
          bodyMeasurements: state.bodyMeasurements.filter((m) => m.id !== id),
        })),

      saveExerciseNote: (exerciseId, text) =>
        set((state) => {
          const next = { ...state.exerciseNotes }
          if (text.trim().length === 0) {
            delete next[exerciseId]
          } else {
            next[exerciseId] = {
              exerciseId,
              text,
              updatedAt: new Date().toISOString(),
            }
          }
          return { exerciseNotes: next }
        }),

      deleteExerciseNote: (exerciseId) =>
        set((state) => {
          const next = { ...state.exerciseNotes }
          delete next[exerciseId]
          return { exerciseNotes: next }
        }),

      swapScheduledDates: (idA, idB) =>
        set((state) => {
          const a = state.scheduledSessions.find((s) => s.id === idA)
          const b = state.scheduledSessions.find((s) => s.id === idB)
          if (!a || !b || a.id === b.id) return state
          return {
            scheduledSessions: state.scheduledSessions.map((s) => {
              if (s.id === a.id) return { ...s, date: b.date, weekNo: b.weekNo }
              if (s.id === b.id) return { ...s, date: a.date, weekNo: a.weekNo }
              return s
            }),
          }
        }),

      swapDates: (dateA, dateB) =>
        set((state) => {
          const maxDate = dateA > dateB ? dateA : dateB
          const hydrated = ensureEndlessScheduleHorizon(
            state.scheduledSessions,
            state.programStartMonday,
            maxDate,
            2,
          )
          return {
            scheduledSessions: swapAllSessionsBetweenDates(
              hydrated,
              state.programStartMonday,
              dateA,
              dateB,
            ),
          }
        }),

      rescheduleSession: (sessionId, targetDateIso, strategy = 'swap') =>
        set((state) => {
          // Ensure targetDateIso is inside the generated schedule horizon before swapping
          const hydrated = ensureEndlessScheduleHorizon(
            state.scheduledSessions,
            state.programStartMonday,
            targetDateIso,
            2,
          )
          const updated = rescheduleScheduledSessions(
            hydrated,
            state.programStartMonday,
            sessionId,
            targetDateIso,
            strategy,
          )
          return { scheduledSessions: updated }
        }),

      makeRestDay: (targetDateIso, mode = 'cascade') =>
        set((state) => {
          const hydrated = ensureEndlessScheduleHorizon(
            state.scheduledSessions,
            state.programStartMonday,
            targetDateIso,
            2,
          )
          return {
            scheduledSessions: makeDateRestDay(
              hydrated,
              state.programStartMonday,
              targetDateIso,
              mode,
            ),
          }
        }),

      markScheduledStatus: (id, status) =>
        set((state) => ({
          scheduledSessions: state.scheduledSessions.map((s) =>
            s.id === id ? { ...s, status } : s,
          ),
        })),

      ensureEndlessHorizon: () =>
        set((state) => {
          const extended = ensureEndlessScheduleHorizon(
            state.scheduledSessions,
            state.programStartMonday,
            todayIso(),
            8,
          )
          return extended === state.scheduledSessions ? state : { scheduledSessions: extended }
        }),

      appendMoreWeeks: (count = 4) =>
        set((state) => {
          const maxWeek = state.scheduledSessions.reduce((m, s) => Math.max(m, s.weekNo), 0)
          const existingIds = new Set(state.scheduledSessions.map((s) => s.id))
          const added = []
          for (let w = maxWeek + 1; w <= maxWeek + count; w++) {
            for (const item of generateSingleScheduleWeek(state.programStartMonday, w)) {
              if (!existingIds.has(item.id)) {
                added.push(item)
                existingIds.add(item.id)
              }
            }
          }
          return { scheduledSessions: [...state.scheduledSessions, ...added] }
        }),

      resetScheduleFromToday: () => {
        const today = todayIso()
        const monday = weekStartMonday(today)
        const base = generateScheduleWeeks(monday, 12)
        set({
          programStartMonday: monday,
          scheduledSessions: today <= '2026-12-29' ? applySvetaDec27Adjustment(base, monday) : base,
        })
      },

      startScheduledStrength: (session, modeOverride) => {
        unlockAudioForIos()
        void wakeLockManager.enable()
        const state = get()
        const mode = modeOverride ?? state.settings.defaultGymMode
        const day = PROGRAM_DAYS_BY_KEY[session.dayKey]
        if (!day || day.sessionType !== 'strength') return

        const exercises = buildActiveExercisesForDay(
          session.dayKey,
          mode,
          state.workouts,
          state.loggedSets,
        )

        set({
          lastFinishedSummary: null,
          activeWorkout: {
            isActive: true,
            workoutId: uid('w'),
            scheduledSessionId: session.id,
            dayKey: session.dayKey,
            title: day.title,
            gymMode: mode,
            startedAt: new Date().toISOString(),
            coachOverview: day.coachOverview,
            exercises,
            restTimerEndAt: null,
            restTimerTotalSec: 60,
            restTimerLabel: 'Отдых',
          },
        })
      },

      startDayTemplateStrength: (dayKey, modeOverride) => {
        unlockAudioForIos()
        void wakeLockManager.enable()
        const state = get()
        const mode = modeOverride ?? state.settings.defaultGymMode
        const day = PROGRAM_DAYS_BY_KEY[dayKey]
        if (!day || day.sessionType !== 'strength') return

        const exercises = buildActiveExercisesForDay(dayKey, mode, state.workouts, state.loggedSets)
        set({
          lastFinishedSummary: null,
          activeWorkout: {
            isActive: true,
            workoutId: uid('w'),
            dayKey,
            title: day.title,
            gymMode: mode,
            startedAt: new Date().toISOString(),
            coachOverview: day.coachOverview,
            exercises,
            restTimerEndAt: null,
            restTimerTotalSec: 60,
            restTimerLabel: 'Отдых',
          },
        })
      },

      switchActiveMode: (targetMode) =>
        set((state) => {
          const aw = state.activeWorkout
          if (!aw.isActive || aw.gymMode === targetMode) return state

          const exercises = aw.exercises.map((item) => {
            // Only swap uncompleted exercises that have a paired omni/gym definition
            const targetExId =
              targetMode === 'omni_x1_pro'
                ? item.omniExerciseId ?? item.exerciseId
                : item.gymExerciseId ?? item.exerciseId

            if (item.replacedFromExerciseId || targetExId === item.exerciseId) {
              return item
            }

            const prevSets = getPreviousSessionSets(
              targetExId,
              targetMode,
              state.workouts,
              state.loggedSets,
            )
            const ex = EXERCISES_BY_ID[targetExId]
            const prog = ex
              ? analyzeProgressiveOverload({
                  exercise: ex,
                  gymMode: targetMode,
                  targetRepsPerSet: item.sets.map((s) => s.targetReps),
                  targetRpe: item.targetRpe,
                  previousSets: prevSets,
                })
              : null

            return {
              ...item,
              exerciseId: targetExId,
              sets: item.sets.map((s, idx) => {
                if (s.completed) return s
                const prevW = prevSets[idx]?.weight ?? prevSets[prevSets.length - 1]?.weight ?? 0
                const nextW = prog?.suggestedWeight && prog.suggestedWeight > 0 ? prog.suggestedWeight : prevW
                return {
                  ...s,
                  weight: nextW > 0 ? formatNum(nextW).replace(',', '.') : '',
                }
              }),
            }
          })

          return {
            activeWorkout: {
              ...aw,
              gymMode: targetMode,
              exercises,
            },
          }
        }),

      updateActiveSet: (rowId, setId, patch) =>
        set((state) => ({
          activeWorkout: {
            ...state.activeWorkout,
            exercises: state.activeWorkout.exercises.map((ex) =>
              ex.rowId !== rowId
                ? ex
                : {
                    ...ex,
                    sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
                  },
            ),
          },
        })),

      toggleSetCompleted: (rowId, setId) => {
        unlockAudioForIos()
        set((state) => {
          const aw = state.activeWorkout
          const exIdx = aw.exercises.findIndex((e) => e.rowId === rowId)
          if (exIdx < 0) return state
          const setIdx = aw.exercises[exIdx].sets.findIndex((s) => s.id === setId)
          if (setIdx < 0) return state

          const currentSet = aw.exercises[exIdx].sets[setIdx]
          const willComplete = !currentSet.completed
          const nowIso = new Date().toISOString()

          const updatedExercises = aw.exercises.map((ex, i) => {
            if (i !== exIdx) return ex
            return {
              ...ex,
              sets: ex.sets.map((s, j) => {
                if (j !== setIdx) return s
                return {
                  ...s,
                  completed: willComplete,
                  completedAt: willComplete ? nowIso : undefined,
                  reps: s.reps.trim() === '' ? String(s.targetReps) : s.reps,
                }
              }),
            }
          })

          let restTimerEndAt = aw.restTimerEndAt
          let restTimerTotalSec = aw.restTimerTotalSec
          let restTimerLabel = aw.restTimerLabel

          if (willComplete && !currentSet.isWarmup) {
            const decision = computeRestAfterSetComplete(updatedExercises, exIdx, setIdx)
            if (decision.shouldStartRest && decision.restSeconds > 0) {
              restTimerTotalSec = decision.restSeconds
              restTimerEndAt = Date.now() + decision.restSeconds * 1000
              restTimerLabel = decision.label
            }
          }

          return {
            activeWorkout: {
              ...aw,
              exercises: updatedExercises,
              restTimerEndAt,
              restTimerTotalSec,
              restTimerLabel,
            },
          }
        })
      },

      addSetToExercise: (rowId) =>
        set((state) => ({
          activeWorkout: {
            ...state.activeWorkout,
            exercises: state.activeWorkout.exercises.map((ex) => {
              if (ex.rowId !== rowId) return ex
              const last = ex.sets[ex.sets.length - 1]
              return {
                ...ex,
                sets: [
                  ...ex.sets,
                  {
                    id: uid('set'),
                    setIndex: ex.sets.length + 1,
                    targetReps: last?.targetReps ?? 15,
                    targetRepsMax: last?.targetRepsMax,
                    weight: last?.weight ?? '',
                    reps: last?.reps ?? String(last?.targetReps ?? 15),
                    rpe: null,
                    isWarmup: false,
                    completed: false,
                  },
                ],
              }
            }),
          },
        })),

      removeSetFromExercise: (rowId, setId) =>
        set((state) => ({
          activeWorkout: {
            ...state.activeWorkout,
            exercises: state.activeWorkout.exercises.map((ex) => {
              if (ex.rowId !== rowId || ex.sets.length <= 1) return ex
              const kept = ex.sets
                .filter((s) => s.id !== setId)
                .map((s, idx) => ({ ...s, setIndex: idx + 1 }))
              return { ...ex, sets: kept }
            }),
          },
        })),

      toggleSupersetWithNext: (rowIndex) =>
        set((state) => {
          const exs = [...state.activeWorkout.exercises]
          const a = exs[rowIndex]
          const b = exs[rowIndex + 1]
          if (!a || !b) return state

          if (a.supersetGroup && a.supersetGroup === b.supersetGroup) {
            // Unlink b from a's group (if only 2 remain, unlink both)
            const group = a.supersetGroup
            const members = exs.filter((e) => e.supersetGroup === group)
            const next = exs.map((e) => {
              if (members.length <= 2 && e.supersetGroup === group) {
                return { ...e, supersetGroup: null, supersetTag: null }
              }
              if (e.rowId === b.rowId) {
                return { ...e, supersetGroup: null, supersetTag: null }
              }
              return e
            })
            return { activeWorkout: { ...state.activeWorkout, exercises: next } }
          }

          // Link a and b (reuse existing group on a if already part of a superset!)
          const usedTags = new Set(exs.map((e) => e.supersetTag).filter(Boolean))
          const alphabet = ['A', 'B', 'C', 'D', 'E', 'F', 'G']
          const freshTag = a.supersetTag ?? alphabet.find((t) => !usedTags.has(t)) ?? 'S'
          const groupId = a.supersetGroup ?? `ss-custom-${uid('g')}`

          const next = exs.map((e, idx) => {
            if (idx === rowIndex || idx === rowIndex + 1) {
              return { ...e, supersetGroup: groupId, supersetTag: freshTag }
            }
            return e
          })
          return { activeWorkout: { ...state.activeWorkout, exercises: next } }
        }),

      unlinkSuperset: (rowId) =>
        set((state) => {
          const exs = state.activeWorkout.exercises
          const target = exs.find((e) => e.rowId === rowId)
          if (!target?.supersetGroup) return state
          const group = target.supersetGroup
          const remainingCount = exs.filter((e) => e.supersetGroup === group && e.rowId !== rowId).length
          const next = exs.map((e) => {
            if (e.rowId === rowId || (remainingCount < 2 && e.supersetGroup === group)) {
              return { ...e, supersetGroup: null, supersetTag: null }
            }
            return e
          })
          return { activeWorkout: { ...state.activeWorkout, exercises: next } }
        }),

      replaceActiveExercise: (rowId, newExerciseId) =>
        set((state) => {
          const aw = state.activeWorkout
          const target = aw.exercises.find((e) => e.rowId === rowId)
          if (!target) return state
          const origId = target.replacedFromExerciseId ?? target.exerciseId
          const origEx = EXERCISES_BY_ID[origId]
          const newEx = EXERCISES_BY_ID[newExerciseId]
          if (!newEx) return state

          const shiftNote = origEx ? describeReplacementShift(origEx, newEx) : 'Быстрая замена'
          const prevSets = getPreviousSessionSets(
            newExerciseId,
            aw.gymMode,
            state.workouts,
            state.loggedSets,
          )
          const prog = analyzeProgressiveOverload({
            exercise: newEx,
            gymMode: aw.gymMode,
            targetRepsPerSet: target.sets.map((s) => s.targetReps),
            targetRpe: target.targetRpe,
            previousSets: prevSets,
          })

          const nextExercises = aw.exercises.map((ex) => {
            if (ex.rowId !== rowId) return ex
            return {
              ...ex,
              exerciseId: newExerciseId,
              replacedFromExerciseId: origId,
              replacedShiftNote: shiftNote,
              sets: ex.sets.map((s, idx) => {
                if (s.completed) return s
                const prevW = prevSets[idx]?.weight ?? prevSets[prevSets.length - 1]?.weight ?? 0
                const nextW = prog.suggestedWeight && prog.suggestedWeight > 0 ? prog.suggestedWeight : prevW
                return {
                  ...s,
                  weight: nextW > 0 ? formatNum(nextW).replace(',', '.') : s.weight,
                }
              }),
            }
          })

          return {
            settings: {
              ...state.settings,
              preferredReplacements: {
                ...state.settings.preferredReplacements,
                [origId]: newExerciseId,
              },
            },
            activeWorkout: {
              ...aw,
              exercises: nextExercises,
            },
          }
        }),

      revertReplacedExercise: (rowId) =>
        set((state) => {
          const aw = state.activeWorkout
          const nextExercises = aw.exercises.map((ex) => {
            if (ex.rowId !== rowId || !ex.replacedFromExerciseId) return ex
            return {
              ...ex,
              exerciseId: ex.replacedFromExerciseId,
              replacedFromExerciseId: undefined,
              replacedShiftNote: undefined,
            }
          })
          return { activeWorkout: { ...aw, exercises: nextExercises } }
        }),

      addExerciseToActive: (exerciseId) =>
        set((state) => {
          const aw = state.activeWorkout
          if (!aw.isActive) return state
          const prevSets = getPreviousSessionSets(
            exerciseId,
            aw.gymMode,
            state.workouts,
            state.loggedSets,
          )
          const w = prevSets[0]?.weight ?? 0
          const newItem: ActiveExerciseItem = {
            rowId: uid('row'),
            exerciseId,
            supersetGroup: null,
            supersetTag: null,
            restSeconds: 45,
            targetRpe: 8,
            sets: [1, 2, 3].map((idx) => ({
              id: uid('set'),
              setIndex: idx,
              targetReps: 15,
              weight: w > 0 ? formatNum(w).replace(',', '.') : '',
              reps: '15',
              rpe: null,
              isWarmup: false,
              completed: false,
            })),
          }
          return {
            activeWorkout: {
              ...aw,
              exercises: [...aw.exercises, newItem],
            },
          }
        }),

      removeExerciseFromActive: (rowId) =>
        set((state) => ({
          activeWorkout: {
            ...state.activeWorkout,
            exercises: state.activeWorkout.exercises.filter((e) => e.rowId !== rowId),
          },
        })),

      startRestTimer: (seconds, label = 'Отдых') => {
        unlockAudioForIos()
        set((state) => ({
          activeWorkout: {
            ...state.activeWorkout,
            restTimerTotalSec: seconds,
            restTimerEndAt: Date.now() + seconds * 1000,
            restTimerLabel: label,
          },
        }))
      },

      adjustRestTimer: (deltaSeconds) =>
        set((state) => {
          const end = state.activeWorkout.restTimerEndAt
          if (!end) return state
          const nextEnd = Math.max(Date.now() + 1000, end + deltaSeconds * 1000)
          return {
            activeWorkout: {
              ...state.activeWorkout,
              restTimerEndAt: nextEnd,
              restTimerTotalSec: Math.max(10, state.activeWorkout.restTimerTotalSec + deltaSeconds),
            },
          }
        }),

      clearRestTimer: () =>
        set((state) => ({
          activeWorkout: { ...state.activeWorkout, restTimerEndAt: null },
        })),

      finishActiveWorkout: () => {
        void wakeLockManager.disable()
        const state = get()
        const aw = state.activeWorkout
        if (!aw.isActive) return

        const finishedAt = new Date().toISOString()
        const durationMin = Math.max(
          1,
          Math.round((Date.parse(finishedAt) - Date.parse(aw.startedAt)) / 60000),
        )

        const newSets: LoggedSet[] = []
        const substitutions: WorkoutSubstitution[] = []

        for (const ex of aw.exercises) {
          if (ex.replacedFromExerciseId) {
            const origName = EXERCISES_BY_ID[ex.replacedFromExerciseId]?.nameRu ?? ex.replacedFromExerciseId
            const repName = EXERCISES_BY_ID[ex.exerciseId]?.nameRu ?? ex.exerciseId
            substitutions.push({
              originalName: origName,
              replacementName: repName,
              shiftNote: ex.replacedShiftNote ?? 'Замена',
            })
          }
          for (const s of ex.sets) {
            if (!s.completed) continue
            const weight = parseFloat(s.weight.replace(',', '.')) || 0
            const reps = parseInt(s.reps, 10) || s.targetReps
            newSets.push({
              id: uid('ls'),
              workoutId: aw.workoutId,
              exerciseId: ex.exerciseId,
              setIndex: s.setIndex,
              weight,
              reps,
              rpe: s.rpe,
              isWarmup: s.isWarmup,
              completedAt: s.completedAt ?? finishedAt,
            })
          }
        }

        const workingSets = newSets.filter((s) => !s.isWarmup)
        const totalTonnage = Math.round(
          workingSets.reduce((sum, s) => sum + s.weight * s.reps, 0),
        )

        const focusCounts = new Map<string, number>()
        for (const ws of workingSets) {
          focusCounts.set(ws.exerciseId, (focusCounts.get(ws.exerciseId) ?? 0) + 1)
        }
        const regionFocus = computeSessionFocus(
          Array.from(focusCounts.entries()).map(([exerciseId, sets]) => ({ exerciseId, sets })),
        )

        const workout: Workout = {
          id: aw.workoutId,
          scheduledSessionId: aw.scheduledSessionId,
          dayKey: aw.dayKey,
          title: aw.title,
          gymMode: aw.gymMode,
          startedAt: aw.startedAt,
          finishedAt,
          durationMin,
          totalSets: workingSets.length,
          totalTonnage,
          substitutions: substitutions.length > 0 ? substitutions : undefined,
          regionFocus: Object.keys(regionFocus).length > 0 ? regionFocus : undefined,
        }

        const updatedSchedule = aw.scheduledSessionId
          ? state.scheduledSessions.map((s) =>
              s.id === aw.scheduledSessionId
                ? { ...s, status: 'done' as const, completedWorkoutId: workout.id }
                : s,
            )
          : state.scheduledSessions

        if (state.settings.soundEnabled) {
          playTimerChime()
        }

        set({
          workouts: [workout, ...state.workouts],
          loggedSets: [...newSets, ...state.loggedSets],
          scheduledSessions: updatedSchedule,
          activeWorkout: EMPTY_ACTIVE_WORKOUT,
          lastFinishedSummary: workout,
        })
      },

      cancelActiveWorkout: () => {
        void wakeLockManager.disable()
        set({ activeWorkout: EMPTY_ACTIVE_WORKOUT })
      },

      logBikeSession: (input) => {
        const state = get()
        const date = input.date ?? todayIso()
        const id = uid('bike')
        const caloriesEst = estimateConcept2Calories(input.durationMin, input.avgWatts)
        const tpl = input.templateId ? BIKE_TEMPLATES_BY_ID[input.templateId] : undefined

        const entry: BikeSession = {
          id,
          scheduledSessionId: input.scheduledSessionId,
          templateId: input.templateId,
          date,
          title: input.title || tpl?.title || 'Concept2 BikeErg',
          kind: input.kind,
          durationMin: input.durationMin,
          distanceKm: input.distanceKm,
          avgWatts: input.avgWatts,
          avgHr: input.avgHr,
          avgRpm: input.avgRpm,
          damper: input.damper,
          caloriesEst,
          rpe: input.rpe,
          notes: input.notes,
          createdAt: new Date().toISOString(),
        }

        // Auto-mark matching planned bike session on this date as DONE
        const targetSchedId =
          input.scheduledSessionId ??
          state.scheduledSessions.find(
            (s) =>
              s.date === date &&
              s.status === 'planned' &&
              PROGRAM_DAYS_BY_KEY[s.dayKey]?.sessionType === 'bike',
          )?.id

        const updatedSchedule = targetSchedId
          ? state.scheduledSessions.map((s) =>
              s.id === targetSchedId
                ? { ...s, status: 'done' as const, completedBikeId: id }
                : s,
            )
          : state.scheduledSessions

        set({
          bikeSessions: [entry, ...state.bikeSessions],
          scheduledSessions: updatedSchedule,
        })
      },

      deleteBikeSession: (id) =>
        set((state) => ({
          bikeSessions: state.bikeSessions.filter((b) => b.id !== id),
          scheduledSessions: state.scheduledSessions.map((s) =>
            s.completedBikeId === id
              ? { ...s, status: 'planned' as const, completedBikeId: undefined }
              : s,
          ),
        })),

      deleteWorkout: (id) =>
        set((state) => ({
          workouts: state.workouts.filter((w) => w.id !== id),
          loggedSets: state.loggedSets.filter((ls) => ls.workoutId !== id),
          scheduledSessions: state.scheduledSessions.map((s) =>
            s.completedWorkoutId === id
              ? { ...s, status: 'planned' as const, completedWorkoutId: undefined }
              : s,
          ),
        })),

      exportBackupJson: () => {
        const s = get()
        return JSON.stringify(
          {
            app: 'sveta-hybrid-training',
            version: 1,
            exportedAt: new Date().toISOString(),
            settings: s.settings,
            programStartMonday: s.programStartMonday,
            scheduledSessions: s.scheduledSessions,
            workouts: s.workouts,
            loggedSets: s.loggedSets,
            bikeSessions: s.bikeSessions,
            exerciseNotes: s.exerciseNotes,
            bodyMeasurements: s.bodyMeasurements,
          },
          null,
          2,
        )
      },

      importBackupJson: (jsonText) => {
        try {
          const parsed = JSON.parse(jsonText)
          if (parsed.app !== 'sveta-hybrid-training') {
            return { ok: false, error: 'Файл не похож на бэкап Sveta Hybrid Training' }
          }
          set((state) => ({
            settings: { ...state.settings, ...(parsed.settings ?? {}) },
            programStartMonday: parsed.programStartMonday ?? state.programStartMonday,
            scheduledSessions: Array.isArray(parsed.scheduledSessions)
              ? parsed.scheduledSessions
              : state.scheduledSessions,
            workouts: Array.isArray(parsed.workouts) ? parsed.workouts : state.workouts,
            loggedSets: Array.isArray(parsed.loggedSets) ? parsed.loggedSets : state.loggedSets,
            bikeSessions: Array.isArray(parsed.bikeSessions) ? parsed.bikeSessions : state.bikeSessions,
            exerciseNotes:
              parsed.exerciseNotes && typeof parsed.exerciseNotes === 'object'
                ? { ...state.exerciseNotes, ...parsed.exerciseNotes }
                : state.exerciseNotes,
            bodyMeasurements: Array.isArray(parsed.bodyMeasurements)
              ? parsed.bodyMeasurements
              : state.bodyMeasurements,
          }))
          return { ok: true }
        } catch {
          return { ok: false, error: 'Не удалось прочитать JSON-файл' }
        }
      },
    }),
    {
      name: 'sveta-hybrid-training-v1',
      version: 6,
      migrate: (persistedState: unknown, version: number) => {
        let state = (persistedState ?? {}) as Record<string, unknown>
        if (version < 2) {
          const monday = weekStartMonday(todayIso())
          state = {
            ...state,
            programStartMonday: monday,
            scheduledSessions: generateScheduleWeeks(monday, 12),
            settings: {
              ...DEFAULT_SETTINGS,
              ...((state.settings as Record<string, unknown>) ?? {}),
              weeklyBikeGoalMin: 75,
            },
          }
        }
        if (version < 3) {
          const monday =
            typeof state.programStartMonday === 'string' && state.programStartMonday
              ? state.programStartMonday
              : weekStartMonday(todayIso())
          const existing = Array.isArray(state.scheduledSessions)
            ? (state.scheduledSessions as ScheduledSession[])
            : generateScheduleWeeks(monday, 12)
          const hydrated = ensureEndlessScheduleHorizon(existing, monday, '2026-12-29', 8)
          state = {
            ...state,
            programStartMonday: monday,
            scheduledSessions: applySvetaDec27Adjustment(hydrated, monday),
          }
        }
        if (version < 4) {
          const existingSettings = (state.settings as Record<string, unknown>) ?? {}
          state = {
            ...state,
            settings: {
              ...DEFAULT_SETTINGS,
              ...existingSettings,
              fontScale: 'large',
            },
          }
        }
        if (version < 5) {
          state = {
            ...state,
            exerciseNotes:
              state.exerciseNotes && typeof state.exerciseNotes === 'object'
                ? state.exerciseNotes
                : {},
          }
        }
        if (version < 6) {
          const existingSettings = (state.settings as Record<string, unknown>) ?? {}
          state = {
            ...state,
            settings: {
              ...DEFAULT_SETTINGS,
              ...existingSettings,
              heightCm: existingSettings.heightCm ?? null,
            },
            bodyMeasurements: Array.isArray(state.bodyMeasurements) ? state.bodyMeasurements : [],
          }
        }
        return state
      },
      partialize: (state) => ({
        settings: state.settings,
        programStartMonday: state.programStartMonday,
        scheduledSessions: state.scheduledSessions,
        workouts: state.workouts,
        loggedSets: state.loggedSets,
        bikeSessions: state.bikeSessions,
        exerciseNotes: state.exerciseNotes,
        bodyMeasurements: state.bodyMeasurements,
        activeWorkout: state.activeWorkout,
      }),
    },
  ),
)
