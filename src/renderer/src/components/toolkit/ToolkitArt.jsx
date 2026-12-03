import { ImageOff } from 'lucide-react'
import { artTint, pickArt } from '../../../../shared/toolkit.js'
import { cn } from '../../ui/cn'

/**
 * Art files dropped into src/renderer/src/assets/toolkit-art/ are bundled at build time.
 * Keys are paths relative to that folder, e.g. "programs/blender.webp".
 */
const modules = import.meta.glob('../../assets/toolkit-art/**/*.{webp,png}', {
  eager: true,
  query: '?url',
  import: 'default'
})

export const ART_FILES = Object.fromEntries(
  Object.entries(modules).map(([file, url]) => [file.replace(/^.*\/toolkit-art\//, ''), url])
)

/**
 * One reserved art slot. Shows the file when it exists; otherwise a tinted dashed frame that
 * names the file the illustrator should deliver (`expected`, else the first path).
 */
function ToolkitArt({ paths, tintKey, ratio = '3 / 2', label, size, expected: wanted, className }) {
  const found = pickArt(paths, ART_FILES)
  const expected = wanted || paths[0] || ''
  const tint = artTint(tintKey)
  return (
    <div
      className={cn('tk-art', className)}
      style={{ aspectRatio: ratio, '--tk-tint': tint }}
      data-missing={found ? undefined : ''}
    >
      {found ? (
        <img src={ART_FILES[found]} alt="" draggable="false" />
      ) : (
        <div className="tk-art__placeholder" title={`Falta ${expected}`}>
          <ImageOff className="size-4 opacity-70" aria-hidden="true" />
          {label ? <span className="tk-art__label">{label}</span> : null}
          <code className="tk-art__path">
            {expected.split(/(?<=[/-])/).map((part, i) => (
              <span key={i}>
                {i ? <wbr /> : null}
                {part}
              </span>
            ))}
          </code>
          {size ? (
            <span className="tk-art__size">
              {size.width}×{size.height}
            </span>
          ) : null}
        </div>
      )}
    </div>
  )
}

export default ToolkitArt
