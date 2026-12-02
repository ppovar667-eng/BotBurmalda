/** Place the middle of a fixed sector at the top pointer, without random motion. */
export function rotationForSlot(from: number, index: number, count: number, turns = 4): number {
  if (!Number.isFinite(from) || !Number.isInteger(count) || count < 1 ||
      !Number.isInteger(index) || index < 0 || index >= count ||
      !Number.isInteger(turns) || turns < 0) throw new Error("Invalid wheel position");
  const size = 360 / count;
  const target = (360 - (index * size + size / 2)) % 360;
  const base = from - (((from % 360) + 360) % 360);
  let next = base + target;
  while (next < from + turns * 360) next += 360;
  return next;
}
