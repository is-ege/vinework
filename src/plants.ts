/*
 * Leaves and flowers for the grown ornament, ported from INITIĀLIS by Azlen Elza
 * (MIT, https://github.com/azlen/initialis). Most are built from blades: one leaf or petal along a
 * bending axis, its half width given by a profile.
 */

import { circlePoly, TAU, type Geometry, type Point } from './geometry.js';

export type Detail = 'none' | 'vein' | 'veins' | 'hatch' | 'inline';

const frac = (x: number) => x - Math.floor(x);

/** Half width (0..1) at t along a blade, on one side (side: 1 left, -1 right). */
const PROFILES = {
	lance: (t: number) => Math.pow(Math.sin(Math.PI * t), 0.9),
	willow: (t: number) => Math.pow(Math.sin(Math.PI * t), 1.2),
	ovate: (t: number) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.68)), 0.7),
	teardrop: (t: number) =>
		t < 0.68
			? Math.pow(Math.sin(((Math.PI / 2) * t) / 0.68), 0.75)
			: Math.sqrt(Math.max(0, 1 - ((t - 0.68) / 0.32) ** 2)),
	// paisley: a round bulb, then a long taper into the tail
	boteh: (t: number) =>
		t < 0.36
			? Math.sqrt(Math.max(0, 1 - ((t - 0.36) / 0.36) ** 2))
			: Math.pow(1 - (t - 0.36) / 0.64, 1.25),
	petal: (t: number) =>
		t < 0.55
			? Math.pow(t / 0.55, 0.65)
			: Math.sqrt(Math.max(0, 1 - ((t - 0.55) / 0.45) ** 2)),
	acanthus: (t: number, side: number, lobes: number, depth: number) => {
		const env = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.7);
		const f = frac(t * Math.max(1, lobes) + (side > 0 ? 0 : 0.5) + 0.15);
		const lobe =
			f < 0.78 ? Math.pow(f / 0.78, 0.6) : 1 - ((f - 0.78) / 0.22) * 0.92;
		return env * (1 - depth + depth * lobe);
	},
	oak: (t: number, side: number, lobes: number, depth: number) => {
		const env = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.6);
		const f = frac(t * Math.max(1, lobes) + (side > 0 ? 0 : 0.5));
		return env * (1 - depth * 0.6 * (1 - Math.sin(Math.PI * f)));
	}
};

export type BladeOptions = {
	x: number;
	y: number;
	dir: number;
	len: number;
	/** widest half width, as a share of the length */
	width: number;
	/** turn over the whole length, and a further turn that grows with the cube of it */
	bend: number;
	curl?: number;
	lobes?: number;
	depth?: number;
	serr?: number;
	steps?: number;
};

/** A blade's bending axis, the cheap part of it: enough to place and fit it without drawing it. */
function bladeAxis(o: BladeOptions) {
	const N = o.steps ?? 26;
	const axis: Point[] = [];
	const dirs: number[] = [];
	let x = o.x;
	let y = o.y;
	for (let i = 0; i <= N; i++) {
		const t = i / N;
		const a = o.dir + o.bend * t + (o.curl ?? 0) * t * t * t;
		axis.push([x, y]);
		dirs.push(a);
		x += (Math.cos(a) * o.len) / N;
		y += (Math.sin(a) * o.len) / N;
	}
	return { axis, dirs, W: o.len * o.width * 0.5 };
}

/** Half widths (0..1) left and right at t along a blade. */
function bladeWidths(
	shape: keyof typeof PROFILES,
	o: BladeOptions,
	t: number
): [number, number] {
	const z = o.serr ? Math.abs(Math.sin(t * Math.PI * 14)) * o.serr * 0.12 : 0;
	return [
		PROFILES[shape](t, 1, o.lobes ?? 4, o.depth ?? 0.45) + z,
		PROFILES[shape](t, -1, o.lobes ?? 4, o.depth ?? 0.45) + z
	];
}

export function blade(shape: keyof typeof PROFILES, o: BladeOptions) {
	const { axis, dirs, W } = bladeAxis(o);
	const N = axis.length - 1;
	const left: Point[] = [];
	const right: Point[] = [];
	const half: number[] = [];
	for (let i = 0; i <= N; i++) {
		const [hl, hr] = bladeWidths(shape, o, i / N);
		const nx = -Math.sin(dirs[i]);
		const ny = Math.cos(dirs[i]);
		const [ax, ay] = axis[i];
		left.push([ax + nx * hl * W, ay + ny * hl * W]);
		right.push([ax - nx * hr * W, ay - ny * hr * W]);
		half.push(Math.max(hl, hr) * W);
	}
	return {
		outline: [...left, ...right.slice().reverse().slice(1, -1)],
		axis,
		dirs,
		half,
		W
	};
}

type Blade = ReturnType<typeof blade>;

/** Veins, hatching or an inline drawn on a blade. */
function bladeDetail(b: Blade, kind: Detail) {
	const lines: Point[][] = [];
	const { axis, dirs, half } = b;
	const N = axis.length - 1;
	if (kind === 'vein' || kind === 'veins')
		lines.push(axis.slice(1, Math.round(N * 0.82)));
	if (kind === 'veins') {
		const m = Math.max(2, Math.round(N / 5));
		for (let k = 1; k <= m; k++) {
			const i = Math.round((k / (m + 1)) * N * 0.8);
			const j = Math.min(N, i + 3);
			for (const sd of [1, -1]) {
				const r = half[j] * 0.7;
				lines.push([
					axis[i],
					[
						axis[j][0] - Math.sin(dirs[j]) * sd * r,
						axis[j][1] + Math.cos(dirs[j]) * sd * r
					]
				]);
			}
		}
	}
	if (kind === 'hatch') {
		const m = Math.max(3, Math.round(N * 0.7));
		for (let k = 1; k < m; k++) {
			const i = Math.round((k / m) * N * 0.92);
			const [ax, ay] = axis[i];
			const a = dirs[i];
			const r = half[i] * 0.85;
			if (r < 1) continue;
			lines.push([
				[ax, ay],
				[
					ax - Math.sin(a) * r + Math.cos(a) * r * 0.35,
					ay + Math.cos(a) * r + Math.sin(a) * r * 0.35
				]
			]);
		}
	}
	if (kind === 'inline') {
		const at = (i: number, sd: number): Point => {
			const r = half[i] * 0.55 * sd;
			return [
				axis[i][0] - Math.sin(dirs[i]) * r,
				axis[i][1] + Math.cos(dirs[i]) * r
			];
		};
		const pts: Point[] = [];
		for (let i = 2; i <= N - 2; i++) pts.push(at(i, 1));
		for (let i = N - 2; i >= 2; i--) pts.push(at(i, -1));
		if (pts.length > 3) lines.push([...pts, pts[0]]);
	}
	return lines;
}

/** Discs [x, y, r, t] covering something, for fitting it among the rest; t is how far from its base (0..1). */
export type Cover = [number, number, number, number];

/** Discs down every `step`th point of a blade's axis, without drawing the blade. */
function bladeCover(shape: keyof typeof PROFILES, o: BladeOptions, step = 2) {
	const { axis, W } = bladeAxis(o);
	const N = axis.length - 1;
	const out: Cover[] = [];
	for (let i = 0; i <= N; i += step) {
		const [hl, hr] = bladeWidths(shape, o, i / N);
		out.push([axis[i][0], axis[i][1], Math.max(hl, hr) * W, i / N]);
	}
	return out;
}

const circleLine = (x: number, y: number, r: number) => {
	const p = circlePoly(x, y, r);
	return [...p, p[0]];
};

/** Points every `step` round a closed polygon. */
function resampleClosed(poly: Point[], step: number) {
	const out: Point[] = [];
	let carry = 0;
	for (let i = 0; i < poly.length; i++) {
		const [ax, ay] = poly[i];
		const [bx, by] = poly[(i + 1) % poly.length];
		const L = Math.hypot(bx - ax, by - ay);
		let t = step - carry;
		while (t <= L) {
			out.push([ax + ((bx - ax) * t) / L, ay + ((by - ay) * t) / L]);
			t += step;
		}
		carry = L - (t - step);
	}
	return out;
}

// --- leaves -----------------------------------------------------------------------------------

export type LeafOptions = Required<Omit<BladeOptions, 'steps'>> & {
	detail: Detail;
};
/**
 * A leaf as growth fits it: the discs it covers, and its drawing. Most tries don't fit, so the
 * drawing is only built for the one that does.
 */
export type Leaf = { cover: Cover[]; draw: () => Geometry };

const bladeLeaf =
	(shape: keyof typeof PROFILES) =>
	(o: LeafOptions): Leaf => ({
		cover: bladeCover(shape, o),
		draw: () => {
			const b = blade(shape, o);
			return { polys: [b.outline], lines: bladeDetail(b, o.detail), dots: [] };
		}
	});

/** Three or five teardrops on a short stalk. */
const foil =
	(n: number, spread: number) =>
	(o: LeafOptions): Leaf => {
		const stalk = o.len * 0.18;
		const cx = o.x + Math.cos(o.dir) * stalk;
		const cy = o.y + Math.sin(o.dir) * stalk;
		const petals = Array.from({ length: n }, (_, i) => {
			const a = o.dir + (i / (n - 1) - 0.5) * 2 * spread;
			const len = o.len * (i === (n - 1) / 2 ? 0.82 : 0.66);
			return {
				x: cx,
				y: cy,
				dir: a + o.bend * 0.3,
				len,
				width: Math.max(0.4, o.width * 0.95),
				bend: o.bend * 0.3,
				steps: 14
			};
		});
		return {
			cover: petals.flatMap((p) =>
				bladeCover('teardrop', p).map((d): Cover => [
					d[0],
					d[1],
					d[2],
					0.18 + (d[3] * p.len) / o.len
				])
			),
			draw: () => {
				const out: Geometry = { polys: [], lines: [], dots: [] };
				for (const p of petals) {
					const b = blade('teardrop', p);
					out.polys.push(b.outline);
					out.lines.push(
						...bladeDetail(b, o.detail === 'veins' ? 'vein' : o.detail)
					);
				}
				out.polys.push(
					blade('willow', {
						...o,
						len: stalk * 1.4,
						width: 0.18,
						curl: 0,
						bend: 0,
						steps: 6
					}).outline
				);
				return out;
			}
		};
	};

export const leaves = {
	acanthus: bladeLeaf('acanthus'),
	lance: bladeLeaf('lance'),
	willow: bladeLeaf('willow'),
	ovate: bladeLeaf('ovate'),
	teardrop: bladeLeaf('teardrop'),
	oak: bladeLeaf('oak'),
	// palmate, lobed, notched at the stalk
	ivy: (o) => {
		const lobes = o.lobes >= 4 ? 5 : 3;
		const R = o.len * 0.52;
		const cx = o.x + Math.cos(o.dir) * R * 0.95;
		const cy = o.y + Math.sin(o.dir) * R * 0.95;
		const M = 90;
		const edge = (i: number): Point => {
			const rel = Math.PI + (i / M) * TAU;
			const lob = Math.pow(Math.abs(Math.cos((rel * lobes) / 2)), 1.6);
			const notch = 1 - 0.55 * Math.exp(-((Math.cos(rel) + 1) * 18));
			const r = R * (0.58 + 0.42 * lob) * notch * (1 + o.width * 0.2 - 0.1);
			const a = o.dir + rel + o.bend * 0.2;
			return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
		};
		const cover: Cover[] = [[cx, cy, R * 0.55, 0.5]];
		for (let i = 0; i < M; i += 6) {
			const [px, py] = edge(i);
			cover.push([
				px + (cx - px) * 0.2,
				py + (cy - py) * 0.2,
				Math.hypot(px - cx, py - cy) * 0.2,
				0.4 + (0.6 * Math.hypot(px - o.x, py - o.y)) / (2 * R)
			]);
		}
		return {
			cover,
			draw: () => {
				const lines: Point[][] = [];
				if (o.detail === 'vein' || o.detail === 'veins')
					for (let k = 0; k < lobes; k++) {
						const a =
							o.dir + (k / (lobes - 1) - 0.5) * (lobes === 3 ? 2.1 : 3.4);
						lines.push([
							[
								o.x + Math.cos(o.dir) * R * 0.5,
								o.y + Math.sin(o.dir) * R * 0.5
							],
							[cx + Math.cos(a) * R * 0.75, cy + Math.sin(a) * R * 0.75]
						]);
					}
				return {
					polys: [Array.from({ length: M }, (_, i) => edge(i))],
					lines,
					dots: []
				};
			}
		};
	},
	trefoil: foil(3, 0.85),
	cinquefoil: foil(5, 1.25),
	fern: (o) => {
		const rachis = { ...o, width: 0.05 };
		const { axis, dirs } = bladeAxis(rachis);
		const N = axis.length - 1;
		const leaflets: { t: number; blade: BladeOptions }[] = [];
		for (let i = 2; i < N; i += 2) {
			const t = i / N;
			const L = o.len * 0.32 * Math.sin(Math.PI * (0.15 + t * 0.85));
			for (const sd of [1, -1])
				leaflets.push({
					t,
					blade: {
						x: axis[i][0],
						y: axis[i][1],
						dir: dirs[i] + sd * 0.95,
						len: L,
						width: 0.38,
						bend: sd * 0.25,
						steps: 8
					}
				});
		}
		return {
			cover: [
				...bladeCover('willow', rachis),
				...leaflets.flatMap(({ t, blade: b }) =>
					bladeCover('lance', b, 3).map((d): Cover => [d[0], d[1], d[2], t])
				)
			],
			draw: () => ({
				polys: [
					blade('willow', rachis).outline,
					...leaflets.map(({ blade: b }) => blade('lance', b).outline)
				],
				lines: [],
				dots: []
			})
		};
	},
	// a round dot on a short stalk
	dot: (o) => {
		const r = o.len * 0.24 * (0.6 + o.width * 0.7);
		const stalk = {
			...o,
			len: Math.max(1, o.len - r * 1.6),
			width: 0.1,
			curl: o.curl * 0.3,
			steps: 8
		};
		const { axis, dirs } = bladeAxis(stalk);
		const [ex, ey] = axis[axis.length - 1];
		const ea = dirs[dirs.length - 1];
		const cx = ex + Math.cos(ea) * r * 0.85;
		const cy = ey + Math.sin(ea) * r * 0.85;
		return {
			cover: [...bladeCover('willow', stalk, 3), [cx, cy, r, 0.8]],
			draw: () => ({
				polys: [blade('willow', stalk).outline, circlePoly(cx, cy, r)],
				lines: o.detail === 'none' ? [] : [circleLine(cx, cy, r * 0.5)],
				dots: []
			})
		};
	},
	// a run of dots shrinking towards the tip
	pod: (o) => {
		const { axis } = bladeAxis({ ...o, width: 0.04, steps: 30 });
		const cover: Cover[] = [];
		const r0 = o.len * 0.12 * (0.6 + o.width * 0.8);
		let along = r0 * 0.6;
		for (let k = 0; k < 9; k++) {
			const t = along / o.len;
			if (t > 1) break;
			const r = r0 * (1 - 0.65 * t);
			const [px, py] =
				axis[Math.min(axis.length - 1, Math.round(t * (axis.length - 1)))];
			cover.push([px, py, r, t]);
			along += r * 2 + Math.max(1.2, r * 0.45);
		}
		return {
			cover,
			draw: () => ({
				polys: cover.map(([x, y, r]) => circlePoly(x, y, r)),
				lines: [],
				dots: []
			})
		};
	},
	// a leaf outline traced in dots, with a dotted midrib
	dotted: (o) => ({
		cover: bladeCover('ovate', o),
		draw: () => {
			const b = blade('ovate', o);
			const ds = Math.max(3, o.len * 0.08);
			const r = Math.max(1.1, ds * 0.36);
			const polys = resampleClosed(b.outline, ds).map(([x, y]) =>
				circlePoly(x, y, r, 8)
			);
			for (let i = 3; i < b.axis.length - 3; i += 3)
				polys.push(circlePoly(b.axis[i][0], b.axis[i][1], r * 0.8, 8));
			return { polys, lines: [], dots: [] };
		}
	}),
	// paisley: a fat teardrop whose tip curls round
	comma: (o) => {
		const sd = o.curl >= 0 ? 1 : -1;
		const shape = {
			...o,
			width: Math.min(1.25, o.width * 1.8),
			curl: sd * 3.6,
			bend: sd * 0.5,
			steps: 36
		};
		return {
			cover: bladeCover('boteh', shape),
			draw: () => {
				const b = blade('boteh', shape);
				const m = b.axis[Math.round(b.axis.length * 0.3)];
				return {
					polys: [b.outline],
					lines: o.detail === 'none' ? [] : bladeDetail(b, 'inline'),
					dots: o.detail === 'none' ? [] : [[m[0], m[1], b.W * 0.18]]
				};
			}
		};
	},
	// ginkgo: a wedge with a scalloped, notched edge
	fan: (o) => {
		const stalk = { ...o, len: o.len * 0.3, width: 0.12, curl: 0, steps: 6 };
		const { axis, dirs } = bladeAxis(stalk);
		const [bx, by] = axis[axis.length - 1];
		const a0 = dirs[dirs.length - 1];
		const R = o.len * 0.72;
		const spread = 0.55 + o.width * 0.5;
		const cover = bladeCover('willow', stalk);
		for (let k = 0; k <= 4; k++) {
			const a = a0 - spread * 0.7 + (spread * 1.4 * k) / 4;
			cover.push([
				bx + Math.cos(a) * R * 0.6,
				by + Math.sin(a) * R * 0.6,
				R * 0.32,
				0.6
			]);
		}
		cover.push([
			bx + Math.cos(a0) * R * 0.3,
			by + Math.sin(a0) * R * 0.3,
			R * 0.25,
			0.4
		]);
		return {
			cover,
			draw: () => {
				const poly: Point[] = [[bx, by]];
				for (let i = 0; i <= 40; i++) {
					const t = i / 40;
					const a = a0 - spread + 2 * spread * t;
					const notch = 1 - 0.25 * Math.exp(-((t - 0.5) ** 2) * 400);
					const r =
						R * (0.9 + 0.1 * Math.abs(Math.sin(t * Math.PI * 7))) * notch;
					poly.push([bx + Math.cos(a) * r, by + Math.sin(a) * r]);
				}
				const lines: Point[][] = [];
				if (o.detail !== 'none')
					for (let k = 1; k < 6; k++) {
						const a = a0 - spread + (2 * spread * k) / 6;
						lines.push([
							[bx, by],
							[bx + Math.cos(a) * R * 0.8, by + Math.sin(a) * R * 0.8]
						]);
					}
				return {
					polys: [blade('willow', stalk).outline, poly],
					lines,
					dots: []
				};
			}
		};
	},
	// a bundle of pine needles
	needles: (o) => {
		const n = 5 + Math.round(o.width * 4);
		const needles = Array.from({ length: n }, (_, i) => {
			const f = i / (n - 1) - 0.5;
			return {
				...o,
				dir: o.dir + f * 1.1,
				len: o.len * (0.75 + 0.25 * Math.cos(f * 3)),
				width: 0.07,
				curl: o.curl * 0.4,
				steps: 10
			};
		});
		return {
			cover: needles.flatMap((b) =>
				bladeCover('willow', b, 3).map((d): Cover => [
					d[0],
					d[1],
					Math.max(d[2], 1.5),
					d[3]
				])
			),
			draw: () => ({
				polys: needles.map((b) => blade('willow', b).outline),
				lines: [],
				dots: []
			})
		};
	},
	heart: (o) => {
		const R = o.len * 0.5;
		const cx = o.x + Math.cos(o.dir) * R;
		const cy = o.y + Math.sin(o.dir) * R;
		const ca = Math.cos(o.dir);
		const sa = Math.sin(o.dir);
		return {
			cover: [
				[cx, cy, R * 0.8, 0.5],
				[cx - ca * R * 0.6, cy - sa * R * 0.6, R * 0.3, 0.2]
			],
			draw: () => ({
				polys: [
					Array.from({ length: 60 }, (_, i): Point => {
						const t = (i / 60) * TAU;
						const hx = 16 * Math.sin(t) ** 3;
						const hy =
							13 * Math.cos(t) -
							5 * Math.cos(2 * t) -
							2 * Math.cos(3 * t) -
							Math.cos(4 * t);
						const u = (-hy / 17) * R;
						const v = (hx / 17) * R * (0.7 + o.width * 0.4);
						return [cx + ca * u - sa * v, cy + sa * u + ca * v];
					})
				],
				lines: [],
				dots: []
			})
		};
	}
} satisfies Record<string, (o: LeafOptions) => Leaf>;

export type LeafKind = keyof typeof leaves;

// --- flowers ----------------------------------------------------------------------------------

export type Flower = Geometry & { radius: number };

type FlowerContext = {
	x: number;
	y: number;
	r: number;
	rot: number;
	petals: number;
	detail: Detail;
	out: Flower;
	/** n blades round the middle, from r0 out to r1 */
	ring: (
		n: number,
		r0: number,
		r1: number,
		width: number,
		shape: keyof typeof PROFILES
	) => void;
	/** for flowers on the end of a stem: its direction, and a point u along it and v across it */
	dir: number;
	P: (u: number, v: number) => Point;
};

/** Flowers that sit on the end of a stem pointing along it, rather than in a gap. */
type FlowerKindDef = { head?: true; draw: (k: FlowerContext) => void };

export const flowers = {
	rosette: {
		draw: ({ x, y, r, petals, out, ring }) => {
			ring(
				petals,
				r * 0.36,
				r,
				Math.min(1.25, 2.6 * Math.sin(Math.PI / petals) * 1.25),
				'petal'
			);
			out.polys.push(circlePoly(x, y, r * 0.27));
			if (r > 10) out.lines.push(circleLine(x, y, r * 0.15));
		}
	},
	daisy: {
		draw: ({ x, y, r, petals, out, ring }) => {
			const n = Math.max(10, Math.round(petals * 2.2));
			ring(n, r * 0.32, r, Math.min(0.5, 2.4 * Math.sin(Math.PI / n)), 'lance');
			out.polys.push(circlePoly(x, y, r * 0.25));
			for (let i = 0; i < 7; i++) {
				const q = i ? r * 0.13 : 0;
				out.dots.push([
					x + Math.cos((i / 7) * TAU) * q,
					y + Math.sin((i / 7) * TAU) * q,
					r * 0.035
				]);
			}
		}
	},
	// five petals, five more drawn over them, and a knot of seeds
	rose: {
		draw: ({ x, y, r, rot, out, ring }) => {
			ring(5, r * 0.12, r, 1.15, 'petal');
			for (let i = 0; i < 5; i++) {
				const a = rot + ((i + 0.5) / 5) * TAU;
				const b = blade('petal', {
					x: x + Math.cos(a) * r * 0.08,
					y: y + Math.sin(a) * r * 0.08,
					dir: a,
					len: r * 0.55,
					width: 1.1,
					bend: 0,
					steps: 12
				});
				out.lines.push([...b.outline, b.outline[0]]);
			}
			out.polys.push(circlePoly(x, y, r * 0.2));
			for (let i = 0; i < 6; i++) {
				const a = rot + (i / 6) * TAU;
				out.dots.push([
					x + Math.cos(a) * r * 0.1,
					y + Math.sin(a) * r * 0.1,
					r * 0.04
				]);
			}
		}
	},
	star: {
		draw: ({ x, y, r, rot, petals, out }) => {
			out.polys.push(
				Array.from({ length: petals * 2 }, (_, i): Point => {
					const a = rot + (i / (petals * 2)) * TAU;
					const q = i % 2 ? r * 0.42 : r;
					return [x + Math.cos(a) * q, y + Math.sin(a) * q];
				})
			);
			out.dots.push([x, y, r * 0.14]);
		}
	},
	// a seed head: Vogel's spiral of dots, growing outward
	phyllo: {
		draw: ({ x, y, r, rot, out }) => {
			const n = Math.min(220, Math.max(12, Math.round((r * r) / 28)));
			const step = r / Math.sqrt(n);
			for (let i = 1; i <= n; i++) {
				const q = Math.sqrt(i / n) * r * 0.92;
				const a = rot + i * 2.39996323;
				out.polys.push(
					circlePoly(
						x + Math.cos(a) * q,
						y + Math.sin(a) * q,
						step * (0.3 + 0.18 * Math.sqrt(i / n)),
						8
					)
				);
			}
		}
	},
	target: {
		draw: ({ x, y, r, out }) => {
			out.polys.push(circlePoly(x, y, r));
			for (let f = 0.78; f > 0.2; f -= 0.24)
				out.lines.push(circleLine(x, y, r * f));
			out.dots.push([x, y, r * 0.1]);
		}
	},
	burst: {
		draw: ({ x, y, r, rot, petals, out }) => {
			const n = Math.max(12, petals * 3);
			for (let i = 0; i < n; i++) {
				const a = rot + (i / n) * TAU;
				const L = r * (i % 2 ? 0.7 : 1);
				out.polys.push(
					blade('lance', {
						x: x + Math.cos(a) * r * 0.2,
						y: y + Math.sin(a) * r * 0.2,
						dir: a,
						len: L - r * 0.2,
						width: 0.2,
						bend: 0,
						steps: 8
					}).outline
				);
			}
			out.polys.push(circlePoly(x, y, r * 0.18));
		}
	},
	dotring: {
		draw: ({ x, y, r, rot, petals, out }) => {
			out.polys.push(circlePoly(x, y, r * 0.32));
			const n = Math.max(6, petals);
			const d = r * 0.72;
			const rr = Math.min(r * 0.24, ((Math.PI * d) / n) * 0.42);
			for (let i = 0; i < n; i++) {
				const a = rot + (i / n) * TAU;
				out.polys.push(
					circlePoly(x + Math.cos(a) * d, y + Math.sin(a) * d, rr)
				);
			}
		}
	},
	quatre: {
		draw: ({ x, y, r, rot, out }) => {
			for (let i = 0; i < 4; i++) {
				const a = rot + (i / 4) * TAU;
				out.polys.push(
					blade('petal', {
						x: x + Math.cos(a) * r * 0.12,
						y: y + Math.sin(a) * r * 0.12,
						dir: a,
						len: r * 0.88,
						width: 1.3,
						bend: 0,
						steps: 14
					}).outline
				);
			}
			out.polys.push(circlePoly(x, y, r * 0.18));
		}
	},
	tulip: {
		head: true,
		draw: ({ x, y, r, out, dir, detail }) => {
			const c = blade('teardrop', {
				x,
				y,
				dir,
				len: r * 1.9,
				width: 0.62,
				bend: 0,
				steps: 16
			});
			const l = blade('teardrop', {
				x,
				y,
				dir: dir - 0.42,
				len: r * 1.55,
				width: 0.55,
				bend: 0.5,
				steps: 16
			});
			const rr = blade('teardrop', {
				x,
				y,
				dir: dir + 0.42,
				len: r * 1.55,
				width: 0.55,
				bend: -0.5,
				steps: 16
			});
			out.polys.push(l.outline, rr.outline, c.outline);
			if (detail !== 'none') out.lines.push(c.axis.slice(2, 14));
			out.radius = r * 1.9;
		}
	},
	bell: {
		head: true,
		draw: ({ r, out, P, detail }) => {
			const L = r * 1.8;
			const side = (sd: number) =>
				Array.from({ length: 21 }, (_, i) =>
					P((i / 20) * L, sd * r * (0.25 + 0.55 * Math.pow(i / 20, 1.6)))
				);
			const lip = Array.from({ length: 5 }, (_, j) => {
				const k = 4 - j;
				return P(L + r * 0.22 * (k % 2 ? 0 : 1), (k / 4 - 0.5) * 2 * r * 0.8);
			});
			out.polys.push([...side(1), ...lip, ...side(-1).reverse()]);
			if (detail !== 'none')
				out.lines.push(
					[P(L * 0.25, 0), P(L * 0.95, 0)],
					[P(L * 0.3, r * 0.15), P(L * 0.95, r * 0.5)],
					[P(L * 0.3, -r * 0.15), P(L * 0.95, -r * 0.5)]
				);
			out.dots.push([...P(L + r * 0.5, 0), r * 0.1]);
			out.radius = L;
		}
	},
	bud: {
		head: true,
		draw: ({ x, y, r, out, dir, detail }) => {
			const c = blade('teardrop', {
				x,
				y,
				dir,
				len: r * 1.6,
				width: 0.6,
				bend: 0,
				steps: 14
			});
			out.polys.push(c.outline);
			for (const sd of [1, -1])
				out.polys.push(
					blade('lance', {
						x,
						y,
						dir: dir + sd * 0.55,
						len: r * 0.95,
						width: 0.35,
						bend: -sd * 0.6,
						steps: 10
					}).outline
				);
			if (detail !== 'none') out.lines.push(c.axis.slice(4, 12));
			out.radius = r * 1.6;
		}
	},
	pomegranate: {
		head: true,
		draw: ({ r, out, P }) => {
			const L = r * 1.7;
			const cu = r * 0.75;
			out.polys.push(
				Array.from({ length: 40 }, (_, i) =>
					P(
						cu + Math.cos((i / 40) * TAU) * cu,
						Math.sin((i / 40) * TAU) * cu * 0.92
					)
				),
				[
					P(L - r * 0.15, -r * 0.32),
					P(L + r * 0.25, -r * 0.42),
					P(L + r * 0.05, -r * 0.1),
					P(L + r * 0.4, 0),
					P(L + r * 0.05, r * 0.1),
					P(L + r * 0.25, r * 0.42),
					P(L - r * 0.15, r * 0.32)
				]
			);
			// seeds show through a split
			for (let i = 0; i < 9; i++)
				out.dots.push([
					...P(
						cu + (((i * 7) % 9) / 9 - 0.5) * cu * 1.1,
						(((i * 4) % 9) / 9 - 0.5) * cu * 0.9
					),
					r * 0.07
				]);
			out.radius = L + r * 0.4;
		}
	},
	thistle: {
		head: true,
		draw: ({ r, out, dir, P, detail }) => {
			out.polys.push(circlePoly(...P(r * 0.7, 0), r * 0.62, 28));
			const [tx, ty] = P(r * 0.95, 0);
			for (let i = -3; i <= 3; i++)
				out.polys.push(
					blade('willow', {
						x: tx,
						y: ty,
						dir: dir + i * 0.22,
						len: r,
						width: 0.16,
						bend: 0,
						steps: 8
					}).outline
				);
			if (detail !== 'none')
				for (let i = 0; i < 4; i++)
					out.lines.push([
						P(r * 0.3, (i - 1.5) * r * 0.3),
						P(r * 1.05, (i - 1.5) * r * 0.15)
					]);
			out.radius = r * 2;
		}
	}
} satisfies Record<string, FlowerKindDef>;

export type FlowerKind = keyof typeof flowers;

export const isHead = (kind: FlowerKind) => 'head' in flowers[kind];

export function flower(
	kind: FlowerKind,
	o: {
		x: number;
		y: number;
		r: number;
		dir: number;
		rot: number;
		petals: number;
		detail: Detail;
	}
) {
	const { x, y, r, dir, rot } = o;
	const out: Flower = { polys: [], lines: [], dots: [], radius: r };
	const ring = (
		n: number,
		r0: number,
		r1: number,
		width: number,
		shape: keyof typeof PROFILES
	) => {
		for (let i = 0; i < n; i++) {
			const a = rot + (i / n) * TAU;
			const b = blade(shape, {
				x: x + Math.cos(a) * r0,
				y: y + Math.sin(a) * r0,
				dir: a,
				len: r1 - r0,
				width,
				bend: 0,
				steps: 14
			});
			out.polys.push(b.outline);
			if (o.detail !== 'none')
				out.lines.push(
					...bladeDetail(b, o.detail === 'veins' ? 'vein' : o.detail)
				);
		}
	};
	const fx = Math.cos(dir);
	const fy = Math.sin(dir);
	const P = (u: number, v: number): Point => [
		x + fx * u - fy * v,
		y + fy * u + fx * v
	];
	flowers[kind].draw({ ...o, out, ring, P });
	return out;
}
