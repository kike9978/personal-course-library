/**
 * Calendario: weekly classes. A class is time given to one course, either to watch it
 * (`watch`, Ver) or to work on one of its projects (`project`, Proyecto). It never names a
 * video. Times are wall-clock in the class's time zone, so 19:00 stays 19:00 across
 * daylight saving.
 */

export const SNAP_MIN = 15
export const DEFAULT_CLASS_MIN = 60
export const MIN_CLASS_MIN = 15
export const MAX_CLASS_MIN = 8 * 60
export const DAY_MIN = 24 * 60
export const DEFAULT_ALERT_MIN = 10

export const CLASS_INTENTS = ['watch', 'project']

/** Monday first. Index 0 is weekday 1. */
export const WEEKDAYS = [
  { day: 1, short: 'Lun', long: 'Lunes' },
  { day: 2, short: 'Mar', long: 'Martes' },
  { day: 3, short: 'Mié', long: 'Miércoles' },
  { day: 4, short: 'Jue', long: 'Jueves' },
  { day: 5, short: 'Vie', long: 'Viernes' },
  { day: 6, short: 'Sáb', long: 'Sábado' },
  { day: 7, short: 'Dom', long: 'Domingo' }
]

export const CALENDAR_COURSE_KEY = 'course:__calendar__'

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

export function snapMinutes(value, step = SNAP_MIN) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.round(n / step) * step
}

/** '19:30' → 1170. Anything unreadable is 0. */
export function minutesOf(time) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(time || '').trim())
  if (!match) return 0
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return 0
  return hours * 60 + minutes
}

/** 1170 → '19:30'. Wraps into one day. */
export function timeOf(minutes) {
  const n = ((Math.round(Number(minutes) || 0) % DAY_MIN) + DAY_MIN) % DAY_MIN
  const hours = Math.floor(n / 60)
  const rest = n % 60
  return `${String(hours).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

/** JS `Date#getDay()` (0 = Sunday) → 1..7, Monday first. */
export function weekdayOf(date) {
  const day = date instanceof Date ? date.getDay() : Number(date)
  return day === 0 ? 7 : day
}

export function weekdayLabel(day, form = 'short') {
  const found = WEEKDAYS.find((item) => item.day === Number(day))
  return found ? found[form] : ''
}

function courseName(value) {
  const text = String(value || '').trim()
  const parts = text.split(/[\\/]/).filter(Boolean)
  return parts.length ? parts[parts.length - 1] : ''
}

export function localTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

/**
 * Clean a class. `existing` supplies what the payload leaves out, so a move can send only
 * `{ id, weekday, start }`. A class never runs past midnight: it is shortened instead.
 */
export function normalizeClass(input, existing = null) {
  const source = input && typeof input === 'object' ? input : {}
  const pick = (key, fallback) =>
    source[key] !== undefined
      ? source[key]
      : existing && existing[key] !== undefined
        ? existing[key]
        : fallback
  const now = Date.now()

  const course = courseName(pick('course', ''))
  const intent = CLASS_INTENTS.includes(pick('intent', 'watch')) ? pick('intent', 'watch') : 'watch'
  const rawProject = pick('projectId', null)
  const projectId = intent === 'project' && rawProject ? String(rawProject) : null
  const weekday = clamp(Math.round(Number(pick('weekday', 1)) || 1), 1, 7)

  const startValue = pick('start', '19:00')
  const startRaw = typeof startValue === 'number' ? startValue : minutesOf(startValue)
  const start = clamp(snapMinutes(startRaw), 0, DAY_MIN - MIN_CLASS_MIN)
  const minutesRaw = snapMinutes(pick('minutes', DEFAULT_CLASS_MIN))
  const minutes = clamp(
    minutesRaw || DEFAULT_CLASS_MIN,
    MIN_CLASS_MIN,
    Math.min(MAX_CLASS_MIN, DAY_MIN - start)
  )

  const alertRaw = Math.round(Number(pick('alertMin', DEFAULT_ALERT_MIN)))
  const alertMin = Number.isFinite(alertRaw) ? clamp(alertRaw, 0, 120) : DEFAULT_ALERT_MIN
  const timeZone = String(pick('timeZone', '') || '').trim() || localTimeZone()
  const termId = pick('termId', null) ? String(pick('termId', null)) : null

  const record = {
    id: String(source.id || existing?.id || ''),
    termId,
    course,
    intent,
    projectId,
    weekday,
    start: timeOf(start),
    minutes,
    alertMin,
    timeZone,
    createdAt: Number(existing?.createdAt || source.createdAt) || now,
    updatedAt: Number(source.updatedAt) || now
  }
  const notion = source.notion !== undefined ? source.notion : existing?.notion
  if (notion) record.notion = notion
  return record
}

export function classEnd(cls) {
  return minutesOf(cls.start) + (Number(cls.minutes) || 0)
}

export function classRange(cls) {
  return `${cls.start}–${timeOf(classEnd(cls))}`
}

/** Week order: weekday, then start time, then id so the order is stable. */
export function sortClasses(classes) {
  return [...(classes || [])].sort(
    (a, b) =>
      a.weekday - b.weekday ||
      minutesOf(a.start) - minutesOf(b.start) ||
      String(a.id).localeCompare(String(b.id))
  )
}

/** Ids of classes that share time with another class on the same day. */
export function overlappingIds(classes) {
  const ids = new Set()
  const byDay = new Map()
  for (const cls of classes || []) {
    if (!byDay.has(cls.weekday)) byDay.set(cls.weekday, [])
    byDay.get(cls.weekday).push(cls)
  }
  for (const list of byDay.values()) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i]
        const b = list[j]
        if (minutesOf(a.start) < classEnd(b) && minutesOf(b.start) < classEnd(a)) {
          ids.add(a.id)
          ids.add(b.id)
        }
      }
    }
  }
  return ids
}

/**
 * Side-by-side lanes for one day's classes, so overlapping blocks stay visible.
 * Returns id → { lane, lanes }.
 */
export function dayLanes(classes) {
  const sorted = sortClasses(classes)
  const result = new Map()
  let group = []
  let groupEnd = -1
  const flush = () => {
    const laneEnds = []
    const placed = []
    for (const cls of group) {
      const start = minutesOf(cls.start)
      let lane = laneEnds.findIndex((end) => end <= start)
      if (lane === -1) {
        lane = laneEnds.length
        laneEnds.push(0)
      }
      laneEnds[lane] = classEnd(cls)
      placed.push([cls.id, lane])
    }
    for (const [id, lane] of placed) result.set(id, { lane, lanes: laneEnds.length || 1 })
    group = []
    groupEnd = -1
  }
  for (const cls of sorted) {
    if (group.length && minutesOf(cls.start) >= groupEnd) flush()
    group.push(cls)
    groupEnd = Math.max(groupEnd, classEnd(cls))
  }
  if (group.length) flush()
  return result
}

/** Minutes per course and intent: `{ [course]: { watch, project } }`. */
export function weeklyMinutes(classes) {
  const totals = {}
  for (const cls of classes || []) {
    if (!cls.course) continue
    if (!totals[cls.course]) totals[cls.course] = { watch: 0, project: 0 }
    totals[cls.course][cls.intent === 'project' ? 'project' : 'watch'] += Number(cls.minutes) || 0
  }
  return totals
}

/** 90 → '1 h 30 min', 60 → '1 h', 45 → '45 min'. */
export function formatDuration(minutes) {
  const n = Math.max(0, Math.round(Number(minutes) || 0))
  const hours = Math.floor(n / 60)
  const rest = n % 60
  if (!hours) return `${rest} min`
  if (!rest) return `${hours} h`
  return `${hours} h ${rest} min`
}

/** '2 h ver · 1 h proyecto', or '' when nothing is placed. */
export function weeklyLabel(totals) {
  const parts = []
  if (totals?.watch) parts.push(`${formatDuration(totals.watch)} ver`)
  if (totals?.project) parts.push(`${formatDuration(totals.project)} proyecto`)
  return parts.join(' · ')
}

/** Projects worth scheduling: not finished and not archived. En curso first. */
export function schedulableProjects(projects, course) {
  const key = courseName(course)
  const order = { in_progress: 0, todo: 1, paused: 2 }
  return (projects || [])
    .filter(
      (project) =>
        courseName(project.coursePath) === key &&
        project.status !== 'done' &&
        !project.archivedAt &&
        !project.archived
    )
    .sort(
      (a, b) =>
        (order[a.status] ?? 3) - (order[b.status] ?? 3) || (b.updatedAt || 0) - (a.updatedAt || 0)
    )
}

/**
 * Which project a Proyecto class opens.
 * - `{ project, state: 'named' }` — the named project, still open.
 * - `{ project, state: 'current' }` — no project named: the course's project En curso.
 * - `{ project, state: 'fallback' }` — the named one is gone; showing the one En curso.
 * - `{ project, state: 'done' }` — the named project is Hecho; the slot is free.
 * - `{ project: null, state: 'none' }` — nothing to open.
 */
export function resolveClassProject(cls, projects) {
  if (cls?.intent !== 'project') return { project: null, state: 'none' }
  const ofCourse = (projects || []).filter(
    (project) => courseName(project.coursePath) === courseName(cls.course)
  )
  const current = () =>
    schedulableProjects(ofCourse, cls.course).find((project) => project.status === 'in_progress') ||
    null
  if (cls.projectId) {
    const named = ofCourse.find((project) => project.id === cls.projectId)
    if (named && named.status === 'done') return { project: named, state: 'done' }
    if (named && !named.archivedAt) return { project: named, state: 'named' }
    const fallback = current()
    return { project: fallback, state: fallback ? 'fallback' : 'none' }
  }
  const project = current()
  return { project, state: project ? 'current' : 'none' }
}

// ---------------------------------------------------------------------------
// Notion. One page per class. The title is made from the record, so renaming the page in
// Notion is not an edit; only the body counts.

export function classTitle(cls) {
  const intent = cls?.intent === 'project' ? 'Proyecto' : 'Ver'
  return `${weekdayLabel(cls?.weekday)} ${cls?.start || ''} · ${cls?.course || 'Curso'} · ${intent}`
}

export function classWire(cls) {
  const clean = normalizeClass({ ...cls, id: cls?.id || 'x' })
  const body = JSON.stringify({
    course: clean.course,
    intent: clean.intent,
    projectId: clean.projectId,
    weekday: clean.weekday,
    start: clean.start,
    minutes: clean.minutes,
    alertMin: clean.alertMin,
    timeZone: clean.timeZone,
    termId: clean.termId
  })
  return { title: classTitle(clean), body }
}

export function classFromBody(body) {
  try {
    const data = JSON.parse(String(body || ''))
    if (!data || typeof data !== 'object' || Array.isArray(data) || !data.course) return null
    return {
      course: courseName(data.course),
      intent: CLASS_INTENTS.includes(data.intent) ? data.intent : 'watch',
      projectId: data.projectId ? String(data.projectId) : null,
      weekday: Number(data.weekday) || 1,
      start: typeof data.start === 'string' ? data.start : '19:00',
      minutes: Number(data.minutes) || DEFAULT_CLASS_MIN,
      alertMin: Number.isFinite(Number(data.alertMin)) ? Number(data.alertMin) : DEFAULT_ALERT_MIN,
      timeZone: String(data.timeZone || ''),
      termId: data.termId ? String(data.termId) : null
    }
  } catch {
    return null
  }
}

/** Readable text of a class for a conflict card. */
export function classText(cls, courseTitle = '') {
  if (!cls) return ''
  const intent = cls.intent === 'project' ? 'Proyecto' : 'Ver'
  return `${weekdayLabel(cls.weekday, 'long')} ${classRange(cls)}\n${courseTitle || cls.course} · ${intent}`
}

// ---------------------------------------------------------------------------
// Hoy and alerts. Classes repeat every week on local wall-clock time.

const DAY_MS = 24 * 60 * 60 * 1000

function startOfDay(at) {
  const date = new Date(at)
  date.setHours(0, 0, 0, 0)
  return date
}

/** The class on the day of `day` (a Date), or null when the class is on another weekday. */
export function occurrenceOn(cls, day) {
  const base = startOfDay(day)
  if (weekdayOf(base) !== cls.weekday) return null
  const start = new Date(base)
  start.setMinutes(minutesOf(cls.start))
  const end = new Date(base)
  end.setMinutes(minutesOf(cls.start) + (Number(cls.minutes) || 0))
  return { cls, start, end, dateKey: dateKey(base) }
}

/** 'YYYY-MM-DD' in local time. */
export function dateKey(at) {
  const date = new Date(at)
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Every occurrence that starts on a day from `fromDay` to `toDay`, in time order. */
export function occurrencesBetween(classes, fromDay, toDay) {
  const list = []
  const last = startOfDay(toDay).getTime()
  // Step by calendar date, not by 24 h, so a daylight-saving day is still one day.
  for (const day = startOfDay(fromDay); day.getTime() <= last; day.setDate(day.getDate() + 1)) {
    for (const cls of classes || []) {
      const found = occurrenceOn(cls, day)
      if (found) list.push(found)
    }
  }
  return list.sort((a, b) => a.start - b.start || String(a.cls.id).localeCompare(String(b.cls.id)))
}

/**
 * The class happening now, and the next one to start within a week.
 * `current` is the one that started last when two overlap.
 */
export function nowAndNext(classes, now = new Date()) {
  const at = new Date(now).getTime()
  const list = occurrencesBetween(classes, now, new Date(at + 7 * DAY_MS))
  const running = list.filter((item) => item.start.getTime() <= at && at < item.end.getTime())
  const current = running.length ? running[running.length - 1] : null
  const next = list.find((item) => item.start.getTime() > at) || null
  return { current, next }
}

/**
 * Alerts that fell due after `fromMs` and up to `toMs`: each class alerts `alertMin` minutes
 * before it starts. One that is due but whose class already ended is dropped, so waking the
 * computer after a class never announces it. `key` is unique per class and date.
 */
export function dueAlerts(classes, fromMs, toMs) {
  if (!(toMs > fromMs)) return []
  const list = occurrencesBetween(classes, new Date(fromMs - DAY_MS), new Date(toMs + DAY_MS))
  return list
    .filter((item) => {
      const alertAt = item.start.getTime() - (Number(item.cls.alertMin) || 0) * 60_000
      return alertAt > fromMs && alertAt <= toMs && toMs < item.end.getTime()
    })
    .map((item) => ({ ...item, key: `${item.cls.id}@${item.dateKey}` }))
}

/** 'en 2 h 10 min', 'en 5 min', 'ahora'. */
export function startsIn(start, now = new Date()) {
  const minutes = Math.ceil((new Date(start).getTime() - new Date(now).getTime()) / 60_000)
  if (minutes <= 0) return 'ahora'
  return `en ${formatDuration(minutes)}`
}

/** 'Hoy', 'Mañana', or the weekday name, for the day of `start`. */
export function dayWord(start, now = new Date()) {
  const diff = Math.round((startOfDay(start) - startOfDay(now)) / DAY_MS)
  if (diff === 0) return 'Hoy'
  if (diff === 1) return 'Mañana'
  return weekdayLabel(weekdayOf(new Date(start)), 'long')
}
