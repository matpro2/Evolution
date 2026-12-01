import { clampScale, fitCamera, panCamera, zoomCamera, type Camera, type Size } from '../render/camera.ts';

/** Zoom per wheel pixel. One notch (about 100 pixels) zooms by 16%. */
const ZOOM_RATE = 0.0015;
/** CSS pixels per line and per page, for wheels that do not report pixels. */
const LINE = 33;
const PAGE = 400;

/** Holds the camera and moves it with the mouse. */
export class Navigation {
  private current: Camera;
  private readonly canvas: HTMLCanvasElement;
  private readonly world: Size;
  private view: Size;
  /** True while showing the whole map: then it stays so when the window changes. */
  private fitted = true;

  constructor(canvas: HTMLCanvasElement, world: Size) {
    this.canvas = canvas;
    this.world = world;
    this.view = sizeOf(canvas);
    this.current = fitCamera(this.view, world);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerEnd);
    canvas.addEventListener('pointercancel', this.onPointerEnd);
  }

  get camera(): Camera {
    return this.current;
  }

  /** Shows the whole map again. */
  recenter(): void {
    this.fitted = true;
    this.current = fitCamera(this.view, this.world);
  }

  /** Follows the size of the canvas. */
  resize(view: Size): void {
    if (view.width === this.view.width && view.height === this.view.height) return;
    this.view = view;
    if (this.fitted) this.recenter();
    else this.current = { ...this.current, scale: clampScale(this.current.scale, view, this.world) };
  }

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? PAGE : 1;
    const factor = Math.exp(-event.deltaY * unit * ZOOM_RATE);
    const anchor = { x: event.offsetX, y: event.offsetY };
    this.fitted = false;
    this.current = zoomCamera(this.current, this.view, this.world, anchor, factor);
  };

  private dragged: { readonly pointer: number; readonly x: number; readonly y: number } | null = null;

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || this.dragged) return;
    this.dragged = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    this.canvas.setPointerCapture(event.pointerId);
    this.canvas.classList.add('dragging');
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.dragged?.pointer) return;
    const { clientX: x, clientY: y, pointerId: pointer } = event;
    this.current = panCamera(this.current, this.world, x - this.dragged.x, y - this.dragged.y);
    this.dragged = { pointer, x, y };
    this.fitted = false;
  };

  private readonly onPointerEnd = (event: PointerEvent): void => {
    if (event.pointerId !== this.dragged?.pointer) return;
    this.dragged = null;
    this.canvas.classList.remove('dragging');
  };
}

export function sizeOf(canvas: HTMLCanvasElement): Size {
  return { width: canvas.clientWidth, height: canvas.clientHeight };
}
