export function partnerWindow(roster, start, size = 5) {
  if (roster.length < size) throw new RangeError(`Partner roster needs at least ${size} entries`);
  const offset = ((start % roster.length) + roster.length) % roster.length;
  return Array.from({length: size}, (_, step) => roster[(offset + step) % roster.length]);
}
