import type { Vine, VineInput } from './growth.js';

type Job = {
	input: VineInput;
	key: string;
	signal: AbortSignal;
	resolve: (vine: Vine) => void;
	reject: (reason: Error) => void;
};

// One worker grows every vine on the page, one job at a time, so an element that has moved on
// before its turn costs nothing
let worker: Worker | null = null;
let running: Job | null = null;
const waiting: Job[] = [];
// the same input grows the same vine, so a remount or a resize back is free; oldest out first
const grown = new Map<string, Vine>();
const KEEP_VINES = 32;

/** The vine for an input. Never settles if `signal` aborts before the vine's turn comes. */
export function requestVine(input: VineInput, signal: AbortSignal) {
	const key = JSON.stringify(input);
	const known = grown.get(key);
	if (known) return Promise.resolve(known);
	return new Promise<Vine>((resolve, reject) => {
		waiting.push({ input, key, signal, resolve, reject });
		growNext();
	});
}

function growNext() {
	if (running) return;
	let job = waiting.shift();
	while (job?.signal.aborted) job = waiting.shift();
	if (!job) return;
	running = job;
	try {
		worker ??= startWorker();
		worker.postMessage(job.input);
	} catch (error) {
		fail(`vine worker could not start: ${error}`);
	}
}

function startWorker() {
	const w = new Worker(new URL('./worker.js', import.meta.url), {
		type: 'module'
	});
	w.onmessage = (e: MessageEvent<Vine>) => {
		const done = running;
		running = null;
		if (done) {
			grown.set(done.key, e.data);
			if (grown.size > KEEP_VINES) {
				const [oldest] = grown.keys();
				grown.delete(oldest);
			}
			done.resolve(e.data);
		}
		growNext();
	};
	w.onerror = (e) => fail(e.message || 'vine worker could not load');
	return w;
}

/** A worker that failed may never answer again, so the next job starts a new one. */
function fail(message: string) {
	const failed = running;
	running = null;
	worker?.terminate();
	worker = null;
	failed?.reject(new Error(message));
	growNext();
}
