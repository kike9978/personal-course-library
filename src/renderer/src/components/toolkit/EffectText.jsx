import { effectSegments } from '../../../../shared/toolkit.js'

/**
 * A skill's effect line, read like a game ability: **terms** in bold and the card's frame color,
 * numbers highlighted. Plain text otherwise; the asterisks never show.
 */
function EffectText({ text, className, fallback = '—' }) {
  const segments = effectSegments(text)
  if (!segments.length) return <span className={className}>{fallback}</span>
  return (
    <span className={className}>
      {segments.map((seg, i) =>
        seg.kind === 'kw' ? (
          <strong key={i} className="tk-kw">
            {seg.text}
          </strong>
        ) : seg.kind === 'num' ? (
          <strong key={i} className="tk-num">
            {seg.text}
          </strong>
        ) : (
          <span key={i}>{seg.text}</span>
        )
      )}
    </span>
  )
}

export default EffectText
