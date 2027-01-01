import type { Prisma } from '@prisma/client';
import { badRequest } from './errors.js';
import { round2 } from './util.js';

type Tx = Prisma.TransactionClient;

export async function creditWallet(tx: Tx, userId: number, amount: number, type: string, reference?: string, note?: string) {
  const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
  const balance = round2(user.walletBalance + amount);
  await tx.user.update({ where: { id: userId }, data: { walletBalance: balance } });
  await tx.walletTransaction.create({ data: { userId, type, amount: round2(amount), balance, reference, note } });
  return balance;
}

export async function debitWallet(tx: Tx, userId: number, amount: number, type: string, reference?: string, note?: string) {
  const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.walletBalance + 1e-9 < amount) throw badRequest('Insufficient wallet balance');
  const balance = round2(user.walletBalance - amount);
  await tx.user.update({ where: { id: userId }, data: { walletBalance: balance } });
  await tx.walletTransaction.create({ data: { userId, type, amount: -round2(amount), balance, reference, note } });
  return balance;
}
