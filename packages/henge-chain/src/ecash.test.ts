import { describe, expect, it } from 'vitest';
import { EcashWallet, Federation, splitAmount } from './ecash';

const DENOMS = [1, 2, 4, 8, 16, 32, 64];

describe('federated ecash rail (HIP-0005)', () => {
  it('issues blind notes, pays exact amounts with change, and blocks double spends', () => {
    const fed = new Federation(5, 3, DENOMS);
    const alice = new EcashWallet(fed);
    const worker = new EcashWallet(fed);
    alice.mint(100);
    expect(alice.balance()).toBe(100);
    expect(fed.reserve).toBe(100);
    for (const n of alice.notes) expect(fed.verifyNote(n)).toBe(true);
    const payment = alice.pay(37);
    expect(payment.reduce((a, n) => a + n.denom, 0)).toBe(37);
    worker.receive(payment);
    expect(worker.balance()).toBe(37);
    expect(alice.balance()).toBe(63);
    expect(() => worker.receive(payment)).toThrow(/already spent/);
    expect(fed.redeem(worker.notes)).toBe(37);
    expect(fed.reserve).toBe(63);
  });

  it('guardians never see the notes they sign', () => {
    const fed = new Federation(3, 2, DENOMS);
    const w = new EcashWallet(fed);
    w.mint(5);
    const seen = new Set(fed.issuanceLog);
    for (const n of w.notes) expect(seen.has(n.sig)).toBe(false);
    expect(fed.issuanceLog.length).toBe(splitAmount(5, DENOMS).length);
  });

  it('works with any t of n guardians and stops below t', () => {
    const fed = new Federation(5, 3, DENOMS);
    const w = new EcashWallet(fed);
    fed.setOnline(1, false);
    fed.setOnline(2, false);
    w.mint(3);
    for (const n of w.notes) expect(fed.verifyNote(n)).toBe(true);
    fed.setOnline(3, false);
    expect(() => w.mint(1)).toThrow(/guardians online/);
  });

  it('rejects a forged note', () => {
    const fed = new Federation(3, 2, DENOMS);
    const w = new EcashWallet(fed);
    w.mint(8);
    const forged = { ...w.notes[0]!, denom: 64 };
    expect(fed.verifyNote(forged)).toBe(false);
  });
});
