import { mainFrame, visibleCopies, worldToScreen, type Camera, type Point, type Size } from './camera.ts';
import { drawBackground } from './canvas.ts';
import type { SimulationView } from './simulationView.ts';

/** Gene shown by the color of an entity: blue is its minimum, red its maximum. */
const COLOR_GENE = 'foraging.speed';
const COLOR_STEPS = 32;
/** CSS pixels: dots stay visible from afar. */
const MIN_DOT_RADIUS = 2.5;
/** wu: dots grow with the zoom. */
const DOT_RADIUS = 1.5;
/** Laid over repetitions of the torus. */
const REPETITION_SHADE = 'rgb(6 10 20 / 45%)';

const PALETTE = Array.from({ length: COLOR_STEPS }, (_, i) => {
  const t = i / (COLOR_STEPS - 1);
  // Blue to red through violet, so no hue is confused with green food.
  return `hsl(${220 + 140 * t} 95% 68%)`;
});

/** Draws the simulation; never modifies it. */
export class WorldView {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sim: SimulationView;
  private readonly foodCanvas: OffscreenCanvas;
  private readonly foodContext: OffscreenCanvasRenderingContext2D;
  private readonly foodImage: ImageData;
  private readonly colorGene: number;

  constructor(ctx: CanvasRenderingContext2D, sim: SimulationView) {
    this.ctx = ctx;
    this.sim = sim;
    const { columns, rows } = sim.world;
    this.foodCanvas = new OffscreenCanvas(columns, rows);
    const foodContext = this.foodCanvas.getContext('2d');
    if (!foodContext) throw new Error('OffscreenCanvas 2D context is required');
    this.foodContext = foodContext;
    this.foodImage = foodContext.createImageData(columns, rows);
    this.colorGene = sim.registry.genes.findIndex((gene) => gene.name === COLOR_GENE);
  }

  /** `view` is in CSS pixels; `ratio` is the number of device pixels per CSS pixel. */
  draw(camera: Camera, view: Size, ratio: number): void {
    const { ctx, sim } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawBackground(ctx);
    const copies = visibleCopies(camera, view, sim.world);
    this.drawFood(copies, camera, view, ratio);
    this.drawEntities(copies, camera, view, ratio);
    this.shadeRepetitions(camera, view, ratio);
  }

  private drawFood(copies: readonly Point[], camera: Camera, view: Size, ratio: number): void {
    const { food } = this.sim.ledger;
    const { capacity } = this.sim.config.food;
    const pixels = this.foodImage.data;
    for (let i = 0; i < food.length; i++) {
      // Square root: small quantities stay visible.
      const t = Math.sqrt(Math.min(1, food[i]! / capacity));
      pixels[i * 4] = 8 + 22 * t;
      pixels[i * 4 + 1] = 12 + 138 * t;
      pixels[i * 4 + 2] = 14 + 36 * t;
      pixels[i * 4 + 3] = 255;
    }
    this.foodContext.putImageData(this.foodImage, 0, 0);
    this.ctx.imageSmoothingEnabled = false;

    const { width, height } = this.sim.world;
    for (const { x, y } of copies) {
      // Both edges are rounded the same way in neighboring copies: no seam.
      const start = worldToScreen(camera, view, { x: x * width, y: y * height });
      const end = worldToScreen(camera, view, { x: (x + 1) * width, y: (y + 1) * height });
      const left = Math.round(start.x * ratio);
      const top = Math.round(start.y * ratio);
      const right = Math.round(end.x * ratio);
      const bottom = Math.round(end.y * ratio);
      this.ctx.drawImage(this.foodCanvas, left, top, right - left, bottom - top);
    }
  }

  private drawEntities(copies: readonly Point[], camera: Camera, view: Size, ratio: number): void {
    const { ctx, sim } = this;
    const { width, height } = sim.world;
    const gene = sim.registry.genes[this.colorGene];
    const radius = Math.max(MIN_DOT_RADIUS, DOT_RADIUS * camera.scale);
    // One path per color: far fewer canvas calls than one per entity.
    const paths = PALETTE.map(() => new Path2D());
    // A dot near an edge may stick out of its copy: also look one copy further.
    for (const copy of withNeighbors(copies)) {
      for (const entity of sim.entities) {
        const { x, y } = worldToScreen(camera, view, { x: entity.x + copy.x * width, y: entity.y + copy.y * height });
        if (x < -radius || y < -radius || x > view.width + radius || y > view.height + radius) continue;
        const t = gene ? (entity.genes[this.colorGene]! - gene.min) / (gene.max - gene.min) : 0;
        const path = paths[Math.round(t * (COLOR_STEPS - 1))]!;
        path.moveTo((x + radius) * ratio, y * ratio);
        path.arc(x * ratio, y * ratio, radius * ratio, 0, 2 * Math.PI);
      }
    }
    paths.forEach((path, i) => {
      ctx.fillStyle = PALETTE[i]!;
      ctx.fill(path);
    });
  }

  /** Everything outside the main frame repeats something shown inside it. */
  private shadeRepetitions(camera: Camera, view: Size, ratio: number): void {
    const { ctx } = this;
    const { x, y, width, height } = mainFrame(camera, view, this.sim.world);
    const bands: readonly [number, number, number, number][] = [
      [0, 0, view.width, y],
      [0, y + height, view.width, y],
      [0, y, x, height],
      [x + width, y, x, height],
    ];
    ctx.fillStyle = REPETITION_SHADE;
    for (const [left, top, bandWidth, bandHeight] of bands) {
      ctx.fillRect(left * ratio, top * ratio, bandWidth * ratio, bandHeight * ratio);
    }
  }
}

/** The copies plus those that surround them, each once. */
function withNeighbors(copies: readonly Point[]): Point[] {
  const xs = copies.map(({ x }) => x);
  const ys = copies.map(({ y }) => y);
  const result: Point[] = [];
  for (let y = Math.min(...ys) - 1; y <= Math.max(...ys) + 1; y++) {
    for (let x = Math.min(...xs) - 1; x <= Math.max(...xs) + 1; x++) result.push({ x, y });
  }
  return result;
}
