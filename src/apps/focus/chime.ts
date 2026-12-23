let audio: AudioContext | null = null

/** Browsers only allow sound after a tap, so this is called when a timer is started. */
export function unlockSound(): void {
  audio ??= new AudioContext()
  void audio.resume()
}

const NOTES_HZ = [659.25, 830.61, 987.77]
const NOTE_GAP_S = 0.18
const NOTE_LENGTH_S = 1.4

/** Three soft bells. */
export function playChime(): void {
  if (!audio) return
  const context = audio
  NOTES_HZ.forEach((frequency, index) => {
    const at = context.currentTime + index * NOTE_GAP_S
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(0.18, at + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + NOTE_LENGTH_S)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(at)
    oscillator.stop(at + NOTE_LENGTH_S)
  })
}
