import type { GuardRule } from '../types';
import { collisionRule } from './collision';
import { contrastRule } from './contrast';
import { mediaA11yRule } from './mediaA11y';
import { overflowRule } from './overflow';
import { touchTargetsRule } from './touchTargets';

export const DEFAULT_RULES: GuardRule[] = [
  collisionRule,
  overflowRule,
  contrastRule,
  touchTargetsRule,
  mediaA11yRule,
];

export { collisionRule, contrastRule, mediaA11yRule, overflowRule, touchTargetsRule };
