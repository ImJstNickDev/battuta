/** What an administrator wrote, in pieces: addresses become links, the rest stays text. */
export function linked(text: string): readonly { readonly text: string; readonly href?: string }[] {
  return text
    .split(/(https?:\/\/[^\s,;]*[^\s,;.)]|[^\s,;:<>()]+@[^\s,;:<>()]+\.\p{L}+)/u)
    .flatMap((piece, index) => {
      if (piece === "") return [];
      if (index % 2 === 0) return [{ text: piece }];
      return [{ text: piece, href: piece.startsWith("http") ? piece : `mailto:${piece}` }];
    });
}
