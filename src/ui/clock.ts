export const SPEEDS = [0.1, 0.25, 0.5, 1, 2, 5, 10] as const;
export type Speed = (typeof SPEEDS)[number];

/** ms over which the actual speed is measured. */
const MEASURE_WINDOW = 1000;
/** ms. A longer frame means the page was hidden: it is not measured. */
const LONGEST_MEASURED_FRAME = 500;

export interface ClockOptions {
  /** Ticks per second of real time at speed 1. */
  readonly ticksPerSecond: number;
  /** Bound on the ticks of one frame, at speed 1 or below; grows with the speed. */
  readonly maxTicksPerFrame: number;
  /** ms of computing per frame after which the remaining ticks are dropped. */
  readonly frameBudget: number;
}

/**
 * Decides how many fixed ticks each frame runs. It never changes what a tick
 * does: pause and speed only change when ticks happen.
 */
export class Clock {
  private readonly options: ClockOptions;
  private readonly tickDuration: number;
  private currentSpeed: Speed = 1;
  private isPaused = false;
  /** Ticks due and not yet run, with a fraction. Counted in ticks so that limits stay exact. */
  private pending = 0;
  private measuredTime = 0;
  private measuredTicks = 0;
  private measured: number | null = null;

  constructor(options: ClockOptions) {
    this.options = options;
    this.tickDuration = 1000 / options.ticksPerSecond;
  }

  get speed(): Speed {
    return this.currentSpeed;
  }

  get paused(): boolean {
    return this.isPaused;
  }

  /** Speed really reached lately; null until it has been measured. */
  get actualSpeed(): number | null {
    return this.measured;
  }

  setSpeed(speed: Speed): void {
    if (speed === this.currentSpeed) return;
    this.currentSpeed = speed;
    this.reset();
  }

  /** Next slower (-1) or faster (+1) speed. */
  shiftSpeed(direction: -1 | 1): void {
    const next = SPEEDS[SPEEDS.indexOf(this.currentSpeed) + direction];
    if (next !== undefined) this.setSpeed(next);
  }

  togglePause(): void {
    this.isPaused = !this.isPaused;
    this.reset();
  }

  /** Runs exactly one tick, only while paused. */
  stepOnce(step: () => void): void {
    if (this.isPaused) step();
  }

  /** Runs the ticks due after `elapsed` ms of real time. */
  advance(elapsed: number, step: () => void, now: () => number): void {
    if (this.isPaused) return;
    const { maxTicksPerFrame, frameBudget } = this.options;
    const limit = maxTicksPerFrame * Math.max(1, this.currentSpeed);
    this.pending = Math.min(limit, this.pending + (elapsed * this.currentSpeed) / this.tickDuration);
    const start = now();
    let ticks = 0;
    while (this.pending >= 1) {
      this.pending -= 1;
      step();
      ticks++;
      if (now() - start >= frameBudget) this.pending %= 1;
    }
    this.measure(elapsed, ticks);
  }

  private measure(elapsed: number, ticks: number): void {
    if (elapsed > LONGEST_MEASURED_FRAME) return;
    this.measuredTime += elapsed;
    this.measuredTicks += ticks;
    if (this.measuredTime < MEASURE_WINDOW) return;
    this.measured = (this.measuredTicks * this.tickDuration) / this.measuredTime;
    this.measuredTime = 0;
    this.measuredTicks = 0;
  }

  private reset(): void {
    this.pending = 0;
    this.measuredTime = 0;
    this.measuredTicks = 0;
    this.measured = null;
  }
}
