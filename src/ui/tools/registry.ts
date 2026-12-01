import type { Camera, Size } from '../../render/camera.ts';
import type { SimulationView } from '../../render/simulationView.ts';

/** What an enabled tool receives after the world is drawn. */
export interface ToolFrame {
  /** In CSS pixels; its state is restored after each tool. */
  readonly ctx: CanvasRenderingContext2D;
  readonly sim: SimulationView;
  readonly camera: Camera;
  readonly view: Size;
}

export interface Tool {
  readonly id: string;
  readonly name: string;
  readonly enabledByDefault: boolean;
  /** One key, in lower case. */
  readonly shortcut?: string;
  /** Called at every displayed frame while enabled. */
  onFrame(frame: ToolFrame): void;
  /** Removes whatever the tool added to the page. */
  onDisable?(): void;
}

/** Observation tools of the page. Navigation and time know nothing about it. */
export class ToolRegistry {
  private readonly reservedKeys: ReadonlySet<string>;
  private readonly tools = new Map<string, Tool>();
  private readonly enabled = new Set<string>();
  private readonly listeners: (() => void)[] = [];

  constructor(reservedKeys: readonly string[]) {
    this.reservedKeys = new Set(reservedKeys);
  }

  get list(): readonly Tool[] {
    return [...this.tools.values()];
  }

  register(tool: Tool): void {
    const { id, shortcut } = tool;
    if (this.tools.has(id)) throw new Error(`Duplicate tool id "${id}"`);
    if (shortcut !== undefined) {
      if (shortcut === '' || shortcut !== shortcut.toLowerCase()) {
        throw new Error(`Tool "${id}" needs a lower-case shortcut`);
      }
      if (this.reservedKeys.has(shortcut) || this.list.some((other) => other.shortcut === shortcut)) {
        throw new Error(`Shortcut "${shortcut}" of tool "${id}" is already used`);
      }
    }
    this.tools.set(id, tool);
    if (tool.enabledByDefault) this.enabled.add(id);
    this.notify();
  }

  unregister(id: string): void {
    this.setEnabled(id, false);
    if (this.tools.delete(id)) this.notify();
  }

  isEnabled(id: string): boolean {
    return this.enabled.has(id);
  }

  setEnabled(id: string, enabled: boolean): void {
    const tool = this.tools.get(id);
    if (!tool || enabled === this.enabled.has(id)) return;
    if (enabled) {
      this.enabled.add(id);
    } else {
      this.enabled.delete(id);
      tool.onDisable?.();
    }
    this.notify();
  }

  /** Toggles the tool of a shortcut, if any; tells whether there was one. */
  runKey(key: string): boolean {
    const tool = this.list.find(({ shortcut }) => shortcut === key.toLowerCase());
    if (!tool) return false;
    this.setEnabled(tool.id, !this.isEnabled(tool.id));
    return true;
  }

  /** Hook of the display loop. `ratio` is the number of device pixels per CSS pixel. */
  runFrame(frame: ToolFrame, ratio: number): void {
    for (const tool of this.tools.values()) {
      if (!this.enabled.has(tool.id)) continue;
      frame.ctx.save();
      frame.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      tool.onFrame(frame);
      frame.ctx.restore();
    }
  }

  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}
