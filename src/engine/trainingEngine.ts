import {
  BIKE_ROTATION_CYCLE,
  BIKE_TEMPLATES_BY_ID,
  EXERCISES_BY_ID,
  EXERCISES_CATALOG,
  PROGRAM_DAYS_BY_KEY,
  SVETA_WEEK_TEMPLATE,
} from '../data/svetaProgram'
import type { BikeWeekRotation } from '../data/svetaProgram'
import type {
  ActiveExerciseItem,
  AnatomicalRegion,
  AnatomicalRegionStatus,
  BikeSession,
  BikeWorkoutTemplate,
  Exercise,
  HrZone,
  LoggedSet,
  MuscleGroup,
  OmniSetup,
  RecoveryStatus,
  ScheduledSession,
  Workout,
  WorkoutMode,
} from '../types/models'

export const OMNI_MAX_TOTAL = 120
export const OMNI_MAX_SINGLE = 60

export const MUSCLE_LABELS_RU: Record<MuscleGroup, string> = {
  chest: 'Грудь',
  back: 'Спина',
  shoulders: 'Плечи',
  biceps: 'Бицепс',
  triceps: 'Трицепс',
  forearms: 'Предплечья',
  quads: 'Квадрицепсы',
  hamstrings: 'Заднее бедро',
  glutes: 'Ягодицы',
  calves: 'Икры',
  core: 'Кор',
}

export interface AnatomicalMeta {
  region: AnatomicalRegion
  labelRu: string
  parentGroup: MuscleGroup
  isFront: boolean
  hintRu: string
}

export const ANATOMICAL_REGIONS: AnatomicalMeta[] = [
  { region: 'upper_chest', labelRu: 'Верх груди', parentGroup: 'chest', isFront: true, hintRu: 'Наклонные жимы, подъёмы перед собой' },
  { region: 'mid_chest', labelRu: 'Грудь (середина)', parentGroup: 'chest', isFront: true, hintRu: 'Отжимания, бабочка, сведения в кроссовере' },
  { region: 'front_delts', labelRu: 'Передняя дельта', parentGroup: 'shoulders', isFront: true, hintRu: 'Жимы вверх, Жим Арнольда, подъёмы перед собой' },
  { region: 'side_delts', labelRu: 'Средняя дельта', parentGroup: 'shoulders', isFront: true, hintRu: 'Махи в стороны, протяжки широким хватом' },
  { region: 'biceps', labelRu: 'Бицепс', parentGroup: 'biceps', isFront: true, hintRu: 'Сгибания со штангой, молотки, тяги' },
  { region: 'forearms', labelRu: 'Предплечья', parentGroup: 'forearms', isFront: true, hintRu: 'Хват в тягах, молотках и подтягиваниях' },
  { region: 'abs', labelRu: 'Пресс и кор', parentGroup: 'core', isFront: true, hintRu: 'Стабилизация в приседах, планках и пуловерах' },
  { region: 'quads', labelRu: 'Квадрицепсы', parentGroup: 'quads', isFront: true, hintRu: 'Разгибания сидя, узкий/фронтальный присед, Сиси-присед' },
  { region: 'traps', labelRu: 'Трапеции', parentGroup: 'back', isFront: false, hintRu: 'Тяги к лицу, протяжки, тяга в наклоне' },
  { region: 'rear_delts', labelRu: 'Задняя дельта', parentGroup: 'shoulders', isFront: false, hintRu: 'Бабочка назад, косичка, перекрёстные разведения' },
  { region: 'lats', labelRu: 'Широчайшие', parentGroup: 'back', isFront: false, hintRu: 'Подтягивания, пуловер с канатом, узкие тяги к поясу' },
  { region: 'mid_back', labelRu: 'Середина спины', parentGroup: 'back', isFront: false, hintRu: 'Тяга Т-грифа, тяга в наклоне, тяга в Хаммере' },
  { region: 'lower_back', labelRu: 'Поясница', parentGroup: 'back', isFront: false, hintRu: 'Мёртвая тяга, гиперэкстензия, тяга в наклоне' },
  { region: 'triceps', labelRu: 'Трицепс', parentGroup: 'triceps', isFront: false, hintRu: 'Обратные отжимания, разгибания в наклоне и из-за головы' },
  { region: 'glutes', labelRu: 'Ягодицы', parentGroup: 'glutes', isFront: false, hintRu: 'Мост, отведения, махи, пулл-тру, выпады и сумо' },
  { region: 'hamstrings', labelRu: 'Заднее бедро', parentGroup: 'hamstrings', isFront: false, hintRu: 'Сгибания ног лёжа, мёртвая тяга на прямых ногах' },
  { region: 'calves', labelRu: 'Икры', parentGroup: 'calves', isFront: false, hintRu: 'Concept2 BikeErg, приседания и сгибания ног' },
]

export function modeUnit(mode: WorkoutMode): string {
  return mode === 'omni_x1_pro' ? 'магн.' : 'кг'
}

export function modeBadge(mode: WorkoutMode): string {
  return mode === 'omni_x1_pro' ? 'Omni X1' : 'Зал'
}

export function formatNum(v: number): string {
  const rounded = Math.round(v * 100) / 100
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace('.', ',')
}

/**
 * Краткая читаемая сводка весов и повторов прошлой тренировки по упражнению:
 * - если все подходы были с одним весом → «22 магн. × 15 / 15 / 14 / 12»
 * - если веса отличались (пирамида / дропсет) → «18×15 · 20×12 · 22×10 магн.»
 */
export function formatPreviousSetsSummary(
  prevSets: { weight: number; reps: number; rpe?: number | null }[],
  unit: string,
): string | null {
  if (prevSets.length === 0) return null
  const valid = prevSets.filter((s) => s.weight > 0 || s.reps > 0)
  if (valid.length === 0) return null
  const firstW = valid[0].weight
  const sameWeight = valid.every((s) => Math.abs(s.weight - firstW) < 0.05)
  if (sameWeight && firstW > 0) {
    return `${formatNum(firstW)} ${unit} × ${valid.map((s) => s.reps).join(' / ')}`
  }
  return `${valid.map((s) => `${formatNum(s.weight)}×${s.reps}`).join(' · ')} ${unit}`
}

// ─── Date & Schedule Helpers ──────────────────────────────────────────────

export function toIsoDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function todayIso(): string {
  return toIsoDate(new Date())
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoDate(iso)
  dt.setDate(dt.getDate() + days)
  return toIsoDate(dt)
}

/** 1 = Mon ... 7 = Sun */
export function isoDayOfWeek(iso: string): number {
  const js = parseIsoDate(iso).getDay()
  return js === 0 ? 7 : js
}

export function weekStartMonday(iso: string): string {
  return addDaysIso(iso, -(isoDayOfWeek(iso) - 1))
}

export const DOW_SHORT_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] as const

const MONTHS_RU = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']

export function formatRuDate(iso: string): string {
  const dt = parseIsoDate(iso)
  return `${dt.getDate()} ${MONTHS_RU[dt.getMonth()]}`
}

export function bikeRotationForWeek(weekNo: number): BikeWeekRotation {
  const idx = ((Math.max(1, weekNo) - 1) % BIKE_ROTATION_CYCLE.length + BIKE_ROTATION_CYCLE.length) % BIKE_ROTATION_CYCLE.length
  return BIKE_ROTATION_CYCLE[idx]
}

export function resolveBikeTemplateForSession(session: ScheduledSession): BikeWorkoutTemplate | undefined {
  const day = PROGRAM_DAYS_BY_KEY[session.dayKey]
  if (!day || day.sessionType !== 'bike') return undefined
  if (session.bikeTemplateIdOverride && BIKE_TEMPLATES_BY_ID[session.bikeTemplateIdOverride]) {
    return BIKE_TEMPLATES_BY_ID[session.bikeTemplateIdOverride]
  }
  const rot = bikeRotationForWeek(session.weekNo)
  const tplId =
    session.dayKey === 'wed-bike-1'
      ? rot.wedTemplateId
      : session.dayKey === 'sat-bike-2'
        ? rot.satTemplateId
        : day.bikeTemplateId
  return tplId ? BIKE_TEMPLATES_BY_ID[tplId] : undefined
}

export function resolveSessionTitle(session: ScheduledSession): string {
  const day = PROGRAM_DAYS_BY_KEY[session.dayKey]
  if (!day) return ''
  if (day.sessionType === 'bike') {
    return resolveBikeTemplateForSession(session)?.title ?? day.title
  }
  return day.title
}

export function generateSingleScheduleWeek(startMondayIso: string, weekNo: number): ScheduledSession[] {
  const wMonday = addDaysIso(startMondayIso, (weekNo - 1) * 7)
  const rot = bikeRotationForWeek(weekNo)
  return SVETA_WEEK_TEMPLATE.map((dayTpl) => {
    const date = addDaysIso(wMonday, dayTpl.dayOfWeek - 1)
    let bikeTemplateIdOverride: string | undefined
    let bikeCycleLabel: string | undefined
    if (dayTpl.sessionType === 'bike') {
      bikeCycleLabel = rot.label
      if (dayTpl.dayKey === 'wed-bike-1') bikeTemplateIdOverride = rot.wedTemplateId
      else if (dayTpl.dayKey === 'sat-bike-2') bikeTemplateIdOverride = rot.satTemplateId
    }
    return {
      id: `sched-w${weekNo}-${dayTpl.dayKey}`,
      weekNo,
      dayKey: dayTpl.dayKey,
      date,
      status: 'planned',
      bikeTemplateIdOverride,
      bikeCycleLabel,
    }
  })
}

export function generateScheduleWeeks(startMondayIso: string, weeksCount = 12): ScheduledSession[] {
  const out: ScheduledSession[] = []
  for (let w = 1; w <= weeksCount; w++) {
    out.push(...generateSingleScheduleWeek(startMondayIso, w))
  }
  return out
}

/**
 * Бесконечный цикл: автоматически достраивает будущие недели (сохраняя всю историю и DONE),
 * чтобы впереди всегда было минимум `minFutureWeeks` недель (по умолчанию 8).
 */
export function ensureEndlessScheduleHorizon(
  existing: ScheduledSession[],
  startMondayIso: string,
  today: string,
  minFutureWeeks = 8,
): ScheduledSession[] {
  const horizonDate = addDaysIso(weekStartMonday(today), minFutureWeeks * 7)
  const existingIds = new Set(existing.map((s) => s.id))
  const maxWeekNo = existing.reduce((m, s) => Math.max(m, s.weekNo), 0)
  const maxDate = existing.reduce((m, s) => (s.date > m ? s.date : m), '')

  if (maxDate >= horizonDate && maxWeekNo >= minFutureWeeks) {
    return existing
  }

  const next = [...existing]
  let w = Math.max(1, maxWeekNo + 1)
  let guard = 0
  while (guard < 120) {
    const weekMonday = addDaysIso(startMondayIso, (w - 1) * 7)
    if (weekMonday > horizonDate && w > minFutureWeeks) break
    for (const item of generateSingleScheduleWeek(startMondayIso, w)) {
      if (!existingIds.has(item.id)) {
        next.push(item)
        existingIds.add(item.id)
      }
    }
    w++
    guard++
  }
  return next
}

export function weekNoForDate(startMondayIso: string, dateIso: string): number {
  const start = parseIsoDate(startMondayIso).getTime()
  const targetMonday = parseIsoDate(weekStartMonday(dateIso)).getTime()
  const diffWeeks = Math.round((targetMonday - start) / (7 * 24 * 3600 * 1000))
  return Math.max(1, diffWeeks + 1)
}

/**
 * Точечная корректировка расписания 26–29 декабря 2026:
 * - Сб 26 дек: Отдых
 * - Вс 27 дек (сегодня): 1. Спина + Грудь
 * - Пн 28 дек (завтра): Concept2 Z2 Аэробная база (45 мин) — Зона 2
 * - Вт 29 дек (послезавтра): 2. Ягодицы + Квадры (Ноги)
 * - Ср 30 дек и далее: стандартный бесконечный цикл без изменений.
 */
export function applySvetaDec27Adjustment(
  sessions: ScheduledSession[],
  startMondayIso: string,
): ScheduledSession[] {
  const windowDates = new Set(['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29'])
  const canonicalIds = new Set([
    'sched-w1-sun-rest',
    'sched-w2-mon-1-back-chest',
    'sched-w1-sat-bike-2',
    'sched-w2-tue-2-glutes-quads',
  ])

  const doneByDate = new Map<string, ScheduledSession[]>()
  const kept: ScheduledSession[] = []

  for (const s of sessions) {
    if (windowDates.has(s.date)) {
      if (s.status === 'done') {
        kept.push(s)
        const list = doneByDate.get(s.date) ?? []
        list.push(s)
        doneByDate.set(s.date, list)
      }
      continue
    }
    if (canonicalIds.has(s.id) && s.status !== 'done') {
      continue
    }
    kept.push(s)
  }

  const desired: ScheduledSession[] = [
    {
      id: 'sched-w1-sun-rest',
      weekNo: weekNoForDate(startMondayIso, '2026-12-26'),
      dayKey: 'sun-rest',
      date: '2026-12-26',
      status: 'planned',
    },
    {
      id: 'sched-w2-mon-1-back-chest',
      weekNo: weekNoForDate(startMondayIso, '2026-12-27'),
      dayKey: 'mon-1-back-chest',
      date: '2026-12-27',
      status: 'planned',
    },
    {
      id: 'sched-w1-sat-bike-2',
      weekNo: weekNoForDate(startMondayIso, '2026-12-28'),
      dayKey: 'sat-bike-2',
      date: '2026-12-28',
      status: 'planned',
      bikeTemplateIdOverride: 'bike-z2-base-45',
      bikeCycleLabel: 'Кардио · Зона 2 (45 мин)',
    },
    {
      id: 'sched-w2-tue-2-glutes-quads',
      weekNo: weekNoForDate(startMondayIso, '2026-12-29'),
      dayKey: 'tue-2-glutes-quads',
      date: '2026-12-29',
      status: 'planned',
    },
  ]

  const keptIds = new Set(kept.map((s) => s.id))
  for (const item of desired) {
    if (doneByDate.has(item.date)) continue
    const id = keptIds.has(item.id) ? `${item.id}-adj` : item.id
    kept.push({ ...item, id })
    keptIds.add(id)
  }

  return kept.sort((a, b) => a.date.localeCompare(b.date))
}

export type RescheduleStrategy = 'swap' | 'combine'

/**
 * Переносит выбранную тренировку на любую дату (например, Сб кардио → Вс выходной):
 * - Если на целевой дате стоит «Отдых» → автоматически меняет их местами (сегодня становится отдыхом, завтра — тренировка).
 * - При strategy === 'swap' → обменивает датами с тренировкой на целевой дате.
 * - При strategy === 'combine' → переносит тренировку на целевую дату, позволяя совместить 2 сессии в один день.
 */
export function rescheduleScheduledSessions(
  sessions: ScheduledSession[],
  startMondayIso: string,
  sessionId: string,
  targetDateIso: string,
  strategy: RescheduleStrategy = 'swap',
): ScheduledSession[] {
  const source = sessions.find((s) => s.id === sessionId)
  if (!source || source.date === targetDateIso) return sessions

  const targetWeekNo = weekNoForDate(startMondayIso, targetDateIso)
  const targetSessions = sessions.filter(
    (s) => s.date === targetDateIso && s.id !== source.id,
  )
  const targetRest = targetSessions.find(
    (s) => PROGRAM_DAYS_BY_KEY[s.dayKey]?.sessionType === 'rest',
  )

  // Case 1: Target day is Rest -> swap cleanly so original day becomes Rest!
  if (targetRest) {
    return sessions.map((s) => {
      if (s.id === source.id) {
        return {
          ...s,
          date: targetDateIso,
          weekNo: targetWeekNo,
          status: s.status === 'skipped' ? 'planned' : s.status,
        }
      }
      if (s.id === targetRest.id) {
        return {
          ...s,
          date: source.date,
          weekNo: source.weekNo,
        }
      }
      return s
    })
  }

  // Case 2: Swap with another session on target date
  if (strategy === 'swap' && targetSessions.length > 0) {
    const swapTarget =
      targetSessions.find((s) => s.status !== 'done') ?? targetSessions[0]
    return sessions.map((s) => {
      if (s.id === source.id) {
        return {
          ...s,
          date: targetDateIso,
          weekNo: targetWeekNo,
          status: s.status === 'skipped' ? 'planned' : s.status,
        }
      }
      if (s.id === swapTarget.id) {
        return {
          ...s,
          date: source.date,
          weekNo: source.weekNo,
        }
      }
      return s
    })
  }

  // Case 3: Combine on target date (or target date had no sessions)
  return sessions.map((s) =>
    s.id === source.id
      ? {
          ...s,
          date: targetDateIso,
          weekNo: targetWeekNo,
          status: s.status === 'skipped' ? 'planned' : s.status,
        }
      : s,
  )
}

/**
 * Обменивает местами ВСЕ запланированные сессии между двумя произвольными датами (включая разные недели).
 * Например: Вс (Отдых) ⇄ Пн (1. Спина + Грудь) или Вт (Ноги) ⇄ Чт (Дельты + Руки).
 */
export function swapAllSessionsBetweenDates(
  sessions: ScheduledSession[],
  startMondayIso: string,
  dateA: string,
  dateB: string,
): ScheduledSession[] {
  if (dateA === dateB) return sessions
  const weekA = weekNoForDate(startMondayIso, dateA)
  const weekB = weekNoForDate(startMondayIso, dateB)
  return sessions.map((s) => {
    if (s.date === dateA) {
      return {
        ...s,
        date: dateB,
        weekNo: weekB,
        status: s.status === 'skipped' ? 'planned' : s.status,
      }
    }
    if (s.date === dateB) {
      return {
        ...s,
        date: dateA,
        weekNo: weekA,
        status: s.status === 'skipped' ? 'planned' : s.status,
      }
    }
    return s
  })
}

export type RestDayMode = 'cascade' | 'swap_nearest_rest' | 'skip'

/**
 * Назначает день отдыха на любую выбранную дату `targetDateIso`, не ломая смысл программы:
 * - 'cascade' (рекомендуется): переводит `targetDateIso` в Отдых и сдвигает все последующие
 *   невыполненные тренировки на +1 день до ближайшего запланированного дня отдыха (поглощая его),
 *   сохраняя точный порядок 1 → 2 → Bike → 3 → 4 → Bike и 72ч между днями ног!
 * - 'swap_nearest_rest': обменивает `targetDateIso` с ближайшим будущим днём отдыха.
 * - 'skip': помечает тренировку на `targetDateIso` как пропущенную (удобно при болезни), остальные дни не трогает.
 */
export function makeDateRestDay(
  sessions: ScheduledSession[],
  startMondayIso: string,
  targetDateIso: string,
  mode: RestDayMode = 'cascade',
): ScheduledSession[] {
  const onTarget = sessions.filter((s) => s.date === targetDateIso)
  const alreadyRestOnly =
    onTarget.length > 0 &&
    onTarget.every((s) => PROGRAM_DAYS_BY_KEY[s.dayKey]?.sessionType === 'rest')
  if (alreadyRestOnly) return sessions

  if (mode === 'skip') {
    return sessions.map((s) =>
      s.date === targetDateIso && s.status !== 'done'
        ? { ...s, status: 'skipped' }
        : s,
    )
  }

  // Find the nearest future Rest session after targetDateIso
  const nearestFutureRest = sessions
    .filter(
      (s) =>
        s.date > targetDateIso &&
        PROGRAM_DAYS_BY_KEY[s.dayKey]?.sessionType === 'rest',
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0]

  if (mode === 'swap_nearest_rest') {
    if (!nearestFutureRest) {
      return makeDateRestDay(sessions, startMondayIso, targetDateIso, 'skip')
    }
    return swapAllSessionsBetweenDates(
      sessions,
      startMondayIso,
      targetDateIso,
      nearestFutureRest.date,
    )
  }

  // 'cascade': shift every planned session in [targetDateIso .. absorbDate - 1] forward by +1 day,
  // and place the absorbed Rest day on targetDateIso!
  const absorbRestDate = nearestFutureRest?.date ?? addDaysIso(targetDateIso, 7)

  return sessions.map((s) => {
    if (nearestFutureRest && s.id === nearestFutureRest.id) {
      return {
        ...s,
        date: targetDateIso,
        weekNo: weekNoForDate(startMondayIso, targetDateIso),
        status: 'planned',
      }
    }
    if (
      s.date >= targetDateIso &&
      s.date < absorbRestDate &&
      s.status !== 'done' &&
      PROGRAM_DAYS_BY_KEY[s.dayKey]?.sessionType !== 'rest'
    ) {
      const nextDate = addDaysIso(s.date, 1)
      return {
        ...s,
        date: nextDate,
        weekNo: weekNoForDate(startMondayIso, nextDate),
        status: s.status === 'skipped' ? 'planned' : s.status,
      }
    }
    return s
  })
}

const LEG_DAY_KEYS = new Set(['tue-2-glutes-quads', 'fri-4-glutes-hamstrings'])

/**
 * Мягкая тренерская проверка: предупреждает, если после переноса два тяжёлых дня ног/ягодиц
 * оказались подряд (или 4+ силовых подряд без отдыха/кардио), но никогда не блокирует выбор.
 */
export function evaluateScheduleWarningForWeek(
  sessions: ScheduledSession[],
  weekNo: number,
): string | null {
  const weekNonRest = sessions
    .filter(
      (s) =>
        s.weekNo === weekNo &&
        s.status !== 'skipped' &&
        PROGRAM_DAYS_BY_KEY[s.dayKey]?.sessionType !== 'rest',
    )
    .sort((a, b) => a.date.localeCompare(b.date))

  // Check back-to-back leg days
  const legDates = weekNonRest
    .filter((s) => LEG_DAY_KEYS.has(s.dayKey))
    .map((s) => s.date)
    .sort()
  for (let i = 1; i < legDates.length; i++) {
    const diffDays = Math.round(
      (parseIsoDate(legDates[i]).getTime() - parseIsoDate(legDates[i - 1]).getTime()) /
        (24 * 3600 * 1000),
    )
    if (diffDays <= 1) {
      return 'Две тренировки ног/ягодиц стоят подряд — мышцам лучше ≥ 48 ч восстановления.'
    }
  }

  // Check 4 consecutive strength days without BikeErg or Rest
  const strengthDates = Array.from(
    new Set(
      weekNonRest
        .filter((s) => PROGRAM_DAYS_BY_KEY[s.dayKey]?.sessionType === 'strength')
        .map((s) => s.date),
    ),
  ).sort()
  let streak = 1
  for (let i = 1; i < strengthDates.length; i++) {
    const diff = Math.round(
      (parseIsoDate(strengthDates[i]).getTime() - parseIsoDate(strengthDates[i - 1]).getTime()) /
        (24 * 3600 * 1000),
    )
    if (diff === 1) {
      streak++
      if (streak >= 4) {
        return '4 силовые подряд без паузы — лучше разделить их днём Concept2 или отдыхом.'
      }
    } else {
      streak = 1
    }
  }
  return null
}

/**
 * Проверяет, вызовет ли перенос конкретной сессии на `targetDateIso` конфликт ног подряд.
 */
export function previewMoveConflictHint(
  sessions: ScheduledSession[],
  startMondayIso: string,
  sessionId: string,
  targetDateIso: string,
  strategy: RescheduleStrategy = 'swap',
): string | null {
  const simulated = rescheduleScheduledSessions(
    sessions,
    startMondayIso,
    sessionId,
    targetDateIso,
    strategy,
  )
  const targetWeek = weekNoForDate(startMondayIso, targetDateIso)
  return evaluateScheduleWarningForWeek(simulated, targetWeek)
}

// ─── HR Zones & Concept2 BikeErg Engine (Age 49 default) ──────────────────

export function estimateMaxHr(age: number, override?: number | null): number {
  if (override && override >= 130 && override <= 210) return Math.round(override)
  // Tanaka formula: 208 - 0.7 * age (for 49 -> 174 bpm, more accurate for 40+ athletes than 220-age)
  return Math.round(208 - 0.7 * Math.max(18, Math.min(85, age)))
}

export function calculateHrZones(age: number, maxHrOverride?: number | null): HrZone[] {
  const maxHr = estimateMaxHr(age, maxHrOverride)
  return [
    {
      zone: 1,
      name: 'Восстановление',
      shortLabel: 'Z1',
      minBpm: Math.round(maxHr * 0.55),
      maxBpm: Math.round(maxHr * 0.65) - 1,
      description: 'Снятие крепатуры после ног, разминка и заминка',
    },
    {
      zone: 2,
      name: 'Аэробная база и жиросжигание',
      shortLabel: 'Z2',
      minBpm: Math.round(maxHr * 0.65),
      maxBpm: Math.round(maxHr * 0.75),
      description: 'Основная зона: макс. окисление жиров, рост митохондрий, свежие ноги',
    },
    {
      zone: 3,
      name: 'Аэробный темп',
      shortLabel: 'Z3',
      minBpm: Math.round(maxHr * 0.75) + 1,
      maxBpm: Math.round(maxHr * 0.84),
      description: 'Бодрый ровный темп для роста аэробного порога',
    },
    {
      zone: 4,
      name: 'Пороговая работа',
      shortLabel: 'Z4',
      minBpm: Math.round(maxHr * 0.84) + 1,
      maxBpm: Math.round(maxHr * 0.92),
      description: 'Короткие ускорения 30/30, высокий метаболический отклик',
    },
    {
      zone: 5,
      name: 'Пик (VO2max)',
      shortLabel: 'Z5',
      minBpm: Math.round(maxHr * 0.92) + 1,
      maxBpm: maxHr,
      description: 'Не требуется для базовой программы',
    },
  ]
}

/**
 * Concept2 PM5 official calorie formula:
 * kcal/hr = (watts * 4) + 300  =>  total kcal = ((watts * 4) + 300) / 60 * durationMin
 */
export function estimateConcept2Calories(durationMin: number, avgWatts: number): number {
  const safeMin = Math.max(0, durationMin)
  const safeWatts = Math.max(30, avgWatts)
  return Math.round(((safeWatts * 4 + 300) / 60) * safeMin)
}

/**
 * Concept2 BikeErg pace/1000m from Watts:
 * Concept2 BikeErg uses Watts = 2.8 / (pace_sec_per_m)^3 * 8 => pace_per_1000m = (2.8 / (watts / 8))^(1/3) * 1000
 * Wait: on Concept2 BikeErg, pace is per 1000m where Watts = 2.80 / (split_sec / 1000)^3?
 * Actually Concept2 official BikeErg formula: Watts = 2.80 / (t/1000)^3 where t = sec per 1000m? No, 1000m on BikeErg = 500m on RowErg,
 * so for BikeErg: t_1000m = 1000 * cbrt(2.80 / watts) / 2 -> check: at 100W, cbrt(0.028)=0.3036 -> *500 = 151.8s = 2:32 /1000m!
 * At 150W, cbrt(2.8/150)=0.2653 -> *500 = 132.6s = 2:13 /1000m! At 200W -> 120.5s = 2:00 /1000m! Exact PM5 match!
 */
export function bikeErgPaceSecPer1000m(avgWatts: number): number {
  if (avgWatts <= 10) return 180
  return Math.round(500 * Math.cbrt(2.8 / avgWatts))
}

export function formatPace(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = Math.round(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function estimateBikeErgDistanceKm(durationMin: number, avgWatts: number): number {
  const paceSec = bikeErgPaceSecPer1000m(avgWatts)
  if (paceSec <= 0) return 0
  const km = (durationMin * 60) / paceSec
  return Math.round(km * 10) / 10
}

// ─── Omni Setup Helper ────────────────────────────────────────────────────

export function getOmniSetup(ex: Exercise): OmniSetup {
  if (ex.omniSetup) return ex.omniSetup
  return {
    attachmentId: 'handles',
    attachmentLabel: 'Smart Handles (2 троса)',
    anchor: 'low',
    anchorLabel: 'Низ',
    usesBench: false,
    dualCable: true,
    defaultMode: 'standard',
    maxLoad: OMNI_MAX_TOTAL,
  }
}

// ─── Double Progressive Overload Engine (Weight + Reps + RPE) ─────────────

export type ProgressionAction =
  | 'increase_weight'
  | 'increase_reps'
  | 'hold'
  | 'none'

export interface ProgressivePlan {
  action: ProgressionAction
  suggestedWeight: number | null
  weightDelta: number
  headline: string
  previousSummary: string
}

export interface HistoricalSet {
  weight: number
  reps: number
  rpe: number | null
}

export function getPreviousSessionSets(
  exerciseId: string,
  gymMode: WorkoutMode,
  workouts: Workout[],
  loggedSets: LoggedSet[],
): HistoricalSet[] {
  const matchingWorkouts = workouts
    .filter((w) => w.gymMode === gymMode)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))

  for (const w of matchingWorkouts) {
    const sets = loggedSets
      .filter((s) => s.workoutId === w.id && s.exerciseId === exerciseId && !s.isWarmup)
      .sort((a, b) => a.setIndex - b.setIndex)
    if (sets.length > 0) {
      return sets.map((s) => ({ weight: s.weight, reps: s.reps, rpe: s.rpe }))
    }
  }
  return []
}

export function analyzeProgressiveOverload(params: {
  exercise: Exercise
  gymMode: WorkoutMode
  targetRepsPerSet: number[]
  targetRepsMax?: number
  targetRpe?: number
  previousSets: HistoricalSet[]
}): ProgressivePlan {
  const { exercise, gymMode, targetRepsPerSet, targetRepsMax, targetRpe = 8.5, previousSets } = params
  if (previousSets.length === 0) {
    return {
      action: 'none',
      suggestedWeight: null,
      weightDelta: 0,
      headline: '',
      previousSummary: '',
    }
  }

  const unit = modeUnit(gymMode)
  const isOmni = gymMode === 'omni_x1_pro'
  const setup = isOmni ? getOmniSetup(exercise) : null
  const maxLoad = setup ? setup.maxLoad : Number.POSITIVE_INFINITY

  const topWeight = Math.max(...previousSets.map((s) => s.weight))
  const minRepsDone = Math.min(...previousSets.map((s) => s.reps))
  const maxRepsDone = Math.max(...previousSets.map((s) => s.reps))
  const rpes = previousSets.map((s) => s.rpe).filter((r): r is number => r !== null)
  const avgRpe = rpes.length > 0 ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null

  const prevRepsStr = minRepsDone === maxRepsDone ? `${previousSets.length}×${maxRepsDone}` : `${previousSets.length}×${minRepsDone}–${maxRepsDone}`
  const previousSummary = topWeight > 0 ? `${formatNum(topWeight)} ${unit} · ${prevRepsStr}` : prevRepsStr

  // Bodyweight only progression
  if (topWeight <= 0) {
    return {
      action: 'increase_reps',
      suggestedWeight: 0,
      weightDelta: 0,
      headline: `Прошлый раз: ${prevRepsStr} → попробуй +1 повт. в подходе`,
      previousSummary,
    }
  }

  // Step size calibrated for female strength progression (finer increments on isolations/delts!)
  const isCompoundLower = exercise.movementPattern === 'squat' || exercise.movementPattern === 'hinge'
  const step = isOmni
    ? (setup?.dualCable && isCompoundLower && topWeight >= 25 ? 2 : 1)
    : (exercise.equipment === 'barbell' || exercise.equipment === 'machine' ? (isCompoundLower ? 2.5 : 1.25) : 1)

  const roundToStep = (w: number): number => {
    const r = Math.round(w / step) * step
    return Math.min(maxLoad, Math.max(step, r))
  }

  // Compare each logged set against its target (supports pyramids & 5th-set specials!)
  const baseTarget = targetRepsPerSet[0] || 12
  const upperGoal = targetRepsMax ? Math.max(baseTarget, targetRepsMax) : baseTarget
  const allMetOrExceeded = previousSets.every((s, idx) => {
    const targetForSet = targetRepsPerSet[idx] ?? baseTarget
    return s.reps >= targetForSet
  })
  const exceededAny = previousSets.some((s, idx) => {
    const targetForSet = targetRepsPerSet[idx] ?? baseTarget
    return s.reps >= Math.max(targetForSet + 1, upperGoal)
  })
  const pushedToFailure = avgRpe !== null && avgRpe >= 9.5
  const clearlyTooLight = avgRpe !== null && allMetOrExceeded && avgRpe <= Math.min(6.5, targetRpe - 1.5)

  if (allMetOrExceeded && pushedToFailure) {
    return {
      action: 'hold',
      suggestedWeight: topWeight,
      weightDelta: 0,
      headline: `RPE ${formatNum(avgRpe)} — держим ${formatNum(topWeight)} ${unit}, закрепляем технику и паузы`,
      previousSummary,
    }
  }

  if ((allMetOrExceeded && (exceededAny || targetRepsMax === undefined)) || clearlyTooLight) {
    const nextW = roundToStep(topWeight + step)
    const delta = nextW - topWeight
    if (delta > 0) {
      const reason = clearlyTooLight
        ? `было легко (RPE ${formatNum(avgRpe!)})`
        : exceededAny
          ? `перевыполнено (${prevRepsStr})`
          : `план выполнен (${prevRepsStr})`
      return {
        action: 'increase_weight',
        suggestedWeight: nextW,
        weightDelta: delta,
        headline: `Прогрессия +${formatNum(delta)} ${unit} → ${formatNum(nextW)} ${unit} (${reason})`,
        previousSummary,
      }
    }
  }

  const missedCount = previousSets.filter((s, idx) => s.reps < (targetRepsPerSet[idx] ?? baseTarget)).length
  if (missedCount === 0) {
    return {
      action: 'increase_reps',
      suggestedWeight: topWeight,
      weightDelta: 0,
      headline: `Держим ${formatNum(topWeight)} ${unit} → добери +1–2 повт. до верха (${upperGoal})`,
      previousSummary,
    }
  }

  return {
    action: 'hold',
    suggestedWeight: topWeight,
    weightDelta: 0,
    headline: `Закрепляем ${formatNum(topWeight)} ${unit} (было ${prevRepsStr}) до уверенного выполнения всех подходов`,
    previousSummary,
  }
}

// ─── Smart Superset & Triset Rest Trigger ─────────────────────────────────

export interface RestDecision {
  shouldStartRest: boolean
  restSeconds: number
  label: string
}

/**
 * Triggers rest timer ONLY after the LAST uncompleted exercise in a superset / triset completes that round.
 * Solo exercises trigger rest immediately after each working set.
 */
export function computeRestAfterSetComplete(
  exercises: ActiveExerciseItem[],
  completedExIndex: number,
  completedSetIndex: number,
): RestDecision {
  const ex = exercises[completedExIndex]
  if (!ex) return { shouldStartRest: false, restSeconds: 0, label: '' }

  const group = ex.supersetGroup
  if (!group) {
    return {
      shouldStartRest: true,
      restSeconds: ex.restSeconds,
      label: `Отдых · ${EXERCISES_BY_ID[ex.exerciseId]?.nameRu ?? 'упражнение'}`,
    }
  }

  const peers = exercises.filter((e) => e.supersetGroup === group)
  if (peers.length < 2) {
    return {
      shouldStartRest: true,
      restSeconds: ex.restSeconds,
      label: 'Отдых',
    }
  }

  // Check if all exercises in the superset/triset that HAVE this setIndex have completed it
  const peersWithThisRound = peers.filter((p) => completedSetIndex < p.sets.length)
  const allRoundCompleted = peersWithThisRound.every((p) => p.sets[completedSetIndex]?.completed)

  if (!allRoundCompleted) {
    return {
      shouldStartRest: false,
      restSeconds: 0,
      label: '',
    }
  }

  const maxRest = Math.max(...peers.map((p) => p.restSeconds))
  const groupKind = peers.length >= 3 ? 'трисета' : 'суперсета'
  return {
    shouldStartRest: true,
    restSeconds: maxRest,
    label: `Отдых после ${groupKind} ${ex.supersetTag ?? ''}`.trim(),
  }
}

// ─── Smart Fast Exercise Replacements & Muscle Shift ──────────────────────

export interface ReplacementCandidate {
  exercise: Exercise
  score: number
  isPreferred: boolean
  shiftNote: string
}

export function describeReplacementShift(original: Exercise, replacement: Exercise): string {
  const origRegions = Object.entries(original.regionWeights)
    .filter(([, w]) => (w ?? 0) >= 0.4)
    .map(([r]) => r as AnatomicalRegion)
  const repRegions = Object.entries(replacement.regionWeights)
    .filter(([, w]) => (w ?? 0) >= 0.4)
    .map(([r]) => r as AnatomicalRegion)

  const added = repRegions.filter((r) => !origRegions.includes(r))
  const regionLabel = (r: AnatomicalRegion) =>
    ANATOMICAL_REGIONS.find((m) => m.region === r)?.labelRu.toLowerCase() ?? r

  if (added.length === 0 && original.movementPattern === replacement.movementPattern) {
    return 'Точный аналог по целевым мышцам'
  }
  if (added.length > 0) {
    return `Акцент чуть шире: +${regionLabel(added[0])}`
  }
  return `Близкая замена (${MUSCLE_LABELS_RU[replacement.muscleGroup]})`
}

export function rankReplacementCandidates(
  current: Exercise,
  preferredMap: Record<string, string>,
): ReplacementCandidate[] {
  const prefId = preferredMap[current.id]
  return EXERCISES_CATALOG.filter((cand) => cand.id !== current.id)
    .map((cand) => {
      let score = 0
      const isPreferred = cand.id === prefId
      if (isPreferred) score += 100
      if (cand.muscleGroup === current.muscleGroup) score += 45
      if (cand.movementPattern === current.movementPattern) score += 25

      // Region overlap similarity
      for (const [reg, w1] of Object.entries(current.regionWeights)) {
        const w2 = cand.regionWeights[reg as AnatomicalRegion] ?? 0
        if (w1 && w2) score += Math.min(w1, w2) * 30
      }

      return {
        exercise: cand,
        score,
        isPreferred,
        shiftNote: describeReplacementShift(current, cand),
      }
    })
    .filter((c) => c.score >= 35)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
}

// ─── 17-Region Anatomical Recovery Atlas ──────────────────────────────────

export function computeDetailedAnatomy(params: {
  workouts: Workout[]
  loggedSets: LoggedSet[]
  bikeSessions: BikeSession[]
  nowMs?: number
}): Record<AnatomicalRegion, AnatomicalRegionStatus> {
  const { workouts, loggedSets, bikeSessions, nowMs = Date.now() } = params
  const sevenDaysMs = 7 * 24 * 3600 * 1000
  const workoutById = Object.fromEntries(workouts.map((w) => [w.id, w]))

  const latestLoadMs: Partial<Record<AnatomicalRegion, number>> = {}
  const weightedLastLoad: Partial<Record<AnatomicalRegion, number>> = {}
  const weeklySets: Partial<Record<AnatomicalRegion, number>> = {}

  for (const s of loggedSets) {
    if (s.isWarmup) continue
    const ex = EXERCISES_BY_ID[s.exerciseId]
    if (!ex) continue
    const ts = Date.parse(s.completedAt || workoutById[s.workoutId]?.finishedAt || '')
    if (Number.isNaN(ts)) continue
    const ageMs = nowMs - ts
    if (ageMs < 0) continue

    for (const [regKey, weightVal] of Object.entries(ex.regionWeights)) {
      const reg = regKey as AnatomicalRegion
      const w = weightVal ?? 0
      if (w <= 0) continue

      if (ageMs <= sevenDaysMs) {
        weeklySets[reg] = (weeklySets[reg] ?? 0) + w
      }
      if (w >= 0.45) {
        const prev = latestLoadMs[reg]
        if (prev === undefined || ts > prev) {
          latestLoadMs[reg] = ts
          weightedLastLoad[reg] = w
        }
      }
    }
  }

  // Factor in Concept2 BikeErg leg load (mild for Z2, moderate for tempo/intervals)
  for (const ride of bikeSessions) {
    const ts = Date.parse(ride.createdAt || `${ride.date}T12:00:00Z`)
    if (Number.isNaN(ts)) continue
    const ageMs = nowMs - ts
    if (ageMs < 0 || ageMs > sevenDaysMs) continue

    const intensityFactor = ride.kind === 'intervals' || ride.kind === 'tempo' ? 0.65 : 0.35
    const eqSets = Math.round(((ride.durationMin / 25) * intensityFactor) * 10) / 10
    weeklySets.quads = (weeklySets.quads ?? 0) + eqSets
    weeklySets.calves = (weeklySets.calves ?? 0) + eqSets * 0.6

    // Only hard BikeErg sessions mark quads as recovering; pure Z2 keeps legs fresh!
    if (ride.kind === 'intervals' || ride.kind === 'tempo') {
      const prev = latestLoadMs.quads
      if (prev === undefined || ts > prev) {
        latestLoadMs.quads = ts
        weightedLastLoad.quads = 0.6
      }
    }
  }

  const result = {} as Record<AnatomicalRegion, AnatomicalRegionStatus>
  for (const meta of ANATOMICAL_REGIONS) {
    const lastTs = latestLoadMs[meta.region]
    const hours = lastTs !== undefined ? Math.max(0, Math.round((nowMs - lastTs) / 3600000)) : null
    const lastWeight = weightedLastLoad[meta.region] ?? 1.0
    const recoveryWindowHours = lastWeight >= 0.85 ? 48 : 30

    let status: RecoveryStatus = 'fresh'
    if (hours !== null) {
      if (hours < recoveryWindowHours * 0.45) status = 'fatigued'
      else if (hours < recoveryWindowHours) status = 'recovering'
    }

    result[meta.region] = {
      region: meta.region,
      labelRu: meta.labelRu,
      parentGroup: meta.parentGroup,
      isFront: meta.isFront,
      status,
      hoursSinceLast: hours,
      weeklySets: Math.round((weeklySets[meta.region] ?? 0) * 10) / 10,
      hintRu: meta.hintRu,
    }
  }
  return result
}

/**
 * Нормализованный фокус тренировки (0..1) для Strava-карты в превью и итоге тренировки.
 */
export function computeSessionFocus(
  items: Array<{ exerciseId: string; sets: number }>,
): Partial<Record<AnatomicalRegion, number>> {
  const raw: Partial<Record<AnatomicalRegion, number>> = {}
  for (const item of items) {
    if (item.sets <= 0) continue
    const ex = EXERCISES_BY_ID[item.exerciseId]
    if (!ex) continue
    for (const [regKey, weight] of Object.entries(ex.regionWeights)) {
      const reg = regKey as AnatomicalRegion
      const w = weight ?? 0
      if (w <= 0) continue
      raw[reg] = (raw[reg] ?? 0) + w * item.sets
    }
  }
  const vals = Object.values(raw).filter((v): v is number => typeof v === 'number' && v > 0)
  if (vals.length === 0) return {}
  const maxVal = Math.max(3, ...vals)
  const out: Partial<Record<AnatomicalRegion, number>> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'number' && v > 0) {
      out[k as AnatomicalRegion] = Math.min(1, Math.max(0, v / maxVal))
    }
  }
  return out
}

export interface FemaleBodyCompositionResult {
  bodyFatPct: number
  method: 'us_navy' | 'rfm'
  methodLabelRu: string
  categoryLabelRu: string
  zoneIndex: 0 | 1 | 2 | 3 // 0 athlete, 1 fitness, 2 average, 3 above
  leanMassKg: number | null
  fatMassKg: number | null
  waistToHeightRatio: number
  missingForBestAccuracy: string | null
}

/**
 * Расчёт процента жира для женщин по валидированной формуле U.S. Navy (Hodgdon & Beckett, 1984):
 * рост + талия (самое узкое место) + бёдра (самая широкая точка ягодиц) + шея (чуть ниже гортани).
 * Если шея или бёдра ещё не введены — использует запасную оценку RFM (Relative Fat Mass).
 */
export function calculateFemaleBodyComposition(params: {
  heightCm?: number | null
  waistCm?: number | null
  neckCm?: number | null
  hipsCm?: number | null
  weightKg?: number | null
}): FemaleBodyCompositionResult | null {
  const { heightCm, waistCm, neckCm, hipsCm, weightKg } = params
  if (!heightCm || heightCm < 130 || heightCm > 220) return null
  if (!waistCm || waistCm < 45 || waistCm > 170) return null

  let rawBf: number
  let method: 'us_navy' | 'rfm'
  let missing: string | null = null

  const hasValidNeck = typeof neckCm === 'number' && neckCm >= 22 && neckCm <= 55
  const hasValidHips = typeof hipsCm === 'number' && hipsCm >= 65 && hipsCm <= 180

  if (hasValidNeck && hasValidHips && waistCm + hipsCm! > neckCm! + 10) {
    const denom =
      1.29579 -
      0.35004 * Math.log10(waistCm + hipsCm! - neckCm!) +
      0.221 * Math.log10(heightCm)
    rawBf = Math.min(65, Math.max(8, 495 / denom - 450))
    method = 'us_navy'
  } else {
    rawBf = Math.min(65, Math.max(8, 76 - 20 * (heightCm / waistCm)))
    method = 'rfm'
    const need: string[] = []
    if (!hasValidNeck) need.push('шею')
    if (!hasValidHips) need.push('бёдра')
    missing = `Добавь ${need.join(' и ')} (см) для точной женской формулы U.S. Navy`
  }

  const bodyFatPct = Math.round(rawBf * 10) / 10
  let categoryLabelRu: string
  let zoneIndex: 0 | 1 | 2 | 3
  if (bodyFatPct < 14) {
    categoryLabelRu = 'Мин. жир'
    zoneIndex = 0
  } else if (bodyFatPct < 21) {
    categoryLabelRu = 'Атлет'
    zoneIndex = 0
  } else if (bodyFatPct < 25) {
    categoryLabelRu = 'Фитнес'
    zoneIndex = 1
  } else if (bodyFatPct < 32) {
    categoryLabelRu = 'Норма'
    zoneIndex = 2
  } else {
    categoryLabelRu = 'Выше нормы'
    zoneIndex = 3
  }

  const validWeight = typeof weightKg === 'number' && weightKg >= 35 && weightKg <= 220 ? weightKg : null
  const fatMassKg = validWeight !== null ? Math.round(validWeight * (bodyFatPct / 100) * 10) / 10 : null
  const leanMassKg = validWeight !== null ? Math.round((validWeight - validWeight * (bodyFatPct / 100)) * 10) / 10 : null
  const waistToHeightRatio = Math.round((waistCm / heightCm) * 100) / 100

  return {
    bodyFatPct,
    method,
    methodLabelRu: method === 'us_navy' ? 'U.S. Navy (Hodgdon–Beckett)' : 'RFM (оценка без бёдер/шеи)',
    categoryLabelRu,
    zoneIndex,
    leanMassKg,
    fatMassKg,
    waistToHeightRatio,
    missingForBestAccuracy: missing,
  }
}

export function buildBodyCompositionTrend(
  measurements: Array<{ date: string; weightKg?: number; waistCm?: number; neckCm?: number; hipsCm?: number }>,
  heightCm?: number | null,
): Array<{ date: string; result: FemaleBodyCompositionResult }> {
  if (!heightCm || heightCm < 130 || heightCm > 220) return []
  const sorted = [...measurements].sort((a, b) => a.date.localeCompare(b.date))
  let lastWaist: number | undefined
  let lastNeck: number | undefined
  let lastHips: number | undefined
  let lastWeight: number | undefined
  const out: Array<{ date: string; result: FemaleBodyCompositionResult }> = []
  for (const m of sorted) {
    const touched = m.waistCm !== undefined || m.neckCm !== undefined || m.hipsCm !== undefined
    if (m.waistCm !== undefined) lastWaist = m.waistCm
    if (m.neckCm !== undefined) lastNeck = m.neckCm
    if (m.hipsCm !== undefined) lastHips = m.hipsCm
    if (m.weightKg !== undefined) lastWeight = m.weightKg
    if (!touched) continue
    const res = calculateFemaleBodyComposition({
      heightCm,
      waistCm: lastWaist,
      neckCm: lastNeck,
      hipsCm: lastHips,
      weightKg: lastWeight,
    })
    if (res) out.push({ date: m.date, result: res })
  }
  return out
}

