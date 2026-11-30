import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  classFromBody,
  classWire,
  dayLanes,
  formatDuration,
  minutesOf,
  normalizeClass,
  overlappingIds,
  resolveClassProject,
  schedulableProjects,
  timeOf,
  weekdayOf,
  weeklyLabel,
  weeklyMinutes
} from './calendarClasses.js'

const base = {
  id: 'c1',
  course: 'Blender',
  weekday: 3,
  start: '19:00',
  minutes: 90,
  timeZone: 'America/Mexico_City'
}

describe('time helpers', () => {
  it('reads and writes wall-clock times', () => {
    assert.equal(minutesOf('19:30'), 1170)
    assert.equal(minutesOf('7:05'), 425)
    assert.equal(minutesOf('25:00'), 0)
    assert.equal(timeOf(1170), '19:30')
    assert.equal(timeOf(0), '00:00')
  })

  it('puts Monday first and Sunday last', () => {
    assert.equal(weekdayOf(new Date(2026, 10, 30)), 1) // Monday
    assert.equal(weekdayOf(new Date(2026, 10, 29)), 7) // Sunday
  })

  it('formats durations in hours and minutes', () => {
    assert.equal(formatDuration(45), '45 min')
    assert.equal(formatDuration(60), '1 h')
    assert.equal(formatDuration(90), '1 h 30 min')
  })
})

describe('normalizeClass', () => {
  it('snaps to 15 minutes and keeps the folder name only', () => {
    const cls = normalizeClass({ ...base, course: '/lib/Blender', start: '19:07', minutes: 52 })
    assert.equal(cls.course, 'Blender')
    assert.equal(cls.start, '19:00')
    assert.equal(cls.minutes, 45)
  })

  it('never runs past midnight', () => {
    const cls = normalizeClass({ ...base, start: '23:00', minutes: 180 })
    assert.equal(cls.start, '23:00')
    assert.equal(cls.minutes, 60)
  })

  it('drops the project id on a Ver class', () => {
    assert.equal(normalizeClass({ ...base, intent: 'watch', projectId: 'p1' }).projectId, null)
    assert.equal(normalizeClass({ ...base, intent: 'project', projectId: 'p1' }).projectId, 'p1')
    assert.equal(normalizeClass({ ...base, intent: 'other' }).intent, 'watch')
  })

  it('keeps what a partial update leaves out', () => {
    const existing = normalizeClass({ ...base, intent: 'project', projectId: 'p1' })
    const moved = normalizeClass({ id: 'c1', weekday: 5, start: '08:00' }, existing)
    assert.equal(moved.course, 'Blender')
    assert.equal(moved.intent, 'project')
    assert.equal(moved.projectId, 'p1')
    assert.equal(moved.minutes, 90)
    assert.equal(moved.weekday, 5)
  })
})

describe('overlaps and lanes', () => {
  const a = normalizeClass({ ...base, id: 'a', start: '19:00', minutes: 60 })
  const b = normalizeClass({ ...base, id: 'b', start: '19:30', minutes: 60 })
  const c = normalizeClass({ ...base, id: 'c', start: '20:30', minutes: 30 })
  const d = normalizeClass({ ...base, id: 'd', weekday: 4, start: '19:00' })

  it('finds classes that share time on the same day', () => {
    assert.deepEqual([...overlappingIds([a, b, c, d])].sort(), ['a', 'b'])
  })

  it('puts overlapping classes side by side and the next one back in one lane', () => {
    const lanes = dayLanes([a, b, c])
    assert.deepEqual(lanes.get('a'), { lane: 0, lanes: 2 })
    assert.deepEqual(lanes.get('b'), { lane: 1, lanes: 2 })
    assert.deepEqual(lanes.get('c'), { lane: 0, lanes: 1 })
  })
})

describe('weekly totals', () => {
  it('splits a course’s time by intent', () => {
    const totals = weeklyMinutes([
      normalizeClass({ ...base, id: 'a', minutes: 120 }),
      normalizeClass({ ...base, id: 'b', intent: 'project', minutes: 60 })
    ])
    assert.deepEqual(totals.Blender, { watch: 120, project: 60 })
    assert.equal(weeklyLabel(totals.Blender), '2 h ver · 1 h proyecto')
    assert.equal(weeklyLabel(undefined), '')
  })
})

describe('projects for a class', () => {
  const projects = [
    { id: 'p1', coursePath: 'Blender', status: 'done', updatedAt: 3 },
    { id: 'p2', coursePath: 'Blender', status: 'in_progress', updatedAt: 2 },
    { id: 'p3', coursePath: 'Blender', status: 'todo', updatedAt: 5 },
    { id: 'p4', coursePath: 'Anatomia', status: 'in_progress', updatedAt: 9 },
    { id: 'p5', coursePath: 'Blender', status: 'in_progress', archivedAt: 1 }
  ]

  it('lists open projects of the course, En curso first', () => {
    assert.deepEqual(
      schedulableProjects(projects, 'Blender').map((p) => p.id),
      ['p2', 'p3']
    )
  })

  it('opens the named project while it is open', () => {
    const cls = normalizeClass({ ...base, intent: 'project', projectId: 'p3' })
    assert.equal(resolveClassProject(cls, projects).state, 'named')
  })

  it('frees the slot when the named project is Hecho', () => {
    const cls = normalizeClass({ ...base, intent: 'project', projectId: 'p1' })
    assert.equal(resolveClassProject(cls, projects).state, 'done')
  })

  it('falls back to the project En curso when the named one is gone', () => {
    const cls = normalizeClass({ ...base, intent: 'project', projectId: 'gone' })
    const result = resolveClassProject(cls, projects)
    assert.equal(result.state, 'fallback')
    assert.equal(result.project.id, 'p2')
  })

  it('follows whichever project is En curso when none is named', () => {
    const cls = normalizeClass({ ...base, intent: 'project' })
    assert.equal(resolveClassProject(cls, projects).project.id, 'p2')
    assert.equal(resolveClassProject(cls, []).state, 'none')
  })
})

describe('Notion wire', () => {
  it('round-trips the shared fields', () => {
    const cls = normalizeClass({ ...base, intent: 'project', projectId: 'p1' })
    const wire = classWire(cls)
    const parsed = classFromBody(wire.body)
    assert.equal(parsed.course, 'Blender')
    assert.equal(parsed.projectId, 'p1')
    assert.deepEqual(classWire({ ...parsed, id: 'c1' }), wire)
  })

  it('ignores local bookkeeping in the hash', () => {
    const one = classWire(normalizeClass({ ...base, updatedAt: 1, notion: { pageId: 'x' } }))
    const two = classWire(normalizeClass({ ...base, updatedAt: 2 }))
    assert.deepEqual(one, two)
  })

  it('rejects a body that is not a class', () => {
    assert.equal(classFromBody('{"items":[]}'), null)
    assert.equal(classFromBody('nope'), null)
  })
})
