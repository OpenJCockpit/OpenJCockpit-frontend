import { useUiStore } from '../uiStore';
import styles from './Notice.module.scss';

/** Transient feedback pinned above the canvas controls. The live region stays mounted so screen readers announce changes. */
export default function Notice() {
  const notice = useUiStore((s) => s.notice);
  return (
    <div className={styles.notice} role="status" aria-live="polite">
      {notice && (
        <span key={notice.id} className={styles.text}>
          {notice.text}
        </span>
      )}
    </div>
  );
}
