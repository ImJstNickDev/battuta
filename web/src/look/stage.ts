import type { Stage } from "./stairs";

const pixels = (style: CSSStyleDeclaration, name: string) =>
  Number.parseFloat(style.getPropertyValue(name));

/** Tells the room that an element has, now and whenever it changes. */
export const staged = (tell: (stage: Stage) => void) => (element: HTMLElement) => {
  const measure = () => {
    const style = getComputedStyle(element);
    tell({
      width: element.clientWidth,
      height: element.clientHeight,
      margin: pixels(style, "--margin"),
      d: pixels(style, "--d"),
      spaced: pixels(style, "--spaced"),
    });
  };
  const resized = new ResizeObserver(measure);
  resized.observe(element);
  addEventListener("spaced", measure);
  measure();
  return () => {
    resized.disconnect();
    removeEventListener("spaced", measure);
  };
};
