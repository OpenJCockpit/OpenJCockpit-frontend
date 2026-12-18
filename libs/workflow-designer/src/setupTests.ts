import '@testing-library/jest-dom/vitest';
import { createI18n } from '@openjcockpit/i18n';
import { workflowDesignerResources } from './i18n';

// createI18n registers the instance with react-i18next, so components translate without a provider.
createI18n({ resources: workflowDesignerResources });

// Files with `// @vitest-environment node` (the schema layer) have no DOM to stub.
if (typeof window !== 'undefined') {
  // React Flow needs browser layout APIs that jsdom lacks.
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverStub;

  class DOMMatrixReadOnlyStub {
    m22: number;
    constructor(transform?: string) {
      const scale = transform?.match(/scale\(([1-9.]+)\)/)?.[1];
      this.m22 = scale ? +scale : 1;
    }
  }
  globalThis.DOMMatrixReadOnly = DOMMatrixReadOnlyStub as unknown as typeof DOMMatrixReadOnly;

  Object.defineProperties(globalThis.HTMLElement.prototype, {
    offsetHeight: { get: () => 100 },
    offsetWidth: { get: () => 100 },
  });
  (
    globalThis.SVGElement as unknown as { prototype: { getBBox: () => unknown } }
  ).prototype.getBBox = () => ({ x: 0, y: 0, width: 0, height: 0 });
}
