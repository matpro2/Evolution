import type { Simulation } from '../sim/simulation.ts';
import { drawBackground } from './canvas.ts';

/** Gene shown by the color of an entity: blue is its minimum, red its maximum. */
const COLOR_GENE = 'foraging.speed';
const COLOR_STEPS = 32;
/** CSS pixels. */
const DOT_RADIUS = 2.5;

const PALETTE = Array.from({ length: COLOR_STEPS }, (_, i) => {
  const t = i / (COLOR_STEPS - 1);
  // Blue to red through violet, so no hue is confused with green food.
  return `hsl(${220 + 140 * t} 95% 68%)`;
});

export interface Readout {
  /** Mean duration of a recent tick, in ms. */
  readonly tickTime: number;
}

/** Draws the simulation; never modifies it. */
export class WorldView {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sim: Simulation;
  private readonly foodCanvas: OffscreenCanvas;
  private readonly foodContext: OffscreenCanvasRenderingContext2D;
  private readonly foodImage: ImageData;
  private readonly colorGene: number;

  constructor(ctx: CanvasRenderingContext2D, sim: Simulation) {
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

  draw(readout: Readout): void {
    const { ctx } = this;
    const { width: worldWidth, height: worldHeight } = this.sim.world;
    const { width, height } = ctx.canvas;
    drawBackground(ctx);
    const scale = Math.min(width / worldWidth, height / worldHeight);
    const left = (width - worldWidth * scale) / 2;
    const top = (height - worldHeight * scale) / 2;
    this.drawFood(left, top, scale);
    this.drawEntities(left, top, scale);
    this.drawReadout(readout);
  }

  private drawFood(left: number, top: number, scale: number): void {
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
    this.ctx.drawImage(this.foodCanvas, left, top, width * scale, height * scale);
  }

  private drawEntities(left: number, top: number, scale: number): void {
    const { ctx } = this;
    const gene = this.sim.registry.genes[this.colorGene];
    const radius = DOT_RADIUS * window.devicePixelRatio;
    // One path per color: far fewer canvas calls than one per entity.
    const paths = PALETTE.map(() => new Path2D());
    for (const entity of this.sim.entities) {
      const t = gene ? (entity.genes[this.colorGene]! - gene.min) / (gene.max - gene.min) : 0;
      const path = paths[Math.round(t * (COLOR_STEPS - 1))]!;
      const x = left + entity.x * scale;
      const y = top + entity.y * scale;
      path.moveTo(x + radius, y);
      path.arc(x, y, radius, 0, 2 * Math.PI);
    }
    paths.forEach((path, i) => {
      ctx.fillStyle = PALETTE[i]!;
      ctx.fill(path);
    });
  }

  private drawReadout({ tickTime }: Readout): void {
    const { ctx, sim } = this;
    const ratio = window.devicePixelRatio;
    const lines = [
      `Tick ${sim.tick}`,
      `Population ${sim.entities.length}`,
      `Tick time ${tickTime.toFixed(2)} ms`,
    ];
    ctx.font = `${13 * ratio}px ui-monospace, Consolas, monospace`;
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgb(0 0 0 / 65%)';
    ctx.fillRect(8 * ratio, 8 * ratio, 170 * ratio, 66 * ratio);
    ctx.fillStyle = '#e8eef7';
    lines.forEach((line, i) => ctx.fillText(line, 16 * ratio, (16 + 18 * i) * ratio));
  }
}
