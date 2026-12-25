import { expect, test } from "vitest";
import { tellStory } from "./stories";

/** `STORIES=100000 pnpm --filter @battuta/web stories` tells more; `FROM` is the first of them. */
const STORIES = Number(process.env["STORIES"] ?? 2000);
const FROM = Number(process.env["FROM"] ?? 0);

test(`${STORIES} random stories end with the same facts everywhere`, { timeout: 0 }, async () => {
  const wrong: string[] = [];
  for (let seed = FROM; seed < FROM + STORIES && wrong.length < 10; seed++) {
    await tellStory({ seed, steps: 20 + (seed % 5) * 30 }).catch((error: unknown) => {
      wrong.push(String(error));
    });
  }
  expect(wrong).toEqual([]);
});
