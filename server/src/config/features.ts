import { env } from './env';

export type FeatureName =
  | 'recommendations'
  | 'liveCursors'
  | 'idempotency'
  | 'auditLog'
  | 'webpImages';

export type FeatureFlags = Record<FeatureName, boolean>;

export function featureFlags(): FeatureFlags {
  return {
    recommendations: env.features.recommendations,
    liveCursors: env.features.liveCursors,
    idempotency: env.features.idempotency,
    auditLog: env.features.auditLog,
    webpImages: env.features.webpImages,
  };
}

export function isFeatureEnabled(name: FeatureName): boolean {
  return env.features[name];
}
