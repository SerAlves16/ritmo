import { createPool, transaction as runTransaction } from './postgres.mjs';

export const database = createPool();
export const transaction = (work) => runTransaction(database, work);
