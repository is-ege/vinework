/*
 * Geometry for ornament kinds, ported from the renderer of INITIĀLIS by Azlen Elza
 * (MIT, https://github.com/azlen/initialis). Lengths are CSS pixels; y points down.
 */

export type Point = [number, number];
/** A filled disc: centre x, centre y, radius. */
export type Dot = [number, number, number];
/** What every kind draws: filled shapes, stroked polylines and filled discs. */
export type Geometry = { polys: Point[][]; lines: Point[][]; dots: Dot[] };
export type Box = { x: number; y: number; w: number; h: number };

export const TAU = Math.PI * 2;

export function polyLength(pts: Point[]) {
	let length = 0;
	for (let i = 1; i < pts.length; i++)
		length += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
	return length;
}

/** Points every `step` along a polyline, or round a closed polygon. */
export function resample(pts: Point[], step: number, closed = false) {
	const src = closed ? [...pts, pts[0]] : pts;
	if (src.length < 2) return pts.slice();
	const out: Point[] = [src[0]];
	let carry = 0;
	for (let i = 1; i < src.length; i++) {
		const [ax, ay] = src[i - 1];
		const [bx, by] = src[i];
		const seg = Math.hypot(bx - ax, by - ay);
		let t = step - carry;
		while (t <= seg) {
			out.push([ax + ((bx - ax) * t) / seg, ay + ((by - ay) * t) / seg]);
			t += step;
		}
		carry = seg - (t - step);
	}
	if (!closed) out.push(src[src.length - 1]);
	else if (out.length > 2) out.pop();
	return out;
}

/**
 * A polyline without the points that lie within `tolerance` of the line through the points kept
 * (Ramer–Douglas–Peucker). Both ends stay, so a closed polygon stays closed.
 */
export function simplify(pts: Point[], tolerance: number) {
	const n = pts.length;
	if (n < 3) return pts;
	const keep = new Uint8Array(n);
	keep[0] = keep[n - 1] = 1;
	// spans still to check, as pairs of indices
	const spans = new Int32Array(2 * n);
	let top = 0;
	spans[top++] = 0;
	spans[top++] = n - 1;
	while (top) {
		const b = spans[--top];
		const a = spans[--top];
		const [ax, ay] = pts[a];
		const dx = pts[b][0] - ax;
		const dy = pts[b][1] - ay;
		const len2 = dx * dx + dy * dy;
		let worst = tolerance * tolerance;
		let at = -1;
		for (let i = a + 1; i < b; i++) {
			const px = pts[i][0] - ax;
			const py = pts[i][1] - ay;
			const u = len2 ? Math.min(1, Math.max(0, (px * dx + py * dy) / len2)) : 0;
			const d2 = (px - u * dx) ** 2 + (py - u * dy) ** 2;
			if (d2 > worst) {
				worst = d2;
				at = i;
			}
		}
		if (at < 0) continue;
		keep[at] = 1;
		spans[top++] = a;
		spans[top++] = at;
		spans[top++] = at;
		spans[top++] = b;
	}
	return pts.filter((_, i) => keep[i]);
}

export function signedArea(pts: Point[]) {
	let area = 0;
	for (let i = 0; i < pts.length; i++) {
		const [x1, y1] = pts[i];
		const [x2, y2] = pts[(i + 1) % pts.length];
		area += x1 * y2 - x2 * y1;
	}
	return area / 2;
}

/** A closed polygon moved inward by d (outward when negative), mitred with a limit. */
export function offsetPolygon(pts: Point[], d: number) {
	const n = pts.length;
	const s = signedArea(pts) > 0 ? 1 : -1;
	return pts.map((p1, i): Point => {
		const p0 = pts[(i - 1 + n) % n];
		const p2 = pts[(i + 1) % n];
		const la = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
		const lb = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1;
		const ax = (p1[0] - p0[0]) / la;
		const ay = (p1[1] - p0[1]) / la;
		const bx = (p2[0] - p1[0]) / lb;
		const by = (p2[1] - p1[1]) / lb;
		// inward normals of the edges either side, and their bisector
		const nax = -ay * s;
		const nay = ax * s;
		let mx = nax - by * s;
		let my = nay + bx * s;
		const ml = Math.hypot(mx, my) || 1;
		mx /= ml;
		my /= ml;
		const k = d / Math.max(mx * nax + my * nay, 0.35);
		return [p1[0] + mx * k, p1[1] + my * k];
	});
}

export function circlePoly(
	x: number,
	y: number,
	r: number,
	n = Math.min(64, Math.max(10, Math.round(r * 1.2)))
) {
	return Array.from({ length: n }, (_, i): Point => [
		x + Math.cos((i / n) * TAU) * r,
		y + Math.sin((i / n) * TAU) * r
	]);
}

const num = (v: number) => Math.round(v * 10) / 10;

/**
 * Closed polygons as one path. Each is wound the same way, so overlapping shapes (petals,
 * dentils) add up under the nonzero rule instead of cutting holes in each other.
 */
export function closedPath(polys: Point[][]) {
	return polys
		.filter((poly) => poly.length > 2)
		.map((poly) => {
			const pts = signedArea(poly) < 0 ? poly.slice().reverse() : poly;
			return 'M' + pts.map(([x, y]) => `${num(x)} ${num(y)}`).join('L') + 'Z';
		})
		.join('');
}

/** A kind's geometry as the three paths it's drawn with. */
export function svgPaths(g: Geometry) {
	return {
		shapes: closedPath(g.polys),
		lines: g.lines
			.filter((line) => line.length > 1)
			.map(
				(line) => 'M' + line.map(([x, y]) => `${num(x)} ${num(y)}`).join('L')
			)
			.join(''),
		dots: g.dots
			.map(([x, y, r]) => {
				const rr = num(r);
				return `M${num(x - r)} ${num(y)}a${rr} ${rr} 0 1 0 ${num(2 * r)} 0a${rr} ${rr} 0 1 0 ${num(-2 * r)} 0`;
			})
			.join('')
	};
}
