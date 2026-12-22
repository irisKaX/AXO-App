import type { Section } from './ProfileCard'
import { verdict, type Finding, type Profile, type Purpose, type O2Rules } from './rules'

// Session only. The Dashboard must never run checks or infer a verdict from an Inspector capture.
export function dashboardResult(
  findings: Finding[],
  context: {
    url: string
    at: number
    evaluatedAt?: number
    changeAt?: number
    source: string
    profile: Profile
    purpose: Purpose
    rules?: O2Rules
    partial: boolean
    coverage: string
    areas?: Section[]
  },
) {
  return {
    ...context,
    ...verdict(findings),
    top: findings
      .filter((f) => f.status === 'Chyba' || f.status === 'Varování')
      .slice(0, 2)
      .map((f) => f.title),
  }
}
export type DashboardResult = ReturnType<typeof dashboardResult>
