import { useState, type FormEvent } from 'react';
import type { ProjectAccountLink } from '@openjcockpit/api';
import { useSelectedProject } from '@openjcockpit/hub-contract';
import { useFormatters, useTranslation } from '@openjcockpit/i18n';
import {
  Actions,
  Button,
  DataTable,
  DataTableRow,
  HiddenHeader,
  IconButton,
  SettingsGroup,
  StatusMessage,
  TextField,
  fieldHintClass,
  formActionsClass,
  formGridClass,
  useConfirmDialog,
} from '@openjcockpit/ui';
import { WithTranslations } from '../registerTranslations';
import { useProjectAccountLinks } from '../useProjectAccountLinks';
import styles from './AccountAccessSettings.module.scss';

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const accountLabel = (link: ProjectAccountLink) => link.displayName ?? link.accountId;

/** Admin-only: which IAM accounts may work on the selected project. */
export function AccountAccessSettings() {
  const { t } = useTranslation('project');
  const project = useSelectedProject();
  const { links, loading, loadError, assign, revoke } = useProjectAccountLinks(project.id);
  const { confirm, dialog } = useConfirmDialog();

  function confirmRevoke(link: ProjectAccountLink) {
    revoke.reset();
    confirm({
      title: t('access.confirmRevoke.title', { account: accountLabel(link) }),
      message: t('access.confirmRevoke.message', { name: project.name }),
      confirmLabel: t('access.confirmRevoke.confirm'),
      cancelLabel: t('confirm.cancel'),
      busyLabel: t('confirm.working'),
      onConfirm: () =>
        revoke.mutateAsync(link.accountId).then(
          () => undefined,
          () => undefined,
        ),
    });
  }

  return (
    <div className={styles.stack}>
      <SettingsGroup title={t('access.assignTitle')} description={t('access.assignDescription')}>
        <AssignAccountForm
          busy={assign.isPending}
          error={assign.error ? errorText(assign.error, t('access.errors.assignFailed')) : null}
          onAssign={(accountId, displayName) =>
            assign.mutateAsync({ accountId, displayName: displayName || undefined }).then(
              () => true,
              () => false,
            )
          }
        />
      </SettingsGroup>

      <SettingsGroup title={t('access.linkedTitle')}>
        {revoke.error && (
          <StatusMessage variant="error" role="alert">
            {errorText(revoke.error, t('access.errors.revokeFailed'))}
          </StatusMessage>
        )}
        {loadError ? (
          <StatusMessage variant="error" role="alert">
            {errorText(loadError, t('access.errors.loadFailed'))}
          </StatusMessage>
        ) : loading ? (
          <StatusMessage variant="loading">{t('access.loading')}</StatusMessage>
        ) : links.length === 0 ? (
          <p className={fieldHintClass} data-testid="account-links-empty">
            {t('access.empty')}
          </p>
        ) : (
          <AccountLinkTable links={links} onRevoke={confirmRevoke} />
        )}
      </SettingsGroup>
      {dialog}
    </div>
  );
}

interface AssignAccountFormProps {
  busy: boolean;
  error: string | null;
  onAssign: (accountId: string, displayName: string) => Promise<boolean>;
}

function AssignAccountForm({ busy, error, onAssign }: AssignAccountFormProps) {
  const { t } = useTranslation('project');
  const [accountId, setAccountId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const trimmedAccountId = accountId.trim();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (await onAssign(trimmedAccountId, displayName.trim())) {
      setAccountId('');
      setDisplayName('');
    }
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} aria-label={t('access.assignTitle')}>
      <div className={formGridClass}>
        <TextField
          label={t('access.accountId')}
          value={accountId}
          onChange={setAccountId}
          placeholder={t('access.accountIdPlaceholder')}
          hint={t('access.accountIdHint')}
          maxLength={255}
          required
        />
        <TextField
          label={t('access.displayName')}
          value={displayName}
          onChange={setDisplayName}
          placeholder={t('access.displayNamePlaceholder')}
          maxLength={255}
        />
      </div>
      {error && (
        <StatusMessage variant="error" role="alert">
          {error}
        </StatusMessage>
      )}
      <div className={formActionsClass}>
        <Button type="submit" variant="primary" disabled={busy || trimmedAccountId === ''}>
          {busy ? t('access.assigning') : t('access.assign')}
        </Button>
      </div>
    </form>
  );
}

interface AccountLinkTableProps {
  links: readonly ProjectAccountLink[];
  onRevoke: (link: ProjectAccountLink) => void;
}

function AccountLinkTable({ links, onRevoke }: AccountLinkTableProps) {
  const { t } = useTranslation('project');
  const { formatDateTime } = useFormatters();
  return (
    <DataTable>
      <thead>
        <tr>
          <th>{t('access.columns.account')}</th>
          <th>{t('access.columns.assigned')}</th>
          <th>
            <HiddenHeader>{t('access.columns.actions')}</HiddenHeader>
          </th>
        </tr>
      </thead>
      <tbody>
        {links.map((link) => (
          <DataTableRow key={link.accountId}>
            <td>
              {link.displayName && <strong>{link.displayName}</strong>}
              <span className={styles.accountId}>{link.accountId}</span>
            </td>
            <td>
              {t('access.assignedBy', {
                user: link.assignedBy,
                date: formatDateTime(link.assignedAt),
              })}
            </td>
            <Actions as="td">
              <IconButton
                icon="delete"
                label={t('access.revoke', { account: accountLabel(link) })}
                onClick={() => onRevoke(link)}
              />
            </Actions>
          </DataTableRow>
        ))}
      </tbody>
    </DataTable>
  );
}

export default function AccountAccessSettingsSection() {
  return (
    <WithTranslations>
      <AccountAccessSettings />
    </WithTranslations>
  );
}
