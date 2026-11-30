# Development Plan: Calendario, Terms, and Google Calendar

**App:** Catálogo de cursos (personal-course-library)  
**Date:** 2026-11-30  
**Status:** Proposed  
**Goal:** A school-schedule experience. A **Calendario** page where En curso courses are dragged onto a weekly timetable. A class is time given to a course, not a chosen video. The app resumes where you stopped, measures attendance and pacing in played time, and keeps a Google Calendar on the phone up to date without a sync button.

Phases 1–2 need nothing new. Later phases depend on Phase 3 of [connected-study-and-progress.md](connected-study-and-progress.md) (played seconds and the day log), plus what this plan adds so two computers and a calendar can agree.

---

## 1. What we are optimizing for

Plan **once per term**. Decide **only when a course finishes**. Everything else follows on its own: resuming, attendance, pacing, filling gaps, and the phone.

Rules:

- **A class is time, not a lesson.** A block says *Mié 19:00–20:30 · Blender*. Starting it opens the course at the last lesson and position the app already keeps. Split videos and tiny videos do not matter.
- **A class has an intent.** **Ver** is time to watch the course. **Proyecto** is time to work on one of its projects from the board. Same course, different block, different place it opens.
- **Measure in seconds played.** Pacing is hours left divided by sessions left. For Ver blocks, attendance is seconds played inside the session window. Neither counts videos. Project work often happens outside the app, so Proyecto blocks use the evidence in Phase 4.
- **En curso is enrollment.** `isInProcess` in `courseProps.json` stays the single source of “I am taking this course now”. A term adds only what En curso does not have: dates, slots, pacing.
- **Calendario is a page in the main navigation.** It is where the schedule is made and checked. The first version is only En curso courses dragged onto a week.
- **Terms come later.** Dates, pacing and attendance build on the same classes. Whether a term is a playlist canvas view (**Horario**) or a setting on Calendario is decided when terms are built (§8).
- **Missing a class moves the plan, it does not pile up.** No make-up classes and no backlog of faltas.
- **The app owns the schedule. Google shows a copy.** Phone edits are read back only as one-off changes to a single session.

Leave out of this plan: two-way sync of weekly slots, iCloud and Outlook, more than one term running at once, a make-up class engine, and month-view editing (the month view is for looking).

---

## 2. Current state

| Area | Today | Gap |
|------|-------|-----|
| Played time | `positionSec`, `durationSec`, `completed` per lesson | No seconds actually played, no day log (Phase 3 of the progress plan) |
| Durations | `applyLessonDurations` reads container headers when a course is scanned, cached by size and mtime | Only courses opened on this computer have them. Notion carries `durationSec` only for lessons in the progress page |
| En curso | `courseProps.json` `isInProcess`. Notion carries it on the course progress page as `inProcess`. A disagreement is a conflict the user picks (`notionSync.js` around line 4178 and 5200) | None for enrollment. A pending flag conflict must not confuse the tray |
| Calendar page | None | A page in the main navigation (Phase 1) |
| Playlists | `coursePaths` are folder basenames. `playlistWire` shares title, why, courses, children, whys. Position, size and collapsed stay local | No view kind, no dates |
| Notion sync | Three-hash rule (`decideSync`: local, remote, acked). Whole-page hash, so two edits on one page are a conflict. Tombstones per kind. Polls every 15 s, 60 s in the background | No install id. No page kinds for terms, classes, exceptions or day log |
| Calendar | Nothing | Everything in this plan |

---

## 3. Records

All live in the learning store and sync through Notion like playlists do. Course references use the folder basename, the same key playlists use.

**Term** — one per term (see §8 for where it lives). Kept apart from the playlist page so editing slots never conflicts with editing the list.

```
{ id: 'term-<playlistId>', playlistId, startDate: '2027-01-11', endDate: '2027-03-26',
  timeZone: 'America/Mexico_City', updatedAt }
```

**Class** — one record per weekly slot, so moving Monday on one computer and Saturday on the other are two different pages, not a conflict.

```
{ id, termId: null, course: '<folder basename>', intent: 'watch' | 'project',
  projectId: null, weekday: 1..7, start: '19:00', minutes: 90,
  alertMin: 10, timeZone: 'America/Mexico_City', updatedAt }
```

`intent` is `watch` (Ver) or `project` (Proyecto). A Proyecto block names one project with `projectId`, or leaves it `null` to mean *the course’s project that is En curso*, so a block survives finishing one project and starting the next.

`termId` is `null` in the first version. When terms exist, classes without one belong to the current term. Times are wall-clock in the class’s `timeZone` (the term’s, once there is one). 19:00 stays 19:00 across daylight saving and on a computer set to another zone.

**Session exception** — a one-off change to one date of one class. The id is deterministic, so two computers that make the same exception write the same page.

```
{ id: '<classId>@2027-02-03', kind: 'moved' | 'skipped', start?: '21:00', minutes?: 90,
  from: 'app' | 'google', updatedAt }
```

**Day log** — what was played, per computer. Each page has exactly one writer, so it can never conflict.

```
{ id: 'daylog-<installId>-2027-02', installId, month: '2027-02',
  days: { '2027-02-03': { '<course>': { playedSec: 2980, spans: [[startMs, endMs], …] } } } }
```

Spans are playback merged when the gap is under 2 minutes, so a month stays a few KB. Attendance needs the spans (time of day), not only the total.

**Install id** — a random id made on first launch, stored in the app data directory, never synced. Needed for the day log and the calendar writer. The app has none today.

**Course total duration** — pacing needs the length of the whole course, also on a computer that never opened it. Add `totalDurationSec` to the course progress page. Write it only when nonzero, the way `excitement` is optional in `progressWire`, so existing progress pages keep their hash and nothing is re-pushed on upgrade.

Derived, never stored: sessions (classes × dates − exceptions), pacing, attendance, projected end dates. Nothing derived goes to Notion, so nothing derived can conflict.

---

## 4. Notion sync: issues and rules

The existing sync compares whole-page hashes against the last acked hash. Most risks come from that, and from two computers seeing different things for a while.

| Risk | What would go wrong | Rule |
|------|--------------------|------|
| Slot and list edited on two computers | One page for playlist and schedule → conflict on the whole page | Term and classes are their own pages. Playlist page unchanged |
| Same class edited on both | `decideSync` → conflict | Use the existing conflict card: *«Clase cambiada en las dos computadoras»*, pick one |
| Class deleted here, edited there | `decideRemoteGone` brings it back | Keep that rule. An edit wins over a delete, same as notes |
| Same slot created on both | Two class records, two events | Calendario shows overlapping classes with a warning. No automatic merge |
| Same exception made on both | Same deterministic id. Same content → `relink`. Different times → conflict | For exceptions only, the later `updatedAt` wins without a dialog. A conflict card for “this Wednesday” is not worth the user’s time |
| Day log written by two computers | Lost minutes if one page is shared | One page per install per month. Attendance sums all installs |
| Day log arrives late | Laptop studied Wednesday; the desktop marks **Faltó** before the laptop syncs | A session is not final until 36 h after it ends. Before that it shows ✓ or nothing, never Faltó. The last 14 days are recomputed on every sync, so a late log turns Faltó into ✓ |
| En curso conflict pending | Tray shows or hides a course while the user has not chosen | Tray uses the local value and shows the existing conflict chip on the card |
| Project marked Hecho | A Proyecto block points at finished work | A block with a `projectId` becomes **libre** and suggests the course’s next project. A block with `projectId: null` moves to the next En curso project on its own |
| Project deleted on another computer | `projectId` points at nothing | The block falls back to `projectId: null` and shows *«El proyecto ya no existe»* once. It is not removed |
| Course left the playlist | Classes point at a course not in the term | Classes become **sin curso** in Calendario, are not pushed, and wait for the user |
| Playlist deleted on another computer | Term and classes stay behind | Deleting a playlist with a Horario asks *«¿Borrar también el trimestre y sus clases?»* and writes tombstones for all of them. A term whose playlist is gone is hidden and never pushed |
| Course folder missing on this computer | No durations, no pacing | Use `totalDurationSec` and lesson durations from Notion. Show *«Sin duración»* instead of a pace when neither exists |
| Fresh install, Notion not pulled yet | The calendar writer sees no classes and deletes every event | See the settle rule and delete guard in §5 |
| Page volume | Hundreds of tiny pages | Classes are a handful per term. Exceptions are rare. The day log is one page per install per month |

New page kinds use captions like the existing ones: `term:`, `class:`, `exception:`, `daylog:`. Each gets its own tombstone list in `notion-sync.json`.

---

## 5. Google Calendar

**One writer.** Only one computer talks to Google: the one you connect. A synced record says which one:

```
{ id: 'calendar-writer', installId, calendarId, since }
```

Connecting on a second computer asks *«Google Calendar está conectado en otra computadora. ¿Mover la escritura aquí?»*. Two writers would race each other on every event. Later the web server can become the writer (§7).

**Settle before writing.** The writer pushes only after a full Notion pull has finished in this run. A stale schedule must never overwrite a newer one.

**Delete guard.** If a push would remove more than half of the upcoming events, or all of them, it stops and asks. That covers a fresh install, a failed pull, or a missing store.

**Order on every sync:** read Google changes → turn them into exceptions → compute attendance → push.

**What gets pushed.** Single events, not repeating series. The next 4 weeks, recomputed on each change, so a finished course leaves no stale events and the phone has weeks of classes even if the writer stays off.

- Calendar: **Estudio**, created by the app.
- Title: *Blender · Ver* or *Blender · Proyecto: Donut*. After the session: *✓ Blender · Ver · 50 min*, *Faltó · …*, or *Saltada · …*.
- Description: pacing (*~48 min para ir al día · termina 3 mar*) and *«El horario se edita en la app»*. The app owns only its own section of the description, so a note you add on the phone survives.
- Alert: popup at `alertMin`.
- `extendedProperties.private`: `{ app: 'pcl', sessionId, planHash }`. The app touches only events that carry this mark.

**Triggers.** Reuse the Notion sync job queue (`schedule(delay)`, retries, cooldown):

- a term, class or exception changes (here or from Notion)
- En curso changes or a course is completed
- end of a study session (pacing moved)
- app start and `powerMonitor` `resume`
- once a day, to extend the 4-week window

**Google details to handle:**

- Event ids allow only `a-v` and `0-9`, 5–1024 characters. Use a base32hex hash of `sessionId`.
- A deleted event keeps its id. Inserting it again returns 409. Bring a session back by updating it to `status: 'confirmed'`.
- Read changes with `syncToken` on the Estudio calendar. A 410 means the token expired: do a full list and continue.
- OAuth desktop flow with a loopback redirect in the system browser. Put the Google Cloud project in **Production** without verification (one “unverified app” screen; a project in Testing has its refresh token expire every 7 days). Store tokens with `safeStorage`.
- Lost token (revoked, unused about 6 months): a quiet banner *«Reconecta Google Calendar»*. The phone keeps what was already pushed.
- Scopes: start with `calendar.app.created` (only calendars the app made). Free/busy is a second, optional permission. Check how Google classifies each scope when setting up the project.

**Phone edits (read back):**

| On the phone | Becomes |
|--------------|---------|
| Moves one session | Exception `moved`. Attendance uses the new window. Weekly slot unchanged. Calendario marks that day *movida* |
| Deletes one session | Exception `skipped`. Not recreated. History shows **Saltada**, not Faltó |
| Renames it, edits description | Title is set back. Your part of the description is kept |

If the session itself stops existing (the course was finished in the app), the app wins and removes the event, even if it was moved on the phone. If the session still exists, the phone’s time wins.

---

## 6. Phases

The first two phases need nothing from the progress plan. They can start now.

### Phase 1 — Calendario: En curso courses on a week

**Page.** **Calendario** in the main navigation. A week grid, Monday to Sunday, with the hours of the day down the side and 15-minute snapping. No dates on the grid yet: it is *the* week, repeated.

**Tray.** Beside the grid, every En curso course (`isInProcess`), with its cover, title, and how much time it already has in the week, split by intent (*2 h ver · 1 h proyecto*). Under each course, its projects that are Por hacer or En curso on the board, as smaller cards. A course stays in the tray after it has classes, so it can get more than one. A course with a pending En curso conflict from Notion shows the existing conflict chip.

**Drag and drop.**

- Course from the tray onto the grid → a **Ver** class of 60 minutes at that time.
- Project from the tray onto the grid → a **Proyecto** class for that project.
- The class menu switches intent (Ver ↔ Proyecto) and, for Proyecto, picks the project or *el que esté en curso*.
- Ver and Proyecto look different on the grid: Ver filled in the course color, Proyecto outlined with the project name.
- Drag a class to move it. Drag its bottom edge to change its length.
- Remove from the class’s menu or with Supr.
- A class that overlaps another shows a warning stripe. Nothing is blocked.

**Open a class.** A Ver class opens the course room at the saved lesson and position. A Proyecto class opens the project panel: brief, status, the section’s lessons, notes, and **Abrir carpeta**. Both already exist, so this costs nothing.

**Leaving En curso.** If a course stops being En curso, its classes stay on the grid, dimmed, with *«Ya no está en curso»* and a **Quitar clases** action. They are never removed on their own, so an accidental toggle is undone by turning En curso back on.

**Notion.** Class pages (`class:`) with the rules in §4 that apply to classes: own page per class, conflict card when both computers edit the same class, an edit wins over a delete, overlaps warned not merged, tombstones.

Not in this phase: dates, pacing, attendance, Hoy, month view, notifications, Google.

**Done when** a course turned En curso appears in the tray, a class dragged onto Wednesday 19:00 appears on the other computer after a sync, moving different classes on both computers never conflicts, opening a Ver class resumes the course where it stopped, and opening a Proyecto class opens that project’s panel.

### Phase 2 — Hoy and the bell

- **Hoy** at the top of Calendario: the class happening now, or the next one. *Ahora: Blender · donde lo dejaste: Modelado 03 (parte 2) · 12:04*, or for a Proyecto block *Ahora: Proyecto Donut · En curso · última nota: «subdividir el borde»*. The button opens the course room or the project panel.
- **Notification** at class start (Electron `Notification`, at `alertMin`). Choosing it opens Hoy. Only while the app is running; the phone gets alerts in Phase 5.
- Where the system has no notification service (Linux under WSL), the alert shows inside the app with **Abrir**, and the taskbar icon flashes.
- Optional: start with Calendario when the app opens during a class.

**Done when** the app open at 18:50 notifies at 18:50 for a 19:00 class with a 10-minute alert, and the notification opens the course at its saved position.

### Phase 3 — Played time

What Phase 3 of the progress plan must include for this plan:

- Played seconds and the day log as in that plan, plus spans per day.
- Project activity in the same day log: `projects: { '<projectId>': { spans, events } }`. Spans while the project panel is open, the window is focused and the computer is not idle (`powerMonitor.getSystemIdleTime`). Events: a note saved on the project, a status change, the folder opened.
- Install id.
- Day log pages in Notion, one per install per month.
- `totalDurationSec` on the course progress page. When a course gets its first class, scan its durations in the background if its folder is here.

**Done when** two computers each play a course on the same day, and both show the same total minutes for that day after a sync.

### Phase 4 — Terms, pacing, attendance, month view

- **Terms**: start and end dates, `timeZone`, term pages in Notion. Classes without a term join the current one. Where a term lives is the decision in §8.
- **Pacing** on each Ver class: *~45 min por clase · termina 3 mar*, from played time and durations. Proyecto blocks do not count toward finishing the course. When the project has a due date, the block shows it instead (*entrega 14 feb*).
- **Attendance, Ver**: seconds played inside the window, with the 36 h rule. ✓, Faltó, Saltada on the grid.
- **Attendance, Proyecto**: the work is often in Blender or Photoshop, where the app cannot see it. ✓ when the day log has project activity in the window (panel time, a note, a status change, the folder opened). Otherwise, when the block ends, Hoy asks once: *«¿Trabajaste en Donut?» Sí / No*. An unanswered block stays blank, never Faltó. This is the one place the app asks, because it cannot know.
- **Finishing a course** offers to take En curso off. Its Ver slots become **libre**; its Proyecto slots stay while the course has projects that are not Hecho. Calendario suggests an En curso course without a slot, or giving the time to a running course.
- **Semana / Mes** toggle. Mes shows a bar per course to its projected end, attendance marks, project due dates from the board, and free slots.
- **End of term**: hours and attendance per course. Courses still En curso carry over.
- One-off changes to a single session (move, skip) from Calendario, the same exceptions the phone makes later.

**Done when** a missed class changes pacing without adding sessions, a late day log from the other computer turns Faltó into ✓, and finishing a course leaves a free slot with a suggestion.

### Phase 5 — Google Calendar push

Connect, writer record, Estudio calendar, 4-week window, triggers, settle rule, delete guard, result marks on past events, reconnect banner (§5).

Pushing works before Phase 4 too: without terms the window is simply the next 4 weeks of the weekly classes, with no marks. It is placed here so the phone gets ✓ and pacing from the first day it is used.

**Done when** a class moved in Calendario reaches the phone within a minute, a second computer cannot write without taking over, and a fresh install with an empty store asks before deleting anything.

### Phase 6 — Phone edits

`syncToken` reads, `moved` and `skipped` exceptions, the order in §5, Saltada in history.

**Done when** a session moved on the phone to 21:00 counts playback at 21:00, a deleted session is not recreated, and a note added to an event’s description survives the next push.

### Phase 7 — Later

1. **Busy times** from your main calendar shown in the Calendario grid. Optional permission.
2. **Web server as the writer**, after [webapp.md](webapp.md). The server takes over the writer record and keeps the calendar current with every computer off. It can also serve a private `.ics` feed with a revocable token for other calendar apps.
3. **Open from the event**: a custom link scheme (`app.setAsDefaultProtocolClient`) in the event, so clicking it on a computer opens Hoy.

---

## 7. Order and dependencies

| Phase | Kind | Depends on |
|-------|------|------------|
| 1 | UX / UI + class records | Nothing. Can start now |
| 2 | UX / UI | Phase 1 |
| 3 | Records | Phase 3 of the progress plan |
| 4 | UX / UI + records | Phases 1–3 |
| 5 | Google | Phase 1. Placed after 4 so marks and pacing exist |
| 6 | Google | Phase 5 |
| 7 | Later | Phase 6. Item 2 also needs the web app |

If Phase 4 of the progress plan (SQLite) lands first, the new records go in as tables. The JSON export includes terms, classes, exceptions and the day log.

---

## 8. Open decision: where a term lives

Decide at Phase 4.

- **A playlist canvas view (Horario).** The term’s courses are the playlist’s courses. Fits the idea of several canvas views per playlist. Risk: two lists of “current courses”, the playlist and En curso, that drift apart.
- **A setting on Calendario.** A term is dates on the page. Its courses are whatever is En curso. One source of truth, nothing new in Listas.

Leaning: a setting on Calendario, since Phase 1 already builds the schedule from En curso. A Horario canvas view can still exist later as a read-only way to see a playlist’s courses on the week.
