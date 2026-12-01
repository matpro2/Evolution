import type { AnyCapability } from '../capability.ts';
import { foraging } from './foraging.ts';
import { grazing } from './grazing.ts';
import { reproduction } from './reproduction.ts';

/** Manifest: adding a capability adds one line here. Order is irrelevant. */
export const CAPABILITIES: readonly AnyCapability[] = [
  grazing,
  foraging,
  reproduction,
];
