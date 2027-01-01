/** Seconds after 09:00:00 as a wall-clock time. */
export function formatClock(seconds: number): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `09:${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
}
