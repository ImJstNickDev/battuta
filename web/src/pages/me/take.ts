/** Takes an answer unless something else was asked in the meantime: for an `$effect`. */
export function take<Value>(answer: Promise<Value>, use: (value: Value) => void): () => void {
  let current = true;
  void (async () => {
    const value = await answer;
    if (current) use(value);
  })();
  return () => {
    current = false;
  };
}
