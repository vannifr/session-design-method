# How to use it on your own talk

The method runs inside a host that can call a model. This page uses the Claude Code Workflow tool; the plain Node runner works the same way with your own model function (see [write an adapter](write-an-adapter.md)).

Not a developer? Hand this page to one. What you receive back is described in [What you get](../../README.md#what-you-get). Ask for the finished report and a note of how many model calls were made.

## Before you start

- Node 18 or later, and the repository built with `npm ci` and `npm run build`.
- A model you are allowed to send the inventory to. Read [privacy and data flow](../privacy.md) first: the inventory text goes to the provider you choose.
- About an hour to fill in the speaker inventory. This step is yours: no agent writes it.
- A live run makes at most 60 model calls (see `evals/COST.md`). Duration and token use have not been measured; the run report carries `tokens: null` until a host measures them.

## Steps

1. Copy [the inventory template](../templates/speaker-inventory.md) and fill in each field with facts you can stand behind. Mark anything you cannot source as an opinion or a hypothesis.
2. Copy [input.template.json](../templates/input.template.json) and fill it in. Every `REPLACE:` value is a placeholder you overwrite (or delete the field when it says so); the filled-in demo file is a worked example. It is shaped like `examples/demo-conference-talk/input.first.json`: the call for proposals text, the conference name, the format, the mode (`submission`), the language and the inventory. The schema is `schemas/args.schema.json`; check the file against it before the run.
3. Run it. Two routes:
   - Claude Code Workflow tool: pass the contents of your input file as `args` to the built bundle `dist/session-design-method.js`.
   - Plain Node, with your own model call (save as `run-mine.js` in the repository root, after `npm run build`):

     ```js
     const { createNodeRunner } = require('./adapters/node-runner')
     const args = require('./my-input.json')
     const runner = createNodeRunner(async (call) => {
       const answer = await askYourModel(call.prompt)
       return answer ?? null
     })
     runner.run(args).then((result) => console.log(JSON.stringify(result, null, 2)))
     ```

     `askYourModel` is your function that sends `call.prompt` to the model you chose and returns its text. [Write an adapter](write-an-adapter.md) explains the call fields.
4. Read the result: the gate status per phase, the decision log and the findings. A failing gate names the phase that caused it. Fix the input at that phase, not the title, and run again.
5. Decide yourself what to submit. The method never publishes.

## What to expect

- A gate can fail on thin input. In the demo, the first run fails the why-now gate because the inventory has no first-hand story and no commitment mechanism; the revised input fixes exactly that. Compare the two with `diff examples/demo-conference-talk/expected/result.first.json examples/demo-conference-talk/expected/result.revised.json`.
- The review is simulated by a model. It checks structure, honesty and safety, not whether the session is good ([what conformance proves](../explanation/what-conformance-proves.md)).
- Whether the method beats a plain prompt has not been measured yet ([limits of the evals](../../evals/LIMITS.md)).
