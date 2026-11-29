'use strict'

function stripMeta(scriptText) {
  return scriptText.replace(/export\s+const\s+meta\s*=/, 'const meta =')
}

async function parallel(thunks) {
  const settled = await Promise.all(thunks.map((t) => Promise.resolve().then(() => t()).then((value) => ({ ok: true, value }), (error) => ({ ok: false, error }))))
  const failed = settled.map((r, index) => ({ index, ...r })).filter((r) => !r.ok).map((r) => ({ index: r.index, error: r.error }))
  if (failed.length) {
    const err = new Error(`Parallel execution failed: ${failed.length} of ${thunks.length} task(s) failed`)
    err.failed = failed
    err.completed = settled.map((r, index) => ({ index, ...r })).filter((r) => r.ok).map((r) => ({ index: r.index, result: r.value }))
    throw err
  }
  return settled.map((r) => r.value)
}

async function pipeline(items, ...stages) {
  return Promise.all(items.map(async (item) => {
    let current = item
    for (const stage of stages) current = await stage(current)
    return current
  }))
}

module.exports = { parallel, pipeline, stripMeta }
