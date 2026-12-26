/**
 * iOS Safari-safe Web Audio chime & Screen Wake Lock controller.
 * - Unlocks AudioContext on first user tap so rest timer chime plays reliably on iPhone.
 * - Keeps screen awake during active workouts and automatically releases on finish/cancel.
 */

let sharedAudioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) return null
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx()
  }
  return sharedAudioCtx
}

export function unlockAudioForIos(): void {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      void ctx.resume()
    }
    // Silent 1-sample buffer unlock for iOS WebKit
    const buffer = ctx.createBuffer(1, 1, 22050)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(ctx.destination)
    source.start(0)
  } catch {
    // Ignore if blocked before gesture
  }
}

/**
 * Plays a warm, crisp 3-note triad chime (C5 → E5 → G5) when rest timer or BikeErg phase finishes.
 */
export function playTimerChime(): void {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      void ctx.resume()
    }
    const now = ctx.currentTime
    const notes = [523.25, 659.25, 783.99] // C5, E5, G5

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.14
      const dur = idx === 2 ? 0.45 : 0.24
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, start)

      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.28, start + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + dur + 0.02)
    })

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([120, 60, 180])
      } catch {
        // iOS ignores vibrate gracefully
      }
    }
  } catch {
    // No-op if audio unavailable
  }
}

export function playSoftTick(): void {
  try {
    const ctx = getAudioContext()
    if (!ctx || ctx.state !== 'running') return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(880, now)
    gain.gain.setValueAtTime(0.08, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.09)
  } catch {
    // ignore
  }
}

interface WakeLockSentinelLike {
  released: boolean
  release: () => Promise<void>
}

class ScreenWakeLockManager {
  private sentinel: WakeLockSentinelLike | null = null
  private active = false
  private boundVisibilityHandler: (() => void) | null = null

  async enable(): Promise<boolean> {
    this.active = true
    if (!this.boundVisibilityHandler && typeof document !== 'undefined') {
      this.boundVisibilityHandler = () => {
        if (document.visibilityState === 'visible' && this.active) {
          void this.request()
        }
      }
      document.addEventListener('visibilitychange', this.boundVisibilityHandler)
    }
    return this.request()
  }

  private async request(): Promise<boolean> {
    if (typeof navigator === 'undefined') return false
    const nav = navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> }
    }
    if (!nav.wakeLock) return false
    try {
      if (this.sentinel && !this.sentinel.released) return true
      this.sentinel = await nav.wakeLock.request('screen')
      return true
    } catch {
      return false
    }
  }

  async disable(): Promise<void> {
    this.active = false
    if (this.boundVisibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.boundVisibilityHandler)
      this.boundVisibilityHandler = null
    }
    if (this.sentinel) {
      try {
        await this.sentinel.release()
      } catch {
        // ignore
      }
      this.sentinel = null
    }
  }

  isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'wakeLock' in navigator
  }
}

export const wakeLockManager = new ScreenWakeLockManager()
