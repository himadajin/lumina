import type { EventId, Zone } from './content'
import type { Crystal } from './field'
import type { Point } from './space'

// Positions are projected on the common aim plane. The renderer recovers
// world depth for solid flying shards and keeps light trails at the surface.
export type Signals = Partial<{
  hit: (p: Point, node: Crystal, strong: boolean) => void
  break: (p: Point, node: Crystal, at: Point, chain: number, large: boolean) => void
  meteor: (from: Point, to: Point, tone: number, life: number) => void
  shard: (from: Point, to: Point, node: Crystal, life: number) => void
  ray: (from: Point, to: Point, tone: number, width: number, life: number) => void
  ring: (p: Point, radius: number, tone: number, reverse?: boolean) => void
  pickup: (value: number, rarity: number, count: number, x: number) => void
  event: (id: EventId) => void
  note: (title: string, subtitle?: string) => void
  zone: (id: Zone) => void
  level: () => void
  chosen: () => void
  clear: () => void
}>

export type Cause = 'hand' | 'beam' | 'blast' | 'shard' | 'pulse' | 'cave' | 'fall' | 'spirit' | 'wave'
