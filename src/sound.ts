import type { Area } from '../shared/motion'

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

/** Pool ambience plus a splash. Every failure is silent on purpose: swimming must work without sound. */
export function createSound() {
  let ctx: AudioContext | null = null
  let out: GainNode | null = null
  let muted = false
  let pool: GainNode | null = null
  let water: GainNode | null = null
  let level = { pool: 0, water: 0 }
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
  /** A short rush of water: filtered noise that swells and fades. */
  const rush = (seconds: number, from: number, to: number, volume: number, attack: number) => {
    // Sounds started while suspended would all play at once on return.
    if (!ctx || !out || muted || ctx.state !== 'running') return
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length
      data[i] = (Math.random() * 2 - 1) * Math.min(1, t / attack) * (1 - t) ** 2.4 * (0.75 + 0.25 * Math.sin(t * 60 + Math.sin(t * 23) * 4))
    }
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(from, ctx.currentTime)
    filter.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + seconds)
    const gain = ctx.createGain()
    gain.gain.value = volume
    src.connect(filter).connect(gain).connect(out)
    src.start()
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
      const target = pool = ctx.createGain()
      pool.gain.value = level.pool
      pool.connect(out)
      // Falling water for the fountain and the shower.
      water = ctx.createGain()
      water.gain.value = level.water
      const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      const stream = ctx.createBufferSource()
      stream.buffer = noise
      stream.loop = true
      const soft = ctx.createBiquadFilter()
      soft.type = 'bandpass'
      soft.frequency.value = 1900
      soft.Q.value = 0.5
      stream.connect(soft).connect(water).connect(out)
      stream.start()
      fetch('/audio/pool.mp3')
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => audio.decodeAudioData(b))
        .then((buffer) => {
          const src = audio.createBufferSource()
          src.buffer = seamless(audio, buffer)
          src.loop = true
          src.connect(target)
          src.start()
        })
        .catch(() => {})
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
      if (area === 'plaza') mix(0, 0.1)
      else mix(area === 'pool' ? 1 : 0.12, 0)
    },
    shower(on: boolean) { mix(0.12, on ? 0.3 : 0) },
    splash() { rush(0.9, 3200, 320, 1.3, 0.02) },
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
    speak(text: string) {
      if (muted || document.hidden || typeof speechSynthesis === 'undefined') return
      const voice = speechSynthesis.getVoices().find((v) => v.lang.startsWith('ko') && v.localService)
      if (!voice) return
      const words = new SpeechSynthesisUtterance(text)
      words.voice = voice
      words.lang = voice.lang
      words.volume = 0.8
      speechSynthesis.cancel()
      speechSynthesis.speak(words)
    },
    /** One pull or kick; `size` is 0 to 1. */
    stroke(size: number) { rush(0.32 + size * 0.3, 900 + size * 900 + Math.random() * 300, 260, 0.35 + size * 0.5, 0.25) },
    stop() {
      document.removeEventListener('visibilitychange', apply)
      document.removeEventListener('touchend', apply)
      document.removeEventListener('click', apply)
      void ctx?.close()
      ctx = null
    },
  }
}
