import type { SaveError } from '../../persistence';

export function describeError(error: SaveError): string {
  switch (error.kind) {
    case 'quota':
      return 'Storage is full. Export the workflow to keep it.';
    case 'unavailable':
      return 'Browser storage is unavailable. Changes are kept only until you close this tab.';
    default:
      return error.message;
  }
}

/** Errors that come from saving the open workflow (as opposed to reading another one). */
export function isSaveFailure(error: SaveError): boolean {
  return error.kind === 'quota' || error.kind === 'unavailable' || error.kind === 'unrepresentable';
}
