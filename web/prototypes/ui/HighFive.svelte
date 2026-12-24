<!-- An open hand, made of the same thick lines as the hands of the lesson. -->
<svg class="hand" viewBox="0 0 440 560" aria-hidden="true">
  <g class="open">
    <path class="palm" d="M166 340L262 330L268 440L254 600H178Z" />
    <path d="M176 600C176 470 140 370 74 214" />
    <path d="M184 380L144 126" />
    <path d="M218 360V84" />
    <path d="M254 380L298 130" />
    <path d="M250 600C252 500 330 450 372 330" />
  </g>
  <g class="rays">
    <path d="M50 134L37 102" />
    <path d="M128 40L122 6" />
    <path d="M218 4V-30" />
    <path d="M316 48L323 14" />
    <path d="M398 254L410 222" />
  </g>
</svg>

<style>
  .hand {
    display: block;
    height: calc(600 * var(--d));
    overflow: visible;
  }

  .open {
    fill: none;
    stroke: var(--hand);
    stroke-width: 64;
    stroke-linecap: round;
    stroke-linejoin: round;
    transform-origin: 50% 100%;
    animation: clap 420ms 260ms cubic-bezier(0.2, 0.8, 0.3, 1.25) backwards;
  }

  .palm {
    fill: var(--hand);
  }

  .rays {
    stroke: var(--rays);
    stroke-width: 18;
    stroke-linecap: round;
    transform-origin: 50% 40%;
    animation: burst 260ms 600ms ease-out backwards;
  }

  @keyframes clap {
    from {
      transform: translateY(70%) rotate(24deg);
    }
  }

  @keyframes burst {
    from {
      opacity: 0;
      transform: scale(0.82);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .open,
    .rays {
      animation: none;
    }
  }
</style>
