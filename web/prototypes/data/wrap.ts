/** Breaks a line after its spaces, so that each part fits in `room`. */
export function wrap<Cell extends { readonly character: string }>(
  cells: readonly Cell[],
  widthOf: (cell: Cell) => number,
  room: number,
): Cell[][] {
  const parts: Cell[][] = [];
  let word: Cell[] = [];
  let left = 0;
  cells.forEach((cell, index) => {
    word.push(cell);
    if (cell.character !== " " && index < cells.length - 1) return;
    const width = word.reduce((sum, each) => sum + widthOf(each), 0);
    if (width > left) {
      parts.push([]);
      left = room;
    }
    parts.at(-1)?.push(...word);
    left -= width;
    word = [];
  });
  return parts;
}
