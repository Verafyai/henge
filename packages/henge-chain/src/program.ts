/**
 * The bond program on Solana (HIP-0004), as a mock adapter with the same instructions the real
 * program will have. Test mode only: TEST tokens from a faucet, no real funds, no RPC.
 *
 * The program is the custodian. The local chain is the accounting. The sequencer posts a
 * checkpoint each epoch with the members Merkle root; a member claims what the chain says is
 * withdrawable by proving their leaf against the latest checkpoint. If the sequencer stops
 * anchoring, the escape hatch opens and a member can pull everything in their last proven leaf.
 *
 * Instructions: `initialize`, `deposit`, `post_anchor` (sequencer only), `claim`,
 * `escape_withdraw`, `rotate_sequencer` (governance). A Rust/Anchor program for devnet is planned.
 */
import { leafDigest, type MemberLeaf } from './chain';
import { digest, verifyMerkleProof, type MerkleStep } from './hash';
import type { Anchor, AnchorEntry } from './types';

export interface Deposit {
  ref: string;
  member: string;
  amount: number;
  slot: number;
}

export class MockBondProgram implements Anchor {
  readonly name = 'mock-solana (test mode)';
  slot = 0;
  /** Test-token wallets outside the program. */
  readonly wallets = new Map<string, number>();
  vault = 0;
  readonly deposits: Deposit[] = [];
  private anchors: Array<AnchorEntry & { ref: string; slot: number }> = [];
  /** Already paid out per member, so a leaf can't be claimed twice. */
  readonly claimed = new Map<string, number>();
  readonly escaped = new Set<string>();

  constructor(
    readonly hengeId: string,
    public sequencerAuthority: string,
    /** Slots with no anchor before the escape hatch opens. */
    readonly escapeAfterSlots: number,
  ) {}

  advance(slots = 1): void {
    this.slot += slots;
  }

  /** Test mode only: mint TEST tokens to a wallet. */
  faucet(wallet: string, amount: number): void {
    this.wallets.set(wallet, (this.wallets.get(wallet) ?? 0) + amount);
  }

  deposit(wallet: string, member: string, amount: number): Deposit {
    const bal = this.wallets.get(wallet) ?? 0;
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('bad amount');
    if (bal < amount) throw new Error('insufficient wallet balance');
    this.wallets.set(wallet, bal - amount);
    this.vault += amount;
    const d = { ref: digest({ hengeId: this.hengeId, n: this.deposits.length, member, amount }), member, amount, slot: this.slot };
    this.deposits.push(d);
    return d;
  }

  // Anchor interface: the sequencer posts checkpoints here.
  post(entry: AnchorEntry, signer = this.sequencerAuthority): string {
    if (signer !== this.sequencerAuthority) throw new Error('only the sequencer may post anchors');
    if (entry.hengeId !== this.hengeId) throw new Error('wrong Henge');
    const last = this.anchors.at(-1);
    if (last && entry.height <= last.height) throw new Error('anchor height must increase');
    const ref = `mock-sig-${digest(entry).slice(7, 23)}`;
    this.anchors.push({ ...entry, ref, slot: this.slot });
    return ref;
  }

  list(): Array<AnchorEntry & { ref: string }> {
    return this.anchors.map(({ slot: _slot, ...a }) => a);
  }

  latest(): (AnchorEntry & { ref: string; slot: number }) | undefined {
    return this.anchors.at(-1);
  }

  escapeOpen(): boolean {
    const last = this.latest();
    return !!last && this.slot - last.slot > this.escapeAfterSlots;
  }

  private prove(leaf: MemberLeaf, proof: MerkleStep[]) {
    const last = this.latest();
    if (!last) throw new Error('no anchor yet');
    if (!verifyMerkleProof(leafDigest(leaf), proof, last.membersRoot)) throw new Error('leaf does not verify against the latest anchor');
  }

  private pay(member: string, wallet: string, owed: number): number {
    const already = this.claimed.get(member) ?? 0;
    const pay = Math.max(0, owed - already);
    if (pay === 0) throw new Error('nothing to claim');
    if (pay > this.vault) throw new Error('vault short');
    this.vault -= pay;
    this.claimed.set(member, already + pay);
    this.wallets.set(wallet, (this.wallets.get(wallet) ?? 0) + pay);
    return pay;
  }

  /** Claim what the anchored leaf says is withdrawable. */
  claim(leaf: MemberLeaf, proof: MerkleStep[], wallet: string): number {
    if (this.escaped.has(leaf.id)) throw new Error('already escaped');
    this.prove(leaf, proof);
    return this.pay(leaf.id, wallet, leaf.withdrawable);
  }

  /** Escape hatch: the sequencer stopped anchoring, so pull everything in the last proven leaf. */
  escapeWithdraw(leaf: MemberLeaf, proof: MerkleStep[], wallet: string): number {
    if (!this.escapeOpen()) throw new Error('escape hatch is closed: the sequencer is still anchoring');
    this.prove(leaf, proof);
    const paid = this.pay(leaf.id, wallet, leaf.bonded + leaf.unbonding + leaf.balance + leaf.withdrawable);
    this.escaped.add(leaf.id);
    return paid;
  }

  /** Governance (a Final HIP) moves the sequencer role to a new key. */
  rotateSequencer(newAuthority: string, approvedByHip: number): void {
    if (!Number.isSafeInteger(approvedByHip) || approvedByHip < 1) throw new Error('needs an approving HIP');
    this.sequencerAuthority = newAuthority;
  }
}
