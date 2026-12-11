# Handoff: daily build dispatch inside the ops-runner cron

One branch, in a file the ops-runner owner controls. Nothing else changes.

## Why
GitHub's own scheduler fires the mashari3 build 11–18 hours late on this account (measured: five
scheduled runs, each 11–18h after the 05:17 UTC cron). The build has to be started by something
whose clock we control. The account's five free cron triggers are all in use, so the dispatch goes
inside a cron that already exists: ops-runner's `*/15 * * * *`.

## Where
At the top of the ops-runner's scheduled handler, before any row work, so a slow row cannot delay it.

## The gate
```js
const now = new Date();
const isBuildTick = now.getUTCHours() === 5 && now.getUTCMinutes() === 30;   // once a day
if (isBuildTick) { ctx.waitUntil(dispatchBuild(env)); }
```
05:30 UTC is deliberate: the 406 message is produced around 05:15 UTC, so a 05:30 dispatch builds
today's message, not yesterday's. A `*/15` cron can only hit :00, :15, :30, :45 — 05:17 is not
reachable, and 05:15 would be two minutes too early.

Optional, if a second attempt is wanted: also gate `06:45`, guarded by a KV key so it fires only when
the day's dispatch has not already succeeded:

```js
const key = 'dispatch:' + now.toISOString().slice(0, 10);
if ((isBuildTick || (now.getUTCHours() === 6 && now.getUTCMinutes() === 45)) && !(await env.KV.get(key))) {
  const ok = await dispatchBuild(env);
  if (ok) await env.KV.put(key, '1', { expirationTtl: 172800 });
}
```

## The fetch
```js
async function dispatchBuild(env) {
  const url = 'https://api.github.com/repos/aliweekaa/mashari3/contents/data/cron-ping.txt';
  const headers = {
    Authorization: 'Bearer ' + env.GITHUB_TOKEN,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ops-runner-dispatch',
  };
  const cur = await fetch(url, { headers });
  if (!cur.ok) { console.error('dispatch: read failed', cur.status); return false; }
  const { sha } = await cur.json();
  const body = JSON.stringify({
    message: 'daily build trigger ' + new Date().toISOString(),
    content: btoa(new Date().toISOString()),
    branch: 'main',
    sha,
  });
  const put = await fetch(url, {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body,
  });
  if (!put.ok) { console.error('dispatch: put failed', put.status, (await put.text()).slice(0, 200)); return false; }
  return true;
}
```

A commit is used rather than `workflow_dispatch` because the push token has no `workflow` scope
(`workflow_dispatch` returns 403) and `repository_dispatch` needs a listener added to the workflow,
which is off-limits. The build workflow already runs on `on: push` to main, so the commit is the
trigger.

## The secret
`GITHUB_TOKEN` on the ops-runner Worker, holding the same personal access token the mashari3 pushes
use. It is in the vault as **"GitHub aliweekaa — mashari3 push token"**; copy it from there, do not
put it in the repo or a message. It needs `contents: write` on `aliweekaa/mashari3`, which it already
has.

## What a good run looks like
- Within ~20 seconds of the tick, a commit on `main` touching only `data/cron-ping.txt`, message
  starting "daily build trigger".
- A workflow run named **build**, `event: push`, `conclusion: success`, followed by a Pages deploy.
- The site's `p/406` first line carries the same day's date.

Verified on 11 Dec 2026: a single PUT returned 201 and the `build` run appeared 20 seconds later with
`conclusion: success`.

## What a bad run looks like
- 401/403 on the PUT: the token lost `contents: write`, or the wrong secret name was used.
- 409 on the PUT: the `sha` is stale — re-read the file and retry once in the same tick.
- No workflow run at all: check that the commit actually landed on `main` and not another branch.

## Deleting the stand-in Worker (do this only after the ops-runner branch is proved)

The Worker `mashari3-daily-dispatch` exists only as a stand-in until the branch above produces a real
run. When it does, remove the Worker completely:

1. Confirm the branch has produced a real `build` run (`event: push`, `conclusion: success`) and that
   `p/406` carries that day's date.
2. Delete the Worker `mashari3-daily-dispatch` in Workers & Pages (or `wrangler delete`).
3. Verify it is gone: `https://mashari3-daily-dispatch.resttime-pilot.workers.dev/` must stop
   answering, and `?probe=<url>` with it.

**Do not leave the probe route behind.** The Worker carries a `?probe=<url>` route allowlisted to
four hosts that fetches them and returns status plus 120 bytes. It was a measuring instrument, not a
feature, and an allowlisted fetch route on a public endpoint is an open door nobody is watching. It
must not outlive the Worker in any form, including a copy of `index.js` deployed elsewhere.
