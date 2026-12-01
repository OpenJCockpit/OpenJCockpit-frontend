import { createContext } from 'react';

import type { CompletionContext } from './referenceCompletion';

export interface ReferenceContextValue {
  completion: CompletionContext;
  /** Ends the current typing run, so an accepted completion is its own undo step. */
  endTypingRun(): void;
}

/** What `{{` autocomplete may offer to the field being edited. Without a provider, templated fields behave as plain text. */
export const ReferenceContext = createContext<ReferenceContextValue | undefined>(undefined);
