import type { Area, HallArea } from '../shared/motion'

const KEY = 'swim-pool.muted'

/** Blends the last two seconds into the first two, so the loop point is not heard. */
function seamless(ctx: AudioContext, clip: AudioBuffer): AudioBuffer {
  const fade = Math.min(clip.sampleRate * 2, Math.floor(clip.length / 2))
  const loop = ctx.createBuffer(clip.numberOfChannels, clip.length - fade, clip.sampleRate)
  for (let c = 0; c < clip.numberOfChannels; c++) {
    const from = clip.getChannelData(c)
    const to = loop.getChannelData(c)
    to.set(from.subarray(0, loop.length))
    for (let i = 0; i < fade; i++) {
      const k = (i / fade) * (Math.PI / 2)
      to[i] = from[i] * Math.sin(k) + from[loop.length + i] * Math.cos(k)
    }
  }
  return loop
}

/** Loudness inside each hall, and the length of one round: 64 beats at 126 and 56 a minute. The locker room hears it through the door. */
const MUSIC: Record<HallArea, { loud: number; seconds: number }> = { gym: { loud: 0.45, seconds: 64 * 60 / 126 }, yoga: { loud: 0.7, seconds: 64 * 60 / 56 } }
const THROUGH_DOOR = 0.3

/** Pool ambience, music for the halls, and a splash. Every failure is silent on purpose: swimming must work without sound. */
export function createSound() {
  let ctx: AudioContext | null = null
  let out: GainNode | null = null
  let muted = false
  let pool: GainNode | null = null
  let water: GainNode | null = null
  let level = { pool: 0, water: 0 }
  /** The echo of a tiled hall. */
  let hall: ConvolverNode | null = null
  /** One recorded pull through the water, about a second long. */
  let pull: AudioBuffer | null = null
  let arm = 1
  let where: Area = 'plaza'
  /** The pool's recording and the songs are loaded on the first visit. */
  let poolAsked = false
  const songs: Partial<Record<HallArea, GainNode>> = {}
  try {
    muted = localStorage.getItem(KEY) === '1'
  } catch {
    // Default to sound on.
  }

  const apply = () => {
    if (!ctx) return
    if (muted || document.hidden) void ctx.suspend()
    else void ctx.resume()
  }

  const mix = (pools: number, waters: number) => {
    level = { pool: pools, water: waters }
    if (!ctx) return
    pool?.gain.setTargetAtTime(pools, ctx.currentTime, 0.25)
    water?.gain.setTargetAtTime(waters, ctx.currentTime, 0.25)
  }
  const load = async (url: string) => {
    const r = await fetch(url)
    if (!r.ok) throw new Error(String(r.status))
    return ctx?.decodeAudioData(await r.arrayBuffer())
  }
  const loop = (audio: AudioContext, buffer: AudioBuffer, to: AudioNode) => {
    const src = audio.createBufferSource()
    src.buffer = buffer
    src.loop = true
    src.connect(to)
    src.start()
    return src
  }
  const tune = () => {
    if (!ctx || !out) return
    if (pool && !poolAsked && (where === 'locker' || where === 'shower' || where === 'pool')) {
      const [audio, to] = [ctx, pool]
      poolAsked = true
      load('/audio/pool.mp3').then((clip) => { if (clip && audio.state !== 'closed') loop(audio, seamless(audio, clip), to) }).catch(() => { poolAsked = false })
    }
    const hall = where.startsWith('gym') ? 'gym' : where.startsWith('yoga') ? 'yoga' : null
    if (hall && !songs[hall]) {
      const audio = ctx
      const gain = songs[hall] = audio.createGain()
      gain.gain.value = 0
      gain.connect(out)
      load(`/audio/${hall}.mp3`).then((song) => {
        if (!song || audio.state === 'closed') return
        const src = loop(audio, song, gain)
        // The file repeats its start at the end, so any window one round long has no seam.
        src.loopStart = 1
        src.loopEnd = 1 + MUSIC[hall].seconds
      }).catch(() => { delete songs[hall] })
    }
    for (const [name, gain] of Object.entries(songs)) gain.gain.setTargetAtTime(name !== hall ? 0 : MUSIC[hall].loud * (where === hall ? 1 : THROUGH_DOOR), ctx.currentTime, 0.5)
  }
  /** The recorded pull or its first `seconds`, never quite the same twice. `side` is -1 (left) to 1 (right). */
  const play = (seconds: number, volume: number, side: number, speed = 1) => {
    // Sounds started while suspended would all play at once on return.
    if (!ctx || !out || !hall || !pull || muted || ctx.state !== 'running') return
    const at = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = pull
    src.playbackRate.value = speed * (0.88 + Math.random() * 0.24)
    const gain = ctx.createGain()
    const loud = volume * (0.8 + Math.random() * 0.4)
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(loud, at + 0.008)
    gain.gain.setValueAtTime(loud, at + seconds * 0.7)
    gain.gain.linearRampToValueAtTime(0, at + seconds)
    const pan = ctx.createStereoPanner()
    pan.pan.value = side * 0.35
    src.connect(gain).connect(pan).connect(out)
    pan.connect(hall)
    src.start(at)
    src.stop(at + seconds)
  }

  return {
    get muted() { return muted },
    start() {
      if (ctx || typeof AudioContext === 'undefined') return
      ctx = new AudioContext()
      out = ctx.createGain()
      out.gain.value = 0.5
      out.connect(ctx.destination)
      document.addEventListener('visibilitychange', apply)
      // iOS keeps audio suspended until a tap reaches it, and again after a phone call.
      document.addEventListener('touchend', apply)
      document.addEventListener('click', apply)
      apply()
      const audio = ctx
      // Browsers load the voices only after the first question.
      if (typeof speechSynthesis !== 'undefined') speechSynthesis.getVoices()
      const echo = audio.createBuffer(2, Math.floor(audio.sampleRate * 1.5), audio.sampleRate)
      for (let c = 0; c < 2; c++) {
        const tail = echo.getChannelData(c)
        let soft = 0
        for (let i = 0; i < tail.length; i++) {
          soft += ((Math.random() * 2 - 1) - soft) * 0.3
          tail[i] = soft * (1 - i / tail.length) ** 3
        }
      }
      hall = audio.createConvolver()
      hall.buffer = echo
      const wet = audio.createGain()
      wet.gain.value = 0.35
      hall.connect(wet).connect(out)
      pool = ctx.createGain()
      pool.gain.value = level.pool
      pool.connect(out)
      // Falling water for the fountain and the shower.
      water = ctx.createGain()
      water.gain.value = level.water
      const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      const soft = ctx.createBiquadFilter()
      soft.type = 'bandpass'
      soft.frequency.value = 1900
      soft.Q.value = 0.5
      loop(audio, noise, soft)
      soft.connect(water).connect(out)
      tune()
      load('/audio/stroke.mp3').then((buffer) => { pull = buffer ?? null }).catch(() => {})
    },
    setMuted(m: boolean) {
      muted = m
      try {
        localStorage.setItem(KEY, m ? '1' : '0')
      } catch {
        // Applies to this visit only.
      }
      apply()
    },
    /** The background for a place; the shower starts dry. */
    place(area: Area) {
      where = area
      tune()
      if (area === 'plaza') mix(0, 0.1)
      else if (area.startsWith('gym') || area.startsWith('yoga')) mix(0, 0)
      else mix(area === 'pool' ? 1 : 0.12, 0)
    },
    shower(on: boolean) { mix(0.12, on ? 0.3 : 0) },
    splash() { play(1.5, 7, 0, 0.6) },
    /** Two trilled blasts. */
    whistle(volume: number) {
      if (!ctx || !out || muted || ctx.state !== 'running') return
      for (const [start, length] of [[0, 0.22], [0.3, 0.55]]) {
        const at = ctx.currentTime + start
        const tone = ctx.createOscillator()
        tone.type = 'triangle'
        tone.frequency.value = 2750
        const trill = ctx.createOscillator()
        trill.frequency.value = 38
        const depth = ctx.createGain()
        depth.gain.value = 170
        trill.connect(depth).connect(tone.frequency)
        const gain = ctx.createGain()
        gain.gain.setValueAtTime(0, at)
        gain.gain.linearRampToValueAtTime(volume * 0.28, at + 0.02)
        gain.gain.setValueAtTime(volume * 0.28, at + length - 0.05)
        gain.gain.linearRampToValueAtTime(0, at + length)
        tone.connect(gain).connect(out)
        for (const o of [tone, trill]) { o.start(at); o.stop(at + length) }
      }
    },
    /** Only voices on this device: others would send the words to a server. */
    speak(text: string, english?: string) {
      if (muted || document.hidden || typeof speechSynthesis === 'undefined') return
      const local = (lang: string) => speechSynthesis.getVoices().find((v) => v.lang.startsWith(lang) && v.localService)
      // `english` is said by an English voice where there is one; otherwise the Korean voice reads `text`.
      const own = english ? local('en') : undefined
      const voice = own ?? local('ko')
      if (!voice) return
      const words = new SpeechSynthesisUtterance(own ? english : text)
      words.voice = voice
      words.lang = voice.lang
      words.volume = 0.8
      speechSynthesis.cancel()
      speechSynthesis.speak(words)
    },
    /** One pull, from the left and right arm in turn; `size` is 0 to 1. */
    stroke(size: number) {
      arm = -arm
      play(1.05, 3 + size * 2, size === 1 ? 0 : arm)
    },
    kick() {
      arm = -arm
      play(0.35, 1.8, arm * 0.5, 1.25)
    },
    stop() {
      document.removeEventListener('visibilitychange', apply)
      document.removeEventListener('touchend', apply)
      document.removeEventListener('click', apply)
      void ctx?.close()
      ctx = null
      poolAsked = false
      for (const name of ['gym', 'yoga'] as const) delete songs[name]
    },
  }
}
