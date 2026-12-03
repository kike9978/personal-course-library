import { createHash } from 'node:crypto'
import { isDefaultNoteTitle, plainNoteText, resolveCourseTitle } from './knowledgeGraph.js'
import { courseMediaNoteFile, markdownImageDestination } from './noteMedia.js'

export { courseMediaNoteFile, markdownImageDestination }

const RICH_TEXT_LIMIT = 2000

const TEXT_BLOCK_TYPES = new Set([
  'paragraph',
  'heading_1',
  'heading_2',
  'heading_3',
  'bulleted_list_item',
  'numbered_list_item',
  'to_do',
  'quote',
  'callout',
  'code',
  'toggle'
])

export function normalizeTitle(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizeBody(value) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Hash of the title and body after the cleanup both sides share. */
export function wireHash(title, body) {
  const payload = `${normalizeTitle(title)}\n${normalizeBody(body)}`
  return createHash('sha256').update(payload).digest('hex')
}

function folderName(coursePath) {
  const text = String(coursePath || '')
    .replace(/\\/g, '/')
    .replace(/\/+$/, '')
  return text.split('/').pop() || ''
}

function fileLabel(relativePath) {
  const base = String(relativePath || '')
    .split(/[/\\]/)
    .pop()
  const name = String(base || '').replace(/\.[^.]+$/, '')
  return (
    name
      .replace(/^[\[\(]?\d+[\]\)]?[.\-_\s]+/g, '')
      .replace(/^(\d+[.\-_])+/g, '')
      .replace(/\s+/g, ' ')
      .trim() ||
    name ||
    'Archivo'
  )
}

/**
 * Where a note sits in the same tree as Por archivo:
 * course page, then the file or project page when that level exists.
 */
export const SOURCES_COURSE_KEY = 'course:__sources__'

export function notionPlace(finding, courseTitles = {}) {
  const anchor = (Array.isArray(finding?.anchors) ? finding.anchors : [])[0] || {}
  if (anchor.sourceId) {
    // Saved links sit under one "Fuentes" page, one page per link.
    return {
      courseTitle: 'Fuentes',
      fileTitle: String(anchor.sourceTitle || '').trim() || 'Enlace',
      courseKey: SOURCES_COURSE_KEY,
      fileKey: `file:${SOURCES_COURSE_KEY}::${anchor.sourceId}`,
      fileKind: 'source'
    }
  }
  const coursePath = anchor.coursePath || null
  const courseTitle = coursePath ? resolveCourseTitle(coursePath, courseTitles) : 'Sin curso'
  let fileTitle = null
  if (anchor.projectId) fileTitle = String(anchor.projectTitle || '').trim() || 'Proyecto'
  else if (anchor.lessonRelativePath) {
    fileTitle = String(anchor.lessonTitle || '').trim() || fileLabel(anchor.lessonRelativePath)
  } else if (coursePath) fileTitle = 'Del curso'
  if (fileTitle && fileTitle.trim().toLowerCase() === courseTitle.trim().toLowerCase()) {
    fileTitle = null
  }
  const courseKey = `course:${coursePath ? folderName(coursePath) : '__loose__'}`
  let fileKind = null
  if (fileTitle && anchor.projectId) fileKind = 'project'
  else if (fileTitle && anchor.lessonRelativePath) fileKind = 'lesson'
  else if (fileTitle) fileKind = 'course'
  const fileKey = fileTitle
    ? `file:${courseKey}::${anchor.projectId || anchor.lessonRelativePath || '__course__'}`
    : null
  return { courseTitle, fileTitle, courseKey, fileKey, fileKind }
}

/** Caption on the file page so another install can find the same page. */
export function filePageMarker(place) {
  if (!place?.fileKey) return ''
  const kind = place.fileKind || 'course'
  return `node:${place.fileKey}@${kind}`
}

function blockCaption(block) {
  const type = block?.type
  return plainRichText(block?.[type]?.caption).trim()
}

const FINDING_TIME = /@time:(.+)$/

/** Whole seconds plus milliseconds. Anything else is "no video moment". */
export function roundTimeSec(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null
  return Math.round(value * 1000) / 1000
}

/**
 * Caption on the note block. `@time:-` is an explicit empty moment.
 * A caption with no `@time:` is an older page that never recorded one.
 */
export function findingCaption(findingId, timeSec) {
  const id = String(findingId || '').trim()
  if (!id) return ''
  const time = roundTimeSec(timeSec)
  return time == null ? `finding:${id}@time:-` : `finding:${id}@time:${time}`
}

export function parseFindingCaption(caption) {
  const text = String(caption || '').trim()
  if (!text.startsWith('finding:')) return { findingId: '', timeSec: undefined }
  const raw = text.slice('finding:'.length).trim()
  const match = raw.match(FINDING_TIME)
  if (!match || match.index == null) return { findingId: raw, timeSec: undefined }
  const findingId = raw.slice(0, match.index)
  if (match[1] === '-') return { findingId, timeSec: null }
  const time = roundTimeSec(Number(match[1]))
  if (time == null) return { findingId, timeSec: undefined }
  return { findingId, timeSec: time }
}

/** Id carried on the note page itself. Nested pages cannot hold database properties. */
export function findingIdFromBlocks(blocks) {
  for (const block of blocks || []) {
    const parsed = parseFindingCaption(blockCaption(block))
    if (parsed.findingId) return parsed.findingId
  }
  return ''
}

/** Video moment on the note caption. `undefined` means the page never stored one. */
export function timeSecFromBlocks(blocks) {
  for (const block of blocks || []) {
    const parsed = parseFindingCaption(blockCaption(block))
    if (parsed.findingId) return parsed.timeSec
  }
  return undefined
}

function videoAnchorIndex(anchors) {
  const list = Array.isArray(anchors) ? anchors : []
  const lesson = list.findIndex((item) => item && !item.projectId && item.lessonRelativePath)
  if (lesson >= 0) return lesson
  return list.findIndex((item) => item && !item.projectId)
}

/** Moment synced for this note: the lesson anchor, otherwise the first anchor that is not a project. */
export function noteVideoTime(finding) {
  const anchors = finding?.anchors || []
  const index = videoAnchorIndex(anchors)
  if (index < 0) return null
  return roundTimeSec(anchors[index].timeSec)
}

/** Write a shared video moment onto the lesson anchor. `null` clears it. */
export function anchorsWithVideoTime(anchors, timeSec) {
  const list = (Array.isArray(anchors) ? anchors : []).map((item) => ({ ...item }))
  const time = roundTimeSec(timeSec)
  const index = videoAnchorIndex(list)
  if (index < 0) {
    if (time == null) return list
    list.push({
      coursePath: null,
      lessonRelativePath: null,
      lessonTitle: null,
      timeSec: time,
      projectId: null,
      projectTitle: null
    })
    return list
  }
  list[index] = { ...list[index], timeSec: time }
  return list
}

export function playlistIdFromBlocks(blocks) {
  for (const block of blocks || []) {
    const caption = blockCaption(block)
    if (caption.startsWith('playlist:')) return caption.slice('playlist:'.length).trim()
  }
  return ''
}

export function progressIdFromBlocks(blocks) {
  for (const block of blocks || []) {
    const caption = blockCaption(block)
    if (caption.startsWith('progress:')) return caption.slice('progress:'.length).trim()
  }
  return ''
}

/** Shared list fields. Position, size, and collapsed stay on this machine. */
export function playlistWire(playlist) {
  const rawWhys =
    playlist?.courseWhys && typeof playlist.courseWhys === 'object' ? playlist.courseWhys : {}
  const courseWhys = {}
  for (const key of Object.keys(rawWhys).sort()) courseWhys[key] = String(rawWhys[key] ?? '')
  const body = normalizeBody(
    JSON.stringify({
      why: String(playlist?.why || ''),
      coursePaths: Array.isArray(playlist?.coursePaths) ? playlist.coursePaths.map(String) : [],
      childIds: Array.isArray(playlist?.childIds) ? playlist.childIds.map(String) : [],
      courseWhys
    })
  )
  return { title: normalizeTitle(playlist?.title) || 'Nueva lista', body }
}

function lessonWire(lesson) {
  const wire = {
    completed: Boolean(lesson?.completed),
    durationSec: Math.max(0, Math.round(Number(lesson?.durationSec) || 0)),
    lastOpenedAt: Math.max(0, Math.round(Number(lesson?.lastOpenedAt) || 0))
  }
  if (lesson && Object.prototype.hasOwnProperty.call(lesson, 'positionSec')) {
    wire.positionSec = Math.max(0, Math.round(Number(lesson.positionSec) || 0))
  }
  return wire
}

function lessonShared(lesson) {
  return {
    completed: Boolean(lesson?.completed),
    durationSec: Math.max(0, Math.round(Number(lesson?.durationSec) || 0))
  }
}

/** Personal excitement, 0 when unset. This is not the catalog rating. */
export function clampExcitement(value) {
  const level = Math.round(Number(value) || 0)
  if (level < 1) return 0
  if (level > 5) return 5
  return level
}

function excitementOf(progress) {
  return {
    excitement: clampExcitement(progress?.excitement),
    excitementAt: Math.max(0, Math.round(Number(progress?.excitementAt) || 0))
  }
}

/** Two minutes. Pauses inside one session do not count as a new recent view. */
export const VIEW_SESSION_MS = 2 * 60 * 1000

export function viewSession(value) {
  const time = Math.max(0, Math.round(Number(value) || 0))
  if (!time) return 0
  return Math.floor(time / VIEW_SESSION_MS) * VIEW_SESSION_MS
}

function viewedAtOf(progress) {
  return Math.max(
    0,
    Math.round(Number(progress?.lastViewedAt) || Number(progress?.lastOpenedAt) || 0)
  )
}

function totalDurationOf(progress) {
  return Math.max(0, Math.round(Number(progress?.totalDurationSec) || 0))
}

/** Progress shared between copies. Playback position and the open timestamp stay on this machine. */
export function progressWire(progress) {
  const lessons = {}
  const source = progress?.lessons && typeof progress.lessons === 'object' ? progress.lessons : {}
  for (const key of Object.keys(source).sort()) {
    if (!key) continue
    lessons[key] = lessonShared(source[key])
  }
  const payload = {
    inProcess: Boolean(progress?.inProcess),
    lessons,
    lastLessonRelativePath: String(progress?.lastLessonRelativePath || ''),
    lastLessonTitle: String(progress?.lastLessonTitle || ''),
    lastViewedAt: viewedAtOf(progress)
  }
  const excitement = excitementOf(progress)
  if (excitement.excitement || excitement.excitementAt) {
    payload.excitement = excitement.excitement
    payload.excitementAt = excitement.excitementAt
  }
  // Length of the whole course, so pacing works on a computer that never opened it.
  // Only when known, so pages of courses never scanned keep their hash.
  const total = totalDurationOf(progress)
  if (total) payload.totalDurationSec = total
  const body = normalizeBody(JSON.stringify(payload))
  return { body }
}

export function progressFromBody(body) {
  try {
    const data = JSON.parse(String(body || ''))
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null
    const lessons = {}
    const source = data.lessons && typeof data.lessons === 'object' ? data.lessons : {}
    for (const key of Object.keys(source).sort()) {
      if (!key) continue
      lessons[key] = lessonWire(source[key])
    }
    const excitement = excitementOf(data)
    return {
      inProcess: Boolean(data.inProcess),
      lessons,
      lastLessonRelativePath: String(data.lastLessonRelativePath || ''),
      lastLessonTitle: String(data.lastLessonTitle || ''),
      lastPositionSec: Math.max(0, Math.round(Number(data.lastPositionSec) || 0)),
      lastOpenedAt: Math.max(0, Math.round(Number(data.lastOpenedAt) || 0)),
      lastViewedAt: viewedAtOf(data),
      excitement: excitement.excitement,
      excitementAt: excitement.excitementAt,
      totalDurationSec: totalDurationOf(data)
    }
  } catch {
    return null
  }
}

export function progressIsEmpty(progress) {
  const data = progress?.lessons ? progress : progressFromBody(progress?.body || progress)
  if (!data) return true
  if (data.inProcess) return false
  if (data.lastLessonRelativePath) return false
  if (data.lastViewedAt) return false
  if (clampExcitement(data.excitement) > 0) return false
  return !Object.values(data.lessons).some((lesson) => lesson.completed || lesson.positionSec > 0)
}

/** Completed lessons and the En curso flag, without the playback position. */
export function progressTrackKey(progress) {
  const data = progress?.lessons
    ? progressWire(progress) && progressFromBody(progressWire(progress).body)
    : progressFromBody(progress)
  if (!data) return ''
  const done = Object.entries(data.lessons)
    .filter(([, lesson]) => lesson.completed)
    .map(([name]) => name)
    .sort()
    .join('\n')
  return `${data.inProcess ? 1 : 0}\n${data.lastLessonRelativePath}\n${done}`
}

/** Completion, En curso, last lesson, and the 2-minute view session. Exact view time is not part of the ack. */
export function progressSyncKey(progress) {
  const data = progress?.lessons ? progress : progressFromBody(progress?.body || progress)
  if (!data) return ''
  const total = totalDurationOf(data)
  const base = `${progressTrackKey(data)}\n${viewSession(viewedAtOf(data))}${total ? `\nT${total}` : ''}`
  const excitement = excitementOf(data)
  if (!excitement.excitement && !excitement.excitementAt) return base
  return `${base}\n${excitement.excitement}`
}

export function progressSyncHash(courseId, progress) {
  return wireHash(String(courseId || ''), progressSyncKey(progress))
}

/**
 * Keep a lesson completed if either copy finished it.
 * The last-watched lesson is the one opened later.
 * `inProcess` stays on the local side so a flag conflict can be chosen afterwards.
 */
export function mergeCourseProgress(local, remote) {
  const left = local?.lessons ? local : progressFromBody(local)
  const right = remote?.lessons ? remote : progressFromBody(remote)
  if (!left || !right) return null
  const lessons = { ...left.lessons }
  for (const [key, remoteLesson] of Object.entries(right.lessons)) {
    const current = lessons[key]
    if (!current) {
      lessons[key] = remoteLesson
      continue
    }
    const completed = Boolean(current.completed || remoteLesson.completed)
    const durationSec = Math.max(current.durationSec || 0, remoteLesson.durationSec || 0)
    lessons[key] = {
      completed,
      durationSec,
      lastOpenedAt: Math.max(current.lastOpenedAt || 0, remoteLesson.lastOpenedAt || 0),
      positionSec:
        completed && durationSec
          ? durationSec
          : current.positionSec || remoteLesson.positionSec || 0
    }
  }
  const last = viewedAtOf(right) >= viewedAtOf(left) ? right : left
  const excitement = excitementOf(
    (right.excitementAt || 0) >= (left.excitementAt || 0) ? right : left
  )
  return {
    inProcess: Boolean(left.inProcess),
    lessons,
    lastLessonRelativePath: last.lastLessonRelativePath,
    lastLessonTitle: last.lastLessonTitle,
    lastPositionSec: last.lastPositionSec,
    lastOpenedAt: Math.max(left.lastOpenedAt || 0, right.lastOpenedAt || 0),
    lastViewedAt: Math.max(viewedAtOf(left), viewedAtOf(right)),
    excitement: excitement.excitement,
    excitementAt: Math.max(left.excitementAt || 0, right.excitementAt || 0),
    totalDurationSec: Math.max(totalDurationOf(left), totalDurationOf(right))
  }
}

function sortedStrings(values) {
  const out = []
  const seen = new Set()
  for (const value of values || []) {
    const text = String(value || '').trim()
    if (!text || seen.has(text)) continue
    seen.add(text)
    out.push(text)
  }
  return out
}

/** Anchors shared with Notion. Every place stays, not only the first one. */
export function noteAnchorsWire(anchors) {
  return (Array.isArray(anchors) ? anchors : []).map((anchor) => {
    const wire = {
      coursePath: anchor?.coursePath || null,
      lessonRelativePath: anchor?.lessonRelativePath || null,
      lessonTitle: anchor?.lessonTitle || null,
      timeSec: roundTimeSec(anchor?.timeSec),
      projectId: anchor?.projectId || null,
      projectTitle: anchor?.projectTitle || null
    }
    // Only saved-link anchors carry these, so older notes keep the same synced text.
    if (anchor?.sourceId) {
      wire.sourceId = String(anchor.sourceId)
      wire.sourceTitle = anchor.sourceTitle || null
    }
    return wire
  })
}

export function anchorsToText(anchors) {
  return JSON.stringify(noteAnchorsWire(anchors))
}

export function anchorsFromText(text) {
  try {
    const data = JSON.parse(String(text || ''))
    if (!Array.isArray(data)) return []
    return noteAnchorsWire(data)
  } catch {
    return []
  }
}

export function topicIdsToText(ids) {
  return sortedStrings(ids).join('\n')
}

export function topicIdsFromText(text) {
  return sortedStrings(String(text || '').split('\n'))
}

const UNTITLED_NOTE = /^sin t[ií]tulo$/i

/**
 * Title used for the sync hash.
 * A typed name stays. An empty name, "new note", "Sin título", or a Notion
 * duplicate suffix of the body's own words all count as the same untitled note.
 * Deleting a course was rewriting those names and flagging the note as a conflict.
 */
export function canonicalNoteTitle(title, body) {
  const derived = normalizeTitle(plainNoteText(body))
  const raw = normalizeTitle(title)
  const stripped = raw.replace(/ \(\d+\)$/, '')
  const placeholder = !stripped || isDefaultNoteTitle(stripped) || UNTITLED_NOTE.test(stripped)
  if (placeholder || (derived && stripped === derived)) return derived
  return raw
}

/** Text for one side of a conflict. The name is omitted when it only repeats the body. */
export function noteConflictText(title, body) {
  const text = normalizeBody(body)
  const name = normalizeTitle(title)
  if (!name || canonicalNoteTitle(name, text) === canonicalNoteTitle('', text)) return text
  return [name, text].filter(Boolean).join('\n\n')
}

/** Note fields that participate in the sync hash. */
export function noteWire(finding) {
  return {
    title: canonicalNoteTitle(finding?.title, finding?.body),
    body: normalizeBody(finding?.body),
    color: String(finding?.color || '').trim(),
    anchors: noteAnchorsWire(finding?.anchors),
    topicIds: sortedStrings(finding?.topicIds)
  }
}

export function noteWireHash(finding) {
  const wire = noteWire(finding)
  return wireHash(
    wire.title,
    JSON.stringify({
      body: wire.body,
      color: wire.color,
      anchors: wire.anchors,
      topicIds: wire.topicIds
    })
  )
}

/** Topic title is the page title. Summary and aliases ride in the body. */
export function topicWire(topic) {
  const aliases = sortedStrings(topic?.aliases).sort((a, b) => a.localeCompare(b))
  const body = normalizeBody(
    JSON.stringify({
      summary: String(topic?.summary || ''),
      aliases
    })
  )
  return { title: normalizeTitle(topic?.title) || 'Tema', body }
}

export function topicFromBody(body) {
  try {
    const data = JSON.parse(String(body || ''))
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null
    return {
      summary: String(data.summary || ''),
      aliases: sortedStrings(data.aliases)
    }
  } catch {
    return null
  }
}

const PROJECT_STATUSES = new Set(['todo', 'in_progress', 'paused', 'done'])

/**
 * Project brief and status. A folder inside the projects root travels as its relative path
 * (each computer resolves it under its own root); an absolute folder stays on this machine.
 * The key is left out when empty so projects without one keep their old hash.
 */
export function projectWire(project) {
  const status = PROJECT_STATUSES.has(project?.status) ? project.status : 'todo'
  const folder = String(project?.linkedFolderRelative || '')
  const body = normalizeBody(
    JSON.stringify({
      notes: String(project?.notes || ''),
      sectionId: String(project?.sectionId || ''),
      fileRelativePath: String(project?.fileRelativePath || ''),
      ...(folder ? { linkedFolderRelative: folder } : {}),
      status
    })
  )
  return { title: normalizeTitle(project?.title) || 'Proyecto', body, status }
}

/** Topic ids in a fixed order, so the same set always hashes the same. */
function sourceTopicIds(values) {
  return sortedStrings(values).sort()
}

export const SOURCE_STATUSES_WIRE = new Set(['inbox', 'kept', 'archived'])

/**
 * A saved link (Fuentes). Title is the page title, status the Status select and the
 * URL its own column. The rest rides in the body. Per-computer fields (playback
 * position, cached thumbnail, captures) are not part of it.
 */
export function sourceWire(source) {
  const status = SOURCE_STATUSES_WIRE.has(source?.status) ? source.status : 'inbox'
  const body = normalizeBody(
    JSON.stringify({
      url: String(source?.url || ''),
      kind: String(source?.kind || 'other'),
      author: String(source?.author || ''),
      siteName: String(source?.siteName || ''),
      publishedAt: String(source?.publishedAt || ''),
      startSec: typeof source?.startSec === 'number' ? source.startSec : null,
      topicIds: sourceTopicIds(source?.topicIds),
      status
    })
  )
  return {
    title: normalizeTitle(source?.title) || 'Enlace',
    body,
    status,
    url: String(source?.url || '')
  }
}

export function sourceFromBody(body) {
  try {
    const data = JSON.parse(String(body || ''))
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null
    return {
      url: String(data.url || ''),
      kind: String(data.kind || 'other'),
      author: String(data.author || ''),
      siteName: String(data.siteName || ''),
      publishedAt: String(data.publishedAt || ''),
      startSec: typeof data.startSec === 'number' ? data.startSec : null,
      topicIds: sourceTopicIds(data.topicIds),
      status: SOURCE_STATUSES_WIRE.has(data.status) ? data.status : 'inbox'
    }
  } catch {
    return null
  }
}

/**
 * What a Notion row says about a link. The Status and URL columns win over the body,
 * so editing them in Notion's table view is enough.
 */
export function sourceFromRow(remote) {
  const parsed = sourceFromBody(remote?.body)
  const url = String(remote?.url || '').trim()
  const status = SOURCE_STATUSES_WIRE.has(remote?.status) ? remote.status : null
  if (!parsed && !url) return null
  return {
    ...(parsed || {
      kind: 'other',
      author: '',
      siteName: '',
      publishedAt: '',
      startSec: null,
      topicIds: [],
      status: 'inbox'
    }),
    title: normalizeTitle(remote?.title) || 'Enlace',
    url: url || parsed?.url || '',
    status: status || parsed?.status || 'inbox',
    topicIds:
      Array.isArray(remote?.topicIds) && remote.topicIds.length
        ? sourceTopicIds(remote.topicIds)
        : parsed?.topicIds || []
  }
}

/** Hash input for a link, the same whether it comes from the app or from a Notion row. */
export function sourceWireHash(hashFn, source) {
  const wire = sourceWire(source)
  return hashFn(wire.title, wire.body)
}

export const COLLECTIONS_COURSE_KEY = 'course:__collections__'

/**
 * A collection of links (Fuentes). Title is the page title; layout, description, cover and
 * the ordered items with their captions ride in the body. Order is part of the collection.
 */
export function collectionWire(collection) {
  const items = (Array.isArray(collection?.items) ? collection.items : [])
    .filter((item) => item?.sourceId)
    .map((item) => ({ sourceId: String(item.sourceId), note: String(item.note || '') }))
  const body = normalizeBody(
    JSON.stringify({
      description: String(collection?.description || ''),
      layout: collection?.layout === 'board' ? 'board' : 'list',
      cover: collection?.cover ? String(collection.cover) : null,
      items,
      // A smart collection's rule; its pinned items are `items`.
      ...(collection?.smart ? { smart: collection.smart } : {})
    })
  )
  return { title: normalizeTitle(collection?.title) || 'Colección', body }
}

export function collectionFromBody(body) {
  try {
    const data = JSON.parse(String(body || ''))
    if (!data || typeof data !== 'object' || !Array.isArray(data.items)) return null
    return {
      description: String(data.description || ''),
      layout: data.layout === 'board' ? 'board' : 'list',
      cover: data.cover ? String(data.cover) : null,
      smart: data.smart && typeof data.smart === 'object' ? data.smart : null,
      items: data.items
        .filter((item) => item && item.sourceId)
        .map((item) => ({ sourceId: String(item.sourceId), note: String(item.note || '') }))
    }
  } catch {
    return null
  }
}

export function projectFromBody(body) {
  try {
    const data = JSON.parse(String(body || ''))
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null
    const status = PROJECT_STATUSES.has(data.status) ? data.status : 'todo'
    return {
      notes: String(data.notes || ''),
      sectionId: String(data.sectionId || ''),
      fileRelativePath: String(data.fileRelativePath || ''),
      linkedFolderRelative: String(data.linkedFolderRelative || ''),
      status
    }
  } catch {
    return null
  }
}

export const PLAYLIST_INTENT_ID = 'playlist-intent'

/** One board-level goal. Canvas layout is not part of this payload. */
export function intentWire(intent) {
  const interests = []
  const seen = new Set()
  for (const item of Array.isArray(intent?.interests) ? intent.interests : []) {
    const text = String(item || '').trim()
    const key = text.toLowerCase()
    if (text.length < 2 || seen.has(key)) continue
    seen.add(key)
    interests.push(text)
    if (interests.length >= 8) break
  }
  const body = normalizeBody(
    JSON.stringify({
      goal: String(intent?.goal || '').trim(),
      interests
    })
  )
  return { title: 'Intención', body }
}

export function intentFromBody(body) {
  try {
    const data = JSON.parse(String(body || ''))
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null
    return intentWire(data)
  } catch {
    return null
  }
}

export function playlistFromBody(body) {
  try {
    const data = JSON.parse(String(body || ''))
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null
    return {
      why: String(data.why || ''),
      coursePaths: Array.isArray(data.coursePaths) ? data.coursePaths.map(String) : [],
      childIds: Array.isArray(data.childIds) ? data.childIds.map(String) : [],
      courseWhys:
        data.courseWhys && typeof data.courseWhys === 'object' && !Array.isArray(data.courseWhys)
          ? data.courseWhys
          : {}
    }
  } catch {
    return null
  }
}

export function markerFromBlocks(blocks) {
  for (const block of blocks || []) {
    const caption = blockCaption(block)
    if (caption.startsWith('node:')) return caption
  }
  return ''
}

export function fileKeyFromMarker(marker) {
  const raw = String(marker || '').replace(/^node:/, '')
  const fileKey = raw.replace(/@(lesson|project|course)$/, '')
  return fileKey.startsWith('file:') ? fileKey : ''
}

/**
 * Rebuild the sidebar anchor from the course row and the file page.
 * A file page that was never stamped falls back to its title.
 */
export function anchorFromNotion({
  courseMarker,
  fileMarker,
  fileTitle,
  filePageId,
  timeSec
} = {}) {
  const courseKey = String(courseMarker || '').replace(/^node:/, '')
  const folder = courseKey.startsWith('course:') ? courseKey.slice('course:'.length) : ''
  const coursePath = folder && folder !== '__loose__' ? folder : null
  const anchor = {
    coursePath,
    lessonRelativePath: null,
    lessonTitle: null,
    projectId: null,
    projectTitle: null
  }
  const finish = (next) => {
    if (!next.projectId && timeSec !== undefined) next.timeSec = roundTimeSec(timeSec)
    return next
  }
  const raw = String(fileMarker || '').replace(/^node:/, '')
  const kindMatch = raw.match(/@(lesson|project|course|source)$/)
  const kind = kindMatch ? kindMatch[1] : ''
  const fileKey = kind ? raw.slice(0, -(kind.length + 1)) : raw
  const prefix = `file:${courseKey}::`
  const rest = fileKey.startsWith(prefix) ? fileKey.slice(prefix.length) : ''
  if (kind === 'source' || courseKey === SOURCES_COURSE_KEY) {
    const sourceId = rest || ''
    if (sourceId) {
      return {
        coursePath: null,
        lessonRelativePath: null,
        lessonTitle: null,
        timeSec: timeSec === undefined ? null : roundTimeSec(timeSec),
        projectId: null,
        projectTitle: null,
        sourceId,
        sourceTitle: fileTitle || null
      }
    }
  }
  if (kind === 'course' || rest === '__course__') return finish(anchor)
  if (kind === 'project' || (!kind && rest && !/[./\\]/.test(rest))) {
    anchor.projectId = rest
    anchor.projectTitle = fileTitle || null
    return finish(anchor)
  }
  if (rest) {
    anchor.lessonRelativePath = rest
    anchor.lessonTitle = fileTitle || null
    return finish(anchor)
  }
  if (filePageId) {
    anchor.lessonRelativePath = `notion-page:${filePageId}`
    anchor.lessonTitle = fileTitle || null
  }
  return finish(anchor)
}

function formatNotionId(hex) {
  const value = String(hex || '')
    .replace(/-/g, '')
    .toLowerCase()
  if (!/^[0-9a-f]{32}$/.test(value)) return ''
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`
}

function collectNotionIds(text, ignored) {
  const found = []
  const push = (hex) => {
    const id = formatNotionId(hex)
    if (!id || id.replace(/-/g, '') === ignored || found.includes(id)) return
    found.push(id)
  }
  for (const match of String(text || '').matchAll(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi
  )) {
    push(match[0])
  }
  for (const match of String(text || '').matchAll(/[0-9a-f]{32}/gi)) push(match[0])
  return found
}

/** Path id first. The `?v=` value is a view, not a database. */
export function databaseIdCandidates(input) {
  const text = String(input || '').trim()
  if (!text) return []
  const ignored = (text.match(/[?#&]v=([0-9a-f]{32})\b/i) || [])[1]?.toLowerCase() || ''
  const path = text.split(/[?#]/)[0]
  const ids = collectNotionIds(path, ignored)
  for (const id of collectNotionIds(text, ignored)) {
    if (!ids.includes(id)) ids.push(id)
  }
  return ids
}

export function normalizeDatabaseId(input) {
  return databaseIdCandidates(input)[0] || ''
}

export function chunkRichText(text) {
  const value = String(text || '')
  if (!value) return []
  const parts = []
  for (let index = 0; index < value.length; index += RICH_TEXT_LIMIT) {
    parts.push({ type: 'text', text: { content: value.slice(index, index + RICH_TEXT_LIMIT) } })
  }
  return parts
}

export function plainRichText(items) {
  return (items || []).map((item) => item.plain_text ?? item.text?.content ?? '').join('')
}

function captionRichText(value) {
  const text = String(value || '').trim()
  if (!text) return undefined
  return [{ type: 'text', text: { content: text } }]
}

const NESTED_LIST_HEADING = 'Listas anidadas'

function richBlock(type, content, link) {
  const rich = chunkRichText(content)
  if (link && rich[0]?.text)
    rich[0] = { type: 'text', text: { content: rich[0].text.content, link: { url: link } } }
  return {
    object: 'block',
    type,
    [type]: { rich_text: rich }
  }
}

function playlistChildUrl(id) {
  return `https://www.notion.so/p/${encodeURIComponent(id)}`
}

function linkedPlaylistId(items) {
  for (const item of items || []) {
    const url = item?.text?.link?.url || item?.href || ''
    const match = /\/p\/([^/?#]+)/.exec(String(url))
    if (!match) continue
    try {
      return decodeURIComponent(match[1])
    } catch {
      return match[1]
    }
  }
  return ''
}

function playlistCodeText(blocks) {
  for (const block of blocks || []) {
    if (blockCaption(block).startsWith('playlist:')) {
      return plainRichText(block[block.type]?.rich_text).replace(/\u200b/g, '')
    }
  }
  return ''
}

/**
 * A list page Notion can read: the reason, one bullet per course, then nested lists.
 * The code block only carries the id. Older pages keep the whole list as JSON in that block.
 */
export function playlistBlocks(body, playlistId, childTitles = {}) {
  const data = playlistFromBody(body) || {
    why: '',
    coursePaths: [],
    childIds: [],
    courseWhys: {}
  }
  const id = String(playlistId || '').trim()
  const blocks = []
  if (id) {
    const caption = captionRichText(`playlist:${id}`)
    blocks.push({
      object: 'block',
      type: 'code',
      code: {
        language: 'plain text',
        rich_text: chunkRichText(' '),
        ...(caption ? { caption } : {})
      }
    })
  }
  if (data.why) blocks.push(richBlock('paragraph', data.why))
  for (const coursePath of data.coursePaths) {
    const note = String(data.courseWhys?.[coursePath] || '').trim()
    blocks.push(richBlock('bulleted_list_item', note ? `${coursePath}\n${note}` : coursePath))
  }
  if (data.childIds.length) {
    blocks.push(richBlock('heading_3', NESTED_LIST_HEADING))
    for (const childId of data.childIds) {
      const title = String(childTitles?.[childId] || '').trim() || 'Lista'
      blocks.push(richBlock('bulleted_list_item', title, playlistChildUrl(childId)))
    }
  }
  return blocks
}

/** True when the page still stores the list as JSON instead of list blocks. */
export function playlistIsLegacy(blocks) {
  if (!playlistFromBody(playlistCodeText(blocks))) return false
  return !(blocks || []).some(
    (block) => block?.type === 'bulleted_list_item' || block?.type === 'numbered_list_item'
  )
}

/** Canonical list payload from Notion blocks, including a JSON page from an older sync. */
export function playlistBodyFromBlocks(blocks) {
  if (playlistIsLegacy(blocks)) return playlistWire(playlistFromBody(playlistCodeText(blocks))).body
  let why = ''
  const coursePaths = []
  const courseWhys = {}
  const childIds = []
  let inChildren = false
  for (const block of blocks || []) {
    const type = block?.type
    const rich = block?.[type]?.rich_text
    const text = plainRichText(rich)
      .replace(/\u200b/g, '')
      .trim()
    if (type === 'heading_1' || type === 'heading_2' || type === 'heading_3') {
      if (text === NESTED_LIST_HEADING) inChildren = true
      continue
    }
    if (type === 'paragraph') {
      if (text) why = why ? `${why}\n${text}` : text
      continue
    }
    if (type !== 'bulleted_list_item' && type !== 'numbered_list_item') continue
    if (inChildren) {
      const childId = linkedPlaylistId(rich)
      if (childId) childIds.push(childId)
      continue
    }
    const newline = text.indexOf('\n')
    const coursePath = (newline === -1 ? text : text.slice(0, newline)).trim()
    const note = newline === -1 ? '' : text.slice(newline + 1).trim()
    if (!coursePath) continue
    coursePaths.push(coursePath)
    if (note) courseWhys[coursePath] = note
  }
  return playlistWire({ why, coursePaths, childIds, courseWhys }).body
}

/** One markdown code block so a note is a single Notion write. The caption keeps the id and video moment. */
export function bodyToBlocks(body, findingId = null, kind = 'finding', timeSec = undefined) {
  const text = normalizeBody(body)
  const id = String(findingId || '').trim()
  if (!text && !id) return []
  const prefix = kind === 'playlist' ? 'playlist' : kind === 'progress' ? 'progress' : 'finding'
  const captionText =
    id && kind === 'finding' && timeSec !== undefined
      ? findingCaption(id, timeSec)
      : id
        ? `${prefix}:${id}`
        : ''
  const caption = captionRichText(captionText)
  return [
    {
      object: 'block',
      type: 'code',
      code: {
        language: 'markdown',
        rich_text: chunkRichText(text || ' '),
        ...(caption ? { caption } : {})
      }
    }
  ]
}

/** Marker block for a file page. It is not note text. */
export function markerBlocks(marker) {
  const caption = captionRichText(marker)
  if (!caption) return []
  return [
    {
      object: 'block',
      type: 'code',
      code: {
        language: 'plain text',
        rich_text: chunkRichText(String(marker)),
        caption
      }
    }
  ]
}

const ASSET_NAME = /^[a-z0-9-]+\.[a-z0-9]+$/i

function addAssetName(names, raw) {
  let text = String(raw || '').trim()
  try {
    text = decodeURIComponent(text)
  } catch {
    // The markdown already has the raw name.
  }
  const base = text.split(/[/\\]/).pop()
  if (!base || !ASSET_NAME.test(base) || names.includes(base)) return
  names.push(base)
}

/** Basenames a note's markdown points at, including an Excalidraw scene file. */
export function noteAssetNames(body) {
  const names = []
  const text = String(body || '')
  for (const match of text.matchAll(/!\[([^\]]*)\]\(([^)\n]*)\)/g)) {
    const file = courseMediaNoteFile(match[2])
    if (file) addAssetName(names, file)
    const drawing = /^excalidraw:([a-z0-9-]+)$/i.exec(String(match[1] || '').trim())
    if (drawing) addAssetName(names, `${drawing[1]}.excalidraw`)
  }
  return names
}

export function fileNameFromCaption(caption) {
  const text = String(caption || '').trim()
  if (!text.startsWith('file:')) return ''
  const name = text.slice('file:'.length).trim()
  return ASSET_NAME.test(name) ? name : ''
}

/** Image and file blocks carried next to a note. The caption is the local basename. */
export function noteAssetsFromBlocks(blocks) {
  const assets = []
  for (const block of blocks || []) {
    const type = block?.type
    if (type !== 'image' && type !== 'file') continue
    const name = fileNameFromCaption(plainRichText(block[type]?.caption))
    if (!name || assets.some((item) => item.name === name)) continue
    const hosted = block[type]?.file || block[type]?.external || {}
    assets.push({
      name,
      url: typeof hosted.url === 'string' ? hosted.url : '',
      blockId: block.id || ''
    })
  }
  return assets
}

export function blocksToBody(blocks) {
  const parts = []
  for (const block of blocks || []) {
    const type = block?.type
    if (!TEXT_BLOCK_TYPES.has(type)) continue
    const caption = blockCaption(block)
    if (caption.startsWith('node:') || caption.startsWith('file:')) continue
    const text = plainRichText(block[type]?.rich_text).replace(/\u200b/g, '')
    if (text) parts.push(text)
  }
  return normalizeBody(parts.join('\n'))
}

/**
 * What one reconcile should do.
 * `create` writes a new page. `push` and `pull` copy the side that moved.
 * `relink` repairs the cursor when the texts already match.
 * `conflict` waits until someone chooses a side.
 * A page that already exists in Notion and has no cursor here is pulled:
 * another library connected to the same database adopts that copy.
 */
export function decideSync({ hasRemote, localHash, remoteHash, ackedHash }) {
  if (!hasRemote) return 'create'
  if (localHash && localHash === remoteHash) return 'relink'
  if (!ackedHash) return 'pull'
  const localChanged = localHash !== ackedHash
  const remoteChanged = remoteHash !== ackedHash
  if (localChanged && remoteChanged) return 'conflict'
  if (localChanged) return 'push'
  if (remoteChanged) return 'pull'
  return 'relink'
}

/**
 * A synced page that is now gone from Notion (another computer deleted it).
 * `remove` drops the local copy when nothing changed here since the last sync.
 * A local edit since then wins, so the page is written again (`create`).
 */
export function decideRemoteGone({ localHash, ackedHash }) {
  return ackedHash && localHash === ackedHash ? 'remove' : 'create'
}

/** A local delete whose page also changed waits. An untouched page is archived. */
export function decideDelete({ hasRemote, remoteHash, ackedHash }) {
  if (!hasRemote) return 'drop'
  if (ackedHash && remoteHash === ackedHash) return 'archive'
  return 'conflict'
}

export function notionErrorMessage({ status, code, message } = {}) {
  if (status === 401 || code === 'unauthorized') return 'El token de Notion no es válido'
  if (status === 403) return 'La integración no tiene acceso a esa base de Notion'
  if (status === 404 || code === 'object_not_found') {
    return 'Notion no encuentra esa base. Ábrela, elige ··· → Conexiones y añade la integración.'
  }
  if (status === 429) return 'Notion está limitando las peticiones. Se reintenta solo.'
  if (status === 409 || code === 'conflict_error') {
    return 'Notion estaba guardando esa página al mismo tiempo.'
  }
  if (/archived ancestor/i.test(message || '')) {
    return 'Esa página está dentro de un curso archivado en Notion. La nota se copia a la base.'
  }
  if (/not supported for the File Upload API/i.test(message || '')) {
    return 'Notion no acepta ese tipo de archivo. Los dibujos se envían como JSON para que la otra copia los pueda abrir.'
  }
  return message || 'No se pudo hablar con Notion'
}

/**
 * Which note files to send, and under which filename.
 * Notion rejects `.excalidraw`, so the scene is uploaded as JSON.
 * The other copy writes those bytes back to `{id}.excalidraw` and opens them as a drawing.
 * The PNG preview is uploaded beside it.
 */
export function notionAssetsToUpload(names) {
  const list = Array.isArray(names) ? names : []
  const plans = []
  for (const name of list) {
    if (String(name).toLowerCase().endsWith('.excalidraw')) {
      const base = String(name).slice(0, -'.excalidraw'.length)
      plans.push({ name, filename: `${base}.json`, contentType: 'application/json' })
      continue
    }
    plans.push({ name, filename: name, contentType: '' })
  }
  return plans
}

export function isRetryableNotionError(error) {
  const status = error?.status
  if (status === 409 || error?.code === 'conflict_error') return true
  if (status === 429 || status === 0 || (typeof status === 'number' && status >= 500)) return true
  return false
}
