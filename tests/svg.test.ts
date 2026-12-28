import { expect, it } from 'vitest';
import {
	bands,
	corners,
	frames,
	growVine,
	ornamentSvg,
	patterns,
	vineInput,
	VINES,
	type OrnamentOptions,
	type Point
} from '../src/index.js';

const size = { width: 240, height: 160 };
const kinds = <K extends string>(family: Record<K, unknown>) =>
	Object.keys(family) as K[];

it('draws every kind without a broken coordinate', () => {
	const all: OrnamentOptions[] = [
		...kinds(frames).map((frame) => ({ frame })),
		...kinds(bands).map((band) => ({ band })),
		...kinds(corners).map((corner) => ({ corner })),
		...kinds(patterns).map((ground) => ({ ground }))
	];
	for (const options of all)
		expect(ornamentSvg(options, size), JSON.stringify(options)).not.toMatch(
			/NaN|Infinity|undefined/
		);
});

it('uses the default for an option passed as undefined', () => {
	expect(ornamentSvg({ frame: undefined, gap: undefined }, size)).toBe(
		ornamentSvg({}, size)
	);
});

it('does not let an option write markup', () => {
	const weight = '"/><script>' as unknown as number;
	expect(ornamentSvg({ ground: 'hatch', weight }, size)).not.toContain(
		'<script'
	);
});

it.each(kinds(VINES))('grows %s the same way from the same seed', (name) => {
	const input = vineInput({ vine: VINES[name], seed: 'a' }, size);
	const vine = growVine(input);
	expect(vine.body.shapes).not.toBe('');
	expect(growVine(input)).toEqual(vine);
	expect(growVine({ ...input, seed: 'b' })).not.toEqual(vine);
});

it('keeps the vine clear of the content', () => {
	const [x0, y0, x1, y1] = [70, 50, 170, 110];
	const content: Point[] = [
		[x0, y0],
		[x1, y0],
		[x1, y1],
		[x0, y1]
	];
	const { body } = growVine(
		vineInput({ vine: VINES.kelmscott, clear: 10 }, size, [content])
	);
	const points = [...body.shapes.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)];
	expect(points.length).toBeGreaterThan(100);
	for (const [, x, y] of points)
		expect(+x > x0 && +x < x1 && +y > y0 && +y < y1).toBe(false);
});
