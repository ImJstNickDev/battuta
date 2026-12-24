<!-- The hand that waits for the ball, seen from the palm. It is white, because it is there to be
     struck. Every finger is a thick line, and the fingers part with a round edge. -->
<svg viewBox="-210 -250 420 560" aria-hidden="true">
  <g class="hand">
    <path class="finger" d="M-92 90C-96 40-118-40-142-100" />
    <path class="finger" d="M-34 60C-36-10-48-110-56-176" />
    <path class="finger" d="M27 60C27-20 32-120 36-194" />
    <path class="finger" d="M88 80C92 10 112-90 126-158" />
    <path class="finger thumb" d="M66 250C120 210 152 150 186 74" />
  </g>
  <path
    class="palm"
    mask="url(#folds)"
    d="M-120 60L-119 24H115L118 84C120 130 128 142 140 148L118 236C104 262 92 280 90 320H-82C-84 250-112 200-118 120z"
  />
  <mask id="folds" maskUnits="userSpaceOnUse" x="-210" y="-250" width="420" height="600">
    <path fill="#fff" d="M-210-250H210V350H-210z" />
    <circle cx="-69.4" cy="24" r="7.0" />
    <circle cx="-4.2" cy="24" r="4.8" />
    <circle cx="60.4" cy="24" r="6.4" />
  </mask>
</svg>

<style>
  svg {
    display: block;
    height: var(--tall);
    overflow: visible;
  }

  .finger {
    fill: none;
    stroke: var(--strike);
    stroke-width: 54;
    stroke-linecap: round;
  }

  .thumb {
    stroke-width: 58;
  }

  .palm {
    fill: var(--strike);
  }

  /* White is not there any more: the hand has to be seen all the same. */
  @media (forced-colors: active) {
    .finger {
      stroke: CanvasText;
    }

    .palm {
      fill: CanvasText;
    }
  }
</style>
