import Dialog from '../shared/Dialog';
import { formatKeys, SHORTCUTS } from '../shared/shortcuts';
import { useUiStore } from '../uiStore';
import styles from './ShortcutsDialog.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

export default function ShortcutsDialog() {
  const { t } = useTranslation('workflowDesigner');
  const open = useUiStore((s) => s.shortcutsOpen);
  const setOpen = useUiStore((s) => s.setShortcutsOpen);
  if (!open) return null;
  return (
    <Dialog title={t('shortcuts.title')} onClose={() => setOpen(false)}>
      <table className={styles.shortcuts}>
        <tbody>
          {SHORTCUTS.map((s) => (
            <tr key={s.keys}>
              <th scope="row">
                <kbd>{formatKeys(s.keys)}</kbd>
              </th>
              <td>{t(`shortcuts.keys.${s.id}`)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Dialog>
  );
}
