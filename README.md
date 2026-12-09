# OoglopSite

React single-page site built with Vite, TypeScript and Material UI. AWS infrastructure (CDK) lives in `infra/`.

UI components come from Material UI; the shared theme lives in `src/theme.ts` and is applied in
`src/components/root/App.tsx` with `ThemeProvider` and `CssBaseline`. The planner applies its own
primary (`#fa9549`) and secondary (`#5f668c`) colors from
`src/features/satisfactory_planner/theme.ts`. The planner defaults to dark mode and has a
light/dark toggle in the planner AppBar; the choice is stored in `localStorage` under
`planner-mode`. The current normalized model is auto-saved to IndexedDB and restored when the
planner page is refreshed. The AppBar navigates between the planner and info views and links home;
the info view is conditionally rendered inside the planner, not a separate route.

## Available Scripts

### `npm run dev`

Runs the app in development mode with hot module replacement on [http://localhost:5173](http://localhost:5173).

### `npm test`

Runs the Vitest suite once. Use `npm run test:watch` for watch mode.

### `npm run build`

Type-checks with `tsc` and builds the production bundle to `dist/`.

### `npm run preview`

Serves the production build locally.

### `npm run test:coverage`

Runs the suite with V8 coverage and writes an HTML report to `coverage/`.

### `npm run typecheck`

Runs TypeScript without emitting files.

### `npm run build:game-data`

Regenerates the vendored Satisfactory 1.2 planner dataset from the pinned `Docs/en-US.json`
source. See `src/features/satisfactory_planner/data/README.md` before updating the pin.

### `npm run sync:characters`

Copies and normalizes the SillyTavern character cards from
`../mediaserver-dockerized/.st-cards/*.json` into
`src/features/character_chat/characters/`. Set `ST_CARDS_DIR` to sync from another directory.
The generated JSON is committed, so the site builds without the sibling package.


## Factory Planner

The home page's Factory Planner tile opens `/planner`. The planner imports a Satisfactory
`.sav`, parses it locally in a Web Worker, and summarizes recipe supply lines, estimated
bottlenecks, power and modeled coverage. Save bytes never leave the browser; there is no backend
and no upload.

- **Routes:** `/` home, `/planner` lazy-loaded planner, unknown paths fall back to home.
- **Local state:** the planner uses feature-local state, not the global Redux store.
- **Checkpoints:** named snapshots live in IndexedDB (`ooglop-planner`), deduplicated by SHA-256.
  They can be exported/imported as JSON and compared as A/B diffs.
- **Unknown content:** modded or unknown production buildings are imported and shown as
  unmodeled. They are excluded from rate math and listed in the coverage card.
- **Supply model:** each line is derived into typed source/transformer/control/transport nodes with
  expected (configured) and actual (supply-limited) rates. The actual solve is a single forward
  pass; downstream demand/backpressure is not modeled yet. Transport runs are compressed belt/pipe
  paths, and storage is treated as a pass-through control in v1.
- **Limits:** parsing is currently capped at 50 MB. Parse memory is much larger than the file
  (a 5.7 MB public save used roughly 0.8 GB RSS in the spike), so very large saves can still be
  slow or fail. Belt/pipe capacity is not resolved, so physical capacity findings are omitted
  rather than guessed.
- **Fixtures:** `Another-1-2.sav` (139,551 bytes) is the minimal parser fixture. `Release-032.sav`
  (530,536 bytes) is a small real factory with 55 production candidates. Both come from
  `etothepii4/satisfactory-file-parser` commit `9574911`, MIT. The upload screen discovers every
  `fixtures/*.sav` at build time and exposes them in the **Load demo save** dropdown. Provenance and
  save mapping are in `src/features/satisfactory_planner/domain/save-mapping.md`.

### Game data

The planner uses `src/features/satisfactory_planner/data/game-data-1.2.json`, generated from a pinned
Satisfactory 1.2 `Docs/en-US.json`. The dataset, attribution and update steps are documented in
`src/features/satisfactory_planner/data/README.md`. Update it with:

```bash
export PATH="$HOME/.local/bin:$PATH"
npm run build:game-data
```

### Bundle split

`PlannerPage`, React Flow/dagre, the parser worker and the game dataset are split out of the home
chunk. After `npm run build`, confirm that `dist/assets/index-*.js` does not contain the parser or
`game-data-1.2.json` and that `parseSave.worker-*.js` and `PlannerPage-*.js` are separate assets.


### Planner tests and coverage

`npm test` covers normalization (including the committed fixture), rate math, line building,
bottleneck rules, diffing, IndexedDB checkpoints with `fake-indexeddb`, the worker message handler,
the client wrapper, and the planner UI. `npm run test:coverage` keeps planner domain modules around
96% statements; the overall figure is lower now that the chat feature is included.

Documented coverage exceptions:

- `buildLines.ts` keeps a defensive `UnionFind.find` branch for an id that was never registered;
  the planner always seeds every id, so the branch is unreachable in normal use.
- Two sort comparators in `diffModels.ts` are only exercised when a diff contains multiple
  added/removed entries of the same kind.
- A few UI-only branches (drag-leave flicker, download fallbacks, graph node-cap message) are
  covered manually or by the production build rather than by every RTL path.

## Character Chat

The home page's Character Chat tile opens `/chat`, a mobile-first client for the SillyTavern
character cards from the sibling `mediaserver-dockerized` package. It is a completion client, not
a SillyTavern session viewer: SillyTavern itself does not expose an inference API, so the app
builds SillyTavern-style prompts from the cards and sends them to an OpenAI-compatible completion
endpoint.

- **Cards:** `npm run sync:characters` copies and normalizes `.st-cards/*.json` into
  `src/features/character_chat/characters/`. The output is committed. The character picker can
  also import a SillyTavern JSON or PNG card at runtime; imported cards are stored in IndexedDB.
- **Backend:** open **Settings** and point the completion endpoint at the
  `local-chat-interceptor` from `local_chat_interceptor`. Streaming SSE and non-streaming JSON are
  supported, and the API key is optional. In text mode the proxy turns inline `<img>{...}</img>`
  tags into markdown image links, so generated pictures appear inline in the conversation; raw
  sentinel tags in greetings are hidden.
  - **Development:** `npm run dev` defaults to `/llm-proxy/v1`, which Vite proxies to
    `http://llm-proxy.home.ts:8100` so the browser never makes a cross-origin request. Set
    `VITE_LLM_PROXY_TARGET` to proxy to a different host.
  - **Production:** the built site uses `http://llm-proxy.home.ts:8100/v1` by default and needs the
    endpoint to allow CORS from the site origin (including the `Content-Type` and optional
    `Authorization` preflight). If the site is served over HTTPS, the endpoint and generated image
    URLs must also be HTTPS to avoid mixed-content blocking.
  - The proxy itself must be able to reach its LM Studio/ComfyUI host. If that host is offline,
    completion requests hang until the proxy times out.
- **API mode:** **Settings → API mode** switches between text completions (`/v1/completions`,
  default) and chat completions (`/v1/chat/completions`). Text mode uses the proxy's sentinel and
  image pipeline. Chat mode maps the card instructions into a system message, the conversation
  into user/assistant turns, and is a transparent passthrough on `local-chat-interceptor` — it
  does not run the proxy image pipeline.
- **Prompting:** each request includes the active card's description, personality, scenario,
  system prompt, example dialogue, depth prompt, triggered character-book entries, and recent
  history. `{{char}}` and `{{user}}` are substituted from the card and the configured display name.
- **Groups:** select two or more characters to start a group chat. Replies pick a speaker weighted
  by card talkativeness, skip the previous speaker when possible, and keep every participant in the
  prompt. Turn off **Auto** to choose the speaker manually by tapping a character chip.
- **Storage:** conversations, settings, and imported cards live in IndexedDB (`ooglop-chat`).
  Chats persist across refreshes and can be deleted from the sidebar.
- **Theme:** the feature has its own purple/pastel palette and defaults to dark mode. Use the
  sun/moon button in the header to switch; the choice is stored in `localStorage` under
  `chat-mode`.
- **Mobile:** the conversation list is a drawer below the `md` breakpoint, the composer stays
  pinned above the safe area, and the thread scrolls independently of the page.

Character-chat tests cover card normalization, PNG/JSON card import, prompt and lore assembly,
group speaker weighting, the completion client (SSE and JSON), IndexedDB persistence, message
rendering, and the main chat flows (send, switch character, group creation, settings).

## Testing in VS Code

- **Run the site:** `Terminal -> Run Task -> vite: dev`, then open [http://localhost:5173](http://localhost:5173). On Remote-SSH, accept the forwarded port prompt.
- **Debug in the browser:** `Run and Debug -> Vite: Launch Chrome` (starts the dev server automatically; requires Chrome on the machine running the VS Code UI).
- **Watch tests:** `Run and Debug -> Vitest: All`, or `Terminal -> Run Task -> npm: test:watch`.
- **Test Explorer:** install the recommended [Vitest extension](https://marketplace.visualstudio.com/items?itemName=vitest.explorer) to run and debug individual tests from the sidebar.
