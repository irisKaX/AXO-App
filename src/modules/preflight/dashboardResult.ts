import { verdict, type Section } from './ProfileCard'
import { outcome, type Finding, type Profile, type Purpose, type O2Rules } from './rules'

// Session only. The Dashboard must never run checks or infer a verdict from an Inspector capture.
export function dashboardResult(
  findings: Finding[],
  context: {
    url: string
    at: number
    source: string
    profile: Profile
    purpose: Purpose
    rules?: O2Rules
    partial: boolean
    areas?: Section[]
  },
) {
  const count = (label: string) => findings.filter((f) => outcome(f) === label).length
  return {
    ...context,
    ...verdict(findings),
    errors: count('Chyba'),
    warnings: count('Varování'),
    pending: count('Neověřeno') + count('Ruční ověření') + count('Nespuštěno'),
    ok: count('V pořádku'),
    top: findings
      .filter((f) => f.status === 'Chyba' || f.status === 'Varování')
      .slice(0, 2)
      .map((f) => f.title),
  }
}
export type DashboardResult = ReturnType<typeof dashboardResult>
