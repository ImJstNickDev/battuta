/** Whether somebody can type here. On a phone nobody does, until a key of a real keyboard goes down. */
class Hands {
  typing = $state(!matchMedia("(pointer: coarse) and (hover: none)").matches);

  constructor() {
    if (this.typing) return;
    addEventListener("keydown", () => (this.typing = true), { once: true, capture: true });
  }
}

export const hands = new Hands();
