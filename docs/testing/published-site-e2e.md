# Published-site E2E tests

The Playwright suite in `e2e/` exercises the deployed GitHub Pages application at
`https://nrazaniemail-ship-it.github.io/enms/` (override with `E2E_BASE_URL`).

Coverage:
- landing page title and both portal entry controls;
- navigation to Center Energy and Energy Club;
- direct navigation to representative center and club routes;
- legacy `/club` redirect to the club dashboard;
- browser console errors, uncaught page errors, failed requests and HTTP responses >= 400.

The workflow uploads the HTML report, traces/screenshots/videos on failures, and
`diagnostics.jsonl` as an artifact. This suite tests the published deployment,
not a locally served preview of the pull-request source. A green result therefore
describes the live site at the time the workflow ran.
