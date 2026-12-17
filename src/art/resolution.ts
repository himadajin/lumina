// React to persistent GPU pressure, never to a single slow transition. Recovery
// is deliberately slower so a scene on the edge doesn't alternate resolutions.
export class Resolution {
  scale = 1
  private frames = 0
  private elapsed = 0
  private smooth = 0
  private slow = 0
  private cooldown = 0

  reset() {
    this.scale = 1
    this.frames = this.elapsed = this.smooth = this.slow = this.cooldown = 0
  }
  observe(dt: number, mobile: boolean) {
    if (dt <= 0 || dt >= 0.15) return false
    if (this.cooldown > 0) {
      this.cooldown -= dt
      return false
    }
    this.frames++
    this.elapsed += dt
    if (this.elapsed < 1.25) return false
    const fps = this.frames / this.elapsed
    this.frames = this.elapsed = 0
    this.slow = fps < (mobile ? 29 : 54) ? this.slow + 1 : 0
    this.smooth = fps > (mobile ? 37 : 58) ? this.smooth + 1 : 0
    const old = this.scale
    if (this.slow >= 2) this.scale = Math.max(0.64, this.scale - 0.12)
    if (this.smooth >= 10) this.scale = Math.min(1, this.scale + 0.06)
    if (this.scale === old) return false
    this.cooldown = 2
    this.smooth = this.slow = 0
    return true
  }
}
