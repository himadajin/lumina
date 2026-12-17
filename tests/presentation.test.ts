import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, ShaderMaterial, Vector3 } from 'three'
import { cutGeometry, poseMatrix } from '../src/art/gems'
import { WallBatch } from '../src/art/mine'
import { Resolution } from '../src/art/resolution'
import { note, Score } from '../src/audio/score'
import { Sheet } from '../src/game/field'
import { tip, type Cut } from '../src/game/space'

test('all eight cuts use closed triangular surfaces and include facet edges', () => {
  const cuts: Cut[] = ['prism', 'point', 'cube', 'rhomboid', 'flake', 'leaf', 'shard', 'gem']
  for (const far of [false, true])
    for (const cut of cuts) {
      const g = cutGeometry(cut, far)
      const coords = g.getAttribute('position')
      assert.equal(coords.count, g.getAttribute('edge').count)
      assert.equal(coords.count % 3, 0)
      const edges = new Map<string, number>()
      for (let i = 0; i < coords.count; i += 3) {
        const t = [i, i + 1, i + 2].map((idx) => new Vector3().fromBufferAttribute(coords, idx))
        const [a, b, c] = t
        assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).lengthSq() > 1e-12, cut)
        for (let j = 0; j < 3; j++) {
          const key = [t[j], t[(j + 1) % 3]]
            .map((v) => v.toArray().join(','))
            .sort()
            .join('|')
          edges.set(key, (edges.get(key) ?? 0) + 1)
        }
      }
      assert.ok(
        [...edges.values()].every((n) => n === 2),
        cut + ' has an open seam',
      )
      g.dispose()
    }
})

test('the GPU instance transform and the independent hit-test axis agree in 3D', () => {
  const wall = new Sheet(753, 79)
  const matrix = new Matrix4()
  for (const c of wall.nodes) {
    poseMatrix(c, matrix)
    const end = tip(c)
    assert.ok(new Vector3(0, 1, 0).applyMatrix4(matrix).distanceTo(new Vector3(end.x, end.y, end.z)) < 1e-6)
  }
})

test('resolution reacts to sustained load, ignores stalls, respects a floor and recovers slowly', () => {
  const r = new Resolution()
  for (let i = 0; i < 150; i++) r.observe(i === 74 ? 0.19 : 1 / 60, false)
  assert.equal(r.scale, 1)
  for (let i = 0; i < 45; i++) r.observe(1 / 32, false)
  assert.equal(r.scale, 1)
  for (let i = 0; i < 780; i++) r.observe(1 / 32, false)
  assert.equal(r.scale, 0.64)
  for (let i = 0; i < 600; i++) r.observe(1 / 60, false)
  assert.equal(r.scale, 0.64)
  for (let i = 0; i < 6600; i++) r.observe(1 / 60, false)
  assert.equal(r.scale, 1)
  r.reset()
  for (let i = 0; i < 400; i++) r.observe(1 / 30, true)
  assert.equal(r.scale, 1)
  for (let i = 0; i < 90; i++) r.observe(1 / 20, true)
  assert.ok(r.scale < 1)
})

test('the pentatonic scale repeats over octaves and produces a denser score during the tide', () => {
  for (let n = -7; n < 10; n++) {
    assert.ok(note(50, n + 1) > note(50, n))
    assert.ok(Math.abs(note(50, n + 5) - 2 * note(50, n)) < 1e-8)
  }
  const play = (intense: boolean) => {
    const notes: number[] = []
    const pads: number[] = []
    const score = new Score({ key: (hz) => notes.push(hz), pad: (hz) => pads.push(hz) })
    for (let frame = 0; frame < 1200; frame++) score.tick(frame / 60, 1, intense ? 'tide' : undefined)
    const before = notes.length
    score.tick(500, 2)
    assert.ok(notes.length - before < 5, 'skip elapsed beats after a tab resumes')
    assert.ok(pads.length >= 10)
    return notes.length
  }
  const calm = play(false)
  assert.ok(calm > 3 && play(true) > calm * 2)
})

test('removed gems leave no holes in the instance buffer and hidden geode crystals can return', () => {
  const nodes = new Sheet(12265, 2).nodes
  const m = new ShaderMaterial()
  const pool = new WallBatch('prism', 4, m, true)
  const [a, b, c, d] = nodes.slice(0, 4).map((n, i) => pool.attach(n, i !== 2))
  assert.equal(pool.mesh.count, 3)
  const target = new Matrix4()
  pool.mesh.getMatrixAt(d.index, target)
  pool.hide(a)
  assert.equal(pool.mesh.count, 2)
  assert.equal(d.index, 0)
  const copy = new Matrix4()
  pool.mesh.getMatrixAt(0, copy)
  assert.ok(target.equals(copy))
  assert.equal(pool.traits.getX(0), nodes[3].tone)
  pool.hide(a)
  pool.show(c)
  assert.equal(pool.mesh.count, 3)
  assert.equal(c.index, 2)
  pool.hide(b)
  assert.equal(c.index, 1)
  const before = pool.mesh.geometry.getAttribute('position').count
  pool.refine()
  assert.ok(pool.mesh.geometry.getAttribute('position').count > before)
  assert.equal(pool.mesh.count, 2)
  assert.equal(pool.mesh.geometry.getAttribute('trait'), pool.traits)
  pool.mesh.geometry.dispose()
  pool.mesh.dispose()
  m.dispose()
})
