// The time of day. Shadows, the grid of light and the sky are worked out once for one place of the sun, so a change of hour loads the page anew.
export const EVENING = localStorage.getItem('hour') === 'evening';
export function setHour(evening: boolean) {
  localStorage.setItem('hour', evening ? 'evening' : 'day');
  if (evening !== EVENING) location.reload();
}
/** Height of the sun above the horizon and its direction, in degrees. */
export const SUN = EVENING ? { up: 17, turn: -84 } : { up: 43, turn: -52 };
