/**
 * Collection brief and paste parser (Fuentes). Same idea as the playlist brief, but about saved
 * links: the app writes the brief, the person's own chat answers, the app reads the answer back.
 * The app does not call a model.
 *
 * One answer does three jobs: topics for links that have none, several collections at once, and
 * "smart" collections defined by topics and kinds, so future links with those topics join alone.
 *
 * Answers carry `"brief": "fuentes"` so a course-list answer and a collection answer can never
 * be mistaken for each other.
 */
import { extractJsonValue } from './courseDescription.js'
import { normalizeTopicTitle, topicKey } from './knowledgeGraph.js'

export const COLLECTION_BRIEF_MARK = 'fuentes'
export const MAX_NEW_COLLECTIONS = 20
const MAX_TOPICS_PER_LINK = 4
const KINDS = ['youtube', 'instagram', 'article', 'other']

const NOT_JSON = 'Ese texto no es JSON válido. No se guardó nada.'
const COURSE_REPLY =
  'Esa respuesta es de cursos (Listas), no de fuentes. Pégala en el constructor de Listas.'
const NOTHING = 'Esa respuesta no trae temas ni colecciones que guardar. No se guardó nada.'
const EXAMPLE_TITLE = 'A collection name'
const EXAMPLE_TOPIC = 'topic name'

function fact(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
}

function clip(value, max) {
  const text = fact(value)
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/** One catalog row: ref | kind | title | author | topics (or "NONE") | first note line. */
function sourceLine(entry) {
  const parts = [
    entry.ref,
    entry.source.kind,
    clip(entry.source.title, 140),
    clip(entry.source.author, 60),
    entry.topics.length ? entry.topics.join(', ') : 'NONE',
    clip(entry.note, 160)
  ]
  return parts.map((part) => part || '-').join(' | ')
}

/**
 * Brief for `sources`. `details` is the person's own words about what they want. `collections`
 * are the existing ones (plain ones may receive links). Links are numbered L1, L2… so the answer
 * does not have to copy long ids or urls.
 */
export function buildCollectionBrief({
  sources,
  collections = [],
  topics = [],
  notes = [],
  details = '',
  goal = ''
}) {
  const topicTitles = new Map((topics || []).map((topic) => [topic.id, topic.title]))
  const firstNote = new Map()
  for (const note of notes || []) {
    for (const anchor of note.anchors || []) {
      if (anchor.sourceId && !firstNote.has(anchor.sourceId)) {
        firstNote.set(anchor.sourceId, String(note.body || '').split('\n')[0])
      }
    }
  }
  const entries = (sources || []).map((source, index) => ({
    ref: `L${index + 1}`,
    source,
    topics: (source.topicIds || []).map((id) => topicTitles.get(id)).filter(Boolean),
    note: firstNote.get(source.id) || ''
  }))
  const untagged = entries.filter((entry) => !entry.topics.length)
  const plain = (collections || []).filter((collection) => !collection.smart)
  const wish = fact(details) || fact(goal)
  const example = {
    brief: COLLECTION_BRIEF_MARK,
    topics: [{ ref: untagged[0]?.ref || 'L1', topics: [EXAMPLE_TOPIC] }],
    collections: [
      {
        title: EXAMPLE_TITLE,
        why: 'What the collection is for, in one sentence.',
        layout: 'board',
        smart: { topics: [EXAMPLE_TOPIC], kinds: ['instagram'] }
      },
      {
        title: 'A hand-picked run',
        why: '',
        layout: 'list',
        items: [{ ref: entries[0]?.ref || 'L1', note: 'Why this link is here, short.' }]
      }
    ],
    ...(plain.length
      ? { add: [{ id: plain[0].id, items: [{ ref: entries[1]?.ref || 'L2', note: '' }] }] }
      : {})
  }
  return [
    'You organize saved links (videos, posts, articles) for one person. Reply with ONLY JSON (no intro). I will paste it back into their app.',
    wish ? `What the person wants, in their words:\n${wish}` : '',
    `Links (${entries.length}). Each row is ref | kind | title | author | topics | first note. "NONE" means the link has no topics yet.`,
    entries.map(sourceLine).join('\n'),
    topics.length
      ? `Topics already in use (reuse these names when they fit; spell them exactly):\n${topics.map((topic) => topic.title).join(', ')}`
      : '',
    plain.length
      ? [
          'Existing collections. Add a link to one with "add" when it fits; copy the id exactly.',
          plain.map((collection) => `${collection.id} | ${clip(collection.title, 80)}`).join('\n')
        ].join('\n')
      : '',
    [
      `1. "topics": give 1 to ${MAX_TOPICS_PER_LINK} short topics to every link whose topics are NONE${untagged.length ? ` (${untagged.length} links)` : ''}. Topics are subjects (lowercase, one or two words), not formats. Reuse existing topics before inventing new ones. Do not change links that already have topics.`,
      '2. "collections": propose as many collections as the links really need, following what the person asked. Prefer "smart" collections: a smart collection is defined by topics (any of them) and optionally kinds, and fills itself, including with links saved later. Use "items" only for a hand-picked or ordered run. A smart collection may also list "items" to pin on top.',
      '3. "add": put links into existing collections when they fit.',
      'Use "list" for links meant to be followed in order (a run of videos), "board" for references to browse (images, posts).',
      'Use only the refs above. Write titles, why, notes and topics in the language of the person (or of the link titles if they wrote nothing).',
      'Keep "brief": "fuentes" as it is.'
    ].join('\n'),
    JSON.stringify(example, null, 2)
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** Is this text an answer to a collection brief (for clipboard detection)? */
export function looksLikeCollectionReply(text) {
  const value = extractJsonValue(text)
  return Boolean(
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    fact(value.brief) === COLLECTION_BRIEF_MARK
  )
}

function topicNames(values) {
  const out = []
  const seen = new Set()
  for (const value of Array.isArray(values) ? values : []) {
    const title = normalizeTopicTitle(clip(value, 60))
    if (!title || title === EXAMPLE_TOPIC || seen.has(topicKey(title))) continue
    seen.add(topicKey(title))
    out.push(title)
  }
  return out
}

/**
 * Read an answer back. `sources` must be the same list, in the same order, as the brief.
 * Returns {
 *   ok, error, skips,
 *   topics: [{ sourceId, titles }]          — only for links that had none
 *   create: [{ title, description, layout, items, smart: { topicTitles, kinds } | null }],
 *   add: [{ id, title, items }]
 * }
 */
export function parseCollectionBrief(text, sources, { collections = [] } = {}) {
  const fail = (error) => ({ ok: false, error, topics: [], create: [], add: [], skips: [] })
  if (!fact(text)) return fail(NOT_JSON)
  const value = extractJsonValue(text)
  if (value == null || typeof value !== 'object' || Array.isArray(value)) return fail(NOT_JSON)
  if (fact(value.brief) !== COLLECTION_BRIEF_MARK) {
    if (Array.isArray(value.lists) || Array.isArray(value.courses) || value.create || value.add) {
      return fail(COURSE_REPLY)
    }
    return fail('Esa respuesta no viene de un encargo de colecciones. No se guardó nada.')
  }

  const byRef = new Map((sources || []).map((source, index) => [`L${index + 1}`, source]))
  const plain = new Map(
    (collections || []).filter((collection) => !collection.smart).map((c) => [c.id, c])
  )
  const skips = []
  const refOf = (row) => fact(typeof row === 'string' ? row : row?.ref).toUpperCase()

  // 1. Topics, only for links that had none: the answer never rewrites topics already chosen.
  const topics = []
  for (const row of Array.isArray(value.topics) ? value.topics : []) {
    const ref = refOf(row)
    const source = byRef.get(ref)
    if (!source) {
      skips.push(`Temas: «${ref || '?'}» no está en el encargo.`)
      continue
    }
    if ((source.topicIds || []).length) continue
    const titles = topicNames(row?.topics).slice(0, MAX_TOPICS_PER_LINK)
    if (titles.length && !topics.some((entry) => entry.sourceId === source.id)) {
      topics.push({ sourceId: source.id, titles })
    }
  }

  const placed = new Set()
  const readItems = (rows, where) => {
    const items = []
    for (const row of Array.isArray(rows) ? rows : []) {
      const ref = refOf(row)
      const source = byRef.get(ref)
      if (!source) {
        skips.push(`${where}: «${ref || '?'}» no está en el encargo.`)
        continue
      }
      if (items.some((item) => item.sourceId === source.id)) continue
      items.push({ sourceId: source.id, note: clip(typeof row === 'string' ? '' : row?.note, 240) })
    }
    return items
  }

  // 2. New collections, plain or smart.
  const create = []
  for (const row of Array.isArray(value.collections) ? value.collections : []) {
    if (create.length >= MAX_NEW_COLLECTIONS) {
      skips.push(`Pasa del máximo de ${MAX_NEW_COLLECTIONS} colecciones nuevas.`)
      break
    }
    const title = clip(row?.title, 120)
    if (!title || title === EXAMPLE_TITLE) continue
    const smartTopics = topicNames(row?.smart?.topics)
    const kinds = (Array.isArray(row?.smart?.kinds) ? row.smart.kinds : []).filter((kind) =>
      KINDS.includes(kind)
    )
    const smart = smartTopics.length || kinds.length ? { topicTitles: smartTopics, kinds } : null
    const items = readItems(row?.items, title).filter((item) => {
      if (smart) return true
      if (placed.has(item.sourceId)) {
        skips.push(`${title}: un enlace ya estaba en otra colección nueva; se usó la primera.`)
        return false
      }
      placed.add(item.sourceId)
      return true
    })
    if (!smart && !items.length) continue
    create.push({
      title,
      description: clip(row?.why, 600),
      layout: row?.layout === 'board' ? 'board' : 'list',
      items,
      smart
    })
  }

  // 3. Links added to existing plain collections.
  const add = []
  for (const row of Array.isArray(value.add) ? value.add : []) {
    const id = fact(row?.id)
    const collection = plain.get(id)
    if (!collection) {
      skips.push(`«${id || '?'}» no es una de tus colecciones.`)
      continue
    }
    const inside = new Set(collection.items.map((item) => item.sourceId))
    const items = readItems(row?.items, collection.title).filter(
      (item) => !inside.has(item.sourceId)
    )
    if (items.length) add.push({ id, title: collection.title, items })
  }

  if (!topics.length && !create.length && !add.length) return { ...fail(NOTHING), skips }
  return { ok: true, error: '', topics, create, add, skips }
}
