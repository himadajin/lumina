import { Run, STEP } from '../src/game/run'
import { emptyProfile } from '../src/game/profile'
import { Random } from '../src/game/math'
import type { Skill } from '../src/game/abilities'
import { biomes } from '../src/game/content'
import { alive, type Target } from '../src/game/targets'

const builds: Record<string, Skill[]> = {
  optics: ['double', 'spectrum', 'reflect', 'haste', 'area', 'power', 'through', 'refract'],
  chain: ['blast', 'cascade', 'resonance', 'halo', 'power', 'shard', 'through', 'spectrum'],
  idle: ['sprite', 'flock', 'rain', 'sun', 'moon', 'nova', 'gravity', 'power', 'haste'],
  wealth: ['harvest', 'echo', 'luck', 'magnet', 'power', 'haste', 'focus', 'through'],
  random: [],
}

export function simulate(route: string, seed: number, verbose: boolean) {
  const prefer = builds[route] ?? []
  const rng = new Random(seed + 3244)
  let frames = 0,
    prompts = 0,
    peak = 0,
    stages = 0
  const upgrades: number[] = []
  const totals: Record<string, number> = {}
  const run = new Run(seed, emptyProfile(), {
    event: (id) => {
      totals[id] = (totals[id] || 0) + 1
    },
    zone: (zone) => {
      if (verbose) console.log(biomes[zone].name, Math.round(run.time), run.level, run.broken, run.light)
    },
    level: () => upgrades.push(Math.round(run.time)),
  })
  let target: Target | undefined
  let next = 0
  const report = () => ({
    route,
    seed,
    seconds: Math.round(frames * STEP),
    withMenus: Math.round(frames * STEP + prompts * 4.5),
    cleared: run.won,
    lv: run.level,
    depth: run.depth,
    broken: run.broken,
    light: run.light,
    peak,
    stages,
  })
  while (!run.won && frames < 60 * 2700) {
    if (run.offer.length) {
      const key = prefer.find((k) => run.offer.includes(k)) ?? rng.pick(run.offer)
      run.choose(key)
      prompts++
      target = undefined
    }
    const { front } = run
    if (run.time >= next || !target || !alive(target) || target.sheet !== front) {
      const special = front.special
      if (special?.hp && !front.locked) target = run.targets.get(front, special.id)
      else target = run.targets.auto(rng.next(), front)
      if ((target && !front.locked && target.node.relic) || (target && !target.node.relic)) {
        run.aim.x = Math.max(-9.2, Math.min(9.2, target.x))
        run.aim.y = Math.max(-5.1, Math.min(5.1, target.y))
      }
      next = run.time + rng.range(0.22, 0.72)
    }
    run.held = frames % 224 < 195
    run.tick()
    peak = Math.max(peak, run.combat.queue.heap.length)
    stages = Math.max(stages, front.layer + 1)
    frames++
  }
  if (verbose) console.log({ upgrades, totals, build: run.build })
  return report()
}
const args = process.argv.slice(2)
const routes = args.length ? [args[0]] : Object.keys(builds)
for (const route of routes) console.log(simulate(route, Number(args[1]) || 123485, args.length > 0))
