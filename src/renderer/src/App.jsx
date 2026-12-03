import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import CoursesGrid from './components/CoursesGrid'
import CourseCard from './components/CourseCard'
import CourseEditModal from './components/CourseEditModal'
import ImportMissingPropsModal from './components/ImportMissingPropsModal'
import CoverSearchModal from './components/CoverSearchModal'
import CourseDetailPanel from './components/CourseDetailPanel'
import CourseDescriptionBatch from './components/CourseDescriptionBatch'
import CourseProgramsBatch from './components/CourseProgramsBatch'
import CourseRoom from './components/CourseRoom'
import LibraryStudyView from './components/LibraryStudyView'
import AnnotationsPopoutView from './components/AnnotationsPopoutView'
import ProjectsKanban from './components/ProjectsKanban'
import CierresFeed from './components/CierresFeed'
import CalendarView from './components/CalendarView'
import PlaylistCanvas from './components/PlaylistCanvas'
import FlashcardsView from './components/FlashcardsView'
import ToolkitView from './components/toolkit/ToolkitView'
import SourcesView from './components/SourcesView'
import LibraryHeader from './components/LibraryHeader'
import AppHeader from './components/AppHeader'
import { NotionSyncButton } from './components/NotionSyncControl'
import CourseZipBar from './components/CourseZipBar'
import ErrorBoundary from './components/ErrorBoundary'
import Loader from './components/Loader'
import { Toaster, toast } from 'react-hot-toast'
import brandMark from './assets/img/brand-mark.svg'
import { getAnnotationsWindowMode } from './utils/annotationsWindow'
import {
  EMPTY_COLUMN_FILTERS,
  compareCourses,
  hasColumnFilters,
  matchesColumnFilters,
  nextColumnSort
} from './utils/courseTable'
import { exportViaDialog } from './utils/exportHelpers'
import { isCourseHidden } from '../../shared/courseHide.js'
import { stringifyCourseCatalog } from './utils/courseExport'
import { useCourseZipExport } from './utils/courseZipExport'
import { applyCoursePick } from '../../shared/courseExportSelection.js'
import {
  collectCourseFacets,
  courseMatchesLibraryFilters,
  useDebouncedValue
} from './utils/courseFilters'
import { focusSearchOnShortcut } from './utils/focusSearchBar'
import { useBriefPending } from './utils/briefRoundtrip'
import { cn } from './ui/cn'
import { courseMissingMessage } from './utils/courseMissing'
import { Flag, FileWarning, FileText, FolderOpen, ImageOff, X } from 'lucide-react'
import {
  btnCompact,
  btnGhost,
  btnPrimary,
  btnQuiet,
  iconOnly,
  notice,
  pageShell,
  sectionMeta,
  sectionTitle,
  statCard,
  statLabel,
  statValue
} from './ui/classes'

const sectionHeading = 'mb-3 flex items-baseline gap-2.5'
const bannerActions = 'flex flex-wrap items-center gap-1.5'
const noticeBtn = cn(btnPrimary, btnCompact, 'h-8 px-3')
const noticeBtnGhost = cn(btnGhost, btnCompact, 'h-8 px-3')
const noticeIcon = 'size-4 shrink-0 text-warn-text/80'
const clearBtn = cn(btnQuiet, btnCompact, 'ml-auto h-8 px-3 text-ink')
const gapChip = cn(btnQuiet, btnCompact, 'h-7 px-2.5 text-coral-deep')
const setupShell = 'flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center'

const COVER_BANNER_DISMISS_KEY = 'pcl.banner.dismiss.covers'
const DESCRIPTION_BANNER_DISMISS_KEY = 'pcl.banner.dismiss.descriptions'

function readStoredSignature(key) {
  try {
    return localStorage.getItem(key) || ''
  } catch {
    return ''
  }
}

function storeSignature(key, signature) {
  try {
    localStorage.setItem(key, signature)
  } catch {
    // Dismissal still applies for this session.
  }
}

function coursePathsSignature(list) {
  return list
    .map((course) => course.path)
    .sort()
    .join('\0')
}

function BannerDismiss({ onClick }) {
  return (
    <button
      type="button"
      className={cn(
        iconOnly,
        'size-7 text-warn-text/70 enabled:hover:bg-warn-text/10 enabled:hover:text-warn-text'
      )}
      onClick={onClick}
      aria-label="Ocultar aviso"
      title="Ocultar aviso"
    >
      <X aria-hidden="true" />
    </button>
  )
}

function DesktopShellNotice() {
  return (
    <div className={setupShell}>
      <img
        src={brandMark}
        alt=""
        width={72}
        height={72}
        className="rounded-xl shadow-lift ring-1 ring-ink/8"
      />
      <h1 className="m-0 font-display text-3xl font-bold">Abre la ventana de la app</h1>
      <p className="m-0 max-w-[28rem] text-ink-soft">
        Esta página en el navegador no tiene acceso a la biblioteca. Usa la ventana de escritorio
        que abre <strong>bun dev</strong>.
      </p>
    </div>
  )
}

/**
 * The Biblioteca page while no course folder is connected. The rest of the app
 * (notes, sources, cards) keeps working: it lives in the app's own data, not the folder.
 */
function LibrarySetup({ onPathSet, onNavigate }) {
  const [isPicking, setIsPicking] = useState(false)

  const handlePick = async () => {
    setIsPicking(true)
    try {
      const result = await window.api.pickLibraryFolder()
      if (!result.canceled && result.valid) {
        toast.success('Carpeta seleccionada')
        onPathSet(result.path)
      }
    } catch (error) {
      toast.error(error.message || 'No se pudo configurar la carpeta')
    } finally {
      setIsPicking(false)
    }
  }

  const prompt = (
    <div className={cn(setupShell, 'min-h-0 flex-1')}>
      <img
        src={brandMark}
        alt=""
        width={72}
        height={72}
        className="rounded-xl shadow-lift ring-1 ring-ink/8"
      />
      <h2 className="m-0 font-display text-3xl font-bold tracking-tight">Catálogo de cursos</h2>
      <p className="m-0 max-w-[28rem] text-ink-soft">
        Elige la carpeta que contiene tus cursos para ver tu biblioteca.
      </p>
      <button
        type="button"
        className={cn(btnPrimary, 'h-10 px-5')}
        onClick={handlePick}
        disabled={isPicking}
      >
        <FolderOpen size={16} aria-hidden="true" />
        {isPicking ? 'Abriendo…' : 'Elegir carpeta'}
      </button>
      <p className="m-0 max-w-[28rem] text-sm text-ink-soft">
        Mientras tanto puedes usar Anotaciones, Fuentes y Tarjetas desde el menú de arriba.
      </p>
    </div>
  )

  return (
    <div className={pageShell}>
      <AppHeader active="library" onNavigate={onNavigate} actions={<NotionSyncButton />} />
      {prompt}
    </div>
  )
}

function ContinueHub({ courses, onSelect, onOpenCourse, onOpenModal, onToggleInProcess }) {
  if (!courses.length) return null

  return (
    <section className="mb-8" aria-label="Continuar aprendiendo">
      <div className={sectionHeading}>
        <h2 className={sectionTitle}>Continuar aprendiendo</h2>
        <span className={sectionMeta}>
          {courses.length} reciente{courses.length === 1 ? '' : 's'}
        </span>
      </div>
      <div className="-mx-1 grid auto-cols-[minmax(220px,260px)] grid-flow-col gap-4 overflow-x-auto px-1 pt-1 pb-4 [scroll-snap-type:x_mandatory] [&>*]:[scroll-snap-align:start]">
        {courses.slice(0, 12).map((course) => (
          <CourseCard
            key={`hub-${course.path}`}
            course={course}
            showLearningMeta
            onSelect={onSelect}
            onOpenCourse={onOpenCourse}
            onOpenModalClick={onOpenModal}
            onToggleInProcess={onToggleInProcess}
            tabIndex={0}
          />
        ))}
      </div>
    </section>
  )
}

function FilterableCoursesGrid({
  courses,
  isLoading,
  onRefresh,
  onChangeLibrary,
  onOpenCourse,
  onNavigate,
  zipExport
}) {
  const [filterText, setFilterText] = useState('')
  const [isCardLayout, setIsCardLayout] = useState(true)
  const [isInProcessOnly, setIsInProcessOnly] = useState(false)
  const [isNewOnly, setIsNewOnly] = useState(false)
  const [recentlyViewedOnly, setRecentlyViewedOnly] = useState(false)
  const [missingPropsOnly, setMissingPropsOnly] = useState(false)
  const [untaggedOnly, setUntaggedOnly] = useState(false)
  const [gapFilter, setGapFilter] = useState('')
  const [institutionFilter, setInstitutionFilter] = useState('')
  const [programFilter, setProgramFilter] = useState('')
  const [themeFilter, setThemeFilter] = useState('')
  const [mediaFilter, setMediaFilter] = useState('')
  const [minRate, setMinRate] = useState(0)
  const [minExcitement, setMinExcitement] = useState(0)
  const [sortMode, setSortMode] = useState('az')
  const [columnSort, setColumnSort] = useState(null)
  const [columnFilters, setColumnFilters] = useState(EMPTY_COLUMN_FILTERS)
  const [selectedPath, setSelectedPath] = useState(null)
  const [pickedPaths, setPickedPaths] = useState(() => new Set())
  const pickAnchorRef = useRef(null)
  const [focusIndex, setFocusIndex] = useState(-1)
  const [editingCourse, setEditingCourse] = useState(null)
  const [isExporting, setIsExporting] = useState(false)
  const [importMissingOpen, setImportMissingOpen] = useState(false)
  const [coverSearch, setCoverSearch] = useState(null)
  const [descriptionBatchOpen, setDescriptionBatchOpen] = useState(false)
  const [programsBatch, setProgramsBatch] = useState(null)
  const [dismissedCoverSignature, setDismissedCoverSignature] = useState(() =>
    readStoredSignature(COVER_BANNER_DISMISS_KEY)
  )
  const [dismissedDescriptionSignature, setDismissedDescriptionSignature] = useState(() =>
    readStoredSignature(DESCRIPTION_BANNER_DISMISS_KEY)
  )
  const debouncedFilter = useDebouncedValue(filterText, 200)

  const { institutions, programs, themes, media } = useMemo(
    () => collectCourseFacets(courses),
    [courses]
  )

  const missingPropsCourses = useMemo(() => courses.filter((c) => c.missingProps), [courses])
  const missingCoverCourses = useMemo(() => courses.filter((c) => !c.hasCover), [courses])
  const missingDescriptionCourses = useMemo(
    () => courses.filter((c) => !c.description?.summary),
    [courses]
  )
  const reviewCourses = useMemo(() => courses.filter((c) => c.needsReview === true), [courses])
  const missingProgramsCount = useMemo(
    () => courses.filter((c) => !c.missingProps && !(c.programs || []).length).length,
    [courses]
  )
  const missingCoverSignature = useMemo(
    () => coursePathsSignature(missingCoverCourses),
    [missingCoverCourses]
  )
  const missingDescriptionSignature = useMemo(
    () => coursePathsSignature(missingDescriptionCourses),
    [missingDescriptionCourses]
  )
  const showCoverBanner =
    missingCoverCourses.length > 0 && dismissedCoverSignature !== missingCoverSignature
  const showDescriptionBanner =
    missingDescriptionCourses.length > 0 &&
    dismissedDescriptionSignature !== missingDescriptionSignature
  const descriptionReplyPending = useBriefPending('descriptions')

  const inProgressCourses = useMemo(
    () => courses.filter((c) => !c.missingProps && c.isInProcess),
    [courses]
  )

  const continueCourses = useMemo(() => {
    return courses
      .filter((c) => {
        if (c.missingProps) return false
        const learning = c.learning
        if (!learning?.lastOpenedAt) return false
        if (learning.status === 'completed') return false
        return true
      })
      .sort((a, b) => (b.learning?.lastOpenedAt || 0) - (a.learning?.lastOpenedAt || 0))
  }, [courses])

  const sortedCourses = useMemo(() => {
    const libraryFilters = {
      query: debouncedFilter,
      isInProcessOnly,
      isNewOnly,
      recentlyViewedOnly,
      missingPropsOnly,
      untaggedOnly,
      gap: gapFilter,
      institution: institutionFilter,
      program: programFilter,
      theme: themeFilter,
      media: mediaFilter,
      minRate,
      minExcitement
    }
    const filtered = courses.filter(
      (course) =>
        courseMatchesLibraryFilters(course, libraryFilters) &&
        (isCardLayout || matchesColumnFilters(course, columnFilters))
    )

    return [...filtered].sort((a, b) => {
      if (!isCardLayout && columnSort) {
        return compareCourses(a, b, columnSort.key, columnSort.dir)
      }
      if (sortMode === 'recent') {
        const viewed = (course) =>
          Math.max(course.learning?.lastViewedAt || 0, course.learning?.lastOpenedAt || 0)
        return viewed(b) - viewed(a)
      }
      if (sortMode === 'added' || sortMode === 'addedOldest') {
        const diff = (b.addedAt || 0) - (a.addedAt || 0)
        if (diff !== 0) return sortMode === 'addedOldest' ? -diff : diff
      }
      if (sortMode === 'newest') {
        return (b.folderMtimeMs || 0) - (a.folderMtimeMs || 0)
      }
      if (sortMode === 'rate') {
        const diff = (Number(b.rate) || 0) - (Number(a.rate) || 0)
        if (diff !== 0) return diff
      }
      if (sortMode === 'excitement') {
        const diff = (Number(b.learning?.excitement) || 0) - (Number(a.learning?.excitement) || 0)
        if (diff !== 0) return diff
      }
      if (sortMode === 'progress') {
        const diff = (b.learning?.percent || 0) - (a.learning?.percent || 0)
        if (diff !== 0) return diff
      }
      if (sortMode === 'inProgress') {
        const diff = Number(Boolean(b.isInProcess)) - Number(Boolean(a.isInProcess))
        if (diff !== 0) return diff
      }
      const cmp = (a.title || '').localeCompare(b.title || '', undefined, {
        sensitivity: 'base'
      })
      return sortMode === 'za' ? -cmp : cmp
    })
  }, [
    courses,
    debouncedFilter,
    isInProcessOnly,
    isNewOnly,
    recentlyViewedOnly,
    missingPropsOnly,
    untaggedOnly,
    gapFilter,
    institutionFilter,
    programFilter,
    themeFilter,
    mediaFilter,
    minRate,
    minExcitement,
    sortMode,
    isCardLayout,
    columnSort,
    columnFilters
  ])

  const handleSelectCourse = useCallback((course) => {
    if (!course) {
      setSelectedPath(null)
      return
    }
    setSelectedPath(course.path)
  }, [])

  const visiblePaths = useMemo(() => sortedCourses.map((course) => course.path), [sortedCourses])
  const allVisiblePicked =
    visiblePaths.length > 0 && visiblePaths.every((coursePath) => pickedPaths.has(coursePath))
  const someVisiblePicked = visiblePaths.some((coursePath) => pickedPaths.has(coursePath))
  const exportPaths = useMemo(() => {
    const known = new Set(courses.map((course) => course.path))
    return [...pickedPaths].filter((coursePath) => known.has(coursePath))
  }, [courses, pickedPaths])

  const handleTogglePick = useCallback(
    (course, { range = false } = {}) => {
      if (!course?.path) return
      setPickedPaths((current) => {
        const result = applyCoursePick(current, visiblePaths, course.path, {
          range,
          anchor: pickAnchorRef.current
        })
        pickAnchorRef.current = result.anchor
        return result.selected
      })
    },
    [visiblePaths]
  )

  const toggleVisiblePicks = useCallback(() => {
    setPickedPaths((current) => {
      const next = new Set(current)
      if (allVisiblePicked) {
        for (const coursePath of visiblePaths) next.delete(coursePath)
      } else {
        for (const coursePath of visiblePaths) next.add(coursePath)
      }
      return next
    })
    pickAnchorRef.current = visiblePaths.at(-1) || null
  }, [allVisiblePicked, visiblePaths])

  const clearPicks = useCallback(() => {
    setPickedPaths(new Set())
    pickAnchorRef.current = null
  }, [])

  const handleExportZip = useCallback(async () => {
    const result = await zipExport.run(exportPaths)
    if (result?.ok) clearPicks()
  }, [clearPicks, exportPaths, zipExport])

  const handleOpenCourse = useCallback(
    (course, target = null) => {
      if (course && onOpenCourse) onOpenCourse(course, target)
    },
    [onOpenCourse]
  )

  const handleOpenEdit = useCallback((course) => {
    setEditingCourse(course)
  }, [])

  const handleToggleInProcess = useCallback(async (course, newValue) => {
    const result = await window.api.updateCourseProperty(course.path, 'isInProcess', newValue)
    if (!result.success) {
      throw new Error(result.error || 'Update failed')
    }
    toast.success(newValue ? 'Marcado en curso' : 'Quitado de en curso')
  }, [])

  const handleExportCourses = useCallback(async () => {
    if (!courses.length || isExporting) return
    setIsExporting(true)
    try {
      const stamp = new Date().toISOString().slice(0, 10)
      const result = await exportViaDialog({
        defaultPath: `cursos-${stamp}.json`,
        filters: [
          { name: 'JSON', extensions: ['json'] },
          { name: 'Todos', extensions: ['*'] }
        ],
        dataText: stringifyCourseCatalog(courses)
      })
      if (!result.canceled) {
        const n = courses.length
        toast.success(`${n} curso${n === 1 ? '' : 's'} exportado${n === 1 ? '' : 's'}`)
      }
    } catch (err) {
      toast.error(err.message || 'No se pudo exportar')
    } finally {
      setIsExporting(false)
    }
  }, [courses, isExporting])

  const handleOpenImportMissing = useCallback(() => {
    if (missingPropsCourses.length === 0) return
    setImportMissingOpen(true)
  }, [missingPropsCourses.length])

  const handleOpenCoverSearch = useCallback(() => {
    if (missingCoverCourses.length === 0) return
    // Follow the grid order when the grid already shows only these courses.
    const queue =
      gapFilter === 'cover' && sortedCourses.length ? sortedCourses : missingCoverCourses
    setCoverSearch({ courses: queue })
  }, [gapFilter, missingCoverCourses, sortedCourses])

  const toggleGapFilter = useCallback((gap) => {
    setGapFilter((current) => (current === gap ? '' : gap))
  }, [])

  const handleOpenDescriptionBatch = useCallback(() => {
    if (missingDescriptionCourses.length === 0) return
    setDescriptionBatchOpen(true)
  }, [missingDescriptionCourses.length])

  const dismissCoverBanner = useCallback(() => {
    storeSignature(COVER_BANNER_DISMISS_KEY, missingCoverSignature)
    setDismissedCoverSignature(missingCoverSignature)
  }, [missingCoverSignature])

  const dismissDescriptionBanner = useCallback(() => {
    storeSignature(DESCRIPTION_BANNER_DISMISS_KEY, missingDescriptionSignature)
    setDismissedDescriptionSignature(missingDescriptionSignature)
  }, [missingDescriptionSignature])

  const handleGenerateOne = useCallback(
    async (course) => {
      try {
        await window.api.generateCourseProps(course.path)
        toast.success('Propiedades generadas')
        onRefresh?.()
      } catch (err) {
        toast.error(err.message || 'Error')
      }
    },
    [onRefresh]
  )

  useEffect(() => {
    const onKeyDown = (e) => {
      const t = e.target
      const tag = t?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (t?.isContentEditable || t?.closest?.('[contenteditable="true"], .note-editor')) return
      if (e.key === 'Escape') {
        if (importMissingOpen) {
          setImportMissingOpen(false)
          return
        }
        if (editingCourse) {
          setEditingCourse(null)
          return
        }
        if (pickedPaths.size) {
          setPickedPaths(new Set())
          pickAnchorRef.current = null
          return
        }
        setSelectedPath(null)
        return
      }
      if (!sortedCourses.length) return

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        setFocusIndex((i) => {
          const base = i < 0 ? -1 : i
          const next = Math.min(base + 1, sortedCourses.length - 1)
          setSelectedPath(sortedCourses[next].path)
          return next
        })
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        setFocusIndex((i) => {
          const base = i < 0 ? 0 : i
          const next = Math.max(base - 1, 0)
          setSelectedPath(sortedCourses[next].path)
          return next
        })
      } else if (e.key === 'Enter' && selectedPath) {
        const course = sortedCourses.find((c) => c.path === selectedPath)
        if (course) {
          e.preventDefault()
          handleOpenCourse(course)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    sortedCourses,
    editingCourse,
    importMissingOpen,
    selectedPath,
    pickedPaths.size,
    handleOpenCourse
  ])

  const selectedCourse = useMemo(() => {
    if (!selectedPath) return null
    return (
      courses.find((c) => c.path === selectedPath) ||
      sortedCourses.find((c) => c.path === selectedPath) ||
      null
    )
  }, [courses, sortedCourses, selectedPath])

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <LibraryHeader
        filterText={filterText}
        onFilterTextChange={setFilterText}
        isCardLayout={isCardLayout}
        onCardLayoutChange={setIsCardLayout}
        isInProcessOnly={isInProcessOnly}
        onInProcessOnlyChange={setIsInProcessOnly}
        isNewOnly={isNewOnly}
        onNewOnlyChange={setIsNewOnly}
        recentlyViewedOnly={recentlyViewedOnly}
        onRecentlyViewedOnlyChange={setRecentlyViewedOnly}
        missingPropsOnly={missingPropsOnly}
        onMissingPropsOnlyChange={setMissingPropsOnly}
        untaggedOnly={untaggedOnly}
        onUntaggedOnlyChange={setUntaggedOnly}
        courseCount={sortedCourses.length}
        isLoading={isLoading}
        onRefresh={onRefresh}
        onChangeLibrary={onChangeLibrary}
        onNavigate={onNavigate}
        institutions={institutions}
        programs={programs}
        themes={themes}
        media={media}
        institutionFilter={institutionFilter}
        onInstitutionFilterChange={setInstitutionFilter}
        programFilter={programFilter}
        onProgramFilterChange={setProgramFilter}
        themeFilter={themeFilter}
        onThemeFilterChange={setThemeFilter}
        mediaFilter={mediaFilter}
        onMediaFilterChange={setMediaFilter}
        minRate={minRate}
        onMinRateChange={setMinRate}
        minExcitement={minExcitement}
        onMinExcitementChange={setMinExcitement}
        sortMode={sortMode}
        onSortModeChange={(value) => {
          setColumnSort(null)
          setSortMode(value)
        }}
        onExportCourses={handleExportCourses}
        isExporting={isExporting}
        canExport={courses.length > 0}
        missingCoverCount={missingCoverCourses.length}
        missingDescriptionCount={missingDescriptionCourses.length}
        onSearchCovers={handleOpenCoverSearch}
        onWriteDescriptions={handleOpenDescriptionBatch}
        missingProgramsCount={missingProgramsCount}
        onGuessPrograms={() => setProgramsBatch({ paths: null })}
      />

      <div
        className={cn(
          'flex min-h-0 min-w-0 flex-1 items-stretch',
          selectedCourse && 'max-[900px]:flex-col'
        )}
      >
        <div className="w-full min-w-0 flex-auto overflow-x-hidden overflow-y-auto px-6 pt-5 pb-10">
          {isLoading && courses.length === 0 ? (
            <div className="flex h-[55vh] w-full items-center justify-center">
              <Loader />
            </div>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap gap-3">
                <div className={statCard}>
                  <div>
                    <div className={statValue}>{courses.length}</div>
                    <div className={statLabel}>Total</div>
                  </div>
                </div>
                <div className={statCard}>
                  <div>
                    <div className={statValue}>{inProgressCourses.length}</div>
                    <div className={statLabel}>En curso</div>
                  </div>
                </div>
                <div className={statCard}>
                  <div>
                    <div className={statValue}>{institutions.length}</div>
                    <div className={statLabel}>Academias</div>
                  </div>
                </div>
                {missingPropsCourses.length > 0 ? (
                  <div className={statCard}>
                    <div>
                      <div className={statValue}>{missingPropsCourses.length}</div>
                      <div className={statLabel}>Sin props</div>
                    </div>
                  </div>
                ) : null}
              </div>

              {(missingPropsCourses.length > 0 && !missingPropsOnly) ||
              showCoverBanner ||
              showDescriptionBanner ||
              reviewCourses.length > 0 ? (
                <div className="mb-8 flex flex-col gap-2">
                  {missingPropsCourses.length > 0 && !missingPropsOnly ? (
                    <div className={notice} role="status">
                      <div className="flex items-center gap-2.5">
                        <FileWarning className={noticeIcon} aria-hidden="true" />
                        <span>
                          <strong>{missingPropsCourses.length}</strong> curso
                          {missingPropsCourses.length === 1 ? '' : 's'} sin{' '}
                          <code>courseProps.json</code>
                        </span>
                      </div>
                      <div className={bannerActions}>
                        <button
                          type="button"
                          className={noticeBtnGhost}
                          onClick={() => setMissingPropsOnly(true)}
                        >
                          Verlos
                        </button>
                        <button
                          type="button"
                          className={noticeBtn}
                          onClick={handleOpenImportMissing}
                        >
                          Elegir e importar
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {showCoverBanner ? (
                    <div className={notice} role="status">
                      <div className="flex items-center gap-2.5">
                        <ImageOff className={noticeIcon} aria-hidden="true" />
                        <span>
                          <strong>{missingCoverCourses.length}</strong> curso
                          {missingCoverCourses.length === 1 ? '' : 's'} sin portada
                        </span>
                      </div>
                      <div className={bannerActions}>
                        <button
                          type="button"
                          className={noticeBtnGhost}
                          aria-pressed={gapFilter === 'cover'}
                          onClick={() => toggleGapFilter('cover')}
                        >
                          {gapFilter === 'cover' ? 'Ver todos' : 'Verlos'}
                        </button>
                        <button type="button" className={noticeBtn} onClick={handleOpenCoverSearch}>
                          Buscar portadas
                        </button>
                        <BannerDismiss onClick={dismissCoverBanner} />
                      </div>
                    </div>
                  ) : null}

                  {showDescriptionBanner ? (
                    <div className={notice} role="status">
                      <div className="flex items-center gap-2.5">
                        <FileText className={noticeIcon} aria-hidden="true" />
                        <span>
                          <strong>{missingDescriptionCourses.length}</strong> curso
                          {missingDescriptionCourses.length === 1 ? '' : 's'} sin descripción
                          {descriptionReplyPending ? (
                            <span className="text-warn-text/75">
                              {' '}
                              · encargo copiado, falta pegar la respuesta
                            </span>
                          ) : null}
                        </span>
                      </div>
                      <div className={bannerActions}>
                        <button
                          type="button"
                          className={noticeBtnGhost}
                          aria-pressed={gapFilter === 'description'}
                          onClick={() => toggleGapFilter('description')}
                        >
                          {gapFilter === 'description' ? 'Ver todos' : 'Verlos'}
                        </button>
                        <button
                          type="button"
                          className={noticeBtn}
                          onClick={handleOpenDescriptionBatch}
                        >
                          {descriptionReplyPending ? 'Pegar respuesta' : 'Escribir descripciones'}
                        </button>
                        <BannerDismiss onClick={dismissDescriptionBanner} />
                      </div>
                    </div>
                  ) : null}

                  {reviewCourses.length > 0 ? (
                    <div className={notice} role="status">
                      <div className="flex items-center gap-2.5">
                        <Flag className={noticeIcon} aria-hidden="true" />
                        <span>
                          <strong>{reviewCourses.length}</strong> curso
                          {reviewCourses.length === 1 ? '' : 's'} por revisar
                        </span>
                      </div>
                      <div className={bannerActions}>
                        <button
                          type="button"
                          className={noticeBtnGhost}
                          aria-pressed={gapFilter === 'review'}
                          onClick={() => toggleGapFilter('review')}
                        >
                          {gapFilter === 'review' ? 'Ver todos' : 'Verlos'}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {!isInProcessOnly &&
                !isNewOnly &&
                !recentlyViewedOnly &&
                !missingPropsOnly &&
                !untaggedOnly &&
                !gapFilter &&
                !debouncedFilter &&
                !institutionFilter &&
                !programFilter &&
                !themeFilter &&
                !mediaFilter &&
                !minRate &&
                !minExcitement &&
                !hasColumnFilters(columnFilters) && (
                  <ContinueHub
                    courses={continueCourses}
                    onSelect={handleSelectCourse}
                    onOpenCourse={handleOpenCourse}
                    onOpenModal={handleOpenEdit}
                    onToggleInProcess={handleToggleInProcess}
                  />
                )}

              <div className={sectionHeading}>
                <h2 className={sectionTitle}>Biblioteca</h2>
                <span className={sectionMeta}>
                  {sortedCourses.length} resultado{sortedCourses.length === 1 ? '' : 's'}
                </span>
                {gapFilter ? (
                  <button type="button" className={gapChip} onClick={() => setGapFilter('')}>
                    {gapFilter === 'cover'
                      ? 'Sin portada'
                      : gapFilter === 'review'
                        ? 'Por revisar'
                        : 'Sin descripción'}{' '}
                    · Quitar filtro
                  </button>
                ) : null}
                <button
                  type="button"
                  className={clearBtn}
                  onClick={toggleVisiblePicks}
                  disabled={!sortedCourses.length || zipExport.exporting}
                >
                  {allVisiblePicked ? 'Quitar selección' : 'Seleccionar resultados'}
                </button>
                {!isCardLayout && hasColumnFilters(columnFilters) ? (
                  <button
                    type="button"
                    className={clearBtn}
                    onClick={() => setColumnFilters(EMPTY_COLUMN_FILTERS)}
                  >
                    Limpiar columnas
                  </button>
                ) : null}
              </div>

              {missingPropsOnly && missingPropsCourses.length > 0 ? (
                <div className={cn(notice, 'mb-3')}>
                  <span>Elige carpetas y genera propiedades desde el nombre.</span>
                  <button type="button" className={noticeBtn} onClick={handleOpenImportMissing}>
                    Elegir e importar
                  </button>
                </div>
              ) : null}

              <CoursesGrid
                courses={sortedCourses}
                isCardLayout={isCardLayout}
                selectedPath={selectedPath}
                pickedPaths={pickedPaths}
                onSelectCourse={handleSelectCourse}
                onTogglePick={handleTogglePick}
                allVisiblePicked={allVisiblePicked}
                someVisiblePicked={someVisiblePicked}
                onToggleVisible={toggleVisiblePicks}
                onOpenCourse={handleOpenCourse}
                onOpenModal={handleOpenEdit}
                onToggleInProcess={handleToggleInProcess}
                focusIndex={focusIndex}
                columnSort={columnSort}
                onColumnSort={(key, kind) =>
                  setColumnSort((current) => nextColumnSort(current, key, kind))
                }
                columnFilters={columnFilters}
                onColumnFilter={(key, value) =>
                  setColumnFilters((current) => ({ ...current, [key]: value }))
                }
                institutions={institutions}
                programs={programs}
                themes={themes}
              />

              {zipExport.exporting ? null : (
                <CourseZipBar
                  count={exportPaths.length}
                  onClear={clearPicks}
                  onExport={handleExportZip}
                />
              )}

              {editingCourse && (
                <CourseEditModal
                  course={editingCourse}
                  programOptions={programs}
                  themeOptions={themes}
                  mediaOptions={media}
                  onCourseUpdated={() => {
                    setEditingCourse(null)
                    onRefresh?.()
                  }}
                  onClose={() => setEditingCourse(null)}
                />
              )}

              {importMissingOpen && (
                <ImportMissingPropsModal
                  courses={missingPropsCourses}
                  onImported={() => {
                    setImportMissingOpen(false)
                    onRefresh?.()
                  }}
                  onClose={() => setImportMissingOpen(false)}
                />
              )}

              {coverSearch ? (
                <CoverSearchModal
                  courses={coverSearch.courses}
                  onClose={() => setCoverSearch(null)}
                />
              ) : null}

              {descriptionBatchOpen ? (
                <CourseDescriptionBatch
                  courses={missingDescriptionCourses}
                  onClose={() => setDescriptionBatchOpen(false)}
                />
              ) : null}

              {programsBatch ? (
                <CourseProgramsBatch
                  courses={courses.filter((c) => !c.missingProps)}
                  initialPaths={programsBatch.paths}
                  onClose={() => setProgramsBatch(null)}
                />
              ) : null}
            </>
          )}
        </div>

        {selectedCourse && (
          <CourseDetailPanel
            course={selectedCourse}
            onClose={() => handleSelectCourse(null)}
            onOpenCourse={handleOpenCourse}
            onEdit={handleOpenEdit}
            onToggleInProcess={handleToggleInProcess}
            onGenerateProps={
              selectedCourse.missingProps ? () => handleGenerateOne(selectedCourse) : null
            }
            onSearchCover={() => setCoverSearch({ courses: [selectedCourse] })}
            onGuessPrograms={(course) => setProgramsBatch({ paths: [course.path] })}
            onToggleReview={(course) =>
              window.api
                .updateCourse(course.path, { needsReview: !course.needsReview })
                .catch((err) => toast.error(err?.message || 'No se pudo actualizar'))
            }
          />
        )}
      </div>
    </div>
  )
}

function App() {
  const annotationsWindowMode = useMemo(() => getAnnotationsWindowMode(), [])
  const [isLoading, setIsLoading] = useState(true)
  const [shellMissing, setShellMissing] = useState(false)
  const [courses, setCourses] = useState([])
  const [libraryPath, setLibraryPath] = useState(null)
  const [needsSetup, setNeedsSetup] = useState(false)
  const needsSetupRef = useRef(false)
  needsSetupRef.current = needsSetup
  const [activeCoursePath, setActiveCoursePath] = useState(null)
  const [resumeTarget, setResumeTarget] = useState(null)
  const [liveJump, setLiveJump] = useState(null)
  const [libraryStudyMode, setLibraryStudyMode] = useState(null)
  const [annotationsCoursePath, setAnnotationsCoursePath] = useState('')
  const libraryStudyModeRef = useRef(null)
  const [returnStudy, setReturnStudy] = useState(null)
  // A saved link to open in Fuentes, optionally at a second of its video.
  const [sourceTarget, setSourceTarget] = useState(null)
  libraryStudyModeRef.current = libraryStudyMode
  const zipExport = useCourseZipExport()
  const loadingRef = useRef(false)
  const activeCoursePathRef = useRef(null)
  activeCoursePathRef.current = activeCoursePath

  useEffect(() => {
    const onKeyDown = (event) => {
      focusSearchOnShortcut(event)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  const coursesRef = useRef(courses)
  coursesRef.current = courses

  const mergeLearning = useCallback(async (list) => {
    const visible = (list || []).filter((course) => !isCourseHidden(course))
    try {
      const [progressMap, notesMap] = await Promise.all([
        window.api.getAllCourseProgress(),
        window.api.getNotesSearchByCourse()
      ])
      return visible.map((course) => ({
        ...course,
        learning: progressMap[course.path] || null,
        notesSearchText: notesMap[course.path] || ''
      }))
    } catch {
      return visible.map((course) => ({
        ...course,
        learning: null,
        notesSearchText: ''
      }))
    }
  }, [])

  const loadCourses = useCallback(async () => {
    if (!window.api?.getLibraryPath) {
      setShellMissing(true)
      setIsLoading(false)
      return
    }
    if (loadingRef.current) return
    loadingRef.current = true
    setIsLoading(true)
    try {
      const lib = await window.api.getLibraryPath()
      if (!lib.valid) {
        setNeedsSetup(true)
        setLibraryPath(null)
        setCourses([])
        return
      }
      setNeedsSetup(false)
      setLibraryPath(lib.path)
      const list = await window.api.listCourses()
      setCourses(await mergeLearning(list))
    } catch (error) {
      console.error('Error loading courses:', error)
      toast.error(error.message || 'No se pudieron cargar los cursos')
      setCourses([])
    } finally {
      setIsLoading(false)
      loadingRef.current = false
    }
  }, [mergeLearning])

  const refreshCourses = useCallback(async () => {
    if (needsSetupRef.current) {
      loadCourses()
      return
    }
    if (loadingRef.current) return
    loadingRef.current = true
    setIsLoading(true)
    try {
      const list = await window.api.refreshCourses()
      setCourses(await mergeLearning(list))
      toast.success('Biblioteca actualizada')
    } catch (error) {
      console.error('Error refreshing courses:', error)
      toast.error(error.message || 'Error al refrescar')
    } finally {
      setIsLoading(false)
      loadingRef.current = false
    }
  }, [mergeLearning, loadCourses])

  const handleLearningProgressChange = useCallback((coursePath, learning) => {
    setCourses((prev) =>
      prev.map((course) => (course.path === coursePath ? { ...course, learning } : course))
    )
  }, [])

  const recordView = useCallback((coursePath) => {
    if (!coursePath) return
    window.api
      .recordCourseView(coursePath)
      .then((learning) => {
        if (!learning) return
        setCourses((prev) =>
          prev.map((course) => {
            if (course.path !== coursePath) return course
            if (!course.learning) return { ...course, learning }
            return {
              ...course,
              learning: {
                ...course.learning,
                lastViewedAt: learning.lastViewedAt,
                isRecentlyViewed: Boolean(learning.isRecentlyViewed)
              }
            }
          })
        )
      })
      .catch(() => {})
  }, [])

  const openCourse = useCallback(
    (course, target = null, origin = null) => {
      if (!course?.path) return
      setResumeTarget(target)
      const from = libraryStudyModeRef.current
      setReturnStudy(
        from === 'annotations' ||
          from === 'projects' ||
          from === 'calendar' ||
          from === 'playlists' ||
          from === 'cierres' ||
          from === 'flashcards' ||
          from === 'toolkit'
          ? { mode: from, ...(from === 'annotations' ? origin : null) }
          : null
      )
      setLibraryStudyMode(null)
      setActiveCoursePath(course.path)
      recordView(course.path)
    },
    [recordView]
  )

  const handleChangeLibrary = useCallback(async () => {
    try {
      const result = await window.api.pickLibraryFolder()
      if (!result.canceled && result.valid) {
        setLibraryPath(result.path)
        setNeedsSetup(false)
        await loadCourses()
        toast.success('Carpeta actualizada')
      }
    } catch (error) {
      toast.error(error.message || 'No se pudo cambiar la carpeta')
    }
  }, [loadCourses])

  useEffect(() => {
    if (!window.api?.onCourseUpdated || !window.api?.onLibraryChanged) {
      setShellMissing(true)
      setIsLoading(false)
      return
    }

    loadCourses()

    const unsubscribeUpdated = window.api.onCourseUpdated((update) => {
      const hidden =
        isCourseHidden(update.fullData) || (update.property === 'hide' && update.value === true)
      if (hidden) {
        if (activeCoursePathRef.current === update.coursePath) {
          setActiveCoursePath(null)
          setResumeTarget(null)
        }
        setCourses((prev) => prev.filter((course) => course.path !== update.coursePath))
        return
      }
      setCourses((prev) =>
        prev.map((course) => {
          if (course.path !== update.coursePath) return course
          if (update.fullData) {
            return {
              ...course,
              ...update.fullData,
              missingProps: update.fullData.missingProps ?? false,
              hasProps: update.fullData.hasProps ?? true,
              addedAt: update.fullData.addedAt ?? course.addedAt,
              isNew:
                typeof update.fullData.addedAt === 'number' ? update.fullData.isNew : course.isNew,
              learning: course.learning,
              notesSearchText: course.notesSearchText
            }
          }
          if (update.property) return { ...course, [update.property]: update.value }
          return course
        })
      )
    })

    const unsubscribeLibrary = window.api.onLibraryChanged(() => {
      loadCourses()
    })

    const unsubscribeProgress = window.api.onProgressChanged?.(() => {
      if (!coursesRef.current.length) return
      mergeLearning(coursesRef.current).then((next) => {
        if (next) setCourses(next)
      })
    })

    const unsubscribeJump = annotationsWindowMode
      ? null
      : window.api.onAnnotationsJump?.((payload) => {
          if (payload?.sourceId) {
            setReturnStudy(null)
            setActiveCoursePath(null)
            setSourceTarget({ id: payload.sourceId, timeSec: payload.timeSec ?? null, at: Date.now() })
            setLibraryStudyMode('sources')
            return
          }
          if (!payload?.coursePath) return
          if (!coursesRef.current.some((course) => course.path === payload.coursePath)) return
          setReturnStudy(null)
          setLibraryStudyMode(null)
          const target = {
            lessonRelativePath: payload.lessonRelativePath || null,
            timeSec: payload.timeSec ?? null,
            projectId: payload.projectId || null
          }
          if (activeCoursePathRef.current === payload.coursePath) {
            setLiveJump({ ...target, coursePath: payload.coursePath, id: Date.now() })
            recordView(payload.coursePath)
            return
          }
          setResumeTarget(target)
          setActiveCoursePath(payload.coursePath)
          recordView(payload.coursePath)
        })

    const handleKeyDown = (e) => {
      if (e.ctrlKey && e.key.toLowerCase() === 'r') {
        e.preventDefault()
        refreshCourses()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      unsubscribeUpdated()
      unsubscribeLibrary()
      unsubscribeProgress?.()
      unsubscribeJump?.()
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [loadCourses, refreshCourses, annotationsWindowMode, recordView])

  const activeCourse = useMemo(() => {
    if (!activeCoursePath) return null
    return (
      courses.find((course) => course.path === activeCoursePath && !isCourseHidden(course)) || null
    )
  }, [courses, activeCoursePath])

  useEffect(() => {
    if (isLoading || !activeCoursePath) return
    if (!courses.some((course) => course.path === activeCoursePath && !isCourseHidden(course))) {
      setActiveCoursePath(null)
      setResumeTarget(null)
    }
  }, [courses, activeCoursePath, isLoading])

  const navigateApp = useCallback((section) => {
    setActiveCoursePath(null)
    setResumeTarget(null)
    setReturnStudy(null)
    setAnnotationsCoursePath('')
    if (
      section === 'projects' ||
      section === 'calendar' ||
      section === 'annotations' ||
      section === 'playlists' ||
      section === 'cierres' ||
      section === 'flashcards' ||
      section === 'toolkit' ||
      section === 'sources'
    ) {
      setLibraryStudyMode(section)
      return
    }
    setLibraryStudyMode(null)
  }, [])

  // A class-start notification was clicked: show Calendario, where Hoy has the button to start.
  useEffect(() => {
    if (annotationsWindowMode) return undefined
    return window.api?.onCalendarOpen?.(() => navigateApp('calendar'))
  }, [annotationsWindowMode, navigateApp])

  // Where the system has no notifications, the class alert shows inside the app.
  useEffect(() => {
    if (annotationsWindowMode) return undefined
    return window.api?.onCalendarAlert?.((alert) => {
      toast(
        (t) => (
          <span className="flex items-center gap-3">
            <span className="flex flex-col">
              <strong>{alert.title}</strong>
              <span className="text-xs text-ink-soft">{alert.body}</span>
            </span>
            <button
              type="button"
              className={cn(btnGhost, btnCompact)}
              onClick={() => {
                toast.dismiss(t.id)
                navigateApp('calendar')
              }}
            >
              Abrir
            </button>
          </span>
        ),
        { duration: 5 * 60 * 1000, id: `class-${alert.classId}` }
      )
    })
  }, [annotationsWindowMode, navigateApp])

  const openCourseAnnotations = useCallback((coursePath) => {
    setAnnotationsCoursePath(coursePath || '')
    setActiveCoursePath(null)
    setResumeTarget(null)
    setLiveJump(null)
    setReturnStudy(null)
    setLibraryStudyMode('annotations')
  }, [])

  const backFromAnnotations = useCallback(() => {
    const coursePath = annotationsCoursePath
    setAnnotationsCoursePath('')
    setReturnStudy(null)
    setLibraryStudyMode(null)
    if (!coursePath) return
    if (!courses.some((course) => course.path === coursePath && !isCourseHidden(course))) return
    setActiveCoursePath(coursePath)
    recordView(coursePath)
  }, [annotationsCoursePath, courses, recordView])

  return (
    <ErrorBoundary>
      <Toaster
        position="bottom-right"
        gutter={8}
        toastOptions={{
          style: {
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            background: 'var(--color-surface)',
            color: 'var(--color-ink)',
            boxShadow: 'var(--shadow-panel)',
            fontSize: 'var(--text-sm)',
            fontWeight: 500,
            padding: '10px 14px'
          },
          success: { iconTheme: { primary: 'var(--color-teal)', secondary: '#fff' } },
          error: { iconTheme: { primary: 'var(--color-coral)', secondary: '#fff' } }
        }}
      />
      {shellMissing ? (
        <DesktopShellNotice />
      ) : annotationsWindowMode ? (
        <AnnotationsPopoutView coursePath={annotationsWindowMode.coursePath} courses={courses} />
      ) : libraryStudyMode === 'annotations' ? (
        <LibraryStudyView
          courses={courses}
          initialCoursePath={
            returnStudy?.mode === 'annotations'
              ? returnStudy.courseFilter || ''
              : annotationsCoursePath
          }
          initialSelectedId={returnStudy?.mode === 'annotations' ? returnStudy.note || null : null}
          onNavigate={navigateApp}
          onOpenCourse={openCourse}
          onOpenSource={(target) => {
            setSourceTarget({ ...target, at: Date.now() })
            setLibraryStudyMode('sources')
          }}
          onBack={annotationsCoursePath ? backFromAnnotations : null}
        />
      ) : libraryStudyMode === 'sources' ? (
        <SourcesView onNavigate={navigateApp} openTarget={sourceTarget} />
      ) : libraryStudyMode === 'projects' ? (
        <ProjectsKanban courses={courses} onNavigate={navigateApp} onOpenCourse={openCourse} />
      ) : libraryStudyMode === 'calendar' ? (
        <CalendarView courses={courses} onNavigate={navigateApp} onOpenCourse={openCourse} />
      ) : libraryStudyMode === 'cierres' ? (
        <CierresFeed courses={courses} onNavigate={navigateApp} onOpenCourse={openCourse} />
      ) : libraryStudyMode === 'flashcards' ? (
        <FlashcardsView
          courses={courses}
          onNavigate={navigateApp}
          onOpenLesson={({ coursePath, lessonRelativePath, timeSec }) => {
            const course = courses.find((item) => item.path === coursePath)
            if (!course) {
              toast.error(courseMissingMessage(courses))
              return
            }
            openCourse(course, { lessonRelativePath, timeSec: timeSec ?? null })
          }}
          onOpenNote={(note) => {
            setAnnotationsCoursePath('')
            setReturnStudy({
              mode: 'annotations',
              note: note?.id ? { id: note.id, coursePath: note.coursePath || null } : null
            })
            setLibraryStudyMode('annotations')
          }}
        />
      ) : libraryStudyMode === 'toolkit' ? (
        <ToolkitView
          courses={courses}
          onNavigate={navigateApp}
          onOpenLesson={({ coursePath, lessonRelativePath, timeSec }) => {
            const course = courses.find((item) => item.path === coursePath)
            if (!course) {
              toast.error(courseMissingMessage(courses))
              return
            }
            openCourse(course, { lessonRelativePath, timeSec: timeSec ?? null })
          }}
          onOpenNote={(note) => {
            setAnnotationsCoursePath('')
            setReturnStudy({
              mode: 'annotations',
              note: note?.id ? { id: note.id, coursePath: note.coursePath || null } : null
            })
            setLibraryStudyMode('annotations')
          }}
        />
      ) : libraryStudyMode === 'playlists' ? (
        <PlaylistCanvas
          courses={courses}
          onNavigate={navigateApp}
          onOpenCourse={openCourse}
          zipExport={zipExport}
        />
      ) : activeCourse ? (
        <CourseRoom
          course={activeCourse}
          courses={courses}
          resumeTarget={resumeTarget}
          liveJump={liveJump}
          backLabel={
            returnStudy?.mode === 'annotations'
              ? 'Anotaciones'
              : returnStudy?.mode === 'cierres'
                ? 'Cierres'
                : returnStudy?.mode === 'calendar'
                  ? 'Calendario'
                  : returnStudy?.mode === 'toolkit'
                    ? 'Habilidades'
                    : 'Biblioteca'
          }
          onBack={() => {
            const back = returnStudy
            setActiveCoursePath(null)
            setResumeTarget(null)
            setLiveJump(null)
            if (back?.mode === 'annotations') {
              setLibraryStudyMode('annotations')
              return
            }
            setReturnStudy(null)
            if (back?.mode) setLibraryStudyMode(back.mode)
          }}
          onOpenExplorer={(c) => window.api.openCourseFolder(c.path)}
          onOpenAnnotations={openCourseAnnotations}
          onProgressChange={handleLearningProgressChange}
        />
      ) : needsSetup ? (
        <LibrarySetup
          onNavigate={navigateApp}
          onPathSet={(path) => {
            setLibraryPath(path)
            setNeedsSetup(false)
            loadCourses()
          }}
        />
      ) : (
        <FilterableCoursesGrid
          courses={courses}
          isLoading={isLoading}
          onRefresh={refreshCourses}
          libraryPath={libraryPath}
          onChangeLibrary={handleChangeLibrary}
          onNavigate={navigateApp}
          onOpenCourse={openCourse}
          zipExport={zipExport}
        />
      )}
      {zipExport.exporting ? (
        <CourseZipBar
          count={zipExport.count}
          listCount={zipExport.listCount}
          exporting
          progress={zipExport.progress}
          onCancel={zipExport.cancel}
        />
      ) : null}
    </ErrorBoundary>
  )
}

export default App
