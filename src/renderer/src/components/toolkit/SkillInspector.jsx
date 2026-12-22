import { useEffect, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  GalleryVerticalEnd,
  NotebookPen,
  Pencil,
  RotateCw,
  Trash2,
  X
} from 'lucide-react'
import { levelInfo, liveEvidence, skillTypeLabel } from '../../../../shared/toolkit.js'
import EffectText from './EffectText'
import SkillCard from './SkillCard'
import { evidenceLabel, rarityOf } from './toolkitUi'

const KIND_ICON = { note: NotebookPen, card: GalleryVerticalEnd, cierre: Flag }

/** What each rarity means, shown as the last glossary box. */
const RARITY_HINT = {
  visto: 'Lo has visto en tus notas. Practícalo para que suba.',
  practicado: 'Aparece en varias lecciones o ya dominas una de sus tarjetas.',
  dominado: 'Dominas la mayoría de sus tarjetas y cerraste el curso.'
}

/**
 * One skill up close, laid out like a card screen in a game: the big card on the left (click it
 * to turn it over), the name and effect in the middle, and on the right the glossary for its
 * highlighted terms, where it comes from, and edit or delete. ← and → move through the binder.
 */
function SkillInspector({
  skills,
  index,
  programKey,
  programName,
  evidenceIndex,
  onIndex,
  onClose,
  onOpenEvidence,
  onEdit,
  onDelete
}) {
  const skill = skills[index]
  // Turned over per card: moving to another card shows its face again.
  const [flippedId, setFlippedId] = useState(null)
  const closeRef = useRef(null)
  const count = skills.length

  useEffect(() => {
    closeRef.current?.focus()
  }, [])

  useEffect(() => {
    const onKey = (event) => {
      // Leave keys alone while a dialog (editor, confirm) is open on top.
      if (document.querySelector('dialog[open]')) return
      if (event.key === 'Escape') onClose?.()
      else if (event.key === 'ArrowRight' && count > 1) onIndex?.((index + 1) % count)
      else if (event.key === 'ArrowLeft' && count > 1) onIndex?.((index - 1 + count) % count)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, count, onIndex, onClose])

  if (!skill) return null
  const flipped = flippedId === skill.id
  const flip = () => setFlippedId(flipped ? null : skill.id)
  const rarity = rarityOf(skill.level)
  const live = liveEvidence(skill, evidenceIndex)
  const keywords = Array.isArray(skill.keywords) ? skill.keywords : []

  return (
    <div
      className="tk-inspect"
      role="dialog"
      aria-modal="true"
      aria-label={`Habilidad: ${skill.name}`}
      onClick={(event) => event.target === event.currentTarget && onClose?.()}
    >
      <button
        ref={closeRef}
        type="button"
        className="tk-inspect__close"
        aria-label="Cerrar"
        onClick={onClose}
      >
        <X className="size-5" aria-hidden="true" />
      </button>

      <div className="tk-inspect__body" key={skill.id}>
        <div className="tk-inspect__card">
          <SkillCard
            skill={skill}
            programKey={programKey}
            programName={programName}
            evidenceIndex={evidenceIndex}
            size="lg"
            flipped={flipped}
            onInspect={flip}
          />
          <button type="button" className="tk-inspect__flip" onClick={flip}>
            <RotateCw className="size-3.5" aria-hidden="true" />
            Dar la vuelta
          </button>
        </div>

        <div className="tk-inspect__main">
          <p className={`tk-inspect__rarity tk-inspect__rarity--${rarity}`}>
            <span className={`tk-gem tk-gem--${rarity}`} aria-hidden="true" />
            {skill.level ? levelInfo(skill.level).label : 'Sin evidencia'} ·{' '}
            {skillTypeLabel(skill.type)}
          </p>
          <h2 className="tk-inspect__name">{skill.name}</h2>
          <p className="tk-inspect__effect">
            <EffectText
              text={skill.summary}
              fallback="Esta habilidad aún no tiene efecto escrito."
            />
          </p>
          <p className="tk-inspect__program">
            {skill.scope === 'topic'
              ? `Fundamentos · ${programName} · sirve en cualquier programa${
                  skill.origin ? ` (sale de ${skill.origin})` : ''
                }`
              : skill.anchor
                ? `${programName} · ${skill.anchor}`
                : programName}
          </p>
        </div>

        <aside className="tk-inspect__side">
          {keywords.map((kw) => (
            <div key={kw.term} className="tk-gloss">
              <p className="tk-gloss__term">{kw.term}</p>
              <p className="tk-gloss__def">{kw.definition}</p>
            </div>
          ))}
          {skill.level ? (
            <div className="tk-gloss tk-gloss--quiet">
              <p className="tk-gloss__term">{levelInfo(skill.level).label}</p>
              <p className="tk-gloss__def">{RARITY_HINT[skill.level]}</p>
            </div>
          ) : null}

          <div className="tk-gloss tk-gloss--list">
            <p className="tk-gloss__term">De dónde sale</p>
            {live.length ? (
              <ul className="m-0 list-none p-0">
                {live.map((ref) => {
                  const Icon = KIND_ICON[ref.kind]
                  return (
                    <li key={`${ref.kind}:${ref.id}`}>
                      <button type="button" onClick={() => onOpenEvidence?.(ref)}>
                        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{evidenceLabel(ref)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="tk-gloss__def">
                Sus notas y tarjetas ya no existen. Edítala o elimínala.
              </p>
            )}
          </div>

          <div className="flex gap-2">
            <button type="button" className="tk-inspect__btn" onClick={() => onEdit?.(skill)}>
              <Pencil className="size-3.5" aria-hidden="true" />
              Editar
            </button>
            <button
              type="button"
              className="tk-inspect__btn tk-inspect__btn--danger"
              onClick={() => onDelete?.(skill)}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Eliminar
            </button>
          </div>
        </aside>
      </div>

      {count > 1 ? (
        <div className="tk-inspect__nav">
          <button
            type="button"
            aria-label="Habilidad anterior"
            onClick={() => onIndex?.((index - 1 + count) % count)}
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <span>
            {index + 1} / {count}
          </span>
          <button
            type="button"
            aria-label="Habilidad siguiente"
            onClick={() => onIndex?.((index + 1) % count)}
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  )
}

export default SkillInspector
