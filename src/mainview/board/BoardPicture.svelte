<!-- A small picture of the Board theme, for the user who chooses. Its colours are its own, whichever theme shows it. -->
<svg viewBox="0 0 240 150" class="block h-auto w-full" aria-hidden="true">
  <rect width="240" height="150" fill="#ffffff" />
  <!-- The places -->
  <rect width="240" height="20" fill="#f8f7f5" />
  <rect x="8" y="5" width="28" height="10" rx="3" fill="#f1dfe9" />
  <rect x="13" y="8" width="18" height="4" rx="2" fill="#651f46" />
  {#each [44, 74, 104] as x (x)}<rect {x} y="8" width="20" height="4" rx="2" fill="#958e85" />{/each}
  <circle cx="228" cy="10" r="5" fill="#7b2c57" />
  <path d="M0 20h240" stroke="#e2dfd9" />
  <!-- The columns, and the strip that closes a task -->
  {#each [{ x: 8, cards: 4 }, { x: 74, cards: 2 }, { x: 140, cards: 3 }] as { x, cards } (x)}
    <rect {x} y="28" width="60" height="114" rx="5" fill="#f0eeea" />
    <rect x={x + 6} y="34" width="26" height="5" rx="2" fill="#403b36" />
    {#each Array(cards) as _, row (row)}
      <g transform="translate({x + 4} {45 + row * 24})">
        <rect width="52" height="20" rx="3" fill="#ffffff" stroke="#c9c4bb" />
        <rect x="5" y="5" width={[36, 28, 40, 32][(row + cards) % 4]} height="4" rx="2" fill="#403b36" />
        <rect x="5" y="12" width="4" height="4" rx="1" fill={['#0f7f8c', '#7a4fbf', '#b4540a'][(row + cards) % 3]} />
        <rect x="12" y="12.5" width="18" height="3" rx="1.5" fill="#958e85" />
      </g>
    {/each}
  {/each}
  <rect x="207" y="29" width="25" height="112" rx="5" fill="none" stroke="#958e85" stroke-dasharray="4 3" />
  <path d="M215 40l3.500 3.500 6-7" fill="none" stroke="#565049" stroke-width="2" />
  <!-- A card on its way to the next column -->
  <g transform="translate(92 98) rotate(4)">
    <rect width="54" height="22" rx="3" fill="#ffffff" stroke="#7b2c57" stroke-width="1.5" />
    <rect x="6" y="6" width="34" height="4" rx="2" fill="#403b36" />
    <rect x="6" y="13.500" width="20" height="3" rx="1.5" fill="#958e85" />
  </g>
</svg>
