import type { CSSProperties } from 'react';
import { registrationTheme } from '../../backend/src/registration-themes';
export function registrationStyle(id?: string): CSSProperties {
  const theme = registrationTheme(id);
  return { '--reg-bg': theme.bg, '--reg-surface': theme.surface, '--reg-accent': theme.accent, '--reg-accent-ink': theme.accentInk, '--reg-ink': theme.ink, '--reg-muted': theme.muted, '--reg-hero': theme.hero, '--reg-radius': theme.radius } as CSSProperties;
}
