export interface ProjectColor {
  /** A strong tone, for the small square beside a project's name */
  dot: string;
  /** A light tone, for a block of time */
  block: string;
  /** Text on the light tone */
  text: string;
}

// The text has a contrast of more than 7:1 on its block. Colour is never the only sign: the project's name is always there.
const COLORS: readonly ProjectColor[] = [
  { dot: '#1f6feb', block: '#d6e4ff', text: '#10265f' },
  { dot: '#b4540a', block: '#ffe0c2', text: '#4f2500' },
  { dot: '#7a4fbf', block: '#e8dcfb', text: '#36165f' },
  { dot: '#0f7f8c', block: '#cdeef2', text: '#073b42' },
  { dot: '#b0307c', block: '#fbd9ec', text: '#5a0f3c' },
  { dot: '#6b7a10', block: '#e9efc0', text: '#333b05' },
];

/** The colour of a project. The same project has the same colour everywhere and on every start. */
export const projectColor = (projectId: number): ProjectColor => COLORS[projectId % COLORS.length];
