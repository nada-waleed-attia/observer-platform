// EDIT BY NADA: Cache Development fixture imports by key and allow rejected imports to be retried.
type FixtureModule = { default: unknown };
type FixtureLoaders = Record<string, () => Promise<FixtureModule>>;
type FixtureValues<T extends FixtureLoaders> = {
  [K in keyof T]: Awaited<ReturnType<T[K]>>["default"];
};

export function createSelectiveFixtureLoader<T extends FixtureLoaders>(loaders: T) {
  const cache = new Map<keyof T, Promise<FixtureValues<T>[keyof T]>>();

  return async function loadFixtures<K extends keyof T>(...keys: [K, ...K[]]): Promise<Pick<FixtureValues<T>, K>> {
    const values = await Promise.all(keys.map((key) => {
      let pending = cache.get(key);
      if (!pending) {
        pending = Promise.resolve()
          .then(() => loaders[key]())
          .then((module) => module.default as FixtureValues<T>[keyof T])
          .catch((cause: unknown) => {
            cache.delete(key);
            throw cause;
          });
        cache.set(key, pending);
      }
      return pending;
    }));

    return Object.fromEntries(keys.map((key, index) => [key, values[index]])) as Pick<FixtureValues<T>, K>;
  };
}
