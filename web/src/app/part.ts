/**
 * A part of a page that is asked for only when it is needed. Once it has come it is given at once
 * and not as a promise, which would leave the page without it for a moment.
 */
export function part<Part>(load: () => Promise<Part>): () => Part | Promise<Part> {
  let here: Part | undefined;
  return () => here ?? load().then((loaded) => (here = loaded));
}
