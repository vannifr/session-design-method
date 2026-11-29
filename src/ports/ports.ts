import type { Data } from '../core/types'

interface AgentOptions {
  schema?: Data
  phase?: string
  label?: string
  [key: string]: Data
}

export type AgentRunner = (prompt: string, options?: AgentOptions) => Promise<Data>

export interface EvidenceSource {
  text(): string | null
}

export interface Config {
  args: Data
}

export interface Env {
  config: Config
  agent: AgentRunner
  evidence: EvidenceSource
  parallel: Data
  log: (message: string) => void
  phase: Data
  budget: Data
}
