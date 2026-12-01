/** Pure functions: screen positions are in CSS pixels, world positions in wu. */

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Rect extends Point, Size {}

export interface Camera {
  /** World point at the center of the view, inside the torus. */
  readonly x: number;
  readonly y: number;
  /** CSS pixels per wu. */
  readonly scale: number;
}

/** CSS pixels per wu. A food cell is then about 120 pixels wide. */
export const MAX_SCALE = 12;

/** Scale at which the whole world is just visible; also the minimum scale. */
export function fitScale(view: Size, world: Size): number {
  return Math.min(view.width / world.width, view.height / world.height, MAX_SCALE);
}

/** Camera showing the whole world, centered. */
export function fitCamera(view: Size, world: Size): Camera {
  return { x: world.width / 2, y: world.height / 2, scale: fitScale(view, world) };
}

/** Position of one copy of a world point; the copy nearest to the origin copy. */
export function worldToScreen(camera: Camera, view: Size, point: Point): Point {
  return {
    x: view.width / 2 + (point.x - camera.x) * camera.scale,
    y: view.height / 2 + (point.y - camera.y) * camera.scale,
  };
}

/** World point under a screen position, brought back inside the torus. */
export function screenToWorld(camera: Camera, view: Size, world: Size, point: Point): Point {
  return {
    x: wrap(camera.x + (point.x - view.width / 2) / camera.scale, world.width),
    y: wrap(camera.y + (point.y - view.height / 2) / camera.scale, world.height),
  };
}

/** Moves the view so that the map follows a drag of (dx, dy) pixels. */
export function panCamera(camera: Camera, world: Size, dx: number, dy: number): Camera {
  return {
    x: wrap(camera.x - dx / camera.scale, world.width),
    y: wrap(camera.y - dy / camera.scale, world.height),
    scale: camera.scale,
  };
}

/** Multiplies the scale, within limits, keeping the point under `anchor` in place. */
export function zoomCamera(camera: Camera, view: Size, world: Size, anchor: Point, factor: number): Camera {
  const scale = clampScale(camera.scale * factor, view, world);
  const shift = 1 / camera.scale - 1 / scale;
  return {
    x: wrap(camera.x + (anchor.x - view.width / 2) * shift, world.width),
    y: wrap(camera.y + (anchor.y - view.height / 2) * shift, world.height),
    scale,
  };
}

export function clampScale(scale: number, view: Size, world: Size): number {
  return Math.min(MAX_SCALE, Math.max(fitScale(view, world), scale));
}

/** Offsets, in worlds, of every copy of the torus that touches the view. */
export function visibleCopies(camera: Camera, view: Size, world: Size): Point[] {
  const halfWidth = view.width / 2 / camera.scale;
  const halfHeight = view.height / 2 / camera.scale;
  const copies: Point[] = [];
  const lastY = Math.ceil((camera.y + halfHeight) / world.height) - 1;
  const lastX = Math.ceil((camera.x + halfWidth) / world.width) - 1;
  for (let y = Math.floor((camera.y - halfHeight) / world.height); y <= lastY; y++) {
    for (let x = Math.floor((camera.x - halfWidth) / world.width); x <= lastX; x++) {
      copies.push({ x, y });
    }
  }
  return copies;
}

/**
 * Centered part of the view, one world wide and high at most. It shows every
 * point at most once; whatever lies outside is a repetition.
 */
export function mainFrame(camera: Camera, view: Size, world: Size): Rect {
  const width = Math.min(view.width, world.width * camera.scale);
  const height = Math.min(view.height, world.height * camera.scale);
  return { x: (view.width - width) / 2, y: (view.height - height) / 2, width, height };
}

function wrap(value: number, size: number): number {
  const r = value % size;
  const positive = r < 0 ? r + size : r;
  return positive >= size ? 0 : positive;
}
