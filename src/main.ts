import { drawBackground, fitCanvas } from './render/canvas';

const canvas = document.querySelector<HTMLCanvasElement>('#world');
const ctx = canvas?.getContext('2d');
if (!canvas || !ctx) {
  throw new Error('Canvas #world with a 2D context is required');
}

const redraw = (): void => {
  fitCanvas(canvas);
  drawBackground(ctx);
};

window.addEventListener('resize', redraw);
redraw();
