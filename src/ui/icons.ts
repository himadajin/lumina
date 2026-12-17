import type { Skill } from '../game/abilities'
const drawings = {
  light:
    '<path d="M12 1 19 12 12 23 5 12Z M5 12 12 8 19 12 12 16Z M12 1V8 M12 16V23"/><path fill="currentColor" opacity=".42" d="M12 1V8L5 12 12 16V23L19 12Z"/>',
  settings:
    '<circle cx="12" cy="12" r="3.5"/><path d="m10 2-.5 2.2-2.1.9-2-.9-2 2 1.1 2.2-.8 2L1.7 11v2l2 .8.8 2-1.1 2 2.1 2.1 2.1-1 2 .8.6 2.3h3.6l.6-2.3 2-.8 2.1 1 2.1-2.1-1.1-2 .8-2 2-.8v-2l-2-.6-.8-2 1.1-2.2-2-2-2 .9-2.1-.9L14 2Z"/>',
  close: '<path d="m5 5 14 14 M19 5 5 19"/>',
  expand: '<path d="M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15"/>',
  down: '<path d="m4 6 8 7 8-7M7 14l5 5 5-5"/>',
  seed: '<path d="M12 23C5 21 3 16 4 10C9 10 12 15 12 23ZM12 23C19 21 21 16 20 10C15 10 12 15 12 23ZM12 1Q6 7 12 13Q18 7 12 1Z"/>',
}
export function icon(id: keyof typeof drawings) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${drawings[id]}</svg>`
}
const glyphs: Record<Skill, string> = {
  power: 'M0-30 13 0 0 30-13 0Z M0-30V30 M-13 0H13 M-21-12-27 0-21 12 M21-12 27 0 21 12',
  haste: 'M-23 21 1-22-4-2 23-21-1 22 4 2Z M-29 7-16-16 M29-7 16 16',
  area: 'M-28-11V-27H-12 M12-27H28V-11 M28 11V27H12 M-12 27H-28V11 M0-18Q0 0 18 0Q0 0 0 18Q0 0-18 0Q0 0 0-18Z',
  focus: 'M-28-19-5-3 M-28 0H-6 M-28 19-5 3 M28-19 5-3 M28 0H6 M28 19 5 3 M0-27 5 0 0 27-5 0Z',
  through: 'M-30 9 30-9 15 2 M30-9 13-12 M-14-20-2 22 M2-24 14 18',
  double: 'M-24 26-4-24 M-28 14-24 26-12 20 M-8 27 12-23 M-12 15-8 27 4 21 M8 28 28-22 M4 16 8 28 20 22',
  reflect: 'M-27 20 0-19 26 20 M-18-23H18 M12 16 26 20 27 6 M0-28 6-19 0-10-6-19Z',
  refract: 'M-30-18-6-8 6 7 30 16 M-22 11-7-25 21-12 7 23Z M0-20 19-12 6 8Z',
  spectrum: 'M-28 7-12 4M-1-22-21 15H19Z M-11 4 10-3 28-14 M-11 4 13 4 30 3 M-11 4 15 11 27 20',
  resonance:
    'M0-15 7 0 0 15-7 0Z M-14-17Q-26 0-14 17 M14-17Q26 0 14 17 M-19-22Q-37 0-19 22 M19-22Q37 0 19 22',
  trail:
    'M-28 24Q0 24 14-5Q0 12-22 11 M-25 0Q-7 4 10-10 M12-28Q12-15 27-15Q12-15 12 0Q12-15-3-15Q12-15 12-28Z',
  blast:
    'M0-31 6-9 21-20 12-5 31 0 10 6 18 21 5 10 0 31-5 10-20 20-10 5-31 0-12-5-20-21-6-9Z M0-9 5 0 0 9-5 0Z',
  cascade: 'M-13-24-2-6-13 12-24-6Z M13-14 23 2 13 18 3 2Z M-11 18 1 28 13 20 M-2-18 6-27 15-20',
  shard: 'M-12-26 2 8 6-17Z M12-4 29-18 15 8Z M-8 16-23-9-24 10Z M0 28 10 7 3 13Z',
  halo: 'M0-21 8 0 0 21-8 0Z M-27 6A28 10-14 1 0 27-6A28 10-14 1 0-27 6 M-17-16A24 24 0 0 1 17-16 M17 16A24 24 0 0 1-17 16',
  gravity: 'M0-8 6 0 0 8-6 0Z M-28 0C-23-32 22-33 17-6Q14 7 4 0 M28 0C23 32-22 33-17 6Q-14-7-4 0',
  sprite:
    'M0-18Q-13-3 0 12Q13-3 0-18Z M-4 11Q-29 6-28-18Q-9-11-4 11Z M4 11Q29 6 28-18Q9-11 4 11Z M-19 18Q0 14 0 30Q0 14 19 18',
  flock:
    'M0-27Q-16-9 0 7Q16-9 0-27Z M-19-5Q-33 8-16 19Q-7 7-19-5Z M19-5Q33 8 16 19Q7 7 19-5Z M0 9V27 M-6 20H6',
  rain: 'M-16-25-29 2 M-5-18-23 21 M10-28-4 3 M19-16-2 28 M29-8 16 19 M4-7 7 1 4 9 1 1Z',
  moon: 'M11-26C-27-29-32 28 3 26Q21 25 25 8C1 22-16-14 11-26Z M16-20Q16-8 27-8Q16-8 16 3Q16-8 5-8Q16-8 16-20Z',
  sun: 'M0-16A16 16 0 1 1-.01-16 M0-29V-21 M0 21V29 M-29 0H-21 M21 0H29 M-21-21-15-15 M15 15 21 21 M-21 21-15 15 M15-15 21-21 M0-10 5 0 0 10-5 0Z',
  nova: 'M0-30Q4-4 30 0Q4 4 0 30Q-4 4-30 0Q-4-4 0-30Z M-19-19-8-9 M8 9 19 19 M-19 19-8 9 M8-9 19-19 M0-8 4 0 0 8-4 0Z',
  harvest:
    'M0 26V-12 M0-28Q12-16 0-5Q-12-16 0-28Z M0 10Q-18 8-23-10Q-6-9 0 10Z M0 10Q18 8 23-10Q6-9 0 10Z M-21 12Q-15 26 0 26Q15 26 21 12',
  magnet: 'M-27-17Q-24 26 0 26Q24 26 27-17L16-21Q13 13 0 13Q-13 13-16-21Z M0-27 6-12 0 2-6-12Z',
  echo: 'M-6-27 9-2-6 23-21-2Z M5-20 21 5 5 30-10 5Z M-21-2-6-11 9-2-6 6Z',
  luck: 'M0-30 7-8 29-7 11 6 18 27 0 14-18 27-11 6-29-7-7-8Z M0-13 7 0 0 13-7 0Z',
}
export function sigil(id: Skill) {
  return `<svg class="sigil" viewBox="-46 -46 92 92" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
    <circle r="37.5" opacity=".3" stroke-width=".65"/><circle r="41.5" opacity=".5" stroke-dasharray="1 5.52" stroke-width=".7"/>
    <path d="${glyphs[id]}" stroke-width="1.7"/><path fill="currentColor" stroke="none" d="M0-46 2-41 0-37-2-41ZM0 46 2 41 0 37-2 41Z"/>
  </svg>`
}
