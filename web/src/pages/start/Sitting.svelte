<script lang="ts">
  import { m } from "../../paraglide/messages";
</script>

<!-- You at your desk, seen from the side: the ball has a body, and words where they belong. -->
<div>
  <svg viewBox="0 0 640 520" aria-hidden="true">
    <path
      class="things"
      d="M52 170h24l62 200h152v24H121z M202 394h24v104h52v22H150v-22h52z M340 292h300v22h-8v206h-24V314H340z"
    />
    <path class="screen" d="M552 96h24v168h-4v16h34v12h-88v-12h34v-16h0z M404 280h84l5 12h-84z" />
    <g class="you">
      <path d="M86 170h68l48 154h188l-12 46 14 104h74v46H340L324 370H148z" />
      <path class="arm" d="M112 184h42l40 80h210v30H168z" />
      <circle cx="132" cy="106" r="52" />
    </g>
  </svg>
  <p class="eyes">{m.start_eyes()}</p>
  <p class="wrists">{m.start_wrists()}</p>
  <p class="back">{m.start_back()}</p>
  <p class="feet">{m.start_feet()}</p>
</div>

<style>
  div {
    position: relative;
    aspect-ratio: 640 / 520;
    font-size: max(1.0625rem, calc(21 * var(--d)));
    font-weight: 700;
    line-height: 1.15;
  }

  svg {
    display: block;
    width: 100%;
    overflow: visible;
  }

  .things {
    fill: var(--later);
  }

  .screen {
    fill: var(--done);
  }

  .you {
    fill: var(--hand);
  }

  /* Between the body and the desk, or nobody would see it. */
  .arm {
    fill: color-mix(in oklab, var(--hand), var(--you) 45%);
  }

  circle {
    fill: var(--you);
  }

  p {
    position: absolute;
  }

  .eyes {
    top: 14%;
    right: 16%;
    left: 34%;
    text-align: center;
  }

  .back {
    top: 50%;
    right: 90%;
    width: max-content;
    max-width: 8em;
    text-align: right;
  }

  .wrists {
    top: 39%;
    left: 40%;
  }

  .feet {
    top: 102%;
    left: 46%;
  }
</style>
