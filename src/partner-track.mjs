// The first five entries are repeated after the roster so both the final
// settled window and the one-slot boundary transition are physically complete.
export function partnerTrack(roster, windowSize = 5) {
  if (roster.length < windowSize) throw new RangeError(`Partner roster needs at least ${windowSize} entries`);
  return [...roster, ...roster.slice(0, windowSize)];
}

export function physicalPartnerWindow(track, start, size = 5) {
  return track.slice(start, start + size);
}
