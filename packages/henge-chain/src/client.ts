/**
 * A member's signing client: holds keys, tracks the nonce, and builds signed transactions.
 * The Henge client and the Test Swarm both use it.
 */
import { blsPop, signBody, testKeys, vrfProve, type KeyPair } from './crypto';
import type { ShieldedPayload } from './private';
import type { FraudProof, InferenceReceipt, Tx } from './types';

type Body<T> = T extends Tx ? Omit<T, 'from' | 'nonce' | 'sig'> : never;

export class MemberClient {
  nonce = 0;
  constructor(
    readonly id: string,
    readonly keys: KeyPair,
    readonly operator: string = id,
    readonly agent = false,
  ) {}

  static test(id: string, operator = id, agent = false): MemberClient {
    return new MemberClient(id, testKeys(`${operator}/${id}`), operator, agent);
  }

  sign<T extends Tx>(body: Body<T>): T {
    const unsignedTx = { ...body, from: this.id, nonce: this.nonce } as Omit<T, 'sig'>;
    const tx = { ...unsignedTx, sig: signBody(unsignedTx, this.keys.secretKey) } as T;
    this.nonce++;
    return tx;
  }

  join(): Tx {
    return this.sign({ type: 'join', operator: this.operator, pubkey: this.keys.pubkey, blsPubkey: this.keys.blsPubkey, blsPop: blsPop(this.keys), ...(this.agent ? { agent: true } : {}) });
  }
  bond(amount: number): Tx {
    return this.sign({ type: 'bond', amount });
  }
  unbond(amount: number): Tx {
    return this.sign({ type: 'unbond', amount });
  }
  withdraw(): Tx {
    return this.sign({ type: 'withdraw' });
  }
  leave(): Tx {
    return this.sign({ type: 'leave' });
  }
  heartbeat(): Tx {
    return this.sign({ type: 'heartbeat' });
  }
  vrf(epoch: number, epochSeed: string): Tx {
    const { proof, output } = vrfProve(epochSeed, this.keys.secretKey);
    return this.sign({ type: 'vrf', epoch, proof, output });
  }
  job(j: { jobId: string; modelId: string; modelDigest: string; promptHash: string; seed: number; maxTokens: number }): Tx {
    return this.sign({ type: 'job', ...j });
  }
  receipt(receipt: InferenceReceipt): Tx {
    return this.sign({ type: 'receipt', receipt });
  }
  attest(jobId: string, rerunOutputHash: string, agrees: boolean): Tx {
    return this.sign({ type: 'attest', jobId, rerunOutputHash, agrees });
  }
  fraud(proof: FraudProof): Tx {
    return this.sign({ type: 'fraud_proof', proof });
  }
  shielded(payload: ShieldedPayload): Tx {
    return this.sign({ type: 'shielded', payload });
  }
  vote(hip: number, choice: 'yes' | 'no' | 'abstain'): Tx {
    return this.sign({ type: 'hip_vote', hip, choice });
  }
}
