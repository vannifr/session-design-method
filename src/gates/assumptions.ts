import type { Data } from '../core/types'

export const ASSUMPTION_ABOUT: Data = ['audience', 'content'];

export const ASSUMPTION_WAYS: Data = ['client', 'source', 'dry-run'];

export function isValidAssumption(a: Data) {
    return !!a && typeof a.id === 'string' && !!a.id && ASSUMPTION_ABOUT.includes(a.about)
        && typeof a.statement === 'string' && typeof a.testQuestion === 'string' && !!a.testQuestion.trim()
        && ASSUMPTION_WAYS.includes(a.testWay);
}

