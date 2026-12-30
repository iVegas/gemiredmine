// The features that a Redmine server has beyond Redmine itself. The companion plugin on the server lists them at
// `/gemiredmine/features.json`, for the user who asks. Redmine's own API does not say which plugins a server has.
// The contract is in docs/plugins.md, "What the server needs".

export interface ServerFeature {
  /** The version of the feature's API */
  version: number;
  /** Whether this user may use it on this server */
  available: boolean;
  /** Why not, in words for the user, or null. The server decides on this, licences included; the app only shows it. */
  reason: string | null;
}

/** By name, such as `activity_tracking`. Empty for a server without the companion plugin. */
export type ServerFeatures = Record<string, ServerFeature>;

/** Names of features and of what can be asked of them. They become part of an address, so nothing else is let through. */
export const isFeatureName = (name: string): boolean => /^[a-z][a-z0-9_]{0,63}$/.test(name);

/** The features in a server's answer. Throws when the answer is not one, such as the page of a proxy. */
export function serverFeaturesFrom(value: unknown): ServerFeatures {
  const listed = (value as { features?: unknown } | null | undefined)?.features;
  if (typeof listed !== 'object' || listed === null || Array.isArray(listed)) {
    throw new Error('The server answered the question about its features with something else.');
  }
  const features: ServerFeatures = {};
  for (const [name, entry] of Object.entries(listed as Record<string, unknown>)) {
    const { version, available, reason } = (entry ?? {}) as Record<string, unknown>;
    if (!isFeatureName(name) || typeof version !== 'number') continue;
    features[name] = { version, available: available === true, reason: typeof reason === 'string' && reason !== '' ? reason : null };
  }
  return features;
}
