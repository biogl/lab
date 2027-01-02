# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [SemVer](https://semver.org/).

## [Unreleased]

## [0.5.4] - 2027-01-02

### Fixed

- The share image waits for the end of an entrance. It was taken 0.6 s after the component opened, when a chart or a number could still be growing.
- In Safari, the first share image of a component always has its text: it could be drawn before its font was ready.

## [0.5.3] - 2026-12-29

### Changed

- The share video of a component drawn on one canvas is made about twice as fast: its style sheet no longer sends each picture through a PNG.
- `lab check --browser` makes the share video with a third of its pictures, and waits for it four minutes instead of one and a half: a heavy component passes on a machine without a graphics card. The video of the share popup stays the same.

### Fixed

- In the grid, an animation that plays once shows its end. It stayed on its first picture: the word of Bloom's button was 2 px too low.

## [0.5.2] - 2026-12-29

### Fixed

- A component with a form works on the site: its preview now hears the form being submitted. Nothing is sent, the preview's policy forbids it.
- In the share video, the `type` step of a demo writes in the text field that has the focus, and a click on a field gives it the focus.

## [0.5.1] - 2026-12-28

### Fixed

- The previews come with their own Inter, upright and italic. They used the one of the visitor's machine: all the text could turn italic, or use another font.

## [0.5.0] - 2026-12-28

### Added

- The site has a page about MCP: how to let an agent find a component and add it.

### Changed

- The link preview of a component shows it larger, at the same scale for all.

## [0.4.6] - 2026-12-28

### Changed

- The share video plays the demo slowly, once, and its end fades into its start: it loops like a GIF.
- On a computer, the share popup makes the video behind the image, and shows how far it is.

### Fixed

- In the share video, what a component does after a delay comes at its time.
- Making the share video reads fewer styles.
- In the share image and video, a native slider keeps the look the component gives its thumb.
- In Safari, shadows inside a box are right in the share image and video.

## [0.4.5] - 2026-12-27

### Fixed

- The share video of a component with a fine canvas takes less time to make.
- `lab check` waits longer for the share video, which a slow machine did not finish in time.

## [0.4.4] - 2026-12-27

### Fixed

- In the share video, an animation that waited for a frame when the recording began no longer starts late.
- Making the share video no longer writes to the clipboard, and a copy button shows that it worked, in Safari too.

## [0.4.3] - 2026-12-27

### Added

- `scene`, an optional export: the size a component is drawn for, `{ width, height }` in px. Its demo plays in it.

### Fixed

- The share image and video frame the component itself, up to three times its size. It was often lost in the middle of the card.
- In the share video, the hand of the demo lands where it should: it clicks buttons, moves a native slider, and its keys reach the component. Transitions keep the pace of the rest.
- In Safari, a component drawn on a large canvas no longer goes missing from the share image and video.

## [0.4.2] - 2026-12-27

### Fixed

- In the share image and video, a turned or scaled part of an svg stays in its place.
- On a narrow phone, a long name in the table of props no longer widens the page.

## [0.4.1] - 2026-12-27

### Changed

- The script of a frame no longer carries the whole collection, and a page of cards starts only the frames within a screen of the window: a large collection loads almost as fast as a small one.
- `lab build` takes four posters at a time.

### Fixed

- The settings of a component survive a look at its code.
- The search keeps the chosen line in view as the arrows move it.
- On a phone, the share popup holds its buttons, and a long list of pages no longer widens the site.

## [0.4.0] - 2026-12-27

### Added

- `lab check --browser` puts a finger on the component in nine places: the page must scroll (`E_BROWSER_MOBILE`).
- It also presses the keys of `meta.keys`, after a click and without one (`E_BROWSER_KEYS`), and tries the size of a gallery card, 336 × 252.

### Changed

- The frame no longer keeps the finger: up and down scroll the page, sideways and a tap are the component's (`touch-action: pan-y`).

### Fixed

- The keys of a component work without a click on it first, as long as its stage is in view.
- On a phone, the small cards show the whole component, with its name under it.

## [0.3.0] - 2026-12-22

### Changed

- Components live in the folder of their type (`button/`, `slider/`...), no longer of their subject (`cell/`, `dna/`...). The folder replaces `meta.type`; the subject stays in `meta.tags`.
- The registry and the MCP server give a component's `type`, no longer its `category`.
- `lab scope` lets a member change several components at once under a title about the repo (`refactor: ...`).

## [0.2.4] - 2026-12-22

### Fixed

- A new deploy no longer leaves cards blank for a browser that kept the previous frame pages.

## [0.2.3] - 2026-12-22

### Fixed

- A setting's focus ring shows only from the keyboard, inside its row.

## [0.2.2] - 2026-12-21

### Fixed

- Grid cards change their ground with the site theme without reloading their frame.

## [0.2.1] - 2026-12-21

### Fixed

- A built frame runs its component only inside an iframe with `sandbox="allow-scripts"`. Opened alone or embedded without that sandbox, it shows a notice. So the frames are served from the gallery's own site, under `embed/`, and need no host of their own.

## [0.2.0] - 2026-12-21

### Changed

- A component can have up to 8 params, instead of 4.
- The gallery shows components on the site theme. Each ground is the sheet of its theme (#f3f3f3, #151515), in the gallery, the share image and the checks.

### Fixed

- Keys in the Keyboard table are drawn like props, and both tables share the same first column.

## [0.1.0] - 2026-12-20

First version.

### Added

- The contract: what a component must be, and one error code per rule.
- The `lab` command: create, preview, check, build and pack components, and serve them to agents over MCP.
- Browser checks in Chromium and WebKit.
- The gallery, and the frame that runs each component in isolation.

[Unreleased]: https://github.com/biogl/lab/compare/v0.5.3...HEAD
[0.5.3]: https://github.com/biogl/lab/compare/v0.5.2...v0.5.3
[0.5.2]: https://github.com/biogl/lab/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/biogl/lab/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/biogl/lab/compare/v0.4.6...v0.5.0
[0.4.6]: https://github.com/biogl/lab/compare/v0.4.5...v0.4.6
[0.4.5]: https://github.com/biogl/lab/compare/v0.4.4...v0.4.5
[0.4.4]: https://github.com/biogl/lab/compare/v0.4.3...v0.4.4
[0.4.3]: https://github.com/biogl/lab/compare/v0.4.2...v0.4.3
[0.4.2]: https://github.com/biogl/lab/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/biogl/lab/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/biogl/lab/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/biogl/lab/compare/v0.2.4...v0.3.0
[0.2.4]: https://github.com/biogl/lab/compare/v0.2.3...v0.2.4
[0.2.3]: https://github.com/biogl/lab/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/biogl/lab/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/biogl/lab/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/biogl/lab/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/biogl/lab/releases/tag/v0.1.0
