import type { Data } from './types';
import type { Env } from '../ports/ports';
import { createAgentTools } from './agent';
import { buildInput } from './input';
import type { RunInput } from './input';
import { createState } from './state';
import type { RunState } from './state';

export type Ctx = {
  log: Env['log'];
  phase: Env['phase'];
  budget: Env['budget'];
  input: RunInput;
  state: RunState;
  safeAgent: (prompt: Data, opts: Data) => Promise<Data>;
  runParallelSafe: (thunks: Data) => Promise<Data>;
};

export function createCtx(env: Env): Ctx {
  const input = buildInput(env);
  const state = createState();
  const { safeAgent, runParallelSafe } = createAgentTools(env, input, state);
  return { log: env.log, phase: env.phase, budget: env.budget, input, state, safeAgent, runParallelSafe };
}
