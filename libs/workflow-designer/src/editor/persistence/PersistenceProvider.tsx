import { useMemo, type ReactNode } from 'react';

import { downloadText } from '../../persistence';
import { PersistenceContext, type Persistence } from '../shared/persistenceContext';

// async so a missing clipboard (insecure context) becomes a rejection rather than a throw.
const writeClipboard = async (text: string) => navigator.clipboard.writeText(text);

export function PersistenceProvider({
  backend,
  autosave,
  download = downloadText,
  copyText = writeClipboard,
  children,
}: Omit<Persistence, 'download' | 'copyText'> & {
  download?: Persistence['download'];
  copyText?: Persistence['copyText'];
  children: ReactNode;
}) {
  const value = useMemo(() => ({ backend, autosave, download, copyText }), [backend, autosave, download, copyText]);
  return <PersistenceContext.Provider value={value}>{children}</PersistenceContext.Provider>;
}
