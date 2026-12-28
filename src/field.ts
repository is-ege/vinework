/*
 * The clearance field the ornament grows through, ported from INITIĀLIS by Azlen Elza
 * (MIT, https://github.com/azlen/initialis). Each cell holds the distance to the nearest obstacle,
 * capped. Growth reads it to steer and to size things, and stamps every placed piece back in;
 * begin/rollback lets a stem try growing and be thrown away if it comes out too short.
 */

/** Cells a change touched and what they held, with the field's `top` before it. */
export type FieldLog = { I: Int32Array; V: Float32Array; top: number };

/** Exact squared Euclidean distance transform of an nx × ny grid, in place (Felzenszwalb & Huttenlocher). */
export function edt(f: Float64Array, nx: number, ny: number) {
	const INF = 1e20;
	const n = Math.max(nx, ny);
	const d = new Float64Array(n);
	const v = new Int32Array(n);
	const z = new Float64Array(n + 1);
	const g = new Float64Array(n);
	const one = (len: number) => {
		let k = 0;
		v[0] = 0;
		z[0] = -INF;
		z[1] = INF;
		for (let q = 1; q < len; q++) {
			let s = 0;
			for (;;) {
				const r = v[k];
				s = (g[q] + q * q - (g[r] + r * r)) / (2 * q - 2 * r);
				if (s > z[k]) break;
				k--;
				if (k < 0) {
					k = 0;
					break;
				}
			}
			k++;
			v[k] = q;
			z[k] = s;
			z[k + 1] = INF;
		}
		k = 0;
		for (let q = 0; q < len; q++) {
			while (z[k + 1] < q) k++;
			d[q] = (q - v[k]) * (q - v[k]) + g[v[k]];
		}
	};
	for (let x = 0; x < nx; x++) {
		for (let y = 0; y < ny; y++) g[y] = f[y * nx + x];
		one(ny);
		for (let y = 0; y < ny; y++) f[y * nx + x] = d[y];
	}
	for (let y = 0; y < ny; y++) {
		for (let x = 0; x < nx; x++) g[x] = f[y * nx + x];
		one(nx);
		for (let x = 0; x < nx; x++) f[y * nx + x] = d[x];
	}
	return f;
}

export class Field {
	readonly nx: number;
	readonly ny: number;
	readonly d: Float32Array;
	base: Float32Array;
	/** no cell holds more than this, so nothing further off can matter to a stamp */
	private top: number;
	private logging = false;
	private logI = new Int32Array(4096);
	private logV = new Float32Array(4096);
	private logN = 0;
	private logTop = 0;
	// per-block maxima, so the biggest gap is cheap to find
	private readonly B = 16;
	private readonly bx: number;
	private readonly bMax: Float32Array;
	private readonly bArg: Int32Array;
	private readonly bDirty: Uint8Array;

	constructor(
		readonly W: number,
		readonly H: number,
		readonly cell: number,
		readonly cap: number
	) {
		this.nx = Math.ceil(W / cell) + 1;
		this.ny = Math.ceil(H / cell) + 1;
		this.d = new Float32Array(this.nx * this.ny);
		this.base = this.d;
		this.top = cap;
		this.bx = Math.ceil(this.nx / this.B);
		const blocks = this.bx * Math.ceil(this.ny / this.B);
		this.bMax = new Float32Array(blocks);
		this.bArg = new Int32Array(blocks);
		this.bDirty = new Uint8Array(blocks).fill(1);
	}

	private dirtyRect(i0: number, i1: number, j0: number, j1: number) {
		const B = this.B;
		for (let bj = (j0 / B) | 0; bj <= ((j1 / B) | 0); bj++)
			for (let bi = (i0 / B) | 0; bi <= ((i1 / B) | 0); bi++)
				this.bDirty[bj * this.bx + bi] = 1;
	}

	private dirtyCell(k: number) {
		this.bDirty[
			((((k / this.nx) | 0) / this.B) | 0) * this.bx +
				(((k % this.nx) / this.B) | 0)
		] = 1;
	}

	/** blocked: 1 where nothing may go, one byte per cell */
	setBlocked(blocked: Uint8Array) {
		const f = new Float64Array(this.nx * this.ny);
		for (let i = 0; i < f.length; i++) f[i] = blocked[i] ? 0 : 1e20;
		edt(f, this.nx, this.ny);
		for (let i = 0; i < f.length; i++)
			this.d[i] = Math.min(Math.sqrt(f[i]) * this.cell, this.cap);
		this.base = this.d.slice();
		this.top = this.cap;
		this.bDirty.fill(1);
	}

	private sample(arr: Float32Array, x: number, y: number) {
		const gx = x / this.cell;
		const gy = y / this.cell;
		if (gx < 0 || gy < 0 || gx >= this.nx - 1 || gy >= this.ny - 1) return 0;
		const i = gx | 0;
		const j = gy | 0;
		const fx = gx - i;
		const fy = gy - j;
		const k = j * this.nx + i;
		const a = arr[k];
		const b = arr[k + 1];
		const c = arr[k + this.nx];
		const d = arr[k + this.nx + 1];
		return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
	}
	at(x: number, y: number) {
		return this.sample(this.d, x, y);
	}
	/** clearance before anything grew */
	atBase(x: number, y: number) {
		return this.sample(this.base, x, y);
	}

	/** which way is away from obstacles */
	grad(x: number, y: number): [number, number] {
		const e = this.cell;
		const gx = this.at(x + e, y) - this.at(x - e, y);
		const gy = this.at(x, y + e) - this.at(x, y - e);
		const l = Math.hypot(gx, gy) || 1;
		return [gx / l, gy / l];
	}

	begin() {
		this.logging = true;
		this.logN = 0;
		this.logTop = this.top;
	}
	/** stop logging but hand the log back, so the change can be lifted out later */
	detach(): FieldLog {
		this.logging = false;
		return {
			I: this.logI.slice(0, this.logN),
			V: this.logV.slice(0, this.logN),
			top: this.logTop
		};
	}
	/** undo a logged change, swapping each value back into the log so `replay` can restore it */
	lift(log: FieldLog) {
		this.top = Math.max(this.top, log.top);
		for (let n = log.I.length - 1; n >= 0; n--) {
			const k = log.I[n];
			const held = this.d[k];
			this.d[k] = log.V[n];
			log.V[n] = held;
			this.dirtyCell(k);
		}
	}
	/** put a lifted change back over whatever was stamped since; values only fall, so the minimum is exact */
	replay(log: FieldLog) {
		for (let n = 0; n < log.I.length; n++) {
			const k = log.I[n];
			if (log.V[n] < this.d[k]) {
				this.d[k] = log.V[n];
				this.dirtyCell(k);
			}
		}
	}
	rollback() {
		this.lift(this.detach());
	}

	/** a disc of radius r becomes an obstacle */
	stamp(x: number, y: number, r: number) {
		const { nx, ny, cell, top, d } = this;
		const R = r + top;
		const i0 = Math.max(0, Math.floor((x - R) / cell));
		const i1 = Math.min(nx - 1, Math.ceil((x + R) / cell));
		const j0 = Math.max(0, Math.floor((y - R) / cell));
		const j1 = Math.min(ny - 1, Math.ceil((y + R) / cell));
		this.dirtyRect(i0, i1, j0, j1);
		for (let j = j0; j <= j1; j++) {
			const dy2 = (j * cell - y) ** 2;
			for (let i = i0, k = j * nx + i0; i <= i1; i++, k++) {
				const dist2 = (i * cell - x) ** 2 + dy2;
				// out of reach of what the cell holds, skipped before the root; the slack leaves rounding to the exact test
				const reach = d[k] + r;
				if (dist2 > reach * reach * (1 + 1e-12)) continue;
				const v = Math.sqrt(dist2) - r;
				if (v >= d[k]) continue;
				if (this.logging) {
					if (this.logN >= this.logI.length) {
						const I = new Int32Array(this.logI.length * 2);
						const V = new Float32Array(this.logV.length * 2);
						I.set(this.logI);
						V.set(this.logV);
						this.logI = I;
						this.logV = V;
					}
					this.logI[this.logN] = k;
					this.logV[this.logN] = d[k];
					this.logN++;
				}
				d[k] = v < 0 ? 0 : v;
			}
		}
	}

	/** the most open spot, and how open it is */
	biggest() {
		const { nx, ny, cell, d, B, bx, bMax, bArg, bDirty } = this;
		for (let b = 0; b < bMax.length; b++) {
			if (!bDirty[b]) continue;
			const bi = b % bx;
			const bj = (b / bx) | 0;
			let best = -1;
			let arg = 0;
			const i1 = Math.min(nx, (bi + 1) * B);
			const j1 = Math.min(ny, (bj + 1) * B);
			for (let j = bj * B; j < j1; j++)
				for (let i = bi * B, k = j * nx + i; i < i1; i++, k++)
					if (d[k] > best) {
						best = d[k];
						arg = k;
					}
			bMax[b] = best;
			bArg[b] = arg;
			bDirty[b] = 0;
		}
		let best = -1;
		let at = 0;
		for (let b = 0; b < bMax.length; b++)
			if (bMax[b] > best) {
				best = bMax[b];
				at = bArg[b];
			}
		this.top = best;
		return { x: (at % nx) * cell, y: Math.floor(at / nx) * cell, d: best };
	}
}
