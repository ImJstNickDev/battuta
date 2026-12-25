import { makeRace } from "../../api/client";
import { go } from "../../app/router.svelte";
import { app } from "../../state/app.svelte";
import { problem } from "./said";

/** Makes the room of a live race, from every page that offers it. */
class Room {
  busy = $state(false);
  problem = $state("");

  make = async (): Promise<void> => {
    // The bar can be pressed again before the answer.
    if (this.busy) return;
    this.busy = true;
    this.problem = "";
    try {
      const { code } = await makeRace({ language: app.settings.language });
      go(`/race/${code}`);
    } catch (error) {
      this.problem = problem(error);
    }
    this.busy = false;
  };
}

export const room = new Room();
