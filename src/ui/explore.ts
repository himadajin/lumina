import { abilities, evolutions, type Family } from '../game/abilities'
import { biomes, events, relics } from '../game/content'
import { clamp } from '../game/math'
import { DEPTH, type Run } from '../game/run'
import { icon, sigil } from './icons'

const fmt = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 0 })
export const number = (n: number) => fmt.format(n)
export function duration(seconds: number) {
  const m = Math.floor(seconds / 60)
  return m + '分' + String(Math.floor(seconds % 60)).padStart(2, '0') + '秒'
}
export const families: Record<Family, string> = {
  光源: '#ffdf98',
  光学: '#90deff',
  崩壊: '#ffabbd',
  精霊: '#bdaaff',
  採光: '#88f1cd',
}

export function offerScreen(r: Run) {
  return `<section class="veil offer" aria-label="強化選択">
    <header class="panel-title"><p class="overline">Lv. ${r.level}</p><h2>光をひとつ選ぶ</h2></header>
    <div class="cards">${r.offer
      .map((key, i) => {
        const a = abilities[key]
        const level = r.build[key] || 0
        const evo = level
          ? []
          : evolutions.filter((e) => e.keys.includes(key) && e.keys.every((k) => k === key || r.build[k]))
        const related =
          !level && evolutions.find((e) => e.keys.includes(key) && e.keys.some((k) => r.build[k]))
        return `<button class="skill" style="--tone:${families[a.family]}" data-skill="${key}">
        ${sigil(key)}
        <span class="skill-text">
          <span class="skill-meta">${a.family}<span>Lv. ${level} → ${level + 1}</span></span>
          <strong>${a.name}</strong>
          <span class="desc">${a.desc(level + 1)}</span>
          ${evo.length ? `<span class="resonate">進化　${evo.map((e) => e.name).join('・')}</span>` : related ? `<span class="resonate">共鳴　${abilities[related.keys.find((k) => r.build[k])!].name}</span>` : ''}
        </span>
        <kbd>${i + 1}</kbd>
      </button>`
      })
      .join('')}</div></section>`
}
export function victory(r: Run) {
  return `<section class="veil end">
    <div class="victory">
      <div class="sunset">${sigil('nova')}</div>
      <h2>星海の、その先へ</h2>
      <p class="byline">最深部 ${number(DEPTH)} m に光が戻りました。</p>
      <dl class="results">${[
        ['解放した光', number(r.light)],
        ['砕いた結晶', number(r.broken)],
        ['最大連鎖', number(r.record)],
        ['探索時間', duration(r.time)],
        ['地上に届けた光の種', number(r.banked)],
      ]
        .map(([key, val]) => `<div><dt>${key}</dt><dd>${val}</dd></div>`)
        .join('')}</dl>
      <div class="actions"><button class="primary" data-action="endless">無限に掘り進む</button>
      <button class="secondary" data-action="home">地上へ帰る</button></div>
    </div>
  </section>`
}

export class HUD {
  readonly el = document.createElement('section')
  private cache: Record<string, HTMLElement> = {}
  private amount = 0
  private old = -1
  private lastZone = -1
  private eventKey = ''
  private showUntil = 0
  private statsAt = 0
  private instruction = matchMedia('(pointer: coarse)').matches
    ? '結晶を指でなぞって光を放つ'
    : '長押ししながら結晶をなぞる'
  constructor() {
    this.el.className = 'hud'
    this.el.innerHTML = `
    <div class="light-readout">${icon('light')}<span id="amount">0</span></div>
    <div class="depth"><span id="biome"></span><b id="metres"></b></div>
    <div id="chain" class="chain"></div>
    <button data-action="pause" class="round pause" aria-label="一時停止・設定">${icon('settings')}</button>
    <div class="xp"><span id="level"></span><div class="bar"><i id="xp"></i></div></div>
    <div class="hint" id="hint"></div>
    <div class="phenomenon" id="phenomenon"><span id="event"></span><div class="bar"><i id="clock"></i></div></div>
    <div class="notice" id="note" role="status"><strong></strong><span></span></div>
    <div class="telemetry" id="stats"></div>`
    for (const e of this.el.querySelectorAll<HTMLElement>('[id]')) this.cache[e.id] = e
  }
  reset() {
    this.cache.note.classList.remove('show')
    this.showUntil = 0
    this.amount = 0
    this.old = -1
  }
  private put(key: string, text: string) {
    if (this.cache[key].textContent !== text) this.cache[key].textContent = text
  }
  notice(title: string, small = '') {
    const el = this.cache.note
    el.children[0].textContent = title
    el.children[1].textContent = small
    el.classList.remove('show')
    void el.offsetWidth
    el.classList.add('show')
    this.showUntil = performance.now() + 3200
  }
  update(r: Run, dt: number, fps: number) {
    const { cache: c } = this
    this.amount += (r.light - this.amount) * (1 - Math.exp(-dt * 21))
    if (Math.abs(r.light - this.amount) < 1 || this.old < 0) this.amount = r.light
    this.old = r.light
    this.put('amount', number(Math.floor(this.amount)))
    if (r.zone !== this.lastZone) {
      this.el.style.setProperty('--ice', biomes[r.zone].hue)
      this.put('biome', biomes[r.zone].name)
      this.lastZone = r.zone
    }
    this.put('metres', number(r.depth) + ' m')
    this.put('level', 'Lv. ' + r.level)
    c.xp.style.transform = 'scaleX(' + clamp(r.xp / r.needed) + ')'
    const special = r.front.special
    const tutorial = r.front.layer === 0 && r.level === 1 && r.broken === 0 && r.time < 8
    const reminder =
      special?.hp &&
      special.relic &&
      performance.now() > this.showUntil &&
      (r.front.locked || r.progress > 0.8)
        ? r.front.locked
          ? '周囲を砕いて封を解く　' + Math.floor(r.front.exposure * 100) + '%'
          : '中央の' + (special.relic === 'geode' ? '外殻' : relics[special.relic]) + 'を砕く'
        : ''
    c.hint.hidden = !tutorial && !reminder
    if (!c.hint.hidden) this.put('hint', reminder || this.instruction)
    c.chain.hidden = r.chain < 30 || r.time - r.lastBreak > 0.98
    if (!c.chain.hidden) this.put('chain', number(r.chain) + ' 連鎖')
    if (performance.now() > this.showUntil) c.note.classList.remove('show')
    const key = r.active?.id || ''
    if (key !== this.eventKey) {
      this.eventKey = key
      this.put('event', key ? events[key].name : '')
    }
    c.phenomenon.hidden = !key || this.showUntil > performance.now()
    if (key) c.clock.style.transform = 'scaleX(' + clamp(1 - r.cycle.elapsed / events[key].duration) + ')'
    c.stats.hidden = !r.profile.options.stats
    if (!c.stats.hidden && performance.now() >= this.statsAt) {
      this.statsAt = performance.now() + 365
      this.put(
        'stats',
        `${Math.round(fps)} fps　${duration(r.time)}\n破壊 ${number(r.broken)}　最大連鎖 ${number(r.record)}\n威力 ×${r.stats.power.toFixed(2)}　毎秒 ${(1 / r.stats.interval).toFixed(1)} 回\n次の強化まで ${number(Math.max(0, r.needed - r.xp))} 光`,
      )
    }
  }
}
