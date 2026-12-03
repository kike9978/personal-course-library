import { contextBridge, ipcRenderer } from 'electron'

const api = {
  getLibraryPath: () => ipcRenderer.invoke('get-library-path'),
  setLibraryPath: (libraryPath) => ipcRenderer.invoke('set-library-path', libraryPath),
  pickLibraryFolder: () => ipcRenderer.invoke('pick-library-folder'),
  listCourses: () => ipcRenderer.invoke('list-courses'),
  getCourse: (coursePath) => ipcRenderer.invoke('get-course', coursePath),
  updateCourse: (coursePath, updates) =>
    ipcRenderer.invoke('update-course', { coursePath, updates }),
  updateCourseProperty: (coursePath, property, value) =>
    ipcRenderer.invoke('update-course-property', { coursePath, property, value }),
  openCourseFolder: (coursePath) => ipcRenderer.invoke('open-course-folder', coursePath),
  openCourseFile: (coursePath, relativePath) =>
    ipcRenderer.invoke('open-course-file', { coursePath, relativePath }),
  revealCourseFile: (coursePath, relativePath) =>
    ipcRenderer.invoke('reveal-course-file', { coursePath, relativePath }),
  getCoverImageUrl: (coursePath) => ipcRenderer.invoke('get-cover-image-url', coursePath),
  searchCoverCandidates: (payload) => ipcRenderer.invoke('search-cover-candidates', payload),
  saveCourseCover: (payload) => ipcRenderer.invoke('save-course-cover', payload),
  saveCourseCoverFromData: (payload) => ipcRenderer.invoke('save-course-cover-from-data', payload),
  openGoogleImageSearch: (query) => ipcRenderer.invoke('open-google-image-search', query),
  readClipboardText: () => ipcRenderer.invoke('read-clipboard-text'),
  refreshCourses: () => ipcRenderer.invoke('refresh-courses'),
  scanCourse: (coursePath, force = false) =>
    ipcRenderer.invoke('scan-course', { coursePath, force }),
  getLessonMediaUrl: (coursePath, relativePath) =>
    ipcRenderer.invoke('get-lesson-media-url', { coursePath, relativePath }),
  getCourseProgress: (coursePath) => ipcRenderer.invoke('get-course-progress', coursePath),
  getAllCourseProgress: () => ipcRenderer.invoke('get-all-course-progress'),
  getLessonProgress: (coursePath, relativePath) =>
    ipcRenderer.invoke('get-lesson-progress', { coursePath, relativePath }),
  setLessonProgress: (coursePath, update) =>
    ipcRenderer.invoke('set-lesson-progress', { coursePath, ...update }),
  recordCourseView: (coursePath) => ipcRenderer.invoke('record-course-view', coursePath),
  setCourseExcitement: (coursePath, excitement) =>
    ipcRenderer.invoke('set-course-excitement', { coursePath, excitement }),
  listNotes: (coursePath) => ipcRenderer.invoke('list-notes', coursePath),
  upsertNote: (coursePath, note) => ipcRenderer.invoke('upsert-note', { coursePath, note }),
  deleteNote: (coursePath, noteId) => ipcRenderer.invoke('delete-note', { coursePath, noteId }),
  listBookmarks: (coursePath) => ipcRenderer.invoke('list-bookmarks', coursePath),
  upsertBookmark: (coursePath, bookmark) =>
    ipcRenderer.invoke('upsert-bookmark', { coursePath, bookmark }),
  deleteBookmark: (coursePath, bookmarkId) =>
    ipcRenderer.invoke('delete-bookmark', { coursePath, bookmarkId }),
  listAllNotes: () => ipcRenderer.invoke('list-all-notes'),
  listTopics: () => ipcRenderer.invoke('list-topics'),
  upsertTopic: (topic) => ipcRenderer.invoke('upsert-topic', topic || {}),
  deleteTopic: (topicId) => ipcRenderer.invoke('delete-topic', topicId),
  listAllBookmarks: () => ipcRenderer.invoke('list-all-bookmarks'),
  getNotesSearchByCourse: () => ipcRenderer.invoke('get-notes-search-by-course'),
  listSources: () => ipcRenderer.invoke('list-sources'),
  listSourceNotes: (sourceId) => ipcRenderer.invoke('list-source-notes', sourceId),
  resolveSource: (url) => ipcRenderer.invoke('resolve-source', url),
  addSource: (payload) => ipcRenderer.invoke('add-source', payload || {}),
  updateSource: (payload) => ipcRenderer.invoke('update-source', payload || {}),
  refreshSource: (id) => ipcRenderer.invoke('refresh-source', id),
  deleteSource: (id) => ipcRenderer.invoke('delete-source', id),
  openSourceUrl: (id) => ipcRenderer.invoke('open-source-url', id),
  saveSourceCopy: (id) => ipcRenderer.invoke('save-source-copy', id),
  checkSourceLinks: (ids) => ipcRenderer.invoke('check-source-links', ids || null),
  readSourceCaptions: (id) => ipcRenderer.invoke('read-source-captions', id),
  saveSourceCaptions: (id, captions) =>
    ipcRenderer.invoke('save-source-captions', { id, captions }),
  onSourceCaptions: (callback) => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('source-captions', listener)
    return () => ipcRenderer.removeListener('source-captions', listener)
  },
  listSourceCollections: () => ipcRenderer.invoke('list-source-collections'),
  upsertSourceCollection: (payload) =>
    ipcRenderer.invoke('upsert-source-collection', payload || {}),
  deleteSourceCollection: (id) => ipcRenderer.invoke('delete-source-collection', id),
  onSourceCollectionsChanged: (callback) => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('source-collections-changed', listener)
    return () => ipcRenderer.removeListener('source-collections-changed', listener)
  },
  listCalendarClasses: () => ipcRenderer.invoke('list-calendar-classes'),
  listDayLogs: () => ipcRenderer.invoke('list-day-logs'),
  recordPlayback: (payload) => ipcRenderer.invoke('record-playback', payload || {}),
  recordProjectTime: (coursePath, projectId) =>
    ipcRenderer.invoke('record-project-time', { coursePath, projectId }),
  onDayLogChanged: (callback) => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('daylog-changed', listener)
    return () => ipcRenderer.removeListener('daylog-changed', listener)
  },
  upsertCalendarClass: (payload) => ipcRenderer.invoke('upsert-calendar-class', payload || {}),
  deleteCalendarClass: (id) => ipcRenderer.invoke('delete-calendar-class', id),
  onCalendarAlert: (callback) => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('calendar-alert', listener)
    return () => ipcRenderer.removeListener('calendar-alert', listener)
  },
  onCalendarOpen: (callback) => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('calendar-open', listener)
    return () => ipcRenderer.removeListener('calendar-open', listener)
  },
  onCalendarChanged: (callback) => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('calendar-changed', listener)
    return () => ipcRenderer.removeListener('calendar-changed', listener)
  },
  readSourceCopy: (id) => ipcRenderer.invoke('read-source-copy', id),
  deleteSourceCopy: (id) => ipcRenderer.invoke('delete-source-copy', id),
  instagramSessionStatus: () => ipcRenderer.invoke('instagram-session-status'),
  instagramSignIn: () => ipcRenderer.invoke('instagram-sign-in'),
  instagramSignOut: () => ipcRenderer.invoke('instagram-sign-out'),
  onInstagramSessionChanged: (callback) => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('instagram-session-changed', listener)
    return () => ipcRenderer.removeListener('instagram-session-changed', listener)
  },
  setSourcePosition: (payload) => ipcRenderer.invoke('set-source-position', payload || {}),
  addSourceCapture: (id) => ipcRenderer.invoke('add-source-capture', id),
  removeSourceCapture: (id, file) => ipcRenderer.invoke('remove-source-capture', { id, file }),
  onSourceViewerLogin: (callback) => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('source-viewer-login', listener)
    return () => ipcRenderer.removeListener('source-viewer-login', listener)
  },
  revealLearningStore: () => ipcRenderer.invoke('reveal-learning-store'),
  generateCourseProps: (coursePath, overwrite = false) =>
    ipcRenderer.invoke('generate-course-props', { coursePath, overwrite }),
  repairCourseProps: (coursePath) => ipcRenderer.invoke('repair-course-props', coursePath),
  generateMissingCourseProps: () => ipcRenderer.invoke('generate-missing-course-props'),
  generateCoursePropsBatch: (coursePaths) =>
    ipcRenderer.invoke('generate-course-props-batch', coursePaths),
  saveCourseDescription: (coursePath, description) =>
    ipcRenderer.invoke('save-course-description', { coursePath, description }),
  detectCoursePrograms: (coursePaths, field = 'programs') =>
    ipcRenderer.invoke('detect-course-programs', { coursePaths, field }),
  onDetectCourseProgramsProgress: (callback) => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('detect-course-programs-progress', listener)
    return () => ipcRenderer.removeListener('detect-course-programs-progress', listener)
  },
  saveCourseDescriptionBatch: (entries) =>
    ipcRenderer.invoke('save-course-description-batch', { entries }),
  listProjects: (coursePath) => ipcRenderer.invoke('list-projects', coursePath),
  listAllProjects: () => ipcRenderer.invoke('list-all-projects'),
  upsertProject: (coursePath, project) =>
    ipcRenderer.invoke('upsert-project', { coursePath, project }),
  deleteProject: (coursePath, projectId) =>
    ipcRenderer.invoke('delete-project', { coursePath, projectId }),
  listDecks: () => ipcRenderer.invoke('list-decks'),
  getToolkit: () => ipcRenderer.invoke('get-toolkit'),
  saveToolkitRows: (payload) => ipcRenderer.invoke('toolkit-save-rows', payload || {}),
  addToolkitSkill: (skill) => ipcRenderer.invoke('toolkit-add-skill', skill || {}),
  updateToolkitSkill: (id, patch) => ipcRenderer.invoke('toolkit-update-skill', { id, patch }),
  deleteToolkitSkill: (id) => ipcRenderer.invoke('toolkit-delete-skill', id),
  createDeck: (deck) => ipcRenderer.invoke('create-deck', deck || {}),
  deleteDeck: (deckId) => ipcRenderer.invoke('delete-deck', deckId),
  appendDeckCards: (deckId, cards) => ipcRenderer.invoke('append-deck-cards', { deckId, cards }),
  updateDeckCard: (deckId, cardId, patch) =>
    ipcRenderer.invoke('update-deck-card', { deckId, cardId, patch }),
  deleteDeckCard: (deckId, cardId) => ipcRenderer.invoke('delete-deck-card', { deckId, cardId }),
  readLessonTranscripts: (coursePath, items) =>
    ipcRenderer.invoke('read-lesson-transcripts', { coursePath, items }),
  ankiStatus: () => ipcRenderer.invoke('anki-status'),
  getAnkiSettings: () => ipcRenderer.invoke('get-anki-settings'),
  setAnkiSettings: (settings) => ipcRenderer.invoke('set-anki-settings', settings || {}),
  syncDeckToAnki: (deckId) => ipcRenderer.invoke('sync-deck-to-anki', deckId),
  exportDeckForAnki: (deckId) => ipcRenderer.invoke('export-deck-anki', deckId),
  setDeckCardKnown: (deckId, cardId, known) =>
    ipcRenderer.invoke('set-deck-card-known', { deckId, cardId, known }),
  listPlaylists: () => ipcRenderer.invoke('list-playlists'),
  upsertPlaylist: (playlist) => ipcRenderer.invoke('upsert-playlist', playlist),
  deletePlaylist: (playlistId) => ipcRenderer.invoke('delete-playlist', playlistId),
  getPlaylistIntent: () => ipcRenderer.invoke('get-playlist-intent'),
  savePlaylistIntent: (intent) => ipcRenderer.invoke('save-playlist-intent', intent),
  listCierres: () => ipcRenderer.invoke('list-cierres'),
  upsertCierre: (payload) => ipcRenderer.invoke('upsert-cierre', payload || {}),
  setCierreFavorite: (id, favorite) => ipcRenderer.invoke('set-cierre-favorite', { id, favorite }),
  deleteCierre: (id) => ipcRenderer.invoke('delete-cierre', id),
  upsertCierreComment: (cierreId, comment) =>
    ipcRenderer.invoke('upsert-cierre-comment', { cierreId, comment }),
  deleteCierreComment: (cierreId, commentId) =>
    ipcRenderer.invoke('delete-cierre-comment', { cierreId, commentId }),
  pickProjectFolder: () => ipcRenderer.invoke('pick-project-folder'),
  getProjectsRoot: () => ipcRenderer.invoke('get-projects-root'),
  pickProjectsRoot: () => ipcRenderer.invoke('pick-projects-root'),
  clearProjectsRoot: () => ipcRenderer.invoke('clear-projects-root'),
  pickNoteImage: () => ipcRenderer.invoke('pick-note-image'),
  pickNoteImages: () => ipcRenderer.invoke('pick-note-images'),
  captureWindowRegion: (rect) => ipcRenderer.invoke('capture-window-region', rect),
  saveNoteImage: (payload) => ipcRenderer.invoke('save-note-image', payload),
  saveNoteDrawing: (payload) => ipcRenderer.invoke('save-note-drawing', payload),
  loadNoteDrawing: (drawingId) => ipcRenderer.invoke('load-note-drawing', drawingId),
  exportFile: (payload) => ipcRenderer.invoke('export-file', payload),
  exportCoursesZip: (coursePaths) => ipcRenderer.invoke('export-courses-zip', coursePaths),
  cancelCourseZip: () => ipcRenderer.invoke('cancel-course-zip'),
  onCourseZipProgress: (callback) => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('course-zip-progress', listener)
    return () => ipcRenderer.removeListener('course-zip-progress', listener)
  },
  exportMarkdownBundle: (payload) => ipcRenderer.invoke('export-markdown-bundle', payload),
  getNotionSync: () => ipcRenderer.invoke('get-notion-sync'),
  getNotionDebug: () => ipcRenderer.invoke('get-notion-debug'),
  setNotionSync: (payload) => ipcRenderer.invoke('set-notion-sync', payload || {}),
  syncNotionNow: (findingId) => ipcRenderer.invoke('sync-notion-now', findingId || null),
  resolveNotionConflict: (findingId, choice) =>
    ipcRenderer.invoke('resolve-notion-conflict', { findingId, choice }),
  resolveAllLocalNoteConflicts: () => ipcRenderer.invoke('resolve-all-local-note-conflicts'),
  resolveNotionDelete: (findingId, choice) =>
    ipcRenderer.invoke('resolve-notion-delete', { findingId, choice }),
  resolveNotionPlaylistConflict: (playlistId, choice) =>
    ipcRenderer.invoke('resolve-notion-playlist-conflict', { playlistId, choice }),
  resolveNotionPlaylistDelete: (playlistId, choice) =>
    ipcRenderer.invoke('resolve-notion-playlist-delete', { playlistId, choice }),
  resolveNotionProgress: (coursePath, choice) =>
    ipcRenderer.invoke('resolve-notion-progress', { coursePath, choice }),
  resolveNotionProjectConflict: (projectId, choice) =>
    ipcRenderer.invoke('resolve-notion-project-conflict', { projectId, choice }),
  resolveNotionProjectDelete: (projectId, choice) =>
    ipcRenderer.invoke('resolve-notion-project-delete', { projectId, choice }),
  resolveNotionCollectionConflict: (collectionId, choice) =>
    ipcRenderer.invoke('resolve-notion-collection-conflict', { collectionId, choice }),
  resolveNotionCollectionDelete: (collectionId, choice) =>
    ipcRenderer.invoke('resolve-notion-collection-delete', { collectionId, choice }),
  resolveNotionClassConflict: (classId, choice) =>
    ipcRenderer.invoke('resolve-notion-class-conflict', { classId, choice }),
  resolveNotionClassDelete: (classId, choice) =>
    ipcRenderer.invoke('resolve-notion-class-delete', { classId, choice }),
  resolveNotionSourceConflict: (sourceId, choice) =>
    ipcRenderer.invoke('resolve-notion-source-conflict', { sourceId, choice }),
  resolveNotionSourceDelete: (sourceId, choice) =>
    ipcRenderer.invoke('resolve-notion-source-delete', { sourceId, choice }),
  pushDeckToNotion: (deckId) => ipcRenderer.invoke('push-deck-to-notion', deckId),
  onDeckNotion: (callback) => {
    const listener = (_event, deck) => callback(deck)
    ipcRenderer.on('deck-notion', listener)
    return () => ipcRenderer.removeListener('deck-notion', listener)
  },
  onNotionSync: (callback) => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('notion-sync', listener)
    return () => ipcRenderer.removeListener('notion-sync', listener)
  },
  openProjectLink: (coursePath, projectId) =>
    ipcRenderer.invoke('open-project-link', { coursePath, projectId }),
  revealProjectLink: (coursePath, projectId) =>
    ipcRenderer.invoke('reveal-project-link', { coursePath, projectId }),
  openAnnotationsWindow: (options) => ipcRenderer.invoke('open-annotations-window', options || {}),
  focusMainWindow: () => ipcRenderer.invoke('focus-main-window'),
  annotationsJump: (payload) => ipcRenderer.invoke('annotations-jump', payload || {}),
  onCourseUpdated: (callback) => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('course-updated', listener)
    return () => ipcRenderer.removeListener('course-updated', listener)
  },
  onLibraryChanged: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('library-changed', listener)
    return () => ipcRenderer.removeListener('library-changed', listener)
  },
  onNotesChanged: (callback) => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('notes-changed', listener)
    return () => ipcRenderer.removeListener('notes-changed', listener)
  },
  onSourcesChanged: (callback) => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('sources-changed', listener)
    return () => ipcRenderer.removeListener('sources-changed', listener)
  },
  onPlaylistsChanged: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('playlists-changed', listener)
    return () => ipcRenderer.removeListener('playlists-changed', listener)
  },
  onProgressChanged: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('progress-changed', listener)
    return () => ipcRenderer.removeListener('progress-changed', listener)
  },
  onProjectsChanged: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('projects-changed', listener)
    return () => ipcRenderer.removeListener('projects-changed', listener)
  },
  onCierresChanged: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('cierres-changed', listener)
    return () => ipcRenderer.removeListener('cierres-changed', listener)
  },
  onAnnotationsJump: (callback) => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('annotations-jump', listener)
    return () => ipcRenderer.removeListener('annotations-jump', listener)
  }
}

contextBridge.exposeInMainWorld('api', api)
