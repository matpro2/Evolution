const BACKGROUND_COLOR = '#0f1a2b';

/** Matches the drawing buffer to the displayed size, in device pixels. */
export function fitCanvas(canvas: HTMLCanvasElement): void {
  const ratio = window.devicePixelRatio;
  canvas.width = Math.round(canvas.clientWidth * ratio);
  canvas.height = Math.round(canvas.clientHeight * ratio);
}

export function drawBackground(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = BACKGROUND_COLOR;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}
