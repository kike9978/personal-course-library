/**
 * Counts the seconds a video actually advanced while playing. Seeking adds nothing: a jump
 * bigger than the wall-clock time since the last tick (at the playback rate) is ignored.
 * Every FLUSH_MS of play, and on pause or when the lesson closes, it sends
 * `{ playedSec, startedAt, endedAt }` for the day log.
 */

export const FLUSH_MS = 30_000
/** Ticks further apart than this are not continuous play (the window was hidden, a stall). */
const MAX_TICK_GAP_MS = 5_000

export function createPlaybackMeter({ send, now = () => Date.now() }) {
  let lastTime = null
  let lastWall = 0
  let played = 0
  let startedAt = 0
  let endedAt = 0

  function flush() {
    if (played >= 1 && startedAt) {
      send({ playedSec: Math.round(played * 10) / 10, startedAt, endedAt: endedAt || now() })
    }
    played = 0
    startedAt = 0
    endedAt = 0
  }

  /** Call on every `timeupdate`. `playing` is false while paused or seeking. */
  function tick(currentTime, rate = 1, playing = true) {
    const wall = now()
    if (!playing || !Number.isFinite(currentTime)) {
      lastTime = null
      return
    }
    if (lastTime !== null) {
      const advanced = currentTime - lastTime
      const elapsed = wall - lastWall
      const limit = (elapsed / 1000) * Math.max(1, Number(rate) || 1) * 1.5 + 0.5
      if (advanced > 0 && elapsed > 0 && elapsed <= MAX_TICK_GAP_MS && advanced <= limit) {
        played += advanced
        if (!startedAt) startedAt = lastWall
        endedAt = wall
      }
    }
    lastTime = currentTime
    lastWall = wall
    if (startedAt && wall - startedAt >= FLUSH_MS) flush()
  }

  /** Pause, seek or lesson change: the next tick starts a new run. */
  function stop() {
    lastTime = null
    flush()
  }

  return { tick, stop, flush }
}
