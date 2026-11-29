'use strict'
const test = require('node:test')
const assert = require('node:assert')
const { lib } = require('./support')

test('retro observed lines: audience, questions, minutes and version are rendered', () => {
  const lines = lib.retroObservedLines({
    observedAudience: { engineer: 30, manager: 4 },
    qaAsked: ['Who reviews the output?', 'What about juniors?'],
    minutesActual: 58,
    versionRef: 'deck-v2',
  })
  assert.deepStrictEqual(lines, [
    '- Observed audience (role: count): engineer: 30, manager: 4',
    '- Questions asked: Who reviews the output? | What about juniors?',
    '- Minutes actually used: 58',
    '- Version given (deck folder or commit): deck-v2',
  ])
})

test('retro observed lines: a question count and an empty or missing report give no noise', () => {
  assert.deepStrictEqual(lib.retroObservedLines({ qaAsked: 7 }), ['- Questions asked: 7'])
  assert.deepStrictEqual(lib.retroObservedLines({ whatHappened: 'x' }), [])
  assert.deepStrictEqual(lib.retroObservedLines(null), [])
  assert.deepStrictEqual(lib.retroObservedLines({ observedAudience: { a: 'many' }, minutesActual: 'long', versionRef: '  ' }), [])
})
