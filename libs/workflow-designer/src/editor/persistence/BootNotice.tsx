import { usePersistence } from '../shared/persistenceContext';
import { useUiStore } from '../uiStore';

export default function BootNotice() {
  const notice = useUiStore((s) => s.bootNotice);
  const setNotice = useUiStore((s) => s.setBootNotice);
  const setWorkflowsOpen = useUiStore((s) => s.setWorkflowsOpen);
  const persistence = usePersistence();
  if (!notice) return null;

  const raw = persistence?.backend.loadRaw(notice.id);
  return (
    <div className="boot-notice" role="alert">
      <span>
        Couldn&apos;t open &quot;{notice.name ?? notice.id}&quot;: {notice.error.message}
      </span>
      {persistence && raw?.ok && (
        <button type="button" onClick={() => persistence.download(raw.value, `${notice.id}.raw.json`)}>
          Download raw
        </button>
      )}
      {persistence && (
        <button type="button" onClick={() => setWorkflowsOpen(true)}>
          Open another…
        </button>
      )}
      <button type="button" onClick={() => setNotice(undefined)}>
        Dismiss
      </button>
    </div>
  );
}
