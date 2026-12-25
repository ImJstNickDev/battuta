/** Times of one key press, in milliseconds. */
export interface Sample {
  /** Our own work: from the first listener to the last. */
  work: number;
  /** From the key press to the end of the frame that shows it. */
  painted: number;
}

declare global {
  interface Window {
    samples: Sample[];
  }
}

/** Starts to measure every key press, before the page has any listener of its own. */
export function sample(): void {
  window.samples = [];
  let started = 0;
  // The capture phase on the window runs before every other listener, and the
  // bubble phase after all of them.
  window.addEventListener("keydown", () => (started = performance.now()), { capture: true });
  window.addEventListener("keydown", (event) => {
    const work = performance.now() - started;
    requestAnimationFrame(() => {
      // Runs right after this frame is painted.
      const { port1, port2 } = new MessageChannel();
      port1.addEventListener("message", () => {
        window.samples.push({ work, painted: performance.now() - event.timeStamp });
        port1.close();
      });
      port1.start();
      port2.postMessage(null);
    });
  });
}
