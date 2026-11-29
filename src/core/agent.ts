import type { Env } from '../ports/ports';
import { CIRCUIT_TRIP_THRESHOLD, CIRCUIT_WINDOW } from './constants';
import { WorkflowAbortError } from './errors';
import type { RunInput } from './input';
import type { RunState } from './state';
import type { Data } from './types';

export function createAgentTools(env: Env, input: RunInput, st: RunState) {
  const { agent, log, parallel } = env;
  const { EFFECTIVE_AGENT_CALL_CAP, MAX_AGENTS_TIGHTENS, maxAgentsArg } = input;
  async function runParallelSafe(thunks: Data) {
      try {
          return await parallel(thunks);
      }
      catch (parallelErr) {
          const abortFailure: Data = Array.isArray(parallelErr && parallelErr.failed)
              ? parallelErr.failed.find((f: Data) => f.error instanceof WorkflowAbortError)
              : null;
          if (abortFailure)
              throw abortFailure.error;
          throw parallelErr;
      }
  }
  async function safeAgent(prompt: Data, opts: Data) {
      st.agentCallCount++;
      if (MAX_AGENTS_TIGHTENS && st.agentCallCount > maxAgentsArg) {
          log(`safeAgent: maxAgents (${maxAgentsArg}) exceeded — aborting the run.`);
          throw new WorkflowAbortError('MAX_AGENTS_EXCEEDED');
      }
      if (st.agentCallCount > EFFECTIVE_AGENT_CALL_CAP) {
          log(`safeAgent: agent-call cap (${EFFECTIVE_AGENT_CALL_CAP}) exceeded — aborting the run.`);
          throw new WorkflowAbortError('AGENT_CALL_CAP_EXCEEDED');
      }
      if (st.circuitOpen) {
          return null;
      }
      const result = await agent(prompt, opts);
      st.recentOutcomes.push(result === null);
      if (st.recentOutcomes.length > CIRCUIT_WINDOW)
          st.recentOutcomes.shift();
      const recentNullCount = st.recentOutcomes.filter(Boolean).length;
      if (!st.circuitOpen && st.recentOutcomes.length === CIRCUIT_WINDOW && recentNullCount >= CIRCUIT_TRIP_THRESHOLD) {
          st.circuitOpen = true;
          if (!st.circuitLoggedOpen) {
              st.circuitLoggedOpen = true;
              log(`safeAgent circuit breaker OPEN after ${recentNullCount}/${CIRCUIT_WINDOW} recent calls failed — aborting the run.`);
          }
          throw new WorkflowAbortError('CIRCUIT_BREAKER_OPEN');
      }
      return result;
  }
  return { runParallelSafe, safeAgent };
}
