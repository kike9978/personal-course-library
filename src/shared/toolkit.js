/**
 * Habilidades: what you have learned, grouped by program (course.programs) and medium (course.media).
 * Pure code shared by the renderer and tests. See docs/plans/toolkit.md.
 *
 * A bucket ("binder") gathers the notes, cards and cierres of every course that lists the program.
 * A skill's level is never stored: it is worked out from its evidence each time.
 */

import { programKey } from './coursePrograms.js'
import { cierreCourseKey } from './cierres.js'

export const SKILL_TYPES = [
  { id: 'tecnica', label: 'Técnica' },
  { id: 'atajo', label: 'Atajo' },
  { id: 'flujo', label: 'Flujo de trabajo' },
  { id: 'concepto', label: 'Concepto' },
  { id: 'material', label: 'Material' },
  { id: 'efecto', label: 'Efecto' }
]

const TYPE_IDS = new Set(SKILL_TYPES.map((type) => type.id))

export const LEVELS = [
  { id: 'visto', rarity: 'comun', label: 'Común' },
  { id: 'practicado', rarity: 'rara', label: 'Rara' },
  { id: 'dominado', rarity: 'epica', label: 'Épica' }
]

export const RARITIES = LEVELS.map((level) => level.rarity)

/** Art slots. Sizes are what the illustrator delivers; the page scales them down. */
export const ART_SIZES = {
  programs: { width: 1200, height: 800 },
  types: { width: 800, height: 600 },
  cards: { width: 800, height: 600 },
  ui: { width: 600, height: 850 },
  back: { width: 630, height: 880 }
}

export const UI_ART = ['card-back', 'booster', 'binder-sealed']

/** Fixed tints for placeholders, picked by a hash of the program key. */
export const ART_TINTS = [
  '#e8456f',
  '#2b7a72',
  '#5a449e',
  '#8a5320',
  '#2f6fb0',
  '#a3325a',
  '#3d7a2b'
]

export function normalizeSkillType(value) {
  const text = String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
  if (TYPE_IDS.has(text)) return text
  if (text.startsWith('flujo') || text === 'workflow') return 'flujo'
  if (text === 'technique') return 'tecnica'
  if (text === 'shortcut') return 'atajo'
  if (text === 'concept') return 'concepto'
  if (text === 'effect') return 'efecto'
  return 'concepto'
}

const NUMBER_RE = /(\d+(?:[.,]\d+)?\s?(?:%|×|x\b|px|fps|ms|s\b)?)/g

/**
 * Effect text split for display: **term** → keyword, numbers and values → num, the rest plain.
 * Returns [{ text, kind: 'plain' | 'kw' | 'num' }].
 */
export function effectSegments(text) {
  const out = []
  const parts = String(text || '').split(/\*\*([^*]+)\*\*/g)
  parts.forEach((part, index) => {
    if (!part) return
    if (index % 2 === 1) {
      out.push({ text: part, kind: 'kw' })
      return
    }
    for (const [i, piece] of part.split(NUMBER_RE).entries()) {
      if (piece) out.push({ text: piece, kind: i % 2 === 1 ? 'num' : 'plain' })
    }
  })
  return out
}

/** Effect text without markup, for titles and aria labels. */
export function effectPlain(text) {
  return String(text || '').replace(/\*\*([^*]+)\*\*/g, '$1')
}

export function skillTypeLabel(id) {
  return SKILL_TYPES.find((type) => type.id === id)?.label || 'Concepto'
}

export function levelInfo(id) {
  return LEVELS.find((level) => level.id === id) || LEVELS[0]
}

/**
 * Where a skill lives. Program skills live in their program's binder ("blender"); general skills
 * (scope "topic") live in a Fundamentos binder per topic ("topic:animacion").
 */
export function skillHome(skill) {
  if (skill?.scope === 'topic') {
    const key = skillTopicKey(skill.program)
    return key ? `topic:${key}` : ''
  }
  return programKey(skill?.program)
}

/** Key for a Fundamentos topic: like programKey, and accents do not matter ("Animación"). */
export function skillTopicKey(name) {
  return programKey(
    String(name || '')
      .normalize('NFD')
      .replace(/\p{M}+/gu, '')
  )
}

/** The program a skill came from: its own program, or `origin` for a general skill. */
export function skillOriginKey(skill) {
  return programKey(skill?.scope === 'topic' ? skill?.origin : skill?.program)
}

export function courseKey(coursePath) {
  return cierreCourseKey(coursePath)
}

function noteCourseKeys(note) {
  const keys = new Set()
  const anchors = Array.isArray(note?.anchors) ? note.anchors : []
  for (const anchor of anchors) {
    const key = courseKey(anchor?.coursePath)
    if (key) keys.add(key)
  }
  const own = courseKey(note?.coursePath)
  if (own) keys.add(own)
  return keys
}

function noteLessonKey(note) {
  const course = courseKey(note?.coursePath)
  const lesson = String(note?.lessonRelativePath || '').trim()
  return course && lesson ? `${course}::${lesson}` : null
}

function cardLessonKey(card) {
  const course = courseKey(card?.coursePath)
  const lesson = String(card?.lessonPath || '').trim()
  return course && lesson ? `${course}::${lesson}` : null
}

/** Lookups the level rules and buckets share. */
export function evidenceIndex({ notes = [], decks = [], cierres = [] } = {}) {
  const notesById = new Map()
  for (const note of notes) if (note?.id) notesById.set(note.id, note)
  const cardsById = new Map()
  for (const deck of decks) {
    for (const card of deck?.cards || []) {
      if (card?.id && !cardsById.has(card.id)) cardsById.set(card.id, { ...card, deckId: deck.id })
    }
  }
  const cierresById = new Map()
  const cierreCourses = new Set()
  for (const cierre of cierres) {
    if (cierre?.id) cierresById.set(cierre.id, cierre)
    const key = courseKey(cierre?.coursePath)
    if (key) cierreCourses.add(key)
  }
  return { notesById, cardsById, cierresById, cierreCourses }
}

/** Evidence refs that still point at something. */
export function liveEvidence(skill, index) {
  const out = []
  for (const ref of Array.isArray(skill?.evidence) ? skill.evidence : []) {
    if (ref?.kind === 'note' && index.notesById.has(ref.id)) {
      out.push({ kind: 'note', id: ref.id, item: index.notesById.get(ref.id) })
    } else if (ref?.kind === 'card' && index.cardsById.has(ref.id)) {
      out.push({ kind: 'card', id: ref.id, item: index.cardsById.get(ref.id) })
    } else if (ref?.kind === 'cierre' && index.cierresById.has(ref.id)) {
      out.push({ kind: 'cierre', id: ref.id, item: index.cierresById.get(ref.id) })
    }
  }
  return out
}

/**
 * visto (Común): at least one live piece of evidence.
 * practicado (Rara): ≥ 3 pieces from ≥ 2 lessons, or ≥ 1 known card.
 * dominado (Épica): ≥ 2 cards with ≥ 50 % known, and a cierre for one of its courses.
 * Null when no evidence is left.
 */
export function skillLevel(skill, index) {
  const live = liveEvidence(skill, index)
  if (!live.length) return null
  const cards = live.filter((ref) => ref.kind === 'card').map((ref) => ref.item)
  const known = cards.filter((card) => card.known).length
  const courses = new Set()
  const lessons = new Set()
  let hasCierre = false
  for (const ref of live) {
    if (ref.kind === 'note') {
      for (const key of noteCourseKeys(ref.item)) courses.add(key)
      const lesson = noteLessonKey(ref.item)
      if (lesson) lessons.add(lesson)
    } else if (ref.kind === 'card') {
      const key = courseKey(ref.item.coursePath)
      if (key) courses.add(key)
      const lesson = cardLessonKey(ref.item)
      if (lesson) lessons.add(lesson)
    } else {
      hasCierre = true
    }
  }
  if (!hasCierre) hasCierre = [...courses].some((key) => index.cierreCourses.has(key))
  if (cards.length >= 2 && known / cards.length >= 0.5 && hasCierre) return 'dominado'
  if ((live.length >= 3 && lessons.size >= 2) || known >= 1) return 'practicado'
  return 'visto'
}

function addName(names, name) {
  names.set(name, (names.get(name) || 0) + 1)
}

function topName(names) {
  let best = ''
  let count = -1
  const capital = (text) => (/^\p{Lu}/u.test(text) ? 1 : 0)
  for (const [name, n] of names) {
    const tie =
      n === count &&
      (capital(name) > capital(best) ||
        (capital(name) === capital(best) && name.localeCompare(best) < 0))
    if (n > count || tie) {
      best = name
      count = n
    }
  }
  return best
}

/**
 * One bucket per program and medium in the library.
 * courses: renderer course objects ({ path, title, programs, media }).
 * notes: listAllNotes(); decks: listDecks(); cierres: listCierres(); skills: toolkit.skills.
 */
export function buildToolkitBuckets({
  courses = [],
  notes = [],
  decks = [],
  cierres = [],
  skills = []
} = {}) {
  const buckets = new Map()
  const coursesByKey = new Map()

  for (const course of courses) {
    const cKey = courseKey(course?.path)
    if (!cKey) continue
    coursesByKey.set(cKey, course)
    for (const [kind, field] of [
      ['program', 'programs'],
      ['medium', 'media']
    ]) {
      for (const raw of Array.isArray(course[field]) ? course[field] : []) {
        const name = String(raw || '').trim()
        const key = programKey(name)
        if (!key) continue
        const id = `${kind}:${key}`
        let bucket = buckets.get(id)
        if (!bucket) {
          bucket = { id, key, kind, names: new Map(), courseKeys: new Set(), courses: [] }
          buckets.set(id, bucket)
        }
        addName(bucket.names, name)
        if (!bucket.courseKeys.has(cKey)) {
          bucket.courseKeys.add(cKey)
          bucket.courses.push({ path: course.path, title: course.title || cKey })
        }
      }
    }
  }

  const index = evidenceIndex({ notes, decks, cierres })
  const allCards = [...index.cardsById.values()]
  const unassignedNotes = notes.filter((note) => !noteCourseKeys(note).size)

  const out = []
  for (const bucket of buckets.values()) {
    const name = topName(bucket.names)
    const bucketNotes = notes.filter((note) =>
      [...noteCourseKeys(note)].some((key) => bucket.courseKeys.has(key))
    )
    const bucketCards = allCards.filter((card) => bucket.courseKeys.has(courseKey(card.coursePath)))
    const bucketCierres = cierres.filter((cierre) =>
      bucket.courseKeys.has(courseKey(cierre?.coursePath))
    )
    const bucketSkills = skills
      .filter((skill) => skill?.scope !== 'topic' && programKey(skill?.program) === bucket.key)
      .map((skill) => ({ ...skill, level: skillLevel(skill, index) }))
    const rarityMix = { comun: 0, rara: 0, epica: 0 }
    for (const skill of bucketSkills) {
      if (skill.level) rarityMix[levelInfo(skill.level).rarity] += 1
    }
    out.push({
      id: bucket.id,
      key: bucket.key,
      kind: bucket.kind,
      name,
      courses: bucket.courses.sort((a, b) => a.title.localeCompare(b.title, 'es')),
      notes: bucketNotes,
      cards: bucketCards,
      cierres: bucketCierres,
      noteCount: bucketNotes.length,
      cardCount: bucketCards.length,
      knownCount: bucketCards.filter((card) => card.known).length,
      cierreCount: bucketCierres.length,
      skills: bucketSkills,
      rarityMix,
      active: bucketNotes.length + bucketCards.length > 0
    })
  }

  // Fundamentos: one binder per topic, made of the general skills and what they cite.
  const topicGroups = new Map()
  for (const skill of skills) {
    if (skill?.scope !== 'topic') continue
    const key = skillTopicKey(skill.program)
    if (!key) continue
    if (!topicGroups.has(key)) topicGroups.set(key, { names: new Map(), skills: [] })
    const group = topicGroups.get(key)
    addName(group.names, String(skill.program).trim())
    group.skills.push(skill)
  }
  const topics = []
  for (const [key, group] of topicGroups) {
    const topicSkills = group.skills.map((skill) => ({ ...skill, level: skillLevel(skill, index) }))
    const cited = new Map()
    for (const skill of group.skills) {
      for (const ref of liveEvidence(skill, index)) cited.set(`${ref.kind}:${ref.id}`, ref)
    }
    const pick = (kind) => [...cited.values()].filter((ref) => ref.kind === kind).map((r) => r.item)
    const topicNotes = pick('note')
    const topicCards = pick('card')
    const topicCierres = pick('cierre')
    const rarityMix = { comun: 0, rara: 0, epica: 0 }
    for (const skill of topicSkills) {
      if (skill.level) rarityMix[levelInfo(skill.level).rarity] += 1
    }
    const origins = new Map()
    for (const skill of group.skills) if (skill.origin) addName(origins, skill.origin)
    topics.push({
      id: `topic:${key}`,
      key,
      kind: 'topic',
      name: topName(group.names),
      origins: [...origins.keys()],
      courses: [],
      notes: topicNotes,
      cards: topicCards,
      cierres: topicCierres,
      noteCount: topicNotes.length,
      cardCount: topicCards.length,
      knownCount: topicCards.filter((card) => card.known).length,
      cierreCount: topicCierres.length,
      skills: topicSkills,
      rarityMix,
      active: true
    })
  }
  topics.sort((a, b) => b.skills.length - a.skills.length || a.name.localeCompare(b.name, 'es'))

  out.sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1
    const weight = (x) => x.skills.length * 4 + x.noteCount + x.cardCount
    const diff = weight(b) - weight(a)
    return diff || a.name.localeCompare(b.name, 'es')
  })

  return {
    programs: out.filter((bucket) => bucket.kind === 'program'),
    media: out.filter((bucket) => bucket.kind === 'medium'),
    topics,
    unassignedNotes,
    totals: {
      buckets: out.length + topics.length,
      active: out.filter((bucket) => bucket.active).length,
      skills: [...out, ...topics].reduce((sum, bucket) => sum + bucket.skills.length, 0)
    },
    index,
    coursesByKey
  }
}

/** Art file paths for a slot, best first. Paths are relative to the toolkit-art folder. */
export function binderArtPaths(key) {
  return key ? [`programs/${key}.webp`, `programs/${key}.png`] : []
}

export function cardArtPaths(key, type) {
  const t = normalizeSkillType(type)
  const list = []
  if (key) list.push(`cards/${key}-${t}.webp`, `cards/${key}-${t}.png`)
  list.push(`types/${t}.webp`, `types/${t}.png`)
  return list
}

/** Card back: the program's own back first, then the shared one. */
export function cardBackPaths(key) {
  const list = []
  if (key) list.push(`backs/${key}.webp`, `backs/${key}.png`)
  list.push('ui/card-back.webp', 'ui/card-back.png')
  return list
}

export function uiArtPaths(name) {
  return [`ui/${name}.webp`, `ui/${name}.png`]
}

/** First path in `available` (a Set or object keyed by path), else null. */
export function pickArt(paths, available) {
  const has = (path) =>
    available instanceof Set ? available.has(path) : Boolean(available?.[path])
  return paths.find(has) || null
}

export function artTint(key) {
  let hash = 0
  for (const ch of String(key || '')) hash = (hash * 31 + ch.codePointAt(0)) >>> 0
  return ART_TINTS[hash % ART_TINTS.length]
}

/** Every art slot the library needs, for the "Arte pendiente" list. */
export function artSlots(buckets, available) {
  const slots = []
  const add = (group, path, size, label) => {
    const done = Boolean(pickArt([path, path.replace(/\.webp$/, '.png')], available))
    slots.push({ group, path, label, ...size, done })
  }
  for (const bucket of [
    ...(buckets?.programs || []),
    ...(buckets?.media || []),
    ...(buckets?.topics || [])
  ]) {
    add('programs', `programs/${bucket.key}.webp`, ART_SIZES.programs, bucket.name)
  }
  for (const type of SKILL_TYPES) {
    add('types', `types/${type.id}.webp`, ART_SIZES.types, type.label)
  }
  for (const name of UI_ART) {
    const size =
      name === 'binder-sealed'
        ? ART_SIZES.programs
        : name === 'card-back'
          ? ART_SIZES.back
          : ART_SIZES.ui
    add('ui', `ui/${name}.webp`, size, name)
  }
  return slots
}
