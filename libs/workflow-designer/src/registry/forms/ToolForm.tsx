import { builtInTools, getTool } from '@openjcockpit/workflow-designer-core';
import { defineForm } from './defineForm';
import { KeyValueField, SelectField, TemplatedInput } from './fields';
import type { ConfigFormProps } from '../types';

type ToolConfig = { tool: string; arguments: Record<string, string> };

const TOOLS = builtInTools.map((t) => ({ value: t.id, label: t.label }));

function ToolFormImpl({ config, issues, onChange }: ConfigFormProps<ToolConfig>) {
  const tool = getTool(config.tool);
  const args = config.arguments;

  const changeTool = (id: string) => {
    const next = getTool(id);
    if (!next) return onChange({ tool: id });
    const kept: Record<string, string> = {};
    for (const p of next.parameters) kept[p.name] = args[p.name] ?? '';
    onChange({ tool: id, arguments: kept });
  };

  const declared = new Set(tool?.parameters.map((p) => p.name));
  const others = Object.keys(args).filter((k) => !declared.has(k));

  return (
    <>
      <SelectField
        label="Tool"
        path="tool"
        issues={issues}
        value={config.tool}
        options={TOOLS}
        placeholder="Choose a tool…"
        onChange={changeTool}
      />
      {tool?.description && <p className="form-hint">{tool.description}</p>}
      {tool ? (
        <>
          {tool.parameters.map((p) => (
            <TemplatedInput
              key={p.name}
              label={`${p.name} (${p.type})`}
              required={p.required}
              path={`arguments.${p.name}`}
              issues={issues}
              value={args[p.name] ?? ''}
              onChange={(v) => onChange({ arguments: { ...args, [p.name]: v } })}
            />
          ))}
          {others.length > 0 && (
            <div className="list-field">
              <div className="list-title">Other arguments</div>
              {others.map((k) => (
                <div key={k} className="other-argument">
                  <TemplatedInput
                    label={k}
                    path={`arguments.${k}`}
                    issues={issues}
                    value={args[k] ?? ''}
                    onChange={(v) => onChange({ arguments: { ...args, [k]: v } })}
                  />
                  <button
                    type="button"
                    aria-label={`Remove argument ${k}`}
                    onClick={() =>
                      onChange({
                        arguments: Object.fromEntries(
                          Object.entries(args).filter(([key]) => key !== k),
                        ),
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <KeyValueField
          label="Arguments"
          path="arguments"
          issues={issues}
          value={args}
          onChange={(next) => onChange({ arguments: next })}
        />
      )}
    </>
  );
}

export const ToolForm = defineForm<ToolConfig>(ToolFormImpl);
