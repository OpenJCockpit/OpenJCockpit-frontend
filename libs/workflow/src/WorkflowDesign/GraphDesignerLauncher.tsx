import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from '@openjcockpit/i18n';
import { Button, ModalShell } from '@openjcockpit/ui';
import styles from './GraphDesignerLauncher.module.scss';

/**
 * The Graph tab: a card that opens the designer full screen. A graph needs far more room than the
 * page column gives it, so it lives in a dialog like the Home customiser. Closing the dialog keeps
 * the draft; that is the app's store, not this component's.
 */
export function GraphDesignerLauncher({
  renderGraphDesigner,
}: {
  renderGraphDesigner: () => ReactNode;
}) {
  const { t } = useTranslation('workflow');
  const titleId = useId();
  const [open, setOpen] = useState(false);

  return (
    <div className={styles.launcher}>
      <h2>{t('graph.title')}</h2>
      <p>{t('graph.intro')}</p>
      <Button variant="primary" onClick={() => setOpen(true)}>
        {t('graph.open')}
      </Button>
      {open && (
        <ModalShell
          labelledBy={titleId}
          onDismiss={() => setOpen(false)}
          className={styles.surface}
          overlayClassName={styles.overlay}
        >
          <header className={styles.header}>
            <h1 id={titleId}>{t('graph.title')}</h1>
            <Button onClick={() => setOpen(false)}>{t('graph.close')}</Button>
          </header>
          <div className={styles.body}>{renderGraphDesigner()}</div>
        </ModalShell>
      )}
    </div>
  );
}
