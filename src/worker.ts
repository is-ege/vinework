// Grows vines off the main thread: a card's vine takes tens of milliseconds, a page of them far more.
import { growVine, type VineInput } from './growth.js';

self.onmessage = (e: MessageEvent<VineInput>) => {
	self.postMessage(growVine(e.data));
};
