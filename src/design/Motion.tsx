import { LazyMotion, MotionConfig, domMax, m } from 'motion/react'
import type { ReactNode } from 'react'

/**
 * AXO Aurora motion: one spring for every moving indicator, loaded lazily (LazyMotion + domMax) so the bundle only
 * carries layout animations. Motion follows the system setting: with reduced motion the indicators jump instead of sliding.
 */
export const spring = { type: 'spring', stiffness: 520, damping: 38, mass: 0.9 } as const

export function MotionRoot({ children }: { children: ReactNode }) {
  return <LazyMotion features={domMax} strict>
    <MotionConfig reducedMotion="user" transition={spring}>{children}</MotionConfig>
  </LazyMotion>
}

/** A shared highlight that slides between the items of one group (navigation, segmented choices). */
export function Glide({ id, className }: { id: string; className: string }) {
  return <m.span layoutId={id} className={className} aria-hidden="true" initial={false} />
}
