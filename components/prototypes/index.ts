import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

/** Case-study slug → its "Try it" prototype. Each is its own chunk, loaded only on that page. */
export const PROTOTYPES: Partial<Record<string, ComponentType>> = {
  'security-data-lake': dynamic(() => import('./sdl/SdlQueryPrototype')),
  'status-checks': dynamic(() => import('./status-checks/StatusChecksPrototype')),
  'identity-profiles': dynamic(() => import('./identity/IdentityPrototype')),
  'unified-onboarding': dynamic(() => import('./onboarding/OnboardingPrototype')),
  'remote-tech-roles': dynamic(() => import('./rtr/RtrPrototype')),
};
