/**
 * Day log: what was studied, per computer and per month. Each page has exactly one writer
 * (the computer whose `installId` it carries), so two computers never edit the same page.
 * Totals for a day add up every computer's page.
 *
 * Shape of one page:
 * {
 *   id: 'daylog-<installId>-2027-02', installId, month: '2027-02', updatedAt,
 *   days: {
 *     '2027-02-03': {
 *       courses:  { '<course>': { playedSec, spans: [[startMs, endMs], …] } },
 *       projects: { '<projectId>': { course, spans: [[startMs, endMs], …], events } }
 *     }
 *   }
 * }
 *
 * `playedSec` is how far videos actually advanced (seeking adds nothing). Spans are wall-clock
 * time, merged when the gap is under two minutes, so attendance can ask "was there study
 * inside 19:00–20:30?" and a month stays a few KB.
 */

import { dateKey } from './calendarClasses.js'

export const SPAN_GAP_MS = 2 * 60 * 1000
export const MAX_EVENTS = 999

function courseName(value) {
  const parts = String(value || '')
    .split(/[\\/]/)
    .filter(Boolean)
  return parts.length ? parts[parts.length - 1] : ''
}

export function monthKey(at) {
  return dateKey(at).slice(0, 7)
}

export function dayLogId(installId, month) {
  return `daylog-${installId}-${month}`
}

export function emptyDayLog(installId, month) {
  return { id: dayLogId(installId, month), installId, month, days: {}, updatedAt: 0 }
}

/** Add one span to a sorted list, merging with any span it touches or nearly touches. */
export function mergeSpan(spans, span, gapMs = SPAN_GAP_MS) {
  const [start, end] = span
  if (!(end > start)) return [...(spans || [])]
  const list = [...(spans || []), [start, end]].sort((a, b) => a[0] - b[0])
  const merged = []
  for (const [s, e] of list) {
    const last = merged[merged.length - 1]
    if (last && s - last[1] <= gapMs) last[1] = Math.max(last[1], e)
    else merged.push([s, e])
  }
  return merged
}

function dayOf(log, at) {
  const key = dateKey(at)
  if (!log.days[key]) log.days[key] = { courses: {}, projects: {} }
  const day = log.days[key]
  if (!day.courses) day.courses = {}
  if (!day.projects) day.projects = {}
  return day
}

/**
 * Video time. `playedSec` is the content that advanced; the span is when it happened.
 * A span that crosses midnight counts on the day it started.
 */
export function addPlayback(log, { course, playedSec, startedAt, endedAt }) {
  const key = courseName(course)
  const seconds = Math.max(0, Number(playedSec) || 0)
  if (!key || !(endedAt >= startedAt) || !seconds) return false
  const day = dayOf(log, startedAt)
  const entry = day.courses[key] || { playedSec: 0, spans: [] }
  entry.playedSec = Math.round((entry.playedSec + seconds) * 10) / 10
  entry.spans = mergeSpan(entry.spans, [startedAt, Math.max(endedAt, startedAt + 1000)])
  day.courses[key] = entry
  log.updatedAt = Date.now()
  return true
}

/** Time with a project's panel open and the computer in use. */
export function addProjectTime(log, { course, projectId, startedAt, endedAt }) {
  if (!projectId || !(endedAt > startedAt)) return false
  const day = dayOf(log, startedAt)
  const entry = day.projects[projectId] || { course: courseName(course), spans: [], events: 0 }
  entry.spans = mergeSpan(entry.spans, [startedAt, endedAt])
  if (!entry.course) entry.course = courseName(course)
  day.projects[projectId] = entry
  log.updatedAt = Date.now()
  return true
}

/**
 * Something done on a project: a note saved, a status change, its folder opened.
 * Recorded as a one-minute span so attendance can see it inside a class window.
 */
export function addProjectEvent(log, { course, projectId, at }) {
  if (!projectId || !at) return false
  const day = dayOf(log, at)
  const entry = day.projects[projectId] || { course: courseName(course), spans: [], events: 0 }
  entry.events = Math.min(MAX_EVENTS, (entry.events || 0) + 1)
  entry.spans = mergeSpan(entry.spans, [at, at + 60_000])
  if (!entry.course) entry.course = courseName(course)
  day.projects[projectId] = entry
  log.updatedAt = Date.now()
  return true
}

/** Seconds of video played for each course on the given days, over every computer's log. */
export function playedByCourse(logs, dateKeys) {
  const wanted = new Set(dateKeys)
  const totals = {}
  for (const log of logs || []) {
    for (const [key, day] of Object.entries(log?.days || {})) {
      if (!wanted.has(key)) continue
      for (const [course, entry] of Object.entries(day.courses || {})) {
        totals[course] = (totals[course] || 0) + (Number(entry.playedSec) || 0)
      }
    }
  }
  return totals
}

/** Monday-to-Sunday date keys of the week that contains `at`. */
export function weekDateKeys(at = new Date()) {
  const day = new Date(at)
  day.setHours(0, 0, 0, 0)
  const offset = (day.getDay() + 6) % 7
  day.setDate(day.getDate() - offset)
  const keys = []
  for (let i = 0; i < 7; i += 1) {
    keys.push(dateKey(day))
    day.setDate(day.getDate() + 1)
  }
  return keys
}

// ---------------------------------------------------------------------------
// Notion. One page per computer per month. Only `days` travels; the rest is in the id.

function cleanSpans(spans) {
  return (Array.isArray(spans) ? spans : [])
    .filter((span) => Array.isArray(span) && span.length === 2)
    .map(([s, e]) => [Math.round(Number(s) || 0), Math.round(Number(e) || 0)])
    .filter(([s, e]) => s > 0 && e >= s)
}

function cleanDays(days) {
  const out = {}
  for (const key of Object.keys(days || {}).sort()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue
    const day = days[key] || {}
    const courses = {}
    for (const name of Object.keys(day.courses || {}).sort()) {
      const entry = day.courses[name] || {}
      courses[name] = {
        playedSec: Math.round((Number(entry.playedSec) || 0) * 10) / 10,
        spans: cleanSpans(entry.spans)
      }
    }
    const projects = {}
    for (const id of Object.keys(day.projects || {}).sort()) {
      const entry = day.projects[id] || {}
      projects[id] = {
        course: courseName(entry.course),
        spans: cleanSpans(entry.spans),
        events: Math.max(0, Math.min(MAX_EVENTS, Math.round(Number(entry.events) || 0)))
      }
    }
    out[key] = { courses, projects }
  }
  return out
}

export function dayLogWire(log) {
  const body = JSON.stringify({
    installId: String(log?.installId || ''),
    month: String(log?.month || ''),
    days: cleanDays(log?.days)
  })
  return {
    title: `Registro ${log?.month || ''} · ${String(log?.installId || '').slice(0, 6)}`,
    body
  }
}

export function dayLogFromBody(body) {
  try {
    const data = JSON.parse(String(body || ''))
    if (!data || typeof data !== 'object' || !data.installId || !data.month) return null
    if (!data.days || typeof data.days !== 'object') return null
    return {
      installId: String(data.installId),
      month: String(data.month),
      days: cleanDays(data.days)
    }
  } catch {
    return null
  }
}
