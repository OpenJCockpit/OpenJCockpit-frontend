import type { EditorNodeType } from '../../registry';
import { JsonField } from '../../registry/forms/fields';
import { useWorkflowStoreApi } from '../../store';
import formStyles from '../../registry/forms/forms.module.scss';

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

interface Props {
  nodeId: string;
  type: string;
  config: Record<string, unknown>;
  entry: EditorNodeType | undefined;
  problems: string[]; // schema problems of the current config, empty when it is valid
}

/** Fallback for unknown types and configs that fail their schema. Stores whatever valid JSON object it is given. */
export default function JsonConfigForm({ nodeId, type, config, entry, problems }: Props) {
  const workflowStore = useWorkflowStoreApi();
  const update = (next: Record<string, unknown>) =>
    workflowStore.getState().updateNodeConfig(nodeId, next);
  return (
    <div>
      {entry ? (
        <>
          <p
            className={formStyles.hint}
          >{`This config doesn't match the ${entry.def.label} schema.`}</p>
          {problems.length > 0 && (
            <ul>
              {problems.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() =>
              update(structuredClone(entry.def.defaultConfig) as Record<string, unknown>)
            }
          >
            Reset to defaults
          </button>
        </>
      ) : (
        <p
          className={formStyles.hint}
        >{`Unknown node type "${type}". Its config is kept as-is.`}</p>
      )}
      <JsonField
        label="Config (JSON)"
        value={config}
        rows={12}
        validate={(v) => (isObject(v) ? undefined : 'Config must be a JSON object.')}
        onChange={(v) => {
          if (isObject(v)) update(v);
        }}
      />
    </div>
  );
}
