# Development Plan: Habilidades (your skills; code name "toolkit")

**App:** Catálogo de cursos (personal-course-library)  
**Date:** 2026-12-03  
**Status:** Phases 1 and 2 built (2026-12-03), plus card voice and illustrated backs (§4, §5). Phase 3 sketched.  
**Goal:** A new top-level section, **Habilidades** ("Tus habilidades"), that shows what you have learned, grouped by program (Blender, Photoshop…) and medium (Watercolor, Graphite…). Each group is a binder. Each skill is a collectible card built from your own notes, flashcards and cierres, with a link back to the lesson moment it came from. The whole flow starts and ends on this page.

---

## 1. What we are optimizing for

Notes and cards pile up per course, but nothing answers "what can I actually do in Blender now?". The app already knows which courses teach which program, and which notes and cards belong to which course. The toolkit turns that into a visible collection that is fun to grow.

Rules:

- **Your evidence, not invented content.** Every skill points to at least one note, card or cierre. A skill with no evidence is not saved.
- **No model calls.** Skills come from the same brief-and-paste round trip as programs, flashcards and collections (`useBriefRoundtrip`).
- **Useful before any skill exists.** Phase 1 groups the material you already have, with no brief needed.
- **Everything on the page.** Generating, reviewing and browsing skills all happen inside Habilidades. No trip to Anotaciones or Tarjetas is needed.
- **Playful but calm.** Trading-card look and motion, honoring `prefers-reduced-motion`, and smooth on a grid of 100+ cards.
- **Art is reserved, not drawn.** Every illustration is an empty, labeled frame with a fixed size and file name, so an illustrator can fill it in later without code changes.

Leave out of this plan: drawing the art, AI-generated images, trading or sharing cards, and Notion sync for skills (see Phase 3).

---

## 2. Current state

| Area                            | Today                                                                                                                                                       | Use in the toolkit                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Programs and mediums per course | `courseProps.programs` and `courseProps.media` (`courses.js`), filled by hand, by `programDetect.js` or by the programs/medium brief in `coursePrograms.js` | The binders: `programs` → Programas, `media` → Medios |
| Notes                           | `store.findings[]`, anchors carry `coursePath`, `lessonRelativePath`, `timeSec`                                                                             | Evidence, and the main brief input                    |
| Cards                           | `store.decks[].cards[]` with `coursePath`, `lessonPath`, `timeSec`, `known`                                                                                 | Evidence. `known` raises a skill's level              |
| Cierres                         | `store.cierres[]`, keyed by course (`cierreCourseKey`)                                                                                                      | Evidence that a course was finished                   |
| Brief round trip                | `utils/briefRoundtrip.js`, `CollectionBuilder.jsx`, `flashcardBrief.js`                                                                                     | Copy, wait for focus, read clipboard, parse, review   |
| Nav                             | `AppNav.jsx` `NAV_ITEMS`                                                                                                                                    | New `toolkit` item                                    |
| Learning store                  | `emptyStore()` in `learningStore.js`, `version: 6`                                                                                                          | New `toolkit` field, added on load                    |

---

## 3. Data

### Program vs. medium

Courses already keep them apart: `course.programs` feeds _Programas_ and `course.media` feeds _Medios_. Names are merged by `programKey` (so `Blender` and `blender` are one binder), and the binder shows the most used spelling.

### Store

New field in the learning store, added on load when missing (like `decks` and `cierres`, no version bump):

```js
toolkit: {
  skills: [
    {
      id,                 // stable id
      program,            // display name as in courseProps.programs
      name,               // "Bevel + normales ponderadas", ≤ 60 chars
      summary,            // one line, ≤ 120 chars
      type,               // 'tecnica' | 'atajo' | 'flujo' | 'concepto' | 'material' | 'efecto'
      evidence: [{ kind: 'note' | 'card' | 'cierre', id }],
      createdAt, updatedAt,
      source: 'brief' | 'manual'
    }
  ],
  dismissed: [{ program, key }],   // skills deleted by hand; a new brief will not bring them back
  lastBriefAt: { [programKey]: ts }
}
```

The level is **not stored**. It is computed from the evidence every time, so it follows your study without a re-run.

### Level and rarity

Pure function `skillLevel(skill, store)` in `src/shared/toolkit.js`:

| Level        | Rarity | Rule                                                                        |
| ------------ | ------ | --------------------------------------------------------------------------- |
| `visto`      | Común  | Default: at least one note or card                                          |
| `practicado` | Rara   | ≥ 3 pieces of evidence from ≥ 2 lessons, **or** ≥ 1 card marked `known`     |
| `dominado`   | Épica  | ≥ 50 % of its cards `known` (min 2) **and** a cierre for one of its courses |

Evidence whose note, card or cierre has been deleted is ignored. A skill left with no evidence shows as "Sin evidencia" and offers to delete it.

### Buckets

`buildToolkitBuckets({ courses, findings, decks, cierres, skills })` returns, per program:

```js
{ program, key, kind, courseCount, noteCount, cardCount, knownCount,
  cierreCount, skills: [...with level], rarityMix: { comun, rara, epica }, unassignedNotes }
```

Notes are grouped by their anchor's course. A course with several programs puts its notes in each of them. A note with no course goes into a separate **"Sin programa"** pile, which the brief can sort.

---

## 4. The brief

New pure module `src/shared/toolkitBrief.js` with tests, built like `collectionBrief.js` and `flashcardBrief.js`.

### `buildToolkitBrief({ programs, buckets, skills, includeUnassigned })`

- One section per chosen program, listing its courses (title only) and its sources with short refs: notes `N1…` (title plus up to ~600 chars of `plainNoteText`), cards `C1…` (front — back, ~200 chars), cierres `K1…` (course title plus the cierre's text).
- Existing skills for that program are listed by name so the reply can **extend** them (adding evidence refs) rather than repeat them.
- Optional "Sin programa" notes are listed, and the reply may assign each one to a listed program.
- Big scopes are split into parts with `planParts` (same budget as flashcards). Each reply is parsed against the whole brief, so parts can be pasted in any order.
- The reply format, in English like the other briefs:

```json
{
  "toolkit": [
    {
      "program": "Blender",
      "skill": "Bevel + weighted normals",
      "summary": "…",
      "type": "tecnica",
      "evidence": ["N3", "N12", "C40"],
      "extends": null
    }
  ]
}
```

- Writing rules for the chat: skills are things you can **do** (verb-like, specific), 3–12 per program, no skill without evidence, use `extends` with the existing skill's name to add evidence to it, never invent refs.

**Card voice (as built).** Cards read like abilities in a game, not like notes:

- `skill` is the card name: 2–4 punchy words, Title Case ("Clean Bevel", "Hotkey Drift").
- `summary` is the effect text, in second person, at most 180 characters: what the skill lets you do, with concrete numbers kept and up to three program terms in `**double asterisks**` (rendered bold and colored, numbers highlighted). It never mentions notes, lessons or courses. Example: "Your **bevels** catch light without extra geometry; **weighted normals** keep faces flat."
- `keywords`: 0–3 `{ term, definition }` for the highlighted terms, shown as glossary boxes in the inspector.
- **Rewrite mode** ("Reescribir las cartas guardadas" in the builder): the brief lists every saved card in scope as `- "Name" | summary | refs` and asks for each to come back with `extends` set to its current name. The parser returns `action: 'rewrite'` rows, and the store renames and rewords the card in place, keeping its id and evidence (plus any new refs). If the new name is taken by another card in that program, the old name stays.

### `parseToolkitBrief(text, brief, { skills, dismissed })`

- `extractJsonValue`, then one result per row: `ok`, `merge` (extends an existing skill), or `skip` with a Spanish reason, the same style as the other parsers (`'Esa fuente no está en el encargo.'`, `'Ya la tienes.'`, `'La descartaste antes.'`, `'Sin evidencia.'`…).
- Refs are checked against the brief, and unknown refs are dropped. A row left with no refs is skipped.
- Program names are matched with `programKey`. A row for a program not in the brief is skipped.
- Duplicate names within one program (by `nameKey`) are merged.
- Unknown `type` becomes `concepto`.
- Returns `{ rows, skipped, error }`. A broken reply saves nothing.

---

### Program or general: anchors, proof and Fundamentos by topic

**Problem.** A binder gathers every note from every course tagged with the program. A course tagged TVPaint also teaches timing and spacing, so the chat was labeling general animation knowledge as TVPaint skills (false positives). Notes are also terse: they say "repeater", not "After Effects Repeater". A check that demands the program name would reject good cards (false negatives).

**Brief.**

- Every card has an **`anchor`**: the program feature, tool, panel or command it relies on, named as the program names it ("Repeater", "Light Table"). If the chat is not sure the feature exists in that program, it checks the official docs, or searches the web if it can. Our app still never calls a model.
- When a skill works the same in any program (timing, spacing, color theory), **`anchor` is null** and the card gets a **`topic`**: a short craft topic in the notes' language ("Animación", "Composición"). The brief lists existing topics so the chat reuses them.
- The brief says outright: notes are terse and rarely name the program; a feature name alone ("repeater") is enough. A missing program name is never a reason to mark a card general.

**Proof check (the app, not the chat).** For each program card, the parser looks for proof in the text of the cited sources. Any one of these is enough:

- the anchor, ignoring case, accents and plurals, with each word matching the start of a word in the text ("Shape Layer Controller" matches "shape layers as controllers");
- one of the card's glossary terms;
- the program's name.

A card without proof is **flagged, never blocked**: it stays checked in the review with "Sin confirmar en tus notas". Nothing is dropped silently.

**Fundamentos by topic.** General cards (`scope: 'topic'`) leave the program binder and live in a **Fundamentos** binder per topic (Animación, Color…), shown as a third group after Programas and Medios. A topic binder holds the topic's skills, and its material is what those skills cite; `origin` remembers the program they came from. In the review, any row can move between its program and a topic with one click ("Es general" / "Es de TVPaint"), with a topic field that suggests the existing topics.

**Data.** A skill gains `scope` (`'program'` or `'topic'`), `anchor` (string, empty when general) and `origin` (the program name for topic skills). For topic skills, `program` holds the topic name. Duplicates and dismissals are keyed by the skill's home: `blender` for a program, `topic:animacion` for a topic.

**Card.** The type line shows the anchor: "Técnica · Repeater". The inspector shows "Funciona en cualquier programa" for topic cards, plus the program they came from.

## 5. The page

New view `src/renderer/src/components/ToolkitView.jsx`, with `toolkit` added to `NAV_ITEMS` (label "Herramientas", lucide `Swords` or `Backpack` icon).

### Layout

1. **Header:** "Tu caja de herramientas", totals (e.g. "38 cartas · 9 programas"), and the **"Generar habilidades"** button.
2. **Two groups:** _Programas_ and _Medios_, each a grid of **binders**.
3. **Inactive programs** (courses but no notes and no cards) sit at the bottom in grey with "Toma notas en estos cursos para empezar".
4. **"Sin programa"** pile, shown only if notes with no course exist: "12 notas sin programa · Ordenar con el encargo".

### Binder (program)

- Art slot **3:2** (`programs/<key>.webp`), name, "12 cartas · 4 cursos", rarity gems.
- **Sealed state** (no skills yet): a sealed binder with "37 notas esperando" and its own **"Abrir"** button, which starts the generator scoped to this program.
- Click opens the binder: the program's cards in a grid, sorted Épica → Rara → Común, then by `updatedAt`. Filters: type and level. Below the cards, a "Material sin usar" list shows notes and cards not cited by any skill.

### Card (skill)

Ratio **63:88**. Front, written like a game card: name and rarity gem, art slot **4:3** (see §7), type line `Técnica · Blender`, the effect text with highlighted terms and numbers, and a footer with evidence counts and rarity. Back: an **illustration only** (`ui/card-back.webp`, or `backs/<programKey>.webp` per program). Turning the card over is decoration: cards are dealt face down and turn up as they land, and the inspector has a "Dar la vuelta" button.

A click opens the **inspector**, laid out like a card screen in a game, over a dark backdrop with no blur. On the left is the big card, which tilts and can be turned over. In the middle are the rarity and type, the name, and the effect in large type. On the right are glossary boxes for its keywords, a box explaining its rarity, "De dónde sale" (each item opens its note, its lesson at `timeSec`, or Cierres), and **Editar** and **Eliminar**. ← and → move through the binder's cards; Esc closes.

The editor has: card name, type, **Efecto** (with a live preview of the highlights), **Glosario** (up to 3 terms with definitions), and the evidence picker. Deleting adds the card to `dismissed`.

**Naming:** the section was first called Herramientas ("Tu caja de herramientas"). It is now **Habilidades** (nav label, page title "Tus habilidades", gem icon), so the section and what it holds share one word. Code keeps the name `toolkit` (store key, IPC, files). The brief mark is now `"habilidades"`, and replies with the old `"herramientas"` mark still parse.

**Wording:** the page always says **habilidad** ("7 habilidades", "Nueva habilidad", "Habilidad a mano"). The trading card is only how a habilidad looks, and **tarjeta** always means a flashcard.

**Material:** binders no longer show flashcards as trading cards (a duplicate of Tarjetas that crowded out the habilidades). Below the habilidades sits one plain list of notes and flashcards. Once a binder has habilidades, the list shows **"Material sin usar"**: the notes and flashcards no habilidad cites yet, which is what "Más habilidades" can still turn into new ones. "Ver todo el material" shows everything.

Manual skills: a "+ Carta" slot at the end of each binder opens the same editor with an empty card. It needs at least one piece of evidence.

### Generator (in-page panel)

`ToolkitBuilder.jsx`, a side panel or dialog on the page, using `useBriefRoundtrip('toolkit')`:

1. **Alcance:** checkboxes per program with counts, preselected to the program clicked (or all programs with new material since `lastBriefAt`). A toggle includes "Sin programa" notes. Shows the part count.
2. **Copiar encargo:** copies part 1 of N. The hook marks it pending.
3. **Pegar respuesta:** auto-filled on window focus, as in the other builders. Shows proposed cards per program with a checkbox each, plus skipped rows with reasons. Merges show "+2 evidencias".
4. **Guardar:** writes through IPC, then plays the **booster reveal** (§6) with the saved cards.

---

## 6. Motion

All in `src/renderer/src/components/toolkit/toolkit.css` plus a small `useTilt` hook. No 3D library. Only `transform` and `opacity` animate.

| Effect         | How                                                                                                                                     | Notes                                                                                                                                            |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tilt           | `perspective: 900px` on the wrapper; `rotateX/rotateY` from CSS vars set in `pointermove` (±12°); art frame at `translateZ(18px)`       | `useTilt` listens only on the hovered card and throttles with `requestAnimationFrame`. Resets on leave with a springy `cubic-bezier(.2,.8,.2,1)` |
| Foil           | Overlay with radial highlight + rainbow linear gradient, `mix-blend-mode: color-dodge`, position from the same vars                     | Común: none. Rara: on hover at ~35 %. Épica: always on at ~20 %, ~55 % on hover                                                                  |
| Épica border   | Slow `@keyframes` border-color pulse to gold                                                                                            |                                                                                                                                                  |
| Flip           | `transform-style: preserve-3d`, `rotateY(180deg)`, `backface-visibility: hidden` on both faces                                          | Click or Enter/Space. Focusable with `aria-pressed`                                                                                              |
| Binder hover   | `rotateY(-14deg) rotateX(6deg) translateZ(10px)`, like a cover opening                                                                  |                                                                                                                                                  |
| Binder open    | Cards deal from the binder into the grid with a stagger (40 ms)                                                                         | First 24 cards only; the rest appear without animation                                                                                           |
| Booster reveal | Pack shakes ×2, bursts (`scale` + fade), new cards fly from `translateZ(-200px) rotateY(180deg)` and flip face-up with a 180 ms stagger | Overlay on the page. "Saltar" button. Upgraded cards get a gold ring pulse and the label "¡Subió de rareza!"                                     |
| Level-up       | When a card's computed level rises after study, it does the ring pulse the next time the binder opens                                   | Remembered in `localStorage` per skill: last seen level                                                                                          |

`@media (prefers-reduced-motion: reduce)`: no tilt, no foil movement, no deal or booster. Flip becomes an instant swap. The booster becomes a simple list "Nuevas cartas".

Performance target: binder with 120 cards stays at 60 fps on scroll. Only the hovered card gets `will-change: transform`.

**As built (2026-12-03), after profiling under WSL without GPU acceleration** (every repaint runs on the CPU there):

- The tilt writes `transform` inline on the hovered element only (`useTilt`), measured once on pointerenter. No inherited custom properties, so a pointer move restyles nothing below the card.
- The foil is a pre-painted sheen twice the card's size, slid with `translate3d`; no `mix-blend-mode`, no animated `background-position`.
- The flip lives on an inner `.tk-card__flip`, so tilt and flip never share one transform.
- Nothing animates forever (the Épica border pulse was removed). The level-up ring is a pseudo-element animating transform and opacity, not `box-shadow`.
- No `filter`, `backdrop-filter` or per-card `translateZ` layers. The deal animation covers the first 12 cards; long sections use `content-visibility: auto`.
- Measured on a binder with 7 skills and 28 cards: idle raster went from about 1 s per second to 0; a 4 s hover sweep went from 4.3 s of raster and 648 ms of style recalc to 5 ms and 40 ms.

---

## 7. Reserved art

Skills are generated per user, so art is drawn per **program** and per **card type**, not per skill.

```
src/renderer/src/assets/toolkit-art/
  README.md                       ← the illustrator's brief (slots, sizes, names, style notes)
  programs/<programKey>.webp      ← binder cover, 1200×800 (3:2)
  types/<type>.webp               ← card art per type, 800×600 (4:3): tecnica, atajo, flujo, concepto, material, efecto
  cards/<programKey>-<type>.webp  ← optional combined art, 800×600; wins over types/
  ui/booster.webp                 ← booster pack, 600×850
  ui/binder-sealed.webp           ← sealed binder overlay, 1200×800
  ui/card-back.webp               ← skill card back, 630×880 (63:88)
  backs/<programKey>.webp         ← optional card back for one program; wins over ui/card-back
```

- `programKey` is the existing `programKey()` slug: lowercase, spaces and punctuation removed (e.g. `blender`, `aftereffects`, `watercolor`).
- Lookup order for a card: `cards/<program>-<type>` → `types/<type>` → placeholder. For a binder: `programs/<program>` → placeholder.
- **Placeholder:** a dashed frame tinted with the program's color (hashed from the key into a fixed palette) that prints the expected path (e.g. `programs/blender.webp`), so the missing files are visible on the page.
- A dev-only "Arte pendiente" toggle in the header lists every missing slot for the programs in your library, with sizes. This is the same list as the README, but for your actual library.
- Art files are bundled by Vite (`import.meta.glob` in `ToolkitArt.jsx`), so the list of existing files is known at build time and no IPC or URL probing is needed. `.png` works as well as `.webp`.

---

## 8. Main process and IPC

`learningStore.js`:

- `emptyStore()` adds `toolkit: { skills: [], dismissed: [], lastBriefAt: {} }`; `loadStoreFromDisk` adds it to older stores.
- `getToolkit()`, `saveToolkitRows(rows)` (insert and merge, sets `lastBriefAt`), `updateToolkitSkill(id, patch)`, `deleteToolkitSkill(id)` (adds to `dismissed`), `addSkillEvidence(id, refs)`.
- When a note, card or cierre is deleted, its evidence refs stay. Dangling refs are ignored when the level is computed (§3), so deletes never need to rewrite skills.

IPC in `src/main/index.js` and `src/preload/index.js`:

```
get-toolkit            → { skills, dismissed, lastBriefAt }   (built in Phase 1)
toolkit-save-rows      ({ rows, programs }) → { added, merged }
toolkit-add-skill      (skill)              manual card
toolkit-update-skill   ({ id, patch })      edit, or new evidence
toolkit-delete-skill   (id)                 remembered in dismissed
```

Buckets and levels are computed in the renderer from data the app already loads (courses, findings, decks, cierres), using the shared pure functions.

---

## 9. Phases

### Phase 1: binders and art slots (no brief) — built

1. `src/shared/toolkit.js` + `toolkit.test.js`: `buildToolkitBuckets`, `skillLevel`, `evidenceIndex`, art path helpers, `artSlots`.
2. Store field `toolkit`, IPC `get-toolkit`, preload `getToolkit`.
3. `components/toolkit/ToolkitView.jsx`, nav item "Herramientas", binders (Programas / Medios / inactive last / "Sin programa" pile). An opened binder shows its courses, its flashcards as flippable trading cards (known cards get the Rara frame) and its notes, each linking to the lesson or the note.
4. `toolkit.css` (tilt, foil, cover swing, seal, deal, reduced motion), `useTilt`, `ToolkitArt` placeholders, art `README.md`, and a dev-only "Arte pendiente" list in the header.
5. Test file added to `npm test`.

**Done when:** the section shows a binder for every program and medium in the library with correct counts, binders tilt and open, and every art slot shows its expected file name.

### Phase 2: skills — built

1. `src/shared/toolkitBrief.js` + tests: build, parts, parse, merge, skip reasons, dismissed filter.
2. Store functions and IPC: `toolkit-save-rows`, `toolkit-add-skill`, `toolkit-update-skill` (also used to add evidence), `toolkit-delete-skill`.
3. `ToolkitBuilder.jsx` (Alcance → Copiar → Pegar → Guardar) wired to `useBriefRoundtrip('toolkit')`.
4. Skill cards: front and back, flip, evidence links, edit, delete, manual "+ Carta".
5. Booster reveal and level-up pulse, with reduced-motion fallbacks.

**Done when:** from Habilidades alone you can generate Blender skills from a pasted reply, see them deal in as cards, flip one and jump to the lesson it came from. Marking its cards as known in Tarjetas raises its rarity, and re-running the brief extends existing skills without duplicates or bringing back deleted ones.

### Phase 3: later

- Notion sync for `toolkit.skills`, alongside decks and findings, so the collection follows you across computers.
- Skills as tips in Consejos (`program-tips.md`): a skill card is a better tip than a raw flashcard.
- "Practicar esta carta": a short Tarjetas session with only that skill's cards.
- Collection stats per binder ("3 de 12 épicas") and a share-as-image export of a card.

---

## 10. Risks

- **Vague skills from the chat** ("Learn Blender basics"). Mitigated by the brief's rules, the evidence requirement and the review step. Edit and delete are one click away.
- **Big libraries make big briefs.** Mitigated by per-program scope and parts.
- **Motion cost on large grids.** Mitigated by tilt on the hovered card only, deal animation capped at 24 cards, and transform/opacity only.
- **Art never arrives.** The placeholders are designed to look intentional (tinted frame, clear label), so the page still works without art.
