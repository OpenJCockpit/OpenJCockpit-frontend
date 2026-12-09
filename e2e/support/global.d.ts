/**
 * Minimal ambient typing for the Node globals this package touches
 * (`process.env`). Deliberately not `@types/node`: the package's dependency
 * list is exactly three, pinned, justified devDependencies (architecture
 * §5.1) and a full Node type-definitions package is not needed for the one
 * global this harness reads. `argv`/`exit` are used by the demo video
 * post-processing script (scripts/process-demo-videos.ts).
 */
declare const process: {
  env: Record<string, string | undefined>;
  argv: string[];
  exit(code?: number): never;
};
