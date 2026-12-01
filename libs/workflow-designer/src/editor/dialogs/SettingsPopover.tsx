import { useId, useState } from 'react';

import { useWorkflowStore, useWorkflowStoreApi } from '../../store';
import { useUiStore } from '../uiStore';
import styles from './SettingsPopover.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

export default function SettingsPopover() {
  const { t } = useTranslation('workflowDesigner');
  const workflowStore = useWorkflowStoreApi();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const description = useWorkflowStore((s) => s.description ?? '');
  const maxIterations = useWorkflowStore((s) => s.settings.maxIterations);
  const variableCount = useWorkflowStore((s) => s.variables.length);
  const [text, setText] = useState(maxIterations === undefined ? '' : String(maxIterations));

  // Follow the store when another workflow is loaded (adjusting state while rendering, not in an effect).
  const [seenMax, setSeenMax] = useState(maxIterations);
  if (seenMax !== maxIterations) {
    setSeenMax(maxIterations);
    setText(maxIterations === undefined ? '' : String(maxIterations));
  }

  const onMaxChange = (value: string) => {
    setText(value);
    if (value === '') {
      workflowStore.getState().updateSettings({ maxIterations: undefined });
      return;
    }
    const n = Number(value);
    if (Number.isInteger(n) && n >= 1) {
      workflowStore.getState().updateSettings({ maxIterations: n });
    }
  };

  return (
    <div className={styles.settings}>
      <button
        type="button"
        aria-label={t('settings.title')}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        ⚙
      </button>
      <div
        id={panelId}
        className={styles.panel}
        role="group"
        aria-label={t('settings.title')}
        hidden={!open}
      >
        <label>
          {t('settings.description')}
          <textarea
            value={description}
            onChange={(e) =>
              workflowStore
                .getState()
                .updateMeta({ description: e.target.value === '' ? undefined : e.target.value })
            }
          />
        </label>
        <label>
          {t('settings.maxIterations')}
          <input
            type="number"
            min={1}
            step={1}
            value={text}
            onChange={(e) => onMaxChange(e.target.value)}
          />
        </label>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            useUiStore.getState().setVariablesOpen(true);
          }}
        >
          {t('settings.variables', { count: variableCount })}
        </button>
      </div>
    </div>
  );
}
