# Architecture

lab has five main folders. Each one has one job.

- `contract/` is the only source of the rules: the file name of a component (`<type>/<name>.tsx`), types, gestures, the allow list, limits, error codes. Everything else reads from here.
- `cli/` is the command line. `cli/index.ts` routes to one file per command in `cli/commands/`. `cli/lib/` reads a TSX component without running it (`read.ts`, with oxc-parser; it reads through `as const` and `satisfies`, and skips `import type`), then checks it (`validate.ts`).
- `vite/` holds the Vite plugin. It lists the components of a collection in a virtual module, and resolves their imports from lab's own folder. Only packages on the allow list resolve.
- `app/` is what the browser runs. `app/index.html` is the gallery. `app/frame.html` runs one component alone, inside a sandboxed iframe.
- `recorder/` will turn a component into a video. Not built yet.

Next to them: `bin/` (the `lab` command), `test/` (one test file per part, and the fixtures), `scripts/` (the scripts that cut the site fonts).

How they talk:

1. `lab check` reads each component with `cli/lib/read.ts` and checks it against `contract/`.
2. `lab dev` and `lab build` start Vite with `vite/config.ts`. The plugin reads the same components and gives the list to `app/`.
3. `lab build` writes two static sites: `out/site` (the gallery) and `out/embed` (the frames).

Security: the frame is the wall. It runs in an iframe with `sandbox="allow-scripts allow-forms"`, with a CSP that blocks the network and the sending of forms. A built frame runs its component only when its own origin is opaque, which is true only inside that sandbox: opened alone, or embedded by any page without the sandbox, it shows a notice and runs nothing. So the frames (`out/embed`) can be served from the gallery's own site, under `embed/`. The checks of forbidden APIs in `lab check` are a lint on top of that, and every component is also read by a human.

Tests: `test/fixtures/` has one bad component per check, named after its error code. Each one must fail with that code, and a test checks that every error code has one. `test/fixtures/bypass/` holds known ways around the API checks. `test/witness/` holds a copy of the witness component of biogl/ui, which must pass.
