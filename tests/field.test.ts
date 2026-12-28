import { describe, expect, it } from 'vitest';
import { Field } from '../src/field.js';
import { simplify, type Point } from '../src/geometry.js';

const stem: [number, number, number][] = Array.from({ length: 40 }, (_, i) => [
	30 + i * 3,
	60 + Math.sin(i / 4) * 20,
	2 + (i % 5) * 0.4
]);

function grownField() {
	const field = new Field(200, 140, 4.4, 40);
	field.setBlocked(
		new Uint8Array(field.nx * field.ny).map((_, k) => (k % 97 === 0 ? 1 : 0))
	);
	return field;
}

describe('Field.replay', () => {
	it('puts a lifted stem back exactly as stamping it again would', () => {
		const lifted = grownField();
		const restamped = grownField();
		for (const field of [lifted, restamped]) {
			field.begin();
			for (const [x, y, r] of stem) field.stamp(x, y, r);
		}
		const log = lifted.detach();
		const restampLog = restamped.detach();
		lifted.lift(log);
		restamped.lift(restampLog);
		// what grows while the stem is lifted, such as its leaves
		for (const field of [lifted, restamped]) {
			field.stamp(90, 70, 12);
			field.stamp(140, 40, 6);
		}
		lifted.replay(log);
		for (const [x, y, r] of stem) restamped.stamp(x, y, r);
		expect(Array.from(lifted.d)).toEqual(Array.from(restamped.d));
		expect(lifted.biggest()).toEqual(restamped.biggest());
	});
});

describe('Field.stamp', () => {
	it('reaches as far after the biggest gap is known, and after a stem is lifted past it', () => {
		const searched = new Field(200, 140, 4.4, 40);
		const plain = new Field(200, 140, 4.4, 40);
		for (const field of [searched, plain]) {
			field.setBlocked(new Uint8Array(field.nx * field.ny));
			field.begin();
			for (const [x, y, r] of stem) field.stamp(x, y, r);
			for (let x = 0; x <= 200; x += 40)
				for (let y = 0; y <= 140; y += 35) field.stamp(x, y, 4);
			const log = field.detach();
			if (field === searched) expect(field.biggest().d).toBeLessThan(40);
			field.stamp(20, 100, 4);
			field.lift(log);
			field.stamp(100, 70, 5);
		}
		expect(Array.from(searched.d)).toEqual(Array.from(plain.d));
	});
});

describe('simplify', () => {
	it('keeps both ends and every dropped point within tolerance of the result', () => {
		const pts: Point[] = Array.from({ length: 400 }, (_, i) => [
			i * 0.25,
			Math.sin(i / 30) * 15 + Math.sin(i * 1.7) * 0.03
		]);
		const kept = simplify(pts, 0.1);
		expect(kept.length).toBeLessThan(pts.length / 2);
		expect(kept[0]).toBe(pts[0]);
		expect(kept.at(-1)).toBe(pts.at(-1));
		const toSegment = ([px, py]: Point, [ax, ay]: Point, [bx, by]: Point) => {
			const dx = bx - ax;
			const dy = by - ay;
			const u = Math.min(
				1,
				Math.max(0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))
			);
			return Math.hypot(px - ax - u * dx, py - ay - u * dy);
		};
		let s = 0;
		for (const p of pts) {
			while (pts.indexOf(kept[s + 1]) < pts.indexOf(p)) s++;
			if (kept.includes(p)) continue;
			expect(toSegment(p, kept[s], kept[s + 1])).toBeLessThanOrEqual(0.1);
		}
	});
});
