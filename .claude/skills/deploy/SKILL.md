---
name: deploy
description: Deploy Sen to Netlify production. Use when the user says "deploy", "ship it to Netlify", "push it live", or types /deploy. Also handles "deploy a preview" (a draft URL, not the live site).
---

# Deploy Sen to Netlify

The user saying "deploy" IS their permission to deploy to production; do not ask again. Never deploy unless the user asked in this turn. A request for a "preview" or "draft" deploys to a draft URL instead, and the live site is not changed.

## Steps

1. **Pre-flight.** Run these from the project root:
   ```sh
   git status --short
   npx netlify status
   ```
   - If `netlify status` says you are not logged in, or no site is linked, STOP. Tell the user to run the one-time setup in their own terminal: `npx netlify login`, then `npx netlify link`. They must do this themselves, because it opens a browser. Then wait.
   - If there are uncommitted changes, deploy anyway. Uncommitted files are included in the upload. Say so in the report. Do not commit or push unless the user asks.

2. **Deploy.** Use `npm run deploy` for production, or `npm run deploy:preview` for a draft. Each script runs `npm run check` first: typecheck, lint, Jest, and then the build. It deploys only if every check passes. `netlify deploy` then runs Netlify Build, which provisions the database (a separate branch for previews), applies the migrations and bundles the API function. Never add `--no-build`: without that step the API has no database. Use a timeout of at least 5 minutes.
   - If a check fails, nothing is deployed. Report which check failed and the key error lines. Do not "fix" the code just to get the deploy through: ask first.

3. **Verify.** Find the URL in the CLI output: "Deployed to production URL" for production, or "Deployed draft to" for a preview. Then confirm the URL serves the new build:
   ```sh
   curl -sI <url> | head -1
   curl -s <url> | grep -o '<title>.*</title>'
   curl -s -w ' %{http_code}\n' <url>/api/state        # expect 401 JSON (API up, DB reachable)
   ```
   Then run the two-phone test against it: `SEN_URL=<url> npm run test:e2e`. It creates a throwaway household named "E2E Family …" in that deploy's database.

4. **Report** in a few lines:
   - the live URL, or the draft URL;
   - the deployed commit, including whether uncommitted changes went with it;
   - that the checks passed;
   - the Netlify deploy log link, if the CLI printed one.
   
   Also say how to roll back: Netlify dashboard → Deploys → pick an older deploy → "Publish deploy".
