import type { Box, Stage } from "./stairs";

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

/** Tells where the words of the page are that share the window with some steps, line by line. */
export const beside = (tell: (words: readonly Box[]) => void) => (element: HTMLElement) => {
  const told = element.closest("main")?.querySelector(".told");
  if (!told) return undefined;
  const measure = () => {
    const ground = element.getBoundingClientRect();
    const range = document.createRange();
    const lines = [...told.querySelectorAll("*")].flatMap((one) => {
      if (one.matches("button, [role=listitem]")) return [one.getBoundingClientRect()];
      return [...one.childNodes].flatMap((node) => {
        if (!(node instanceof Text) || one.closest(".unseen")) return [];
        range.selectNode(node);
        return Array.from(range.getClientRects());
      });
    });
    tell(
      lines
        .filter(({ width }) => width > 0)
        .map(({ left, right, top, bottom }) => ({
          left: left - ground.left,
          right: right - ground.left,
          top: top - ground.bottom,
          bottom: bottom - ground.bottom,
        })),
    );
  };
  const resized = new ResizeObserver(measure);
  for (const one of [told, element]) resized.observe(one);
  measure();
  return () => resized.disconnect();
};
