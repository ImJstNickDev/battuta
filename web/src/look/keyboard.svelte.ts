/** Whether somebody can type here. On a phone nobody does, until a key of a real keyboard goes down. */
class Keyboard {
  here = $state(!matchMedia("(pointer: coarse) and (hover: none)").matches);

  constructor() {
    if (this.here) return;
    const pressed = ({ target }: KeyboardEvent): void => {
      // In a field it may be the keyboard on the screen.
      if (target instanceof Element && target.matches("input, textarea")) return;
      this.here = true;
      removeEventListener("keydown", pressed, true);
    };
    addEventListener("keydown", pressed, true);
  }
}

export const keyboard = new Keyboard();
