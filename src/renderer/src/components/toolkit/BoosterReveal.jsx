import { useEffect, useRef, useState } from 'react'
import { ART_SIZES, artTint, uiArtPaths } from '../../../../shared/toolkit.js'
import SkillCard from './SkillCard'
import ToolkitArt from './ToolkitArt'
import { leveledUp, markSeen, plural } from './toolkitUi'
import { cn } from '../../ui/cn'
import { btnPrimary } from '../../ui/classes'

function reducedMotion() {
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

/**
 * The booster pack after saving: the pack shakes, bursts, and the saved cards fly in face down
 * and flip face up one by one. Cards whose rarity went up get a gold ring and a label.
 * `items`: [{ skill (with level), bucket }]. With reduced motion it is a plain list.
 */
function BoosterReveal({ items, evidenceIndex, onClose }) {
  const [phase, setPhase] = useState(() => (reducedMotion() ? 'open' : 'sealed'))
  const timers = useRef([])
  const closeRef = useRef(null)
  const upgraded = useRef(
    new Set(items.filter(({ skill }) => leveledUp(skill)).map(({ skill }) => skill.id))
  )

  useEffect(() => {
    const list = timers.current
    return () => list.forEach((t) => clearTimeout(t))
  }, [])

  useEffect(() => {
    if (phase === 'open') {
      markSeen(items.map(({ skill }) => ({ id: skill.id, level: skill.level })))
      closeRef.current?.focus()
    }
  }, [phase, items])

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const tear = () => {
    if (phase !== 'sealed') return
    setPhase('shake')
    timers.current.push(setTimeout(() => setPhase('burst'), 900))
    timers.current.push(setTimeout(() => setPhase('open'), 1250))
  }

  const tint = artTint(items[0]?.bucket?.key || 'pack')

  return (
    <div className="tk-booster" role="dialog" aria-modal="true" aria-label="Sobre de habilidades">
      <div className="tk-booster__inner">
        {phase !== 'open' ? (
          <button
            type="button"
            className={cn(
              'tk-pack',
              phase === 'shake' && 'tk-pack--shake',
              phase === 'burst' && 'tk-pack--burst'
            )}
            style={{ '--tk-tint': tint }}
            onClick={tear}
            autoFocus
          >
            <ToolkitArt
              paths={uiArtPaths('booster')}
              tintKey={items[0]?.bucket?.key || 'pack'}
              ratio="600 / 850"
              size={ART_SIZES.ui}
            />
            <span className="tk-pack__label">
              {plural(items.length, 'habilidad', 'habilidades')}
              <small>Pulsa para abrir</small>
            </span>
          </button>
        ) : (
          <>
            <p className="m-0 text-center font-display text-2xl font-bold tracking-tight text-white">
              {plural(items.length, 'habilidad lista', 'habilidades listas')}
            </p>
            <div className="tk-booster__hand">
              {items.map(({ skill, bucket }, index) => (
                <div key={skill.id} className="w-[168px]">
                  <SkillCard
                    skill={skill}
                    index={index * 4.5}
                    programKey={bucket.key}
                    programName={bucket.name}
                    evidenceIndex={evidenceIndex}
                    deal={!reducedMotion()}
                    dealClass="tk-deal tk-deal--pack tk-deal--flip"
                    levelUp={upgraded.current.has(skill.id)}
                    interactive={false}
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-center">
              <button ref={closeRef} type="button" className={btnPrimary} onClick={onClose}>
                Ver mis habilidades
              </button>
            </div>
          </>
        )}
        {phase !== 'open' ? (
          <button type="button" className="tk-booster__skip" onClick={() => setPhase('open')}>
            Saltar
          </button>
        ) : null}
      </div>
    </div>
  )
}

export default BoosterReveal
