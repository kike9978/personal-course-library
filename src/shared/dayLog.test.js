import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  addPlayback,
  addProjectEvent,
  addProjectTime,
  dayLogFromBody,
  dayLogId,
  dayLogWire,
  emptyDayLog,
  mergeSpan,
  monthKey,
  playedByCourse,
  weekDateKeys
} from './dayLog.js'

const at = (day, hh, mm = 0) => new Date(2026, 11, day, hh, mm).getTime()

describe('spans', () => {
  it('merges spans that touch or are less than two minutes apart', () => {
    let spans = mergeSpan([], [at(2, 19), at(2, 19, 10)])
    spans = mergeSpan(spans, [at(2, 19, 11), at(2, 19, 20)])
    assert.equal(spans.length, 1)
    spans = mergeSpan(spans, [at(2, 19, 30), at(2, 19, 40)])
    assert.equal(spans.length, 2)
    spans = mergeSpan(spans, [at(2, 19, 15), at(2, 19, 35)])
    assert.deepEqual(spans, [[at(2, 19), at(2, 19, 40)]])
  })

  it('ignores an empty span', () => {
    assert.deepEqual(mergeSpan([], [at(2, 19), at(2, 19)]), [])
  })
})

describe('recording', () => {
  it('adds played seconds and the span to the day it started', () => {
    const log = emptyDayLog('pc1', '2026-12')
    addPlayback(log, {
      course: '/lib/Blender',
      playedSec: 300,
      startedAt: at(2, 19),
      endedAt: at(2, 19, 5)
    })
    addPlayback(log, {
      course: 'Blender',
      playedSec: 120,
      startedAt: at(2, 19, 6),
      endedAt: at(2, 19, 8)
    })
    const entry = log.days['2026-12-02'].courses.Blender
    assert.equal(entry.playedSec, 420)
    assert.equal(entry.spans.length, 1)
  })

  it('does not record nothing', () => {
    const log = emptyDayLog('pc1', '2026-12')
    assert.equal(
      addPlayback(log, { course: 'Blender', playedSec: 0, startedAt: 1, endedAt: 2 }),
      false
    )
    assert.deepEqual(log.days, {})
  })

  it('records project time and events', () => {
    const log = emptyDayLog('pc1', '2026-12')
    addProjectTime(log, {
      course: 'Blender',
      projectId: 'p1',
      startedAt: at(2, 19),
      endedAt: at(2, 19, 1)
    })
    addProjectEvent(log, { course: 'Blender', projectId: 'p1', at: at(2, 19, 30) })
    const entry = log.days['2026-12-02'].projects.p1
    assert.equal(entry.course, 'Blender')
    assert.equal(entry.events, 1)
    assert.equal(entry.spans.length, 2)
  })
})

describe('totals', () => {
  it('adds every computer’s log for the same days', () => {
    const one = emptyDayLog('pc1', '2026-12')
    const two = emptyDayLog('pc2', '2026-12')
    addPlayback(one, {
      course: 'Blender',
      playedSec: 600,
      startedAt: at(2, 19),
      endedAt: at(2, 19, 10)
    })
    addPlayback(two, {
      course: 'Blender',
      playedSec: 300,
      startedAt: at(2, 21),
      endedAt: at(2, 21, 5)
    })
    addPlayback(two, {
      course: 'Blender',
      playedSec: 999,
      startedAt: at(20, 9),
      endedAt: at(20, 9, 20)
    })
    assert.deepEqual(playedByCourse([one, two], ['2026-12-02']), { Blender: 900 })
  })

  it('lists Monday to Sunday of the week', () => {
    const keys = weekDateKeys(new Date(2026, 11, 2))
    assert.equal(keys[0], '2026-11-30')
    assert.equal(keys[6], '2026-12-06')
  })
})

describe('Notion wire', () => {
  it('round-trips the days and keys pages by computer and month', () => {
    const log = emptyDayLog('pc1', monthKey(at(2, 19)))
    assert.equal(log.id, dayLogId('pc1', '2026-12'))
    addPlayback(log, {
      course: 'Blender',
      playedSec: 61.25,
      startedAt: at(2, 19),
      endedAt: at(2, 19, 2)
    })
    addProjectEvent(log, { course: 'Blender', projectId: 'p1', at: at(2, 20) })
    const wire = dayLogWire(log)
    const parsed = dayLogFromBody(wire.body)
    assert.equal(parsed.installId, 'pc1')
    assert.deepEqual(dayLogWire({ ...log, ...parsed }), wire)
  })

  it('rejects a body that is not a day log', () => {
    assert.equal(dayLogFromBody('{"course":"x"}'), null)
    assert.equal(dayLogFromBody('nope'), null)
  })
})
