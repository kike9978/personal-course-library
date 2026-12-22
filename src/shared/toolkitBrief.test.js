import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildToolkitBuckets } from './toolkit.js'
import {
  cardProof,
  clipEffect,
  looksLikeToolkitReply,
  normalizeSkillInput,
  parseToolkitBrief,
  planToolkitBrief,
  rowPlacement,
  termInText,
  skillKey
} from './toolkitBrief.js'

const courses = [
  { path: 'Donut', title: 'Donut', programs: ['Blender'], media: [] },
  { path: 'Comp', title: 'Comp', programs: ['After Effects'], media: [] }
]
const notes = [
  {
    id: 'n1',
    title: 'Bevel',
    body: 'Use weighted normals after a bevel',
    coursePath: 'Donut',
    anchors: [{ coursePath: 'Donut' }]
  },
  {
    id: 'n2',
    body: 'Wiggle loop with an expression',
    coursePath: 'Comp',
    anchors: [{ coursePath: 'Comp' }]
  }
]
const decks = [
  {
    id: 'd1',
    cards: [
      {
        id: 'c1',
        type: 'basic',
        front: 'Shortcut for loop cut?',
        back: 'Ctrl+R',
        coursePath: 'Donut',
        known: true
      },
      {
        id: 'c2',
        type: 'cloze',
        front: 'Use {{c1::wiggle}} for noise',
        back: '',
        coursePath: 'Comp'
      }
    ]
  }
]
const cierres = [{ id: 'k1', coursePath: 'Donut', title: 'Donut render', learned: 'Lighting' }]
const loose = [{ id: 'n9', body: 'A loose idea about color', anchors: [{ sourceId: 's1' }] }]

const buckets = buildToolkitBuckets({ courses, notes, decks, cierres })
const chosen = buckets.programs

function reply(skills) {
  return JSON.stringify({ brief: 'habilidades', skills })
}

describe('planToolkitBrief', () => {
  const plan = planToolkitBrief({ buckets: chosen, unassigned: loose })

  it('numbers notes, cards and cierres once', () => {
    assert.deepEqual([...plan.refs.keys()].sort(), ['C1', 'C2', 'K1', 'N1', 'N2', 'N3'])
    assert.equal(plan.refs.get('K1').id, 'k1')
  })

  it('writes one part with every program and the loose notes', () => {
    assert.equal(plan.parts.length, 1)
    const text = plan.parts[0]
    assert.match(text, /## Blender \(program\)/)
    assert.match(text, /## After Effects \(program\)/)
    assert.match(text, /card \(known\) \| Shortcut for loop cut\? — Ctrl\+R/)
    assert.match(text, /Use wiggle for noise/)
    assert.match(text, /## Notes with no program/)
    assert.match(text, /"brief": "habilidades"/)
  })

  it('splits programs into parts under the budget, refs stay global', () => {
    const split = planToolkitBrief({ buckets: chosen, budget: 10 })
    assert.equal(split.parts.length, 2)
    assert.match(split.parts[0], /part 1 of 2/)
    assert.equal(split.refs.size, 5)
  })

  it('lists saved skills so the reply extends them', () => {
    const withSaved = planToolkitBrief({
      buckets: chosen,
      skills: [{ id: 's1', program: 'Blender', name: 'Weighted normals', evidence: [] }]
    })
    assert.match(withSaved.parts[0], /Cards already saved.*Weighted normals/)
  })
})

describe('parseToolkitBrief', () => {
  const plan = planToolkitBrief({ buckets: chosen, unassigned: loose })
  const refFor = (kind, id) => [...plan.refs].find(([, v]) => v.kind === kind && v.id === id)[0]
  const N1 = refFor('note', 'n1')
  const C1 = refFor('card', 'c1')
  const N2 = refFor('note', 'n2')

  it('recognizes its own replies', () => {
    assert.equal(looksLikeToolkitReply(reply([])), true)
    assert.equal(looksLikeToolkitReply('{"brief":"fuentes"}'), false)
  })

  it('reads new skills with evidence', () => {
    const result = parseToolkitBrief(
      reply([
        {
          program: 'Blender',
          skill: 'Weighted normals',
          summary: 'Clean bevels',
          type: 'Técnica',
          evidence: [N1, C1]
        },
        {
          program: 'after effects',
          skill: 'Wiggle loop',
          type: 'effect',
          evidence: [N2.toLowerCase()]
        }
      ]),
      plan
    )
    assert.equal(result.ok, true)
    assert.equal(result.rows.length, 2)
    assert.deepEqual(result.rows[0].evidence, [
      { kind: 'note', id: 'n1' },
      { kind: 'card', id: 'c1' }
    ])
    assert.equal(result.rows[0].type, 'tecnica')
    assert.equal(result.rows[1].program, 'After Effects')
    assert.equal(result.rows[1].type, 'efecto')
  })

  it('skips rows with no valid evidence, unknown programs and the example', () => {
    const result = parseToolkitBrief(
      reply([
        { program: 'Blender', skill: 'Made up', evidence: ['N99'] },
        { program: 'Maya', skill: 'Rigging', evidence: [N1] },
        { program: 'Blender', skill: 'Card Name', evidence: [N1] }
      ]),
      plan
    )
    assert.equal(result.ok, false)
    assert.equal(result.skips.length, 2)
  })

  it('merges same-name rows and extends saved skills with new refs only', () => {
    const skills = [
      {
        id: 's1',
        program: 'Blender',
        name: 'Weighted normals',
        evidence: [{ kind: 'note', id: 'n1' }]
      }
    ]
    const result = parseToolkitBrief(
      reply([
        {
          program: 'Blender',
          skill: 'Something else',
          extends: 'weighted normals',
          evidence: [N1, C1]
        },
        { program: 'Blender', skill: 'Weighted Normals', evidence: [N1] },
        { program: 'After Effects', skill: 'Wiggle', evidence: [N2] },
        { program: 'After Effects', skill: 'wiggle', evidence: [C1] }
      ]),
      plan,
      { skills }
    )
    assert.equal(result.ok, true)
    const merge = result.rows.find((row) => row.action === 'merge')
    assert.equal(merge.targetId, 's1')
    assert.deepEqual(merge.evidence, [{ kind: 'card', id: 'c1' }])
    const wiggle = result.rows.find((row) => row.name === 'Wiggle')
    assert.equal(wiggle.evidence.length, 2)
    assert.equal(result.rows.length, 2)
  })

  it('does not bring back dismissed skills', () => {
    const result = parseToolkitBrief(
      reply([{ program: 'Blender', skill: 'Weighted normals', evidence: [N1] }]),
      plan,
      { dismissed: [{ program: 'blender', key: skillKey('Weighted normals') }] }
    )
    assert.equal(result.ok, false)
    assert.match(result.skips[0], /descartaste/)
  })

  it('still reads replies to briefs from before the rename', () => {
    const old = JSON.stringify({
      brief: 'herramientas',
      skills: [
        { program: 'Blender', skill: 'Old Mark', evidence: [...plan.refs.keys()].slice(0, 1) }
      ]
    })
    assert.equal(parseToolkitBrief(old, plan).ok, true)
  })

  it('fails cleanly on bad text', () => {
    assert.equal(parseToolkitBrief('nope', plan).ok, false)
    assert.equal(parseToolkitBrief('{"brief":"fuentes"}', plan).ok, false)
  })
})

describe('card voice', () => {
  const skills = [
    {
      id: 's1',
      program: 'Blender',
      name: 'Weighted normals',
      summary: 'old text',
      evidence: [{ kind: 'note', id: 'n1' }]
    }
  ]

  it('asks for card names, effect text and keywords', () => {
    const plan = planToolkitBrief({ buckets: chosen })
    assert.match(plan.parts[0], /card name/)
    assert.match(plan.parts[0], /\*\*double asterisks\*\*/)
    assert.match(plan.parts[0], /"keywords"/)
  })

  it('rewrite mode lists saved cards with their refs and reads rewrites', () => {
    const plan = planToolkitBrief({ buckets: chosen, skills, rewrite: true })
    assert.equal(plan.rewrite, true)
    const ref = [...plan.refs].find(([, v]) => v.kind === 'note' && v.id === 'n1')[0]
    assert.ok(plan.parts[0].includes(`- "Weighted normals" | - | old text | ${ref}`))
    assert.match(plan.parts[0], /Rewrite mode/)
    const result = parseToolkitBrief(
      reply([
        {
          program: 'Blender',
          skill: 'Clean Bevel',
          summary: 'Your **bevels** stay smooth.',
          keywords: [
            { term: 'Bevel', definition: 'Rounds an edge.' },
            { term: '**bevel**', definition: 'dup' },
            { term: 'No def' }
          ],
          extends: 'Weighted normals',
          evidence: [ref]
        }
      ]),
      plan,
      { skills }
    )
    assert.equal(result.ok, true)
    const row = result.rows[0]
    assert.equal(row.action, 'rewrite')
    assert.equal(row.targetId, 's1')
    assert.equal(row.name, 'Clean Bevel')
    assert.deepEqual(row.keywords, [{ term: 'Bevel', definition: 'Rounds an edge.' }])
    assert.deepEqual(row.evidence, [])
  })

  it('a rewrite needs no new evidence', () => {
    const plan = planToolkitBrief({ buckets: chosen, skills, rewrite: true })
    const result = parseToolkitBrief(
      reply([{ program: 'Blender', skill: 'Clean Bevel', extends: 'Weighted normals' }]),
      plan,
      { skills }
    )
    assert.equal(result.rows[0].action, 'rewrite')
    assert.deepEqual(result.rows[0].evidence, [])
  })

  it('outside rewrite mode, extends still only merges evidence', () => {
    const plan = planToolkitBrief({ buckets: chosen, skills })
    const result = parseToolkitBrief(
      reply([
        { program: 'Blender', skill: 'X', extends: 'Weighted normals', evidence: ['N1', 'C1'] }
      ]),
      plan,
      { skills }
    )
    assert.equal(result.rows[0].action, 'merge')
  })
})

describe('proof against terse notes', () => {
  it('finds a feature name alone, ignoring case, accents and plurals', () => {
    assert.equal(termInText('Repeater', 'add a repeater to the shape'), true)
    assert.equal(termInText('Shape Layer Controller', 'use shape layers as controllers'), true)
    assert.equal(termInText('Línea de tiempo', 'la linea de tiempo se ve mejor'), true)
    assert.equal(termInText('Light Table', 'timing and spacing charts'), false)
  })

  it('a card is proven by its anchor, a glossary term or the program name', () => {
    const texts = ['Repeater copies the shapes above it']
    assert.equal(cardProof({ anchor: 'Repeater', program: 'After Effects' }, texts), 'found')
    assert.equal(
      cardProof({ anchor: 'X', keywords: [{ term: 'shapes' }], program: 'After Effects' }, texts),
      'found'
    )
    assert.equal(cardProof({ anchor: 'Light Table', program: 'TVPaint' }, texts), 'missing')
  })
})

describe('program or general', () => {
  const ref = (plan, id) => [...plan.refs].find(([, v]) => v.id === id)[0]

  it('reads anchors, flags unproven cards without dropping them, and routes general ones', () => {
    const plan = planToolkitBrief({ buckets: chosen })
    assert.match(plan.parts[0], /"anchor"/)
    assert.match(plan.parts[0], /search the web/)
    const n1 = ref(plan, 'n1')
    const result = parseToolkitBrief(
      reply([
        { program: 'Blender', skill: 'Proven', anchor: 'Bevel', evidence: [n1] },
        { program: 'Blender', skill: 'Unproven', anchor: 'Light Table', evidence: [n1] },
        {
          program: 'Blender',
          skill: 'Good Timing',
          anchor: null,
          topic: 'Animación',
          evidence: [n1]
        }
      ]),
      plan
    )
    const [proven, unproven, general] = result.rows
    assert.equal(proven.scope, 'program')
    assert.equal(unproven.proof, 'missing')
    assert.equal(unproven.action, 'new')
    assert.equal(general.scope, 'topic')
    assert.equal(general.topic, 'Animación')
    assert.equal(general.origin, 'Blender')
    assert.equal(general.proof, null)
    assert.deepEqual(rowPlacement(general), {
      scope: 'topic',
      program: 'Animación',
      origin: 'Blender',
      anchor: ''
    })
    assert.deepEqual(rowPlacement({ ...general, scope: 'program', anchor: 'X' }), {
      scope: 'program',
      program: 'Blender',
      origin: '',
      anchor: 'X'
    })
  })
})

describe('clipEffect', () => {
  it('keeps an effect whole when its plain text fits, markup not counted', () => {
    const text = `You can pack **shapes** into one **shape layer** and ${'x'.repeat(100)} keep it tidy.`
    assert.equal(clipEffect(text, 160), text)
  })

  it('cuts after a full sentence, else at a word, and closes no stray **', () => {
    assert.equal(
      clipEffect('Your **wiggle** loops. Then something very long goes on and on and on.', 30),
      'Your **wiggle** loops.'
    )
    const cut = clipEffect('You drive **many shapes from one controller** at once', 20)
    assert.equal(cut, 'You drive many…')
    assert.equal((cut.match(/\*\*/g) || []).length % 2, 0)
  })
})

describe('normalizeSkillInput', () => {
  it('needs a name, a program and evidence', () => {
    assert.throws(() =>
      normalizeSkillInput({ program: 'Blender', evidence: [{ kind: 'note', id: 'n1' }] })
    )
    assert.throws(() => normalizeSkillInput({ name: 'X', program: 'Blender', evidence: [] }))
    const skill = normalizeSkillInput({
      name: '  Bevel  ',
      program: 'Blender',
      type: 'atajo',
      evidence: [
        { kind: 'note', id: 'n1' },
        { kind: 'note', id: 'n1' },
        { kind: 'bad', id: 'x' }
      ]
    })
    assert.equal(skill.name, 'Bevel')
    assert.equal(skill.evidence.length, 1)
  })

  it('keeps existing fields on a partial patch', () => {
    const existing = {
      name: 'A',
      program: 'Blender',
      summary: 's',
      type: 'atajo',
      evidence: [{ kind: 'card', id: 'c1' }]
    }
    const next = normalizeSkillInput({ summary: 'new' }, existing)
    assert.equal(next.name, 'A')
    assert.equal(next.summary, 'new')
    assert.deepEqual(next.evidence, existing.evidence)
  })
})
