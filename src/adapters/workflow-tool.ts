import { run } from '../orchestrator'
import type { Data } from '../core/types'

declare const args: Data
declare const agent: Data
declare const parallel: Data
declare const log: Data
declare const phase: Data
declare const budget: Data

export function main(): Promise<Data> {
  return run({
    config: { args },
    agent,
    evidence: { text: () => args?.evidenceText || null },
    parallel,
    log,
    phase,
    budget,
  })
}
