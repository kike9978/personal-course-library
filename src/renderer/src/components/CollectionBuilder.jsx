import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { Check, ClipboardCopy, Plus, Sparkles, X } from 'lucide-react'
import { Thumb } from './sourceVisuals'
import { useBriefRoundtrip } from '../utils/briefRoundtrip'
import {
  SMART_KINDS,
  normalizeSmartRule,
  sourceDocuments,
  unfiledSources
} from '../../../shared/collections.js'
import { clusterOf, neighborhoodOf } from '../../../shared/playlistSemantic.js'
import {
  buildCollectionBrief,
  looksLikeCollectionReply,
  parseCollectionBrief
} from '../../../shared/collectionBrief.js'
import { sourceKindLabel } from '../../../shared/sources.js'
import { topicKey } from '../../../shared/knowledgeGraph.js'
import { cn } from '../ui/cn'
import {
  badgeAccent,
  badgeNeutral,
  btnCompact,
  btnGhost,
  btnPrimary,
  btnQuiet,
  card,
  chip,
  dialogBody,
  dialogLead,
  dialogShell,
  dialogTitle,
  eyebrow,
  fieldControl,
  fieldLabel,
  segmented,
  segmentedItem
} from '../ui/classes'

/**
 * The smart builder for collections (Fuentes, Phase 5). Local similarity (no model, no network)
 * and a copy-and-paste brief for the person's own chat. It reads and writes only links and
 * collections; course Listas are never touched.
 */

function useNotes() {
  const [notes, setNotes] = useState([])
  useEffect(() => {
    let cancelled = false
    window.api.listAllNotes().then((all) => {
      if (!cancelled) setNotes((all || []).filter((note) => note.sourceId))
    })
    return () => {
      cancelled = true
    }
  }, [])
  return notes
}

/** Links nearest a link or a collection, not already in `exclude`. */
export function SimilarLinks({
  sources,
  collections,
  topics,
  seedId,
  seedIds,
  exclude,
  onAdd,
  onOpen,
  limit = 6
}) {
  const notes = useNotes()
  const docs = useMemo(
    () => sourceDocuments(sources, { topics, notes, collections }),
    [sources, topics, notes, collections]
  )
  const similar = useMemo(() => {
    const ids = seedIds || []
    const query = ids.map((id) => docs.get(id) || '').join('\n')
    return neighborhoodOf(sources, {
      seedKey: seedId || '',
      query: seedId ? '' : query,
      exclude: [...(exclude || []), ...ids],
      limit: limit + (seedId ? 1 : 0),
      keyOf: (source) => source.id,
      docOf: (source) => docs.get(source.id) || '',
      titleOf: (source) => source.title
    }).items.filter((source) => source.id !== seedId)
  }, [sources, docs, seedId, seedIds, exclude, limit])

  if (!similar.length) return null
  return (
    <section className="flex flex-col gap-2">
      <h3 className={eyebrow}>Parecidas</h3>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {similar.map((source) => (
          <li key={source.id} className="flex items-center gap-2">
            <button
              type="button"
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-sm border-0 bg-transparent p-1 text-left hover:bg-cream"
              onClick={() => onOpen?.(source.id)}
            >
              <Thumb source={source} className="aspect-video w-16 shrink-0 rounded-sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-ink">{source.title}</span>
                <span className="block truncate text-xs text-ink-soft">
                  {sourceKindLabel(source.kind)}
                </span>
              </span>
            </button>
            {onAdd ? (
              <button
                type="button"
                className={cn(btnGhost, btnCompact)}
                onClick={() => onAdd(source.id)}
              >
                <Plus aria-hidden="true" className="size-3.5" />
                Añadir
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The rule of a smart collection: kinds, topics, status, how recent, words. */
export function SmartRuleForm({ value, topics, onChange }) {
  const rule = normalizeSmartRule(value) || normalizeSmartRule({})
  const set = (patch) => onChange({ ...rule, ...patch })
  return (
    <div className="flex flex-col gap-3">
      <div>
        <span className={fieldLabel}>Tipo</span>
        <div className="flex flex-wrap gap-1.5">
          {SMART_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              className={chip}
              aria-pressed={rule.kinds.includes(kind)}
              onClick={() =>
                set({
                  kinds: rule.kinds.includes(kind)
                    ? rule.kinds.filter((item) => item !== kind)
                    : [...rule.kinds, kind]
                })
              }
            >
              {sourceKindLabel(kind)}
            </button>
          ))}
        </div>
      </div>
      <div>
        <span className={fieldLabel}>Temas (cualquiera de ellos)</span>
        <div className="flex flex-wrap gap-1.5">
          {topics.length ? (
            topics.map((topic) => (
              <button
                key={topic.id}
                type="button"
                className={chip}
                aria-pressed={rule.topicIds.includes(topic.id)}
                onClick={() =>
                  set({
                    topicIds: rule.topicIds.includes(topic.id)
                      ? rule.topicIds.filter((id) => id !== topic.id)
                      : [...rule.topicIds, topic.id]
                  })
                }
              >
                #{topic.title}
              </button>
            ))
          ) : (
            <span className="text-sm text-ink-soft">Aún no hay temas.</span>
          )}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label>
          <span className={fieldLabel}>Estado</span>
          <select
            className={fieldControl}
            value={rule.status}
            onChange={(event) => set({ status: event.target.value })}
          >
            <option value="">Cualquiera</option>
            <option value="inbox">Bandeja</option>
            <option value="kept">Guardadas</option>
            <option value="archived">Archivadas</option>
          </select>
        </label>
        <label>
          <span className={fieldLabel}>Añadidas en los últimos</span>
          <select
            className={fieldControl}
            value={rule.addedWithinDays || ''}
            onChange={(event) => set({ addedWithinDays: Number(event.target.value) || null })}
          >
            <option value="">Siempre</option>
            <option value="7">7 días</option>
            <option value="30">30 días</option>
            <option value="90">90 días</option>
            <option value="365">Un año</option>
          </select>
        </label>
        <label>
          <span className={fieldLabel}>Con estas palabras</span>
          <input
            className={fieldControl}
            value={rule.text}
            placeholder="título, autor o enlace"
            onChange={(event) => set({ text: event.target.value })}
          />
        </label>
      </div>
    </div>
  )
}

/** Topic names → ids, creating the ones that do not exist yet. */
async function topicIdsFor(titles, topics) {
  const known = new Map(topics.map((topic) => [topicKey(topic.title), topic.id]))
  const ids = new Map()
  for (const title of titles) {
    const key = topicKey(title)
    if (!key) continue
    if (!known.has(key)) {
      const created = await window.api.upsertTopic({ title })
      known.set(key, created.id)
    }
    ids.set(key, known.get(key))
  }
  return ids
}

function SmartBadge({ smart, matches }) {
  return (
    <p className="m-0 flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
      <span className={cn(badgeAccent, 'gap-1')}>
        <Sparkles aria-hidden="true" className="size-3" />
        Inteligente
      </span>
      {smart.topicTitles.map((title) => (
        <span key={title}>#{title}</span>
      ))}
      {smart.kinds.length ? <span>· {smart.kinds.map(sourceKindLabel).join(', ')}</span> : null}
      <span>
        · {matches} {matches === 1 ? 'enlace' : 'enlaces'} ahora, y los que guardes con esos temas
      </span>
    </p>
  )
}

function Proposal({ proposal, sourcesById, matches, onChange, onDrop }) {
  return (
    <li className={cn(card, 'flex flex-col gap-2 p-3', !proposal.include && 'opacity-55')}>
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          className="accent-coral"
          checked={proposal.include}
          aria-label="Crear esta colección"
          onChange={(event) => onChange({ include: event.target.checked })}
        />
        <input
          className={cn(fieldControl, 'h-8 py-0 font-semibold')}
          value={proposal.title}
          aria-label="Nombre"
          onChange={(event) => onChange({ title: event.target.value })}
        />
        {proposal.targetTitle ? (
          <span className="shrink-0 text-xs text-ink-soft">→ {proposal.targetTitle}</span>
        ) : (
          <div className={cn(segmented, 'h-8 shrink-0')}>
            {['list', 'board'].map((layout) => (
              <button
                key={layout}
                type="button"
                className={cn(segmentedItem, 'text-xs')}
                aria-pressed={proposal.layout === layout}
                onClick={() => onChange({ layout })}
              >
                {layout === 'list' ? 'Lista' : 'Tablero'}
              </button>
            ))}
          </div>
        )}
      </div>
      {proposal.smart ? <SmartBadge smart={proposal.smart} matches={matches} /> : null}
      {proposal.description ? (
        <p className="m-0 text-sm text-ink-soft">{proposal.description}</p>
      ) : null}
      {proposal.items.length ? (
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {proposal.items.map((item) => {
            const source = sourcesById.get(item.sourceId)
            if (!source) return null
            return (
              <li
                key={item.sourceId}
                className="inline-flex max-w-[16rem] items-center gap-1 rounded-full border border-ink/10 bg-surface py-0.5 pr-1 pl-2.5 text-xs"
                title={item.note || source.title}
              >
                <span className="truncate">{source.title}</span>
                <button
                  type="button"
                  className="grid size-5 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-ink-faint hover:bg-cream hover:text-ink"
                  aria-label={`Quitar ${source.title}`}
                  onClick={() => onDrop(item.sourceId)}
                >
                  <X aria-hidden="true" className="size-3" />
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </li>
  )
}

/** Topics the answer gives to links that had none. Each can be dropped before applying. */
function TopicReview({ assignments, sourcesById, existing, onChange }) {
  const [open, setOpen] = useState(false)
  const included = assignments.filter((row) => row.include)
  const fresh = new Set()
  for (const row of included) {
    for (const title of row.titles) if (!existing.has(topicKey(title))) fresh.add(title)
  }
  return (
    <section className={cn(card, 'flex flex-col gap-2 p-3')}>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="checkbox"
          className="accent-coral"
          aria-label="Poner estos temas"
          checked={included.length === assignments.length}
          onChange={(event) =>
            onChange(assignments.map((row) => ({ ...row, include: event.target.checked })))
          }
        />
        <span className="text-sm font-semibold">
          Temas para {included.length} {included.length === 1 ? 'enlace' : 'enlaces'} sin temas
        </span>
        {fresh.size ? (
          <span className="text-xs text-ink-soft">
            · {fresh.size} {fresh.size === 1 ? 'tema nuevo' : 'temas nuevos'}:{' '}
            {[...fresh]
              .slice(0, 6)
              .map((t) => `#${t}`)
              .join(' ')}
            {fresh.size > 6 ? '…' : ''}
          </span>
        ) : null}
        <button
          type="button"
          className={cn(btnQuiet, btnCompact, 'ml-auto')}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Ocultar' : 'Ver uno por uno'}
        </button>
      </div>
      {open ? (
        <ul className="m-0 flex max-h-[14rem] list-none flex-col gap-1 overflow-auto p-0">
          {assignments.map((row, index) => (
            <li key={row.sourceId} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-coral"
                checked={row.include}
                aria-label="Poner estos temas"
                onChange={(event) =>
                  onChange(
                    assignments.map((item, i) =>
                      i === index ? { ...item, include: event.target.checked } : item
                    )
                  )
                }
              />
              <span className="min-w-0 flex-1 truncate">
                {sourcesById.get(row.sourceId)?.title}
              </span>
              <span className="flex shrink-0 flex-wrap gap-1">
                {row.titles.map((title) => (
                  <span key={title} className={badgeNeutral}>
                    #{title}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

const DETAILS_HINT =
  'Ej.: separa referencias de pintura y de 3D; los videos de Blender como lista para ver en orden; lo de cocina aparte. Pon temas a lo que no tenga.'

/**
 * "Organizar fuentes". By default with the person's own chat: one text box, one brief, one
 * answer that brings topics for untagged links and several collections (mostly smart ones).
 * "Rápido" groups the unfiled links locally instead. Nothing is saved until "Aplicar".
 */
export function CollectionBuilder({
  sources,
  collections,
  topics,
  onClose,
  onCreated,
  initialTab = 'chat'
}) {
  const dialogRef = useRef(null)
  const notes = useNotes()
  const [tab, setTab] = useState(initialTab)
  const [details, setDetails] = useState('')
  const [proposals, setProposals] = useState([])
  const [assignments, setAssignments] = useState([])
  const [rest, setRest] = useState([])
  const [error, setError] = useState('')
  const [skips, setSkips] = useState([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    const frame = requestAnimationFrame(() => dialog && !dialog.open && dialog.showModal())
    return () => cancelAnimationFrame(frame)
  }, [])

  const sourcesById = useMemo(
    () => new Map(sources.map((source) => [source.id, source])),
    [sources]
  )
  const existingTopics = useMemo(
    () => new Set(topics.map((topic) => topicKey(topic.title))),
    [topics]
  )
  const loose = useMemo(() => unfiledSources(sources, collections), [sources, collections])
  const untagged = useMemo(
    () => sources.filter((source) => !(source.topicIds || []).length),
    [sources]
  )
  const docs = useMemo(
    () => sourceDocuments(sources, { topics, notes, collections }),
    [sources, topics, notes, collections]
  )

  // Quick: local grouping of the unfiled links, one proposal per shared subject.
  const groupLoose = () => {
    const { groups, rest: left } = clusterOf(loose, {
      keyOf: (source) => source.id,
      docOf: (source) => docs.get(source.id) || '',
      titleOf: (source) => source.title,
      fallbackTitle: 'Enlaces parecidos',
      maxGroups: 8,
      minSize: 2,
      prefer: 'common'
    })
    const usable = groups.filter((group) => group.items.length >= 2)
    setAssignments([])
    setProposals(
      usable.map((group, index) => ({
        key: `g${index}`,
        include: true,
        title: group.title,
        description: '',
        smart: null,
        layout: group.items.every((s) => s.kind === 'youtube') ? 'list' : 'board',
        items: group.items.map((source) => ({ sourceId: source.id, note: '' }))
      }))
    )
    setRest([...left, ...groups.filter((group) => group.items.length < 2).flatMap((g) => g.items)])
    setError(usable.length ? '' : 'No salieron grupos claros. Prueba con tu chat.')
  }

  useEffect(() => {
    if (tab === 'quick') groupLoose()
    // Regroup when the links or their notes change, not on every proposal edit.
  }, [tab, loose, docs])

  // With the person's chat: every link goes in, so untagged ones can get topics.
  const roundtrip = useBriefRoundtrip({
    kind: 'collections',
    accepts: (text) => looksLikeCollectionReply(text),
    active: tab === 'chat'
  })
  const { copy, copied, copyNote, paste, setPaste, detected, done } = roundtrip

  const copyBrief = () =>
    copy(buildCollectionBrief({ sources, collections, topics, notes, details }))

  // Read the answer as soon as it is pasted (or picked up from the clipboard).
  useEffect(() => {
    if (tab !== 'chat' || !paste.trim()) return
    const parsed = parseCollectionBrief(paste, sources, { collections })
    setSkips(parsed.skips || [])
    if (!parsed.ok) {
      setError(parsed.error)
      setProposals([])
      setAssignments([])
      return
    }
    setError('')
    setAssignments(parsed.topics.map((row) => ({ ...row, include: true })))
    setProposals([
      ...parsed.create.map((row, index) => ({ key: `c${index}`, include: true, ...row })),
      ...parsed.add.map((row, index) => ({
        key: `a${index}`,
        include: true,
        title: row.title,
        targetId: row.id,
        targetTitle: row.title,
        description: '',
        smart: null,
        items: row.items
      }))
    ])
    setRest([])
    // Parse only when the answer text changes.
  }, [paste, tab])

  // How many links a smart proposal would hold now, counting the topics about to be added.
  const matchesNow = (smart) => {
    const added = new Map(
      assignments
        .filter((row) => row.include)
        .map((row) => [row.sourceId, row.titles.map(topicKey)])
    )
    const titleOfId = new Map(topics.map((topic) => [topic.id, topicKey(topic.title)]))
    const wanted = new Set(smart.topicTitles.map(topicKey))
    return sources.filter((source) => {
      if (smart.kinds.length && !smart.kinds.includes(source.kind)) return false
      if (!wanted.size) return true
      const keys = [
        ...(source.topicIds || []).map((id) => titleOfId.get(id)),
        ...(added.get(source.id) || [])
      ]
      return keys.some((key) => wanted.has(key))
    }).length
  }

  const accepted = proposals.filter(
    (proposal) => proposal.include && (proposal.items.length || proposal.smart)
  )
  const acceptedTopics = assignments.filter((row) => row.include)
  const total = accepted.length + (acceptedTopics.length ? 1 : 0)

  const apply = async () => {
    setSaving(true)
    try {
      const titles = [
        ...acceptedTopics.flatMap((row) => row.titles),
        ...accepted.flatMap((proposal) => proposal.smart?.topicTitles || [])
      ]
      const ids = await topicIdsFor(titles, topics)
      for (const row of acceptedTopics) {
        const source = sourcesById.get(row.sourceId)
        if (!source || (source.topicIds || []).length) continue
        await window.api.updateSource({
          id: row.sourceId,
          topicIds: row.titles.map((title) => ids.get(topicKey(title))).filter(Boolean)
        })
      }
      for (const proposal of accepted) {
        if (proposal.targetId) {
          await window.api.upsertSourceCollection({
            id: proposal.targetId,
            add: proposal.items.map((item) => item.sourceId)
          })
          for (const item of proposal.items.filter((entry) => entry.note)) {
            await window.api.upsertSourceCollection({
              id: proposal.targetId,
              caption: { sourceId: item.sourceId, note: item.note }
            })
          }
          continue
        }
        await window.api.upsertSourceCollection({
          title: proposal.title.trim() || 'Colección',
          description: proposal.description || '',
          layout: proposal.layout || 'list',
          items: proposal.items,
          ...(proposal.smart
            ? {
                smart: {
                  topicIds: proposal.smart.topicTitles
                    .map((title) => ids.get(topicKey(title)))
                    .filter(Boolean),
                  kinds: proposal.smart.kinds
                }
              }
            : {})
        })
      }
      if (tab === 'chat') done()
      const parts = []
      if (acceptedTopics.length) parts.push(`temas en ${acceptedTopics.length} enlaces`)
      const made = accepted.length
      if (made) parts.push(made === 1 ? '1 colección' : `${made} colecciones`)
      toast.success(`Listo: ${parts.join(' y ')}`)
      onCreated?.()
      close()
    } catch (err) {
      toast.error(err?.message || 'No se pudo guardar')
    } finally {
      setSaving(false)
    }
  }

  const close = () => {
    dialogRef.current?.close()
    onClose?.()
  }

  const update = (key, patch) =>
    setProposals((list) => list.map((item) => (item.key === key ? { ...item, ...patch } : item)))
  const dropItem = (key, sourceId) =>
    setProposals((list) =>
      list.map((item) =>
        item.key === key
          ? { ...item, items: item.items.filter((entry) => entry.sourceId !== sourceId) }
          : item
      )
    )

  const reviewing = proposals.length > 0 || assignments.length > 0

  return (
    <dialog ref={dialogRef} className={cn(dialogShell, 'max-w-[46rem]')} onClose={onClose}>
      <div className={dialogBody}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className={dialogTitle}>Organizar fuentes</h2>
            <p className={dialogLead}>
              Tu chat propone colecciones (las inteligentes se llenan solas con lo que guardes
              después) y pone temas a los {untagged.length} enlaces que no tienen. No toca tus
              cursos ni tus Listas. Nada se guarda hasta que pulses Aplicar.
            </p>
          </div>
          <button type="button" className={btnGhost} onClick={close}>
            Cerrar
          </button>
        </div>

        <div className={cn(segmented, 'self-start')} role="group" aria-label="Cómo">
          <button
            type="button"
            className={segmentedItem}
            aria-pressed={tab === 'chat'}
            onClick={() => {
              setTab('chat')
              setProposals([])
              setAssignments([])
              setRest([])
              setError('')
            }}
          >
            <ClipboardCopy aria-hidden="true" />
            Con tu chat
          </button>
          <button
            type="button"
            className={segmentedItem}
            aria-pressed={tab === 'quick'}
            onClick={() => setTab('quick')}
          >
            <Sparkles aria-hidden="true" />
            Rápido, sin chat
          </button>
        </div>

        {tab === 'chat' ? (
          <div className="flex flex-col gap-3">
            <label>
              <span className={fieldLabel}>Qué quieres, con tus palabras (opcional)</span>
              <textarea
                className={cn(fieldControl, 'min-h-[5.5rem] resize-y')}
                value={details}
                maxLength={2000}
                placeholder={DETAILS_HINT}
                onChange={(event) => setDetails(event.target.value)}
              />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={btnPrimary} onClick={copyBrief}>
                {copied ? <Check aria-hidden="true" className="size-4" /> : null}
                {copied ? 'Copiado' : `Copiar encargo (${sources.length} enlaces)`}
              </button>
              <span className="text-xs text-ink-soft">
                Pégalo en tu chat y copia su respuesta: la leo sola al volver aquí.
              </span>
              {copyNote ? <span className="text-sm text-coral-deep">{copyNote}</span> : null}
            </div>
            <details open={Boolean(paste) && !reviewing}>
              <summary className="cursor-pointer text-sm text-ink-soft">
                {detected ? 'Respuesta tomada del portapapeles' : 'Pegar la respuesta a mano'}
              </summary>
              <textarea
                className={cn(fieldControl, 'mt-2 min-h-[6rem] font-mono text-xs')}
                value={paste}
                placeholder='El JSON con "brief": "fuentes"'
                aria-label="Respuesta del chat"
                onChange={(event) => setPaste(event.target.value)}
              />
            </details>
          </div>
        ) : null}

        {error ? <p className="m-0 text-sm font-semibold text-coral-deep">{error}</p> : null}
        {skips.length ? (
          <details className="text-xs text-ink-soft">
            <summary>{skips.length} filas quedaron fuera</summary>
            <ul className="mt-1">
              {skips.map((skip, index) => (
                <li key={index}>{skip}</li>
              ))}
            </ul>
          </details>
        ) : null}

        {assignments.length ? (
          <TopicReview
            assignments={assignments}
            sourcesById={sourcesById}
            existing={existingTopics}
            onChange={setAssignments}
          />
        ) : null}
        {proposals.length ? (
          <ul className="m-0 flex max-h-[46vh] list-none flex-col gap-2 overflow-auto p-0">
            {proposals.map((proposal) => (
              <Proposal
                key={proposal.key}
                proposal={proposal}
                sourcesById={sourcesById}
                matches={proposal.smart ? matchesNow(proposal.smart) : 0}
                onChange={(patch) => update(proposal.key, patch)}
                onDrop={(sourceId) => dropItem(proposal.key, sourceId)}
              />
            ))}
          </ul>
        ) : null}
        {rest.length && tab === 'quick' ? (
          <p className="m-0 text-xs text-ink-soft">
            Sin grupo claro: {rest.length} {rest.length === 1 ? 'enlace' : 'enlaces'}. Quedan como
            están.
          </p>
        ) : null}

        <div className="flex justify-end gap-2">
          <button type="button" className={btnQuiet} onClick={close}>
            Cancelar
          </button>
          <button type="button" className={btnPrimary} disabled={!total || saving} onClick={apply}>
            {total ? 'Aplicar' : 'Nada que aplicar aún'}
          </button>
        </div>
      </div>
    </dialog>
  )
}
