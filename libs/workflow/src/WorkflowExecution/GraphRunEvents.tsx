import { useFormatters, useTranslation } from '@openjcockpit/i18n';
import type { AgentEvent } from '@openjcockpit/api';
import { groupEventsByNode } from './graphRun';
import styles from './GraphRunOverlay.module.scss';

const TIME_FORMAT: Intl.DateTimeFormatOptions = {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
};

/** A graph run's events grouped by node and iteration, so a looped node reads as one block per round. */
export function GraphRunEvents({ events }: { events: AgentEvent[] }) {
  const { t } = useTranslation('workflow');
  const { formatTime } = useFormatters();
  const groups = groupEventsByNode(events);

  return (
    <section className={styles.graphRunEvents} aria-label={t('graphRun.eventsAriaLabel')}>
      {groups.length === 0 && <p>{t('agentLogConsole.waiting')}</p>}
      {groups.map((group) => (
        <div key={group.key} className={styles.graphRunEventGroup} data-group={group.key}>
          <h3 className={styles.graphRunEventGroupTitle}>
            {group.nodeId === null
              ? t('graphRun.runEvents')
              : t('graphRun.nodeIteration', {
                  node: group.nodeId,
                  iteration: group.iteration ?? 1,
                })}
          </h3>
          <ul>
            {group.events.map((event, index) => (
              <li key={index}>
                [{formatTime(event.timestamp, TIME_FORMAT)}] {event.status} — {event.title}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
