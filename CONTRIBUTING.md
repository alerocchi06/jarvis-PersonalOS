# Contributing / giving feedback

Thanks for looking at this! The most useful thing right now is **feedback**: open an Issue (bug, idea, "this confused me") or a Discussion.

- Code style: JavaScript only (no TypeScript in the app), pure logic in `lib/` with tests in `tests/` (`npm test`).
- Data only goes through `lib/store.js`. The date of "today" always comes from `lib/date.js`.
- No call to an AI model on page load: only on a user action.
- Private data (money, health, mail) goes only to the main model; simple public questions may use a free model. `tests/politicaIA.test.mjs` enforces this.
- Every `app/look-*.css` must be imported in `app/layout.js` (a test checks it).
