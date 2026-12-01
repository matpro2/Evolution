import { describe, expect, it, vi } from 'vitest';
import { CAPABILITIES } from '../sim/capabilities/index.ts';
import { SIM_CONFIG, type EngineConfig } from '../sim/config.ts';
import { Simulation } from '../sim/simulation.ts';
import { Clock, SPEEDS, type Speed } from './clock.ts';
import { CORE_KEYS, runCoreKey, type CoreActions } from './keyboard.ts';

const OPTIONS = { ticksPerSecond: 60, maxTicksPerFrame: 4, frameBudget: 20 };
const CONFIG: EngineConfig = {
  ...SIM_CONFIG,
  world: { ...SIM_CONFIG.world, columns: 40, rows: 30 },
  start: { population: 60, energy: 15 },
};
const TICKS = 200;
/** A computer that takes no time at all. */
const instant = (): number => 0;

function state(sim: Simulation): unknown {
  return [sim.tick, sim.entities, Array.from(sim.ledger.food), sim.ledger.sunIn, sim.ledger.heatOut];
}

function reference(): unknown {
  const sim = new Simulation(CONFIG, CAPABILITIES);
  for (let i = 0; i < TICKS; i++) sim.step();
  return state(sim);
}

/** Plays up to TICKS ticks, with frames that last in turn each of `frames` ms. */
function play(speed: Speed, frames: readonly number[], now: () => number = instant): unknown {
  const sim = new Simulation(CONFIG, CAPABILITIES);
  const clock = new Clock(OPTIONS);
  clock.setSpeed(speed);
  const step = (): void => {
    if (sim.tick < TICKS) sim.step();
  };
  for (let i = 0; sim.tick < TICKS; i++) clock.advance(frames[i % frames.length]!, step, now);
  return state(sim);
}

function countTicks(clock: Clock, elapsed: number, now: () => number = instant): number {
  const step = vi.fn<() => void>();
  clock.advance(elapsed, step, now);
  return step.mock.calls.length;
}

function press(key: string, code = '', repeat = false): string[] {
  const calls: string[] = [];
  const actions: CoreActions = {
    togglePause: () => calls.push('pause'),
    stepOnce: () => calls.push('step'),
    setSpeed: (speed) => calls.push(`speed ${speed}`),
    shiftSpeed: (direction) => calls.push(`shift ${direction}`),
    recenter: () => calls.push('recenter'),
  };
  const handled = runCoreKey({ key, code, repeat }, actions);
  return [String(handled), ...calls];
}

describe('same run at any pace', () => {
  const expected = reference();

  it.each(SPEEDS)('gives the same state at the same tick at speed %d', (speed) => {
    expect(play(speed, [1000 / 60])).toStrictEqual(expected);
    expect(play(speed, [3, 250, 16.7, 41, 1])).toStrictEqual(expected);
  });

  it('gives the same state on a slow computer', () => {
    let time = 0;
    expect(play(10, [16.7, 50], () => (time += 7))).toStrictEqual(expected);
  });

  it('gives the same state with pauses, single steps and speed changes', () => {
    const sim = new Simulation(CONFIG, CAPABILITIES);
    const clock = new Clock(OPTIONS);
    const step = (): void => {
      if (sim.tick < TICKS) sim.step();
    };
    for (let i = 0; sim.tick < TICKS; i++) {
      if (i % 5 === 0) clock.togglePause();
      if (i % 3 === 0) clock.setSpeed(SPEEDS[i % SPEEDS.length]!);
      clock.stepOnce(step);
      clock.advance(16.7, step, instant);
    }
    expect(state(sim)).toStrictEqual(expected);
  });
});

describe('clock', () => {
  it.each(SPEEDS)('runs %d times the normal number of ticks', (speed) => {
    const clock = new Clock(OPTIONS);
    clock.setSpeed(speed);
    let ticks = 0;
    for (let i = 0; i < 600; i++) ticks += countTicks(clock, 1000 / 60);
    expect(Math.abs(ticks - 600 * speed)).toBeLessThanOrEqual(1);
    expect(clock.actualSpeed).toBeCloseTo(speed, 1);
  });

  it('runs nothing while paused, and exactly one tick on demand', () => {
    const clock = new Clock(OPTIONS);
    const step = vi.fn<() => void>();
    clock.stepOnce(step);
    expect(step).not.toHaveBeenCalled();
    clock.togglePause();
    expect(countTicks(clock, 10_000)).toBe(0);
    clock.stepOnce(step);
    expect(step).toHaveBeenCalledTimes(1);
    clock.togglePause();
    expect(countTicks(clock, 0)).toBe(0);
  });

  it('never catches up after a hidden tab', () => {
    const clock = new Clock(OPTIONS);
    expect(countTicks(clock, 3_600_000)).toBe(4);
    expect(countTicks(clock, 0)).toBe(0);
    clock.setSpeed(10);
    expect(countTicks(clock, 3_600_000)).toBe(40);
  });

  it('stops at the frame budget and drops the delay', () => {
    const clock = new Clock(OPTIONS);
    clock.setSpeed(10);
    let time = 0;
    const slow = (): number => (time += 6);
    expect(countTicks(clock, 1000, slow)).toBe(4);
    expect(countTicks(clock, 0)).toBe(0);
  });

  it('reports the speed it really reaches', () => {
    const clock = new Clock(OPTIONS);
    clock.setSpeed(10);
    let time = 0;
    for (let i = 0; i < 100; i++) countTicks(clock, 1000 / 60, () => (time += 25));
    expect(clock.actualSpeed).toBeCloseTo(1, 1);
  });

  it('shifts through the speeds and stops at both ends', () => {
    const clock = new Clock(OPTIONS);
    for (let i = 0; i < 20; i++) clock.shiftSpeed(1);
    expect(clock.speed).toBe(10);
    for (let i = 0; i < 20; i++) clock.shiftSpeed(-1);
    expect(clock.speed).toBe(0.1);
  });
});

describe('keyboard', () => {
  it('maps keys to actions', () => {
    expect(press(' ')).toEqual(['true', 'pause']);
    expect(press(' ', 'Space', true)).toEqual(['true']);
    expect(press('N')).toEqual(['true', 'step']);
    expect(press('c')).toEqual(['true', 'recenter']);
    expect(press('ArrowUp')).toEqual(['true', 'shift 1']);
    expect(press('x')).toEqual(['false']);
  });

  it('selects speeds by physical digit, so AZERTY needs no Shift', () => {
    expect(press('&', 'Digit1')).toEqual(['true', 'speed 0.1']);
    expect(press('7', 'Digit7')).toEqual(['true', 'speed 10']);
    expect(press('8', 'Digit8')).toEqual(['false']);
  });

  it('reserves every key it handles', () => {
    for (const key of CORE_KEYS) {
      const code = /^\d$/.test(key) ? `Digit${key}` : '';
      expect(press(key, code)[0]).toBe('true');
    }
  });
});
