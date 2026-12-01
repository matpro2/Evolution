import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>(['./**/*.ts', '!./**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

const FORBIDDEN: ReadonlyArray<[name: string, pattern: RegExp]> = [
  ['browser APIs', /\b(window|document|globalThis|navigator|localStorage)\s*[.[]|\brequestAnimationFrame\b/],
  ['Canvas APIs', /\b(HTMLCanvasElement|OffscreenCanvas|CanvasRenderingContext2D)\b/],
  ['unseeded randomness', /\bMath\s*\.\s*random\b|\bcrypto\s*\./],
  ['the wall clock', /\bDate\b|\bperformance\s*\./],
  ['render or ui imports', /['"][^'"]*\/(render|ui)(\/[^'"]*)?['"]/],
];

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

describe('simulation purity', () => {
  it('finds simulation sources to check', () => {
    expect(Object.keys(sources)).not.toHaveLength(0);
  });

  for (const [path, source] of Object.entries(sources)) {
    it.each(FORBIDDEN)(`${path} does not use %s`, (_name, pattern) => {
      expect(stripComments(source)).not.toMatch(pattern);
    });
  }
});
