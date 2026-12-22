import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { CircleAlert, Check, ClipboardCopy } from 'lucide-react'
import { useBriefRoundtrip } from '../../utils/briefRoundtrip'
import {
  looksLikeToolkitReply,
  MAX_TOPIC,
  parseToolkitBrief,
  planToolkitBrief
} from '../../../../shared/toolkitBrief.js'
import { artTint, SKILL_TYPES } from '../../../../shared/toolkit.js'
import EffectText from './EffectText'
import { plural } from './toolkitUi'
import { cn } from '../../ui/cn'
import {
  btnGhost,
  btnPrimary,
  btnQuiet,
  dialogBody,
  dialogShell,
  dialogTitle,
  dialogLead,
  fieldControl,
  fieldLabel,
  selectControl
} from '../../ui/classes'

/** Buckets with material that is new since their last brief (or never briefed). */
function freshBuckets(buckets, lastBriefAt) {
  const active = buckets.filter((bucket) => bucket.active)
  const fresh = active.filter((bucket) => !lastBriefAt?.[bucket.key] || !bucket.skills.length)
  return fresh.length ? fresh : active
}

function ScopeRow({ bucket, checked, onToggle }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-sm px-2 py-1.5 hover:bg-ink/4">
      <input type="checkbox" checked={checked} onChange={onToggle} />
      <span
        className="size-2.5 shrink-0 rounded-full"
        style={{ background: artTint(bucket.key) }}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 truncate text-sm text-ink">{bucket.name}</span>
      <span className="shrink-0 text-xs text-ink-soft">
        {[
          plural(bucket.noteCount, 'nota', 'notas'),
          plural(bucket.cardCount, 'tarjeta', 'tarjetas'),
          bucket.skills.length ? plural(bucket.skills.length, 'habilidad', 'habilidades') : null
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
    </label>
  )
}

/**
 * Where a proposed card goes, and how sure we are. Program cards show the feature they rely on
 * and, when no source mentions it, a soft warning (never a block: notes are terse). Any card can
 * move between its program and a Fundamentos topic.
 */
function Placement({ row, onChange }) {
  if (row.scope === 'topic') {
    return (
      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
        <span className="rounded-full bg-ink/5 px-2 py-0.5 font-medium text-ink">
          General · Fundamentos
        </span>
        <input
          className={cn(fieldControl, 'h-7 w-40 py-0.5 text-xs')}
          value={row.topic}
          list="tk-topics"
          maxLength={MAX_TOPIC}
          aria-label="Tema"
          placeholder="Tema"
          onChange={(event) => onChange({ topic: event.target.value })}
        />
        <button
          type="button"
          className="underline-offset-2 hover:text-ink hover:underline"
          onClick={() => onChange({ scope: 'program' })}
        >
          Es de {row.program}
        </button>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
      {row.anchor ? <span>Usa {row.anchor}</span> : <span>Sin función indicada</span>}
      {row.proof === 'missing' ? (
        <span
          className="inline-flex items-center gap-1 rounded-full bg-warn px-2 py-0.5 font-medium text-warn-text"
          title={`Ninguna de sus fuentes menciona ${row.anchor || row.program}. Puede ser normal si tus notas son breves.`}
        >
          <CircleAlert className="size-3" aria-hidden="true" />
          Sin confirmar en tus notas
        </span>
      ) : row.proof === 'found' ? (
        <span className="inline-flex items-center gap-1 text-teal">
          <Check className="size-3" aria-hidden="true" />
          En tus notas
        </span>
      ) : null}
      <button
        type="button"
        className="underline-offset-2 hover:text-ink hover:underline"
        onClick={() => onChange({ scope: 'topic', topic: row.topic || '' })}
      >
        Es general
      </button>
    </div>
  )
}

function ReviewRow({ row, onChange }) {
  const merge = row.action === 'merge'
  const rewrite = row.action === 'rewrite'
  return (
    <li className="flex items-start gap-3 border-b border-ink/6 py-2 last:border-b-0">
      <input
        type="checkbox"
        className="mt-2"
        checked={row.include}
        aria-label={`Incluir ${row.name}`}
        onChange={(event) => onChange({ include: event.target.checked })}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {merge ? (
          <p className="m-0 text-sm text-ink">
            <span className="font-medium">{row.name}</span>{' '}
            <span className="text-ink-soft">
              · +{plural(row.evidence.length, 'evidencia', 'evidencias')}
            </span>
          </p>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <input
                className={cn(fieldControl, 'h-8 py-1 text-sm font-medium')}
                value={row.name}
                maxLength={60}
                aria-label="Nombre de la habilidad"
                onChange={(event) => onChange({ name: event.target.value })}
              />
              <select
                className={cn(selectControl, 'h-8 shrink-0')}
                value={row.type}
                aria-label="Tipo"
                onChange={(event) => onChange({ type: event.target.value })}
              >
                {SKILL_TYPES.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.label}
                  </option>
                ))}
              </select>
            </div>
            {rewrite ? (
              <p className="m-0 text-xs text-ink-faint">Antes: {row.previousName}</p>
            ) : null}
            {row.scope ? <Placement row={row} onChange={onChange} /> : null}
            <p className="m-0 text-sm leading-snug text-ink">
              <EffectText text={row.summary} fallback="Sin efecto" />
            </p>
            <p className="m-0 text-xs text-ink-soft">
              {[
                ...(row.keywords || []).map((kw) => kw.term),
                rewrite
                  ? row.evidence.length
                    ? `+${plural(row.evidence.length, 'evidencia', 'evidencias')}`
                    : null
                  : plural(row.evidence.length, 'evidencia', 'evidencias')
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </>
        )}
      </div>
    </li>
  )
}

/**
 * Generar habilidades: choose programs, copy the brief, paste the chat's answer, review, save.
 * Calls onClose(savedIds) so the page can play the booster with what was saved.
 */
function ToolkitBuilder({ buckets, unassigned, toolkit, initialIds, onClose }) {
  const dialogRef = useRef(null)
  const all = useMemo(() => [...buckets.programs, ...buckets.media], [buckets])
  const [selected, setSelected] = useState(() => {
    if (initialIds?.length) return new Set(initialIds)
    return new Set(freshBuckets(all, toolkit?.lastBriefAt).map((bucket) => bucket.id))
  })
  const [includeLoose, setIncludeLoose] = useState(false)
  const [rewrite, setRewrite] = useState(false)
  const [rows, setRows] = useState([])
  const [error, setError] = useState('')
  const [skips, setSkips] = useState([])
  const [saving, setSaving] = useState(false)
  const [copiedParts, setCopiedParts] = useState(() => new Set())
  const [savedCount, setSavedCount] = useState(0)
  const savedIds = useRef([])

  useEffect(() => {
    const dialog = dialogRef.current
    const frame = requestAnimationFrame(() => dialog && !dialog.open && dialog.showModal())
    return () => cancelAnimationFrame(frame)
  }, [])

  const chosen = useMemo(() => all.filter((bucket) => selected.has(bucket.id)), [all, selected])
  const savedInScope = chosen.reduce((sum, bucket) => sum + bucket.skills.length, 0)
  const plan = useMemo(
    () =>
      planToolkitBrief({
        buckets: chosen,
        unassigned: includeLoose ? unassigned : [],
        skills: toolkit?.skills || [],
        rewrite: rewrite && savedInScope > 0
      }),
    [chosen, includeLoose, unassigned, toolkit, rewrite, savedInScope]
  )

  const roundtrip = useBriefRoundtrip({
    kind: 'toolkit',
    accepts: (text) => looksLikeToolkitReply(text),
    active: chosen.length > 0
  })
  const { copy, copied, copyNote, paste, setPaste, detected, done } = roundtrip

  useEffect(() => {
    setCopiedParts(new Set())
  }, [plan])

  useEffect(() => {
    if (!paste.trim()) {
      setRows([])
      setError('')
      setSkips([])
      return
    }
    const parsed = parseToolkitBrief(paste, plan, {
      skills: toolkit?.skills || [],
      dismissed: toolkit?.dismissed || []
    })
    setSkips(parsed.skips || [])
    setError(parsed.ok ? '' : parsed.error)
    setRows(parsed.ok ? parsed.rows.map((row, i) => ({ ...row, key: i, include: true })) : [])
    // Parse only when the answer or the scope changes.
  }, [paste, plan])

  const closed = useRef(false)
  const close = () => {
    if (closed.current) return
    closed.current = true
    dialogRef.current?.close()
    onClose?.(savedIds.current)
  }

  const copyPart = async (index) => {
    if (await copy(plan.parts[index])) {
      setCopiedParts((prev) => new Set(prev).add(index))
    }
  }

  const accepted = rows.filter(
    (row) =>
      row.include &&
      (row.action === 'merge' ||
        (row.name.trim() && (row.scope !== 'topic' || String(row.topic || '').trim())))
  )
  // Topics to suggest when a card moves to Fundamentos: saved ones and those in this reply.
  const topicOptions = useMemo(() => {
    const names = new Map()
    for (const skill of toolkit?.skills || []) {
      if (skill.scope === 'topic') names.set(skill.program.toLowerCase(), skill.program)
    }
    for (const row of rows) {
      if (row.topic) names.set(row.topic.toLowerCase(), row.topic)
    }
    return [...names.values()].sort((a, b) => a.localeCompare(b, 'es'))
  }, [toolkit, rows])

  const save = async () => {
    setSaving(true)
    try {
      const result = await window.api.saveToolkitRows({
        rows: accepted.map((row) => ({ ...row, name: row.name.trim() })),
        programs: plan.programs.map((program) => program.name)
      })
      const ids = [
        ...(result?.added || []),
        ...(result?.merged || []),
        ...(result?.rewritten || [])
      ]
      savedIds.current = [...savedIds.current, ...ids]
      setSavedCount((n) => n + ids.length)
      done()
      setPaste('')
      setRows([])
      if (plan.parts.length <= 1) {
        close()
        return
      }
      toast.success(
        `Guardadas ${plural(ids.length, 'habilidad', 'habilidades')}. Sigue con otra parte.`
      )
    } catch (err) {
      toast.error(err?.message || 'No se pudo guardar')
    } finally {
      setSaving(false)
    }
  }

  const toggle = (id) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const groups = useMemo(() => {
    const map = new Map()
    for (const row of rows) {
      if (!map.has(row.program)) map.set(row.program, [])
      map.get(row.program).push(row)
    }
    return [...map]
  }, [rows])

  const sourceCount = plan.refs.size
  const multi = plan.parts.length > 1

  return (
    <dialog ref={dialogRef} className={cn(dialogShell, 'max-w-[44rem]')} onClose={close}>
      <div className={dialogBody}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className={dialogTitle}>Generar habilidades</h2>
            <p className={dialogLead}>
              Tu chat lee tus notas, tarjetas y cierres de cada programa y propone las habilidades
              que ya tienes, cada una con las notas de donde sale. Nada se guarda hasta que pulses
              Guardar.
            </p>
          </div>
          <button type="button" className={btnGhost} onClick={close}>
            Cerrar
          </button>
        </div>

        <section className="flex flex-col gap-1">
          <span className={fieldLabel}>1. Alcance</span>
          <div
            className={cn(
              'overflow-auto rounded-md border border-ink/8 p-1',
              rows.length ? 'max-h-[6.5rem]' : 'max-h-[14rem]'
            )}
          >
            {all
              .filter((bucket) => bucket.active)
              .map((bucket) => (
                <ScopeRow
                  key={bucket.id}
                  bucket={bucket}
                  checked={selected.has(bucket.id)}
                  onToggle={() => toggle(bucket.id)}
                />
              ))}
          </div>
          {unassigned.length ? (
            <label className="flex cursor-pointer items-center gap-2 px-2 pt-1 text-sm text-ink-soft">
              <input
                type="checkbox"
                checked={includeLoose}
                onChange={(event) => setIncludeLoose(event.target.checked)}
              />
              Incluir {plural(unassigned.length, 'nota sin programa', 'notas sin programa')} (el
              chat las reparte)
            </label>
          ) : null}
        </section>

        <section className="flex flex-col gap-2">
          <span className={fieldLabel}>
            2. Copiar encargo · {plural(chosen.length, 'programa', 'programas')},{' '}
            {plural(sourceCount, 'fuente', 'fuentes')}
            {multi ? ` · ${plan.parts.length} partes` : ''}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {plan.parts.map((_, index) => (
              <button
                key={index}
                type="button"
                className={index === 0 && !copiedParts.size ? btnPrimary : btnGhost}
                disabled={!chosen.length || !sourceCount}
                onClick={() => copyPart(index)}
              >
                {copiedParts.has(index) ? (
                  <Check className="size-4" aria-hidden="true" />
                ) : (
                  <ClipboardCopy className="size-4" aria-hidden="true" />
                )}
                {multi ? `Parte ${index + 1}` : copied ? 'Copiado' : 'Copiar encargo'}
              </button>
            ))}
            <span className="text-xs text-ink-soft">
              Pégalo en tu chat y copia su respuesta: la leo sola al volver aquí.
            </span>
          </div>
          {savedInScope ? (
            <label className="flex cursor-pointer items-start gap-2 text-sm text-ink-soft">
              <input
                type="checkbox"
                className="mt-1"
                checked={rewrite}
                onChange={(event) => setRewrite(event.target.checked)}
              />
              <span>
                Reescribir las {plural(savedInScope, 'habilidad guardada', 'habilidades guardadas')}{' '}
                con nombre y efecto de juego (conservan su evidencia)
              </span>
            </label>
          ) : null}
          {copyNote ? <span className="text-sm text-coral-deep">{copyNote}</span> : null}
        </section>

        <section className="flex flex-col gap-2">
          <details open={Boolean(paste) && !rows.length}>
            <summary className="cursor-pointer text-sm text-ink-soft">
              3. {detected ? 'Respuesta tomada del portapapeles' : 'Pegar la respuesta a mano'}
            </summary>
            <textarea
              className={cn(fieldControl, 'mt-2 min-h-[6rem] font-mono text-xs')}
              value={paste}
              placeholder='El JSON con "brief": "habilidades"'
              aria-label="Respuesta del chat"
              onChange={(event) => setPaste(event.target.value)}
            />
          </details>
          {error ? <p className="m-0 text-sm font-semibold text-coral-deep">{error}</p> : null}
          {skips.length ? (
            <details className="text-xs text-ink-soft">
              <summary>{plural(skips.length, 'fila quedó fuera', 'filas quedaron fuera')}</summary>
              <ul className="mt-1">
                {skips.map((skip, index) => (
                  <li key={index}>{skip}</li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>

        {groups.length ? (
          <section className="flex max-h-[40vh] flex-col gap-3 overflow-auto">
            <datalist id="tk-topics">
              {topicOptions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            {groups.map(([program, list]) => (
              <div key={program}>
                <p className="m-0 mb-1 text-sm font-semibold text-ink">{program}</p>
                <ul className="m-0 list-none p-0">
                  {list.map((row) => (
                    <ReviewRow
                      key={row.key}
                      row={row}
                      onChange={(patch) =>
                        setRows((prev) =>
                          prev.map((item) => (item.key === row.key ? { ...item, ...patch } : item))
                        )
                      }
                    />
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ) : null}

        <div className="flex items-center justify-end gap-2">
          {savedCount ? (
            <span className="mr-auto text-xs text-ink-soft">
              Ya guardadas: {plural(savedCount, 'habilidad', 'habilidades')}
            </span>
          ) : null}
          <button type="button" className={btnQuiet} onClick={close}>
            {savedCount ? 'Abrir sobre' : 'Cancelar'}
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={!accepted.length || saving}
            onClick={save}
          >
            {accepted.length
              ? `Guardar ${plural(accepted.length, 'habilidad', 'habilidades')}`
              : 'Nada que guardar aún'}
          </button>
        </div>
      </div>
    </dialog>
  )
}

export default ToolkitBuilder
