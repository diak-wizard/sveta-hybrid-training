export type WorkoutMode = 'omni_x1_pro' | 'free_weights'

export type ThemeMode = 'dark' | 'light'

export type OmniAnchor = 'low' | 'mid' | 'high' | 'pullup' | 'none'

export type OmniAttachmentId =
  | 'barbell'
  | 'handles'
  | 'handle_single'
  | 'rope'
  | 'ankle'
  | 'pullup'
  | 'bodyweight'
  | 'band'

export type OmniMode = 'standard' | 'eccentric' | 'spring' | 'assisted'

export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'core'

export type AnatomicalRegion =
  | 'upper_chest'
  | 'mid_chest'
  | 'front_delts'
  | 'side_delts'
  | 'biceps'
  | 'forearms'
  | 'abs'
  | 'quads'
  | 'traps'
  | 'rear_delts'
  | 'lats'
  | 'mid_back'
  | 'lower_back'
  | 'triceps'
  | 'glutes'
  | 'hamstrings'
  | 'calves'

export type EquipmentType =
  | 'barbell'
  | 'dumbbell'
  | 'machine'
  | 'cable'
  | 'bodyweight'
  | 'band'

export type MovementPattern =
  | 'squat'
  | 'hinge'
  | 'push_horizontal'
  | 'push_vertical'
  | 'pull_horizontal'
  | 'pull_vertical'
  | 'lunge'
  | 'isolation'

export type SessionType = 'strength' | 'bike' | 'rest'

export type BikeWorkoutKind = 'z2_base' | 'fat_burn' | 'recovery' | 'cadence' | 'tempo' | 'intervals'

export type ScheduledStatus = 'planned' | 'done' | 'skipped'

export interface OmniSetup {
  attachmentId: OmniAttachmentId
  attachmentLabel: string
  anchor: OmniAnchor
  anchorLabel: string
  usesBench: boolean
  dualCable: boolean
  defaultMode: OmniMode
  maxLoad: number
}

export interface Exercise {
  id: string
  nameRu: string
  nameShort?: string
  muscleGroup: MuscleGroup
  equipment: EquipmentType
  movementPattern: MovementPattern
  isUnilateral?: boolean
  /** Explicit anatomical region weights (1.0 primary, 0.35-0.65 synergist) */
  regionWeights: Partial<Record<AnatomicalRegion, number>>
  omniSetup?: OmniSetup
  techniqueHint?: string
}

export interface PlannedExerciseSlot {
  id: string
  orderIndex: number
  /** Exercise ID used when training in Omni X1 Pro mode (default) */
  omniExerciseId: string
  /** Original exercise ID from Sveta's gym program */
  gymExerciseId: string
  /** Target reps per set (supports uniform like [15,15,15,15] or pyramids [25,20,15,12,10] or 5th-set specials [15,15,15,15,40]) */
  targetRepsPerSet: number[]
  targetRepsMax?: number
  targetRpe?: number
  restSeconds: number
  /** Shared tag ('A', 'B', 'C', etc.) for pre-linked supersets / trisets */
  supersetPair?: string
  /** Exact coach note from Sveta's program (tempo, pauses, drop-sets) */
  coachCue?: string
  /** Omni-specific coaching tip if different from gym */
  omniCue?: string
}

export interface BikePhase {
  label: string
  minutes: number
  zone: 1 | 2 | 3 | 4
  rpmTarget: string
  damper: string
  cue: string
}

export interface BikeWorkoutTemplate {
  id: string
  title: string
  subtitle: string
  kind: BikeWorkoutKind
  durationMin: number
  damperRange: string
  dragFactorRange: string
  paceTargetPer1000m: string
  rpmRange: string
  zoneLabel: string
  benefits: string
  phases: BikePhase[]
}

export interface ProgramDayTemplate {
  dayKey: string
  dayOfWeek: number // 1 = Mon ... 7 = Sun
  slot: 1 | 2 // 1 = primary session, 2 = optional secondary BikeErg on upper days
  sessionType: SessionType
  title: string
  subtitle: string
  coachOverview?: string
  exercises?: PlannedExerciseSlot[]
  bikeTemplateId?: string
}

export interface ScheduledSession {
  id: string
  weekNo: number
  dayKey: string
  date: string // YYYY-MM-DD
  status: ScheduledStatus
  completedWorkoutId?: string
  completedBikeId?: string
  /** Optional per-week rotating Concept2 BikeErg template for fat-burn & cardio variety */
  bikeTemplateIdOverride?: string
  /** e.g. 'Фаза A · База Z2', 'Фаза B · Каденс', 'Фаза C · Темп', 'Фаза D · Длинная Z2' */
  bikeCycleLabel?: string
}

export interface LoggedSet {
  id: string
  workoutId: string
  exerciseId: string
  setIndex: number
  weight: number
  reps: number
  rpe: number | null
  isWarmup: boolean
  completedAt: string
}

export interface WorkoutSubstitution {
  originalName: string
  replacementName: string
  shiftNote: string
}

export interface Workout {
  id: string
  scheduledSessionId?: string
  dayKey?: string
  title: string
  gymMode: WorkoutMode
  startedAt: string
  finishedAt: string
  durationMin: number
  totalSets: number
  totalTonnage: number
  substitutions?: WorkoutSubstitution[]
  regionFocus?: Partial<Record<AnatomicalRegion, number>>
}

export interface BodyMeasurement {
  id: string
  date: string // YYYY-MM-DD
  weightKg?: number
  waistCm?: number
  neckCm?: number
  hipsCm?: number
}

export interface ExerciseNote {
  exerciseId: string
  text: string
  updatedAt: string // ISO timestamp
}

export interface BikeSession {
  id: string
  scheduledSessionId?: string
  templateId?: string
  date: string // YYYY-MM-DD
  title: string
  kind: BikeWorkoutKind
  durationMin: number
  distanceKm: number
  avgWatts: number
  avgPaceSecPer1000m?: number
  avgHr?: number
  avgRpm?: number
  damper?: number
  caloriesEst: number
  rpe?: number
  notes?: string
  createdAt: string
}

export interface ActiveSetItem {
  id: string
  setIndex: number
  targetReps: number
  targetRepsMax?: number
  weight: string
  reps: string
  rpe: number | null
  isWarmup: boolean
  completed: boolean
  completedAt?: string
  isSpecialSet?: boolean
}

export interface ActiveExerciseItem {
  rowId: string
  slotId?: string
  exerciseId: string
  omniExerciseId?: string
  gymExerciseId?: string
  supersetGroup: string | null
  supersetTag: string | null
  restSeconds: number
  targetRpe: number
  coachCue?: string
  omniCue?: string
  replacedFromExerciseId?: string
  replacedShiftNote?: string
  sets: ActiveSetItem[]
}

export interface ActiveWorkoutState {
  isActive: boolean
  workoutId: string
  scheduledSessionId?: string
  dayKey?: string
  title: string
  gymMode: WorkoutMode
  startedAt: string
  coachOverview?: string
  exercises: ActiveExerciseItem[]
  restTimerEndAt: number | null
  restTimerTotalSec: number
  restTimerLabel: string
}

export type FontScale = 'normal' | 'large' | 'xlarge'

export interface UserSettings {
  userName: string
  age: number
  maxHrOverride: number | null
  heightCm?: number | null
  defaultGymMode: WorkoutMode
  theme: ThemeMode
  fontScale: FontScale
  soundEnabled: boolean
  weeklyBikeGoalMin: number
  /** Key: originalExerciseId -> preferred replacementExerciseId */
  preferredReplacements: Record<string, string>
}

export interface HrZone {
  zone: 1 | 2 | 3 | 4 | 5
  name: string
  shortLabel: string
  minBpm: number
  maxBpm: number
  description: string
}

export type RecoveryStatus = 'fresh' | 'recovering' | 'fatigued'

export interface AnatomicalRegionStatus {
  region: AnatomicalRegion
  labelRu: string
  parentGroup: MuscleGroup
  isFront: boolean
  status: RecoveryStatus
  hoursSinceLast: number | null
  weeklySets: number
  hintRu: string
}
