import type { Point } from './geometry.js';
import type { Vine } from './growth.js';
import {
	groundMarks,
	ornamentSvg,
	vineInput,
	type OrnamentOptions,
	type Size
} from './svg.js';
import { requestVine } from './vines.js';

let count = 0;

/**
 * Draws an ornament behind an element's content and keeps it fitted to it. Returns a function that
 * takes the element and returns its cleanup, which is what a Svelte attachment and a React ref are.
 */
export function ornament(options: OrnamentOptions = {}) {
	return (host: HTMLElement) => {
		const id = `ornament-${++count}`;
		const layer = document.createElement('span');
		layer.ariaHidden = 'true';
		layer.style.cssText =
			'position:absolute;inset:0;z-index:-1;pointer-events:none';

		// the layer sits between the host's background and its content
		const { position, isolation } = host.style;
		if (getComputedStyle(host).position === 'static')
			host.style.position = 'relative';
		host.style.isolation = 'isolate';
		host.append(layer);

		let size: Size | null = null;
		let ground = '';
		let groundSize: Size | null = null;
		let vine: Vine | undefined;
		let growth: AbortController | undefined;
		let timer: ReturnType<typeof setTimeout> | undefined;

		const draw = () => {
			if (size) layer.innerHTML = ornamentSvg(options, size, vine, id, ground);
		};

		const grow = async (signal: AbortSignal) => {
			await document.fonts.ready;
			if (signal.aborted || !size) return;
			const keep = contentShapes(host, layer);
			const grown = await requestVine(vineInput(options, size, keep), signal);
			if (signal.aborted || grown === vine) return;
			vine = grown;
			draw();
		};
		// the ground and the vine are slow to make, so they wait for the size and content to settle
		const settle = () => {
			if (size && size !== groundSize) {
				groundSize = size;
				ground = groundMarks(options, size);
				draw();
			}
			if (!options.vine) return;
			growth = new AbortController();
			grow(growth.signal).catch((error) =>
				console.error('[vinework] no vine:', error)
			);
		};
		const settleSoon = () => {
			growth?.abort();
			clearTimeout(timer);
			timer = setTimeout(settle, 120);
		};

		const resizes = new ResizeObserver(() => {
			const width = layer.offsetWidth;
			const height = layer.offsetHeight;
			if (!width || !height) return;
			if (size?.width === width && size.height === height) return;
			const first = !size;
			size = { width, height };
			if (first) return settle();
			draw();
			settleSoon();
		});
		resizes.observe(layer);

		const edits = new MutationObserver((records) => {
			// setting the host's textContent takes the layer with it
			if (layer.parentNode !== host) host.append(layer);
			if (records.some((record) => !layer.contains(record.target)))
				settleSoon();
		});
		edits.observe(host, {
			childList: true,
			characterData: true,
			subtree: true
		});

		return () => {
			growth?.abort();
			clearTimeout(timer);
			resizes.disconnect();
			edits.disconnect();
			layer.remove();
			Object.assign(host.style, { position, isolation });
		};
	};
}

/** The content's text, media and controls as rectangles in the layer's px, for the vine to keep clear of. */
function contentShapes(host: HTMLElement, layer: HTMLElement) {
	const origin = layer.getBoundingClientRect();
	// client rects are scaled by any transform on the way up, such as a dialog zooming in
	const zoom = origin.width / layer.offsetWidth || 1;
	const rects: DOMRect[] = [];
	const range = document.createRange();
	const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		if (!node.textContent?.trim()) continue;
		range.selectNodeContents(node);
		rects.push(...range.getClientRects());
	}
	for (const el of host.querySelectorAll(
		'img, svg, video, canvas, button, input, select, textarea, [data-ornament-keep]'
	))
		if (!layer.contains(el)) rects.push(el.getBoundingClientRect());
	return rects
		.filter((r) => r.width > 0 && r.height > 0)
		.map((r): Point[] => {
			const x0 = (r.left - origin.left) / zoom;
			const y0 = (r.top - origin.top) / zoom;
			const x1 = x0 + r.width / zoom;
			const y1 = y0 + r.height / zoom;
			return [
				[x0, y0],
				[x1, y0],
				[x1, y1],
				[x0, y1]
			];
		});
}
