import type { Stroke } from '../../shared/motion'

/**
 * Angles in radians for a body lying along its swimming direction.
 * Limbs hang at 0; -PI reaches overhead. `spread` opens the arms sideways, `kick` the legs.
 */
type Limbs = {
  armL: number; armR: number; legL: number; legR: number
  roll: number; lift: number; spread: number; kick: number
}

/** Seconds per stroke cycle. */
export const BEAT: Record<Stroke, number> = { free: 1.2, back: 1.3, breast: 1.5, fly: 1.4, under: 1.2 }

/** With a board only the legs work: arms rest on it in front, or hug it on the chest on the back. */
export function limbs(stroke: Stroke, seconds: number, board = false): Limbs {
  const full = fullStroke(stroke, seconds)
  if (!board) return full
  const arm = stroke === 'back' ? -1 : -2.75
  return { ...full, armL: arm, armR: arm, spread: stroke === 'back' ? -0.35 : 0, roll: stroke === 'back' ? Math.PI : 0, lift: 0.08 }
}

function fullStroke(stroke: Stroke, seconds: number): Limbs {
  const a = (seconds / BEAT[stroke]) * Math.PI * 2
  const flutter = Math.sin(a * 3) * 0.35
  switch (stroke) {
    case 'free':
      return { armL: a, armR: a + Math.PI, legL: flutter, legR: -flutter, roll: Math.sin(a) * 0.45, lift: 0, spread: 0.1, kick: 0 }
    case 'back':
      return { armL: -a, armR: -a + Math.PI, legL: flutter, legR: -flutter, roll: Math.PI + Math.sin(a) * 0.35, lift: 0, spread: 0.1, kick: 0 }
    case 'breast': {
      const pull = (1 - Math.cos(a)) / 2
      const arm = -Math.PI + pull * 1.3
      const leg = -pull * 0.7
      return { armL: arm, armR: arm, legL: leg, legR: leg, roll: 0, lift: pull * 0.1, spread: pull * 1.1, kick: pull * 0.9 }
    }
    case 'fly': {
      const leg = Math.sin(a * 2) * 0.4
      return { armL: a, armR: a, legL: leg, legR: leg, roll: 0, lift: Math.sin(a) * 0.12, spread: 0.45, kick: 0 }
    }
    // Stretched out below the surface, with a dolphin kick.
    case 'under': {
      const leg = Math.sin(a * 2) * 0.45
      return { armL: -Math.PI, armR: -Math.PI, legL: leg, legR: leg, roll: 0, lift: -0.5 + Math.sin(a * 2) * 0.03, spread: 0.08, kick: 0 }
    }
  }
}
