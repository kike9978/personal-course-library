import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'react-hot-toast'
import {
  ArrowLeft,
  Check,
  GalleryVerticalEnd,
  ImageOff,
  Inbox,
  NotebookPen,
  PlayCircle,
  Plus,
  Sparkles
} from 'lucide-react'
import AppHeader from '../AppHeader'
import Binder from './Binder'
import BoosterReveal from './BoosterReveal'
import SkillCard from './SkillCard'
import SkillInspector from './SkillInspector'
import SkillEditor from './SkillEditor'
import ToolkitArt, { ART_FILES } from './ToolkitArt'
import ToolkitBuilder from './ToolkitBuilder'
import { cardPlain, leveledUp, levelRank, markSeen, plural } from './toolkitUi'
import { askConfirm } from '../../utils/askConfirm'
import {
  artSlots,
  artTint,
  ART_SIZES,
  binderArtPaths,
  buildToolkitBuckets,
  courseKey,
  uiArtPaths
} from '../../../../shared/toolkit.js'
import { noteTextTitle } from '../../../../shared/knowledgeGraph.js'
import { formatClock } from '../../../../shared/flashcardCards.js'
import { cn } from '../../ui/cn'
import {
  btnCompact,
  btnGhost,
  btnOn,
  btnPrimary,
  cardLg,
  eyebrow,
  pageShell
} from '../../ui/classes'
import './toolkit.css'

/** Cards past this many appear without the deal animation (each dealt card is a 3D layer). */
const DEAL_LIMIT = 12
const MATERIAL_SHOWN = 80

function BinderGrid({ title, hint, buckets, onOpen }) {
  if (!buckets.length) return null
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h2 className="m-0 font-display text-lg font-bold tracking-tight text-ink">{title}</h2>
        <span className="text-xs text-ink-faint">{buckets.length}</span>
        {hint ? <span className="text-xs text-ink-soft">· {hint}</span> : null}
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-x-6 gap-y-7">
        {buckets.map((bucket, i) => (
          <Binder key={bucket.id} bucket={bucket} index={i} onOpen={onOpen} />
        ))}
      </div>
    </section>
  )
}

function ArtPending({ buckets }) {
  const slots = useMemo(() => artSlots(buckets, ART_FILES), [buckets])
  const missing = slots.filter((slot) => !slot.done).length
  return (
    <section className={cn(cardLg, 'flex flex-col gap-3 p-4')}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 text-sm font-semibold text-ink">Arte pendiente</h2>
        <span className="text-xs text-ink-soft">
          {missing} de {slots.length} por dibujar · carpeta{' '}
          <code>src/renderer/src/assets/toolkit-art/</code>
        </span>
      </div>
      <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-x-4 gap-y-1 p-0 text-xs">
        {slots.map((slot) => (
          <li key={slot.path} className="flex items-center gap-2">
            {slot.done ? (
              <Check className="size-3.5 text-teal" aria-label="Listo" />
            ) : (
              <ImageOff className="size-3.5 text-ink-faint" aria-label="Falta" />
            )}
            <code className={slot.done ? 'text-ink-faint line-through' : 'text-ink'}>
              {slot.path}
            </code>
            <span className="text-ink-faint">
              {slot.width}×{slot.height}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** One note or flashcard in the binder's material list, with a jump to its lesson moment. */
function MaterialRow({ item, index, onOpenNote, onOpenLesson }) {
  const note = item.kind === 'note'
  const data = item.item
  const title = note ? noteTextTitle(data) || 'Nota' : cardPlain(data, 120) || 'Tarjeta'
  const lesson = note
    ? data.coursePath && data.lessonRelativePath
      ? { coursePath: data.coursePath, lessonRelativePath: data.lessonRelativePath }
      : null
    : data.coursePath && data.lessonPath
      ? { coursePath: data.coursePath, lessonRelativePath: data.lessonPath }
      : null
  const where = [
    note ? data.lessonTitle : data.lesson,
    typeof data.timeSec === 'number' ? formatClock(data.timeSec) : '',
    !note && data.known ? 'dominada' : ''
  ]
    .filter(Boolean)
    .join(' · ')
  const Icon = note ? NotebookPen : GalleryVerticalEnd
  const open = () => {
    if (note) onOpenNote?.(data)
    else if (lesson) onOpenLesson?.({ ...lesson, timeSec: data.timeSec })
  }
  return (
    <li
      className="tk-rise flex items-center gap-3 border-b border-ink/6 py-2 last:border-b-0"
      style={{ '--i': Math.min(index, 20) }}
    >
      <Icon className="size-4 shrink-0 text-ink-faint" aria-label={note ? 'Nota' : 'Tarjeta'} />
      <button
        type="button"
        className="min-w-0 flex-1 truncate text-left text-sm text-ink hover:text-coral-deep disabled:hover:text-ink"
        disabled={!note && !lesson}
        onClick={open}
      >
        {title}
      </button>
      {where ? (
        <span className="hidden max-w-[40%] shrink-0 truncate text-xs text-ink-faint sm:block">
          {where}
        </span>
      ) : null}
      {lesson ? (
        <button
          type="button"
          className={cn(btnGhost, btnCompact)}
          aria-label={`Ir a la lección de ${title}`}
          onClick={() => onOpenLesson?.({ ...lesson, timeSec: data.timeSec })}
        >
          <PlayCircle className="size-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </li>
  )
}

const COURSES_SHOWN = 6

/**
 * The courses behind a binder. A program can be listed on dozens of courses, so only the ones
 * your notes, flashcards or cierres come from are shown, busiest first; the full list is one
 * click away.
 */
function CourseStrip({ bucket }) {
  const [open, setOpen] = useState(false)
  const used = useMemo(() => {
    const counts = new Map()
    for (const item of [...bucket.notes, ...bucket.cards, ...bucket.cierres]) {
      const key = courseKey(item?.coursePath)
      if (key) counts.set(key, (counts.get(key) || 0) + 1)
    }
    return bucket.courses
      .map((course) => ({ course, n: counts.get(courseKey(course.path)) || 0 }))
      .filter((entry) => entry.n)
      .sort((a, b) => b.n - a.n)
  }, [bucket])
  const total = bucket.courses.length
  if (!total) return null
  const shown = used.slice(0, COURSES_SHOWN)

  return (
    <div className="flex flex-col gap-2">
      {shown.length ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {shown.map(({ course, n }) => (
            <span
              key={course.path}
              className="flex max-w-[18rem] items-center gap-1.5 rounded-full border border-ink/10 bg-surface px-2.5 py-0.5 text-xs text-ink-soft"
              title={course.title}
            >
              <span className="truncate">{course.title}</span>
              <span className="shrink-0 text-ink-faint">{n}</span>
            </span>
          ))}
          {used.length > shown.length ? (
            <span className="text-xs text-ink-faint">+{used.length - shown.length} más</span>
          ) : null}
        </div>
      ) : null}
      {total > shown.length ? (
        <button
          type="button"
          className="self-start text-xs text-ink-soft underline-offset-2 hover:text-ink hover:underline"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open
            ? 'Ocultar cursos'
            : `${plural(total, 'curso usa', 'cursos usan')} ${bucket.name}${
                used.length ? ` · ${used.length} con material` : ''
              } · Ver todos`}
        </button>
      ) : null}
      {open ? (
        <ul className="m-0 max-h-[14rem] list-none columns-[14rem] gap-6 overflow-auto p-0 text-xs text-ink-soft">
          {bucket.courses.map((course) => (
            <li key={course.path} className="truncate py-0.5" title={course.title}>
              {course.title}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function SealedCta({ bucket, onGenerate }) {
  return (
    <section className={cn(cardLg, 'tk-rise flex items-center gap-6 p-5 max-[700px]:flex-col')}>
      <button
        type="button"
        className="tk-pack !m-0 w-[120px] shrink-0 !p-1.5"
        onClick={() => onGenerate(bucket)}
        aria-label={`Abrir sobre de ${bucket.name}`}
      >
        <ToolkitArt
          paths={uiArtPaths('booster')}
          tintKey={bucket.key}
          ratio="600 / 850"
          size={ART_SIZES.ui}
        />
      </button>
      <div className="flex flex-col items-start gap-2">
        <h3 className="m-0 font-display text-xl font-bold tracking-tight text-ink">
          Abre tu primer sobre de {bucket.name}
        </h3>
        <p className="m-0 text-sm text-ink-soft">
          Tienes {plural(bucket.noteCount, 'nota', 'notas')} y{' '}
          {plural(bucket.cardCount, 'tarjeta', 'tarjetas')} de {bucket.name}. Tu chat las convierte
          en habilidades, cada una con la nota o tarjeta de donde sale.
        </p>
        <button type="button" className={btnPrimary} onClick={() => onGenerate(bucket)}>
          <Sparkles className="size-4" aria-hidden="true" />
          Generar habilidades
        </button>
      </div>
    </section>
  )
}

function OpenBinder({
  bucket,
  evidenceIndex,
  onBack,
  onOpenLesson,
  onOpenNote,
  onNavigate,
  onGenerate,
  onEdit,
  onDelete
}) {
  const [showAllMaterial, setShowAllMaterial] = useState(false)
  const [includeUsed, setIncludeUsed] = useState(false)
  const [inspectId, setInspectId] = useState(null)
  const tint = artTint(bucket.key)
  const skills = useMemo(
    () =>
      [...bucket.skills].sort(
        (a, b) => levelRank(b.level) - levelRank(a.level) || (b.updatedAt || 0) - (a.updatedAt || 0)
      ),
    [bucket.skills]
  )
  // Which skills went up since they were last shown. Worked out once per visit, then remembered.
  const [ups] = useState(() => new Set(bucket.skills.filter(leveledUp).map((skill) => skill.id)))
  useEffect(() => {
    markSeen(bucket.skills.map((skill) => ({ id: skill.id, level: skill.level })))
  }, [bucket.skills])

  const cited = useMemo(() => {
    const set = new Set()
    for (const skill of bucket.skills) {
      for (const ref of skill.evidence || []) set.add(`${ref.kind}:${ref.id}`)
    }
    return set
  }, [bucket.skills])

  // Notes and flashcards in one list: once there are skills, only what none of them uses yet,
  // which is what the next "Más habilidades" can still turn into new skills.
  const topic = bucket.kind === 'topic'
  // A topic's material is what its skills cite, so "unused" would always be empty there.
  const unusedOnly = !topic && bucket.skills.length > 0 && !includeUsed
  const material = useMemo(
    () =>
      [
        ...bucket.notes.map((item) => ({ kind: 'note', id: item.id, item })),
        ...bucket.cards.map((item) => ({ kind: 'card', id: item.id, item }))
      ].filter((ref) => !unusedOnly || !cited.has(`${ref.kind}:${ref.id}`)),
    [bucket.notes, bucket.cards, unusedOnly, cited]
  )
  const materialShown = showAllMaterial ? material : material.slice(0, MATERIAL_SHOWN)
  const program = bucket.kind === 'program' || bucket.kind === 'medium'
  const inspectIndex = inspectId ? skills.findIndex((skill) => skill.id === inspectId) : -1

  const openEvidence = (ref) => {
    if (ref.kind === 'note') onOpenNote?.(ref.item)
    else if (ref.kind === 'card' && ref.item.coursePath && ref.item.lessonPath) {
      onOpenLesson?.({
        coursePath: ref.item.coursePath,
        lessonRelativePath: ref.item.lessonPath,
        timeSec: ref.item.timeSec
      })
    } else if (ref.kind === 'cierre') onNavigate?.('cierres')
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <button type="button" className={cn(btnGhost, btnCompact)} onClick={onBack}>
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Todas las carpetas
        </button>
        {program && skills.length ? (
          <button type="button" className={btnGhost} onClick={() => onGenerate(bucket)}>
            <Sparkles className="size-4" aria-hidden="true" />
            Más habilidades
          </button>
        ) : null}
      </div>

      <header className="grid grid-cols-[minmax(0,240px)_minmax(0,1fr)] items-center gap-6 max-[700px]:grid-cols-1">
        {bucket.key ? (
          <ToolkitArt
            paths={binderArtPaths(bucket.key)}
            tintKey={bucket.key}
            ratio="3 / 2"
            size={ART_SIZES.programs}
            className="tk-rise shadow-card"
          />
        ) : (
          <div className="tk-rise flex aspect-[3/2] items-center justify-center rounded-lg border border-dashed border-ink/15 text-ink-faint">
            <Inbox className="size-8" aria-hidden="true" />
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-2">
          <p className={eyebrow} style={{ color: bucket.key ? tint : undefined }}>
            {bucket.kind === 'medium'
              ? 'Medio'
              : bucket.kind === 'program'
                ? 'Programa'
                : topic
                  ? 'Fundamentos'
                  : 'Notas sueltas'}
          </p>
          <h2 className="m-0 font-display text-3xl font-bold tracking-tight text-ink">
            {bucket.name}
          </h2>
          <p className="m-0 text-sm text-ink-soft">
            {[
              skills.length ? plural(skills.length, 'habilidad', 'habilidades') : null,
              plural(bucket.noteCount, 'nota', 'notas'),
              plural(bucket.cardCount, 'tarjeta', 'tarjetas'),
              bucket.knownCount ? `${bucket.knownCount} dominadas` : null,
              bucket.cierreCount ? plural(bucket.cierreCount, 'cierre', 'cierres') : null
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {topic ? (
            <p className="m-0 text-sm text-ink-soft">
              Sirve en cualquier programa
              {bucket.origins?.length ? ` · sale de ${bucket.origins.join(', ')}` : ''}
            </p>
          ) : (
            <CourseStrip bucket={bucket} />
          )}
        </div>
      </header>

      {program && bucket.active && !skills.length ? (
        <SealedCta bucket={bucket} onGenerate={onGenerate} />
      ) : null}

      {(program || topic) && skills.length ? (
        <section className="flex flex-col gap-3">
          <h3 className="m-0 text-sm font-semibold text-ink">
            Habilidades <span className="font-normal text-ink-faint">{skills.length}</span>
          </h3>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-x-5 gap-y-6">
            {skills.map((skill, i) => (
              <SkillCard
                key={skill.id}
                skill={skill}
                index={i}
                programKey={bucket.key}
                programName={bucket.name}
                evidenceIndex={evidenceIndex}
                deal={i < DEAL_LIMIT}
                levelUp={ups.has(skill.id)}
                onInspect={(item) => setInspectId(item.id)}
              />
            ))}
            <button
              type="button"
              className="tk-rise flex aspect-[63/88] flex-col items-center justify-center gap-1 rounded-[11px] border-2 border-dashed border-ink/15 text-sm text-ink-soft hover:border-ink/30 hover:text-ink"
              style={{ '--i': Math.min(skills.length, 20) }}
              onClick={() => onEdit(bucket, null)}
            >
              <Plus className="size-5" aria-hidden="true" />
              Habilidad a mano
            </button>
          </div>
        </section>
      ) : null}

      {bucket.notes.length || bucket.cards.length ? (
        <section className={cn(cardLg, 'tk-lazy flex flex-col px-4 py-3')}>
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="m-0 text-sm font-semibold text-ink">
              {unusedOnly ? 'Material sin usar' : 'Material'}{' '}
              <span className="font-normal text-ink-faint">{material.length}</span>
            </h3>
            {!topic && bucket.skills.length ? (
              <button
                type="button"
                className={cn(btnGhost, btnCompact)}
                onClick={() => setIncludeUsed((value) => !value)}
              >
                {includeUsed ? 'Solo lo que no se usa' : 'Ver todo el material'}
              </button>
            ) : null}
          </div>
          {unusedOnly ? (
            <p className="m-0 mb-1 text-xs text-ink-soft">
              {material.length
                ? 'Notas y tarjetas que ninguna habilidad usa todavía. «Más habilidades» puede convertirlas en habilidades nuevas.'
                : 'Todas tus notas y tarjetas ya están en alguna habilidad.'}
            </p>
          ) : null}
          <ul className="m-0 list-none p-0">
            {materialShown.map((ref, i) => (
              <MaterialRow
                key={`${ref.kind}:${ref.id}`}
                item={ref}
                index={i}
                onOpenNote={onOpenNote}
                onOpenLesson={onOpenLesson}
              />
            ))}
          </ul>
          {material.length > materialShown.length ? (
            <button
              type="button"
              className={cn(btnGhost, btnCompact, 'mt-2 self-start')}
              onClick={() => setShowAllMaterial(true)}
            >
              Ver las {material.length}
            </button>
          ) : null}
        </section>
      ) : null}

      {inspectIndex >= 0 ? (
        <SkillInspector
          skills={skills}
          index={inspectIndex}
          programKey={bucket.key}
          programName={bucket.name}
          evidenceIndex={evidenceIndex}
          onIndex={(i) => setInspectId(skills[i]?.id ?? null)}
          onClose={() => setInspectId(null)}
          onOpenEvidence={(ref) => {
            setInspectId(null)
            openEvidence(ref)
          }}
          onEdit={(item) => onEdit(bucket, item)}
          onDelete={async (item) => {
            if (await onDelete(item)) setInspectId(null)
          }}
        />
      ) : null}

      {!skills.length && !bucket.cards.length && !bucket.notes.length ? (
        <p className="m-0 text-sm text-ink-soft">
          Toma notas o crea tarjetas en estos cursos y aparecerán aquí.
        </p>
      ) : null}
    </div>
  )
}

/**
 * Habilidades: a binder per program and medium, built from the notes, cards and cierres of the
 * courses that list it. Skills live in these binders as trading cards; "Generar habilidades"
 * makes them through the brief-and-paste round trip, and the booster shows what was saved.
 */
function ToolkitView({ courses, onNavigate, onOpenLesson, onOpenNote }) {
  const [data, setData] = useState({ notes: [], decks: [], cierres: [], toolkit: null })
  const [loading, setLoading] = useState(true)
  const [openId, setOpenId] = useState(null)
  const [showArt, setShowArt] = useState(false)
  const [builder, setBuilder] = useState(null)
  const [editor, setEditor] = useState(null)
  const [pendingReveal, setPendingReveal] = useState(null)
  const [reveal, setReveal] = useState(null)

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true)
    try {
      const [notes, decks, cierres, toolkit] = await Promise.all([
        window.api.listAllNotes(),
        window.api.listDecks(),
        window.api.listCierres(),
        window.api.getToolkit?.() ?? null
      ])
      setData({ notes: notes || [], decks: decks || [], cierres: cierres || [], toolkit })
    } catch (err) {
      toast.error(err?.message || 'No se pudieron cargar tus habilidades')
    } finally {
      if (!quiet) setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => window.api.onNotesChanged?.(() => void load({ quiet: true })), [load])
  useEffect(() => window.api.onCierresChanged?.(() => void load({ quiet: true })), [load])

  const buckets = useMemo(
    () =>
      buildToolkitBuckets({
        courses,
        notes: data.notes,
        decks: data.decks,
        cierres: data.cierres,
        skills: data.toolkit?.skills || []
      }),
    [courses, data]
  )
  // Programs, media and Fundamentos topics: every binder a skill can live in.
  const allBuckets = useMemo(
    () => [...buckets.programs, ...buckets.media, ...buckets.topics],
    [buckets]
  )

  const unassigned = useMemo(
    () =>
      buckets.unassignedNotes.length
        ? {
            id: 'unassigned',
            key: '',
            kind: 'loose',
            name: 'Sin programa',
            courses: [],
            notes: buckets.unassignedNotes,
            cards: [],
            cierres: [],
            noteCount: buckets.unassignedNotes.length,
            cardCount: 0,
            knownCount: 0,
            cierreCount: 0,
            skills: []
          }
        : null,
    [buckets]
  )

  const open = useMemo(() => {
    if (!openId) return null
    if (openId === 'unassigned') return unassigned
    return allBuckets.find((bucket) => bucket.id === openId) || null
  }, [openId, allBuckets, unassigned])

  useEffect(() => {
    if (openId && !open && !loading) setOpenId(null)
  }, [openId, open, loading])

  // After saving, wait for the reload, then show the booster with the saved cards.
  useEffect(() => {
    if (!pendingReveal) return
    const items = []
    for (const id of pendingReveal) {
      for (const bucket of allBuckets) {
        const skill = bucket.skills.find((item) => item.id === id)
        if (skill) {
          items.push({ skill, bucket })
          break
        }
      }
    }
    if (!items.length) return
    setPendingReveal(null)
    setReveal(items)
  }, [pendingReveal, allBuckets])

  const generate = (bucket = null) => setBuilder({ initialIds: bucket ? [bucket.id] : null })

  const closeBuilder = async (ids) => {
    setBuilder(null)
    if (!ids?.length) return
    await load({ quiet: true })
    setPendingReveal([...new Set(ids)])
  }

  const removeSkill = async (skill) => {
    const ok = await askConfirm({
      title: 'Eliminar habilidad',
      message: `«${skill.name}» deja de estar en tus habilidades. Tus notas y tarjetas no cambian, y un encargo nuevo no la volverá a proponer.`,
      confirmLabel: 'Eliminar',
      cancelLabel: 'Cancelar'
    })
    if (!ok) return false
    try {
      await window.api.deleteToolkitSkill(skill.id)
      await load({ quiet: true })
      return true
    } catch (err) {
      toast.error(err?.message || 'No se pudo eliminar')
      return false
    }
  }

  const totalNotes = data.notes.length
  const totalCards = data.decks.reduce((sum, deck) => sum + (deck.cards?.length || 0), 0)
  const empty = !buckets.programs.length && !buckets.media.length
  const canGenerate = [...buckets.programs, ...buckets.media].some((bucket) => bucket.active)

  return (
    <div className={pageShell}>
      <AppHeader
        active="toolkit"
        onNavigate={onNavigate}
        actions={
          import.meta.env.DEV ? (
            <button
              type="button"
              className={cn(btnGhost, btnCompact, showArt && btnOn)}
              aria-pressed={showArt}
              onClick={() => setShowArt((value) => !value)}
            >
              <ImageOff className="size-3.5" aria-hidden="true" />
              Arte pendiente
            </button>
          ) : null
        }
      />

      <main className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-6 py-6">
          {open ? (
            <OpenBinder
              key={open.id}
              bucket={open}
              evidenceIndex={buckets.index}
              onBack={() => setOpenId(null)}
              onOpenLesson={onOpenLesson}
              onOpenNote={onOpenNote}
              onNavigate={onNavigate}
              onGenerate={generate}
              onEdit={(bucket, skill) => setEditor({ bucket, skill })}
              onDelete={removeSkill}
            />
          ) : (
            <>
              <header className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
                    Tus habilidades
                  </h2>
                  <p className="m-0 text-sm text-ink-soft">
                    {loading
                      ? 'Abriendo tus carpetas…'
                      : [
                          buckets.totals.skills
                            ? plural(buckets.totals.skills, 'habilidad', 'habilidades')
                            : null,
                          plural(buckets.programs.length, 'programa', 'programas'),
                          plural(buckets.media.length, 'medio', 'medios'),
                          plural(totalNotes, 'nota', 'notas'),
                          plural(totalCards, 'tarjeta', 'tarjetas')
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                  </p>
                </div>
                {canGenerate ? (
                  <button type="button" className={btnPrimary} onClick={() => generate()}>
                    <Sparkles className="size-4" aria-hidden="true" />
                    Generar habilidades
                  </button>
                ) : null}
              </header>

              {showArt ? <ArtPending buckets={buckets} /> : null}

              {!loading && empty ? (
                <section className={cn(cardLg, 'flex flex-col items-start gap-2 p-6')}>
                  <h3 className="m-0 text-base font-semibold text-ink">
                    Añade programas a tus cursos
                  </h3>
                  <p className="m-0 text-sm text-ink-soft">
                    Cada programa o medio que anotes en un curso (Blender, Acuarela…) se convierte
                    en una carpeta aquí, con tus notas y tarjetas de ese curso.
                  </p>
                  <button
                    type="button"
                    className={cn(btnGhost, btnCompact)}
                    onClick={() => onNavigate?.('library')}
                  >
                    Ir a la Biblioteca
                  </button>
                </section>
              ) : null}

              <BinderGrid
                title="Programas"
                buckets={buckets.programs}
                onOpen={(b) => setOpenId(b.id)}
              />
              <BinderGrid title="Medios" buckets={buckets.media} onOpen={(b) => setOpenId(b.id)} />
              <BinderGrid
                title="Fundamentos"
                hint="Lo que sirve en cualquier programa, agrupado por tema"
                buckets={buckets.topics}
                onOpen={(b) => setOpenId(b.id)}
              />

              {unassigned ? (
                <button
                  type="button"
                  className={cn(
                    cardLg,
                    'flex items-center gap-3 self-start border-dashed px-4 py-3 text-left hover:border-ink/20'
                  )}
                  onClick={() => setOpenId('unassigned')}
                >
                  <Inbox className="size-5 text-ink-faint" aria-hidden="true" />
                  <span className="flex flex-col">
                    <span className="text-sm font-medium text-ink">
                      {plural(unassigned.noteCount, 'nota sin programa', 'notas sin programa')}
                    </span>
                    <span className="text-xs text-ink-soft">
                      Notas de fuentes o proyectos que no cuelgan de un curso
                    </span>
                  </span>
                </button>
              ) : null}
            </>
          )}
        </div>
      </main>

      {builder ? (
        <ToolkitBuilder
          buckets={buckets}
          unassigned={buckets.unassignedNotes}
          toolkit={data.toolkit}
          initialIds={builder.initialIds}
          onClose={closeBuilder}
        />
      ) : null}
      {editor ? (
        <SkillEditor
          bucket={editor.bucket}
          skill={editor.skill}
          onClose={() => setEditor(null)}
          onSaved={() => load({ quiet: true })}
        />
      ) : null}
      {reveal ? (
        <BoosterReveal
          items={reveal}
          evidenceIndex={buckets.index}
          onClose={() => setReveal(null)}
        />
      ) : null}
    </div>
  )
}

export default ToolkitView
