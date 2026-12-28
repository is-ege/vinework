/*
 * Ornament kinds, ported from INITIĀLIS by Azlen Elza (MIT, https://github.com/azlen/initialis).
 * A kind only returns geometry; whoever draws it picks the colour. Each family is a record of
 * kinds, so a new one is a new entry and its name joins the family's type.
 */

import {
	circlePoly,
	offsetPolygon,
	polyLength,
	resample,
	TAU,
	type Box,
	type Geometry,
	type Point
} from './geometry.js';
import { blade } from './plants.js';

// --- patterns: line work laid over a box, clipped to a shape by whoever draws it ---------------

type PatternContext = {
	out: Geometry;
	/** px between neighbouring lines */
	s: number;
	/** angle in radians */
	a: number;
	weight: number;
	/** middle of the box, and a radius that covers it */
	cx: number;
	cy: number;
	R: number;
	/** a point (u along the angle, v across it) from the middle */
	P: (u: number, v: number) => Point;
	hatch: (angle: number, wavy: boolean) => void;
	circle: (u: number, v: number, rad: number) => Point[];
};

export const patterns = {
	// a flat field, for vines drawn in the paper colour the way the woodcut originals are
	solid: ({ P, R, out }) =>
		out.polys.push([P(-R, -R), P(R, -R), P(R, R), P(-R, R)]),
	hatch: ({ a, hatch }) => hatch(a, false),
	grid: ({ a, hatch }) => {
		hatch(a, false);
		hatch(a + Math.PI / 2, false);
	},
	waves: ({ a, hatch }) => hatch(a, true),
	dots: ({ s, R, P, out, weight }) => {
		const rad = Math.max(0.6, weight * 0.5);
		let row = 0;
		for (let v = -R; v <= R; v += s * 0.87, row++)
			for (let u = -R + ((row % 2) * s) / 2; u <= R; u += s)
				out.dots.push([...P(u, v), rad]);
	},
	checker: ({ s, R, P, out }) => {
		for (let i = Math.floor(-R / s); i * s <= R; i++)
			for (let j = Math.floor(-R / s); j * s <= R; j++) {
				if ((i + j) & 1) continue;
				const u = i * s;
				const v = j * s;
				out.polys.push([P(u, v), P(u + s, v), P(u + s, v + s), P(u, v + s)]);
			}
	},
	// diamond lattice with a dot in every cell
	diaper: ({ s, a, R, P, out, weight, hatch }) => {
		hatch(a + Math.PI / 4, false);
		hatch(a - Math.PI / 4, false);
		const d = (s / Math.SQRT2) * 2;
		for (let i = Math.floor(-R / d); i * d <= R; i++)
			for (let j = Math.floor(-R / d); j * d <= R; j++)
				out.dots.push([...P(i * d, j * d), Math.max(1, weight * 1.1)]);
	},
	scales: ({ s, R, P, out }) => {
		let row = 0;
		for (let v = -R; v <= R; v += s * 0.5, row++)
			for (let u = -R + ((row % 2) * s) / 2; u <= R; u += s)
				out.lines.push(
					Array.from({ length: 13 }, (_, k) => {
						const t = (Math.PI * k) / 12;
						return P(u + (Math.cos(t) * s) / 2, v + (Math.sin(t) * s) / 2);
					})
				);
	},
	// blue ocean waves 青海波: fans of rings in rows half a fan high, each hiding the row behind
	seigaiha: ({ s, R, P, out }) => {
		const rad = 3.6 * s;
		const dx = 2 * rad;
		const dy = rad / 2;
		const rows = Math.ceil(R / dy) + 2;
		const cols = Math.ceil(R / dx) + 2;
		for (let j = -rows; j <= rows; j++)
			for (let i = -cols; i <= cols; i++) {
				const u0 = i * dx + (j & 1 ? rad : 0);
				const v0 = j * dy;
				const front: Point[] = [];
				for (let jj = j + 1; jj <= j + 2; jj++)
					for (let ii = i - 2; ii <= i + 2; ii++)
						front.push([ii * dx + (jj & 1 ? rad : 0), jj * dy]);
				for (let rr = rad; rr > 0.3 * s; rr -= s) {
					const n = Math.max(16, Math.ceil(rr * 0.8));
					let run: Point[] = [];
					for (let k = 0; k <= n; k++) {
						const t = Math.PI + (Math.PI * k) / n;
						const u = u0 + Math.cos(t) * rr;
						const v = v0 + Math.sin(t) * rr;
						if (
							front.some(
								([fu, fv]) => (u - fu) ** 2 + (v - fv) ** 2 < rad * rad
							)
						) {
							if (run.length > 1) out.lines.push(run);
							run = [];
						} else run.push(P(u, v));
					}
					if (run.length > 1) out.lines.push(run);
				}
			}
	},
	// hemp leaf 麻の葉: a triangle lattice with every triangle's corners tied to its middle
	asanoha: ({ s, R, P, out }) => {
		const L = 3 * s;
		const h = (L * Math.sqrt(3)) / 2;
		const n = Math.ceil(R / h) + 2;
		const at = (i: number, j: number): Point => [i * L + (j * L) / 2, j * h];
		for (let j = -n; j <= n; j++)
			for (let i = -n - Math.ceil(n / 2); i <= n + Math.ceil(n / 2); i++) {
				const [u, v] = at(i, j);
				if (Math.abs(u) > R + L || Math.abs(v) > R + L) continue;
				const A = at(i, j);
				const B = at(i + 1, j);
				const C = at(i, j + 1);
				const D = at(i + 1, j + 1);
				out.lines.push([P(...C), P(...A), P(...B), P(...C)]);
				for (const T of [
					[A, B, C],
					[B, D, C]
				]) {
					const m: Point = [
						(T[0][0] + T[1][0] + T[2][0]) / 3,
						(T[0][1] + T[1][1] + T[2][1]) / 3
					];
					for (const q of T) out.lines.push([P(...q), P(...m)]);
				}
			}
	},
	// tortoiseshell 亀甲: hexagons, each with a second inside
	kikko: ({ s, R, P, out }) => {
		const rad = 2.4 * s;
		const w = Math.sqrt(3) * rad;
		const n = Math.ceil(R / (1.5 * rad)) + 2;
		const hex = (u: number, v: number, rr: number) =>
			Array.from({ length: 7 }, (_, k) => {
				const t = Math.PI / 6 + (k * Math.PI) / 3;
				return P(u + Math.cos(t) * rr, v + Math.sin(t) * rr);
			});
		for (let j = -n; j <= n; j++)
			for (let i = -n; i <= n; i++) {
				const u = i * w + (j & 1 ? w / 2 : 0);
				const v = j * 1.5 * rad;
				if (Math.abs(u) > R + w || Math.abs(v) > R + w) continue;
				out.lines.push(hex(u, v, rad), hex(u, v, rad - s * 0.8));
			}
	},
	// seven treasures 七宝: circles on a diagonal lattice, each overlapping its four neighbours
	shippo: ({ s, R, out, circle }) => {
		const rad = 2.4 * s;
		const n = Math.ceil(R / rad) + 1;
		for (let j = -n; j <= n; j++)
			for (let i = -n; i <= n; i++)
				if (!((i + j) & 1)) out.lines.push(circle(i * rad, j * rad, rad));
	},
	// thunder frets 雷纹: a square spiral in every tile, turning the other way in the next
	frets: ({ s, R, P, out }) => {
		const T = 7 * s;
		const n = Math.ceil(R / T) + 1;
		const D = [
			[1, 0],
			[0, 1],
			[-1, 0],
			[0, -1]
		];
		for (let j = -n; j <= n; j++)
			for (let i = -n; i <= n; i++) {
				const flip = (i + j) & 1 ? -1 : 1;
				const pts = [P(i * T, j * T)];
				let u = 0;
				let v = 0;
				let len = s;
				let dir = 0;
				while (len < T - s * 1.2) {
					for (let rep = 0; rep < 2 && len < T - s * 1.2; rep++) {
						u += D[dir][0] * len * flip;
						v += D[dir][1] * len;
						pts.push(P(i * T + u, j * T + v));
						dir = (dir + 1) % 4;
					}
					len += s;
				}
				out.lines.push(pts);
			}
	}
} satisfies Record<string, (k: PatternContext) => void>;

export type PatternKind = keyof typeof patterns;

export function patternGeometry(
	kind: PatternKind,
	box: Box,
	{ spacing, angle, weight }: { spacing: number; angle: number; weight: number }
) {
	const s = Math.max(2, spacing);
	const a = (angle * Math.PI) / 180;
	const cx = box.x + box.w / 2;
	const cy = box.y + box.h / 2;
	const R = Math.hypot(box.w, box.h) / 2 + s * 2;
	const out: Geometry = { polys: [], lines: [], dots: [] };
	const at =
		(ang: number) =>
		(u: number, v: number): Point => [
			cx + Math.cos(ang) * u - Math.sin(ang) * v,
			cy + Math.sin(ang) * u + Math.cos(ang) * v
		];
	const P = at(a);
	const hatch = (ang: number, wavy: boolean) => {
		const turn = at(ang);
		const steps = wavy ? Math.ceil((2 * R) / (s * 0.5)) : 1;
		for (let d = -R; d <= R; d += s)
			out.lines.push(
				Array.from({ length: steps + 1 }, (_, i) => {
					const u = -R + (2 * R * i) / steps;
					return turn(
						u,
						d + (wavy ? Math.sin((u / (s * 2.2)) * Math.PI) * s * 0.32 : 0)
					);
				})
			);
	};
	const circle = (u: number, v: number, rad: number) => {
		const n = Math.max(10, Math.ceil(rad * 0.7) + 8);
		return Array.from({ length: n + 1 }, (_, i) =>
			P(u + Math.cos((i / n) * TAU) * rad, v + Math.sin((i / n) * TAU) * rad)
		);
	};
	patterns[kind]({ out, s, a, weight, cx, cy, R, P, hatch, circle });
	// Kinds cover a disc round the box, so they can turn to any angle; most of that misses the box
	const reaches = (pts: Point[], pad: number) => {
		let x0 = Infinity;
		let y0 = Infinity;
		let x1 = -Infinity;
		let y1 = -Infinity;
		for (const [x, y] of pts) {
			x0 = Math.min(x0, x);
			y0 = Math.min(y0, y);
			x1 = Math.max(x1, x);
			y1 = Math.max(y1, y);
		}
		return (
			x1 >= box.x - pad &&
			x0 <= box.x + box.w + pad &&
			y1 >= box.y - pad &&
			y0 <= box.y + box.h + pad
		);
	};
	return {
		polys: out.polys.filter((poly) => reaches(poly, 0)),
		lines: out.lines.filter((line) => reaches(line, weight)),
		dots: out.dots.filter(([x, y, r]) => reaches([[x, y]], r))
	};
}

// --- frames: the outline the rules are drawn on ------------------------------------------------

export const frames = {
	rect: ({ x, y, w, h }) => [
		[x, y],
		[x + w, y],
		[x + w, y + h],
		[x, y + h]
	],
	rounded: ({ x, y, w, h }) => {
		const r = Math.min(14, w / 4, h / 4);
		const pts: Point[] = [];
		const arc = (ax: number, ay: number, a0: number) => {
			for (let i = 0; i <= 8; i++) {
				const a = a0 + ((Math.PI / 2) * i) / 8;
				pts.push([ax + Math.cos(a) * r, ay + Math.sin(a) * r]);
			}
		};
		arc(x + w - r, y + r, -Math.PI / 2);
		arc(x + w - r, y + h - r, 0);
		arc(x + r, y + h - r, Math.PI / 2);
		arc(x + r, y + r, Math.PI);
		return pts;
	},
	octagon: ({ x, y, w, h }) => {
		const c = Math.min(16, w / 4, h / 4);
		return [
			[x + c, y],
			[x + w - c, y],
			[x + w, y + c],
			[x + w, y + h - c],
			[x + w - c, y + h],
			[x + c, y + h],
			[x, y + h - c],
			[x, y + c]
		];
	},
	// shallow bumps of about the same width whatever the side's length
	scallop: ({ x, y, w, h }) => {
		const pts: Point[] = [];
		const side = (ax: number, ay: number, bx: number, by: number) => {
			const L = Math.hypot(bx - ax, by - ay);
			const n = Math.max(2, Math.round(L / 26));
			const nx = (by - ay) / L;
			const ny = -(bx - ax) / L;
			for (let k = 0; k < n * 12; k++) {
				const t = k / (n * 12);
				const bump = Math.sin(((k % 12) / 12) * Math.PI) * 4;
				pts.push([
					ax + (bx - ax) * t + nx * bump,
					ay + (by - ay) * t + ny * bump
				]);
			}
		};
		side(x, y, x + w, y);
		side(x + w, y, x + w, y + h);
		side(x + w, y + h, x, y + h);
		side(x, y + h, x, y);
		return pts;
	}
} satisfies Record<string, (box: Box) => Point[]>;

export type FrameKind = keyof typeof frames;

/** The frame's stack, from the edge in: margin, outer rule, gap (where a band runs), inner rule. */
export type FrameRules = {
	margin: number;
	outer: number;
	gap: number;
	inner: number;
};

export const frameRules = ({
	margin = 6,
	outer = 1.5,
	gap = 9,
	inner = 1
}: Partial<FrameRules> = {}): FrameRules => ({ margin, outer, gap, inner });

/** How far in from the edge the field (what the inner rule encloses) starts: the padding content needs. */
export function fieldInset(rules?: Partial<FrameRules>) {
	const { margin, outer, gap, inner } = frameRules(rules);
	return margin + outer + gap + inner;
}

export function frameLayout(
	kind: FrameKind,
	width: number,
	height: number,
	rules: FrameRules
) {
	const { margin, outer, gap, inner } = rules;
	const base = frames[kind]({
		x: margin,
		y: margin,
		w: width - 2 * margin,
		h: height - 2 * margin
	});
	return {
		rules: [
			{ pts: offsetPolygon(base, outer / 2), width: outer },
			{ pts: offsetPolygon(base, outer + gap + inner / 2), width: inner }
		].filter((rule) => rule.width > 0),
		band: { path: offsetPolygon(base, outer + gap / 2), width: gap },
		field: offsetPolygon(base, fieldInset(rules) - margin)
	};
}

// --- bands: ornament running round the closed path between the rules --------------------------

type BandContext = {
	out: Geometry;
	/** the band's width */
	w: number;
	/** points every `step` round the path, each with the direction there */
	along: (step: number) => { x: number; y: number; a: number }[];
};

/** A point `o` across the band from p (positive: to the path's left). */
const across = (p: { x: number; y: number; a: number }, o: number): Point => [
	p.x - Math.sin(p.a) * o,
	p.y + Math.cos(p.a) * o
];

/** A w × h rectangle centred on p, turned with the path; offset `o` across it. */
const tile = (
	p: { x: number; y: number; a: number },
	hw: number,
	hh: number,
	o = 0
): Point[] => {
	const c = Math.cos(p.a);
	const s = Math.sin(p.a);
	const [x, y] = across(p, o);
	return [
		[x - c * hw + s * hh, y - s * hw - c * hh],
		[x + c * hw + s * hh, y + s * hw - c * hh],
		[x + c * hw - s * hh, y + s * hw + c * hh],
		[x - c * hw - s * hh, y - s * hw + c * hh]
	];
};

export const bands = {
	beads: ({ out, along, w }) => {
		for (const p of along(w * 1.05)) out.dots.push([p.x, p.y, w * 0.34]);
	},
	pearls: ({ out, along, w }) => {
		along(w * 0.9).forEach((p, i) =>
			out.dots.push([p.x, p.y, i % 2 ? w * 0.16 : w * 0.34])
		);
	},
	dots: ({ out, along, w }) => {
		for (const p of along(w * 0.6)) out.dots.push([p.x, p.y, w * 0.12]);
	},
	dentil: ({ out, along, w }) => {
		for (const p of along(w * 0.9)) out.polys.push(tile(p, w * 0.22, w * 0.42));
	},
	checker: ({ out, along, w }) => {
		along(w * 0.5).forEach((p, i) =>
			out.polys.push(tile(p, w * 0.25, w * 0.25, (i % 2 ? 1 : -1) * w * 0.25))
		);
	},
	zigzag: ({ out, along, w }) => {
		const pts = along(w * 0.7).map((p, i) =>
			across(p, (i % 2 ? 1 : -1) * w * 0.38)
		);
		out.lines.push([...pts, pts[0]]);
	},
	wave: ({ out, along, w }) => {
		const pts = along(w * 0.18).map((p, i) =>
			across(p, Math.sin(i * 0.18 * Math.PI * 0.95) * w * 0.34)
		);
		out.lines.push([...pts, pts[0]]);
	},
	// a twisted rope: short S-strokes leaning along the band
	rope: ({ out, along, w }) => {
		for (const p of along(w * 0.55)) {
			const c = Math.cos(p.a);
			const s = Math.sin(p.a);
			out.lines.push(
				Array.from({ length: 9 }, (_, i): Point => {
					const t = i / 8 - 0.5;
					const u = t * w * 0.62 + Math.sin(t * Math.PI) * w * 0.1;
					const v = t * w * 0.92;
					return [p.x + c * u - s * v, p.y + s * u + c * v];
				})
			);
		}
	},
	// laurel: leaves along the band, by turns to either side
	laurel: ({ out, along, w }) => {
		along(w * 0.75).forEach((p, i) => {
			const sd = i % 2 ? 1 : -1;
			out.polys.push(
				blade('lance', {
					x: p.x,
					y: p.y,
					dir: p.a + sd * 0.6,
					len: w * 0.8,
					width: 0.42,
					bend: -sd * 0.3,
					steps: 10
				}).outline
			);
		});
	}
} satisfies Record<string, (k: BandContext) => void>;

export type BandKind = keyof typeof bands;

export function bandGeometry(kind: BandKind, path: Point[], w: number) {
	const out: Geometry = { polys: [], lines: [], dots: [] };
	const L = polyLength([...path, path[0]]);
	const along = (step: number) => {
		const pts = resample(path, L / Math.max(8, Math.round(L / step)), true);
		return pts.map(([x, y], i) => {
			const p0 = pts[(i - 1 + pts.length) % pts.length];
			const p1 = pts[(i + 1) % pts.length];
			return { x, y, a: Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) };
		});
	};
	bands[kind]({ out, along, w });
	return out;
}

// --- corners: something small in each corner of the field --------------------------------------

type CornerContext = {
	out: Geometry;
	/** each corner's middle (cx, cy) and which way is in from it (sx, sy: ±1) */
	corners: [number, number, number, number][];
	s: number;
};

export const corners = {
	dots: ({ out, corners, s }) => {
		for (const [cx, cy] of corners) out.dots.push([cx, cy, s * 0.45]);
	},
	squares: ({ out, corners, s }) => {
		for (const [cx, cy, sx, sy] of corners) {
			const x = cx - sx * s;
			const y = cy - sy * s;
			const q = s * 1.28;
			out.polys.push([
				[x, y],
				[x + sx * q, y],
				[x + sx * q, y + sy * q],
				[x, y + sy * q]
			]);
		}
	},
	quarter: ({ out, corners, s }) => {
		for (const [cx, cy, sx, sy] of corners) {
			const x = cx - sx * s;
			const y = cy - sy * s;
			out.polys.push([
				[x, y],
				...Array.from({ length: 13 }, (_, i): Point => {
					const a = ((i / 12) * Math.PI) / 2;
					return [
						x + sx * Math.cos(a) * s * 1.8,
						y + sy * Math.sin(a) * s * 1.8
					];
				})
			]);
		}
	},
	rosettes: ({ out, corners, s }) => {
		for (const [cx, cy] of corners) {
			for (let i = 0; i < 6; i++) {
				const a = (i / 6) * TAU;
				out.polys.push(
					blade('petal', {
						x: cx + Math.cos(a) * s * 0.25,
						y: cy + Math.sin(a) * s * 0.25,
						dir: a,
						len: s * 0.75,
						width: 1.1,
						bend: 0,
						steps: 10
					}).outline
				);
			}
			out.polys.push(circlePoly(cx, cy, s * 0.2));
		}
	}
} satisfies Record<string, (k: CornerContext) => void>;

export type CornerKind = keyof typeof corners;

export function cornerGeometry(kind: CornerKind, field: Point[], s: number) {
	const out: Geometry = { polys: [], lines: [], dots: [] };
	let x0 = Infinity;
	let y0 = Infinity;
	let x1 = -Infinity;
	let y1 = -Infinity;
	for (const [x, y] of field) {
		x0 = Math.min(x0, x);
		y0 = Math.min(y0, y);
		x1 = Math.max(x1, x);
		y1 = Math.max(y1, y);
	}
	const mx = (x0 + x1) / 2;
	const my = (y0 + y1) / 2;
	// where each diagonal from the middle meets the field's edge, pulled back in by the size
	const hit = (dx: number, dy: number): Point => {
		let best = Infinity;
		for (let i = 0; i < field.length; i++) {
			const [ax, ay] = field[i];
			const [bx, by] = field[(i + 1) % field.length];
			const ex = bx - ax;
			const ey = by - ay;
			const den = dx * ey - dy * ex;
			if (Math.abs(den) < 1e-9) continue;
			const t = ((ax - mx) * ey - (ay - my) * ex) / den;
			const u = ((ax - mx) * dy - (ay - my) * dx) / den;
			if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t);
		}
		const t = best - (s * 1.42) / Math.hypot(dx, dy);
		return [mx + dx * t, my + dy * t];
	};
	const list = (
		[
			[-1, -1],
			[1, -1],
			[1, 1],
			[-1, 1]
		] as const
	).map(([dx, dy]): [number, number, number, number] => {
		const [cx, cy] = hit(dx * (x1 - x0), dy * (y1 - y0));
		return [cx, cy, -dx, -dy];
	});
	corners[kind]({ out, corners: list, s });
	return out;
}

// --- printing: how the ornament's ink met the paper ---------------------------------------------

/** In the original's units (1000 to the drawing); frequencies are sized by them, amplitudes by scale. */
export type PrintStyle = {
	/** a hand's wobble in the drawing, and the size of its waves */
	wobble: number;
	wobbleScale: number;
	/** rough, ragged edges where the ink met the paper, and the size of each */
	rough: number;
	roughScale: number;
	edge: number;
	edgeScale: number;
	/** flecks where the ink didn't take, and how uneven its density is (0..1) */
	speckle: number;
	mottle: number;
	/** how far the second printing sits off the first */
	misreg: number;
};

/** A fine press on good paper: lightly rough, slightly uneven, in register. */
export const PRINT_DEFAULT: PrintStyle = {
	wobble: 0,
	wobbleScale: 70,
	rough: 0.25,
	roughScale: 14,
	edge: 0.15,
	edgeScale: 6,
	speckle: 0,
	mottle: 0.1,
	misreg: 0
};

/**
 * A print as the filter draws it: displacement amplitudes in px, noise frequencies per px. Under
 * a pixel a displacement hardly registers, so any roughness at all shows a pixel's worth.
 */
export function printPixels(p: PrintStyle, scale: number, seed: number) {
	const misreg = p.misreg * 2 * scale;
	return {
		seed: seed % 1000,
		wobble: p.wobble * 3 * scale,
		wobbleFreq: 1 / (p.wobbleScale * scale),
		rough: p.rough > 0 ? Math.max(1.2, p.rough * 10 * scale) : 0,
		roughFreq: 1 / (p.roughScale * scale),
		edge: p.edge > 0 ? Math.max(0.8, p.edge * 4) : 0,
		edgeFreq: 1 / (p.edgeScale * scale),
		speckle: p.speckle,
		speckleFreq: 0.55 / scale,
		mottle: p.mottle,
		mottleFreq: 0.045 / scale,
		misreg: [
			Math.cos(Math.PI / 6) * misreg,
			Math.sin(Math.PI / 6) * misreg
		] as const
	};
}
