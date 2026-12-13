const stamp = () => new Date().toISOString();

export const log = (scope: string, ...args: unknown[]) =>
  console.log(`[${stamp()}] [${scope}]`, ...args);

export const logError = (scope: string, ...args: unknown[]) =>
  console.error(`[${stamp()}] [${scope}]`, ...args);
