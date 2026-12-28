# Vinework

Procedural ornament for any element: frames, bands, corners, patterned grounds, and vines that grow
round the content. It's drawn as SVG behind the element's content and has no dependencies.

**[Try it in your browser](https://vinework.pages.dev)**: change every setting and colour, and
edit the text to see the vine regrow.

![A card framed in rope and filled with a vine. The vine regrows round the text as it is typed, then again as the card narrows and widens.](docs/regrow.gif)

```ts
import { ornament, VINES } from 'vinework';

const remove = ornament({
	band: 'rope',
	vine: VINES.kelmscott,
	seed: 'lesson-12'
})(element);
```

`ornament(options)` returns a function that takes an element and returns its cleanup, so it fits
frameworks as it is.

```svelte
<article {@attach ornament({ band: 'rope', seed: lesson.id })}>…</article>
```

```tsx
// React 19. Memoize it, or every render draws it again.
const ref = useMemo(
	() => ornament({ band: 'rope', seed: lesson.id }),
	[lesson.id]
);
return <article ref={ref}>…</article>;
```

The ornament follows the element's size, and the vine regrows when its content changes. The same
seed, size and content grow the same vine.

## Styles

Ten vines come ready to use, such as `vine: VINES.ratdolt`. On a solid ground, use
`ground: 'solid'` and `vine: { ...VINES.tile, fill: 'paper' }`.

<picture>
	<source media="(prefers-color-scheme: dark)" srcset="docs/vines-dark.png" />
	<img src="docs/vines-light.png" alt="Cards showing each vine: kelmscott, ratdolt, engraved, penwork, tile, nouveau, klimt, seedHeads, pointille and frost, then kelmscott and tile on a solid ground." />
</picture>

Frames, bands, corners and grounds combine freely, such as
`{ frame: 'octagon', band: 'laurel', ground: 'asanoha', corner: 'quarter' }`.

<picture>
	<source media="(prefers-color-scheme: dark)" srcset="docs/frames-dark.png" />
	<img src="docs/frames-light.png" alt="Six cards, each with a different frame, band, corner and patterned ground." />
</picture>

See them all, and mix your own, in the
[playground](https://vinework.pages.dev).

## Styling

| Property            | Colours                               | Default             |
| ------------------- | ------------------------------------- | ------------------- |
| `--ornament-ink`    | rules, bands, corners and vines       | `currentColor`      |
| `--ornament-ground` | the ground pattern                    | the ink at 15%      |
| `--ornament-paper`  | veins, and vines with `fill: 'paper'` | the page's `Canvas` |

Set `--ornament-paper` to the element's background.

The element keeps its own padding. `fieldInset(options)` is how far in the frame reaches.

## Good to know

- The vine keeps clear of text, media and form controls. Add `data-ornament-keep` to keep it off a
  whole box.
- `<img>`, `<input>` and other elements without children need a wrapper.
- The ornament is the element's last child, so `:last-child` styles on its content won't match.
- `print: false` leaves out the SVG filter, for pages with many ornaments.

## Without a browser

```ts
const size = { width: 1200, height: 630 };
const options = { ground: 'seigaiha', vine: VINES.ratdolt } as const;
const svg = ornamentSvg(options, size, growVine(vineInput(options, size)));
```

## Development

`npm test`, `npm run check` and `npm run lint` check the code. `npm run dev` opens the
playground locally, and `npm run deploy` publishes it to Cloudflare Pages.

## Credits

The ornament and its growth algorithm are ported from
[INITIĀLIS](https://github.com/azlen/initialis) by Azlen Elza. See
[THIRD-PARTY.md](THIRD-PARTY.md).
