<!-- A small picture of the Workbench theme, for the user who chooses. Its colours are its own, whichever theme shows it. -->
<svg viewBox="0 0 240 150" class="block h-auto w-full" aria-hidden="true">
  <rect width="240" height="150" fill="#ffffff" />
  <!-- The places and the projects -->
  <rect width="52" height="150" fill="#eef2f0" />
  <circle cx="13" cy="13" r="5" fill="#0b6248" />
  <rect x="22" y="10.5" width="22" height="5" rx="2" fill="#4b5953" />
  <rect x="5" y="38" width="42" height="12" rx="3" fill="#d5e3dc" />
  {#each [28, 42, 56] as y (y)}<rect x="10" {y} width="24" height="4.5" rx="2" fill="#4b5953" />{/each}
  {#each ['#0e7f8f', '#7c4dbd', '#b45309'] as color, row (color)}
    <rect x="10" y={78 + row * 13} width="5" height="5" rx="1" fill={color} />
    <rect x="19" y={78.5 + row * 13} width="22" height="4" rx="2" fill="#8a9991" />
  {/each}
  <!-- The tasks -->
  <rect x="60" y="10" width="32" height="7" rx="2" fill="#17211d" />
  <rect x="56" y="45" width="62" height="19" rx="3" fill="#d5e3dc" />
  {#each [44, 50, 38, 48, 42] as width, row (row)}
    <rect x="60" y={27 + row * 23} {width} height="5" rx="2" fill="#36433d" />
    <rect x="60" y={35 + row * 23} width="26" height="3.5" rx="1.5" fill="#8a9991" />
    <rect x="101" y={35 + row * 23} width="13" height="3.5" rx="1.5" fill={row < 2 ? '#b91c1c' : '#8a9991'} />
  {/each}
  <path d="M122 0v150" stroke="#dde4e0" />
  <!-- The open task, with the time to log on it -->
  <rect x="130" y="10" width="74" height="8" rx="2" fill="#17211d" />
  {#each [130, 168] as x (x)}<rect {x} y="25" width="34" height="11" rx="3" fill="#ffffff" stroke="#8a9991" />{/each}
  <rect x="130" y="44" width="102" height="44" rx="4" fill="#eef2f0" />
  {#each [135, 154, 173] as x (x)}<rect {x} y="50" width="16" height="11" rx="2.5" fill="#ffffff" stroke="#8a9991" />{/each}
  <rect x="135" y="69" width="60" height="12" rx="2.5" fill="#ffffff" stroke="#8a9991" />
  <rect x="200" y="69" width="27" height="12" rx="2.5" fill="#0b6248" />
  {#each [96, 88, 92, 58] as width, row (row)}<rect x="130" y={98 + row * 11} {width} height="4" rx="2" fill="#bcc8c2" />{/each}
</svg>
