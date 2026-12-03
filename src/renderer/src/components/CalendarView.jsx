import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { AlertTriangle, KanbanSquare, MoreHorizontal, PlayCircle } from 'lucide-react'
import AppHeader from './AppHeader'
import { useCoverImage } from './CourseCard'
import { statusLabel } from './ProjectPanel'
import { cn } from '../ui/cn'
import {
  btnCompact,
  btnGhost,
  btnPrimary,
  chip,
  eyebrow,
  menuDivider,
  menuItem
} from '../ui/classes'
import { courseMissingMessage } from '../utils/courseMissing'
import {
  DAY_MIN,
  DEFAULT_CLASS_MIN,
  MIN_CLASS_MIN,
  SNAP_MIN,
  WEEKDAYS,
  classRange,
  dayLanes,
  formatDuration,
  minutesOf,
  overlappingIds,
  resolveClassProject,
  schedulableProjects,
  snapMinutes,
  timeOf,
  weekdayOf,
  weeklyLabel,
  weeklyMinutes,
  dayWord,
  nowAndNext,
  startsIn
} from '../../../shared/calendarClasses.js'
import { playedByCourse, weekDateKeys } from '../../../shared/dayLog.js'

const HOUR_PX = 44
const MIN_PX = HOUR_PX / 60
const GRID_PX = 24 * HOUR_PX
const DRAG_THRESHOLD = 4
const DURATIONS = [30, 45, 60, 90, 120]

function keyOf(value) {
  const parts = String(value || '')
    .split(/[\\/]/)
    .filter(Boolean)
  return parts.length ? parts[parts.length - 1] : ''
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

/** Minute of the day under a pointer, snapped, for a block of `minutes` length. */
function minuteAt(clientY, columnEl, offsetMin = 0, minutes = DEFAULT_CLASS_MIN) {
  const rect = columnEl.getBoundingClientRect()
  const raw = (clientY - rect.top) / MIN_PX - offsetMin
  return clamp(snapMinutes(raw), 0, DAY_MIN - Math.max(MIN_CLASS_MIN, minutes))
}

function nowMinute() {
  const now = new Date()
  return now.getHours() * 60 + now.getMinutes()
}

function TrayCourse({ course, totals, playedSec, projects, onDragStart, onDragEnd }) {
  const { ref, coverSrc, onCoverError } = useCoverImage(
    course.path,
    course.hasCover,
    course.coverStamp
  )
  const label = weeklyLabel(totals)
  return (
    <li className="rounded-md border border-ink/8 bg-surface shadow-card">
      <div
        ref={ref}
        draggable
        onDragStart={(event) => onDragStart(event, { course: keyOf(course.path), intent: 'watch' })}
        onDragEnd={onDragEnd}
        className="flex cursor-grab items-center gap-3 rounded-md p-2.5 active:cursor-grabbing"
        title="Arrastra al calendario para darle tiempo de ver el curso"
      >
        <img
          src={coverSrc}
          onError={onCoverError}
          alt=""
          className="size-10 shrink-0 rounded-sm object-cover ring-1 ring-ink/8"
          draggable={false}
        />
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate text-sm font-semibold text-ink">{course.title}</p>
          <p className="m-0 truncate text-xs text-ink-soft">{label || 'Sin clases en la semana'}</p>
          {playedSec >= 60 ? (
            <p className="m-0 truncate text-xs text-teal">
              {formatDuration(Math.round(playedSec / 60))} vistos esta semana
            </p>
          ) : null}
        </div>
        <PlayCircle className="size-4 shrink-0 text-teal" aria-label="Ver" />
      </div>
      {projects.length ? (
        <ul className="m-0 flex list-none flex-col gap-1 border-t border-ink/6 p-2">
          {projects.map((project) => (
            <li
              key={project.id}
              draggable
              onDragStart={(event) =>
                onDragStart(event, {
                  course: keyOf(course.path),
                  intent: 'project',
                  projectId: project.id
                })
              }
              onDragEnd={onDragEnd}
              className="flex cursor-grab items-center gap-2 rounded-sm border border-dashed border-coral/35 px-2 py-1.5 text-xs active:cursor-grabbing hover:bg-coral-soft/50"
              title="Arrastra al calendario para darle tiempo a este proyecto"
            >
              <KanbanSquare className="size-3.5 shrink-0 text-coral" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-medium text-ink">{project.title}</span>
              <span className="shrink-0 text-ink-faint">{statusLabel(project.status)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  )
}

function ClassBlock({
  cls,
  draft,
  lane,
  course,
  resolved,
  overlaps,
  onPointerDown,
  onKeyDown,
  onMenu
}) {
  const view = draft ? { ...cls, ...draft } : cls
  const top = minutesOf(view.start) * MIN_PX
  const height = Math.max(view.minutes * MIN_PX, 18)
  const missing = !course
  const enrolled = Boolean(course?.isInProcess)
  const isProject = view.intent === 'project'
  const title = course?.title || view.course
  const compact = view.minutes <= 30
  // Side-by-side blocks are a third of a column or less: name and time only, full detail on hover.
  const narrow = lane.lanes > 1

  let detail = 'Ver'
  if (isProject) {
    if (resolved.state === 'done') detail = 'Proyecto terminado · espacio libre'
    else if (resolved.state === 'fallback')
      detail = `El proyecto ya no existe · ${resolved.project.title}`
    else if (resolved.project) detail = `Proyecto · ${resolved.project.title}`
    else detail = 'Proyecto · ninguno en curso'
  }
  const status = missing ? 'No está en esta computadora' : !enrolled ? 'Ya no está en curso' : ''

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${title}, ${detail}, ${classRange(view)}`}
      onPointerDown={(event) => onPointerDown(event, cls, 'move')}
      onKeyDown={(event) => onKeyDown(event, cls)}
      onContextMenu={(event) => {
        event.preventDefault()
        onMenu(cls, event.clientX, event.clientY)
      }}
      className={cn(
        'group absolute overflow-hidden rounded-sm border px-1.5 text-left text-xs leading-tight shadow-card select-none',
        'cursor-grab touch-none focus-visible:z-20 focus-visible:shadow-focus focus-visible:outline-none',
        isProject
          ? 'border-dashed border-coral/60 bg-surface text-ink'
          : 'border-teal/30 bg-teal-tint text-ink',
        (!enrolled || missing) && 'opacity-55',
        resolved.state === 'done' && 'opacity-55',
        overlaps && 'ring-2 ring-warn-border',
        draft && 'z-30 cursor-grabbing shadow-lift'
      )}
      style={{
        top,
        height,
        left: `calc(${(lane.lane / lane.lanes) * 100}% + 2px)`,
        width: `calc(${100 / lane.lanes}% - 4px)`
      }}
      title={[title, detail, classRange(view), status].filter(Boolean).join('\n')}
    >
      <span
        className={cn('absolute inset-y-0 left-0 w-[3px]', isProject ? 'bg-coral' : 'bg-teal')}
        aria-hidden="true"
      />
      <div className={cn('flex min-w-0 items-start gap-1 pl-1', compact ? 'pt-0.5' : 'pt-1')}>
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate font-semibold">{title}</p>
          {!compact ? (
            <>
              <p className="m-0 truncate text-ink-soft">{classRange(view)}</p>
              {narrow ? null : (
                <p className={cn('m-0 truncate', isProject ? 'text-coral-deep' : 'text-teal')}>
                  {detail}
                </p>
              )}
              {status && !narrow ? <p className="m-0 truncate text-ink-faint">{status}</p> : null}
            </>
          ) : null}
        </div>
        {overlaps && !narrow ? (
          <AlertTriangle
            className="mt-0.5 size-3 shrink-0 text-warn-text"
            aria-label="Se cruza con otra clase"
          />
        ) : null}
        <button
          type="button"
          className={cn(
            '-mr-0.5 size-5 shrink-0 cursor-pointer place-items-center rounded-sm border-0 bg-transparent p-0 text-ink-soft opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-ink/8',
            narrow ? 'hidden group-hover:grid group-focus-within:grid' : 'grid'
          )}
          aria-label="Opciones de la clase"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation()
            const rect = event.currentTarget.getBoundingClientRect()
            onMenu(cls, rect.left, rect.bottom + 4)
          }}
        >
          <MoreHorizontal className="size-3.5" aria-hidden="true" />
        </button>
      </div>
      <div
        className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize"
        onPointerDown={(event) => {
          event.stopPropagation()
          onPointerDown(event, cls, 'resize')
        }}
        aria-hidden="true"
      />
    </div>
  )
}

function ClassMenu({
  menu,
  cls,
  course,
  projects,
  onClose,
  onChange,
  onOpen,
  onRemove,
  onRemoveCourse
}) {
  const ref = useRef(null)

  useEffect(() => {
    const onDown = (event) => {
      if (ref.current && !ref.current.contains(event.target)) onClose()
    }
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  useEffect(() => {
    ref.current?.querySelector('button')?.focus()
  }, [])

  // Keep the whole menu on screen: open upward when it would run past the bottom.
  const [place, setPlace] = useState({ left: menu.x, top: menu.y })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    setPlace({
      left: Math.max(8, Math.min(menu.x, window.innerWidth - width - 8)),
      top: Math.max(8, Math.min(menu.y, window.innerHeight - height - 8))
    })
  }, [menu.x, menu.y, cls.intent])

  const isProject = cls.intent === 'project'
  const options = schedulableProjects(projects, cls.course)

  return (
    <div
      ref={ref}
      role="menu"
      className="fixed z-50 max-h-[min(30rem,calc(100vh-2rem))] w-64 overflow-y-auto rounded-md border border-ink/8 bg-surface p-1 shadow-panel animate-fade-in"
      style={place}
    >
      <button
        type="button"
        role="menuitem"
        className={menuItem}
        onClick={onOpen}
        disabled={!course}
      >
        <span>{isProject ? 'Abrir el proyecto' : 'Abrir el curso'}</span>
        <small>{isProject ? 'Panel del proyecto' : 'Donde lo dejaste'}</small>
      </button>
      <hr className={menuDivider} />
      <button
        type="button"
        role="menuitem"
        className={menuItem}
        onClick={() =>
          onChange(isProject ? { intent: 'watch' } : { intent: 'project', projectId: null })
        }
      >
        <span>{isProject ? 'Cambiar a Ver' : 'Cambiar a Proyecto'}</span>
        <small>
          {isProject ? 'Tiempo para ver el curso' : 'Tiempo para trabajar en un proyecto'}
        </small>
      </button>
      {isProject ? (
        <>
          <p className={cn(eyebrow, 'm-0 px-2.5 pt-2 pb-1')}>Proyecto</p>
          <button
            type="button"
            role="menuitemradio"
            aria-checked={!cls.projectId}
            className={cn(menuItem, !cls.projectId && 'bg-ink/5')}
            onClick={() => onChange({ intent: 'project', projectId: null })}
          >
            <span>El que esté en curso</span>
            <small>Sigue al siguiente cuando termines uno</small>
          </button>
          {options.map((project) => (
            <button
              key={project.id}
              type="button"
              role="menuitemradio"
              aria-checked={cls.projectId === project.id}
              className={cn(menuItem, cls.projectId === project.id && 'bg-ink/5')}
              onClick={() => onChange({ intent: 'project', projectId: project.id })}
            >
              <span>{project.title}</span>
              <small>{statusLabel(project.status)}</small>
            </button>
          ))}
        </>
      ) : null}
      <p className={cn(eyebrow, 'm-0 px-2.5 pt-2 pb-1')}>Duración</p>
      <div className="flex flex-wrap gap-1 px-2 pb-1.5">
        {DURATIONS.map((minutes) => (
          <button
            key={minutes}
            type="button"
            className={cn(
              chip,
              'cursor-pointer',
              cls.minutes === minutes && 'border-coral/40 bg-coral-soft text-coral-deep'
            )}
            aria-pressed={cls.minutes === minutes}
            onClick={() => onChange({ minutes })}
          >
            {formatDuration(minutes)}
          </button>
        ))}
      </div>
      <hr className={menuDivider} />
      {course && !course.isInProcess ? (
        <button type="button" role="menuitem" className={menuItem} onClick={onRemoveCourse}>
          <span>Quitar clases de este curso</span>
          <small>Ya no está en curso</small>
        </button>
      ) : null}
      <button
        type="button"
        role="menuitem"
        className={cn(menuItem, 'text-danger')}
        onClick={onRemove}
      >
        <span>Quitar clase</span>
      </button>
    </div>
  )
}

function clockOf(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** The class happening now, or the next one, with the button that starts it. */
function HoyCard({ item, isNow, course, projects, now, onOpen }) {
  const { cls, start, end } = item
  const isProject = cls.intent === 'project'
  const { project } = resolveClassProject(cls, projects)
  const learning = course?.learning || {}

  let detail
  if (isProject) {
    detail = project
      ? `Proyecto · ${project.title} · ${statusLabel(project.status)}`
      : 'Proyecto · ninguno en curso'
  } else if (learning.lastLessonTitle) {
    const at = Number(learning.lastPositionSec) > 0 ? ` · ${clockOf(learning.lastPositionSec)}` : ''
    detail = `Donde lo dejaste: ${learning.lastLessonTitle}${at}`
  } else {
    detail = 'Ver · empieza desde la primera lección'
  }
  const brief = isProject
    ? String(project?.notes || '')
        .split('\n')[0]
        .trim()
    : ''
  const left = Math.max(0, Math.ceil((end.getTime() - now) / 60_000))
  const when = isNow
    ? `${classRange(cls)} · quedan ${formatDuration(left)}`
    : `${dayWord(start, now)} ${cls.start} · ${startsIn(start, now)}`

  return (
    <section
      className={cn(
        'flex shrink-0 items-center gap-4 border-b border-ink/8 px-5 py-3',
        isNow ? 'bg-coral-soft/60' : 'bg-surface-muted'
      )}
      aria-label="Hoy"
    >
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-full',
          isProject ? 'bg-coral-soft text-coral' : 'bg-teal-tint text-teal'
        )}
        aria-hidden="true"
      >
        {isProject ? <KanbanSquare className="size-4" /> : <PlayCircle className="size-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn(eyebrow, 'm-0', isNow && 'text-coral-deep')}>
          {isNow ? 'Ahora' : 'Siguiente'} · {when}
        </p>
        <p className="m-0 truncate text-base font-semibold text-ink">
          {course?.title || cls.course}
        </p>
        <p className="m-0 truncate text-sm text-ink-soft">
          {detail}
          {brief ? ` — ${brief}` : ''}
        </p>
      </div>
      <button
        type="button"
        className={cn(isNow ? btnPrimary : btnGhost, 'shrink-0')}
        onClick={() => onOpen(cls)}
      >
        {isProject ? 'Abrir proyecto' : isNow ? 'Seguir' : 'Empezar ahora'}
      </button>
    </section>
  )
}

function CalendarView({ courses, onNavigate, onOpenCourse }) {
  const [classes, setClasses] = useState([])
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [preview, setPreview] = useState(null)
  const [draft, setDraft] = useState(null)
  const [menu, setMenu] = useState(null)
  const [now, setNow] = useState(() => ({ day: weekdayOf(new Date()), minute: nowMinute() }))

  const scrollRef = useRef(null)
  const columnRefs = useRef([])
  const trayDrag = useRef(null)
  const pointer = useRef(null)
  const scrolled = useRef(false)

  const loadClasses = useCallback(async () => {
    try {
      setClasses((await window.api.listCalendarClasses()) || [])
    } catch (error) {
      toast.error(error?.message || 'No se pudo leer el calendario')
    } finally {
      setLoading(false)
    }
  }, [])

  const [dayLogs, setDayLogs] = useState([])
  const loadDayLogs = useCallback(async () => {
    try {
      setDayLogs((await window.api.listDayLogs?.()) || [])
    } catch {
      // Played time is a hint; the calendar works without it.
    }
  }, [])

  const loadProjects = useCallback(async () => {
    try {
      setProjects((await window.api.listAllProjects()) || [])
    } catch {
      // The tray still works without projects.
    }
  }, [])

  useEffect(() => {
    void loadClasses()
    void loadProjects()
    void loadDayLogs()
    const offClasses = window.api.onCalendarChanged?.(() => void loadClasses())
    const offProjects = window.api.onProjectsChanged?.(() => void loadProjects())
    const offDayLog = window.api.onDayLogChanged?.(() => void loadDayLogs())
    return () => {
      offClasses?.()
      offProjects?.()
      offDayLog?.()
    }
  }, [loadClasses, loadProjects, loadDayLogs])

  useEffect(() => {
    const timer = setInterval(
      () => setNow({ day: weekdayOf(new Date()), minute: nowMinute() }),
      60_000
    )
    return () => clearInterval(timer)
  }, [])

  const courseByKey = useMemo(() => {
    const map = new Map()
    for (const course of courses || []) map.set(keyOf(course.path), course)
    return map
  }, [courses])

  const enrolled = useMemo(
    () =>
      (courses || [])
        .filter((course) => course.isInProcess)
        .sort((a, b) =>
          String(a.title).localeCompare(String(b.title), 'es', { sensitivity: 'base' })
        ),
    [courses]
  )

  const totals = useMemo(() => weeklyMinutes(classes), [classes])
  // Every computer's log, this Monday to Sunday.
  const playedThisWeek = useMemo(
    () => playedByCourse(dayLogs, weekDateKeys(new Date())),
    // `now.day` changes at midnight, so a new week starts on Monday.
    [dayLogs, now.day]
  )
  const weekTotal = useMemo(
    () => classes.reduce((sum, cls) => sum + (Number(cls.minutes) || 0), 0),
    [classes]
  )
  const overlaps = useMemo(() => overlappingIds(classes), [classes])

  // Hoy only counts classes it can open: the course is here and still En curso.
  const hoy = useMemo(() => {
    const usable = classes.filter((cls) => courseByKey.get(cls.course)?.isInProcess)
    const at = new Date()
    at.setHours(Math.floor(now.minute / 60), now.minute % 60, at.getSeconds(), 0)
    return { ...nowAndNext(usable, at), at: at.getTime() }
  }, [classes, courseByKey, now])

  const lanesByDay = useMemo(() => {
    const map = new Map()
    for (const { day } of WEEKDAYS) {
      map.set(day, dayLanes(classes.filter((cls) => cls.weekday === day)))
    }
    return map
  }, [classes])

  const leftover = useMemo(() => {
    const keys = new Set(classes.map((cls) => cls.course))
    return [...keys]
      .filter((key) => !courseByKey.get(key)?.isInProcess)
      .map((key) => ({
        key,
        title: courseByKey.get(key)?.title || key,
        missing: !courseByKey.has(key),
        count: classes.filter((cls) => cls.course === key).length
      }))
  }, [classes, courseByKey])

  // Start the grid a little before the first class, or at 7:00.
  useEffect(() => {
    if (loading || scrolled.current || !scrollRef.current) return
    scrolled.current = true
    const first = classes.length ? Math.min(...classes.map((cls) => minutesOf(cls.start))) : 7 * 60
    scrollRef.current.scrollTop = Math.max(0, (Math.min(first, 7 * 60) - 30) * MIN_PX)
  }, [loading, classes])

  // ---- Saving -------------------------------------------------------------

  const save = useCallback(
    async (payload) => {
      if (payload.id) {
        setClasses((prev) =>
          prev.map((cls) => (cls.id === payload.id ? { ...cls, ...payload } : cls))
        )
      }
      try {
        const saved = await window.api.upsertCalendarClass(payload)
        setClasses((prev) =>
          prev.some((cls) => cls.id === saved.id)
            ? prev.map((cls) => (cls.id === saved.id ? saved : cls))
            : [...prev, saved]
        )
        return saved
      } catch (error) {
        toast.error(error?.message || 'No se pudo guardar la clase')
        void loadClasses()
        return null
      }
    },
    [loadClasses]
  )

  const remove = useCallback(
    async (targets) => {
      const list = Array.isArray(targets) ? targets : [targets]
      if (!list.length) return
      const ids = new Set(list.map((cls) => cls.id))
      setClasses((prev) => prev.filter((cls) => !ids.has(cls.id)))
      try {
        for (const cls of list) await window.api.deleteCalendarClass(cls.id)
      } catch (error) {
        toast.error(error?.message || 'No se pudo quitar la clase')
        void loadClasses()
        return
      }
      toast(
        (t) => (
          <span className="flex items-center gap-3">
            {list.length === 1 ? 'Clase quitada' : `${list.length} clases quitadas`}
            <button
              type="button"
              className={cn(btnGhost, btnCompact)}
              onClick={async () => {
                toast.dismiss(t.id)
                for (const cls of list) {
                  const { course, intent, projectId, weekday, start, minutes, alertMin, timeZone } =
                    cls
                  await save({
                    course,
                    intent,
                    projectId,
                    weekday,
                    start,
                    minutes,
                    alertMin,
                    timeZone
                  })
                }
              }}
            >
              Deshacer
            </button>
          </span>
        ),
        { duration: 6000 }
      )
    },
    [loadClasses, save]
  )

  // ---- Opening ------------------------------------------------------------

  const openClass = useCallback(
    (cls) => {
      const course = courseByKey.get(cls.course)
      if (!course) {
        toast.error(courseMissingMessage(courses))
        return
      }
      if (cls.intent !== 'project') {
        onOpenCourse(course)
        return
      }
      const { project, state } = resolveClassProject(cls, projects)
      if (!project || state === 'done') {
        toast('Este curso no tiene un proyecto en curso. Se abre el curso.')
        onOpenCourse(course)
        return
      }
      onOpenCourse(course, { projectId: project.id })
    },
    [courseByKey, courses, onOpenCourse, projects]
  )

  // ---- Tray → grid (HTML drag and drop) -----------------------------------

  const onTrayDragStart = useCallback((event, payload) => {
    trayDrag.current = payload
    event.dataTransfer.effectAllowed = 'copy'
    event.dataTransfer.setData('text/plain', payload.course)
  }, [])

  const onTrayDragEnd = useCallback(() => {
    trayDrag.current = null
    setPreview(null)
  }, [])

  const onColumnDragOver = (event, weekday) => {
    if (!trayDrag.current) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    const column = columnRefs.current[weekday - 1]
    if (!column) return
    const start = minuteAt(event.clientY, column, DEFAULT_CLASS_MIN / 4)
    if (preview?.weekday !== weekday || preview?.start !== start) {
      setPreview({ weekday, start, intent: trayDrag.current.intent })
    }
  }

  const onColumnDrop = async (event, weekday) => {
    const payload = trayDrag.current
    if (!payload) return
    event.preventDefault()
    const column = columnRefs.current[weekday - 1]
    const start = column ? minuteAt(event.clientY, column, DEFAULT_CLASS_MIN / 4) : 19 * 60
    trayDrag.current = null
    setPreview(null)
    await save({ ...payload, weekday, start: timeOf(start), minutes: DEFAULT_CLASS_MIN })
  }

  // ---- Moving and resizing blocks (pointer) -------------------------------

  const weekdayUnder = (clientX) => {
    for (let index = 0; index < columnRefs.current.length; index += 1) {
      const rect = columnRefs.current[index]?.getBoundingClientRect()
      if (rect && clientX >= rect.left && clientX < rect.right) return index + 1
    }
    return null
  }

  const onBlockPointerDown = (event, cls, mode) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.focus?.({ preventScroll: true })
    const column = columnRefs.current[cls.weekday - 1]
    const rect = column?.getBoundingClientRect()
    pointer.current = {
      id: cls.id,
      mode,
      cls,
      x: event.clientX,
      y: event.clientY,
      grabMin: rect ? (event.clientY - rect.top) / MIN_PX - minutesOf(cls.start) : 0,
      moved: false
    }
  }

  useEffect(() => {
    const onMove = (event) => {
      const state = pointer.current
      if (!state) return
      const distance = Math.abs(event.clientX - state.x) + Math.abs(event.clientY - state.y)
      if (!state.moved && distance < DRAG_THRESHOLD) return
      state.moved = true
      if (state.mode === 'resize') {
        const delta = snapMinutes((event.clientY - state.y) / MIN_PX)
        const start = minutesOf(state.cls.start)
        const minutes = clamp(state.cls.minutes + delta, MIN_CLASS_MIN, DAY_MIN - start)
        state.next = { minutes }
      } else {
        const weekday = weekdayUnder(event.clientX) || state.cls.weekday
        const column = columnRefs.current[weekday - 1]
        if (!column) return
        const start = minuteAt(event.clientY, column, state.grabMin, state.cls.minutes)
        state.next = { weekday, start: timeOf(start) }
      }
      setDraft({ id: state.id, ...state.next })
    }
    const onUp = () => {
      const state = pointer.current
      if (!state) return
      pointer.current = null
      setDraft(null)
      if (!state.moved) {
        openClass(state.cls)
        return
      }
      if (state.next) void save({ id: state.id, ...state.next })
    }
    const onKey = (event) => {
      if (event.key !== 'Escape' || !pointer.current) return
      pointer.current = null
      setDraft(null)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('keydown', onKey)
    }
  }, [openClass, save])

  const onBlockKeyDown = (event, cls) => {
    if (event.target !== event.currentTarget) return
    const start = minutesOf(cls.start)
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openClass(cls)
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      void remove(cls)
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      const step = event.key === 'ArrowUp' ? -SNAP_MIN : SNAP_MIN
      if (event.shiftKey) {
        const minutes = clamp(cls.minutes + step, MIN_CLASS_MIN, DAY_MIN - start)
        void save({ id: cls.id, minutes })
      } else {
        const next = clamp(start + step, 0, DAY_MIN - cls.minutes)
        void save({ id: cls.id, start: timeOf(next) })
      }
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      const weekday = clamp(cls.weekday + (event.key === 'ArrowLeft' ? -1 : 1), 1, 7)
      if (weekday !== cls.weekday) void save({ id: cls.id, weekday })
    } else if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault()
      const rect = event.currentTarget.getBoundingClientRect()
      setMenu({ id: cls.id, x: rect.left, y: rect.top + 24 })
    }
  }

  const menuClass = menu ? classes.find((cls) => cls.id === menu.id) : null
  const closeMenu = useCallback(() => setMenu(null), [])

  // ---- Render -------------------------------------------------------------

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-cream-deep">
      <AppHeader
        active="calendar"
        onNavigate={onNavigate}
        actions={
          weekTotal ? (
            <span className="text-sm text-ink-soft">{formatDuration(weekTotal)} a la semana</span>
          ) : null
        }
      />
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-72 shrink-0 flex-col gap-3 overflow-y-auto border-r border-ink/8 bg-cream p-4">
          <div>
            <h2 className={cn(eyebrow, 'm-0')}>En curso</h2>
            <p className="mt-1 mb-0 text-xs leading-relaxed text-ink-soft">
              Arrastra un curso para darle tiempo de ver, o uno de sus proyectos para trabajar en
              él.
            </p>
          </div>
          {enrolled.length ? (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {enrolled.map((course) => (
                <TrayCourse
                  key={course.path}
                  course={course}
                  totals={totals[keyOf(course.path)]}
                  playedSec={playedThisWeek[keyOf(course.path)] || 0}
                  projects={schedulableProjects(projects, course.path)}
                  onDragStart={onTrayDragStart}
                  onDragEnd={onTrayDragEnd}
                />
              ))}
            </ul>
          ) : (
            <div className="rounded-md border border-dashed border-ink/16 p-4 text-sm text-ink-soft">
              <p className="mt-0">No tienes cursos En curso.</p>
              <button
                type="button"
                className={cn(btnGhost, btnCompact)}
                onClick={() => onNavigate?.('library')}
              >
                Ir a la Biblioteca
              </button>
            </div>
          )}
          {leftover.length ? (
            <div className="mt-2">
              <h2 className={cn(eyebrow, 'm-0')}>Ya no están en curso</h2>
              <ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0">
                {leftover.map((item) => (
                  <li
                    key={item.key}
                    className="flex items-center gap-2 rounded-sm border border-ink/8 bg-surface px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="m-0 truncate font-medium text-ink">{item.title}</p>
                      <p className="m-0 text-ink-faint">
                        {item.missing ? 'No está en esta computadora · ' : ''}
                        {item.count === 1 ? '1 clase' : `${item.count} clases`}
                      </p>
                    </div>
                    <button
                      type="button"
                      className={cn(btnGhost, btnCompact)}
                      onClick={() => void remove(classes.filter((cls) => cls.course === item.key))}
                    >
                      Quitar clases
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </aside>

        <main className="flex min-w-0 flex-1 flex-col">
          {hoy.current || hoy.next ? (
            <HoyCard
              item={hoy.current || hoy.next}
              isNow={Boolean(hoy.current)}
              course={courseByKey.get((hoy.current || hoy.next).cls.course)}
              projects={projects}
              now={hoy.at}
              onOpen={openClass}
            />
          ) : null}
          <div className="flex shrink-0 overflow-y-hidden border-b border-ink/8 bg-surface-muted pl-14 [scrollbar-gutter:stable]">
            {WEEKDAYS.map(({ day, short, long }) => (
              <div
                key={day}
                className={cn(
                  'flex-1 py-2 text-center text-xs font-semibold text-ink-soft',
                  day === now.day && 'text-coral-deep'
                )}
                title={long}
              >
                {short}
              </div>
            ))}
          </div>
          <div
            ref={scrollRef}
            className="relative min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]"
          >
            <div className="relative flex" style={{ height: GRID_PX }}>
              <div className="relative w-14 shrink-0" aria-hidden="true">
                {Array.from({ length: 24 }, (_, hour) => (
                  <span
                    key={hour}
                    className="absolute right-2 -translate-y-1/2 text-2xs text-ink-faint tabular-nums"
                    style={{ top: hour * HOUR_PX }}
                  >
                    {hour ? timeOf(hour * 60) : ''}
                  </span>
                ))}
              </div>
              {WEEKDAYS.map(({ day, long }) => {
                const dayClasses = classes.filter((cls) => cls.weekday === day)
                const draftHere = draft && draft.weekday === day
                const lanes = lanesByDay.get(day)
                return (
                  <div
                    key={day}
                    ref={(el) => {
                      columnRefs.current[day - 1] = el
                    }}
                    className={cn(
                      'relative flex-1 border-l border-ink/8',
                      day === now.day && 'bg-coral-soft/25'
                    )}
                    aria-label={long}
                    onDragOver={(event) => onColumnDragOver(event, day)}
                    onDrop={(event) => void onColumnDrop(event, day)}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget)) setPreview(null)
                    }}
                  >
                    {Array.from({ length: 24 }, (_, hour) => (
                      <div
                        key={hour}
                        className="pointer-events-none absolute inset-x-0 border-t border-ink/6"
                        style={{ top: hour * HOUR_PX }}
                      />
                    ))}
                    {preview && preview.weekday === day ? (
                      <div
                        className={cn(
                          'pointer-events-none absolute inset-x-0.5 rounded-sm border-2 border-dashed',
                          preview.intent === 'project'
                            ? 'border-coral/60 bg-coral-soft/50'
                            : 'border-teal/50 bg-teal-tint/70'
                        )}
                        style={{ top: preview.start * MIN_PX, height: DEFAULT_CLASS_MIN * MIN_PX }}
                      >
                        <span className="px-1.5 text-2xs font-semibold text-ink-soft">
                          {timeOf(preview.start)}–{timeOf(preview.start + DEFAULT_CLASS_MIN)}
                        </span>
                      </div>
                    ) : null}
                    {dayClasses.map((cls) =>
                      draft?.id === cls.id && draft.weekday && draft.weekday !== day ? null : (
                        <ClassBlock
                          key={cls.id}
                          cls={cls}
                          draft={draft?.id === cls.id ? draft : null}
                          lane={
                            draft?.id === cls.id
                              ? { lane: 0, lanes: 1 }
                              : lanes?.get(cls.id) || { lane: 0, lanes: 1 }
                          }
                          course={courseByKey.get(cls.course)}
                          resolved={resolveClassProject(cls, projects)}
                          overlaps={overlaps.has(cls.id)}
                          onPointerDown={onBlockPointerDown}
                          onKeyDown={onBlockKeyDown}
                          onMenu={(target, x, y) => setMenu({ id: target.id, x, y })}
                        />
                      )
                    )}
                    {draftHere
                      ? classes
                          .filter((cls) => cls.id === draft.id && cls.weekday !== day)
                          .map((cls) => (
                            <ClassBlock
                              key={`${cls.id}-draft`}
                              cls={cls}
                              draft={draft}
                              lane={{ lane: 0, lanes: 1 }}
                              course={courseByKey.get(cls.course)}
                              resolved={resolveClassProject(cls, projects)}
                              overlaps={false}
                              onPointerDown={onBlockPointerDown}
                              onKeyDown={onBlockKeyDown}
                              onMenu={() => {}}
                            />
                          ))
                      : null}
                    {day === now.day ? (
                      <div
                        className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-coral"
                        style={{ top: now.minute * MIN_PX }}
                        aria-hidden="true"
                      >
                        <span className="absolute -top-[3px] -left-[3px] size-2 rounded-full bg-coral" />
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
            {!loading && !classes.length ? (
              <div className="pointer-events-none absolute inset-x-0 top-24 flex justify-center pl-14">
                <p className="m-0 rounded-md border border-ink/8 bg-surface/95 px-4 py-3 text-sm text-ink-soft shadow-card">
                  Arrastra un curso En curso a un día y una hora.
                </p>
              </div>
            ) : null}
          </div>
        </main>
      </div>

      {menu && menuClass ? (
        <ClassMenu
          menu={menu}
          cls={menuClass}
          course={courseByKey.get(menuClass.course)}
          projects={projects}
          onClose={closeMenu}
          onOpen={() => {
            closeMenu()
            openClass(menuClass)
          }}
          onChange={(patch) => {
            closeMenu()
            if (patch.minutes) {
              const start = minutesOf(menuClass.start)
              patch = { minutes: Math.min(patch.minutes, DAY_MIN - start) }
            }
            void save({ id: menuClass.id, ...patch })
          }}
          onRemove={() => {
            closeMenu()
            void remove(menuClass)
          }}
          onRemoveCourse={() => {
            closeMenu()
            void remove(classes.filter((cls) => cls.course === menuClass.course))
          }}
        />
      ) : null}
    </div>
  )
}

export default CalendarView
