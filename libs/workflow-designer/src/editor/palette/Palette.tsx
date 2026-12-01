import { useMemo, useState } from 'react';

import { registry as defaultRegistry, type Registry } from '../../registry';
import { setDraggedEntry } from '../canvas/dnd';
import { groupByCategory, toEntries, V1_PALETTE_TYPES } from './paletteGroups';
import FloatingCard from '../shared/FloatingCard';
import { useAddNodeAtCenter } from '../canvas/useAddNodeAtCenter';
import { focusNodeElement } from '../shared/useFocusNode';
import styles from './Palette.module.scss';

export default function Palette({
  registry = defaultRegistry,
  allowedTypes = V1_PALETTE_TYPES,
}: {
  registry?: Registry;
  /** Node types offered; `null` offers every registered type. */
  allowedTypes?: ReadonlySet<string> | null;
}) {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const entries = toEntries(
      registry.list(),
      registry.annotations(),
      allowedTypes ?? undefined,
    ).filter((e) => !q || e.label.toLowerCase().includes(q) || e.type.toLowerCase().includes(q));
    return groupByCategory(entries);
  }, [registry, allowedTypes, query]);
  const addNodeAtCenter = useAddNodeAtCenter();

  return (
    <FloatingCard className={styles.palette} label="Node palette" side="left">
      <input
        type="search"
        className={styles.search}
        placeholder="Search nodes…"
        aria-label="Search nodes"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {groups.length === 0 && <p className={styles.empty}>No matching nodes</p>}
      {groups.map((group) => (
        <section key={group.category}>
          <h2>{group.label}</h2>
          <ul>
            {group.items.map(({ key, type, variant, label, icon, config }) => (
              <li key={key}>
                <button
                  type="button"
                  className={styles.item}
                  draggable
                  onDragStart={(e) => setDraggedEntry(e.dataTransfer, { type, variant })}
                  onClick={() => {
                    const id = addNodeAtCenter(type, config);
                    if (id) focusNodeElement(id);
                  }}
                >
                  <span aria-hidden="true">{icon}</span> {label}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </FloatingCard>
  );
}
