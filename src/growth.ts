/*
 * The growing ornament, ported from INITIĀLIS by Azlen Elza (MIT, https://github.com/azlen/initialis).
 * Stems step forward through the clearance field, curl more as they age, branch to one side, carry
 * leaves and end in curls, leaves or flowers. Then the biggest remaining gaps are filled one at a
 * time (new stems sprouting off whatever is nearest, flowers, leaves, berries) until nothing is
 * left above the density threshold.
 *
 * Growth runs in the original's units, where its tuning lives: `scale` is px per unit, so one
 * setting sizes the whole ornament. The presets in VINES are a few of the original's styles,
 * named after where those came from.
 */

import { edt, Field, type FieldLog } from './field.js';
import {
	simplify,
	svgPaths,
	TAU,
	type Dot,
	type Geometry,
	type Point
} from './geometry.js';
import {
	flower,
	isHead,
	leaves,
	type Detail,
	type Flower,
	type FlowerKind,
	type LeafKind
} from './plants.js';

export type VineStyle = {
	/** where the first stems start: sprouting into the biggest gaps, or from the region's corners or edges */
	seeds: 'gaps' | 'corners' | 'edges';
	seedCount: number;
	/** how far gap filling goes (0..1), and how often a gap gets a new stem rather than a leaf or flower */
	density: number;
	sprout: number;
	/** the gap kept between any two grown things */
	margin: number;
	stemW: number;
	taper: number;
	curl: number;
	/** how many turns a stem curls through before it stops */
	turns: number;
	undulate: number;
	wander: number;
	length: number;
	branch: number;
	maxDepth: number;
	/** how much thinner each branch is than its parent (0..1) */
	thin: number;
	/** degrees */
	branchAngle: number;
	terminal: 'curl' | 'ball' | 'leaf' | 'flower' | 'point';
	leaf: LeafKind | 'none';
	leafSize: number;
	leafEvery: number;
	leafW: number;
	lobes: number;
	lobeDepth: number;
	serr: number;
	leafCurl: number;
	/** degrees */
	leafAngle: number;
	leafSide: 'alt' | 'outer';
	fillLeaves: boolean;
	flower: FlowerKind | 'none';
	flowerChance: number;
	flowerSize: number;
	petals: number;
	berries: number;
	berrySize: number;
	dots: number;
	beads: number;
	/**
	 * what the shapes are filled with: the ink; the paper they sit on (outlined in ink, or drawn
	 * on a solid ground); or a tint of the ink under an ink outline, the original's second ink
	 */
	fill: 'ink' | 'paper' | 'tint';
	/** outline width in units, 0 for none */
	outline: number;
	detail: Detail;
	detailW: number;
	/** broad-nib thick and thin along stems (0..1), and the nib's angle in degrees */
	contrast: number;
	penAngle: number;
};

export const VINE_DEFAULTS: VineStyle = {
	seeds: 'gaps',
	seedCount: 3,
	density: 0.75,
	sprout: 0.85,
	margin: 7,
	stemW: 9,
	taper: 0.55,
	curl: 0.65,
	turns: 1.1,
	undulate: 0,
	wander: 0.25,
	length: 1,
	branch: 0.5,
	maxDepth: 3,
	thin: 0.5,
	branchAngle: 40,
	terminal: 'flower',
	leaf: 'acanthus',
	leafSize: 1,
	leafEvery: 0.55,
	leafW: 0.55,
	lobes: 4,
	lobeDepth: 0.45,
	serr: 0,
	leafCurl: 0.4,
	leafAngle: 45,
	leafSide: 'alt',
	fillLeaves: true,
	flower: 'rosette',
	flowerChance: 0.3,
	flowerSize: 1,
	petals: 6,
	berries: 0.4,
	berrySize: 1,
	dots: 0.5,
	beads: 0,
	fill: 'ink',
	outline: 0,
	detail: 'veins',
	detailW: 1.6,
	contrast: 0,
	penAngle: 35
};

export const VINES = {
	// William Morris, 1890s: acanthus scrolls, rosettes and berries
	kelmscott: {
		seedCount: 4,
		density: 0.88,
		sprout: 0.8,
		margin: 5.5,
		stemW: 11,
		taper: 0.35,
		thin: 0.2,
		curl: 0.8,
		leafSide: 'outer',
		branch: 0.55,
		leafSize: 1.1,
		leafEvery: 0.62,
		leafW: 0.6,
		lobeDepth: 0.42,
		leafCurl: 0.5,
		flowerChance: 0.18,
		flowerSize: 1.1,
		berries: 0.5,
		dots: 0.3,
		terminal: 'leaf',
		detailW: 1.5
	},
	// Venice, 1470s woodcut: undulating rinceau from the corners, trefoils and buds
	ratdolt: {
		seeds: 'corners',
		seedCount: 2,
		undulate: 0.7,
		density: 0.8,
		sprout: 0.9,
		margin: 6.5,
		stemW: 7.5,
		taper: 0.3,
		thin: 0.25,
		curl: 0.82,
		turns: 1.4,
		branch: 0.55,
		leaf: 'trefoil',
		leafSize: 0.85,
		leafEvery: 0.45,
		flower: 'bud',
		flowerSize: 0.8,
		berries: 0.2,
		dots: 0.3,
		detail: 'none'
	},
	// Renaissance line engraving: outlined acanthus and rosettes
	engraved: {
		density: 0.62,
		sprout: 0.8,
		margin: 9,
		stemW: 6.5,
		curl: 0.76,
		turns: 1.35,
		leafSize: 1.25,
		lobes: 3,
		leafCurl: 0.7,
		flowerChance: 0.35,
		petals: 5,
		berries: 0.35,
		dots: 0.15,
		fill: 'paper',
		outline: 2,
		detail: 'inline',
		detailW: 1.3
	},
	// Gothic pen-flourishing: hairline spirals, beads and berries
	penwork: {
		seedCount: 5,
		density: 0.55,
		sprout: 0.9,
		margin: 4,
		stemW: 1.1,
		taper: 0.2,
		curl: 0.95,
		turns: 1.8,
		branch: 0.35,
		maxDepth: 2,
		length: 0.8,
		leaf: 'none',
		flower: 'none',
		beads: 0.55,
		berries: 0.6,
		berrySize: 0.4,
		dots: 0.35,
		terminal: 'ball',
		detail: 'none'
	},
	// Arts & Crafts tile: ivy and daisies
	tile: {
		density: 0.8,
		margin: 6,
		stemW: 6,
		curl: 0.6,
		turns: 1,
		leaf: 'ivy',
		lobes: 5,
		leafSize: 1.2,
		leafEvery: 0.5,
		flower: 'daisy',
		flowerChance: 0.35,
		berries: 0.35,
		dots: 0.4,
		detail: 'vein',
		detailW: 1.4
	},
	// Art Nouveau: long whiplash stems, teardrop leaves and tulips, outlined
	nouveau: {
		density: 0.45,
		sprout: 0.5,
		margin: 7,
		stemW: 4,
		taper: 0.4,
		curl: 0.25,
		turns: 0.8,
		wander: 0.6,
		length: 2.2,
		branch: 0.28,
		maxDepth: 2,
		leaf: 'teardrop',
		leafSize: 1.4,
		leafW: 0.7,
		leafEvery: 0.35,
		flower: 'tulip',
		flowerChance: 0.6,
		flowerSize: 1.3,
		berries: 0,
		dots: 0,
		fill: 'tint',
		outline: 1.4,
		detail: 'vein',
		detailW: 1
	},
	// Klimt: tight spirals, dot leaves and target flowers
	klimt: {
		seedCount: 5,
		density: 0.7,
		sprout: 0.9,
		margin: 6,
		stemW: 4,
		taper: 0.5,
		curl: 0.98,
		turns: 2.6,
		branch: 0.4,
		maxDepth: 2,
		leaf: 'dot',
		leafSize: 0.7,
		leafEvery: 0.5,
		leafW: 0.6,
		flower: 'target',
		flowerChance: 0.35,
		berries: 0.4,
		dots: 0.3,
		terminal: 'ball',
		detailW: 1.4
	},
	// mid-century: ginkgo fans and phyllotaxis seed heads
	seedHeads: {
		seedCount: 2,
		density: 0.55,
		sprout: 0.7,
		margin: 8,
		stemW: 3.4,
		taper: 0.3,
		curl: 0.45,
		turns: 0.9,
		wander: 0.3,
		length: 1.4,
		branch: 0.4,
		maxDepth: 2,
		leaf: 'fan',
		leafSize: 1.2,
		leafW: 0.6,
		leafEvery: 0.45,
		flower: 'phyllo',
		flowerChance: 0.7,
		flowerSize: 1.6,
		berries: 0,
		dots: 0,
		detail: 'vein',
		detailW: 1
	},
	// pointillé: pod leaves and dot rings on hairline vines
	pointille: {
		seedCount: 4,
		density: 0.45,
		sprout: 0.7,
		margin: 7,
		stemW: 2.2,
		taper: 0.4,
		curl: 0.85,
		turns: 1.3,
		branch: 0.45,
		leaf: 'pod',
		leafSize: 0.9,
		leafEvery: 0.6,
		leafSide: 'outer',
		flower: 'dotring',
		flowerChance: 0.3,
		petals: 9,
		berries: 0.2,
		dots: 0,
		terminal: 'ball',
		detail: 'none'
	},
	// dendritic frost: straight branching needles and stars
	frost: {
		seedCount: 8,
		density: 0.85,
		sprout: 1,
		margin: 4,
		stemW: 3,
		taper: 0.6,
		curl: 0.08,
		turns: 0.5,
		wander: 0.9,
		branch: 0.88,
		maxDepth: 4,
		branchAngle: 55,
		length: 0.9,
		leaf: 'needles',
		leafSize: 0.5,
		leafEvery: 0.25,
		flower: 'star',
		flowerChance: 0.1,
		flowerSize: 0.6,
		berries: 0,
		dots: 0.4,
		terminal: 'point',
		detail: 'none'
	}
} satisfies Record<string, Partial<VineStyle>>;

// --- seeded randomness ------------------------------------------------------------------------

export function hash(...xs: (string | number)[]) {
	let h = 2166136261;
	for (const x of xs) {
		const s = String(x);
		for (let i = 0; i < s.length; i++) {
			h ^= s.charCodeAt(i);
			h = Math.imul(h, 16777619);
		}
		h ^= 0x9e37;
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
}

function rng(seed: number) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** 2D gradient noise in about [-1, 1]. */
function makeNoise(seed: number) {
	const r = rng(seed);
	const p = new Uint8Array(512);
	const base = [...Array(256).keys()];
	for (let i = 255; i > 0; i--) {
		const j = (r() * (i + 1)) | 0;
		[base[i], base[j]] = [base[j], base[i]];
	}
	for (let i = 0; i < 512; i++) p[i] = base[i & 255];
	const gx = new Float32Array(256);
	const gy = new Float32Array(256);
	for (let i = 0; i < 256; i++) {
		const a = r() * TAU;
		gx[i] = Math.cos(a);
		gy[i] = Math.sin(a);
	}
	const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
	return (x: number, y: number) => {
		const xi = Math.floor(x);
		const yi = Math.floor(y);
		const xf = x - xi;
		const yf = y - yi;
		const X = xi & 255;
		const Y = yi & 255;
		const g = (h: number, dx: number, dy: number) => gx[h] * dx + gy[h] * dy;
		const aa = p[p[X] + Y];
		const ab = p[p[X] + Y + 1];
		const ba = p[p[X + 1] + Y];
		const bb = p[p[X + 1] + Y + 1];
		const u = fade(xf);
		const v = fade(yf);
		const x1 = g(aa, xf, yf) + u * (g(ba, xf - 1, yf) - g(aa, xf, yf));
		const x2 =
			g(ab, xf, yf - 1) + u * (g(bb, xf - 1, yf - 1) - g(ab, xf, yf - 1));
		return (x1 + v * (x2 - x1)) * 1.42;
	};
}

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const D2R = Math.PI / 180;

// --- growth -----------------------------------------------------------------------------------

type Stem = {
	pts: Point[];
	ws: number[];
	dirs: number[];
	/** curvature at each point: its sign is the side the stem turns to */
	ks: number[];
	sign: number;
	end: 'len' | 'blocked' | 'curl';
	depth: number;
	len: number;
	/** distance between neighbouring points */
	step: number;
	wave: boolean;
	id: number;
	log: FieldLog | null;
	/** length along the stem at each point */
	acc: number[];
	/** when it starts growing, in units of stem length */
	t0: number;
};

type StemStart = {
	x: number;
	y: number;
	dir: number;
	w: number;
	len: number;
	sign: number;
	depth: number;
	/** how far it grows before the stem it springs from counts as an obstacle */
	grace: number;
	parent?: Stem;
	t0: number;
};

/** Where a first stem starts; w and len scale the style's own. */
type Seed = { x: number; y: number; dir: number; grace?: number };

type Grown = {
	stems: Stem[];
	leaves: (Geometry & { t0: number })[];
	flowers: (Flower & { t0: number })[];
	/** discs with the time they appear */
	dots: [number, number, number, number][];
	beads: [number, number, number, number][];
};

/** The sizes the growth works with; the field's clearance cap has to cover all of them. */
function ornSizes(o: VineStyle) {
	const m = o.margin;
	const leafMax = o.leafSize * (55 + o.stemW * 5.5);
	const flowerMax = o.flowerSize * (28 + o.stemW * 2.6);
	const fillMin = lerp(70, m * 0.55 + 1.5, o.density);
	const sproutMin = Math.min(
		140,
		Math.max(fillMin, o.stemW * 2 + m * 2, leafMax * 0.3)
	);
	const cap = Math.min(
		180,
		Math.max(
			40,
			flowerMax + m + 4,
			leafMax * o.leafW * 0.5 + m + 4,
			fillMin + 4,
			sproutMin + 4
		)
	);
	return { leafMax, flowerMax, fillMin, sproutMin, cap };
}

function grow(
	field: Field,
	o: VineStyle,
	R: () => number,
	noise: (x: number, y: number) => number,
	seeds: Seed[],
	budget: number
) {
	const m = o.margin;
	const branchAngle = o.branchAngle * D2R;
	const leafAngle = o.leafAngle * D2R;
	const items: Grown = {
		stems: [],
		leaves: [],
		flowers: [],
		dots: [],
		beads: []
	};
	const rMin = Math.max(o.stemW * 0.8 + m * 0.6, 3);
	const rMax = lerp(900, rMin * 1.5, Math.pow(o.curl, 0.5));
	const branchEvery = lerp(420, 36, o.branch);
	const leafEvery = lerp(240, 22, o.leafEvery);
	const baseLen = 650 * o.length;
	const { leafMax, flowerMax, fillMin, sproutMin } = ornSizes(o);
	const thin = 1 - 0.45 * o.thin;
	const started = performance.now();
	const late = () => performance.now() - started > budget;
	const queue: StemStart[] = [];
	let stemId = 0;
	// growth time: a branch starts when its parent reaches it, gap fillers trail in after the main growth
	let endMax = 0;
	let fillN = 0;
	const fillT = () => endMax * 0.45 + fillN++ * 2.5;

	// the largest circle on the curling side that the stem could follow without hitting anything
	const fitRadius = (
		x: number,
		y: number,
		th: number,
		sgn: number,
		need: number
	) => {
		const nx = -Math.sin(th) * sgn;
		const ny = Math.cos(th) * sgn;
		for (let r = rMax; r > rMin; r /= 1.35) {
			const cx = x + nx * r;
			const cy = y + ny * r;
			let ok = true;
			for (const a of [0.9, 1.7, 2.6, 3.5]) {
				const ang = Math.atan2(y - cy, x - cx) + a * sgn;
				if (field.at(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r) < need) {
					ok = false;
					break;
				}
			}
			if (ok) return r;
		}
		return rMin;
	};

	// whether p is nearer than `limit` to the edge of a stem, ignoring stem points within skipR of (sx, sy)
	const nearStem = (
		px: number,
		py: number,
		st: Stem,
		limit: number,
		sx = 0,
		sy = 0,
		skipR = 0
	) => {
		const s2 = skipR * skipR;
		const reach = limit + st.ws[0] / 2;
		for (let i = 0; i < st.pts.length;) {
			const [qx, qy] = st.pts[i];
			const d = Math.sqrt((qx - px) ** 2 + (qy - py) ** 2);
			if (
				d - st.ws[i] / 2 < limit &&
				!(s2 && (qx - sx) ** 2 + (qy - sy) ** 2 < s2)
			)
				return true;
			// the stem is widest at its start and can't come back into reach sooner than this
			i += Math.max(1, Math.floor((d - reach) / st.step));
		}
		return false;
	};

	const tryStem = (s: StemStart) => {
		const w0 = Math.max(0.6, s.w);
		const step = clamp(Math.min(rMin * 0.35, w0 * 0.6 + 1.5), 1.2, 5);
		const lag = Math.ceil((w0 + m) / step) + 2;
		let x = s.x;
		let y = s.y;
		let th = s.dir;
		let sign = s.sign;
		if (!sign) {
			const look = Math.min(90, rMin * 4 + 30);
			const l = field.at(
				x + Math.cos(th - 1) * look,
				y + Math.sin(th - 1) * look
			);
			const r = field.at(
				x + Math.cos(th + 1) * look,
				y + Math.sin(th + 1) * look
			);
			sign = (r > l ? 1 : -1) * (R() < 0.15 ? -1 : 1);
		}
		const id = stemId++;
		const wave = s.depth === 0 && o.undulate > 0;
		const lambda = 160 + rMin * 6;
		const phase = R() * TAU;
		const ramp = Math.max(
			20,
			s.len * lerp(0.7, 0.18, o.curl) * (s.depth ? 0.6 : 1)
		);
		const pts: Point[] = [[x, y]];
		const ws = [w0];
		const dirs = [th];
		const ks = [0];
		const pend: [number, number, number][] = [];
		let len = 0;
		let turned = 0;
		let end: Stem['end'] = 'len';
		let stepN = 0;
		let fitR = rMax;
		let stamped: Point | null = null;
		field.begin();
		while (len < s.len) {
			const t = len / s.len;
			const w = Math.max(0.5, w0 * (1 - o.taper * t));
			const age = Math.min(1, len / ramp);
			let k: number;
			if (wave)
				k =
					o.undulate *
					Math.sin((len / lambda) * TAU + phase) *
					(TAU / lambda) *
					1.4;
			else {
				// the fitting circle changes slowly; refit every few steps
				if (stepN++ % 3 === 0) fitR = fitRadius(x, y, th, sign, w / 2 + m);
				k = (sign / fitR) * o.curl * (0.12 + 0.88 * age * age);
			}
			k += o.wander * noise(len * 0.006 + id * 7.3, id * 3.1) * 0.02;
			const need = w / 2 + m;
			const grace = len < s.grace;
			const look = need * 0.9 + step;
			const parent = s.parent;
			// near the start, the parent it springs from doesn't count as an obstacle
			const clear = (px: number, py: number) => {
				const c = field.at(px, py);
				if (!grace || c >= need) return c;
				if (!parent) return field.atBase(px, py);
				return nearStem(px, py, parent, c + field.cell * 1.6 + 1)
					? Math.min(field.atBase(px, py), need)
					: c;
			};
			let chosen: [number, number, number] | null = null;
			for (let c = 0; c < 15; c++) {
				const dev =
					c === 0 ? 0 : Math.ceil(c / 2) * 0.075 * (c % 2 ? sign : -sign);
				const a = th + k * step + dev;
				const nx = x + Math.cos(a) * step;
				const ny = y + Math.sin(a) * step;
				if (clear(nx, ny) < need) continue;
				if (clear(x + Math.cos(a) * look, y + Math.sin(a) * look) < need * 0.5)
					continue;
				chosen = [a, nx, ny];
				break;
			}
			if (!chosen) {
				end = 'blocked';
				break;
			}
			turned += chosen[0] - th;
			[th, x, y] = chosen;
			pts.push([x, y]);
			ws.push(w);
			dirs.push(th);
			ks.push(k);
			pend.push([x, y, w / 2]);
			const due = pend.length > lag ? pend.shift() : undefined;
			// a stamp per cell of length keeps the stem clear of itself and the rest clear of it,
			// at a fraction of stamping every step
			if (
				due &&
				(!stamped ||
					(due[0] - stamped[0]) ** 2 + (due[1] - stamped[1]) ** 2 >=
						field.cell ** 2)
			) {
				field.stamp(due[0], due[1], due[2]);
				stamped = [due[0], due[1]];
			}
			len += step;
			if (!wave && Math.abs(turned) > o.turns * TAU + 0.6) {
				end = 'curl';
				break;
			}
			if (len > 4000) break;
		}
		if (len < Math.max(o.stemW * 2.5, m * 3, 14)) {
			field.rollback();
			return null;
		}
		for (const [qx, qy, qr] of pend) field.stamp(qx, qy, qr);
		field.stamp(pts[0][0], pts[0][1], ws[0] / 2);
		const log = field.detach();
		const acc = [0];
		for (let i = 1; i < pts.length; i++)
			acc.push(
				acc[i - 1] +
					Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
			);
		endMax = Math.max(endMax, s.t0 + len);
		const stem: Stem = {
			pts,
			ws,
			dirs,
			ks,
			sign,
			end,
			depth: s.depth,
			len: acc[acc.length - 1],
			step,
			wave,
			id,
			log,
			acc,
			t0: s.t0
		};
		items.stems.push(stem);
		return stem;
	};

	// fit a leaf: shrink until every sample past the base clears its own half width;
	// `stem` is the stem it hangs from, lifted out of the field while its leaves are placed
	const tryLeaf = (
		kind: LeafKind,
		x: number,
		y: number,
		dir: number,
		Lmax: number,
		side: number,
		stem: Stem | null,
		t0: number
	) => {
		for (let L = Lmax; L >= Math.max(6, Lmax * 0.3); L *= 0.84) {
			const leaf = leaves[kind]({
				x,
				y,
				dir,
				len: L,
				width: o.leafW,
				lobes: o.lobes,
				depth: o.lobeDepth,
				serr: o.serr,
				bend: -side * o.leafCurl * 0.9 * (0.7 + R() * 0.6),
				curl: -side * o.leafCurl * 1.3,
				detail: o.detail
			});
			const fits = leaf.cover.every(
				([px, py, r, t]) =>
					t < 0.12 ||
					(field.at(px, py) >= r + m &&
						!(
							stem &&
							t > 0.25 &&
							nearStem(px, py, stem, r + m, x, y, L * 0.55)
						))
			);
			if (!fits) continue;
			for (const [px, py, r] of leaf.cover) if (r > 0.5) field.stamp(px, py, r);
			items.leaves.push({ ...leaf.draw(), t0 });
			return true;
		}
		return false;
	};

	const tryFlower = (
		kind: FlowerKind,
		x: number,
		y: number,
		dir: number,
		rmax: number,
		t0: number
	) => {
		const r = Math.min(rmax, flowerMax);
		if (r < 5) return false;
		const shape = flower(kind, {
			x,
			y,
			r,
			dir,
			rot: R() * TAU,
			petals: o.petals,
			detail: o.detail
		});
		if (isHead(kind)) {
			// check along the head's length
			const L = shape.radius;
			const by = Math.max(3, r * 0.3);
			for (let u = r * 0.4; u <= L; u += by)
				if (
					field.at(x + Math.cos(dir) * u, y + Math.sin(dir) * u) <
					r * 0.55 + m
				)
					return false;
			for (let u = 0; u <= L; u += by)
				field.stamp(x + Math.cos(dir) * u, y + Math.sin(dir) * u, r * 0.6);
		} else field.stamp(x, y, r);
		items.flowers.push({ ...shape, t0 });
		return true;
	};

	const dot = (x: number, y: number, r: number, t0: number) => {
		items.dots.push([x, y, r, t0]);
		field.stamp(x, y, r);
	};

	const decorate = (st: Stem) => {
		const { pts, ws, dirs, ks } = st;
		const n = pts.length;
		const [ex, ey] = pts[n - 1];
		const ed = dirs[n - 1];
		const ew = ws[n - 1];
		const term = o.terminal;
		// leaves (and the end) are placed with the stem lifted out of the field, so its own
		// clearance doesn't refuse what grows from it; distance to it is checked directly
		const log = st.log;
		if (log) field.lift(log);
		st.log = null;
		if (o.leaf !== 'none' && o.leafEvery > 0) {
			let next = leafEvery * (0.4 + R() * 0.6);
			let along = 0;
			let side = R() < 0.5 ? 1 : -1;
			for (let i = 1; i < n - 2 && !late(); i++) {
				along += Math.hypot(
					pts[i][0] - pts[i - 1][0],
					pts[i][1] - pts[i - 1][1]
				);
				if (along < next) continue;
				next = along + leafEvery * (0.75 + R() * 0.5);
				const sd =
					o.leafSide === 'outer' ? (ks[i] >= 0 ? -1 : 1) : (side = -side);
				const nx = -Math.sin(dirs[i]) * sd;
				const ny = Math.cos(dirs[i]) * sd;
				tryLeaf(
					o.leaf,
					pts[i][0] + nx * ws[i] * 0.3,
					pts[i][1] + ny * ws[i] * 0.3,
					dirs[i] + sd * leafAngle,
					leafMax * (0.75 + R() * 0.4),
					sd,
					st,
					st.t0 + along
				);
			}
		}
		let endDot = false;
		if (st.end === 'curl' || term === 'ball')
			endDot = term === 'ball' || term === 'curl';
		else {
			// flowers end some stems whatever the ends are set to; 'flower' ends get them more often
			let done = false;
			if (
				o.flower !== 'none' &&
				term !== 'point' &&
				R() < (term === 'flower' ? o.flowerChance + 0.25 : o.flowerChance * 0.6)
			) {
				const room = field.at(
					ex + Math.cos(ed) * flowerMax * 0.5,
					ey + Math.sin(ed) * flowerMax * 0.5
				);
				if (isHead(o.flower))
					done = tryFlower(
						o.flower,
						ex,
						ey,
						ed,
						Math.max(6, room * 0.8),
						st.t0 + st.len
					);
				else if (room > 10) {
					const r = Math.min(room - m, flowerMax);
					const cx = ex + Math.cos(ed) * (r + 1);
					const cy = ey + Math.sin(ed) * (r + 1);
					if (field.at(cx, cy) > r * 0.8 + m)
						done = tryFlower(o.flower, cx, cy, ed, r, st.t0 + st.len);
				}
			}
			if (!done && (term === 'leaf' || term === 'flower') && o.leaf !== 'none')
				tryLeaf(o.leaf, ex, ey, ed, leafMax, st.sign, st, st.t0 + st.len);
		}
		if (log) field.replay(log);
		if (endDot)
			dot(
				ex,
				ey,
				Math.max(1.6, ew * (term === 'ball' ? 1.25 : 0.7)),
				st.t0 + st.len
			);
		// penwork beads along the outer side
		if (o.beads > 0) {
			const every = lerp(46, 7, o.beads);
			let along = 0;
			let next = every;
			for (let i = 1; i < n - 1; i++) {
				along += Math.hypot(
					pts[i][0] - pts[i - 1][0],
					pts[i][1] - pts[i - 1][1]
				);
				if (along < next) continue;
				next = along + every;
				const sd = ks[i] >= 0 ? -1 : 1;
				const r = Math.max(1.2, o.stemW * 0.7 + 1);
				const off = ws[i] / 2 + m * 0.6 + r;
				const bx = pts[i][0] - Math.sin(dirs[i]) * sd * off;
				const by = pts[i][1] + Math.cos(dirs[i]) * sd * off;
				if (field.at(bx, by) >= r + m * 0.5) {
					items.beads.push([bx, by, r, st.t0 + along]);
					field.stamp(bx, by, r);
				}
			}
		}
		// queue branches
		if (st.depth < o.maxDepth && o.branch > 0) {
			let along = 0;
			let next = branchEvery * (0.35 + R() * 0.5);
			for (let i = 1; i < n - 3; i++) {
				along += Math.hypot(
					pts[i][0] - pts[i - 1][0],
					pts[i][1] - pts[i - 1][1]
				);
				if (along < next || along > st.len - 20) continue;
				next = along + branchEvery * (0.7 + R() * 0.6);
				const sd =
					Math.abs(ks[i]) < 1e-4
						? R() < 0.5
							? 1
							: -1
						: st.wave
							? Math.sign(ks[i])
							: -Math.sign(ks[i]);
				const off = ws[i] * 0.35;
				queue.push({
					x: pts[i][0] - Math.sin(dirs[i]) * sd * off,
					y: pts[i][1] + Math.cos(dirs[i]) * sd * off,
					dir: dirs[i] + sd * branchAngle,
					w: Math.max(0.6, ws[i] * thin),
					len: st.len * lerp(0.4, 0.8, R()) * (st.depth === 0 ? 0.9 : 1),
					sign: sd,
					depth: st.depth + 1,
					grace: ws[i] + m + 3,
					parent: st,
					t0: st.t0 + along
				});
			}
		}
	};

	const drain = () => {
		while (queue.length && !late()) {
			const s = queue.shift();
			const st = s && tryStem(s);
			if (st) decorate(st);
		}
		queue.length = 0;
	};

	// start a stem into the gap at (bx, by): branch off the nearest stem when one is close,
	// otherwise grow out of whatever is nearest
	const sproutInto = (
		bx: number,
		by: number,
		bd: number,
		w: number,
		len: number,
		depth: number,
		t0: number
	) => {
		let best: [Stem, number] | null = null;
		let bestD = bd * 2.4 + 40;
		for (const st of items.stems) {
			if (st.ws[0] < w * 0.5) continue;
			for (let i = 2; i < st.pts.length - 2;) {
				const d = Math.sqrt(
					(st.pts[i][0] - bx) ** 2 + (st.pts[i][1] - by) ** 2
				);
				if (d < bestD) {
					bestD = d;
					best = [st, i];
				}
				// every other point, less those too far along to be nearer than the best
				i += 2 * Math.max(1, Math.floor((d - bestD) / st.step / 2));
			}
		}
		if (best) {
			const [st, i] = best;
			const [px, py] = st.pts[i];
			const a = st.dirs[i];
			const toGap = Math.atan2(by - py, bx - px);
			// leave along whichever way the parent runs that points more at the gap, turned towards it
			const fwd = Math.cos(toGap - a) >= 0 ? a : a + Math.PI;
			const diff = Math.atan2(Math.sin(toGap - fwd), Math.cos(toGap - fwd));
			const sd = diff >= 0 ? 1 : -1;
			const dir = fwd + sd * Math.min(Math.abs(diff), branchAngle * 1.2);
			const nx = -Math.sin(a);
			const ny = Math.cos(a);
			const side = Math.cos(dir) * nx + Math.sin(dir) * ny >= 0 ? 1 : -1;
			const ns = tryStem({
				x: px + nx * side * st.ws[i] * 0.35,
				y: py + ny * side * st.ws[i] * 0.35,
				dir,
				w: Math.min(w, st.ws[i] * thin),
				len,
				sign: sd,
				depth: Math.max(depth, st.depth + 1),
				grace: st.ws[i] + m + 3,
				parent: st,
				t0: st.t0 + st.acc[i]
			});
			if (ns) {
				decorate(ns);
				drain();
				return true;
			}
		}
		let x = bx;
		let y = by;
		for (let k = 0; k < 80; k++) {
			const c = field.at(x, y);
			if (c <= w / 2 + m + 1.5) break;
			const g = field.grad(x, y);
			const st = Math.min(c - (w / 2 + m), 6);
			x -= g[0] * st;
			y -= g[1] * st;
		}
		const st = tryStem({
			x,
			y,
			dir: Math.atan2(by - y, bx - x) + (R() - 0.5) * 0.9,
			w,
			len,
			sign: 0,
			depth,
			grace: 0,
			t0
		});
		if (st) {
			decorate(st);
			drain();
		}
		return !!st;
	};

	seeds.forEach((sd, i) =>
		queue.push({
			x: sd.x,
			y: sd.y,
			dir: sd.dir,
			w: o.stemW,
			len: baseLen * (0.8 + R() * 0.4),
			sign: 0,
			depth: 0,
			grace: sd.grace ?? m + o.stemW,
			t0: i * 25
		})
	);
	drain();
	// no explicit starts: the first stems sprout into the biggest openings
	if (!seeds.length && o.seedCount > 0 && o.sprout > 0) {
		for (
			let i = 0, tries = 0;
			i < o.seedCount && tries < o.seedCount * 4 && !late();
			tries++
		) {
			const b = field.biggest();
			if (b.d < sproutMin) break;
			if (
				sproutInto(
					b.x,
					b.y,
					b.d,
					o.stemW,
					baseLen * (0.8 + R() * 0.4),
					0,
					i * 30
				)
			)
				i++;
			else field.stamp(b.x, b.y, b.d * 0.3);
		}
	}

	// fill the biggest gaps until none are left above the threshold
	if (o.density > 0) {
		for (let guard = 0; guard < 3000 && !late(); guard++) {
			const b = field.biggest();
			if (b.d < fillMin) break;
			let placed = false;
			if (o.sprout > 0 && b.d > sproutMin && R() < o.sprout)
				placed = sproutInto(
					b.x,
					b.y,
					b.d,
					o.stemW * lerp(0.55, 0.85, R()),
					clamp(b.d * lerp(4, 8, R()), 50, baseLen),
					1,
					fillT()
				);
			if (
				!placed &&
				o.flower !== 'none' &&
				!isHead(o.flower) &&
				b.d > 12 + m &&
				R() < o.flowerChance
			)
				placed = tryFlower(o.flower, b.x, b.y, R() * TAU, b.d - m, fillT());
			if (!placed && o.leaf !== 'none' && o.fillLeaves && b.d > 8 + m) {
				let x = b.x;
				let y = b.y;
				for (let k = 0; k < 60; k++) {
					const c = field.at(x, y);
					if (c <= m + 1.5) break;
					const g = field.grad(x, y);
					const st = Math.min(c - m, 6);
					x -= g[0] * st;
					y -= g[1] * st;
				}
				placed = tryLeaf(
					o.leaf,
					x,
					y,
					Math.atan2(b.y - y, b.x - x),
					Math.min(leafMax * 1.2, b.d * 2.6),
					R() < 0.5 ? 1 : -1,
					null,
					fillT()
				);
			}
			if (!placed && o.berries > 0 && R() < o.berries && b.d > m + 3) {
				// a little cluster
				const r = clamp((b.d - m) * 0.42, 1.5, 7 * o.berrySize + 2);
				const n = b.d > r * 3 + m ? 3 + ((R() * 4) | 0) : 1;
				const tc = fillT();
				for (let i = 0; i < n; i++) {
					const a = i * 2.4 + R();
					const q = i ? r * 1.15 * Math.sqrt(i) : 0;
					const x = b.x + Math.cos(a) * q;
					const y = b.y + Math.sin(a) * q;
					if (field.at(x, y) >= r + m * 0.6) {
						items.dots.push([x, y, r, tc + i * 3]);
						field.stamp(x, y, r);
						placed = true;
					}
				}
			}
			if (!placed) field.stamp(b.x, b.y, Math.max(1.5, b.d * 0.3));
		}
	}

	// tiny gaps become dots
	if (o.dots > 0) {
		const dmin = lerp(30, m * 0.5 + 1.2, o.dots);
		for (let guard = 0; guard < 1500 && !late(); guard++) {
			const b = field.biggest();
			if (b.d < dmin) break;
			const r = clamp(b.d - m, 1.2, 4 + o.berrySize * 6);
			if (r > 1) dot(b.x, b.y, r, fillT());
			else field.stamp(b.x, b.y, b.d);
		}
	}
	return items;
}

/** A stem's outline from its centreline and widths, with an optional broad-nib thick and thin. */
function stemPoly(st: Stem, contrast: number, penAngle: number, minW: number) {
	const { pts, ws, dirs } = st;
	const n = pts.length;
	const wid = ws.map((w, i) =>
		Math.max(
			minW,
			contrast > 0
				? w *
						lerp(
							1,
							0.12 + 0.88 * Math.abs(Math.sin(dirs[i] - penAngle)),
							contrast
						)
				: w
		)
	);
	// gentle smoothing, so the thick and thin doesn't step
	if (contrast > 0)
		for (let pass = 0; pass < 2; pass++)
			for (let i = 1; i < n - 1; i++)
				wid[i] = (wid[i - 1] + 2 * wid[i] + wid[i + 1]) / 4;
	const side = (sd: number) =>
		pts.map(([x, y], i): Point => [
			x - Math.sin(dirs[i]) * (wid[i] / 2) * sd,
			y + Math.cos(dirs[i]) * (wid[i] / 2) * sd
		]);
	const cap = (i: number, start: number): Point[] => {
		const h = wid[i] / 2;
		const steps = Math.max(3, Math.min(10, Math.round(h)));
		return Array.from({ length: steps - 1 }, (_, k) => {
			const t = start - ((k + 1) / steps) * Math.PI;
			return [pts[i][0] + Math.cos(t) * h, pts[i][1] + Math.sin(t) * h];
		});
	};
	return [
		...side(1),
		...cap(n - 1, dirs[n - 1] + Math.PI / 2),
		...side(-1).reverse(),
		...cap(0, dirs[0] - Math.PI / 2)
	];
}

/** A vein, inline or hatching drawn along a stem. */
function stemDetail(st: Stem, kind: Detail) {
	const { pts, ws, dirs, ks } = st;
	const n = pts.length;
	if (kind === 'inline' || kind === 'vein')
		return ws[0] < 3
			? []
			: [pts.slice(Math.round(n * 0.06), Math.round(n * 0.94))];
	if (kind !== 'hatch') return [];
	const out: Point[][] = [];
	for (let i = 2; i < n - 2; i += 3) {
		const sd = ks[i] >= 0 ? 1 : -1;
		const nx = -Math.sin(dirs[i]) * sd;
		const ny = Math.cos(dirs[i]) * sd;
		const h = ws[i] / 2;
		if (h >= 1.2)
			out.push([
				[pts[i][0] + nx * h * 0.1, pts[i][1] + ny * h * 0.1],
				[pts[i][0] + nx * h * 0.9, pts[i][1] + ny * h * 0.9]
			]);
	}
	return out;
}

// --- a vine in a region ------------------------------------------------------------------------

/** Sets value in every cell whose centre falls inside the polygon (scanline, even-odd). */
function fillPolygon(
	mask: Uint8Array,
	nx: number,
	ny: number,
	cell: number,
	poly: Point[],
	value: number
) {
	for (let j = 0; j < ny; j++) {
		const y = j * cell;
		const xs: number[] = [];
		for (let i = 0; i < poly.length; i++) {
			const [ax, ay] = poly[i];
			const [bx, by] = poly[(i + 1) % poly.length];
			if (ay <= y !== by <= y) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
		}
		xs.sort((a, b) => a - b);
		for (let s = 0; s + 1 < xs.length; s += 2)
			for (
				let i = Math.max(0, Math.ceil(xs[s] / cell));
				i <= Math.min(nx - 1, Math.floor(xs[s + 1] / cell));
				i++
			)
				mask[j * nx + i] = value;
	}
}

export type VineInput = {
	/** px size of the drawing */
	width: number;
	height: number;
	/** where the vine may grow (px) */
	region: Point[];
	/** what it must keep clear of (px), by `clear` px */
	keep: Point[][];
	clear: number;
	style: Partial<VineStyle>;
	seed: string | number;
	/** px per unit of the original's tuning */
	scale: number;
	/** ms the growth may take; it stops where it has got to */
	budget: number;
};

/**
 * A vine grown in a region round what it keeps clear of, as the px paths it's drawn with: the
 * body, then the detail drawn over it.
 */
export function growVine({
	width,
	height,
	region,
	keep,
	clear,
	style,
	seed,
	scale,
	budget
}: VineInput) {
	const o: VineStyle = { ...VINE_DEFAULTS, ...style };
	const toUnits = (poly: Point[]) =>
		poly.map(([x, y]): Point => [x / scale, y / scale]);
	const W = width / scale;
	const H = height / scale;
	const cell = 5.5;
	const field = new Field(W, H, cell, ornSizes(o).cap);
	const { nx, ny } = field;

	const kept = new Uint8Array(nx * ny);
	for (const poly of keep) fillPolygon(kept, nx, ny, cell, toUnits(poly), 1);
	const near = new Float64Array(nx * ny);
	for (let i = 0; i < near.length; i++) near[i] = kept[i] ? 0 : 1e20;
	edt(near, nx, ny);
	const allowed = new Uint8Array(nx * ny);
	const regionUnits = toUnits(region);
	fillPolygon(allowed, nx, ny, cell, regionUnits, 1);
	const blocked = new Uint8Array(nx * ny);
	for (let i = 0; i < blocked.length; i++)
		blocked[i] =
			!allowed[i] || Math.sqrt(near[i]) * cell < clear / scale ? 1 : 0;
	field.setBlocked(blocked);

	const R = rng(hash(seed));
	const noise = makeNoise(hash(seed) ^ 0x5bd1e995);
	const seeds: Seed[] = [];
	if (o.seeds !== 'gaps') {
		const xs = regionUnits.map(([x]) => x);
		const ys = regionUnits.map(([, y]) => y);
		const inset = o.margin + o.stemW + 4;
		const x0 = Math.min(...xs) + inset;
		const x1 = Math.max(...xs) - inset;
		const y0 = Math.min(...ys) + inset;
		const y1 = Math.max(...ys) - inset;
		const towards = (x: number, y: number) =>
			Math.atan2((y0 + y1) / 2 - y, (x0 + x1) / 2 - x);
		const n = Math.max(1, o.seedCount);
		if (o.seeds === 'corners') {
			const corners: Point[] = [
				[x0, y1],
				[x1, y1],
				[x0, y0],
				[x1, y0]
			];
			for (const [x, y] of corners.slice(0, n))
				seeds.push({ x, y, dir: towards(x, y) + (R() - 0.5) * 0.6 });
		} else
			for (let i = 0; i < n; i++) {
				const t = (i + R() * 0.6) / n;
				const u = (t * 4) % 1;
				const sides: Point[] = [
					[x0 + (x1 - x0) * u, y1],
					[x1, y1 - (y1 - y0) * u],
					[x1 - (x1 - x0) * u, y0],
					[x0, y0 + (y1 - y0) * u]
				];
				const [x, y] = sides[Math.floor(t * 4)];
				seeds.push({ x, y, dir: towards(x, y) + (R() - 0.5) * 1.2 });
			}
	}

	const items = grow(
		field,
		o,
		R,
		noise,
		seeds.filter((s) => field.at(s.x, s.y) > o.margin * 0.5),
		budget
	);

	// points within a tenth of a pixel of the outline can't be seen, and they are most of the path data
	const px = (pts: Point[]) =>
		simplify(
			pts.map(([x, y]): Point => [x * scale, y * scale]),
			0.1
		);
	const disc = ([x, y, r]: number[]): Dot => [x * scale, y * scale, r * scale];
	const body: Geometry = {
		polys: [
			...items.stems.map((st) =>
				stemPoly(st, o.contrast, o.penAngle * D2R, 0.8 / scale)
			),
			...items.leaves.flatMap((l) => l.polys),
			...items.flowers.flatMap((f) => f.polys)
		].map(px),
		lines: [],
		dots: [...items.dots, ...items.beads].map(disc)
	};
	const detail: Geometry = {
		polys: [],
		lines:
			o.detail === 'none'
				? []
				: [
						...items.stems.flatMap((st) => stemDetail(st, o.detail)),
						...items.leaves.flatMap((l) => l.lines),
						...items.flowers.flatMap((f) => f.lines)
					]
						.filter((line) => line.length > 1)
						.map(px),
		dots: [...items.leaves, ...items.flowers].flatMap((g) => g.dots).map(disc)
	};
	// hairlines thinner than a pixel break up into dashes, so the line work has a floor
	return {
		body: svgPaths(body),
		detail: svgPaths(detail),
		fill: o.fill,
		outline: o.outline > 0 ? Math.max(0.8, o.outline * 2 * scale) : 0,
		detailW: Math.max(0.75, o.detailW * scale)
	};
}

export type Vine = ReturnType<typeof growVine>;
