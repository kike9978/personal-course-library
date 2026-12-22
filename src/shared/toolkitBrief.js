/**
 * Toolkit brief and paste parser (Habilidades). The app writes the brief from the person's own
 * notes, flashcards and cierres, grouped by program; the person's chat answers with skills, each
 * pointing at the refs it came from; the app reads the answer back. The app does not call a model.
 *
 * Refs (N1 notes, C1 cards, K1 cierres) are numbered once for the whole brief, so every part of
 * a split brief can be parsed against the same plan, in any order.
 *
 * Answers carry `"brief": "habilidades"` (older briefs said "herramientas") so they are never mistaken for another builder's answer.
 */
import { extractJsonValue, nameKey } from './courseDescription.js'
import { programKey } from './coursePrograms.js'
import { cardType, clozePlain } from './flashcardCards.js'
import { isDefaultNoteTitle, plainNoteText } from './knowledgeGraph.js'
import {
  normalizeSkillType,
  skillHome,
  skillOriginKey,
  SKILL_TYPES,
  skillTopicKey
} from './toolkit.js'

export const TOOLKIT_BRIEF_MARK = 'habilidades'
/** The mark before the section was renamed; replies to old briefs still parse. */
const OLD_BRIEF_MARKS = new Set(['herramientas'])
const isOurMark = (mark) => mark === TOOLKIT_BRIEF_MARK || OLD_BRIEF_MARKS.has(mark)
export const PART_BUDGET = 40000
export const MAX_SKILLS_PER_PROGRAM = 15
export const MAX_SKILL_NAME = 60
/** Effect length the brief asks for, counted without the ** markup. */
export const MAX_SKILL_SUMMARY = 180
/** Longest effect kept when saving (plain text). Longer replies are cut at a sentence or word. */
export const MAX_SKILL_EFFECT = 320
export const MAX_KEYWORDS = 3
const MAX_KEYWORD_TERM = 32
export const MAX_ANCHOR = 40
export const MAX_TOPIC = 40
const MAX_KEYWORD_DEFINITION = 140
const MAX_NOTE_TEXT = 600
const MAX_CARD_TEXT = 220
const MAX_CIERRE_TEXT = 400

const NOT_JSON = 'Ese texto no es JSON válido. No se guardó nada.'
const NOT_OURS = 'Esa respuesta no viene de un encargo de Habilidades. No se guardó nada.'
const NOTHING = 'Esa respuesta no trae habilidades que guardar. No se guardó nada.'
const SKIP_PROGRAM = 'Ese programa no está en el encargo.'
const SKIP_NO_EVIDENCE = 'Sin evidencia del encargo.'
const SKIP_EXISTING = 'Ya la tienes.'
const SKIP_DISMISSED = 'La descartaste antes.'
const SKIP_CAP = `Pasa del máximo de ${MAX_SKILLS_PER_PROGRAM} habilidades por programa o tema.`
const SKIP_NO_NAME = 'La fila no tiene nombre.'

const EXAMPLE_NAME = 'Card Name'

function fact(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
}

function clip(value, max) {
  const text = fact(value)
  return text.length > max ? `${text.slice(0, max - 1).trim()}…` : text
}

/**
 * Effect text, kept whole when it fits. Length is measured without the ** markup, so highlighted
 * terms do not eat the budget. Too long: cut after the last full sentence that fits, else at a
 * word with "…", and never leave a ** unclosed.
 */
export function clipEffect(value, max = MAX_SKILL_EFFECT) {
  const text = fact(value)
  const plainLength = (t) => t.replace(/\*\*/g, '').length
  if (plainLength(text) <= max) return text
  // Walk the raw text until `max` plain characters are used.
  let used = 0
  let end = 0
  while (end < text.length && used < max) {
    if (text.startsWith('**', end)) end += 2
    else {
      end += 1
      used += 1
    }
  }
  let cut = text.slice(0, end)
  const sentence = cut.match(/^.*[.!?](?=\s|$)/s)?.[0]
  if (sentence && plainLength(sentence) >= max * 0.5) cut = sentence
  else cut = `${cut.replace(/\s+\S*$/, '').replace(/[\s,;:—-]+$/, '')}…`
  if ((cut.match(/\*\*/g) || []).length % 2) {
    const last = cut.lastIndexOf('**')
    cut = cut.slice(0, last) + cut.slice(last + 2)
  }
  return cut
}

export function skillKey(name) {
  return nameKey(name)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** Lowercase, no accents, words only: what the proof check compares. */
function foldText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+]+/gu, ' ')
    .trim()
}

/** "layers" → "layer", "brushes" → "brush": enough for matching a term against terse notes. */
function stem(word) {
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2)
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1)
  return word
}

/**
 * Does `term` show up in `text`? Case, accents and plurals are ignored, and every word of the
 * term only has to start some word of the text, in any order: "Shape Layer Controller" is found
 * in "use shape layers as controllers", and "Repeater" in "add a repeater".
 */
export function termInText(term, text) {
  const words = foldText(term)
    .split(' ')
    .filter((word) => word.length >= 2)
    .map(stem)
  if (!words.length) return false
  const textWords = foldText(text).split(' ')
  return words.every((word) => textWords.some((t) => t.startsWith(word)))
}

/**
 * Proof that a program card belongs to its program, from the text of its sources: its anchor,
 * one of its glossary terms, or the program's name. Returns "found" or "missing". Missing is a
 * warning for the review, never a reason to drop the card: notes are terse.
 */
export function cardProof({ anchor, keywords = [], program }, texts = []) {
  const text = texts.join(' \n ')
  const terms = [anchor, ...keywords.map((kw) => kw?.term), program].filter(Boolean)
  return terms.some((term) => termInText(term, text)) ? 'found' : 'missing'
}

function noteText(note) {
  // Stored titles may carry a copy suffix ("new note 9:32 (1)"); placeholders say nothing.
  const raw = fact(note?.title).replace(/\s*\(\d+\)$/, '')
  const title = raw && !isDefaultNoteTitle(raw) && raw !== 'Sin título' ? raw : ''
  const body = plainNoteText(note?.body)
  const text =
    title && body && !body.toLowerCase().startsWith(title.toLowerCase())
      ? `${title}: ${body}`
      : body || title
  return clip(text, MAX_NOTE_TEXT)
}

function cardText(card) {
  const cloze = cardType(card?.type) === 'cloze'
  const front = plainNoteText(cloze ? clozePlain(card.front) : card?.front)
  const back = plainNoteText(card?.back)
  return clip(back ? `${front} — ${back}` : front, MAX_CARD_TEXT)
}

function cierreText(cierre) {
  return clip(
    [cierre?.title, cierre?.learned].map(fact).filter(Boolean).join(': '),
    MAX_CIERRE_TEXT
  )
}

/**
 * Number every source once and split programs into parts that fit the budget.
 * `buckets`: the chosen buckets from buildToolkitBuckets. `unassigned`: notes with no course,
 * included when the person asked. `skills`: the saved skills (listed so the reply extends them).
 * Returns { refs: Map ref → { kind, id }, sections, parts: string[] }.
 */
export function planToolkitBrief({
  buckets = [],
  unassigned = [],
  skills = [],
  rewrite = false,
  budget = PART_BUDGET
} = {}) {
  const refs = new Map()
  const refOf = new Map()
  // Source text by "kind:id", for the proof check when the reply comes back.
  const texts = new Map()
  const counters = { note: 0, card: 0, cierre: 0 }
  const prefix = { note: 'N', card: 'C', cierre: 'K' }
  const ref = (kind, id) => {
    const key = `${kind}:${id}`
    if (refOf.has(key)) return refOf.get(key)
    counters[kind] += 1
    const value = `${prefix[kind]}${counters[kind]}`
    refOf.set(key, value)
    refs.set(value, { kind, id })
    return value
  }

  const sections = buckets
    .map((bucket) => {
      const lines = []
      for (const note of bucket.notes || []) {
        const text = noteText(note)
        if (!text) continue
        texts.set(`note:${note.id}`, text)
        lines.push(`${ref('note', note.id)} | note | ${text}`)
      }
      for (const card of bucket.cards || []) {
        const text = cardText(card)
        if (!text) continue
        texts.set(`card:${card.id}`, text)
        lines.push(`${ref('card', card.id)} | card${card.known ? ' (known)' : ''} | ${text}`)
      }
      for (const cierre of bucket.cierres || []) {
        const text = cierreText(cierre)
        if (!text) continue
        texts.set(`cierre:${cierre.id}`, text)
        lines.push(`${ref('cierre', cierre.id)} | finished project | ${text}`)
      }
      if (!lines.length) return null
      // Its own skills, and the general ones that came from it (they can be rewritten too).
      const own = skills.filter((skill) => skillOriginKey(skill) === bucket.key)
      const savedText = !own.length
        ? ''
        : rewrite
          ? [
              'Cards already saved (rewrite every one, see the rules):',
              ...own.map((skill) => {
                const cited = (skill.evidence || [])
                  .map((e) => refOf.get(`${e.kind}:${e.id}`))
                  .filter(Boolean)
                const where =
                  skill.scope === 'topic' ? `general: ${skill.program}` : skill.anchor || '-'
                return `- "${skill.name}" | ${where} | ${clip(skill.summary, 160) || '-'} | ${cited.join(', ') || '-'}`
              })
            ].join('\n')
          : `Cards already saved (extend these instead of repeating them): ${own.map((skill) => skill.name).join('; ')}`
      const text = [
        `## ${bucket.name} (${bucket.kind === 'medium' ? 'medium' : 'program'})`,
        bucket.courses?.length
          ? `Courses: ${bucket.courses.map((course) => clip(course.title, 80)).join('; ')}`
          : '',
        savedText,
        lines.join('\n')
      ]
        .filter(Boolean)
        .join('\n')
      return { key: bucket.key, name: bucket.name, text, size: text.length }
    })
    .filter(Boolean)

  let looseText = ''
  if (unassigned.length) {
    const lines = []
    for (const note of unassigned) {
      const text = noteText(note)
      if (!text) continue
      texts.set(`note:${note.id}`, text)
      lines.push(`${ref('note', note.id)} | note | ${text}`)
    }
    if (lines.length) {
      looseText = [
        '## Notes with no program',
        'These notes are not tied to a course. Cite one under a program above only when it clearly belongs there; otherwise leave it out.',
        lines.join('\n')
      ].join('\n')
    }
  }

  const groups = []
  let current = []
  let size = 0
  for (const section of sections) {
    if (current.length && size + section.size > budget) {
      groups.push(current)
      current = []
      size = 0
    }
    current.push(section)
    size += section.size
  }
  if (current.length) groups.push(current)

  const topicNames = new Map()
  for (const skill of skills) {
    if (skill.scope === 'topic' && skillTopicKey(skill.program)) {
      topicNames.set(skillTopicKey(skill.program), skill.program)
    }
  }
  const topics = [...topicNames.values()].sort((a, b) => a.localeCompare(b, 'es'))

  const total = groups.length
  const parts = groups.map((group, index) =>
    briefText({
      sections: group,
      loose: index === 0 ? looseText : '',
      part: index + 1,
      total,
      rewrite: rewrite && skills.length > 0,
      topics
    })
  )
  return {
    refs,
    texts,
    topics,
    sections,
    parts,
    rewrite: Boolean(rewrite),
    programs: sections.map((s) => ({ key: s.key, name: s.name }))
  }
}

function briefText({ sections, loose, part, total, rewrite, topics = [] }) {
  const first = sections[0]?.name || 'Blender'
  const example = {
    brief: TOOLKIT_BRIEF_MARK,
    skills: [
      {
        program: first,
        skill: EXAMPLE_NAME,
        summary:
          'Your **expressions** round any value to clean steps, so counters tick in **whole numbers** every 0.5 s.',
        keywords: [
          {
            term: 'Expressions',
            definition: 'Small scripts that drive a property instead of keyframes.'
          }
        ],
        type: 'tecnica',
        anchor: 'Expressions',
        topic: null,
        evidence: ['N1', 'C2'],
        extends: null
      }
    ]
  }
  return [
    "You turn one person's study notes into a deck of skill cards for their toolkit, grouped by the program or medium they use. Each card reads like an ability in a game: a short name and an effect line. Reply with ONLY JSON (no intro). I will paste it back into their app.",
    total > 1 ? `This is part ${part} of ${total}. Answer only for the programs in this part.` : '',
    'Each source row is ref | kind | text. "card (known)" means they already answer that flashcard correctly. "finished project" is something they completed and wrote about.',
    sections.map((section) => section.text).join('\n\n'),
    loose,
    [
      'Rules:',
      `- One card per thing they can now DO in that program or medium, specific and practical, never a topic ("Modeling") or a course name. 3 to 12 cards per program, at most ${MAX_SKILLS_PER_PROGRAM}.`,
      '- "skill" is the card name: 2 to 4 words, punchy and memorable, like a trading-card or game-ability name ("Seamless Wiggle", "Ghost Controller", "The Repeater"). Not a sentence. Title case in English.',
      '- "summary" is the effect text, written like an ability description in a game: one or two short sentences, present tense, addressed to the player ("Your …", "You can …"), saying what they can now do and what it gets them. Wrap the program\'s own terms (tools, properties, modifiers, panels) in **double asterisks**, at most 3 per card. Keep concrete numbers, values and shortcuts from the sources (Ctrl+F, 50%, 3 lights). Never mention notes, flashcards, courses, lessons or "the person".',
      `- "keywords": 0 to ${MAX_KEYWORDS} of the **terms** used in the summary, each { "term", "definition" } with a plain one-line definition, like a game glossary tooltip.`,
      '- "anchor" is the feature, tool, panel or command of that program the card relies on, named the way the program names it ("Repeater", "Light Table", "Graph Editor"). If you are not sure the feature exists in that program, check its official documentation, or search the web if you can. Never guess.',
      `- Some courses teach general craft next to the program (timing, spacing, composition, color). When a card works the same in any program, it is general: set "anchor": null and "topic" to a short craft topic in the language of the notes (e.g. "Animación", "Composición", "Color"). ${topics.length ? `Reuse one of these topics when it fits: ${topics.join(', ')}.` : 'Reuse the same topic name for related cards.'} Keep "program" as the section it came from. Otherwise "topic" is null.`,
      '- Notes are terse and rarely name the program: a feature name alone ("repeater") is enough to make it a program card. Never mark a card general only because the program name is missing.',
      '- Every card cites the refs it comes from in "evidence", at least one. Use only refs listed above. Never invent refs. Group several sources into one card when they teach the same thing.',
      `- "type" is one of: ${SKILL_TYPES.map((type) => type.id).join(', ')} (tecnica = technique, atajo = shortcut, flujo = workflow, concepto = concept, material = material or tool, efecto = effect or look).`,
      rewrite
        ? '- Rewrite mode: return EVERY card listed under "Cards already saved" (name | anchor or general topic | effect | refs), with "extends" set to its exact current name and a new "skill", "summary", "keywords", "type", "anchor" and "topic" in this card voice. Keep its meaning, and decide again whether it is a program card or general. Cite at least one ref (its current refs are listed after the last |). You may add new cards too, with "extends": null.'
        : '- To add new evidence to a card already saved, set "extends" to its exact name and list only the new refs. Otherwise "extends" is null.',
      `- "skill" at most 32 characters, "summary" at most ${MAX_SKILL_SUMMARY} (not counting the asterisks), always ending on a full sentence. Write them in the language of the notes.`,
      '- Copy "program" exactly as written in the section heading. Keep "brief": "habilidades" as it is.'
    ].join('\n'),
    JSON.stringify(example, null, 2)
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** Is this text an answer to a toolkit brief (for clipboard detection)? */
export function looksLikeToolkitReply(text) {
  const value = extractJsonValue(text)
  return Boolean(
    value && typeof value === 'object' && !Array.isArray(value) && isOurMark(fact(value.brief))
  )
}

/** A reply field that may be null, "null" or empty. */
function optional(value, max) {
  const text = clip(value, max)
  return text && text.toLowerCase() !== 'null' ? text : ''
}

/**
 * Read an answer back against the plan it came from.
 * Returns { ok, error, skips: string[], rows } where each row is
 *   { action: 'new', program, programKey, name, summary, type, keywords, evidence,
 *     scope, anchor, topic, origin, proof }
 *   { action: 'merge', targetId, program, programKey, name, evidence }   (new refs only)
 *   { action: 'rewrite', targetId, previousName, …same fields as new }   (plan made with rewrite:
 *     new text for a saved card; new refs only)
 * scope is "program" or "topic" (general, lives under `topic`; `origin` is the program it came
 * from). proof is "found" or "missing" for program cards (a warning only), null for general ones.
 */
export function parseToolkitBrief(text, plan, { skills = [], dismissed = [] } = {}) {
  const fail = (error, skips = []) => ({ ok: false, error, rows: [], skips })
  if (!fact(text)) return fail(NOT_JSON)
  const value = extractJsonValue(text)
  if (value == null || typeof value !== 'object' || Array.isArray(value)) return fail(NOT_JSON)
  if (!isOurMark(fact(value.brief))) return fail(NOT_OURS)

  const programs = new Map((plan?.programs || []).map((p) => [p.key, p]))
  const refs = plan?.refs || new Map()
  const texts = plan?.texts || new Map()
  const homeOfDismissed = (item) =>
    item?.scope === 'topic' ? `topic:${skillTopicKey(item.program)}` : programKey(item?.program)
  const gone = new Set((dismissed || []).map((item) => `${homeOfDismissed(item)}::${item.key}`))
  // Saved skills by the program they came from, so a reply under "TVPaint" finds a general card
  // that came from TVPaint too.
  const saved = new Map()
  for (const skill of skills || []) {
    saved.set(`${skillOriginKey(skill)}::${skillKey(skill.name)}`, skill)
    saved.set(`${skillHome(skill)}::${skillKey(skill.name)}`, skill)
  }

  const skips = []
  const rows = []
  const byKey = new Map()
  const perHome = new Map()
  const label = (row) => `«${clip(row?.skill || row?.name, 40) || '?'}»`
  const sourceTexts = (list) =>
    list.map((ref) => texts.get(`${ref.kind}:${ref.id}`)).filter(Boolean)

  // Scope, anchor and proof for a new or rewritten card.
  const placement = (row, program, evidence) => {
    const anchor = optional(row.anchor, MAX_ANCHOR)
    const topic = optional(row.topic, MAX_TOPIC)
    const keywords = normalizeKeywords(row.keywords)
    if (!anchor && topic && skillTopicKey(topic)) {
      return { scope: 'topic', anchor: '', topic, origin: program.name, keywords, proof: null }
    }
    return {
      scope: 'program',
      anchor,
      topic: '',
      origin: '',
      keywords,
      proof: cardProof({ anchor, keywords, program: program.name }, sourceTexts(evidence))
    }
  }

  for (const row of Array.isArray(value.skills) ? value.skills : []) {
    if (!row || typeof row !== 'object') continue
    const name = clip(row.skill ?? row.name, MAX_SKILL_NAME)
    if (!name) {
      skips.push(SKIP_NO_NAME)
      continue
    }
    if (name === EXAMPLE_NAME) continue
    const pKey = programKey(row.program)
    const program = programs.get(pKey)
    if (!program) {
      skips.push(`${label(row)}: ${SKIP_PROGRAM}`)
      continue
    }
    const evidence = []
    const seenRefs = new Set()
    for (const raw of Array.isArray(row.evidence) ? row.evidence : []) {
      const r = fact(raw).toUpperCase()
      const target = refs.get(r)
      if (!target || seenRefs.has(r)) continue
      seenRefs.add(r)
      evidence.push({ kind: target.kind, id: target.id })
    }
    const extendsName = fact(row.extends)
    const existing =
      (extendsName && saved.get(`${pKey}::${skillKey(extendsName)}`)) ||
      saved.get(`${pKey}::${skillKey(name)}`)
    const rewriting = Boolean(existing && plan?.rewrite && extendsName)

    // A rewrite keeps the card's own evidence, so it needs no new refs.
    if (!evidence.length && !rewriting) {
      skips.push(`${label(row)}: ${SKIP_NO_EVIDENCE}`)
      continue
    }

    if (rewriting) {
      const key = `merge::${existing.id}`
      if (byKey.has(key)) continue
      const have = new Set((existing.evidence || []).map((ref) => `${ref.kind}:${ref.id}`))
      const place = placement(row, program, [...(existing.evidence || []), ...evidence])
      const rewrite = {
        action: 'rewrite',
        targetId: existing.id,
        previousName: existing.name,
        previousScope: existing.scope === 'topic' ? 'topic' : 'program',
        program: program.name,
        programKey: pKey,
        name,
        summary: clipEffect(row.summary) || existing.summary || '',
        type: normalizeSkillType(row.type ?? existing.type),
        ...place,
        evidence: evidence.filter((ref) => !have.has(`${ref.kind}:${ref.id}`))
      }
      byKey.set(key, rewrite)
      rows.push(rewrite)
      continue
    }

    if (existing) {
      const have = new Set((existing.evidence || []).map((ref) => `${ref.kind}:${ref.id}`))
      const fresh = evidence.filter((ref) => !have.has(`${ref.kind}:${ref.id}`))
      const key = `merge::${existing.id}`
      const prior = byKey.get(key)
      if (prior) {
        for (const ref of fresh) {
          if (!prior.evidence.some((e) => e.kind === ref.kind && e.id === ref.id)) {
            prior.evidence.push(ref)
          }
        }
        continue
      }
      if (!fresh.length) {
        skips.push(`${label(row)}: ${SKIP_EXISTING}`)
        continue
      }
      const merge = {
        action: 'merge',
        targetId: existing.id,
        program: program.name,
        programKey: pKey,
        name: existing.name,
        evidence: fresh
      }
      byKey.set(key, merge)
      rows.push(merge)
      continue
    }

    const place = placement(row, program, evidence)
    const home = place.scope === 'topic' ? `topic:${skillTopicKey(place.topic)}` : pKey
    const sKey = `${home}::${skillKey(name)}`
    if (gone.has(sKey)) {
      skips.push(`${label(row)}: ${SKIP_DISMISSED}`)
      continue
    }
    const prior = byKey.get(sKey) || (place.scope === 'topic' && saved.get(sKey))
    if (prior && prior.action) {
      for (const ref of evidence) {
        if (!prior.evidence.some((e) => e.kind === ref.kind && e.id === ref.id)) {
          prior.evidence.push(ref)
        }
      }
      continue
    }
    if (prior) {
      // Same general card already saved from another program: add the new refs to it.
      const have = new Set((prior.evidence || []).map((ref) => `${ref.kind}:${ref.id}`))
      const fresh = evidence.filter((ref) => !have.has(`${ref.kind}:${ref.id}`))
      if (!fresh.length) {
        skips.push(`${label(row)}: ${SKIP_EXISTING}`)
        continue
      }
      const merge = {
        action: 'merge',
        targetId: prior.id,
        program: program.name,
        programKey: pKey,
        name: prior.name,
        evidence: fresh
      }
      byKey.set(sKey, merge)
      rows.push(merge)
      continue
    }
    const count = perHome.get(home) || 0
    if (count >= MAX_SKILLS_PER_PROGRAM) {
      skips.push(`${label(row)}: ${SKIP_CAP}`)
      continue
    }
    perHome.set(home, count + 1)
    const fresh = {
      action: 'new',
      program: program.name,
      programKey: pKey,
      name,
      summary: clipEffect(row.summary),
      type: normalizeSkillType(row.type),
      ...place,
      evidence
    }
    byKey.set(sKey, fresh)
    rows.push(fresh)
  }

  if (!rows.length) return fail(NOTHING, skips)
  return { ok: true, error: '', rows, skips }
}

/**
 * Where a reviewed row will be saved, after the person moved it (or not): the fields the store
 * needs. A general row saves under its topic and remembers its program as `origin`.
 */
export function rowPlacement(row) {
  if (row.scope === 'topic' && skillTopicKey(row.topic)) {
    return { scope: 'topic', program: row.topic, origin: row.program, anchor: '' }
  }
  return { scope: 'program', program: row.program, origin: '', anchor: row.anchor || '' }
}

/** Glossary entries for a card: [{ term, definition }], at most MAX_KEYWORDS, unique terms. */
export function normalizeKeywords(list) {
  const out = []
  const seen = new Set()
  for (const item of Array.isArray(list) ? list : []) {
    const term = clip(typeof item === 'string' ? item : item?.term, MAX_KEYWORD_TERM).replace(
      /\*/g,
      ''
    )
    const definition = clip(item?.definition, MAX_KEYWORD_DEFINITION)
    const key = term.toLowerCase()
    if (!term || !definition || seen.has(key)) continue
    seen.add(key)
    out.push({ term, definition })
    if (out.length >= MAX_KEYWORDS) break
  }
  return out
}

/**
 * Clean a skill coming from the renderer (manual card or edit). Throws with a Spanish message.
 * `existing` keeps fields the patch does not touch.
 */
export function normalizeSkillInput(input = {}, existing = null) {
  const name = clip(input.name ?? existing?.name, MAX_SKILL_NAME)
  if (!name) throw new Error('Ponle nombre a la habilidad')
  const scope = (input.scope ?? existing?.scope) === 'topic' ? 'topic' : 'program'
  const program = clip(input.program ?? existing?.program, 80)
  if (!programKey(program)) {
    throw new Error(
      scope === 'topic' ? 'La habilidad necesita un tema' : 'La habilidad necesita un programa'
    )
  }
  const evidence = []
  const seen = new Set()
  for (const ref of Array.isArray(input.evidence) ? input.evidence : existing?.evidence || []) {
    const kind = ['note', 'card', 'cierre'].includes(ref?.kind) ? ref.kind : null
    const id = fact(ref?.id)
    if (!kind || !id || seen.has(`${kind}:${id}`)) continue
    seen.add(`${kind}:${id}`)
    evidence.push({ kind, id })
  }
  if (!evidence.length) throw new Error('Elige al menos una nota, tarjeta o cierre')
  return {
    name,
    program,
    summary: clipEffect(input.summary ?? existing?.summary),
    type: normalizeSkillType(input.type ?? existing?.type),
    keywords: normalizeKeywords(input.keywords ?? existing?.keywords),
    scope,
    anchor: scope === 'topic' ? '' : clip(input.anchor ?? existing?.anchor, MAX_ANCHOR),
    origin: scope === 'topic' ? clip(input.origin ?? existing?.origin, 80) : '',
    evidence
  }
}
