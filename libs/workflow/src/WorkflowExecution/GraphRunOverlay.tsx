import { useTranslation } from '@openjcockpit/i18n';
import { cx } from '@openjcockpit/ui';
import { buildGraphRun, type NodeStates } from './graphRun';
import styles from './GraphRunOverlay.module.scss';

interface Props {
  /** The graph the run started with (`GET /api/workflows/{id}/graph`); undefined while it loads. */
  graph: Record<string, unknown> | undefined;
  nodeStates: NodeStates | undefined;
}

/**
 * Read-only picture of a graph run: every node of the graph in layers, painted by its run state (pending, running
 * with a pulse, awaiting approval, ok, failed, skipped) with the execution count on a node that ran more than once.
 */
export function GraphRunOverlay({ graph, nodeStates }: Props) {
  const { t } = useTranslation('workflow');
  const layers = buildGraphRun(graph, nodeStates);
  if (layers.length === 0) return null;
  const labelOf = new Map(layers.flat().map((n) => [n.id, n.label]));

  return (
    <ol className={styles.graphRun} aria-label={t('graphRun.ariaLabel')}>
      {layers.map((layer, index) => (
        <li key={index} className={styles.graphRunLayer}>
          <ul className={styles.graphRunNodes}>
            {layer.map((node) => (
              <li
                key={node.id}
                className={cx(styles.graphRunNode, node.status === 'RUNNING' && styles.running)}
                data-status={node.status}
                data-node-id={node.id}
              >
                <span className={styles.graphRunNodeName}>{node.label}</span>
                <span className={styles.graphRunNodeStatus}>
                  {t(`graphRun.status.${node.status}`, { defaultValue: node.status })}
                  {node.iteration > 1 && (
                    <span className={styles.graphRunIterations}>
                      {' '}
                      {t('graphRun.iterations', { count: node.iteration })}
                    </span>
                  )}
                </span>
                {node.next.length > 0 && (
                  <span className={styles.graphRunNext}>
                    {t('graphRun.leadsTo', {
                      nodes: node.next
                        .map((n) => `${n.loop ? '↺ ' : ''}${labelOf.get(n.id) ?? n.id}`)
                        .join(', '),
                    })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
