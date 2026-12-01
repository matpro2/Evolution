import { describe, expect, it, vi } from 'vitest';
import { CORE_KEYS } from '../keyboard.ts';
import { TOOLS } from './index.ts';
import { ToolRegistry, type Tool, type ToolFrame } from './registry.ts';

function dummy(overrides: Partial<Tool> = {}) {
  return {
    id: 'dummy',
    name: 'Dummy',
    enabledByDefault: false,
    onFrame: vi.fn<(frame: ToolFrame) => void>(),
    onDisable: vi.fn<() => void>(),
    ...overrides,
  };
}

function frame(): ToolFrame {
  const ctx = { save: vi.fn<() => void>(), restore: vi.fn<() => void>(), setTransform: vi.fn<() => void>() };
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    sim: {} as ToolFrame['sim'],
    camera: { x: 0, y: 0, scale: 1 },
    view: { width: 10, height: 10 },
  };
}

describe('tool registry', () => {
  it('runs a frame without any tool', () => {
    expect(() => new ToolRegistry(CORE_KEYS).runFrame(frame(), 1)).not.toThrow();
  });

  it('enables, disables and removes a tool', () => {
    const registry = new ToolRegistry(CORE_KEYS);
    const tool = dummy();
    registry.register(tool);
    registry.runFrame(frame(), 1);
    expect(tool.onFrame).not.toHaveBeenCalled();

    registry.setEnabled('dummy', true);
    const given = frame();
    registry.runFrame(given, 2);
    expect(tool.onFrame).toHaveBeenCalledExactlyOnceWith(given);
    expect(given.ctx.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
    expect(given.ctx.restore).toHaveBeenCalledTimes(1);

    registry.setEnabled('dummy', false);
    registry.runFrame(frame(), 1);
    expect(tool.onFrame).toHaveBeenCalledTimes(1);
    expect(tool.onDisable).toHaveBeenCalledTimes(1);

    registry.setEnabled('dummy', true);
    registry.unregister('dummy');
    expect(tool.onDisable).toHaveBeenCalledTimes(2);
    expect(registry.list).toEqual([]);
    expect(registry.isEnabled('dummy')).toBe(false);
    expect(() => registry.runFrame(frame(), 1)).not.toThrow();
    expect(tool.onFrame).toHaveBeenCalledTimes(1);
  });

  it('respects the default state', () => {
    const registry = new ToolRegistry([]);
    registry.register(dummy({ enabledByDefault: true }));
    expect(registry.isEnabled('dummy')).toBe(true);
  });

  it('toggles with the shortcut, which disappears with the tool', () => {
    const registry = new ToolRegistry(CORE_KEYS);
    registry.register(dummy({ shortcut: 'i' }));
    expect(registry.runKey('I')).toBe(true);
    expect(registry.isEnabled('dummy')).toBe(true);
    expect(registry.runKey('x')).toBe(false);
    registry.unregister('dummy');
    expect(registry.runKey('i')).toBe(false);
  });

  it('refuses duplicate ids and taken shortcuts', () => {
    const registry = new ToolRegistry(CORE_KEYS);
    registry.register(dummy({ shortcut: 'i' }));
    expect(() => registry.register(dummy())).toThrow('Duplicate tool id');
    expect(() => registry.register(dummy({ id: 'b', shortcut: 'i' }))).toThrow('already used');
    expect(() => registry.register(dummy({ id: 'c', shortcut: 'n' }))).toThrow('already used');
    expect(() => registry.register(dummy({ id: 'd', shortcut: 'I' }))).toThrow('lower-case');
    expect(registry.list).toHaveLength(1);
  });

  it('tells the menu about every change, and ignores unknown tools', () => {
    const registry = new ToolRegistry([]);
    const listener = vi.fn<() => void>();
    registry.onChange(listener);
    registry.register(dummy());
    registry.setEnabled('dummy', true);
    registry.setEnabled('dummy', true);
    registry.setEnabled('ghost', true);
    registry.unregister('ghost');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('accepts the manifest of the page', () => {
    const registry = new ToolRegistry(CORE_KEYS);
    for (const tool of TOOLS) registry.register(tool);
    expect(registry.list).toHaveLength(TOOLS.length);
  });
});

describe('independence of the core', () => {
  it('has navigation, time and display that import no tool', () => {
    const sources = import.meta.glob<string>(['../*.ts', '../../render/*.ts', '!../*.test.ts', '!../../render/*.test.ts'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const paths = Object.keys(sources);
    expect(paths).toContain('../clock.ts');
    expect(paths).toContain('../navigation.ts');
    expect(paths).toContain('../../render/camera.ts');
    for (const [path, source] of Object.entries(sources)) {
      expect(/from '[^']*(tools|overlays)\//.test(source), `${path} imports a tool`).toBe(false);
    }
  });
});
