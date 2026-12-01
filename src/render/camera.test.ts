import { describe, expect, it } from 'vitest';
import {
  fitCamera,
  fitScale,
  mainFrame,
  MAX_SCALE,
  panCamera,
  screenToWorld,
  visibleCopies,
  worldToScreen,
  zoomCamera,
  type Camera,
  type Point,
  type Size,
} from './camera.ts';

const world: Size = { width: 1600, height: 900 };
const view: Size = { width: 1000, height: 800 };
const anchors: Point[] = [
  { x: 0, y: 0 },
  { x: 500, y: 400 },
  { x: 999, y: 3 },
  { x: 120, y: 790 },
];
const cameras: Camera[] = [
  fitCamera(view, world),
  { x: 800, y: 450, scale: 3 },
  { x: 1, y: 899, scale: 1.5 },
  { x: 1599, y: 0, scale: 12 },
];

/** Distance on the torus. */
function gap(a: Point, b: Point): number {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return Math.hypot(Math.min(dx, world.width - dx), Math.min(dy, world.height - dy));
}

describe('conversion', () => {
  it.each(cameras)('goes from screen to world and back (%o)', (camera) => {
    for (const anchor of anchors) {
      const point = screenToWorld(camera, view, world, anchor);
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThan(world.width);
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThan(world.height);
      // One of the copies of that point is where we started.
      const distances = [-2, -1, 0, 1, 2].flatMap((i) =>
        [-2, -1, 0, 1, 2].map((j) => {
          const screen = worldToScreen(camera, view, { x: point.x + i * world.width, y: point.y + j * world.height });
          return Math.hypot(screen.x - anchor.x, screen.y - anchor.y);
        }),
      );
      expect(Math.min(...distances)).toBeLessThan(1e-6);
    }
  });

  it('puts the camera position at the center of the view', () => {
    expect(screenToWorld({ x: 12, y: 34, scale: 2 }, view, world, { x: 500, y: 400 })).toEqual({ x: 12, y: 34 });
  });
});

describe('zoom', () => {
  it.each(cameras)('keeps the point under the cursor, limits included (%o)', (camera) => {
    for (const anchor of anchors) {
      for (const factor of [1e-6, 0.5, 0.97, 1.16, 4, 1e6]) {
        const zoomed = zoomCamera(camera, view, world, anchor, factor);
        const before = screenToWorld(camera, view, world, anchor);
        expect(gap(before, screenToWorld(zoomed, view, world, anchor))).toBeLessThan(1e-6);
      }
    }
  });

  it('stays within its limits', () => {
    const camera = cameras[1]!;
    expect(zoomCamera(camera, view, world, anchors[0]!, 1e6).scale).toBe(MAX_SCALE);
    expect(zoomCamera(camera, view, world, anchors[0]!, 1e-6).scale).toBe(fitScale(view, world));
  });

  it('shows the whole world when fitted', () => {
    const camera = fitCamera(view, world);
    const topLeft = worldToScreen(camera, view, { x: 0, y: 0 });
    const bottomRight = worldToScreen(camera, view, { x: world.width, y: world.height });
    expect(topLeft.x).toBeGreaterThanOrEqual(0);
    expect(topLeft.y).toBeGreaterThanOrEqual(0);
    expect(bottomRight.x).toBeLessThanOrEqual(view.width);
    expect(bottomRight.y).toBeLessThanOrEqual(view.height);
  });
});

describe('pan', () => {
  it('makes the map follow the cursor, across every edge', () => {
    for (const camera of cameras) {
      for (const [dx, dy] of [[30, -20], [-5000, 0], [0, 7000], [123, 4567]] as const) {
        const from = { x: 400, y: 300 };
        const grabbed = screenToWorld(camera, view, world, from);
        const moved = panCamera(camera, world, dx, dy);
        const under = screenToWorld(moved, view, world, { x: from.x + dx, y: from.y + dy });
        expect(gap(grabbed, under)).toBeLessThan(1e-6);
      }
    }
  });

  it('comes back after a full turn', () => {
    const camera: Camera = { x: 10, y: 20, scale: 2 };
    const turned = panCamera(camera, world, -world.width * 2, world.height * 2);
    expect(gap(turned, camera)).toBeLessThan(1e-6);
  });
});

describe('torus copies', () => {
  it.each(cameras)('cover the whole view (%o)', (camera) => {
    const copies = visibleCopies(camera, view, world);
    for (const { x, y } of anchors) {
      const covered = copies.filter((copy) => {
        const start = worldToScreen(camera, view, { x: copy.x * world.width, y: copy.y * world.height });
        const size = { width: world.width * camera.scale, height: world.height * camera.scale };
        return x >= start.x && x < start.x + size.width && y >= start.y && y < start.y + size.height;
      });
      expect(covered).toHaveLength(1);
    }
  });

  it('shows several copies when the view crosses an edge', () => {
    expect(visibleCopies({ x: 800, y: 450, scale: 12 }, view, world)).toEqual([{ x: 0, y: 0 }]);
    expect(visibleCopies({ x: 0, y: 450, scale: 12 }, view, world)).toEqual([{ x: -1, y: 0 }, { x: 0, y: 0 }]);
  });
});

describe('main frame', () => {
  it('is the map itself when fitted, the rest being repetitions', () => {
    const camera = fitCamera(view, world);
    const frame = mainFrame(camera, view, world);
    const topLeft = worldToScreen(camera, view, { x: 0, y: 0 });
    expect(frame.x).toBeCloseTo(topLeft.x);
    expect(frame.y).toBeCloseTo(topLeft.y);
    expect(frame.height).toBeLessThan(view.height);
  });

  it('is the whole view once nothing is repeated: no visible edge', () => {
    expect(mainFrame({ x: 0, y: 0, scale: 3 }, view, world)).toEqual({ x: 0, y: 0, ...view });
  });
});
