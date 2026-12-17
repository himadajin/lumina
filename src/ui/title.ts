export const crest = `<svg class="crest" aria-hidden="true" viewBox="0 0 300 124" fill="none">
<defs>
  <linearGradient id="jewel" x1=".1" x2=".84" y1="1" y2="0" gradientUnits="objectBoundingBox">
    <stop stop-color="#759dff"/><stop offset=".47" stop-color="#72f6ff"/><stop offset="1" stop-color="#fff3c1"/>
  </linearGradient>
  <linearGradient id="gilt"><stop stop-color="#fff2be" stop-opacity="0"/><stop offset=".5" stop-color="#fff7db"/><stop offset="1" stop-color="#fff2be" stop-opacity="0"/></linearGradient>
  <g id="wing">
    <path d="M149 108C128 96 117 86 114 64Q113 84 90 77Q110 87 122 82M111 73Q96 71 89 61M109 67Q97 64 96 50" stroke-width=".85"/>
    <path d="M109 75L58 66 7 63M103 79L45 76" stroke="url(#gilt)" stroke-width="1"/>
    <path d="M74 64L76.2 69 74 74 71.8 69ZM104 35L106 41 104 47 102 41Z" fill="currentColor" stroke="none"/>
    <circle cx="87" cy="79" r="1.4" fill="currentColor"/><circle cx="127" cy="28" r="1"/>
    <path d="M129 86A30 30 0 0 1 131 39M116 43A41 41 0 0 1 141 22"/>
  </g>
</defs>
<g stroke="currentColor" stroke-width=".9">
  <use href="#wing"/><use href="#wing" transform="translate(300) scale(-1 1)"/>
  <path d="M150 4L154 23 150 34 146 23Z" fill="currentColor" stroke="none"/>
  <path d="M150 22V2M150 97v22M127 60h-14M173 60h14"/>
  <circle cx="150" cy="60" r="36" stroke-width=".55" opacity=".7"/>
  <path d="M150 25L170 60 150 101 130 60Z"/>
  <path fill="url(#jewel)" stroke="#fff8dc" stroke-width="1.4" d="M150 32L163 60 150 94 137 60Z"/>
  <path fill="#2a86c7" stroke="none" d="M150 92L150 53 163 60Z"/>
  <path fill="#c0fcff" stroke="none" d="M150 33V53L137 60Z"/>
  <path d="M150 38V88M137 60L150 53 163 60" stroke="#f6ffff" stroke-width=".7"/>
</g></svg>`

export function titleScreen(saved: boolean) {
  return `<section class="title" aria-label="タイトル">
    <div class="identity">${crest}<h1>LUMINA</h1></div>
    <nav aria-label="メインメニュー">
      ${saved ? '<button data-action="continue" class="menu-item chosen">CONTINUE</button>' : ''}
      <button data-action="start" class="menu-item ${saved ? '' : 'chosen'}">START</button>
      <button data-action="config" class="menu-item">CONFIG</button>
    </nav>
  </section>`
}
