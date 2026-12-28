import {
	bands,
	corners,
	fieldInset,
	frames,
	ornament,
	patterns,
	VINES,
	type OrnamentOptions
} from '../src/index.js';

const $ = <E extends HTMLElement = HTMLElement>(id: string) =>
	document.getElementById(id) as E;
const keys = <K extends string>(family: Record<K, unknown>) =>
	Object.keys(family) as K[];

const root = document.documentElement.style;
const colours = ['ink', 'card', 'text'].map((id) => $<HTMLInputElement>(id));
for (const input of colours)
	input.oninput = () => root.setProperty(`--${input.id}`, input.value);

function useThemeColours() {
	for (const input of colours) {
		root.removeProperty(`--${input.id}`);
		// the stylesheet gives each input its own colour as `color`, which resolves light-dark()
		const rgb = getComputedStyle(input).color.match(/\d+/g)!.slice(0, 3);
		input.value = `#${rgb.map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
	}
}
useThemeColours();
$<HTMLSelectElement>('theme').onchange = (e) => {
	root.colorScheme = (e.currentTarget as HTMLSelectElement).value;
	useThemeColours();
};

function card(section: string, title: string, options: OrnamentOptions) {
	const el = document.createElement('article');
	el.innerHTML = `<h3>${title}</h3>`;
	el.style.padding = `${fieldInset(options) + 16}px`;
	$(section).append(el);
	ornament(options)(el);
}

for (const name of keys(VINES)) {
	card('vines', name, { vine: VINES[name], seed: name });
	card('solid', name, {
		vine: { ...VINES[name], fill: 'paper' },
		ground: 'solid',
		seed: name
	});
}
const frameKinds = keys(frames);
const bandKinds = keys(bands);
const cornerKinds = keys(corners);
keys(patterns).forEach((ground, i) => {
	const band = bandKinds[i % bandKinds.length];
	const corner = cornerKinds[i % cornerKinds.length];
	const frame = frameKinds[i % frameKinds.length];
	card('frames', `${ground}, ${band}, ${corner}`, {
		ground,
		band,
		corner,
		frame
	});
});

const small = { margin: 2, outer: 1, gap: 4, inner: 0.5 };
ornament({ ...small, band: 'beads' })($('button'));
ornament({ ...small, gap: 0, inner: 0, ground: 'hatch', spacing: 4 })(
	$('badge')
);
ornament({
	margin: 4,
	outer: 0,
	gap: 0,
	inner: 0,
	vine: VINES.ratdolt,
	seed: 'quote'
})($('quote'));

// --- the controls -------------------------------------------------------------------------------

const pickers = {
	vine: ['none', ...keys(VINES)],
	frame: frameKinds,
	band: ['none', ...bandKinds],
	corner: ['none', ...cornerKinds],
	ground: ['none', ...keys(patterns)],
	print: ['on', 'off']
};
const start: Record<string, string> = {
	vine: 'kelmscott',
	frame: 'rounded',
	band: 'rope',
	corner: 'rosettes'
};
// [min, max, step, value]
const ranges: Record<string, [number, number, number, number]> = {
	margin: [0, 30, 1, 6],
	outer: [0, 8, 0.25, 1.5],
	gap: [2, 30, 0.5, 9],
	inner: [0, 6, 0.25, 1],
	cornerSize: [3, 20, 0.5, 7],
	spacing: [3, 30, 0.5, 7],
	angle: [0, 180, 1, 0],
	weight: [0.25, 4, 0.25, 1],
	scale: [0.15, 1, 0.05, 0.3],
	clear: [0, 40, 1, 10]
};
const form = $<HTMLFormElement>('controls');
form.innerHTML =
	Object.entries(pickers)
		.map(
			([name, kinds]) =>
				`<label>${name}<select name="${name}">${kinds.map((kind) => `<option${kind === start[name] ? ' selected' : ''}>${kind}</option>`).join('')}</select></label>`
		)
		.join('') +
	'<label>seed<input name="seed" value="site-meeting"></label>' +
	Object.entries(ranges)
		.map(
			([name, [min, max, step, value]]) =>
				`<label>${name}<input type="range" name="${name}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`
		)
		.join('');

let detach = () => {};
function redraw() {
	const { vine, print, seed, ...rest } = Object.fromEntries(
		[...new FormData(form)].filter(([, value]) => value !== 'none')
	) as Record<string, string>;
	const options = {
		...Object.fromEntries(
			Object.entries(rest).map(([k, v]) => [k, k in ranges ? Number(v) : v])
		),
		seed,
		vine: vine && VINES[vine as keyof typeof VINES],
		print: print === 'on' ? {} : false
	} as OrnamentOptions;
	detach();
	$('sample').style.padding = `${fieldInset(options) + 16}px`;
	detach = ornament(options)($('sample'));
}
form.oninput = redraw;
form.onsubmit = (e) => e.preventDefault();
redraw();
