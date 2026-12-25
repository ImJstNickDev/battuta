/**
 * Brings the typeface that is worn, and dresses the large titles with it, if it suits them.
 * It never rejects: no page waits for a file that cannot come.
 *
 * Its id is also its family. A text to type asks for `"<id>", "Atkinson Next", sans-serif`: it
 * keeps the usual letters when the id is `plain`, or when the file could not come.
 */
export async function wear(id: string): Promise<void> {
  const titles =
    id === "plain"
      ? ""
      : await import("./typefaces").then(
          ({ bring }) => bring(id),
          () => "",
        );
  document.documentElement.style.setProperty("--titles", titles);
}
