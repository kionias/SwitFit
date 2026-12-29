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
      const target = out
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
    splash() {
      if (!ctx || !out || muted) return
      const seconds = 0.7
      const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3
      const src = ctx.createBufferSource()
      src.buffer = buffer
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(2600, ctx.currentTime)
      filter.frequency.exponentialRampToValueAtTime(350, ctx.currentTime + seconds)
      src.connect(filter).connect(out)
      src.start()
    },
    stop() {
      document.removeEventListener('visibilitychange', apply)
      document.removeEventListener('touchend', apply)
      document.removeEventListener('click', apply)
      void ctx?.close()
      ctx = null
    },
  }
}
