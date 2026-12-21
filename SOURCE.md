# Where this site comes from, and what can push to it

## Source of truth

`https://github.com/aliweekaa/mashari3` — branch `main` is what GitHub Pages serves at
`https://aliweekaa.github.io/mashari3/`. The site is a single `index.html` with its stylesheet
inline in `<style>`, plus one page per project under `g/` and the sector bundles under `s/`.

`https://mashari3.pages.dev` is a Cloudflare Pages project of the same content. A branch pushed
here can be deployed there as a **preview**; production stays on `main`.

## Who can push

- Ali, with his own GitHub account.
- A repository deploy key added on 2026-12-21 by Instinct, named `instinct-mashari3-deploy`,
  **scoped to this repository only**, with write access. It is what pushed the
  `identity/2026-12-21` branch, so a preview can be produced without a person clicking anything.
  Its private half lives with the agent that added it, never in this repository.

To revoke it: GitHub → this repository → Settings → Deploy keys → delete `instinct-mashari3-deploy`.
Nothing else depends on it; deleting it only stops that automated push.

## What must never happen here

- A push to `main` is a public deploy. Any change to a published page goes to a branch first, and a
  preview link is what people review.
- No credentials in the repository: no tokens, no keys, no `.env`.
