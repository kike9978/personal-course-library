import { Notification, powerMonitor } from 'electron'
import { listCalendarClasses, listStoredProjects } from './learningStore.js'
import { readCoursePropsCached } from './courses.js'
import { classRange, dueAlerts, resolveClassProject } from '../../shared/calendarClasses.js'

/**
 * Desktop notification when a Calendario class is about to start, while the app is running.
 * A tick every 20 s looks for alerts that fell due since the last tick, so a sleep or a
 * busy main thread never skips one, and a class that already ended is never announced.
 */

const TICK_MS = 20_000
/** After a long sleep, look back at most this far. */
const MAX_LOOKBACK_MS = 12 * 60 * 60 * 1000

let timer = null
let lastTick = 0
const fired = new Set()
// Electron drops a notification's click handler when the object is collected.
const showing = new Set()

function courseTitle(course) {
  const props = readCoursePropsCached(course)
  return props?.title || course
}

function enrolled(course) {
  const props = readCoursePropsCached(course)
  // Without the course folder here, still remind: the class was planned on purpose.
  return props ? props.isInProcess !== false : true
}

function message(item, now) {
  const { cls, start } = item
  const title = courseTitle(cls.course)
  const minutes = Math.round((start.getTime() - now) / 60_000)
  const when = minutes > 0 ? `en ${minutes} min` : 'ahora'
  let detail = `Ver · ${classRange(cls)}`
  if (cls.intent === 'project') {
    const { project, state } = resolveClassProject(cls, listStoredProjects())
    detail =
      project && state !== 'done'
        ? `Proyecto · ${project.title} · ${classRange(cls)}`
        : `Proyecto · ${classRange(cls)}`
  }
  return { title: `${title} ${when}`, body: detail }
}

function tick({ onOpen, onInApp }) {
  const now = Date.now()
  const from = Math.max(lastTick, now - MAX_LOOKBACK_MS)
  lastTick = now
  let classes
  try {
    classes = listCalendarClasses()
  } catch {
    return
  }
  for (const item of dueAlerts(classes, from, now)) {
    if (fired.has(item.key) || !enrolled(item.cls.course)) continue
    fired.add(item.key)
    const { title, body } = message(item, now)
    // No notification service (for example Linux under WSL): the app shows its own alert.
    if (!Notification.isSupported()) {
      onInApp?.({ title, body, classId: item.cls.id })
      continue
    }
    const note = new Notification({ title, body, silent: false })
    showing.add(note)
    const forget = () => showing.delete(note)
    note.on('click', () => {
      forget()
      onOpen?.({ classId: item.cls.id })
    })
    note.on('close', forget)
    note.show()
  }
  if (fired.size > 500) fired.clear()
}

export function startClassAlerts(handlers = {}) {
  if (timer) return
  lastTick = Date.now()
  timer = setInterval(() => tick(handlers), TICK_MS)
  // Catch up right away after waking, instead of waiting for the next tick.
  powerMonitor.on('resume', () => tick(handlers))
}

export function stopClassAlerts() {
  clearInterval(timer)
  timer = null
}
