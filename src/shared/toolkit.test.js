import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  artSlots,
  artTint,
  ART_TINTS,
  binderArtPaths,
  buildToolkitBuckets,
  cardArtPaths,
  cardBackPaths,
  effectPlain,
  effectSegments,
  evidenceIndex,
  normalizeSkillType,
  pickArt,
  skillHome,
  skillLevel
} from './toolkit.js'

const courses = [
  { path: '/lib/Blender Donut', title: 'Donut', programs: ['Blender'], media: [] },
  { path: '/lib/Blender Nodes', title: 'Nodes', programs: ['blender', 'Houdini'], media: [] },
  { path: '/lib/Acuarela', title: 'Acuarela', programs: [], media: ['Watercolor'] },
  { path: '/lib/Empty', title: 'Empty', programs: ['Maya'], media: [] }
]

const notes = [
  {
    id: 'n1',
    coursePath: '/lib/Blender Donut',
    lessonRelativePath: 'a.mp4',
    anchors: [{ coursePath: '/lib/Blender Donut' }]
  },
  {
    id: 'n2',
    coursePath: '/lib/Blender Donut',
    lessonRelativePath: 'b.mp4',
    anchors: [{ coursePath: '/lib/Blender Donut' }]
  },
  {
    id: 'n3',
    coursePath: 'Blender Nodes',
    lessonRelativePath: 'c.mp4',
    anchors: [{ coursePath: 'Blender Nodes' }]
  },
  { id: 'n4', coursePath: '/lib/Acuarela', anchors: [{ coursePath: '/lib/Acuarela' }] },
  { id: 'n5', coursePath: null, anchors: [{ sourceId: 's1' }] }
]

const decks = [
  {
    id: 'd1',
    cards: [
      { id: 'c1', coursePath: '/lib/Blender Donut', lessonPath: 'a.mp4', known: true },
      { id: 'c2', coursePath: '/lib/Blender Donut', lessonPath: 'a.mp4', known: false },
      { id: 'c3', coursePath: '/lib/Blender Nodes', lessonPath: 'c.mp4', known: true }
    ]
  }
]

const cierres = [{ id: 'k1', coursePath: 'Blender Donut' }]

describe('buildToolkitBuckets', () => {
  const result = buildToolkitBuckets({ courses, notes, decks, cierres })

  it('splits programs and media and merges names by key', () => {
    assert.deepEqual(
      result.programs.map((b) => b.key),
      ['blender', 'houdini', 'maya']
    )
    assert.deepEqual(
      result.media.map((b) => b.name),
      ['Watercolor']
    )
    const blender = result.programs[0]
    assert.equal(blender.name, 'Blender')
    assert.equal(blender.courses.length, 2)
  })

  it('counts notes, cards, known cards and cierres by course folder', () => {
    const blender = result.programs[0]
    assert.equal(blender.noteCount, 3)
    assert.equal(blender.cardCount, 3)
    assert.equal(blender.knownCount, 2)
    assert.equal(blender.cierreCount, 1)
    const houdini = result.programs.find((b) => b.key === 'houdini')
    assert.equal(houdini.noteCount, 1)
    assert.equal(houdini.cardCount, 1)
  })

  it('puts programs with no material last and marks them inactive', () => {
    const maya = result.programs.at(-1)
    assert.equal(maya.key, 'maya')
    assert.equal(maya.active, false)
  })

  it('keeps notes with no course apart', () => {
    assert.deepEqual(
      result.unassignedNotes.map((n) => n.id),
      ['n5']
    )
  })

  it('attaches skills by program key with their level', () => {
    const skills = [
      { id: 's1', program: 'blender', evidence: [{ kind: 'note', id: 'n1' }] },
      { id: 's2', program: 'Watercolor', evidence: [{ kind: 'note', id: 'gone' }] }
    ]
    const withSkills = buildToolkitBuckets({ courses, notes, decks, cierres, skills })
    const blender = withSkills.programs[0]
    assert.equal(blender.skills.length, 1)
    assert.equal(blender.skills[0].level, 'visto')
    assert.deepEqual(blender.rarityMix, { comun: 1, rara: 0, epica: 0 })
    assert.equal(withSkills.media[0].skills[0].level, null)
    assert.equal(withSkills.totals.skills, 2)
  })
})

describe('skillLevel', () => {
  const index = evidenceIndex({ notes, decks, cierres })
  const level = (evidence) => skillLevel({ evidence }, index)

  it('is null with no live evidence', () => {
    assert.equal(level([]), null)
    assert.equal(level([{ kind: 'note', id: 'missing' }]), null)
  })

  it('is visto with a note', () => {
    assert.equal(level([{ kind: 'note', id: 'n1' }]), 'visto')
  })

  it('is practicado with 3 pieces from 2 lessons', () => {
    assert.equal(
      level([
        { kind: 'note', id: 'n1' },
        { kind: 'note', id: 'n2' },
        { kind: 'card', id: 'c2' }
      ]),
      'practicado'
    )
  })

  it('is practicado with one known card', () => {
    assert.equal(level([{ kind: 'card', id: 'c3' }]), 'practicado')
  })

  it('is dominado with half the cards known and a cierre on its course', () => {
    assert.equal(
      level([
        { kind: 'card', id: 'c1' },
        { kind: 'card', id: 'c2' }
      ]),
      'dominado'
    )
  })

  it('needs the cierre for dominado', () => {
    const noCierre = evidenceIndex({ notes, decks, cierres: [] })
    assert.equal(
      skillLevel(
        {
          evidence: [
            { kind: 'card', id: 'c1' },
            { kind: 'card', id: 'c2' }
          ]
        },
        noCierre
      ),
      'practicado'
    )
  })
})

describe('art', () => {
  it('prefers combined card art, then type art', () => {
    assert.deepEqual(cardArtPaths('blender', 'Técnica').slice(0, 1), ['cards/blender-tecnica.webp'])
    const available = new Set(['types/tecnica.webp'])
    assert.equal(pickArt(cardArtPaths('blender', 'tecnica'), available), 'types/tecnica.webp')
    assert.equal(pickArt(binderArtPaths('blender'), available), null)
  })

  it('normalizes skill types', () => {
    assert.equal(normalizeSkillType('Técnica'), 'tecnica')
    assert.equal(normalizeSkillType('Flujo de trabajo'), 'flujo')
    assert.equal(normalizeSkillType('nonsense'), 'concepto')
  })

  it('gives a stable tint from the palette', () => {
    assert.equal(artTint('blender'), artTint('blender'))
    assert.ok(ART_TINTS.includes(artTint('watercolor')))
  })

  it('lists every slot and marks the delivered ones', () => {
    const buckets = buildToolkitBuckets({ courses })
    const slots = artSlots(buckets, new Set(['programs/blender.png']))
    const blender = slots.find((s) => s.path === 'programs/blender.webp')
    assert.equal(blender.done, true)
    assert.equal(blender.width, 1200)
    assert.equal(slots.filter((s) => s.group === 'types').length, 6)
  })
})

describe('effect text', () => {
  it('splits keywords and numbers', () => {
    assert.deepEqual(effectSegments('Your **Casts** move 50% faster for 2 s.'), [
      { text: 'Your ', kind: 'plain' },
      { text: 'Casts', kind: 'kw' },
      { text: ' move ', kind: 'plain' },
      { text: '50%', kind: 'num' },
      { text: ' faster for ', kind: 'plain' },
      { text: '2 s', kind: 'num' },
      { text: '.', kind: 'plain' }
    ])
    assert.equal(effectPlain('Your **Casts** move.'), 'Your Casts move.')
  })

  it('finds a program card back before the shared one', () => {
    assert.deepEqual(cardBackPaths('blender').slice(0, 1), ['backs/blender.webp'])
    assert.equal(cardBackPaths('').includes('ui/card-back.webp'), true)
  })
})

describe('Fundamentos by topic', () => {
  it('puts general skills in a binder per topic, not in their program', () => {
    const skills = [
      { id: 'a', name: 'Bevel', program: 'Blender', evidence: [{ kind: 'note', id: 'n1' }] },
      {
        id: 'b',
        name: 'Good Timing',
        program: 'Animación',
        scope: 'topic',
        origin: 'Blender',
        evidence: [
          { kind: 'note', id: 'n2' },
          { kind: 'card', id: 'c1' }
        ]
      }
    ]
    const result = buildToolkitBuckets({ courses, notes, decks, cierres: [], skills })
    const blender = result.programs.find((b) => b.key === 'blender')
    assert.deepEqual(
      blender.skills.map((s) => s.id),
      ['a']
    )
    assert.equal(result.topics.length, 1)
    const topic = result.topics[0]
    assert.equal(topic.kind, 'topic')
    assert.equal(topic.name, 'Animación')
    assert.deepEqual(topic.origins, ['Blender'])
    assert.equal(topic.noteCount, 1)
    assert.equal(topic.cardCount, 1)
    assert.equal(result.totals.skills, 2)
    assert.equal(skillHome(skills[1]), 'topic:animacion')
    assert.equal(skillHome(skills[0]), 'blender')
  })
})
