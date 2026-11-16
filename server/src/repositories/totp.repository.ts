import { env } from '../config/env';
import * as sql from './sql/totp.repository';
import * as firestore from './firestore/totp.repository';

const impl = env.dbDriver === 'firestore' ? firestore : sql;

export type { TotpRecord } from './sql/totp.repository';

export const getTotp = impl.getTotp;
export const upsertTotp = impl.upsertTotp;
export const setTotpEnabled = impl.setTotpEnabled;
export const deleteTotp = impl.deleteTotp;
