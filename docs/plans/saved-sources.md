# Development Plan: Fuentes (saved links)

**App:** Catálogo de cursos (personal-course-library)  
**Date:** 2026-11-26  
**Status:** Phases 1, 2, 2b, 2c, 3, 4 and 5 built (2026-11-26). Phase 2c checked against a live Notion database. Phase 2b checked up to Instagram's login page; a real sign-in is left to the user. Phase 6 proposed.  
**Goal:** Let a YouTube video, an article, or an Instagram post become a place in the knowledge base, the same way a lesson is. Notes taken on a link are ordinary findings. They carry topics, show up in Anotaciones and the graph, sync to Notion, and feed flashcards.

---

## 1. What we are optimizing for

Useful things turn up outside courses: a 6-minute breakdown on YouTube, a thread of reference images on Instagram, or a blog post that explains a technique better than a course does. Today those links end up in browser bookmarks or chat messages and never meet the notes they belong with.

A saved link is **not a small course**. It has no folder, no outline, and no lessons. It is a **source**: one URL with some metadata, which findings can point at. That keeps the model small and reuses everything findings already have.

Rules:

- Sources live in the learning store (app data), next to `findings` and `topics`. Nothing is written to the course library folder. `courseProps.json` stays for real courses only.
- A source is worth keeping once it has at least one finding. Adding a link should take seconds. Processing it into the knowledge base is a separate step.
- No API keys are required for the core flow. Metadata fetching fails softly and the user can always type a title.
- **No sign-in by default.** Out of the box the app never asks for a YouTube, Instagram, or any other account, and never stores one. Content is shown through public embeds, a saved copy, or a capture made from the browser where the user is already signed in. The one exception is an opt-in Instagram sign-in for the viewer (Phase 2b), which the user turns on and can remove at any time.
- **Sources and courses stay apart.** Sources are grouped in their own collections inside the Fuentes view. They never appear in Listas, the course board, or the library grid, and courses never appear in a collection. Shared code is fine. Shared screens and shared records are not.

Leave out of this plan: downloading videos, multi-user sharing, and automatic summaries by a language model.

---

## 2. Current state

| Area | Today | Gap |
|------|--------|-----|
| Findings | `store.findings`, each with `anchors[]` | `normalizeAnchor` (`src/shared/knowledgeGraph.js`) knows only course/lesson/time and project |
| Places | `placeLabel` in `notionSync.js` names a lesson or a project | No label for a URL |
| Navigation | Biblioteca, Anotaciones, Proyectos, Cierres, Listas, Tarjetas | No home for links |
| Player | HTML5 video for local files, timestamp node seeks the lesson | Cannot seek a remote video |
| Transcripts | `lessonTranscripts.js` reads `.srt` / `.vtt` next to lessons | Nothing for remote media |

---

## 3. Data model

### Source record

New top-level array `store.sources`, added by `ensureKnowledge` the same way `topics` and `findings` are. Store version goes to 7.

```js
{
  id,                       // makeId()
  url,                      // canonical URL (see below)
  kind,                     // 'youtube' | 'instagram' | 'article' | 'other'
  title,                    // fetched or typed
  author,                   // channel, account, or byline
  siteName,                 // "YouTube", "Instagram", og:site_name
  thumbnail,                // remote URL, cached to userData/source-thumbs/<id>.<ext>
  durationSec,              // YouTube only, when known
  publishedAt,              // when known
  topicIds: [],
  status,                   // 'inbox' | 'kept' | 'archived'
  snapshot: null,           // Phase 3: { text, capturedAt } for articles / transcripts
  addedAt,
  updatedAt
}
```

**Canonical URL.** Strip tracking parameters (`utm_*`, `si`, `igsh`, `fbclid`). Normalize `youtu.be/<id>`, `youtube.com/shorts/<id>` and `youtube.com/watch?v=<id>` to one form, and keep `t=` as a separate start time, not part of the identity. Adding a URL that already exists opens the existing source instead of creating a duplicate.

### Source anchor

`normalizeAnchor` learns a third kind:

```js
{ sourceId, sourceTitle, timeSec }   // timeSec only for kind 'youtube', else null
```

The rule matches the project anchor: when `sourceId` is set, the course and lesson fields are cleared. A finding may still carry several anchors, so one note can sit on a YouTube moment **and** a project.

Places that must learn the new kind:

- `normalizeAnchor`, `projectFinding` (`src/shared/knowledgeGraph.js`)
- `placeLabel`, `anchorFromNotion`, `anchorsToText` (`src/main/services/notionSync.js`)
- The graph builder: a source is a node like a course, linked to its findings and topics
- Anotaciones grouping (`src/renderer/src/utils/annotationGroups.js`): a **Fuentes** group beside courses
- Flashcard scope (`src/renderer/src/components/flashcards/scopeSources.js`)

Deleting a source asks first and names how many findings point at it. Those findings keep their text and lose only that anchor. This matches how deleting a project works.

### Collection record

New top-level array `store.sourceCollections`. It is kept separate from `store.playlists` on purpose, so playlist code, the course board, and playlist sync can never pick up a source by accident.

```js
{
  id,
  title,
  description,              // short brief, same role as a playlist brief
  layout,                   // 'list' (ordered, like a YouTube playlist) | 'board' (masonry, like a Pinterest board)
  cover,                    // sourceId whose thumbnail is the cover, or null for a mosaic of the first four
  items: [                  // ordered. Order matters in 'list' and is the manual arrangement in 'board'
    { sourceId, note, addedAt }   // note: optional one-line caption for why it is here
  ],
  smart: null,              // Phase 4: saved rule, see below
  createdAt,
  updatedAt
}
```

A source can be in several collections. Removing a source from a collection never deletes the source. Deleting a source removes it from every collection.

---

## 4. Metadata fetching (main process)

New service `src/main/services/sourceMeta.js`, exposed over IPC as `sources:resolve(url)`. It returns the fields above, plus `ok: false` with a reason when it fails. Network calls use the main process `net` module with a 8 s timeout and a generic User-Agent.

| Kind | How | Notes |
|------|-----|-------|
| YouTube | `https://www.youtube.com/oembed?url=<url>&format=json` | Title, channel, thumbnail. No key. Duration is not in oEmbed: read it from the embedded player once it loads (Phase 2) and store it |
| Article / other | GET the page, read `og:title`, `og:image`, `og:site_name`, `article:author`, `article:published_time`, falling back to `<title>` | Read only the first ~512 KB. Ignore pages that are not `text/html` |
| Instagram | Try `og:` tags from the public page, then the public embed page (`/p/<id>/embed/captioned/`) for caption, author and image | Often blocked or a login wall. On failure keep the URL and kind, title becomes «Publicación de Instagram», and the user can edit it or attach a screenshot |

Thumbnails are cached to disk so the grid works offline and does not hit remote hosts on every render.

---

## 5. Phases

### Phase 1 — Save a link, write a finding on it

**Value:** A link found anywhere lands in the app in one paste, and a note about it joins the knowledge base.

**Adding**

- **Fuentes** in AppNav, between Anotaciones and Proyectos (lucide `Link2`).
- Top of the view: one field **Pega un enlace**. Enter resolves, shows a preview card (thumbnail, title, author, kind icon), and saves to the inbox. Title and author are editable inline.
- Pasting a URL anywhere in the Fuentes view (not inside an input) does the same.
- A duplicate URL opens the existing source and briefly highlights it.

**Grid**

- Cards: thumbnail, kind icon (`Youtube`, `Instagram`, `FileText`, `Globe`), title, author · site, finding count, topic chips.
- Filters: **Bandeja / Guardadas / Archivadas** as segmented chips, kind, topic, search over title and author.
- Empty inbox: **Nada pendiente**. Empty library: **Pega un enlace de YouTube, un artículo o una publicación**.

**Source panel**

- Opens beside the grid. Header: title, author, **Abrir enlace** (opens in the system browser via `shell.openExternal`), status chips.
- **Notas:** the same finding cards and composer used in the study side panel. Saving the first finding moves the source from Bandeja to Guardadas, and the panel says so with **Deshacer**.
- Topics: same chip autocomplete as notes.

**Done when**

- Pasting a YouTube or article URL creates a source with a fetched title and thumbnail. An Instagram URL creates a source even when nothing could be fetched.
- A finding written on a source appears in Anotaciones under Fuentes, carries its topics, and shows its source as the place.
- The source and its findings survive restart and appear in the JSON export.
- Notion sync pushes a finding with a source anchor and shows the source title as its place. Pulling it back does not drop the anchor.

### Phase 2 — See the content in the app, without signing in

**Value:** Watch, look at, or read a source next to its notes, without switching to the browser and without logging in anywhere. Notes on a video work like notes on a lesson: **Ir a 4:12** jumps to that second.

**One viewer, one renderer per kind.** The source panel gets a viewer area above the notes, the same split as the course room. Each kind picks the best way to show content that needs no account. When nothing works, it falls back to the next row down.

| Kind | First choice | Fallback | Last resort |
|------|--------------|----------|-------------|
| YouTube | IFrame Player API on `youtube-nocookie.com` | — | Thumbnail + **Abrir enlace** (embedding disabled by the uploader) |
| Instagram post / reel | Public embed page `instagram.com/p/<id>/embed/captioned/` in a sandboxed frame | Captured copy (Phase 6 extension, or **Adjuntar captura**) shown in the app's own image/video viewer | Thumbnail + caption from metadata + **Abrir enlace** |
| Instagram story | Captured copy only (stories expire after 24 h and have no public embed) | — | **Abrir enlace** |
| Article | Reader view of the saved copy (Phase 3), rendered by the app with its own typography | Live page in a sandboxed `<webview>` | **Abrir enlace** |
| Other | Live page in a sandboxed `<webview>` | — | **Abrir enlace** |

**YouTube**

- Composer reads **Escribe una nota en 4:12** using the player's current time. The timestamp node seeks the embedded player.
- Remember the last position per source (same idea as `lastPositionSec` on courses), and read `durationSec` from the player.
- A `t=` in the pasted URL becomes the start position the first time the source is opened.

**Instagram**

- Public posts and reels from public accounts render through the embed page without an account. That page is what Instagram serves to websites that embed a post, so it is the supported no-login path.
- Private accounts, age-restricted posts, and stories cannot be shown without a session. For those, the viewer shows the captured copy if there is one. Otherwise it says **Esta publicación necesita iniciar sesión en Instagram. Guárdala desde el navegador con la extensión para verla aquí.** and offers **Adjuntar captura**.
- Carousels: the embed handles paging. Captured carousels show as a strip in the app's viewer (reuse `CierreImageViewer`).
- **Spike result (2026-11-26, Electron 33):**
  - A public reel (`/reel/C08-b3uM0U9/embed/captioned/`) loads in a fresh in-memory session with no Instagram cookies: video, account, caption, and likes. A removed or invented code shows Instagram's "link may be broken" page. A carousel was not tested.
  - The first load sometimes fails with `ERR_FAILED`. A second load works, so the viewer has **Reintentar**.
  - YouTube's embed shows **Error 153** with no referrer. With `httpreferrer="https://www.youtube-nocookie.com/"` on the webview it plays, with no cookies set.
  - Instagram's `og:title` is localized ("… en Instagram: …"), so the title parser accepts any language.

**Isolation for anything remote**

- Remote content never loads in the main renderer. Embeds and pages run in a `<webview>` (or frame) with its own session partition, `partition="sources"` (not persisted), so no cookies are kept between runs and nothing is shared with the app.
- `nodeIntegration` off, `contextIsolation` on, no preload in that partition. `webviewTag` is enabled only for the Fuentes window, and the main process rejects `will-attach-webview` for any other origin or preferences.
- Popups and navigation away from the source's host open in the system browser (`setWindowOpenHandler`, `will-navigate`).
- The renderer CSP in `src/renderer/index.html` gains `frame-src` for `https://www.youtube-nocookie.com` and `https://www.instagram.com` only.
- Login walls are not worked around inside the webview. If a page redirects to a login screen, the viewer stops and shows the fallback for that kind.

**Graph.** The knowledge graph shows sources as nodes. Choosing one opens the source panel.

**Considered and not chosen: anonymous Instagram viewers.** Third-party "anonymous story viewer" sites fetch Instagram content through their own accounts or scrapers and show it without a login. They are left out because:

- **Privacy.** Every saved link and every view would go to an unknown third party, which breaks the rule that requests go straight to the link's host.
- **Reliability.** These sites break, change domains, and fill pages with ads and redirects. The plan would depend on something with no stable interface.
- **Terms.** They work by scraping against Instagram's terms. Building the app on top of them puts the feature at the mercy of that cat-and-mouse game.
- **Not needed for most of the value.** Public posts already work through the embed. Stories and private posts are better handled by capturing them once, in the browser where the user is already signed in (Phase 6). That gives a permanent copy, while a story viewer only works until the story expires.

If a later need appears that only such a service can meet, add it as an explicit, off-by-default setting that names the service and warns that links are sent to it. Do not add it silently.

**Done when**

- A note saved at 4:12 shows **Ir a 4:12**, and choosing it from Anotaciones opens the source and seeks there.
- Closing and reopening a source resumes where it stopped.
- A public Instagram post and reel play in the panel with no Instagram cookies in the app's sessions.
- A story or private post shows its captured copy, or the sign-in message and **Adjuntar captura**, never a login form.
- A link inside any embed opens in the system browser, not inside the app.

### Phase 2b — Optional Instagram sign-in for the viewer

**Value:** Reels with licensed music, stories, and posts from private accounts the user follows play inside the app, the same way they do on instagram.com.

**Why it is needed.** Instagram's public embed leaves the video out of reels with licensed music. It sends only the cover and **Watch on Instagram**. Checked on 2026-11-26: `reel/DfCoEVFg4dN` (original audio) embeds with its video, and `reel/DfTDB71oXxu` (audio "Mbrr · Pupa Chow") embeds with no `<video>` at all. Stories and private posts have no embed. Only a signed-in session gets the video. Third-party apps that play these reels use their own accounts on their servers, Instagram's undocumented endpoints, or the user's login. Of those, only the user's own login keeps links private and doesn't depend on endpoints Instagram can change at any time.

**Rules**

- **Off by default.** Turned on only from the viewer's message or from the app settings, with a sentence saying what is stored and where.
- **The user's own account, entered on Instagram's own login page.** The app never sees or stores the password: Instagram's page sets its cookies in the session, like any browser. No API keys, no app registered with Meta.
- **A separate, persistent session used only for Instagram:** `partition="persist:instagram"`. The YouTube and article viewers stay on the in-memory `sources` session and never see these cookies. The main app window never sees them either.
- **Same isolation as Phase 2.** No Node, no preload, sandboxed, permissions denied except fullscreen, downloads blocked, links to other sites open in the system browser.
- **Nothing beyond what a browser does.** The app shows Instagram's pages. It does not call Instagram's private API, download video files, or read the feed. Metadata fetching (section 4) stays anonymous and does not use this session.
- **Easy to undo.** **Cerrar sesión de Instagram** clears the partition (`session.clearStorageData()`) and switches the viewer back to public embeds.

**Flow**

1. A reel shows the Phase 2 message "Instagram no deja reproducir este reel fuera de su app…". Below it, a second button **Iniciar sesión en Instagram** appears next to **Abrir enlace**.
2. A confirmation dialog explains: the session is kept in this app's data folder, it is used only to view Instagram links in Fuentes, and it can be closed from settings. Accept → a small window opens `https://www.instagram.com/accounts/login/` in the `persist:instagram` partition. Login pages are allowed in that window only.
3. When the window lands back on instagram.com logged in (a `sessionid` cookie exists in the partition), it closes and the viewer reloads.
4. Signed in, Instagram links load the full page (`instagram.com/reel/<code>/`, `/p/<code>/`, `/stories/<user>/<id>/`) instead of the embed. The page is trimmed with injected CSS that hides navigation and suggestions, so the post fills the viewer. If the trim breaks after an Instagram change, the full page still works.
5. If the session expires and Instagram redirects to login, the viewer shows **Tu sesión de Instagram caducó** with **Iniciar sesión otra vez**, never a login form inside the viewer itself.

**Settings**

- A **Fuentes** section in the app settings: **Instagram: sesión iniciada / sin sesión**, **Cerrar sesión de Instagram**, and one line on what it means.
- The viewer footer's "Sin iniciar sesión · nada se guarda" becomes **Sesión de Instagram activa** while signed in, so the state is never hidden.

**Main process changes**

- `sourceViewer.js`: accept `persist:instagram` in `will-attach-webview` only for Instagram URLs, and only when the setting is on. Configure that session's permission and download handlers like `sources`.
- `isLoginUrl` stays as is for the viewer. The login window is the only place that allows `accounts/login` and `challenge` pages.
- New IPC: `instagram-session-status`, `instagram-sign-in` (opens the login window), `instagram-sign-out` (clears the partition).

**Risks**

- **Account checks.** Instagram may ask for a challenge (code by email or SMS) on a new device. The login window must show those pages too.
- **Terms.** This is ordinary browsing with the user's own account, which the terms allow. Automated access is what they forbid, so this phase must stay manual: no background fetching with the session.
- **Shared machines.** The cookies stay in the app's data folder until signed out. The settings sentence says so.

**As built (2026-11-26)**

- **Where the controls are.** The sign-in starts from the viewer: **Iniciar sesión en Instagram** sits under the "no deja reproducir este reel" notice and in the story/private-post message. While signed in, **Instagram: cerrar sesión** sits in the Fuentes toolbar. There is no separate settings screen, because the app has none for Fuentes yet.
- **Cancelled sign-in.** Closing the login window without signing in clears the partition and turns the option back off. Instagram sets tracking cookies even before login, so nothing is kept.
- **Login forms.** Instagram rendered its login form at `/`, not `/accounts/login`, for a dead session. After every navigation, the signed-in viewer now checks that the page is not the home or login page and that the `sessionid` cookie still exists. If either check fails, the page is stopped and replaced by **Tu sesión de Instagram caducó**.
- **Checked in the app:**
  - prompt and confirmation
  - Instagram's login page in its own `persist:instagram` window
  - cancel clears everything
  - no Instagram cookies in the public `sources` session
  - a fake session shows the expired message, not a login form
  - sign-out clears cookies and the option
- **Not checked:** playback after a real sign-in. It needs the user's account.

**Done when**

- With the setting off, nothing changes from Phase 2, and the `persist:instagram` partition has no cookies.
- After signing in, `reel/DfTDB71oXxu` plays in the viewer, and a story link from a followed account shows the story.
- The YouTube and article viewers still run in the in-memory session and have no Instagram cookies.
- **Cerrar sesión de Instagram** removes the cookies, and the same reel goes back to the cover and the message.
- An expired session shows the message and the sign-in button, never a login form in the viewer.

### Phase 2c — Sync links to Notion

**Value:** The links themselves, not just the notes on them, live in Notion next to courses, projects and lists. A link saved on one computer shows up on another. A link added to Notion from a phone lands in the Bandeja.

**What syncs today (Phases 1–2).** Only notes on a link. Each one sits under a **Fuentes** page, inside a page per link (`file:course:__sources__::<sourceId>`, kind `source`), created the first time a note exists. The link's URL, author, status and topics never reach Notion. A link with no notes has no page. Deleting a link moves its notes out of the link's page.

**Model: one row per link, same pattern as projects.**

- **Database.** Add `source` to `KIND_OPTIONS` in `notionClient.js`. Add `inbox`, `kept` and `archived` to the `Status` select. Add a `URL` property of type `url`. The schema check today creates only text, number, checkbox and select properties, so it needs a `url` branch. Existing databases get the new property and options on the next sync, as they do now.
- **Row.** `kind: 'source'`, `externalId` = source id, `parentExternalId` = `course:__sources__` (the existing **Fuentes** page), title = link title, `Status` = inbox / kept / archived, `URL` = canonical URL, `Topic ids` = the link's topics, icon 🔗.
- **Wire and hash.** A new `sourceWire(source)` in `src/shared/notionSync.js` returns `{ title, body, status }`. The body is JSON with `url`, `kind`, `author`, `siteName`, `publishedAt`, `startSec` and `topicIds`, and `sourceFromBody` reads it back. Sync state lives on the link as `source.notion = { pageId, ackedHash, remoteEditedAt, conflict, error }`, the same cursor projects use.
- **Page content.** Below the JSON code block, a YouTube link gets a Notion `video` block and other links a `bookmark` block. Neither carries text, so they never change the synced body. *As built:* the thumbnail is not uploaded, because Notion's bookmark already shows the page's preview image.
- **One page per link, not two.** *As built:* once the database uses rows, notes point at their place through the **Parent** column, and per-link `file` rows exist only if the rows migration made them. When a link's row is first created, it takes over that `file` row (`file:course:__sources__::<id>`) if there is one, by rewriting its Kind to `source`. Otherwise it creates a new row. The migration no longer makes `file` rows for links. Notes keep their Parent text (`file:course:__sources__::<id>`), the same pattern project notes use.

**Direction and conflicts** (same rules as projects):

- **App → Notion.** Creating a link, editing its title, author, status or topics, or adding a capture queues `source-upsert`. The note write hook already debounces. Links get the same hook through `setSourceWriteHook` in `learningStore.js`.
- **Notion → App.** On poll, a `source` row whose `editedAt` moved is read back. Title, status and topics apply. A URL change is canonicalized. If it collides with another saved link, the row becomes a conflict instead of a duplicate.
- **Both changed.** Shown in the existing sync conflict list as **Fuente · <title>**, with **Usar la de la app** / **Usar la de Notion**.
- **New in Notion.** A row with `Kind = source` and a `URL` but no `Id` is adopted. The app creates the link in the Bandeja, looks up its title and thumbnail, then writes the `Id` back. This covers the mobile gap in section 6: a link shared to Notion from a phone arrives in Fuentes.
- **Deletes.** Deleting a link locally leaves a tombstone (`sourceTombstones`) and archives the Notion page. Its notes are re-placed by the existing "lugar" check: they lose the link anchor, so they move to **Sin curso**. *As built:* archiving a link's page in Notion does not delete it here, the same as projects. Archived rows are not returned by the poll, and the next local change re-creates the row. Propagating Notion-side deletes is left for later.

**Not synced**

- Playback position (`lastPositionSec`) and `lastOpenedAt` are per computer, like how far you scrolled.
- **Thumbnails.** Neither the image nor its address is synced, and Notion rows hold none.
  - Each computer fetches its own, like a first save. This happens when a link arrives from Notion or its URL changes there, and once per launch for any link without a thumbnail file here (`sourceThumbs.js`).
  - Instagram uses `instagram.com/p/<code>/media/?size=l`. It redirects to the current image without a login, so the address never expires the way the page's image links do.
  - *Fixed 2026-11-26:* links synced to a Mac had no thumbnail, because adopting one only re-downloaded a stored image address, and that address is not part of the sync.
- Captures. *As built:* not uploaded yet. Uploading them as image blocks, and downloading them on another install, comes with Phase 3 copies.
- The Instagram session (Phase 2b) never leaves the computer. Neither does anything else in its partition.
- Collections are covered in Phase 4.

**Live check (2026-11-26).** Run against the real database from a throwaway copy of the app, with the user's app closed. All test rows were archived afterwards. Passed:
- link row created
- status pushed
- note's Parent set to the link
- title edited in Notion pulled
- row typed in Notion adopted, with its Id written back
- conflict raised and resolved
- deletes archived

Two fixes came out of it:
- Filtering on a Kind option no row has used yet returns a validation error. `listRows` now treats it as "no rows", and the option appears when the first row is written.
- Notion's edit time has minute precision, so an edit in the same minute as the app's last write was skipped. For links, the poll also compares the title, URL and Status columns. Projects and topics still have that blind spot.

**Done when**

- A link saved with no notes appears in Notion under **Fuentes** with its title, URL, status and topics.
- Its first note nests under that same page. No second page per link appears, including for links that already had notes before this phase.
- Changing the status to Guardadas in the app updates the Notion row, and editing the title in Notion updates the app on the next poll.
- A row added in Notion with only `Kind = source` and a `URL` shows up in the Bandeja with a fetched title.
- Editing the same link on both sides shows one conflict. Choosing a side resolves it without a duplicate.
- Deleting a link in the app archives its page, and its notes still exist in Notion under **Sin curso**.

### Phase 3 — Keep a copy, reach the rest of the app

**Value:** A link that dies or a post that is deleted does not take the context with it, and sources take part in study.

- **Guardar copia** on articles: extract readable text (a small Readability-style pass in the main process) into `snapshot`. Show it in the panel with a note that it is a copy.
- YouTube captions: fetch the transcript when the video has one and show it as a caption pane where choosing a line seeks. This shares UI with the caption pane in the connected-study plan (Phase 6.1).
- Instagram: **Adjuntar captura** stores an image with the source using the existing note attachment storage.
- Flashcards: sources appear in the scope picker. A card made from a timestamped finding links back to that moment.
- A link-check action marks sources whose URL now returns 404 or 410, without deleting them.

**As built (2026-11-26)**

- **Saved copy.** **Guardar copia** in the viewer footer opens the page in a hidden window on the public `sources` session, so no cookies are kept. A script in the page picks the main text from the real DOM, so pages built with JavaScript work too. The result is stored as `source-copies/<id>.json`, apart from the learning store.
  - Only text is kept: headings, paragraphs, lists, quotes, code. Images are left out, so reading a copy never touches the network.
  - Articles with a copy open on it, with a **Copia guardada / Página en vivo** switch.
- **Link check.** **Comprobar enlaces** in the Fuentes toolbar checks every link, three at a time. YouTube goes through oEmbed, other pages directly.
  - Only 404 and 410 count as gone. They show **Enlace roto** on the card and a notice in the viewer that points to the copy.
  - Instagram is skipped, because anonymous requests always get a login page.
  - Nothing is deleted.
- **YouTube transcript.** The timedtext URLs listed in the watch page return empty bodies without a token only YouTube's own player can make.
  - Instead, **Traer transcripción** turns captions on in the embedded player through its own API. It picks Spanish, then English, preferring human-made tracks.
  - The main process reads that one response (`/api/timedtext` only) through the webview's debugger and saves it as `source-copies/<id>.captions.json`.
  - A side pane lists the lines with search, highlights the current one, and seeks when one is chosen.
- **Flashcards.** The deck picker has **Curso / Fuente / Tema**.
  - **Fuente** uses a link's notes. For a video with a saved transcript, it also adds the transcript around each timed note, or the whole transcript if chosen.
  - **Tema** uses every note with that topic, from courses and links.
  - A card made from a link note keeps its note id. Opening it goes to the note in Anotaciones, and from there to the moment.
- **Not done:** copies and transcripts are not uploaded to Notion. Uploading Instagram captures to Notion also comes later.

**Done when**

- An article with a saved copy is still readable with the network off.
- A flashcard deck can be scoped to one source or to a topic that mixes courses and sources. This is the one place they meet, because a deck is built from findings, not from courses or sources.

### Phase 4 — Collections

**Value:** Related links stay together. Examples: a run of YouTube videos to watch in order, or a board of Instagram references for a project.

**Where they live.** Inside Fuentes, as a second tab beside the grid: **Fuentes / Colecciones**. Not in Listas. The Listas board, `PlaylistBuilder`, and `PlaylistCanvas` stay course-only.

**Two layouts, one record**

- **Lista** (YouTube playlist). Numbered rows with thumbnail, title, author, and duration. Drag to reorder. **Reproducir** opens the first unwatched YouTube item in the source panel. When a video ends, the panel offers the next one. Total duration is shown in the header when it is known.
- **Tablero** (Pinterest board). Masonry grid of thumbnails at their natural aspect ratio. Instagram posts and article images carry most of these boards. The optional caption shows under the card. Drag to rearrange.
- One toggle in the header switches layout. The items stay the same.

**Adding to a collection**

- **Guardar en…** on any source card and in the source panel opens a short menu of collections, with **Nueva colección** at the bottom. Same pattern as `LinkProjectMenu`.
- Multi-select in the Fuentes grid, then **Guardar en…**, adds several at once.
- Dropping a source card onto a collection in the sidebar adds it.
- The paste field accepts a collection as context. Pasting while a collection is open adds the new source to it.

**Collection page**

- Header: cover mosaic, title, description, count, total duration for Lista.
- Filter by kind and topic inside the collection.
- **Notas de la colección:** every finding anchored to any source in it, newest first. This is the "what did I learn from this board" view.

**As built (2026-11-26)**

- **Where.** A **Fuentes / Colecciones** switch in the Fuentes toolbar. Collections live in `store.sourceCollections`, never in `playlists`, and Listas is untouched. The UI is in `SourceCollections.jsx`, the rules in `src/shared/collections.js`.
- **Adding.**
  - **Guardar en…** sits in the link panel.
  - **Seleccionar** in the grid lets you pick several links, then **Guardar en…** saves them all, or **Nueva colección** makes one.
  - Pasting a link while a collection is open adds it there.
  - *Not built:* a **Guardar en…** button on each card (the card is one button, and a menu inside it would nest buttons) and dropping cards on a sidebar (Fuentes has no sidebar).
- **Page.**
  - The header has a mosaic cover, a title you can edit in place, a description, the link count, and the total length once every video's length is known.
  - **Lista** has numbered rows. **Tablero** is a masonry grid with each image's own shape.
  - You can drag to reorder (not while a filter is on), add a short note to each item, and remove items with **Deshacer**.
  - **Notas de la colección** shows every note on its links, newest first.
- **Playing.** **Reproducir** opens the first video not watched to the end (saved position within 30 s of its end). While a video from a collection plays, the viewer bar offers **Siguiente: …**.
- **Notion.**
  - Each collection is a `Kind = collection` row, Parent `course:__collections__`.
  - Its text holds the description, layout, cover and ordered items with their notes. When each item was added stays on this computer.
  - It uses the same push, pull, conflict and delete rules as links, with "Colecciones por elegir" in the sync panel.
  - A collection can arrive before its links: missing items are kept and hidden until their links arrive.
  - **Live check (2026-11-26):** 8 of 8 passed against the real database, with every test row archived afterwards:
    - row created with Parent `course:__collections__`, board layout, order and note
    - a reorder reaches Notion
    - a new name, layout, order and note written from another computer reach the app
    - a conflict is raised, and resolving it pushes the chosen side
    - deleting in the app archives the row
  - **Fix from the check:** Notion's edit time has minute precision, so an edit in the same minute as the app's last write looked unchanged. Link and collection rows are now read once more when their edit time falls in that minute. Projects and topics still have the blind spot.

**Done when**

- A source can be in two collections, reordered in one without affecting the other.
- Switching a collection between Lista and Tablero keeps the order and the captions.
- Nothing in Listas, the library, or the course board changes or lists a source.
- **Notion:** collections sync like lists, under their own **Colecciones** page, never under **Listas**. Rows have `Kind = collection` and a body of ordered source ids, captions and layout, with the same cursor and conflict rules as Phase 2c. Needs Phase 2c, so the items they point to exist in Notion.

### Phase 5 — Smart builder for collections

**Value:** The same help the Listas builder gives with courses, but over sources: suggest groups, find similar links, and round-trip a brief through an outside assistant.

**Reuse the engine, not the screen.** Today the Listas builder has two parts:

1. Local similarity in `src/shared/playlistSemantic.js`: `courseDocument`, `termVector`, `cosine`, `semanticNeighborhood`, `clusterCourses`. No model and no network.
2. Copy-and-paste briefs in `src/shared/playlistBrief.js` and `briefRoundtrip.js`: build a brief, paste the answer back, parse it into lists.

For sources:

- Make the similarity functions generic over "an item with a document". Add `sourceDocument(source)` that joins the title, author, site, topic titles, caption text, and the first lines of its findings (and the saved snapshot, when there is one). `courseDocument` stays as it is. This is a refactor of `playlistSemantic.js` with its existing tests kept green, plus new tests for sources.
- Add `src/shared/collectionBrief.js` with `buildCollectionBrief` / `parseCollectionBrief`. It follows the same format ideas as the playlist brief, but rows are source URLs or ids, not course folders. Use a separate `kind` for `useBriefRoundtrip` (`'collections'`) so a pending course brief and a pending source brief never collide.
- New `CollectionBuilder.jsx` inside Fuentes. It borrows the layout and classes of `PlaylistBuilder` but reads and writes only `sources` and `sourceCollections`.

**What the builder offers**

- **Agrupar la bandeja:** cluster unfiled sources and propose collections with suggested titles. Accept, rename, or drop each one.
- **Parecidas:** from a source or a collection, show the nearest sources not yet in it, with **Añadir**.
- **Brief:** copy a brief of selected sources to the clipboard, paste the assistant's answer back, review the proposed collections and placements, then apply.

**Smart collections (rule-based).** Optional `smart` field on a collection: `{ topicIds, kinds, status, addedWithinDays, text }`. A smart collection fills itself from those filters and updates when sources change. Manual items can still be pinned on top. **Convertir en fija** freezes the current result into a normal collection.

**As built (2026-11-26)**

- **Engine.** `playlistSemantic.js` now has `neighborhoodOf` and `clusterOf`, which work on any item given `keyOf` and `docOf`. `semanticNeighborhood` and `clusterCourses` are thin wrappers, and their tests are unchanged and pass.
  - `clusterOf` takes `prefer: 'common'` for links, which groups a big pile by its broad subject, and `minSize`, which sets loners apart instead of merging them into the biggest group.
  - Course behaviour is the same, except that groups beyond the fourth now join the first group instead of being dropped.
- **Link document** (`sourceDocument` in `collections.js`): title (twice), author, topic names, short notes in collections, and the first lines of its notes. Site words like Wikipedia and YouTube are stripped, so pages from the same site don't look alike.
- **Builder** (`CollectionBuilder.jsx`), opened from **Organizar fuentes** in Colecciones:
  - **Agrupar la bandeja** groups links that are in no collection. Each proposal can be renamed, switched between Lista and Tablero, trimmed or skipped. Nothing is saved until **Crear**.
  - **Encargo para tu chat** copies a brief (links as L1, L2…; existing collections by id) and reads the answer back. It uses brief kind `'collections'`, apart from course briefs.
  - Answers carry `"brief": "fuentes"`. The course parser rejects them with a message pointing to Fuentes, and the collection parser rejects course answers the same way.
- **Parecidas** appears in the link panel and on plain collections, with **Añadir**.
- **Smart collections, made by the person's chat** (revised 2026-11-26, after feedback that a rule form asked too much):
  - **Colecciones inteligentes** is the main action in Colecciones. It opens the builder on **Con tu chat**: one free-text box ("qué quieres, con tus palabras") and one **Copiar encargo** button.
  - The brief sends every link, marks untagged ones `NONE`, and lists existing topic names to reuse. One answer does three jobs:
    - `topics` for untagged links. Links that already have topics are never rewritten.
    - Several `collections`, preferably `smart` (by topic names and optional kinds) so later links join on their own, or hand-picked `items`.
    - `add` to existing collections.
  - The answer is read as soon as it is copied (clipboard on focus) or pasted.
  - One review: "Temas para N enlaces · K temas nuevos" (accept all, or one by one), then each proposal with its smart rule and how many links it holds now.
  - **Aplicar** creates missing topics (reusing existing names regardless of case), fills them in on the links, and creates the collections.
  - The rule form (`SmartRuleForm`) stays only behind **Editar regla** on a smart collection. Pinned items come first, then matches, newest first, and matches can be pinned. **Convertir en fija** freezes one. The rule syncs to Notion in the collection's text.
  - **Agrupar rápido** is the local grouping, with no chat.
- **Checked in the app:**
  - 30 mixed links grouped into 6 collections matching their subjects, with 5 loners left alone and course Listas untouched
  - the brief round trip, including rejecting a course answer
  - a smart collection picked up a newly tagged video, and freezing it worked
  - chat flow with 30 untagged links: all got topics, an existing topic was reused, 4 smart collections and 1 hand-picked one were made, and a later video tagged with one of those topics joined its collection on its own

**Done when**

- Clustering an inbox of 30 mixed links proposes groups without touching any course data.
- A brief made from sources can only produce collections. Pasting a course brief into the collection builder is rejected with a clear message, and the reverse also fails.
- A smart collection for topic X and kind YouTube shows a newly added matching video without manual action.

### Phase 6 — Chrome extension

**Value:** Save the page you are on without leaving the browser. On YouTube, save the exact second and a first note in the same step.

**How the extension reaches the app.** Three options were considered:

| Option | Works when the app is closed | Setup | Verdict |
|--------|------------------------------|-------|---------|
| Native messaging host | Yes, Chrome starts the host | A host manifest written to a per-OS, per-browser location at install. Awkward under WSL | Not now |
| Custom protocol (`courselib://save?…`) | Yes, the OS launches the app | `app.setAsDefaultProtocolClient` plus `protocols` in `electron-builder.yml` | **Fallback** |
| Local HTTP server on `127.0.0.1` | No | Pairing once with a token | **Primary** |

**Primary: loopback server.**

- The main process starts a small HTTP server on `127.0.0.1` only, on a fixed port with a fallback range (for example 47321–47325). It does not listen on any other interface.
- Routes:
  - `GET /v1/ping` returns `{ app, version, paired }`
  - `POST /v1/sources` takes `{ url, title, author, thumbnail, kind, timeSec, selection, note, collectionId, snapshotHtml? }` and returns the created or existing source
  - `GET /v1/collections` returns ids and titles for the **Guardar en…** picker
  - `GET /v1/topics` returns topic ids and titles for the topic chips
- **Pairing.** **Conectar extensión** in the app settings shows a 6-digit code. The extension sends it once to `POST /v1/pair` and receives a long random token. It keeps the token in `chrome.storage.local` and sends it as a header on every call. Requests without a valid token are rejected. **Desconectar** in the app revokes the token.
- **Origin check.** Accept only requests whose `Origin` is the extension's `chrome-extension://<id>`. Send no wildcard CORS headers. A web page must never be able to add sources or read collections.
- Everything goes through the same `sources:resolve` and source store code as a paste in the app, including duplicate detection.

**Fallback: protocol link.** When `ping` fails because the app is closed, the extension opens `courselib://save?url=…&t=…&title=…`. The OS launches the app, the app shows a confirmation card in Fuentes, and nothing is saved until the user accepts. The confirmation step is there because any web page can open that link, not just the extension. The app needs `app.requestSingleInstanceLock()` and a `second-instance` handler so a link reaches the running window instead of starting a second copy. Today `src/main/index.js` has neither.

**Extension (Manifest V3)**

- New folder `extension/` in this repo, with its own small build. It has no shared runtime with the Electron app, apart from copying the URL helpers in `src/shared` (canonical URL, kind detection).
- Permissions: `activeTab`, `storage`, `contextMenus`, plus host permission for `http://127.0.0.1/*`. No `<all_urls>` and no content script on every page.
- **Popup** (toolbar button, shortcut Alt+Shift+S):
  - Preview of the current tab: title, thumbnail, kind icon. Title is editable.
  - On YouTube: **Guardar en 4:12** with the current time read from the page's video element, using `chrome.scripting.executeScript` on that tab only.
  - Selected text on the page becomes a quote in the first note.
  - One-line note field, topic chips, **Guardar en…** collection picker. The last collection used is remembered.
  - **Guardar** saves to Bandeja, or straight to Guardadas when a note was written.
  - States: **Guardado** with **Abrir en la app** (uses the protocol link), **Ya estaba guardado** (shows when it was added), and **La app no está abierta** (offers the protocol fallback).
- **Context menu:** **Guardar enlace en Fuentes** on any link or image. For example, right-click a post in an Instagram feed without opening it.
- **Page copy (optional, Phase 3 tie-in):** a checkbox **Guardar copia del texto** sends the page HTML so the app can extract the snapshot. Pages that need a login, such as Instagram, can be captured this way because the browser already has the session. Off by default.
- **Capture media (Instagram):** on an Instagram post, reel, or story, **Guardar con captura** saves the visible image(s) or a screenshot of the tab (`chrome.tabs.captureVisibleTab`) with the source. This is how stories and private posts become viewable in the app without the app ever signing in (Phase 2). Downloading the reel's video file is out of scope; a screenshot plus the link is enough to recognize it.

**Distribution.** Load unpacked from `extension/dist` while this is personal. Publishing to the Chrome Web Store is a separate decision and needs a privacy page. The same build should load in Edge and Brave without changes.

**Done when**

- With the app open and paired, saving a YouTube tab from the popup creates a source with a finding at the current second, and the app updates live without a reload.
- Saving the same URL twice reports **Ya estaba guardado**.
- A page script calling `fetch('http://127.0.0.1:<port>/v1/sources', …)` is rejected.
- With the app closed, the popup's fallback launches the app and shows the confirmation card.

---

## 6. Risks and open questions

- **Instagram** is the least reliable. Public embeds cover public posts with original audio. The optional sign-in (Phase 2b) covers licensed-music reels, stories and private posts for users who turn it on. Captures from the extension cover the rest. The plan accepts a URL-only source as a normal outcome rather than building a workaround that breaks next month, which is why anonymous viewer services are not used (Phase 2).
- **Embed changes.** If Instagram starts requiring a login for the embed page, the viewer falls back to captures and metadata. The Phase 2 spike result should be re-checked when an Electron upgrade lands.
- **SQLite move.** The connected-study plan moves the learning store to SQLite in Phase 4. `sources` and `sourceCollections` (with an items join table) become their own tables, separate from playlists, and source anchors fit the anchor table it introduces. If that migration lands first, add them to it rather than to the JSON shape.
- **Quick capture outside the app.** Phase 6 covers Chrome. A global shortcut that reads the clipboard would also help for links that arrive in chat apps. Leave that until Phase 6 shows how much capture still happens outside the browser.
- **Mobile.** Instagram links are mostly found on a phone. Neither the app nor the extension reaches the phone. Phase 2c covers this through Notion: share the link to the Notion database from the phone with `Kind = source`, and it arrives in the Bandeja on the next sync.
- **Privacy.** Metadata requests go straight to the link's host from the user's machine, with nothing else attached. Do not route them through any third-party service.

---

## 7. Suggested order of work

| Phase | Kind | Depends on |
|-------|------|------------|
| 1 | Store + view | Source anchor in `normalizeAnchor` and Notion places |
| 2 | In-app viewer | Phase 1 source panel. Instagram embed spike first. CSP and webview isolation. Captured copies need Phase 3 or 6 |
| 2b | Optional Instagram sign-in | Phase 2 viewer and its isolation rules. Independent of Phases 3–6 |
| 2c | Sync links to Notion | Phase 1 store and the existing Notion sync. Adopting the per-link page needs the Phase 1 `source` place. Independent of 2b |
| 3 | Copies + flashcards | Phase 2 for transcripts |
| 4 | Collections | Phase 1 only. Can start right after Phase 1 if grouping matters more than the player |
| 5 | Smart builder | Phase 4 records. Refactor of `playlistSemantic.js` with its tests kept green |
| 6 | Chrome extension | Phase 1 for saving. Phase 4 for the collection picker and Phase 2 for opening at a time. The loopback server and pairing can be built right after Phase 1 |
