import type { App } from './app'
import { Run } from './game/run'
import { abilities, choices, skillIds, stats, type Build } from './game/abilities'
import { events, relics, totalLayers, zoneStart, type EventId, type Relic } from './game/content'
import { clamp } from './game/math'
import { FOV } from './game/space'
import { growthSteps } from './game/profile'

const presets: Record<string, Build> = {
  start: {},
  mid: { area: 2, power: 2, sprite: 1, flock: 1, blast: 1, reflect: 1, double: 1, spectrum: 1, haste: 1 },
  optics: { double: 3, reflect: 3, spectrum: 3, refract: 2, through: 2, power: 3, haste: 2 },
  blast: { blast: 3, cascade: 2, resonance: 3, halo: 2, shard: 2, power: 3 },
  idle: { sprite: 4, flock: 3, rain: 3, moon: 3, sun: 3, nova: 1, power: 3 },
  late: {
    sprite: 3,
    flock: 3,
    rain: 3,
    area: 3,
    blast: 2,
    cascade: 2,
    resonance: 3,
    power: 5,
    spectrum: 2,
    reflect: 1,
    double: 2,
    shard: 2,
    through: 2,
    moon: 2,
    sun: 2,
    gravity: 1,
    nova: 1,
  },
}

export interface Scenario {
  seed?: number
  density?: number
  zone?: number
  layer?: number
  level?: number
  build?: Build | string
  event?: EventId
  relic?: Relic
  zoom?: number
  offer?: boolean
  final?: boolean
}

export function installDebug(app: App) {
  const params = new URLSearchParams(location.search)
  const scenario = (p: Scenario = {}) => {
    const layer = p.final
      ? totalLayers - 1
      : Math.floor(Math.max(0, p.layer ?? zoneStart(clamp(p.zone || 0, 0, 5))))
    const seed = (p.seed ?? 12265) >>> 0
    app.hud.reset()
    const r = new Run(seed, app.profile, app.gameSignals, undefined, layer, p.relic, p.density)
    const preset = typeof p.build === 'string' ? presets[p.build] : p.build
    const build: Build = {}
    for (const key of skillIds)
      if (preset?.[key]) build[key] = Math.floor(clamp(preset[key]!, 1, abilities[key].max))
    r.build = build
    r.level = Math.floor(clamp(p.level ?? 1 + Object.values(build).reduce((n, x) => n + x, 0), 1, 95))
    r.stats = stats(r.build, r.level, app.profile.gifts.power)
    if (p.offer) r.offer = choices(r.build, r.level, r.rng)
    app.view.camera.zoom = clamp(p.zoom || 1, 0.75, 4)
    app.view.camera.fov = FOV
    app.view.camera.updateProjectionMatrix()
    app.run = r
    app.view.play(r)
    app.resume()
    if (p.event && Object.hasOwn(events, p.event)) r.cycle.begin(p.event)
    app.save()
    return {
      seed,
      level: r.level,
      layer,
      zone: r.zone,
      crystals: r.sheets.reduce((v, s) => v + s.nodes.reduce((t, c) => t + c.buds.length + 1, 0), 0),
    }
  }
  const state = () => {
    const r = app.run
    return {
      mode: app.mode,
      seed: r?.seed,
      zone: r?.zone,
      layer: r?.front.layer,
      time: r?.time,
      level: r?.level,
      depth: r?.depth,
      offer: r?.offer,
      build: r?.build,
      broken: r?.broken,
      chain: r?.chain,
      light: r?.light,
      pending: r?.loot.pending,
      motes: r?.loot.motes.length,
      event: r?.active?.id,
      queue: r?.combat.queue.heap.length,
      fps: app.fps,
      held: r?.held,
      volume: app.audio.mixer?.ctx.state,
      geometries: app.view.renderer.info.memory.geometries,
      textures: app.view.renderer.info.memory.textures,
      programs: app.view.renderer.info.programs?.length,
      renderScale: app.view.resolution.scale,
    }
  }
  const tools = {
    scenario,
    state,
    event: (id: EventId) => app.run?.cycle.begin(id),
    offer: () => {
      const r = app.run
      if (!r) return
      r.offer = choices(r.build, r.level, r.rng)
      app.resume()
    },
    surface: (level = growthSteps.length - 1) => {
      const stage = Number.isFinite(level) ? clamp(Math.round(level), 0, growthSteps.length - 1) : 0
      app.profile.lifetime = growthSteps[stage]
      app.profile.shards = 100
      app.title()
      app.panel('surface')
    },
    core: () => {
      const r = app.run
      if (!r || r.front.special?.relic !== 'heart') return
      r.front.unlock()
      const t = r.targets.get(r.front, r.front.special.id)!
      r.damage(t, Math.max(0, t.node.hp - 2), 'hand', r.aim, 0)
    },
  }
  Object.assign(window, { LUMINA: tools, lumina: app })
  if (params.get('debug') === 'surface') {
    tools.surface(params.has('stage') ? Number(params.get('stage')) : undefined)
  }
  if (params.get('debug') === 'play') {
    const p: Scenario = {}
    for (const k of ['zone', 'layer', 'seed', 'level', 'zoom', 'density'] as const)
      if (params.has(k) && Number.isFinite(Number(params.get(k)))) p[k] = Number(params.get(k))
    if (params.has('build')) p.build = params.get('build')!
    if (params.has('skills')) {
      p.build = Object.fromEntries(
        params
          .get('skills')!
          .split(',')
          .map((s) => {
            const [key, rank] = s.split(':')
            return [key, Number(rank || 1)]
          }),
      )
    }
    if (params.has('event')) p.event = params.get('event') as EventId
    if (params.has('relic') && Object.hasOwn(relics, params.get('relic')!))
      p.relic = params.get('relic') as Relic
    p.offer = params.has('offer')
    p.final = params.has('final')
    scenario(p)
  }
}
