# Toolkit art (Habilidades)

The illustrator’s brief for the Habilidades section. Every image here is optional: until a
file exists, the app shows a dashed placeholder that prints the file name it expects.
In dev builds, **Arte pendiente** in the Habilidades header lists every slot your library
needs and checks off the delivered ones.

Drop files into the folders below and rebuild. `.webp` is preferred; `.png` also works.

| Folder      | File name            | Size            | Used for                                                                        |
| ----------- | -------------------- | --------------- | ------------------------------------------------------------------------------- |
| `programs/` | `<key>.webp`         | 1200×800 (3:2)  | Binder cover for a program, medium or Fundamentos topic (`animacion`, `color`…) |
| `types/`    | `<type>.webp`        | 800×600 (4:3)   | Card art for every skill of that type                                           |
| `cards/`    | `<key>-<type>.webp`  | 800×600 (4:3)   | Optional: one program + type combo; wins over `types/`                          |
| `ui/`       | `booster.webp`       | 600×850         | Booster pack (Phase 2)                                                          |
| `ui/`       | `binder-sealed.webp` | 1200×800        | Sealed binder overlay (Phase 2)                                                 |
| `ui/`       | `card-back.webp`     | 630×880 (63:88) | Back of every skill card                                                        |
| `backs/`    | `<key>.webp`         | 630×880 (63:88) | Optional: card back for one program; wins over `ui/card-back`                   |

**`<key>`** is the program name in lowercase with spaces and punctuation removed:
`Blender` → `blender`, `After Effects` → `aftereffects`, `DaVinci Resolve` → `davinciresolve`,
`Colored Pencils` → `coloredpencils`.

**`<type>`** is one of: `tecnica`, `atajo`, `flujo`, `concepto`, `material`, `efecto`.
Until skills exist, flashcards use `concepto`.

## Style notes

- Playful, collectible, trading-card feel. Bold shapes that read at 160 px wide.
- Keep the important part in the center 70 %: covers are cropped to fit, and cards tilt in 3D.
- No text inside the art; the app draws names and labels.
- Card backs fill the whole card. The app puts the rarity gem over the bottom center, so keep
  that spot quiet. A back should look good mirrored, since it is seen while the card turns.
- Cards get a colored frame by rarity (grey, blue, gold) and a foil shine on hover, so avoid
  heavy borders or glare in the image itself.
