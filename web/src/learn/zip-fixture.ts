/** Only for the tests: writes a ZIP archive with nothing but what a reader looks at. */
export async function zipOf(
  files: Readonly<Record<string, string>>,
  stored: readonly string[] = [],
): Promise<Uint8Array<ArrayBuffer>> {
  const encoder = new TextEncoder();
  const [body, list]: [BlobPart[], BlobPart[]] = [[], []];
  let at = 0;
  let listed = 0;
  for (const [title, content] of Object.entries(files)) {
    const name = encoder.encode(title);
    const packed = stored.includes(title)
      ? encoder.encode(content)
      : new Uint8Array(
          await new Response(
            new Blob([content]).stream().pipeThrough(new CompressionStream("deflate-raw")),
          ).arrayBuffer(),
        );
    const both = new DataView(new ArrayBuffer(26));
    both.setUint16(0, 20, true);
    both.setUint16(4, stored.includes(title) ? 0 : 8, true);
    both.setUint32(14, packed.length, true);
    both.setUint16(22, name.length, true);
    const place = new DataView(new ArrayBuffer(14));
    place.setUint32(10, at, true);
    body.push(Uint8Array.of(0x50, 0x4b, 3, 4), both.buffer, name, packed);
    list.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), both.buffer, place.buffer, name);
    at += 30 + name.length + packed.length;
    listed += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(18));
  end.setUint16(6, Object.keys(files).length, true);
  end.setUint32(8, listed, true);
  end.setUint32(12, at, true);
  const whole = new Blob([...body, ...list, Uint8Array.of(0x50, 0x4b, 5, 6), end.buffer]);
  return new Uint8Array(await whole.arrayBuffer());
}
