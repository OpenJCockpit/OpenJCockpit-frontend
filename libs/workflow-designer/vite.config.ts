import { mergeConfig } from 'vite';
import base from '../../vite.config.base';

export default mergeConfig(base, {
  test: {
    coverage: {
      // Test helpers, not shipped code.
      exclude: ['src/**/testUtils.{ts,tsx}', 'src/**/*TestUtils.{ts,tsx}'],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
