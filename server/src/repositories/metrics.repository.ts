import { env } from '../config/env';
import * as sql from './sql/metrics.repository';
import * as firestore from './firestore/metrics.repository';

const impl = env.dbDriver === 'firestore' ? firestore : sql;

export type { MetricEventInput } from './sql/metrics.repository';

export const insertMetricEvent = impl.insertMetricEvent;
export const aggregateUserMetrics = impl.aggregateUserMetrics;
export const listUserIds = impl.listUserIds;
export const upsertDailyMetrics = impl.upsertDailyMetrics;
export const findDailyMetrics = impl.findDailyMetrics;
export const deleteMetricsBefore = impl.deleteMetricsBefore;
export const aggregateOverview = impl.aggregateOverview;
