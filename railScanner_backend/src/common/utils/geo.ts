export type Coordinate = [number, number];

const METERS_PER_DEGREE = 111_320;

function distanceToSegmentMeters(point: Coordinate, start: Coordinate, end: Coordinate): number {
  const meanLatitude = ((point[1] + start[1] + end[1]) / 3) * (Math.PI / 180);
  const metersPerLongitudeDegree = METERS_PER_DEGREE * Math.cos(meanLatitude);
  const px = (point[0] - start[0]) * metersPerLongitudeDegree;
  const py = (point[1] - start[1]) * METERS_PER_DEGREE;
  const dx = (end[0] - start[0]) * metersPerLongitudeDegree;
  const dy = (end[1] - start[1]) * METERS_PER_DEGREE;
  const lengthSquared = dx * dx + dy * dy;
  const projection =
    lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / lengthSquared));
  return Math.hypot(px - projection * dx, py - projection * dy);
}

export function simplifyLine(
  coordinates: Coordinate[],
  toleranceMeters = 500,
): Coordinate[] {
  if (!Number.isFinite(toleranceMeters) || toleranceMeters < 0) {
    throw new RangeError("Line simplification tolerance must be a non-negative number");
  }
  if (coordinates.length <= 2) return coordinates;

  const kept = new Set<number>([0, coordinates.length - 1]);
  const pending: Array<[number, number]> = [[0, coordinates.length - 1]];

  while (pending.length > 0) {
    const [startIndex, endIndex] = pending.pop()!;
    let farthestIndex = -1;
    let farthestDistance = toleranceMeters;
    for (let index = startIndex + 1; index < endIndex; index += 1) {
      const distance = distanceToSegmentMeters(
        coordinates[index]!,
        coordinates[startIndex]!,
        coordinates[endIndex]!,
      );
      if (distance > farthestDistance) {
        farthestDistance = distance;
        farthestIndex = index;
      }
    }

    if (farthestIndex >= 0) {
      kept.add(farthestIndex);
      pending.push([startIndex, farthestIndex], [farthestIndex, endIndex]);
    }
  }

  return [...kept]
    .sort((left, right) => left - right)
    .map((index) => coordinates[index]!);
}