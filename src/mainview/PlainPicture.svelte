<!-- A small picture of the Plain theme, for the user who chooses. Its colours are its own, whichever theme shows it. -->
<svg viewBox="0 0 240 150" class="block h-auto w-full" aria-hidden="true">
  <rect width="240" height="150" fill="#f9fafb" />
  <!-- The app's views, and the tabs under them -->
  <rect width="240" height="34" fill="#ffffff" />
  <rect x="10" y="6" width="30" height="9" rx="3" fill="#dbeafe" />
  {#each [46, 78, 110] as x (x)}<rect {x} y="8.5" width="22" height="4" rx="2" fill="#9ca3af" />{/each}
  <circle cx="226" cy="10.5" r="5" fill="#2563eb" />
  <path d="M10 34V25a3 3 0 0 1 3-3h38a3 3 0 0 1 3 3v9" fill="#f9fafb" stroke="#d1d5db" />
  <rect x="17" y="27" width="28" height="4" rx="2" fill="#2563eb" />
  <rect x="62" y="27" width="28" height="4" rx="2" fill="#9ca3af" />
  <rect x="102" y="27" width="28" height="4" rx="2" fill="#9ca3af" />
  <path d="M0 34h10M54 34h186" stroke="#d1d5db" />
  <!-- The dashboard: the calendar and the to-do list -->
  <rect x="10" y="44" width="60" height="7" rx="2" fill="#374151" />
  {#each [10, 125] as x (x)}<rect {x} y="59" width="105" height="82" rx="4" fill="#ffffff" stroke="#d1d5db" />{/each}
  {#each [0, 1, 2, 3] as row (row)}
    {#each [0, 1, 2, 3, 4] as day (day)}
      <rect x={17 + day * 18.6} y={67 + row * 17.5} width="16" height="14" rx="1.5" fill={(row * 5 + day) % 4 === 1 ? '#bfdbfe' : '#f3f4f6'} />
    {/each}
  {/each}
  {#each [68, 54, 74, 46, 62] as width, row (row)}
    <rect x="133" y={68 + row * 14} {width} height="4.5" rx="2" fill="#6b7280" />
    <rect x="212" y={68 + row * 14} width="11" height="4.5" rx="2" fill="#93c5fd" />
  {/each}
</svg>
