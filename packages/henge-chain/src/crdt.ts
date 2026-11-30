/**
 * A small RGA-style note (HIP-0014): insert and delete operations merge without a central server.
 * Two replicas that see the same ops end on the same text. Concurrent inserts at one position
 * order by operation id. This is the notes CRDT. It is not a full editor and it does not speak libp2p.
 */
export interface NoteOp {
  id: string;
  /** Id of the character this insert follows. null inserts at the start. Ignored for deletes. */
  after: string | null;
  char: string;
  kind: 'insert' | 'delete';
  /** For a delete, the id of the inserted character to hide. */
  target?: string;
}

export class NoteDoc {
  private ops: NoteOp[] = [];
  private seen = new Set<string>();

  constructor(readonly author: string) {}

  insert(after: string | null, char: string): NoteOp {
    if ([...char].length !== 1) throw new Error('insert one character');
    const op: NoteOp = { id: `${this.author}:${this.ops.length}:${char.codePointAt(0)}`, after, char, kind: 'insert' };
    this.apply(op);
    return op;
  }

  delete(target: string): NoteOp {
    const op: NoteOp = { id: `${this.author}:del:${target}:${this.ops.length}`, after: null, char: '', kind: 'delete', target };
    this.apply(op);
    return op;
  }

  merge(other: NoteDoc): void {
    for (const op of other.ops) this.apply(op);
  }

  text(): string {
    const live = new Map<string, { char: string; after: string | null }>();
    const deleted = new Set<string>();
    for (const op of this.ops) {
      if (op.kind === 'delete' && op.target) deleted.add(op.target);
      if (op.kind === 'insert') live.set(op.id, { char: op.char, after: op.after });
    }
    const children = new Map<string | null, string[]>();
    for (const [id, row] of live) {
      const key = row.after && live.has(row.after) ? row.after : null;
      const list = children.get(key) ?? [];
      list.push(id);
      children.set(key, list);
    }
    for (const list of children.values()) list.sort();
    const out: string[] = [];
    const walk = (parent: string | null) => {
      for (const id of children.get(parent) ?? []) {
        if (!deleted.has(id)) out.push(live.get(id)!.char);
        walk(id);
      }
    };
    walk(null);
    return out.join('');
  }

  private apply(op: NoteOp): void {
    if (this.seen.has(op.id)) return;
    this.seen.add(op.id);
    this.ops.push(op);
  }
}
