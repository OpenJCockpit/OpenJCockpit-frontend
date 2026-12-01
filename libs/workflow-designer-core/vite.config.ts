import { mergeConfig } from 'vite';
import base from '../../vite.config.base';

export default mergeConfig(base, {
  test: {
    environment: 'node',
    coverage: {
      // Test helpers, not shipped code.
      exclude: ['src/testing/**'],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
