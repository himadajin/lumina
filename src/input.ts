import type { Run } from './game/run'
import { aimFromScreen } from './game/space'

export class Input {
  private pointer: number | null = null
  inside = false
  constructor(
    private el: HTMLCanvasElement,
    private current: () => Run | undefined,
    private wake: () => void,
  ) {
    el.addEventListener('pointermove', (e) => {
      if (e.isPrimary && (this.pointer === null || this.pointer === e.pointerId)) this.update(e)
    })
    el.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0 || this.pointer !== null) return
      const r = this.current()
      if (!r) return
      this.wake()
      this.update(e)
      this.pointer = e.pointerId
      el.setPointerCapture(e.pointerId)
      r.press(r.aim.x, r.aim.y)
    })
    const up = (e: PointerEvent) => {
      if (e.pointerId === this.pointer) this.release()
    }
    for (const name of ['pointercancel', 'pointerup', 'lostpointercapture'] as const)
      el.addEventListener(name, up)
    el.addEventListener('pointerleave', () => {
      if (this.pointer === null) this.inside = false
    })
    el.addEventListener('contextmenu', (ev) => ev.preventDefault())
    window.addEventListener('blur', () => this.release())
  }
  private update(e: PointerEvent) {
    const r = this.current()
    if (!r) return
    this.inside = true
    const x = (e.clientX / innerWidth) * 2 - 1
    const y = 1 - (e.clientY / innerHeight) * 2
    const p = aimFromScreen(x, y, innerWidth < innerHeight)
    r.aim.x = p.x
    r.aim.y = p.y
  }
  release() {
    const r = this.current()
    if (r) r.held = false
    if (this.pointer !== null && this.el.hasPointerCapture(this.pointer))
      this.el.releasePointerCapture(this.pointer)
    this.pointer = null
  }
}
