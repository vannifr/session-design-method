import type { Data } from './types'

export class WorkflowAbortError extends Error {
    reason: Data
  constructor(reason: Data) {
        super(reason);
        this.name = 'WorkflowAbortError';
        this.reason = reason;
    }
}

