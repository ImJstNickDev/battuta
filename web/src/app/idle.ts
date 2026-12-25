/** When there is nothing else to do: somebody may be typing, or watching the ball. */
export const idle = (): Promise<unknown> =>
  new Promise((resolve) => {
    // Safari has no idle time.
    if ("requestIdleCallback" in window) requestIdleCallback(resolve);
    else setTimeout(resolve, 200);
  });
