import { SPEEDS, type Speed } from './clock.ts';

export interface CoreActions {
  togglePause(): void;
  stepOnce(): void;
  setSpeed(speed: Speed): void;
  shiftSpeed(direction: -1 | 1): void;
  recenter(): void;
}

export interface KeyPress {
  readonly key: string;
  /** Physical key: digits work without Shift on every layout. */
  readonly code: string;
  readonly repeat: boolean;
}

/** Keys of the core, in lower case; nothing else may use them. */
export const CORE_KEYS: readonly string[] = [
  ' ',
  'n',
  'c',
  'arrowup',
  'arrowdown',
  ...SPEEDS.map((_, i) => String(i + 1)),
];

/** Runs the core action of a key, if any; tells whether there was one. */
export function runCoreKey({ key, code, repeat }: KeyPress, actions: CoreActions): boolean {
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  const speed = digit ? SPEEDS[Number(digit[1]) - 1] : undefined;
  if (speed !== undefined) {
    actions.setSpeed(speed);
    return true;
  }
  switch (key.toLowerCase()) {
    case ' ':
      if (!repeat) actions.togglePause();
      return true;
    case 'n':
      actions.stepOnce();
      return true;
    case 'c':
      actions.recenter();
      return true;
    case 'arrowup':
      actions.shiftSpeed(1);
      return true;
    case 'arrowdown':
      actions.shiftSpeed(-1);
      return true;
    default:
      return false;
  }
}
