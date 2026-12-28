import {
	circlePoly,
	closedPath,
	svgPaths,
	type Geometry,
	type Point
} from './geometry.js';
import { hash, type Vine, type VineInput, type VineStyle } from './growth.js';
import {
	bandGeometry,
	cornerGeometry,
	frameLayout,
	frameRules,
	patternGeometry,
	PRINT_DEFAULT,
	printPixels,
	type BandKind,
	type CornerKind,
	type FrameKind,
	type FrameRules,
	type PatternKind,
	type PrintStyle
} from './kinds.js';

export type OrnamentOptions = Partial<FrameRules> & {
	frame?: FrameKind;
	band?: BandKind;
	corner?: CornerKind;
	cornerSize?: number;
	ground?: PatternKind;
	/** the ground pattern's spacing, angle (degrees) and line weight */
	spacing?: number;
	angle?: number;
	weight?: number;
	/** a vine grown round the content: a style from VINES, or any of its settings */
	vine?: Partial<VineStyle>;
	/** the same seed grows the same vine */
	seed?: string | number;
	/** how big the vine is drawn: px per unit of its settings */
	scale?: number;
	/** px the vine keeps from the content */
	clear?: number;
	/** how the ornament is printed (rough edges, wobble, mottle), or false for clean vector */
	print?: Partial<PrintStyle> | false;
};

export type Size = { width: number; height: number };

const withDefaults = ({
	frame = 'rect',
	cornerSize = 7,
	spacing = 7,
	angle = 0,
	weight = 1,
	seed = 'vinework',
	scale = 0.3,
	clear = 10,
	print = {},
	band,
	corner,
	ground,
	vine,
	...rules
}: OrnamentOptions) => ({
	frame,
	rules: frameRules(rules),
	cornerSize,
	spacing,
	angle,
	weight,
	seed,
	scale,
	clear,
	print,
	band,
	corner,
	ground,
	vine
});

/** What to grow for an ornament of this size, keeping clear of `keep` (px polygons) and its own corners. */
export function vineInput(
	options: OrnamentOptions,
	{ width, height }: Size,
	keep: Point[][] = []
): VineInput {
	const o = withDefaults(options);
	const { field } = frameLayout(o.frame, width, height, o.rules);
	const corners = o.corner && cornerGeometry(o.corner, field, o.cornerSize);
	return {
		width,
		height,
		region: field,
		keep: corners
			? [
					...keep,
					...corners.polys,
					...corners.dots.map(([x, y, r]) => circlePoly(x, y, r))
				]
			: keep,
		clear: o.clear,
		style: o.vine ?? {},
		seed: o.seed,
		scale: o.scale,
		budget: 4000
	};
}

// Numbers only, so an option that arrives as a string can't write markup
const num = (v: number) => Number(Number(v).toFixed(5));

function marks(p: ReturnType<typeof svgPaths>, stroke: number) {
	return (
		(p.shapes && `<path d="${p.shapes}" fill="currentColor"/>`) +
		(p.lines &&
			`<path d="${p.lines}" fill="none" stroke="currentColor" stroke-width="${num(stroke)}" stroke-linecap="round" stroke-linejoin="round"/>`) +
		(p.dots && `<path d="${p.dots}" fill="currentColor"/>`)
	);
}

const PAPER = 'style="color:var(--ornament-paper,Canvas)"';
const GROUND =
	'style="color:var(--ornament-ground,color-mix(in srgb,currentColor 15%,transparent))"';

/** The body and the detail over it. The second printing (a tint, or knocked-out detail) can sit off the first. */
function vineMarks(vine: Vine, [mx, my]: readonly [number, number]) {
	const off = `transform="translate(${num(mx)} ${num(my)})"`;
	const body = {
		ink: '',
		paper: PAPER,
		tint: `fill-opacity="0.3" ${off}`
	}[vine.fill];
	const outline =
		vine.outline > 0
			? `<path d="${vine.body.shapes + vine.body.dots}" fill="none" stroke="currentColor" stroke-width="${num(vine.outline)}" stroke-linejoin="round"/>`
			: '';
	return `${outline}<g ${body}>${marks(vine.body, 0)}</g><g ${vine.fill === 'ink' ? `${PAPER} ${off}` : ''}>${marks(vine.detail, vine.detailW)}</g>`;
}

/**
 * The printing: the drawing displaced by a hand's wobble, then by the ink's rough and ragged edges;
 * then masked by an uneven ink density and, if any, flecks it missed.
 */
function printFilter(p: ReturnType<typeof printPixels>, id: string) {
	const noise = (freq: number, octaves: number, seed: number, result: string) =>
		`<feTurbulence type="fractalNoise" baseFrequency="${num(freq)}" numOctaves="${octaves}" seed="${p.seed + seed}" result="${result}"/>`;
	let drawing = 'SourceGraphic';
	// a displacement of zero changes nothing, so its stage is left out
	const displace = (
		amount: number,
		freq: number,
		octaves: number,
		seed: number,
		name: string
	) => {
		if (!(amount > 0)) return '';
		const from = drawing;
		drawing = name;
		return `${noise(freq, octaves, seed, `${name}-noise`)}<feDisplacementMap in="${from}" in2="${name}-noise" scale="${num(amount)}" xChannelSelector="R" yChannelSelector="G" result="${name}"/>`;
	};
	const displaced =
		displace(p.wobble, p.wobbleFreq, 2, 0, 'wobble') +
		displace(p.rough, p.roughFreq, 3, 1, 'rough') +
		displace(p.edge, p.edgeFreq, 2, 2, 'edge');
	const mottled = `${noise(p.mottleFreq, 4, 3, 'density')}<feColorMatrix in="density" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${num(-p.mottle)} 0 0 0 1" result="mottle"/><feComposite in="${drawing}" in2="mottle" operator="in" result="mottled"/>`;
	const speckled =
		p.speckle > 0
			? `${noise(p.speckleFreq, 2, 4, 'flecks')}<feColorMatrix in="flecks" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -40 0 0 0 ${num(40 * (0.8 - p.speckle * 0.25))}" result="took"/><feComposite in="mottled" in2="took" operator="in"/>`
			: '';
	return `<filter id="${id}-print" color-interpolation-filters="sRGB">${displaced}${mottled}${speckled}</filter>`;
}

/** The ground pattern's marks. A fine one takes far longer to make than the rest of the ornament. */
export function groundMarks(options: OrnamentOptions, { width, height }: Size) {
	const o = withDefaults(options);
	if (!o.ground) return '';
	const { field } = frameLayout(o.frame, width, height, o.rules);
	const xs = field.map(([x]) => x);
	const ys = field.map(([, y]) => y);
	const x = Math.min(...xs);
	const y = Math.min(...ys);
	const box = { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
	return marks(svgPaths(patternGeometry(o.ground, box, o)), o.weight);
}

/**
 * An ornament as standalone SVG markup, coloured by currentColor and the --ornament-* properties.
 * `id` prefixes the ids inside it, so give each one in a document its own. `ground` is the pattern's
 * marks, for a caller that already has them.
 */
export function ornamentSvg(
	options: OrnamentOptions,
	size: Size,
	vine?: Vine,
	id = 'ornament',
	ground = groundMarks(options, size)
) {
	const o = withDefaults(options);
	const { width, height } = size;
	const layout = frameLayout(o.frame, width, height, o.rules);
	const print =
		o.print &&
		printPixels({ ...PRINT_DEFAULT, ...o.print }, o.scale, hash(o.seed));
	const draw = (geometry: Geometry, stroke: number) =>
		marks(svgPaths(geometry), stroke);

	const rules = layout.rules
		.map(
			(rule) =>
				`<path d="${closedPath([rule.pts])}" fill="none" stroke="currentColor" stroke-width="${num(rule.width)}"/>`
		)
		.join('');
	const band = o.band
		? draw(
				bandGeometry(o.band, layout.band.path, o.rules.gap),
				Math.max(0.8, o.rules.gap * 0.09)
			)
		: '';
	const corner = o.corner
		? draw(cornerGeometry(o.corner, layout.field, o.cornerSize), 1.25)
		: '';

	// between a resize and the redraw that follows, the ground and vine are still the old size's
	const grown =
		(ground && `<g ${GROUND}>${ground}</g>`) +
		(vine ? vineMarks(vine, print ? print.misreg : [0, 0]) : '');
	const field =
		grown &&
		`<clipPath id="${id}-field"><path d="${closedPath([layout.field])}"/></clipPath><g clip-path="url(#${id}-field)">${grown}</g>`;

	return `<svg xmlns="http://www.w3.org/2000/svg" width="${num(width)}" height="${num(height)}" viewBox="0 0 ${num(width)} ${num(height)}" aria-hidden="true" style="display:block;color:var(--ornament-ink,currentColor)">${print ? printFilter(print, id) : ''}<g${print ? ` filter="url(#${id}-print)"` : ''}>${field}${rules}${band}${corner}</g></svg>`;
}
