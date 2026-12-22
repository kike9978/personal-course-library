import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { Flag, GalleryVerticalEnd, NotebookPen, Plus, Search, X } from 'lucide-react'
import { SKILL_TYPES } from '../../../../shared/toolkit.js'
import {
  MAX_ANCHOR,
  MAX_KEYWORDS,
  MAX_SKILL_EFFECT,
  MAX_SKILL_NAME
} from '../../../../shared/toolkitBrief.js'
import EffectText from './EffectText'
import { evidenceLabel, plural } from './toolkitUi'
import { cn } from '../../ui/cn'
import {
  btnGhost,
  btnPrimary,
  btnQuiet,
  dialogBody,
  dialogShell,
  dialogTitle,
  fieldControl,
  fieldLabel,
  searchIcon,
  searchInput,
  selectControl
} from '../../ui/classes'

const KIND_ICON = { note: NotebookPen, card: GalleryVerticalEnd, cierre: Flag }

/**
 * Edit a skill, or make one by hand ("+ Carta"). Evidence is picked from the binder's own notes,
 * cards and cierres; at least one is needed.
 */
function SkillEditor({ bucket, skill, onClose, onSaved }) {
  const dialogRef = useRef(null)
  const closed = useRef(false)
  const [name, setName] = useState(skill?.name || '')
  const [summary, setSummary] = useState(skill?.summary || '')
  const [type, setType] = useState(skill?.type || 'tecnica')
  const topic = bucket.kind === 'topic'
  const [anchor, setAnchor] = useState(skill?.anchor || '')
  const [keywords, setKeywords] = useState(() =>
    (skill?.keywords || []).map((kw) => ({ term: kw.term, definition: kw.definition }))
  )
  const [picked, setPicked] = useState(
    () => new Set((skill?.evidence || []).map((ref) => `${ref.kind}:${ref.id}`))
  )
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    const frame = requestAnimationFrame(() => dialog && !dialog.open && dialog.showModal())
    return () => cancelAnimationFrame(frame)
  }, [])

  const options = useMemo(() => {
    const list = [
      ...bucket.notes.map((item) => ({ kind: 'note', id: item.id, item })),
      ...bucket.cards.map((item) => ({ kind: 'card', id: item.id, item })),
      ...bucket.cierres.map((item) => ({ kind: 'cierre', id: item.id, item }))
    ].map((ref) => ({ ...ref, label: evidenceLabel(ref) }))
    // Keep evidence the skill already cites even when it lives in another binder.
    for (const ref of skill?.evidence || []) {
      if (!list.some((opt) => opt.kind === ref.kind && opt.id === ref.id)) {
        list.unshift({ ...ref, label: 'De otro programa' })
      }
    }
    // What the skill already cites goes first.
    const cites = new Set((skill?.evidence || []).map((ref) => `${ref.kind}:${ref.id}`))
    return list.sort(
      (a, b) => Number(cites.has(`${b.kind}:${b.id}`)) - Number(cites.has(`${a.kind}:${a.id}`))
    )
  }, [bucket, skill])

  const q = query.trim().toLowerCase()
  const shown = q ? options.filter((opt) => opt.label.toLowerCase().includes(q)) : options

  const close = () => {
    if (closed.current) return
    closed.current = true
    dialogRef.current?.close()
    onClose?.()
  }

  const save = async () => {
    setSaving(true)
    try {
      const evidence = options
        .filter((opt) => picked.has(`${opt.kind}:${opt.id}`))
        .map(({ kind, id }) => ({ kind, id }))
      const payload = {
        name,
        summary,
        type,
        evidence,
        program: bucket.name,
        scope: topic ? 'topic' : 'program',
        anchor: topic ? '' : anchor,
        keywords: keywords.filter((kw) => kw.term.trim() && kw.definition.trim())
      }
      if (skill?.id) await window.api.updateToolkitSkill(skill.id, payload)
      else await window.api.addToolkitSkill(payload)
      toast.success(skill?.id ? 'Habilidad guardada' : 'Habilidad nueva en tu carpeta')
      onSaved?.()
      close()
    } catch (err) {
      toast.error(
        String(err?.message || 'No se pudo guardar').replace(/^Error invoking.*?: (Error: )?/, '')
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <dialog ref={dialogRef} className={cn(dialogShell, 'max-w-[34rem]')} onClose={close}>
      <div className={dialogBody}>
        <div className="flex items-start justify-between gap-3">
          <h2 className={dialogTitle}>
            {skill?.id ? 'Editar habilidad' : `Nueva habilidad · ${bucket.name}`}
          </h2>
          <button type="button" className={btnGhost} onClick={close}>
            Cerrar
          </button>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
          <label>
            <span className={fieldLabel}>Nombre</span>
            <input
              className={fieldControl}
              value={name}
              maxLength={MAX_SKILL_NAME}
              placeholder="Bisel Limpio"
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label>
            <span className={fieldLabel}>Tipo</span>
            <select
              className={cn(selectControl, 'h-[2.4rem]')}
              value={type}
              onChange={(event) => setType(event.target.value)}
            >
              {SKILL_TYPES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {topic ? null : (
          <label>
            <span className={fieldLabel}>Función de {bucket.name} que usa</span>
            <input
              className={fieldControl}
              value={anchor}
              maxLength={MAX_ANCHOR}
              placeholder="Repeater, Light Table, Graph Editor…"
              onChange={(event) => setAnchor(event.target.value)}
            />
          </label>
        )}
        <label>
          <span className={fieldLabel}>Efecto</span>
          <textarea
            className={cn(fieldControl, 'min-h-[4.5rem]')}
            value={summary}
            maxLength={MAX_SKILL_EFFECT + 24}
            placeholder="Tus **biseles** quedan suaves sin geometría extra."
            onChange={(event) => setSummary(event.target.value)}
          />
          <span className="mt-1 block text-xs text-ink-soft">
            {summary.trim() ? (
              <EffectText text={summary} />
            ) : (
              'Escríbelo como una habilidad: «Tus **atajos** …». Rodea un término con ** para resaltarlo.'
            )}
          </span>
        </label>
        <div className="flex flex-col gap-1.5">
          <span className={fieldLabel}>Glosario · términos resaltados</span>
          {keywords.map((kw, i) => (
            <div key={i} className="grid grid-cols-[10rem_minmax(0,1fr)_auto] gap-2">
              <input
                className={cn(fieldControl, 'h-8 py-1 text-sm font-medium')}
                value={kw.term}
                maxLength={32}
                placeholder="Término"
                aria-label="Término"
                onChange={(event) =>
                  setKeywords((prev) =>
                    prev.map((item, j) => (j === i ? { ...item, term: event.target.value } : item))
                  )
                }
              />
              <input
                className={cn(fieldControl, 'h-8 py-1 text-sm')}
                value={kw.definition}
                maxLength={140}
                placeholder="Qué es, en una frase"
                aria-label={`Definición de ${kw.term || 'término'}`}
                onChange={(event) =>
                  setKeywords((prev) =>
                    prev.map((item, j) =>
                      j === i ? { ...item, definition: event.target.value } : item
                    )
                  )
                }
              />
              <button
                type="button"
                className={btnQuiet}
                aria-label={`Quitar ${kw.term || 'término'}`}
                onClick={() => setKeywords((prev) => prev.filter((_, j) => j !== i))}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
          {keywords.length < MAX_KEYWORDS ? (
            <button
              type="button"
              className={cn(btnGhost, 'self-start')}
              onClick={() => setKeywords((prev) => [...prev, { term: '', definition: '' }])}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Añadir término
            </button>
          ) : null}
        </div>
        <div className="flex flex-col gap-1.5">
          <span className={fieldLabel}>
            Evidencia · {plural(picked.size, 'elegida', 'elegidas')}
          </span>
          <div className="relative">
            <Search className={searchIcon} aria-hidden="true" />
            <input
              type="search"
              className={searchInput}
              value={query}
              placeholder="Buscar nota, tarjeta o cierre…"
              aria-label="Buscar evidencia"
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <ul className="m-0 max-h-[16rem] list-none overflow-auto rounded-md border border-ink/8 p-1">
            {shown.map((opt) => {
              const key = `${opt.kind}:${opt.id}`
              const Icon = KIND_ICON[opt.kind]
              return (
                <li key={key}>
                  <label className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-ink/4">
                    <input
                      type="checkbox"
                      checked={picked.has(key)}
                      onChange={() =>
                        setPicked((prev) => {
                          const next = new Set(prev)
                          if (next.has(key)) next.delete(key)
                          else next.add(key)
                          return next
                        })
                      }
                    />
                    <Icon className="size-3.5 shrink-0 text-ink-faint" aria-hidden="true" />
                    <span className="truncate">{opt.label}</span>
                  </label>
                </li>
              )
            })}
            {!shown.length ? (
              <li className="px-2 py-1.5 text-sm text-ink-soft">Nada coincide.</li>
            ) : null}
          </ul>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className={btnQuiet} onClick={close}>
            Cancelar
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={saving || !name.trim() || !picked.size}
            onClick={save}
          >
            Guardar habilidad
          </button>
        </div>
      </div>
    </dialog>
  )
}

export default SkillEditor
