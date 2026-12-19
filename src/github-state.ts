import type { Preview } from './content-store.ts'

export interface BranchRule {
  type: string
  parameters?: { required_status_checks?: { context: string }[] }
}

export interface DeploymentStatus {
  state: string
  environment_url?: string
}

// Il contesto che il ruleset di main chiede nei siti nati da vetrina: il job `ci` di ci.yml, senza `name:`.
const REQUIRED_CHECK = 'ci'

export function requiresCi(rules: BranchRule[]): boolean {
  return rules.some(
    (rule) =>
      rule.type === 'required_status_checks' &&
      rule.parameters?.required_status_checks?.some((check) => check.context === REQUIRED_CHECK),
  )
}

export function previewFrom(status: DeploymentStatus | undefined): Preview {
  if (status?.state === 'success' && status.environment_url) return { state: 'ready', url: status.environment_url }
  if (status?.state === 'error' || status?.state === 'failure') return { state: 'failed' }
  return { state: 'pending' }
}
