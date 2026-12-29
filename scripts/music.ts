// The songs of the gym and yoga room, kept to change them later. `render` runs in a browser; its result is saved as
// public/audio/gym.mp3 and yoga.mp3 with the first two seconds repeated at the end, because playing them live takes too long to prepare.
import type { HallArea } from '../shared/motion'

type Voice = 'kick' | 'clap' | 'hat' | 'bass' | 'pluck' | 'lead' | 'pad' | 'bell'
/** `at` and `beats` count beats from the start of the loop; `note` is a MIDI number, unused by drums. */
type Note = { voice: Voice; at: number; beats: number; note: number; loud: number }
type Song = { bpm: number; beats: number; /** MIDI number of the C the white keys are moved to. */ key: number; notes: Note[] }

const range = (n: number) => Array.from({ length: n }, (_, i) => i)

/** Sixteen bars of dance music: the tune joins halfway, and a clap fill leads back to the start. */
function gym(): Song {
  const bars = 16
  const notes: Note[] = []
  const add = (voice: Voice, at: number, beats: number, note: number, loud: number) => notes.push({ voice, at, beats, note, loud })
  // Am, F, C, G: the root and the three notes above it.
  const chords = [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]]
  const tune = [[0, 76], [0.75, 74], [1.5, 72], [2.5, 74], [3, 76]]
  const answer = [[0, 79], [0.75, 76], [1.5, 74], [2.5, 72], [3, 74]]
  for (const bar of range(bars)) {
    const from = bar * 4
    const [root, ...chord] = chords[bar % 4]
    const full = bar >= 8
    for (const b of range(4)) {
      add('kick', from + b, 0.4, 0, 1)
      if (b % 2) add('clap', from + b, 0.3, 0, 0.6)
      add('hat', from + b + 0.5, 0.2, 0, 0.5)
      if (full) for (const q of [0.25, 0.75]) add('hat', from + b + q, 0.1, 0, 0.2)
      // The bass answers each kick.
      add('bass', from + b + 0.5, 0.24, root, 0.8)
      add('bass', from + b + 0.75, 0.2, root + 12, 0.55)
    }
    // Three against four keeps the chord rolling.
    for (const i of range(16)) add('pluck', from + i / 4, 0.22, chord[i % 3] + (i % 6 > 2 ? 12 : 0), i % 3 ? 0.35 : 0.55)
    if (full) for (const [at, note] of bar % 4 < 2 ? tune : answer) add('lead', from + at, 0.6, note, 0.5)
    if (bar % 8 === 7) for (const q of [2.5, 3.25, 3.5, 3.75]) add('clap', from + q, 0.2, 0, 0.45)
  }
  return { bpm: 126, beats: bars * 4, key: 0, notes }
}

/** Long soft chords with a few bells far apart. */
function yoga(): Song {
  const key = 2
  const notes: Note[] = []
  const add = (voice: Voice, at: number, beats: number, note: number, loud: number) => notes.push({ voice, at, beats, note: note + key, loud })
  // Each chord lasts two bars: C, F, Am, G, all with open, unhurried notes.
  const chords = [[36, 55, 59, 64], [41, 57, 60, 64], [45, 55, 60, 64], [43, 55, 60, 62]]
  const bells = [[1, 76], [3.5, 79], [6, 74], [9.5, 72], [12, 76], [17, 81], [19.5, 79], [22, 76], [26, 74], [29, 67]]
  for (const half of range(2)) {
    chords.forEach((chord, i) => chord.forEach((note, k) => add('pad', half * 32 + i * 8, 8, note, k ? 0.4 : 0.6)))
    for (const [at, note] of bells) if (!half || at % 1 === 0) add('bell', half * 32 + at, 5, note - (half && note > 78 ? 12 : 0), 0.35)
  }
  return { bpm: 56, beats: 64, key, notes }
}

export const SONGS: Record<HallArea, Song> = { gym: gym(), yoga: yoga() }

/** Soft noise dying away, for a room's echo. */
function echo(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const tail = buffer.getChannelData(c)
    let soft = 0
    for (let i = 0; i < tail.length; i++) {
      soft += ((Math.random() * 2 - 1) - soft) * 0.3
      tail[i] = soft * (1 - i / tail.length) ** 3
    }
  }
  return buffer
}

type Tone = { wave: OscillatorType; attack: number; release: number; /** Low-pass, from and to, in hertz. */ open: number; close: number; gain: number; /** Two voices this many cents apart. */ wide: number; wet: number }
const TONES: Record<'bass' | 'pluck' | 'lead' | 'pad' | 'bell', Tone> = {
  bass: { wave: 'sawtooth', attack: 0.005, release: 0.06, open: 900, close: 240, gain: 0.34, wide: 0, wet: 0 },
  pluck: { wave: 'sawtooth', attack: 0.004, release: 0.12, open: 3200, close: 500, gain: 0.1, wide: 14, wet: 0.35 },
  lead: { wave: 'square', attack: 0.01, release: 0.16, open: 3800, close: 1400, gain: 0.09, wide: 10, wet: 0.5 },
  pad: { wave: 'triangle', attack: 2.2, release: 3, open: 700, close: 900, gain: 0.12, wide: 9, wet: 0.6 },
  bell: { wave: 'sine', attack: 0.02, release: 1.5, open: 4000, close: 1500, gain: 0.16, wide: 0, wet: 0.9 },
}
const RATE = 32000

/**
 * Plays a song into memory once, so looping it costs nothing. A few beats at a time, because a browser takes many times
 * longer over a whole song at once. What rings on is laid over the notes after it, and at the end over the start.
 */
export async function render(hall: HallArea): Promise<AudioBuffer> {
  const { bpm, beats, notes } = SONGS[hall]
  const beat = 60 / bpm
  const loop = new AudioBuffer({ numberOfChannels: 2, length: Math.round(beats * beat * RATE), sampleRate: RATE })
  const [ring, step] = hall === 'yoga' ? [4, 8] : [1.2, 4]
  const noise = new AudioBuffer({ length: RATE, sampleRate: RATE })
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  let tail: AudioBuffer | undefined
  for (let start = 0; start < beats; start += step) {
    const some = notes.filter((n) => n.at >= start && n.at < start + step)
    const end = Math.max(...some.map((n) => (n.at - start + n.beats) * beat + (n.voice in TONES ? TONES[n.voice as keyof typeof TONES].release : 0)))
    const ctx = new OfflineAudioContext(2, Math.ceil((end + ring) * RATE), RATE)
    tail ??= echo(ctx, ring)
    perform(ctx, some.map((n) => ({ ...n, at: n.at - start })), beat, tail, noise)
    const played = await ctx.startRendering()
    const offset = Math.round(start * beat * RATE)
    for (let c = 0; c < 2; c++) {
      const from = played.getChannelData(c)
      const to = loop.getChannelData(c)
      for (let i = 0; i < from.length; i++) to[(offset + i) % to.length] += from[i]
    }
  }
  return loop
}

function perform(ctx: OfflineAudioContext, notes: Note[], beat: number, tail: AudioBuffer, noise: AudioBuffer) {
  const out = ctx.destination
  const room = ctx.createConvolver()
  room.buffer = tail
  room.connect(out)
  for (const { voice, at, beats: long, note, loud } of notes) {
    const from = at * beat
    const till = from + long * beat
    const gain = ctx.createGain()
    if (voice === 'kick') {
      const o = ctx.createOscillator()
      o.frequency.setValueAtTime(150, from)
      o.frequency.exponentialRampToValueAtTime(46, from + 0.09)
      gain.gain.setValueAtTime(0.75 * loud, from)
      gain.gain.exponentialRampToValueAtTime(0.001, from + 0.28)
      o.connect(gain).connect(out)
      o.start(from)
      o.stop(from + 0.3)
      continue
    }
    if (voice === 'clap' || voice === 'hat') {
      const s = ctx.createBufferSource()
      s.buffer = noise
      const f = ctx.createBiquadFilter()
      f.type = voice === 'hat' ? 'highpass' : 'bandpass'
      f.frequency.value = voice === 'hat' ? 8000 : 1700
      const fade = voice === 'hat' ? 0.05 : 0.16
      gain.gain.setValueAtTime((voice === 'hat' ? 0.22 : 0.5) * loud, from)
      gain.gain.exponentialRampToValueAtTime(0.001, from + fade)
      s.connect(f).connect(gain).connect(out)
      s.start(from, (at * 0.37) % 0.7, fade)
      continue
    }
    const tone = TONES[voice]
    const filter = ctx.createBiquadFilter()
    filter.frequency.setValueAtTime(tone.open, from)
    filter.frequency.exponentialRampToValueAtTime(tone.close, till)
    const peak = tone.gain * loud
    const up = from + tone.attack
    gain.gain.setValueAtTime(0, from)
    gain.gain.linearRampToValueAtTime(peak, up)
    // A bell rings down from the start; the rest hold and then let go.
    if (voice === 'bell') gain.gain.exponentialRampToValueAtTime(0.0005, till)
    else gain.gain.setValueAtTime(peak, Math.max(up, till))
    gain.gain.linearRampToValueAtTime(0, till + tone.release)
    for (const cents of tone.wide ? [-tone.wide, tone.wide] : [0]) {
      const o = ctx.createOscillator()
      o.type = tone.wave
      o.frequency.value = 440 * 2 ** ((note - 69) / 12)
      o.detune.value = cents
      const pan = ctx.createStereoPanner()
      pan.pan.value = Math.sign(cents) * 0.5
      o.connect(pan).connect(filter)
      o.start(from)
      o.stop(till + tone.release)
    }
    filter.connect(gain).connect(out)
    if (tone.wet) {
      const send = ctx.createGain()
      send.gain.value = tone.wet
      gain.connect(send).connect(room)
    }
  }
}
