import { mergeConfig } from 'vite';
import base from '../../vite.config.base';

export default mergeConfig(base, {
  test: {
    coverage: {
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
