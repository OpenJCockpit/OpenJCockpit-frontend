import { useEffect, useRef, useState } from 'react';

import { workflowJsonSchema } from '@openjcockpit/workflow-designer-core';
import {
  downloadText,
  prepareDiagramExport,
  prepareExport,
  type DiagramFormat,
  type ExportOutcome,
} from '../../persistence';
import { useWorkflowStoreApi } from '../../store';
import ExportDialog from './ExportDialog';
import { useUiStore } from '../uiStore';
import styles from './ExportMenu.module.scss';
import toolbarStyles from '../canvas/Toolbar.module.scss';

type Sink = 'download' | 'copy';
type Format = 'workflow' | DiagramFormat | 'jsonSchema';
type Blocked = Exclude<ExportOutcome, { ok: true }>;

const ROW_LABEL: Record<Format, string> = {
  workflow: 'Workflow (.json)',
  mermaid: 'Mermaid diagram (.mmd)',
  dot: 'Graphviz DOT (.dot)',
  jsonSchema: 'JSON Schema (.json)',
};
const COPY_LABEL: Record<Format, string> = {
  workflow: 'JSON',
  mermaid: 'Mermaid',
  dot: 'DOT',
  jsonSchema: 'JSON Schema',
};

interface Props {
  warningCount: number;
  /** Saves text as a file. Injectable so tests need no DOM download. */
  download?: (text: string, filename: string) => void;
  /** Copies text to the clipboard. Injectable for the same reason. */
  copyText?: (text: string) => Promise<void>;
}

const copyToClipboard = (text: string) => navigator.clipboard.writeText(text);

/**
 * Replaces the toolbar's flat Export/Copy JSON buttons with one popover offering all four export
 * formats, each with Download and Copy. Only the Workflow (.json) row can be blocked on validation
 * errors — the diagram exporters and the JSON Schema exporter never gate on the open workflow's
 * issues (see exporters-spec.md's "Findings"); only an `unrepresentable` open workflow blocks the
 * Workflow/Mermaid/DOT rows, and the JSON Schema row is never blocked at all.
 */
export default function ExportMenu({
  warningCount,
  download = downloadText,
  copyText = copyToClipboard,
}: Props) {
  const workflowStore = useWorkflowStoreApi();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const [blocked, setBlocked] = useState<{ outcome: Blocked; format: Format; sink: Sink }>();
  const [copyStatus, setCopyStatus] = useState<{ ok: boolean; text: string }>();

  useEffect(() => {
    if (!copyStatus?.ok) return;
    const t = setTimeout(() => setCopyStatus(undefined), 2000);
    return () => clearTimeout(t);
  }, [copyStatus]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const finish = async (sink: Sink, format: Format, text: string, filename: string) => {
    if (sink === 'download') {
      download(text, filename);
      setOpen(false);
      return;
    }
    try {
      await copyText(text);
      setCopyStatus({ ok: true, text: `Copied ${COPY_LABEL[format]}` });
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      setCopyStatus({ ok: false, text: `Couldn't copy: ${reason}. Use Download instead.` });
    }
  };

  const doWorkflow = (sink: Sink, force?: boolean) => {
    const out = prepareExport(workflowStore, { force });
    if (!out.ok) {
      setBlocked({ outcome: out, format: 'workflow', sink });
      return;
    }
    setBlocked(undefined);
    void finish(sink, 'workflow', out.text, out.filename);
  };

  const doDiagram = (format: DiagramFormat, sink: Sink) => {
    const out = prepareDiagramExport(workflowStore, format);
    if (!out.ok) {
      setBlocked({ outcome: out, format, sink });
      return;
    }
    setBlocked(undefined);
    void finish(sink, format, out.text, out.filename);
  };

  const doJsonSchema = (sink: Sink) => {
    void finish(
      sink,
      'jsonSchema',
      JSON.stringify(workflowJsonSchema(), null, 2) + '\n',
      'workflow.schema.json',
    );
  };

  return (
    <div className={styles.menu} ref={rootRef}>
      <button
        type="button"
        aria-label="Export"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((v) => !v)}
      >
        Export ▾
      </button>
      {copyStatus &&
        (copyStatus.ok ? (
          <span className={toolbarStyles.status} role="status">
            {copyStatus.text}
          </span>
        ) : (
          <span className={toolbarStyles.status} role="alert">
            {copyStatus.text}
          </span>
        ))}
      <div className={styles.panel} role="menu" aria-label="Export" hidden={!open}>
        <Row
          label={ROW_LABEL.workflow}
          describedBy={warningCount > 0 ? 'export-warnings' : undefined}
          onDownload={() => doWorkflow('download')}
          onCopy={() => doWorkflow('copy')}
        />
        <Row
          label={ROW_LABEL.mermaid}
          onDownload={() => doDiagram('mermaid', 'download')}
          onCopy={() => doDiagram('mermaid', 'copy')}
        />
        <Row
          label={ROW_LABEL.dot}
          onDownload={() => doDiagram('dot', 'download')}
          onCopy={() => doDiagram('dot', 'copy')}
        />
        <hr className={styles.divider} />
        <Row
          label={ROW_LABEL.jsonSchema}
          onDownload={() => doJsonSchema('download')}
          onCopy={() => doJsonSchema('copy')}
        />
      </div>
      {warningCount > 0 && (
        <span id="export-warnings" className={styles.hidden}>
          {warningCount} {warningCount === 1 ? 'warning' : 'warnings'}
        </span>
      )}
      {blocked && (
        <ExportDialog
          outcome={blocked.outcome}
          onClose={() => setBlocked(undefined)}
          onShowProblems={() => {
            setBlocked(undefined);
            setOpen(false);
            useUiStore.getState().setProblemsOpen(true);
          }}
          onExportAnyway={() => {
            // Only the Workflow (.json) row can reach 'has-errors'; the diagram rows only ever
            // produce 'unrepresentable', which has no "anyway" retry.
            if (blocked.format === 'workflow') doWorkflow(blocked.sink, true);
          }}
        />
      )}
    </div>
  );
}

function Row({
  label,
  describedBy,
  onDownload,
  onCopy,
}: {
  label: string;
  describedBy?: string;
  onDownload(): void;
  onCopy(): void;
}) {
  return (
    <div className={styles.row} role="menuitem">
      <span className={styles.rowLabel}>{label}</span>
      <button
        type="button"
        aria-label={`Download ${label}`}
        aria-describedby={describedBy}
        onClick={onDownload}
      >
        Download
      </button>
      <button type="button" aria-label={`Copy ${label}`} onClick={onCopy}>
        Copy
      </button>
    </div>
  );
}
