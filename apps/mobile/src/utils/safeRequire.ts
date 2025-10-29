const warnedModules = new Set<string>();

export function safeRequire<T>(moduleId: string): T | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require(moduleId) as T;
  } catch (error) {
    if (__DEV__ && !warnedModules.has(moduleId)) {
      console.warn(`[safeRequire] Module "${moduleId}" is not available. Falling back to mock mode.`, error);
      warnedModules.add(moduleId);
    }
    return null;
  }
}
