/**
 * The sound of disturbed water: many air bubbles, each ringing at the pitch of its size and dying within milliseconds.
 * Pitch and damping follow the usual physical model (Minnaert resonance); filtered noise sounds like wind instead.
 * `depth` above 1 means bigger bubbles.
 */
export function bubbles(rate: number, seconds: number, count: number, depth: number): Float32Array {
  const out = new Float32Array(Math.floor(rate * seconds))
  for (let i = 0; i < count; i++) {
    // Most bubbles come with the push of the arm, a few trickle after it.
    const trickle = Math.random() < 0.18
    const start = (trickle ? 0.25 + Math.random() * 0.55 : 0.02 + ((Math.random() + Math.random() + Math.random()) / 3) ** 1.4 * 0.55) * seconds
    // Radius in metres; small ones are far more common.
    const r = (0.0006 + 0.0075 * Math.random() ** 3.2) * depth
    const damping = 0.13 / r + 0.0072 / r ** 1.5
    const pitch = 3 / r
    const loud = (r / depth / 0.008) ** 0.7 * (0.25 + Math.random() ** 2) * (trickle ? 0.45 : 1)
    // Bubbles near the surface rise in pitch as they fade.
    const rise = Math.random() < 0.35 ? 0.1 * damping * Math.random() : 0
    const from = Math.floor(start * rate)
    const length = Math.min(out.length - from, Math.ceil((7 / damping) * rate))
    for (let n = 0; n < length; n++) {
      const t = n / rate
      out[from + n] += loud * Math.sin(2 * Math.PI * pitch * t * (1 + (rise * t) / 2)) * Math.exp(-damping * t)
    }
  }
  // The heavy, soft rush underneath the bubbles.
  let low = 0
  let lower = 0
  const cut = 1 - Math.exp((-2 * Math.PI * 520) / depth / rate)
  for (let n = 0; n < out.length; n++) {
    const t = n / out.length
    low += (Math.random() * 2 - 1 - low) * cut
    lower += (low - lower) * cut
    out[n] += lower * 5 * Math.min(1, t / 0.18) * Math.max(0, 1 - t / 0.75) ** 2
  }
  let peak = 0
  const fade = Math.floor(rate * 0.03)
  for (let n = 0; n < out.length; n++) {
    out[n] *= Math.min(1, (out.length - 1 - n) / fade)
    peak = Math.max(peak, Math.abs(out[n]))
  }
  for (let n = 0; n < out.length; n++) out[n] /= peak
  return out
}
