'use client'

// Bell tones for the bell-sequence puzzle and hint playback. Pure WebAudio, no assets.
const FREQUENCIES = [196, 247, 294, 370, 440] // Low, Deep, Middle, High, Thin

let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  ctx ??= new Ctor()
  return ctx
}

export function ringBell(note: number, when = 0) {
  const ac = audio()
  if (!ac) return
  const t = ac.currentTime + when
  const f = FREQUENCIES[note] ?? 294
  for (const [mult, gain] of [
    [1, 0.35],
    [2.76, 0.12],
    [5.4, 0.05],
  ] as const) {
    const osc = ac.createOscillator()
    const g = ac.createGain()
    osc.frequency.value = f * mult
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2)
    osc.connect(g).connect(ac.destination)
    osc.start(t)
    osc.stop(t + 2.3)
  }
}

export function ringPeal(notes: number[], gap = 0.55) {
  notes.forEach((n, i) => ringBell(n, i * gap))
}
