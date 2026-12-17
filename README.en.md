# festive-decor

[简体中文](./README.md) | English

Hand-drawn festive decoration layers: a **Christmas snow night** and a **Spring Festival old Beijing hutong**.
A full-screen scene plus modal decorations, painted entirely with Canvas 2D — no image assets,
no runtime dependencies besides React.

Most things in the scene are clickable, each with its own reaction; sound effects are synthesized
live with Web Audio, with no audio files.

**[Live demo](https://wangchenran.github.io/festive-decor/)** — switch themes, change the page background, open a modal.

<!-- Before publishing, one thing is still missing: two screenshots or GIFs (one Christmas, one
     Spring Festival) right below this line. A visual library's README should lead with images —
     words can't convey how the snow falls or how the dragon swims. -->

## What's in the two themes

**Christmas** — a Christmas tree with string lights and a pile of presents at its foot in the bottom-right,
snow falling across the whole screen and piling up at the bottom, a small snowplow shuttling back and forth
pushing an ever-growing snowball, and a few snowmen. Click the tree and the whole tree flashes, scattering
a ring of colored snow dust; click a present and it jumps; click the snowplow and it honks and speeds up;
click a snowman and one jumps up waving, another throws a snowball at you.
The top edge of modals gets a blanket of snow with eave snowdrifts, dripping icicles, and passing sunlight.

**Spring Festival** — an old Beijing hutong after a snowy twelfth-month day along the bottom of the screen:
gatehouses, courtyard walls, and small shops staggered in depth, snow on the roofs, persimmon trees and
wintersweet behind the walls, honeycomb coal briquettes and classic 28-inch bicycles piled at the wall's base,
a candied-hawthorn seller, a lion dancer, and kids setting off firecrackers coming and going; a dragon dance
chasing a flaming pearl swims across the sky from time to time. Move the cursor close and you can "hold"
the pearl in your hand so the dragon turns to chase it; click the dragon's head and it spits coins and
fu characters; click the lanterns to light them one by one, and lighting them all sets off a round of fireworks.
The top edge of modals gets a vermilion palace wall with an orange cat perched on it.

## Requirements

| | Requirement | Notes |
|---|---|---|
| React | >= 18 | peer dependency, not bundled |
| Node | >= 18 | only needed for development and building |
| Browser | Chrome 64+ / Firefox 69+ / Safari 13.1+ | lower bound comes from `ResizeObserver` |

The browser side uses Canvas 2D, `ResizeObserver`, `MutationObserver`, and `matchMedia`.
Web Audio is optional — if the browser doesn't support it, sound is skipped silently and everything else works.

Server-side rendering is not supported: the scene needs a real DOM to mount its canvas. Put it somewhere
that only renders on the client (in Next.js, use `dynamic(..., { ssr: false })`).

## Installation

```bash
npm install @wangchenran/festive-decor
```

Or install straight from the repository:

```bash
npm install github:wangchenran/festive-decor
```

Installing from the repository builds once on your machine, so you need a local environment that can
run `npm run build`.

## Quick start

Mount one in your app's root component; it decides on its own whether to show and which theme to use,
based on today's date:

```tsx
import { FestiveDecor } from '@wangchenran/festive-decor';

function App() {
  return (
    <>
      <YourApp />
      <FestiveDecor />
    </>
  );
}
```

Force a theme (ignoring the date), or turn it off entirely:

```tsx
<FestiveDecor theme="christmas" />
<FestiveDecor theme="spring_festival" />
<FestiveDecor theme={null} />
```

## `<FestiveDecor>`

| Prop | Type | Default | Description |
|---|---|---|---|
| `theme` | `'auto' \| 'christmas' \| 'spring_festival' \| null` | `'auto'` | `'auto'` picks by date; `null` turns everything off; the other two apply regardless of date |
| `modalSelector` | `string` | `'.ant-modal-content'` | The modal element to decorate, see below |
| `siderSelector` | `string` | `'.ant-layout-sider'` | Sidebar; the Spring Festival hutong is not drawn over it, see below |
| `zIndex` | `number` | `100` | Stacking order of the full-screen scene |

`zIndex` defaults to 100: above page content, below most UI libraries' overlays (Ant Design's
Modal/Drawer start at 1000). Raise it too high and snow will drift in front of modals.

## Using just part of it

The scenes and modal decorations can each be used on their own, without going through `FestiveDecor`:

```tsx
import { ChristmasScene, SpringFestivalScene, ModalSnow, ModalEave } from '@wangchenran/festive-decor';

<ChristmasScene zIndex={50} />        {/* just the full-screen scene */}
<ModalEave selector=".my-modal" />    {/* just the modal decoration */}
```

Once a modal decoration is mounted, **every** modal in the page matching the selector gets decorated —
including ones opened via static methods (like antd's `Modal.confirm`) that have no call site to modify.
It works by scanning the DOM with a `MutationObserver`; you don't need to wrap any component.

## Using another UI library

The default selectors are Ant Design's. To switch, the target element needs two things, otherwise the
decoration gets clipped — it relies on negative `top` / `left` to reach above the modal's top edge:

- The target element is `position: relative` (or any non-`static` position)
- It does not have `overflow: hidden`

Some reference values:

| UI library | Selector |
|---|---|
| Ant Design | `.ant-modal-content` (default) |
| Material UI | `.MuiDialog-paper` |
| Element Plus | `.el-dialog` |
| Your own component | Add a class to the modal, e.g. `.my-modal` |

The demo uses its own `.demo-modal`; `demo/styles.css` has the few styles it needs.

**Sidebar** (`siderSelector`): the Spring Festival hutong is not drawn over the sidebar. This isn't just
aesthetic — lanterns have to be "all lit" to trigger fireworks, and lanterns hidden behind the sidebar
can neither be seen nor clicked, so they'd never all be counted. If your page has no sidebar, ignore this;
if no element matches, it's treated as absent and the hutong fills the screen.

**One thing you can't switch**: the Christmas modal's icicles avoid the title text and close button, and
that measurement is hard-coded to antd's `.ant-modal-title` / `.ant-modal-close`. With another library
the forbidden zones aren't detected, so icicles may hang right over the title — purely cosmetic, nothing
functional breaks. Open an issue if you need it.

## Schedule

With `theme="auto"`, the date is judged by the browser's local time — users celebrate in whichever timezone they're in.

| Theme | Season |
|---|---|
| Christmas | Dec 18 – Jan 2 of the following year, inclusive |
| Spring Festival | Two weeks before New Year's Eve (15 days before lunar New Year's Day) – Lantern Festival, inclusive |

The lunar calendar relies on astronomical new moons, which can't be computed accurately at runtime with a
formula, so it's baked into a table (`LUNAR_NEW_YEAR_DATES`, **covering 2026–2040**, cross-checked year by
year against Python's `lunardate` library).

**Once the table runs out, Spring Festival no longer triggers automatically**: `resolveByDate` returns
`null` for it. Passing `theme="spring_festival"` explicitly ignores the table and works at any time.
PRs extending the table are welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md#续农历日期表) (in Chinese).

If you'd rather control the timing yourself, these functions are exported too:

```tsx
import { resolveByDate, isChristmasSeason, isSpringFestivalSeason } from '@wangchenran/festive-decor';

resolveByDate();                      // 'christmas' | 'spring_festival' | null
isChristmasSeason(new Date());        // boolean
```

If a page stays open across a season boundary, `FestiveDecor` recomputes every 30 minutes on its own;
no refresh needed.

## Accessibility

- The canvas is `pointer-events: none` and swallows no clicks; page interaction works as usual.
  In-scene interaction listens on `window` itself rather than relying on canvas events
- The canvas has `aria-hidden`; it's purely decorative and isn't read by assistive technology
- **When the system's "reduce motion" is on**: under `theme="auto"` the full-screen scene doesn't render
  at all. It's not a single frozen frame — the scene is animation by nature, and freezing on the first
  frame reads as "everything is there but nothing moves", which looks broken. If you pass `theme`
  explicitly it plays as usual; that's the caller explicitly asking for this decoration
- The static shapes of modal decorations still show; only the motion inside them stops

## Known limitations

- **No SSR**, see "Requirements" above
- The full-screen scene repaints a full-screen canvas every frame, which uses some CPU on low-end devices.
  If that's a concern, use only the modal decorations
- Modal decorations depend on the target element's positioning and overflow behavior, see "Using another UI library"
- The lunar date table runs to 2040, see "Schedule"

## Contributing

Development commands, code structure, and how to extend the lunar date table are in
[CONTRIBUTING.md](./CONTRIBUTING.md) (in Chinese).

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=wangchenran/festive-decor&type=Date)](https://star-history.com/#wangchenran/festive-decor&Date)

## License

MIT
