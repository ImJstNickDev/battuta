import type { Page } from "@playwright/test";

/**
 * Whether the page can play, once a key has been pressed. Firefox never starts on a computer
 * without a sound card, such as those of GitHub: there the app is silent, and nothing is wrong.
 */
export const plays = (page: Page): Promise<boolean> =>
  page.evaluate(async () => {
    const context = new AudioContext();
    const late = new Promise((resolve) => setTimeout(resolve, 2000));
    await Promise.race([context.resume(), late]);
    const running = context.state === "running";
    void context.close();
    return running;
  });
