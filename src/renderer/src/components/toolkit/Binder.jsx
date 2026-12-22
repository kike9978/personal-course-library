import { ART_SIZES, artTint, binderArtPaths, RARITIES } from '../../../../shared/toolkit.js'
import ToolkitArt from './ToolkitArt'
import { useTilt } from './useTilt'

const GEMS_SHOWN = 8

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`
}

/** Rarity gems: one per skill, best first, capped. Empty slots when no skills yet. */
function Gems({ mix }) {
  const gems = []
  for (const rarity of [...RARITIES].reverse()) {
    for (let i = 0; i < (mix?.[rarity] || 0); i += 1) gems.push(rarity)
  }
  const shown = gems.slice(0, GEMS_SHOWN)
  return (
    <span className="flex items-center gap-1.5" aria-hidden="true">
      {shown.length
        ? shown.map((rarity, i) => <span key={i} className={`tk-gem tk-gem--${rarity}`} />)
        : [0, 1, 2].map((i) => <span key={i} className="tk-gem tk-gem--empty" />)}
      {gems.length > GEMS_SHOWN ? (
        <span className="text-2xs text-ink-faint">+{gems.length - GEMS_SHOWN}</span>
      ) : null}
    </span>
  )
}

/**
 * A program or medium as a binder: spine in the program's tint, cover art slot, counts and gems.
 * Hover tilts it toward the pointer and swings the cover open a little.
 */
function Binder({ bucket, index = 0, onOpen }) {
  const tilt = useTilt({ max: 8 })
  const tint = bucket.active ? artTint(bucket.key) : '#9b98a3'
  const sealed = bucket.active && !bucket.skills.length
  const counts =
    bucket.kind === 'topic'
      ? [
          bucket.origins?.length ? `de ${bucket.origins.join(', ')}` : 'Fundamentos',
          plural(bucket.noteCount + bucket.cardCount, 'fuente', 'fuentes')
        ]
      : [
          plural(bucket.courses.length, 'curso', 'cursos'),
          plural(bucket.noteCount, 'nota', 'notas'),
          plural(bucket.cardCount, 'tarjeta', 'tarjetas')
        ]
  const label = `${bucket.name}: ${counts.join(', ')}`

  return (
    <div className="tk-tilt tk-rise" style={{ '--i': Math.min(index, 20) }}>
      <button
        ref={tilt.ref}
        type="button"
        className="tk-binder"
        style={{ '--tk-tint': tint }}
        data-inactive={bucket.active ? undefined : ''}
        aria-label={label}
        onPointerEnter={tilt.onPointerEnter}
        onPointerMove={tilt.onPointerMove}
        onPointerLeave={tilt.onPointerLeave}
        onClick={() => onOpen?.(bucket)}
      >
        <span className="tk-binder__pages" aria-hidden="true" />
        <span className="tk-binder__cover">
          <span className="relative block">
            <ToolkitArt
              paths={binderArtPaths(bucket.key)}
              tintKey={bucket.key}
              ratio="3 / 2"
              size={ART_SIZES.programs}
            />
            {sealed ? <span className="tk-seal">Sin abrir</span> : null}
          </span>
          <span className="flex min-w-0 items-baseline justify-between gap-2">
            <span className="truncate font-display text-base font-bold tracking-tight text-ink">
              {bucket.name}
            </span>
            <span className="shrink-0 text-2xs font-medium text-ink-faint">
              {bucket.skills.length
                ? plural(bucket.skills.length, 'habilidad', 'habilidades')
                : bucket.kind === 'medium'
                  ? 'Medio'
                  : bucket.kind === 'topic'
                    ? 'Tema'
                    : 'Programa'}
            </span>
          </span>
          <span className="truncate text-xs text-ink-soft">{counts.join(' · ')}</span>
          <span className="flex items-center justify-between gap-2">
            <Gems mix={bucket.rarityMix} />
            {sealed ? (
              <span className="text-2xs font-medium" style={{ color: tint }}>
                {plural(bucket.noteCount + bucket.cardCount, 'pieza', 'piezas')} esperando
              </span>
            ) : !bucket.active ? (
              <span className="text-2xs text-ink-faint">Sin notas todavía</span>
            ) : null}
          </span>
          <span className="tk-foil" aria-hidden="true">
            <span className="tk-foil__sheen" />
          </span>
        </span>
      </button>
    </div>
  )
}

export default Binder
