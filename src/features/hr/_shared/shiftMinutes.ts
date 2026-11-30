/**
 * Signed minutes from `from` to `to`. For a night shift (end before start) the difference
 * wraps around midnight, so 00:30 against a 22:00 start is +150, not -1290.
 */
export const minutesAfter = (to: number, from: number, startMins: number, endMins: number) => {
  const diff = to - from;
  const night = endMins >= 0 && startMins >= 0 && endMins < startMins;
  return night ? ((diff + 2160) % 1440) - 720 : diff;
};
