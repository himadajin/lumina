import { abilities, evolutions, type Skill } from '../game/abilities'
import { biomes, crystals } from '../game/content'
import {
  blessings,
  giftCost,
  growthLevel,
  growthSteps,
  landscapes,
  type Blessing,
  type Options,
  type Profile,
} from '../game/profile'
import type { Run } from '../game/run'
import { duration, number, families } from './explore'
import { icon, sigil } from './icons'

const tabs = { config: '設定', log: '記録', book: '結晶図鑑', surface: '地上' }
export type Tab = keyof typeof tabs

export function menu(tab: Tab, profile: Profile, run?: Run) {
  const playing = !!run
  const view =
    tab === 'config'
      ? config(profile.options)
      : tab === 'log'
        ? records(profile, run)
        : tab === 'book'
          ? collection(profile)
          : surface(profile, playing)
  return `<section class="veil menu-panel ${tab === 'surface' ? 'surface' : ''}" aria-label="${playing ? '一時停止' : 'メニュー'}">
    <div class="pane">
      <header><h2>${playing ? '一時停止' : 'LUMINA'}</h2>
        <button class="round" data-action="close" aria-label="閉じる">${icon('close')}</button>
      </header>
      <nav class="tabs">${(Object.keys(tabs) as Tab[]).map((id) => `<button data-tab="${id}" aria-pressed="${tab === id}">${tabs[id]}</button>`).join('')}</nav>
      <div class="pane-body">${view}</div>
      <footer class="actions">${playing ? `<button class="secondary" data-action="end">探索を終える</button><button class="secondary" data-action="save">保存してタイトルへ</button>` : ''}
        <button class="primary" data-action="close">${playing ? '探索を続ける' : 'タイトルへ戻る'}</button>
      </footer>
    </div>
  </section>`
}

function config(o: Options) {
  const range = (id: keyof Options, label: string, min = 0, max = 100, step = 1) => {
    const v = Math.round(+o[id] * 100)
    return `<label class="range"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${v}" data-setting="${id}"><output>${v}%</output></label>`
  }
  const toggle = (id: keyof Options, label: string) =>
    `<label class="switch"><span>${label}</span><input type="checkbox" data-setting="${id}" ${o[id] ? 'checked' : ''}><i></i></label>`
  return `<div class="options">
    <div>
      <h3>音量</h3>
      ${range('master', 'マスター')}${range('bgm', 'BGM')}${range('effects', '効果音')}
      <h3>操作と表示</h3>
      ${toggle('stats', '詳細な統計')}
      <div class="option-actions">
        <button data-action="full">${icon('expand')} ${document.fullscreenElement ? '全画面を解除' : '全画面'}</button>
        <button data-action="watch">鑑賞モード</button>
      </div>
      <p class="help">長押ししてなぞると光を照射します。Esc で一時停止、鑑賞中はタップか Esc で戻ります。</p>
    </div>
    <div>
      <h3>映像</h3>
      <div class="quality"><span>描画品質</span>${['低', '中', '高'].map((label, i) => `<button data-quality="${i}" aria-pressed="${i === o.quality}">${label}</button>`).join('')}</div>
      ${range('resolution', '解像度', 50, 125)}
      ${range('particles', '粒子の量', 20, 150, 10)}
      ${range('bloom', '光のにじみ', 0, 150)}
      ${range('shake', '画面の揺れ')}
      ${toggle('reduce', '発光・点滅を軽減')}
      <button class="reset-options" data-action="defaults">設定を初期値に戻す</button>
    </div>
  </div>`
}

function records(p: Profile, r?: Run) {
  const stats = (values: [string, string][]) =>
    `<dl class="results">${values.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`
  const collection = (Object.keys(r?.build || {}) as Skill[])
    .map(
      (id) =>
        `<span class="mini" style="color:${families[abilities[id].family]}">${sigil(id)}${abilities[id].name} Lv.${r!.build[id]}</span>`,
    )
    .join('')
  return `<div class="records">
    ${
      r
        ? `<div><h3>今回の探索</h3>${stats([
            ['深度', number(r.depth) + ' m'],
            ['探索時間', duration(r.time)],
            ['獲得した光', number(r.light)],
            ['砕いた結晶', number(r.broken)],
            ['最大連鎖', number(r.record)],
            ['シード', String(r.seed)],
          ])}</div>`
        : ''
    }
    <div><h3>これまでの記録</h3>${stats([
      ['最高深度', number(p.record) + ' m'],
      ['累計の光', number(p.lifetime)],
      ['砕いた結晶', number(p.total)],
      ['最大連鎖', number(p.bestChain)],
      ['最深部の踏破', p.wins + ' 回'],
      ['最短の踏破時間', p.bestTime ? duration(p.bestTime) : '未踏破'],
    ])}</div></div>
    <h3>訪れた場所</h3><p class="help">${p.visits.map((i) => biomes[i].name).join('　')}</p>
    ${collection ? `<h3>今回の強化</h3><div class="minis">${collection}</div>` : ''}
    ${journal(p, r)}`
}

function journal(p: Profile, r?: Run) {
  const discovered = new Set([...p.evolutions, ...(r?.stats.evolved ?? [])])
  const entries = evolutions.map((e) => {
    const active = r?.stats.evolved.has(e.id)
    const known = discovered.has(e.id)
    const status = active ? '発動中' : known ? '発見済み' : '未発見'
    const missing = e.keys.filter((k) => !r?.build[k])
    const names = (list: Skill[]) => list.map((k) => abilities[k].name).join('・')
    const hint = !active && missing.length < e.keys.length ? 'あと ' + names(missing) : names(e.keys)
    return `<li data-evolution="${e.id}" class="${active ? 'active' : known ? 'known' : ''}">
      <div class="recipe-name">${sigil(e.keys[0])}<b>${e.name}</b><small>${status}</small></div>
      <p class="ingredients">${hint}</p>
      <p>${e.desc}</p>
    </li>`
  })
  return `<section class="journal">
    <h3>進化の記録 <span>${discovered.size} / ${evolutions.length}</span></h3>
    <p class="help">一度の探索で同じ組の強化をすべて集めると、特別な効果が発動します。</p>
    <ul>${entries.join('')}</ul>
  </section>`
}

function collection(p: Profile) {
  return `<div class="catalog">${crystals
    .map((n, i) =>
      p.entries[i]
        ? `<button data-specimen="${i}" aria-label="${n.name}を眺める">
      <span class="stone mark-${i}"><canvas data-kind="${i}" aria-hidden="true"></canvas></span>
      <span><b>${n.name}</b><small>${number(p.entries[i])} 個</small><span class="mineral-desc">${n.desc}</span></span>
    </button>`
        : `<article class="unknown"><div class="stone">${icon('light')}</div><h3>未発見</h3></article>`,
    )
    .join('')}</div>`
}

export function specimenScreen(p: Profile, i: number) {
  const n = crystals[i]
  const multiple = p.entries.filter((v) => v > 0).length > 1
  return `<section class="exhibit" aria-label="結晶図鑑">
    <header><p class="overline">No. ${String(i + 1).padStart(2, '0')}</p><h2>${n.name}</h2></header>
    <button class="round" data-action="book" aria-label="結晶図鑑に戻る">${icon('close')}</button>
    ${
      multiple
        ? `<button class="turn back" data-action="previous" aria-label="前の結晶">${icon('down')}</button>
    <button class="turn next" data-action="next" aria-label="次の結晶">${icon('down')}</button>`
        : ''
    }
    <footer><p>${n.desc}</p><span>${matchMedia('(pointer: coarse)').matches ? '指でなぞって回す' : 'ドラッグで回す'}</span></footer>
  </section>`
}

export function showLandscape(el: HTMLElement, p: Profile, stage: number) {
  const current = growthLevel(p)
  const scene = landscapes[stage]
  el.querySelector('[data-scene]')!.textContent = scene.name
  el.querySelector('[data-scene-count]')!.textContent = `${stage + 1} / ${current + 1}`
  el.querySelector<HTMLButtonElement>('[data-action="earlier"]')!.disabled = stage === 0
  el.querySelector<HTMLButtonElement>('[data-action="later"]')!.disabled = stage === current
  el.querySelector('[data-scene-info]')!.textContent =
    stage < current
      ? `過去の景色　累計 ${number(scene.light)} 光のころ`
      : current < growthSteps.length - 1
        ? `次の成長まで、あと ${number(growthSteps[current + 1] - p.lifetime)} 光。`
        : '世界樹に星の光が満ちています。'
}

function surface(p: Profile, playing: boolean) {
  return `<div class="seeds">${icon('seed')} 光の種 <b>${number(p.shards)}</b><button class="garden-watch" data-action="watch" aria-label="地上を眺める">${icon('expand')} 景色を眺める</button></div>
    <div class="landscapes">
      <h3 data-scene aria-live="polite"></h3>
      <div ${growthLevel(p) ? '' : 'hidden'}>
        <button data-action="earlier" aria-label="一つ前の景色">${icon('down')}</button>
        <span data-scene-count></span>
        <button data-action="later" aria-label="一つ先の景色">${icon('down')}</button>
      </div>
    </div>
    <p class="help"><span data-scene-info></span><br>探索を終えると、光の種を持ち帰れます。加護は次の探索から有効です。</p>
    <div class="gifts">${(Object.keys(blessings) as Blessing[])
      .map((id) => {
        const g = blessings[id],
          cost = giftCost(p, id),
          max = p.gifts[id] >= g.max
        return `<button data-gift="${id}" ${max || p.shards < cost || playing ? 'disabled' : ''}><span><b>${g.name}　Lv. ${p.gifts[id]}</b><small>${g.desc}</small></span><span>${max ? '最大' : icon('seed') + cost}</span></button>`
      })
      .join(
        '',
      )}</div>${playing ? '<p class="help">加護は探索を終えたあと、タイトルの CONFIG から選べます。</p>' : ''}`
}

export function confirmScreen(kind: 'start' | 'end', r: Run) {
  const newRun = kind === 'start'
  const total = Math.max(0, Math.floor(Math.sqrt((r.light + r.loot.pending) / 95) + r.depth / 79) - r.banked)
  return `<section class="veil"><div class="confirm">
      <h2>${newRun ? '新しく探索を始めますか？' : '地上へ帰りますか？'}</h2>
      <p>深度 ${number(r.depth)} m の探索を終え、光の種を ${number(total)} 個持ち帰ります。今回の強化と地形はリセットされます。</p>
      <div class="actions"><button class="secondary" data-action="cancel">戻る</button><button class="primary" data-action="${newRun ? 'restart' : 'home'}">${newRun ? '新しく始める' : '地上へ帰る'}</button></div>
    </div></section>`
}
