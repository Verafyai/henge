/**
 * Single sequencer (HIP-0002, phase 1). The Henge host orders transactions into blocks, signs
 * each header, and at every epoch edge posts a checkpoint (state root, members root, batch digest)
 * to the anchor. With phase 2 on (HIP-0006) it also collects committee BLS votes and attaches a
 * finality certificate.
 *
 * The sequencer can censor or stall, but it can't steal: every block replays, every state root is
 * checkable, any member can post a fraud proof, and the bond program's escape hatch opens if it
 * stops anchoring.
 */
import { applyTx, creditDeposit, epochEdge, initState, leafDigest, leafFields, memberIdsSorted, membersRoot, stateRoot, type MemberLeaf } from './chain';
import { finalize, verifyCert, type Voter } from './committee';
import { signBody, unsigned, verifyBody, type KeyPair } from './crypto';
import { verifyFraudProof, type FraudVerdict } from './fraud';
import { digest, merkleProof, merkleRoot, type MerkleStep } from './hash';
import type { ModelRegistry, PromptStore } from './model';
import type { Deposit, MockBondProgram } from './program';
import type { Block, BlockHeader, ChainEvent, ChainParams, ChainState, Tx } from './types';

export interface SequencerOptions {
  params: ChainParams;
  id: string;
  keys: KeyPair;
  program: MockBondProgram;
  models: ModelRegistry;
  prompts: PromptStore;
}

export class Sequencer {
  readonly state: ChainState;
  readonly blocks: Block[] = [];
  private mempool: Array<{ tx: Tx; verdict?: FraudVerdict }> = [];
  private depositCursor = 0;
  private pendingDeposits: Deposit[] = [];
  private lastAnchorHeight = 0;
  /** Member leaves as of the last anchor. Claims and escapes prove against these. */
  private anchored: { ids: string[]; leaves: MemberLeaf[] } = { ids: [], leaves: [] };
  /** When true, the sequencer stops posting anchors (to test the escape hatch). */
  haltAnchoring = false;

  constructor(readonly opts: SequencerOptions) {
    this.state = initState(opts.params);
  }

  get id(): string {
    return this.opts.id;
  }

  get head(): Block | undefined {
    return this.blocks.at(-1);
  }

  pending(): number {
    return this.mempool.length;
  }

  /** Queue a tx. Fraud proofs are verified (rerun) before they are queued. */
  async submit(tx: Tx): Promise<{ queued: boolean; verdict?: FraudVerdict }> {
    if (tx.type === 'fraud_proof') {
      const verdict = await verifyFraudProof(this.state, tx.proof, { models: this.opts.models, prompts: this.opts.prompts });
      this.mempool.push({ tx, verdict });
      return { queued: true, verdict };
    }
    this.mempool.push({ tx });
    return { queued: true };
  }

  private header(fields: Omit<BlockHeader, 'sig'>): BlockHeader {
    return { ...fields, sig: signBody(fields, this.opts.keys.secretKey) };
  }

  /** Order the mempool into the next block. */
  produceBlock(voters: Voter[] = []): Block {
    const st = this.state;
    const prevHash = this.head?.hash ?? digest({ genesis: st.params.hengeId });
    st.height++;
    const events: ChainEvent[] = [];

    const batch = this.mempool;
    this.mempool = [];
    const txs: Tx[] = [];
    const results: Block['results'] = [];
    const verdicts: Block['verdicts'] = {};
    batch.forEach(({ tx, verdict }, i) => {
      if (verdict) verdicts[i] = verdict;
      const r = applyTx(st, tx, { seed: prevHash, verdicts, index: i });
      txs.push(tx);
      results.push(r.result);
      events.push(...r.events);
    });

    // Credit Solana deposits after the txs, so a deposit made before a member joins lands once they have.
    this.pendingDeposits.push(...this.opts.program.deposits.slice(this.depositCursor));
    this.depositCursor = this.opts.program.deposits.length;
    const deposits: Block['deposits'] = [];
    this.pendingDeposits = this.pendingDeposits.filter((d) => {
      const e = creditDeposit(st, d.member, d.amount, d.ref);
      if (!e) return !st.creditedDeposits[d.ref];
      events.push(e);
      deposits.push({ member: d.member, amount: d.amount, ref: d.ref });
      return false;
    });

    const edge = st.height % st.params.epochBlocks === 0;
    if (edge) events.push(...epochEdge(st, prevHash));

    const header = this.header({
      hengeId: st.params.hengeId,
      height: st.height,
      epoch: st.epoch,
      prevHash,
      txRoot: merkleRoot(txs.map((t) => digest(t))),
      depositRoot: merkleRoot(deposits.map((d) => digest(d))),
      stateRoot: stateRoot(st),
      time: st.height,
      proposer: this.id,
    });
    const block: Block = { header, hash: digest(header), txs, deposits, verdicts, results, events };

    if (st.params.phase === 2 && st.committee.length) {
      const cert = finalize(st, block.hash, st.height, voters);
      if (cert) {
        block.cert = cert;
        const v = verifyCert(st, cert);
        events.push({ type: 'finalized', height: st.height, rounds: cert.rounds, signers: cert.signers.length, stakeBps: v.stakeBps });
      }
    }

    if (edge && !this.haltAnchoring) {
      const since = this.blocks.filter((b) => b.header.height > this.lastAnchorHeight).map((b) => b.hash);
      since.push(block.hash);
      const entry = {
        hengeId: st.params.hengeId,
        epoch: st.epoch,
        height: st.height,
        blockHash: block.hash,
        stateRoot: header.stateRoot,
        membersRoot: membersRoot(st),
        batchDigest: digest(since),
        blockCount: since.length,
      };
      const ref = this.opts.program.post(entry, this.id);
      this.lastAnchorHeight = st.height;
      const ids = memberIdsSorted(st);
      this.anchored = { ids, leaves: ids.map((id) => leafFields(st.members[id]!)) };
      events.push({ type: 'anchored', epoch: st.epoch, height: st.height, stateRoot: header.stateRoot, anchorRef: ref });
    }
    this.opts.program.advance(1);
    this.blocks.push(block);
    return block;
  }

  /** Leaf and Merkle proof for a member against the last anchored members root (for claims and escapes). */
  proofFor(memberId: string): { leaf: MemberLeaf; proof: MerkleStep[] } {
    const i = this.anchored.ids.indexOf(memberId);
    if (i < 0) throw new Error('member not in the last anchor');
    const leaves = this.anchored.leaves.map((l) => leafDigest(l));
    return { leaf: this.anchored.leaves[i]!, proof: merkleProof(leaves, i) };
  }

  /** Test only: sign a second, different header at the current height. This is the double-sign cheat. */
  equivocate(): BlockHeader {
    const h = this.head;
    if (!h) throw new Error('no block yet');
    return this.header({ ...unsigned(h.header), txRoot: digest({ forged: h.header.txRoot }) });
  }
}

/**
 * Replay blocks from genesis and check every header: signature, parent link, tx root, deposit root
 * and state root. This is what a light-but-honest member runs to watch the sequencer.
 */
export function replay(params: ChainParams, blocks: Block[], sequencerPubkey: string): { ok: true; state: ChainState } | { ok: false; height: number; reason: string } {
  const st = initState(params);
  let prev = digest({ genesis: params.hengeId });
  for (const b of blocks) {
    const h = b.header;
    if (!verifyBody(unsigned(h), h.sig, sequencerPubkey)) return { ok: false, height: h.height, reason: 'bad header signature' };
    if (h.prevHash !== prev) return { ok: false, height: h.height, reason: 'broken parent link' };
    if (digest(h) !== b.hash) return { ok: false, height: h.height, reason: 'bad block hash' };
    if (merkleRoot(b.txs.map((t) => digest(t))) !== h.txRoot) return { ok: false, height: h.height, reason: 'bad tx root' };
    if (merkleRoot(b.deposits.map((d) => digest(d))) !== h.depositRoot) return { ok: false, height: h.height, reason: 'bad deposit root' };
    st.height++;
    b.txs.forEach((tx, i) => {
      applyTx(st, tx, { seed: prev, verdicts: b.verdicts, index: i });
    });
    for (const d of b.deposits) creditDeposit(st, d.member, d.amount, d.ref);
    if (st.height % params.epochBlocks === 0) epochEdge(st, prev);
    if (stateRoot(st) !== h.stateRoot) return { ok: false, height: h.height, reason: 'state root mismatch' };
    prev = b.hash;
  }
  return { ok: true, state: st };
}
