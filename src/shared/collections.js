/**
 * Collections of saved links (Fuentes, Phase 4). Kept apart from course playlists: a
 * collection only ever holds source ids, and lives in `store.sourceCollections`.
 */

export const COLLECTION_LAYOUTS = ['list', 'board']
const MAX_ITEMS = 2000
const MAX_CAPTION = 240

function cleanText(value, max) {
  const text = String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/** Stored shape. `existing` supplies what the patch leaves out; items keep their order. */
export function normalizeCollection(input = {}, existing = null) {
  const base = existing || {}
  const pick = (key) => (input[key] !== undefined ? input[key] : base[key])
  const now = Date.now()
  const seen = new Set()
  const items = []
  for (const item of Array.isArray(pick('items')) ? pick('items') : []) {
    const sourceId = String(item?.sourceId || '')
    if (!sourceId || seen.has(sourceId)) continue
    seen.add(sourceId)
    items.push({
      sourceId,
      note: cleanText(item.note, MAX_CAPTION),
      addedAt: Number(item.addedAt) || now
    })
    if (items.length >= MAX_ITEMS) break
  }
  const cover = pick('cover')
  return {
    id: String(pick('id') || ''),
    title: cleanText(pick('title'), 160) || 'Colección',
    description: cleanText(pick('description'), 600),
    layout: COLLECTION_LAYOUTS.includes(pick('layout')) ? pick('layout') : 'list',
    cover: cover && seen.has(String(cover)) ? String(cover) : null,
    items,
    smart: normalizeSmartRule(pick('smart')),
    notion: pick('notion') ?? null,
    createdAt: Number(base.createdAt || input.createdAt) || now,
    updatedAt: now
  }
}

/** Add sources at the end, skipping ones already in. Returns the new item list. */
export function addCollectionItems(items, sourceIds, now = Date.now()) {
  const list = Array.isArray(items) ? [...items] : []
  const inside = new Set(list.map((item) => item.sourceId))
  for (const id of sourceIds || []) {
    const sourceId = String(id || '')
    if (!sourceId || inside.has(sourceId)) continue
    inside.add(sourceId)
    list.push({ sourceId, note: '', addedAt: now })
  }
  return list
}

/** Move one item to a new position. Out-of-range positions clamp to the ends. */
export function moveCollectionItem(items, sourceId, toIndex) {
  const list = Array.isArray(items) ? [...items] : []
  const from = list.findIndex((item) => item.sourceId === sourceId)
  if (from < 0) return list
  const [item] = list.splice(from, 1)
  const to = Math.max(0, Math.min(list.length, Number(toIndex) || 0))
  list.splice(to, 0, item)
  return list
}

/** Collection items joined to their links, in order. Items whose link is gone are skipped. */
export function collectionEntries(collection, sources) {
  const byId = new Map((sources || []).map((source) => [source.id, source]))
  return resolvedItems(collection, sources)
    .map((item) => ({ ...item, source: byId.get(item.sourceId) || null }))
    .filter((entry) => entry.source)
}

/** Seconds of video in a collection, when every video's length is known; null otherwise. */
export function collectionDuration(entries) {
  const videos = (entries || []).filter((entry) => entry.source.kind === 'youtube')
  if (!videos.length || videos.some((entry) => !entry.source.durationSec)) return null
  return videos.reduce((sum, entry) => sum + entry.source.durationSec, 0)
}

/**
 * The next YouTube item to play: the first one not watched to the end, after `afterId`
 * when given. A video counts as watched once its saved position is within 30 s of the end.
 */
export function nextToPlay(entries, afterId = null) {
  const videos = (entries || []).filter((entry) => entry.source.kind === 'youtube')
  const start = afterId ? videos.findIndex((entry) => entry.sourceId === afterId) + 1 : 0
  const watched = (source) =>
    source.durationSec && (source.lastPositionSec || 0) >= source.durationSec - 30
  return (
    videos.slice(start).find((entry) => !watched(entry.source)) ||
    (afterId ? videos[start] || null : null)
  )
}

// ---------------------------------------------------------------------------
// Smart builder (Phase 5): local similarity over links, no model and no network.

const SITE_WORDS =
  /\b(wikipedia|youtube|instagram|reels?|video|videos|official|oficial|tiktok|on|en)\b/gi

/**
 * The text a link is compared by: title (twice), author, topic names, short notes it has in
 * collections, and the first lines of its notes. Site names are left out, or every Wikipedia
 * page would look alike.
 */
export function sourceDocument(
  source,
  { topicTitles = new Map(), notes = [], captions = [] } = {}
) {
  const clean = (value) =>
    String(value ?? '')
      .replace(SITE_WORDS, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  const noteLines = (notes || [])
    .map((note) =>
      String(note?.body || '')
        .split('\n')
        .slice(0, 3)
        .join(' ')
    )
    .join(' ')
  return [
    clean(source?.title),
    clean(source?.title),
    clean(source?.author),
    ...(source?.topicIds || []).map((id) => topicTitles.get(id) || ''),
    ...(captions || []),
    clean(noteLines).slice(0, 2000)
  ]
    .filter(Boolean)
    .join('\n')
}

/** What every link is compared by, built once for a whole library. */
export function sourceDocuments(sources, { topics = [], notes = [], collections = [] } = {}) {
  const topicTitles = new Map((topics || []).map((topic) => [topic.id, topic.title]))
  const notesBySource = new Map()
  for (const note of notes || []) {
    for (const anchor of note.anchors || []) {
      if (!anchor.sourceId) continue
      if (!notesBySource.has(anchor.sourceId)) notesBySource.set(anchor.sourceId, [])
      notesBySource.get(anchor.sourceId).push(note)
    }
  }
  const captionsBySource = new Map()
  for (const collection of collections || []) {
    for (const item of collection.items || []) {
      if (!item.note) continue
      if (!captionsBySource.has(item.sourceId)) captionsBySource.set(item.sourceId, [])
      captionsBySource.get(item.sourceId).push(item.note)
    }
  }
  return new Map(
    (sources || []).map((source) => [
      source.id,
      sourceDocument(source, {
        topicTitles,
        notes: notesBySource.get(source.id),
        captions: captionsBySource.get(source.id)
      })
    ])
  )
}

/** Links in no collection yet. */
export function unfiledSources(sources, collections) {
  const filed = new Set()
  for (const collection of collections || []) {
    if (collection.smart) continue
    for (const item of collection.items || []) filed.add(item.sourceId)
  }
  return (sources || []).filter((source) => !filed.has(source.id) && source.status !== 'archived')
}

// ---------------------------------------------------------------------------
// Smart collections: a saved rule instead of a hand-made list.

export const SMART_KINDS = ['youtube', 'instagram', 'article', 'other']

export function normalizeSmartRule(rule) {
  if (!rule || typeof rule !== 'object') return null
  const kinds = (Array.isArray(rule.kinds) ? rule.kinds : []).filter((kind) =>
    SMART_KINDS.includes(kind)
  )
  const topicIds = [...new Set((Array.isArray(rule.topicIds) ? rule.topicIds : []).filter(Boolean))]
  const status = ['inbox', 'kept', 'archived'].includes(rule.status) ? rule.status : ''
  const days = Number(rule.addedWithinDays)
  const text = String(rule.text || '')
    .trim()
    .slice(0, 120)
  return {
    topicIds,
    kinds,
    status,
    addedWithinDays: Number.isFinite(days) && days > 0 ? Math.round(days) : null,
    text
  }
}

/** Does this link meet the rule? Every part that is set must match. */
export function matchesSmartRule(source, rule, now = Date.now()) {
  const r = normalizeSmartRule(rule)
  if (!r) return false
  if (r.kinds.length && !r.kinds.includes(source.kind)) return false
  if (r.topicIds.length && !r.topicIds.some((id) => (source.topicIds || []).includes(id)))
    return false
  if (r.status && source.status !== r.status) return false
  if (r.addedWithinDays && now - (source.addedAt || 0) > r.addedWithinDays * 86_400_000)
    return false
  if (r.text) {
    const q = r.text.toLowerCase()
    const hay = [source.title, source.author, source.siteName, source.url]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    if (!hay.includes(q)) return false
  }
  return true
}

/**
 * Items of a collection as shown: for a smart one, pinned (hand-placed) items first, then every
 * other link that meets the rule, newest first. A plain collection is its own items.
 */
export function resolvedItems(collection, sources, now = Date.now()) {
  if (!collection?.smart) return collection?.items || []
  const pinned = collection.items || []
  const inside = new Set(pinned.map((item) => item.sourceId))
  const matched = (sources || [])
    .filter((source) => !inside.has(source.id) && matchesSmartRule(source, collection.smart, now))
    .sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
    .map((source) => ({ sourceId: source.id, note: '', addedAt: source.addedAt, matched: true }))
  return [...pinned, ...matched]
}

/** Freeze a smart collection's current result into a plain one. */
export function freezeSmart(collection, sources, now = Date.now()) {
  return {
    ...collection,
    smart: null,
    items: resolvedItems(collection, sources, now).map(({ sourceId, note, addedAt }) => ({
      sourceId,
      note: note || '',
      addedAt: addedAt || now
    }))
  }
}
