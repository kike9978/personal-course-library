import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createPlaybackMeter, FLUSH_MS } from './playbackMeter.js'

function setup() {
  let clock = 1_000_000
  const sent = []
  const meter = createPlaybackMeter({ send: (item) => sent.push(item), now: () => clock })
  const play = (from, seconds, rate = 1) => {
    // timeupdate every 250 ms of wall time.
    for (let t = 0; t <= seconds * 4; t += 1) {
      meter.tick(from + (t / 4) * rate, rate, true)
      clock += 250
    }
  }
  return { meter, sent, play, advance: (ms) => (clock += ms) }
}

describe('playback meter', () => {
  it('counts the seconds played and sends them on pause', () => {
    const { meter, sent, play } = setup()
    play(0, 10)
    meter.stop()
    assert.equal(sent.length, 1)
    assert.ok(Math.abs(sent[0].playedSec - 10) < 0.5)
    assert.ok(sent[0].endedAt > sent[0].startedAt)
  })

  it('ignores a seek forward', () => {
    const { meter, sent, play } = setup()
    play(0, 5)
    play(600, 5)
    meter.stop()
    assert.ok(Math.abs(sent[0].playedSec - 10) < 0.6)
  })

  it('counts content seconds at a faster rate', () => {
    const { meter, sent, play } = setup()
    play(0, 10, 2)
    meter.stop()
    assert.ok(Math.abs(sent[0].playedSec - 20) < 1)
  })

  it('does not count time while paused, nor across a long gap', () => {
    const { meter, sent, play, advance } = setup()
    play(0, 4)
    meter.tick(4, 1, false)
    advance(60_000)
    play(4, 4)
    meter.stop()
    const total = sent.reduce((sum, item) => sum + item.playedSec, 0)
    assert.ok(Math.abs(total - 8) < 0.6)
  })

  it('sends every 30 s of steady play', () => {
    const { sent, play } = setup()
    play(0, FLUSH_MS / 1000 + 5)
    assert.equal(sent.length, 1)
  })

  it('sends nothing for less than a second', () => {
    const { meter, sent } = setup()
    meter.tick(0)
    meter.stop()
    assert.equal(sent.length, 0)
  })
})
