import { describe, expect, it } from "vitest";
import { simplifyLine } from "../src/common/utils/geo.js";

describe("simplifyLine", () => {
  it("preserves endpoints while removing collinear intermediate vertices", () => {
    const points: [number, number][] = [
      [75, 20],
      [75.01, 20],
      [75.02, 20],
    ];

    expect(simplifyLine(points)).toEqual([points[0], points[2]]);
  });

  it("retains a bend that exceeds tolerance and rejects negative tolerance", () => {
    const points: [number, number][] = [
      [75, 20],
      [75.01, 20.02],
      [75.02, 20],
    ];

    expect(simplifyLine(points, 100)).toEqual(points);
    expect(() => simplifyLine(points, -1)).toThrow(RangeError);
  });
});
