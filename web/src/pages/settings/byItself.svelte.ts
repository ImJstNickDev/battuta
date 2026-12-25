import type { Attachment } from "svelte/attachments";
import { calm } from "../../look/stairs";

/**
 * Counts presses that nobody makes: a line that types itself once, when it comes into the window,
 * and again when `again` changes to something that is not `false`. Without motion it is typed
 * already.
 */
export function byItself(
  length: () => number,
  wait: (index: number) => number,
  again: () => unknown,
) {
  let count = $state(calm() ? length() : 0);
  let next: ReturnType<typeof setTimeout> | undefined;

  function begin(): void {
    clearTimeout(next);
    count = calm() ? length() : 0;
    later();
  }
  function later(): void {
    if (count >= length()) return;
    next = setTimeout(
      () => {
        count += 1;
        later();
      },
      count === 0 ? 400 : wait(count),
    );
  }

  const seen: Attachment = (element) => {
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      watch.disconnect();
      begin();
    });
    watch.observe(element);
    return () => {
      watch.disconnect();
      clearTimeout(next);
    };
  };

  let before = again();
  $effect(() => {
    const now = again();
    if (now !== false && now !== before) begin();
    before = now;
  });

  return {
    seen,
    get count() {
      return count;
    },
  };
}
