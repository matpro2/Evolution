import { SPEEDS, type Speed } from './clock.ts';
import type { CoreActions } from './keyboard.ts';

export interface ControlState {
  readonly paused: boolean;
  readonly speed: Speed;
  readonly actualSpeed: number | null;
  readonly tick: number;
  readonly population: number;
  /** Mean duration of a recent tick, in ms. */
  readonly tickTime: number;
}

/** Below this fraction of the requested speed, the actual speed is shown. */
const SPEED_REACHED = 0.9;

/** Builds the control bar; the returned function refreshes it. */
export function createControlBar(host: HTMLElement, actions: CoreActions): (state: ControlState) => void {
  const bar = document.createElement('div');
  bar.className = 'control-bar';

  const pause = addButton(bar, 'Pause', 'Pause or resume (Space)', () => actions.togglePause());
  pause.classList.add('pause');
  const step = addButton(bar, 'Step', 'Advance one tick while paused (N)', () => actions.stepOnce());

  const speeds = document.createElement('div');
  speeds.className = 'speeds';
  const speedButtons = SPEEDS.map((speed, i) =>
    addButton(speeds, `×${speed}`, `Speed ×${speed} (${i + 1})`, () => actions.setSpeed(speed)),
  );
  bar.append(speeds);
  addButton(bar, 'Fit map', 'Show the whole map (C)', () => actions.recenter());

  const status = document.createElement('span');
  status.className = 'status';
  bar.append(status);
  host.append(bar);

  return ({ paused, speed, actualSpeed, tick, population, tickTime }) => {
    setText(pause, paused ? 'Resume' : 'Pause');
    pause.setAttribute('aria-pressed', String(paused));
    step.disabled = !paused;
    speedButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(SPEEDS[i] === speed)));
    const slow = !paused && actualSpeed !== null && actualSpeed < speed * SPEED_REACHED;
    const pace = paused ? 'Paused' : slow ? `×${speed} (actual ×${actualSpeed.toFixed(1)})` : `×${speed}`;
    setText(status, `${pace}  ·  Tick ${tick}  ·  Population ${population}  ·  ${tickTime.toFixed(2)} ms/tick`);
  };
}

function addButton(host: HTMLElement, label: string, title: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.title = title;
  button.addEventListener('click', (event) => {
    onClick();
    // After a mouse click, give the keyboard back to the map: Space must pause.
    if (event.detail > 0) button.blur();
  });
  host.append(button);
  return button;
}

function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
