import { useState } from 'react'
import { Flag, GalleryVerticalEnd, NotebookPen } from 'lucide-react'
import {
  ART_SIZES,
  cardArtPaths,
  cardBackPaths,
  effectPlain,
  levelInfo,
  liveEvidence,
  skillTypeLabel
} from '../../../../shared/toolkit.js'
import EffectText from './EffectText'
import ToolkitArt from './ToolkitArt'
import { useTilt } from './useTilt'
import { rarityOf } from './toolkitUi'
import { cn } from '../../ui/cn'

const KIND_ICON = { note: NotebookPen, card: GalleryVerticalEnd, cierre: Flag }

/** The illustrated card back, shared by every skill card (or one per program in backs/). */
export function CardBack({ programKey, rarity }) {
  return (
    <div className="tk-card__face tk-card__back tk-card__back--art">
      <ToolkitArt
        paths={cardBackPaths(programKey)}
        expected="ui/card-back.webp"
        tintKey={programKey || 'card-back'}
        ratio="auto"
        label="Reverso"
        size={ART_SIZES.back}
        className="tk-card__back-art"
      />
      <span className={`tk-gem tk-gem--${rarity} tk-card__back-gem`} aria-hidden="true" />
    </div>
  )
}

/**
 * A skill as a trading card, written like a game ability: name, rarity gem, art for its type,
 * type line and effect text with highlighted terms. The back is an illustration only.
 *
 * In a binder a click opens the inspector (`onInspect`). Face down only while it is dealt
 * (the deal flips it up) or when `flipped` is set by the inspector.
 */
function SkillCard({
  skill,
  index,
  programKey,
  programName,
  evidenceIndex,
  deal = false,
  dealClass = 'tk-deal tk-deal--flip',
  levelUp = false,
  interactive = true,
  flipped = false,
  size = 'sm',
  onInspect
}) {
  const tilt = useTilt(size === 'lg' ? { max: 9 } : undefined)
  // The deal class comes off when its animation ends, so it never replays on re-render.
  const [dealing, setDealing] = useState(deal)
  const dealEnd = dealClass.includes('tk-deal--flip') ? 'tk-deal-flip' : 'tk-deal'
  const rarity = rarityOf(skill.level)
  const live = liveEvidence(skill, evidenceIndex)
  const counts = { note: 0, card: 0, cierre: 0 }
  for (const ref of live) counts[ref.kind] += 1
  const levelLabel = skill.level ? levelInfo(skill.level).label : 'Sin evidencia'
  const effect = effectPlain(skill.summary)

  return (
    <div
      className={cn('tk-tilt', dealing && dealClass, levelUp && 'tk-levelup')}
      style={{ '--i': index ?? 0 }}
      onAnimationEnd={(event) => {
        if (event.animationName === dealEnd) setDealing(false)
      }}
    >
      {levelUp ? <span className="tk-levelup__tag">¡Subió de rareza!</span> : null}
      <div
        ref={tilt.ref}
        role={interactive ? 'button' : undefined}
        tabIndex={interactive ? 0 : undefined}
        aria-pressed={size === 'lg' ? flipped : undefined}
        aria-label={`${skill.name}. ${levelLabel}. ${effect}`}
        className={cn(`tk-card tk-card--skill tk-card--${rarity}`, size === 'lg' && 'tk-card--lg')}
        data-flipped={flipped ? '' : undefined}
        onPointerEnter={tilt.onPointerEnter}
        onPointerMove={tilt.onPointerMove}
        onPointerLeave={tilt.onPointerLeave}
        onClick={() => interactive && onInspect?.(skill)}
        onKeyDown={(event) => {
          if (!interactive || event.target !== event.currentTarget) return
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onInspect?.(skill)
          }
        }}
      >
        <div className="tk-card__flip">
          <div className="tk-card__face tk-card__front">
            <div className="tk-card__name">
              <span className="tk-card__title">{skill.name}</span>
              <span className={`tk-gem tk-gem--${rarity} shrink-0`} aria-hidden="true" />
            </div>
            <ToolkitArt
              paths={cardArtPaths(programKey, skill.type)}
              tintKey={programKey}
              ratio={size === 'lg' ? '4 / 3' : '16 / 9'}
              size={ART_SIZES.types}
            />
            <div className="tk-card__type">
              {skillTypeLabel(skill.type)}
              {skill.anchor || programName ? ` · ${skill.anchor || programName}` : ''}
            </div>
            <div className="tk-card__text">
              <EffectText text={skill.summary} fallback="Sin efecto escrito todavía." />
            </div>
            <div className="tk-card__foot">
              {Object.entries(counts)
                .filter(([, n]) => n)
                .map(([kind, n]) => {
                  const Icon = KIND_ICON[kind]
                  return (
                    <span key={kind} className="inline-flex items-center gap-0.5">
                      <Icon className="size-3" aria-hidden="true" />
                      {n}
                    </span>
                  )
                })}
              <span className="ml-auto font-semibold">{levelLabel}</span>
            </div>
            <div className="tk-foil" aria-hidden="true">
              <div className="tk-foil__sheen" />
            </div>
          </div>
          <CardBack programKey={programKey} rarity={rarity} />
        </div>
      </div>
    </div>
  )
}

export default SkillCard
