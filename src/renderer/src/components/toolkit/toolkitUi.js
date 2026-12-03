/**
 * Small helpers shared by the Habilidades components: evidence labels and the "last seen level"
 * memory that drives the level-up pulse.
 */
import { LEVELS } from '../../../../shared/toolkit.js'
import { cardType, clozePlain } from '../../../../shared/flashcardCards.js'
import { noteTextTitle, plainNoteText } from '../../../../shared/knowledgeGraph.js'

const SEEN_KEY = 'pcl.toolkit.seenLevels'

export function levelRank(level) {
  const index = LEVELS.findIndex((item) => item.id === level)
  return index < 0 ? -1 : index
}

function readSeen() {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {}
  } catch {
    return {}
  }
}

/** Level this skill had the last time it was shown, or undefined. */
export function seenLevel(id) {
  return readSeen()[id]
}

/** Remember the levels just shown. `entries`: [{ id, level }]. */
export function markSeen(entries) {
  const seen = readSeen()
  let changed = false
  for (const { id, level } of entries) {
    if (!id || !level || seen[id] === level) continue
    seen[id] = level
    changed = true
  }
  if (!changed) return
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen))
  } catch {
    /* ignore */
  }
}

/** True when the skill's level is higher than the last one shown. */
export function leveledUp(skill) {
  const before = seenLevel(skill.id)
  return Boolean(before && skill.level && levelRank(skill.level) > levelRank(before))
}

export function rarityOf(level) {
  return LEVELS.find((item) => item.id === level)?.rarity || 'none'
}

export function cardPlain(card, max = 90) {
  const cloze = cardType(card?.type) === 'cloze'
  const text = plainNoteText(cloze ? clozePlain(card?.front) : card?.front)
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/** One-line label for an evidence item. */
export function evidenceLabel(ref) {
  if (ref.kind === 'note') return noteTextTitle(ref.item, 80) || 'Nota'
  if (ref.kind === 'card') return cardPlain(ref.item, 80) || 'Tarjeta'
  return ref.item?.title || 'Cierre'
}

export function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`
}
