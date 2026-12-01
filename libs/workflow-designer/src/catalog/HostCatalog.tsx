import { createContext, useContext, type ReactNode } from 'react';

/** An agent the host offers. `ref` is stored in the node: `local:<name>` or `a2a:<provider>:<name>`. */
export interface CatalogAgent {
  ref: string;
  label: string;
  description?: string;
}

/** A skill the host offers, usable by agent nodes and the tool node. */
export interface CatalogSkill {
  id: string;
  label: string;
  description?: string;
}

/** What the host lets the designer pick from. The designer never fetches it itself. */
export interface HostCatalog {
  agents: readonly CatalogAgent[];
  skills: readonly CatalogSkill[];
}

export const EMPTY_CATALOG: HostCatalog = { agents: [], skills: [] };

const HostCatalogContext = createContext<HostCatalog>(EMPTY_CATALOG);

export function HostCatalogProvider({
  catalog,
  children,
}: {
  catalog: HostCatalog;
  children: ReactNode;
}) {
  return <HostCatalogContext.Provider value={catalog}>{children}</HostCatalogContext.Provider>;
}

/** The host catalog, or an empty one when the host supplied none. */
export function useHostCatalog(): HostCatalog {
  return useContext(HostCatalogContext);
}
