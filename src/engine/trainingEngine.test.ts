import { describe, expect, it } from 'vitest'
import {
  BIKE_TEMPLATES_BY_ID,
  EXERCISES_BY_ID,
  SVETA_WEEK_TEMPLATE,
} from '../data/svetaProgram'
import {
  analyzeProgressiveOverload,
  bikeErgPaceSecPer1000m,
  buildBodyCompositionTrend,
  calculateFemaleBodyComposition,
  calculateHrZones,
  computeDetailedAnatomy,
  computeRestAfterSetComplete,
  computeSessionFocus,
  estimateConcept2Calories,
  estimateMaxHr,
  getPreviousSessionSets,
  rankReplacementCandidates,
} from './trainingEngine'
import type { ActiveExerciseItem, LoggedSet, Workout } from '../types/models'

describe('Sveta Hybrid Training program integrity', () => {
  it('has valid Omni and Gym exercise IDs for every planned slot and valid BikeErg templates', () => {
    const trainingDays = new Set<number>()
    for (const day of SVETA_WEEK_TEMPLATE) {
      if (day.sessionType !== 'rest') trainingDays.add(day.dayOfWeek)
      if (day.sessionType === 'strength') {
        expect(day.exercises?.length).toBeGreaterThan(0)
        for (const slot of day.exercises ?? []) {
          expect(EXERCISES_BY_ID[slot.omniExerciseId], `Missing Omni ex ${slot.omniExerciseId}`).toBeDefined()
          expect(EXERCISES_BY_ID[slot.gymExerciseId], `Missing Gym ex ${slot.gymExerciseId}`).toBeDefined()
          expect(slot.targetRepsPerSet.length).toBeGreaterThan(0)
        }
      }
      if (day.sessionType === 'bike') {
        expect(day.bikeTemplateId && BIKE_TEMPLATES_BY_ID[day.bikeTemplateId]).toBeDefined()
      }
    }
    const strengthDays = SVETA_WEEK_TEMPLATE.filter((d) => d.sessionType === 'strength')
    const bikeDays = SVETA_WEEK_TEMPLATE.filter((d) => d.sessionType === 'bike')
    expect(strengthDays.map((d) => d.title)).toEqual([
      '1. Спина + Грудь',
      '2. Ягодицы + Квадры',
      '3. Дельты + Руки',
      '4. Ягодицы + Заднее бедро',
    ])
    expect(bikeDays.length).toBe(2)
    // 6 training days (Mon-Sat) + Sun Rest
    expect(trainingDays.size).toBe(6)
    expect(trainingDays.has(7)).toBe(false)
  })
})

describe('Concept2 BikeErg & HR Zones for age 49', () => {
  it('calculates Tanaka max HR and Zone 2 fat-burn band accurately for 49yo', () => {
    expect(estimateMaxHr(49)).toBe(174)
    const zones = calculateHrZones(49)
    const z2 = zones.find((z) => z.zone === 2)!
    expect(z2.minBpm).toBe(113)
    expect(z2.maxBpm).toBe(131)
  })

  it('estimates Concept2 PM5 calories and pace per 1000m realistically', () => {
    // 100W -> (400+300)/60 * 45 = 525? Wait: (100*4+300)=700 kcal/hr -> 45 min = 525 kcal
    expect(estimateConcept2Calories(45, 100)).toBe(525)
    const pace100 = bikeErgPaceSecPer1000m(100)
    expect(pace100).toBeGreaterThanOrEqual(148)
    expect(pace100).toBeLessThanOrEqual(156)
  })
})

describe('Double Progressive Overload & Mode Isolation', () => {
  it('isolates Omni (магн.) history strictly from Gym (кг) history', () => {
    const workouts: Workout[] = [
      {
        id: 'w-omni',
        title: 'Спина + Грудь',
        gymMode: 'omni_x1_pro',
        startedAt: '2026-12-20T10:00:00Z',
        finishedAt: '2026-12-20T10:50:00Z',
        durationMin: 50,
        totalSets: 4,
        totalTonnage: 1200,
      },
      {
        id: 'w-gym',
        title: 'Спина + Грудь',
        gymMode: 'free_weights',
        startedAt: '2026-12-22T10:00:00Z',
        finishedAt: '2026-12-22T10:50:00Z',
        durationMin: 50,
        totalSets: 4,
        totalTonnage: 1800,
      },
    ]
    const sets: LoggedSet[] = [
      { id: 's1', workoutId: 'w-omni', exerciseId: 'omni-barbell-row', setIndex: 1, weight: 22, reps: 15, rpe: 8, isWarmup: false, completedAt: '2026-12-20T10:10:00Z' },
      { id: 's2', workoutId: 'w-gym', exerciseId: 'omni-barbell-row', setIndex: 1, weight: 35, reps: 12, rpe: 8, isWarmup: false, completedAt: '2026-12-22T10:10:00Z' },
    ]
    const omniPrev = getPreviousSessionSets('omni-barbell-row', 'omni_x1_pro', workouts, sets)
    const gymPrev = getPreviousSessionSets('omni-barbell-row', 'free_weights', workouts, sets)
    expect(omniPrev[0].weight).toBe(22)
    expect(gymPrev[0].weight).toBe(35)
  })

  it('bumps weight when reps exceeded and holds when avg RPE >= 9.5', () => {
    const ex = EXERCISES_BY_ID['omni-barbell-row']
    const bump = analyzeProgressiveOverload({
      exercise: ex,
      gymMode: 'omni_x1_pro',
      targetRepsPerSet: [12, 12, 12],
      targetRepsMax: 14,
      previousSets: [
        { weight: 24, reps: 15, rpe: 8 },
        { weight: 24, reps: 14, rpe: 8 },
        { weight: 24, reps: 14, rpe: 8.5 },
      ],
    })
    expect(bump.action).toBe('increase_weight')
    expect(bump.suggestedWeight).toBe(25)

    const hold = analyzeProgressiveOverload({
      exercise: ex,
      gymMode: 'omni_x1_pro',
      targetRepsPerSet: [12, 12, 12],
      previousSets: [
        { weight: 24, reps: 14, rpe: 9.5 },
        { weight: 24, reps: 14, rpe: 10 },
      ],
    })
    expect(hold.action).toBe('hold')
    expect(hold.suggestedWeight).toBe(24)
  })
})

describe('Superset & Triset Smart Rest Trigger', () => {
  const makeEx = (rowId: string, group: string | null, tag: string | null, restSeconds: number, done0: boolean): ActiveExerciseItem => ({
    rowId,
    exerciseId: 'omni-barbell-curl',
    supersetGroup: group,
    supersetTag: tag,
    restSeconds,
    targetRpe: 8.5,
    sets: [
      { id: `${rowId}-s1`, setIndex: 1, targetReps: 15, weight: '14', reps: '15', rpe: 8, isWarmup: false, completed: done0 },
    ],
  })

  it('does not trigger rest after 1st or 2nd exercise of a triset, triggers after 3rd', () => {
    const trisetPartial = [
      makeEx('r1', 'ss-d', 'D', 30, true),
      makeEx('r2', 'ss-d', 'D', 30, true),
      makeEx('r3', 'ss-d', 'D', 30, false),
    ]
    expect(computeRestAfterSetComplete(trisetPartial, 1, 0).shouldStartRest).toBe(false)

    const trisetDone = [
      makeEx('r1', 'ss-d', 'D', 30, true),
      makeEx('r2', 'ss-d', 'D', 30, true),
      makeEx('r3', 'ss-d', 'D', 30, true),
    ]
    const decision = computeRestAfterSetComplete(trisetDone, 2, 0)
    expect(decision.shouldStartRest).toBe(true)
    expect(decision.restSeconds).toBe(30)
    expect(decision.label).toContain('трисета')
  })
})

describe('17-region Anatomical Recovery Atlas & Smart Replacements', () => {
  it('separates rear delts from front delts and ranks preferred replacements first', () => {
    const nowMs = Date.parse('2026-12-26T14:00:00Z')
    const workouts: Workout[] = [
      {
        id: 'w1',
        title: 'Дельты',
        gymMode: 'omni_x1_pro',
        startedAt: '2026-12-26T11:00:00Z',
        finishedAt: '2026-12-26T12:00:00Z',
        durationMin: 60,
        totalSets: 4,
        totalTonnage: 800,
      },
    ]
    const sets: LoggedSet[] = [
      {
        id: 's1',
        workoutId: 'w1',
        exerciseId: 'omni-rear-delt-cross',
        setIndex: 1,
        weight: 10,
        reps: 25,
        rpe: 8,
        isWarmup: false,
        completedAt: '2026-12-26T11:30:00Z',
      },
    ]
    const map = computeDetailedAnatomy({ workouts, loggedSets: sets, bikeSessions: [], nowMs })
    expect(map.rear_delts.status).toBe('fatigued')
    expect(map.front_delts.status).toBe('fresh')
    expect(map.traps.weeklySets).toBeGreaterThan(0)

    const candidates = rankReplacementCandidates(
      EXERCISES_BY_ID['omni-rear-delt-cross'],
      { 'omni-rear-delt-cross': 'omni-rope-face-pull' },
    )
    expect(candidates[0].exercise.id).toBe('omni-rope-face-pull')
    expect(candidates[0].isPreferred).toBe(true)
  })
})

describe('Endless Weekly Cycle & Rotating Concept2 Fat-Burn Mesocycle', () => {
  it('rotates Concept2 BikeErg sessions across 4 phases (A->B->C->D->A) endlessly while keeping base strength stable', async () => {
    const {
      bikeRotationForWeek,
      ensureEndlessScheduleHorizon,
      generateScheduleWeeks,
      resolveBikeTemplateForSession,
    } = await import('./trainingEngine')

    const initial = generateScheduleWeeks('2026-12-21', 4)
    const satIds = [1, 2, 3, 4].map((w) => {
      const s = initial.find((item) => item.weekNo === w && item.dayKey === 'sat-bike-2')!
      return resolveBikeTemplateForSession(s)?.id
    })
    const wedIds = [1, 2, 3, 4].map((w) => {
      const s = initial.find((item) => item.weekNo === w && item.dayKey === 'wed-bike-1')!
      return resolveBikeTemplateForSession(s)?.id
    })
    expect(new Set(satIds).size).toBe(4) // 4 distinct weekend fat-burn / aerobic variations
    expect(new Set(wedIds).size).toBe(4) // 4 distinct mid-week leg-flush / fat-burn variations

    // Simulate 10 weeks later: endless horizon auto-extends seamlessly without losing week 1
    const extended = ensureEndlessScheduleHorizon(initial, '2026-12-21', '2027-03-05', 8)
    const maxWeek = Math.max(...extended.map((s) => s.weekNo))
    expect(maxWeek).toBeGreaterThanOrEqual(18)
    // Week 5 loops back to Phase A cleanly
    expect(bikeRotationForWeek(5).code).toBe('A')
    expect(bikeRotationForWeek(18).code).toBe('B')
  })

  it('swaps Saturday cardio with Sunday rest cleanly and supports combining two sessions on one day', async () => {
    const { generateScheduleWeeks, rescheduleScheduledSessions } = await import('./trainingEngine')
    const base = generateScheduleWeeks('2026-12-21', 2)
    const satBike = base.find((s) => s.date === '2026-12-26')!
    expect(satBike.dayKey).toBe('sat-bike-2')

    // Move Saturday cardio -> Sunday (which is Rest): Saturday becomes Rest, Sunday becomes Bike!
    const swapped = rescheduleScheduledSessions(base, '2026-12-21', satBike.id, '2026-12-27', 'swap')
    expect(swapped.find((s) => s.date === '2026-12-26')?.dayKey).toBe('sun-rest')
    expect(swapped.find((s) => s.date === '2026-12-27')?.dayKey).toBe('sat-bike-2')

    // Combine Saturday cardio onto Friday (which has Workout 4): both coexist on Friday!
    const combined = rescheduleScheduledSessions(base, '2026-12-21', satBike.id, '2026-12-25', 'combine')
    const fridaySessions = combined.filter((s) => s.date === '2026-12-25')
    expect(fridaySessions.length).toBe(2)
  })

  it('swaps any two dates across weeks, inserts cascade rest day preserving workout order, and warns on back-to-back leg days', async () => {
    const {
      evaluateScheduleWarningForWeek,
      generateScheduleWeeks,
      makeDateRestDay,
      swapAllSessionsBetweenDates,
    } = await import('./trainingEngine')
    const base = generateScheduleWeeks('2026-12-21', 2)

    // 1. Pull Monday Week 2 (2026-12-28: 1. Спина+Грудь) onto Sunday Week 1 (2026-12-27: Отдых)
    const pulled = swapAllSessionsBetweenDates(base, '2026-12-21', '2026-12-27', '2026-12-28')
    expect(pulled.find((s) => s.date === '2026-12-27')?.dayKey).toBe('mon-1-back-chest')
    expect(pulled.find((s) => s.date === '2026-12-28')?.dayKey).toBe('sun-rest')

    // 2. Make Tuesday (2026-12-22: Quads) a Rest Day with cascade (+1 day shift absorbing Sunday Rest):
    const cascaded = makeDateRestDay(base, '2026-12-21', '2026-12-22', 'cascade')
    expect(cascaded.find((s) => s.date === '2026-12-22')?.dayKey).toBe('sun-rest')
    expect(cascaded.find((s) => s.date === '2026-12-23')?.dayKey).toBe('tue-2-glutes-quads')
    expect(cascaded.find((s) => s.date === '2026-12-24')?.dayKey).toBe('wed-bike-1')
    expect(cascaded.find((s) => s.date === '2026-12-25')?.dayKey).toBe('thu-3-delts-arms')
    expect(cascaded.find((s) => s.date === '2026-12-26')?.dayKey).toBe('fri-4-glutes-hamstrings')
    expect(cascaded.find((s) => s.date === '2026-12-27')?.dayKey).toBe('sat-bike-2')
    // Order & 72h leg spacing preserved -> zero coach warning!
    expect(evaluateScheduleWarningForWeek(cascaded, 1)).toBeNull()

    // 3. Swap Friday (Hamstrings) onto Wednesday (right after Tuesday Quads) -> coach warns about back-to-back leg days!
    const backToBackLegs = swapAllSessionsBetweenDates(base, '2026-12-21', '2026-12-23', '2026-12-25')
    expect(evaluateScheduleWarningForWeek(backToBackLegs, 1)).toContain('ног/ягодиц')
  })

  it('applies Dec 27 schedule transition cleanly: Sun Chest+Back, Mon Zone 2, Tue Legs, Wed+ normal', async () => {
    const {
      applySvetaDec27Adjustment,
      generateScheduleWeeks,
      resolveBikeTemplateForSession,
    } = await import('./trainingEngine')

    const base = generateScheduleWeeks('2026-12-21', 3)
    const adjusted = applySvetaDec27Adjustment(base, '2026-12-21')

    expect(adjusted.find((s) => s.date === '2026-12-26')?.dayKey).toBe('sun-rest')
    expect(adjusted.find((s) => s.date === '2026-12-27')?.dayKey).toBe('mon-1-back-chest')

    const monBike = adjusted.find((s) => s.date === '2026-12-28')!
    expect(monBike.dayKey).toBe('sat-bike-2')
    expect(resolveBikeTemplateForSession(monBike)?.id).toBe('bike-z2-base-45')

    expect(adjusted.find((s) => s.date === '2026-12-29')?.dayKey).toBe('tue-2-glutes-quads')
    // From Wed Dec 30 onwards: standard schedule untouched
    expect(adjusted.find((s) => s.date === '2026-12-30')?.dayKey).toBe('wed-bike-1')
    expect(adjusted.find((s) => s.date === '2026-12-31')?.dayKey).toBe('thu-3-delts-arms')
    expect(adjusted.find((s) => s.date === '2027-01-01')?.dayKey).toBe('fri-4-glutes-hamstrings')
    expect(adjusted.find((s) => s.date === '2027-01-02')?.dayKey).toBe('sat-bike-2')
    expect(adjusted.find((s) => s.date === '2027-01-03')?.dayKey).toBe('sun-rest')
    expect(adjusted.find((s) => s.date === '2027-01-04')?.dayKey).toBe('mon-1-back-chest')
  })

  it('formats previous workout weights clearly for both uniform and pyramid sets', async () => {
    const { formatPreviousSetsSummary } = await import('./trainingEngine')
    expect(
      formatPreviousSetsSummary(
        [
          { weight: 22, reps: 15, rpe: 8 },
          { weight: 22, reps: 15, rpe: 8 },
          { weight: 22, reps: 14, rpe: 8.5 },
        ],
        'магн.',
      ),
    ).toBe('22 магн. × 15 / 15 / 14')

    expect(
      formatPreviousSetsSummary(
        [
          { weight: 18, reps: 15, rpe: 7.5 },
          { weight: 20, reps: 12, rpe: 8 },
          { weight: 22, reps: 10, rpe: 8.5 },
        ],
        'кг',
      ),
    ).toBe('18×15 · 20×12 · 22×10 кг')

    expect(formatPreviousSetsSummary([], 'магн.')).toBeNull()
  })
})

describe('Female U.S. Navy body composition & session focus', () => {
  it('computes accurate female U.S. Navy body fat %, lean/fat mass, and RFM fallback', () => {
    const res = calculateFemaleBodyComposition({
      heightCm: 166,
      waistCm: 72,
      neckCm: 33,
      hipsCm: 98,
      weightKg: 62,
    })
    expect(res).not.toBeNull()
    expect(res!.method).toBe('us_navy')
    expect(Math.abs(res!.bodyFatPct - 26.7)).toBeLessThan(0.5)
    expect(res!.categoryLabelRu).toBe('Норма')
    expect(res!.leanMassKg).not.toBeNull()
    expect(res!.fatMassKg).not.toBeNull()
    expect(Math.abs(res!.leanMassKg! + res!.fatMassKg! - 62)).toBeLessThan(0.3)
    expect(res!.waistToHeightRatio).toBeCloseTo(0.43, 2)
    expect(res!.missingForBestAccuracy).toBeNull()

    const fallback = calculateFemaleBodyComposition({
      heightCm: 166,
      waistCm: 72,
      neckCm: 33,
    })
    expect(fallback).not.toBeNull()
    expect(fallback!.method).toBe('rfm')
    expect(fallback!.missingForBestAccuracy).toContain('бёдра')
  })

  it('builds chronological trend carrying forward latest neck & hips', () => {
    const trend = buildBodyCompositionTrend(
      [
        { date: '2026-12-01', weightKg: 63, waistCm: 74, neckCm: 33, hipsCm: 99 },
        { date: '2026-12-15', weightKg: 62, waistCm: 72 },
      ],
      166,
    )
    expect(trend).toHaveLength(2)
    expect(trend[1].result.method).toBe('us_navy')
    expect(trend[1].result.bodyFatPct).toBeLessThan(trend[0].result.bodyFatPct)
  })

  it('normalizes session focus from exercise region weights', () => {
    const day = SVETA_WEEK_TEMPLATE.find((d) => d.sessionType === 'strength' && d.exercises?.length)
    expect(day).toBeDefined()
    const focus = computeSessionFocus(
      day!.exercises!.map((slot) => ({
        exerciseId: slot.omniExerciseId,
        sets: slot.targetRepsPerSet.length,
      })),
    )
    const vals = Object.values(focus).filter((v): v is number => typeof v === 'number')
    expect(vals.length).toBeGreaterThan(0)
    expect(Math.max(...vals)).toBeGreaterThan(0.7)
    expect(Math.max(...vals)).toBeLessThanOrEqual(1)
  })
})
