import { env } from '../config/env';
import * as sql from './sql/audit.repository';
import * as firestore from './firestore/audit.repository';

const impl = env.dbDriver === 'firestore' ? firestore : sql;

export const createAuditEntry = impl.createAuditEntry;
export const listAuditEntries = impl.listAuditEntries;
export const deleteExpiredAuditEntries = impl.deleteExpiredAuditEntries;
