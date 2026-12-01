import { fixtureDefinition } from '@openjcockpit/workflow-designer-core/testing';
const triageFixture = fixtureDefinition();
import { WorkflowSchema, type Workflow } from '@openjcockpit/workflow-designer-core';

export const fixtureDefinition = (): Workflow => WorkflowSchema.parse(structuredClone(triageFixture));

export class FakeStorage implements Storage {
  data = new Map<string, string>();
  setItemCalls = 0;
  /** 'quota' throws QuotaExceededError on writes, 'all' throws on every access. */
  failMode: 'none' | 'quota' | 'all' = 'none';

  private check(write: boolean) {
    if (this.failMode === 'all') throw new Error('access denied');
    if (this.failMode === 'quota' && write) {
      const err = new Error('full');
      err.name = 'QuotaExceededError';
      throw err;
    }
  }
  get length() {
    this.check(false);
    return this.data.size;
  }
  key(i: number) {
    this.check(false);
    return [...this.data.keys()][i] ?? null;
  }
  getItem(k: string) {
    this.check(false);
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.check(true);
    this.setItemCalls++;
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.check(true);
    this.data.delete(k);
  }
  clear() {
    this.data.clear();
  }
}
