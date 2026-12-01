// @vitest-environment node
import Ajv2020 from 'ajv/dist/2020';

import checkedInSchema from '../../docs/reference/workflow.schema.json?raw';
import { builtInNodeTypes, LATEST_SCHEMA_VERSION } from '../schema';
import { fixtureDefinition } from '../testing';
import { workflowJsonSchema } from './jsonSchema';

function validator() {
  const ajv = new Ajv2020({ strict: false });
  return ajv.compile(workflowJsonSchema());
}

describe('workflowJsonSchema', () => {
  it('carries $schema, $id, and title, with $id versioned', () => {
    const schema = workflowJsonSchema();
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(schema.$id).toContain(String(LATEST_SCHEMA_VERSION));
    expect(schema.title).toContain(String(LATEST_SCHEMA_VERSION));
  });

  it('validates the fixture workflow as-is', () => {
    expect(validator()(fixtureDefinition())).toBe(true);
  });

  it.each(Object.keys(builtInNodeTypes))(
    'validates a well-formed %s node and rejects a corrupted one',
    (type) => {
      const validate = validator();
      const good = {
        ...fixtureDefinition(),
        nodes: [
          { id: 'n1', type, join: 'any' as const, config: builtInNodeTypes[type]!.defaultConfig },
        ],
      };
      expect(validate(good)).toBe(true);

      // Corrupt: replace config with something that satisfies no built-in type's schema.
      const bad = { ...good, nodes: [{ ...good.nodes[0], config: { __not_a_real_field__: 1 } }] };
      expect(validate(bad)).toBe(false);
    },
  );

  it('round-trips a node of an unregistered type with an arbitrary config', () => {
    const validate = validator();
    const withUnknown = {
      ...fixtureDefinition(),
      nodes: [
        {
          id: 'n1',
          type: 'some-future-type',
          join: 'any' as const,
          config: { anything: [1, 2, 3] },
        },
      ],
    };
    expect(validate(withUnknown)).toBe(true);
  });

  it('rejects a registered type whose config is shaped like a different registered type', () => {
    const validate = validator();
    const crossTyped = {
      ...fixtureDefinition(),
      nodes: [
        {
          id: 'n1',
          type: 'llm',
          join: 'any' as const,
          config: builtInNodeTypes.input!.defaultConfig,
        },
      ],
    };
    expect(validate(crossTyped)).toBe(false);
  });

  it('matches the checked-in docs/reference/workflow.schema.json byte for byte', () => {
    expect(checkedInSchema).toBe(JSON.stringify(workflowJsonSchema(), null, 2) + '\n');
  });
});
