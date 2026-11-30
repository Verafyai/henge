# Models, API keys and contributing credits

Status: draft spec, v0.1 (Nov 30, 2026). Extends `docs/SWARM-EXPLORER-SPEC.md` sections 5 and 9. Where this file and that spec disagree, that spec wins until this one is accepted.

## 1. What a member can bring

A member contributes horsepower to a Henge in one of three ways, per node:

| Mode | What runs | Who pays |
|---|---|---|
| Local | A downloaded open-weights model on the member's own GPU or CPU | The member, in electricity |
| API key (BYO) | A remote model through the member's own provider key (OpenRouter, Anthropic, OpenAI, xAI, any OpenAI-compatible endpoint) | The member, billed by their provider |
| Hybrid | Local first, remote for tasks the local model cannot fit or fails | Both, under one spend cap |

Plus a fourth way that is not compute: **donating credits** to a Henge's pool (section 6).

## 2. Local models

### 2.1 Runtimes
- **Ollama adapter** and **llama.cpp adapter** first. Detect an existing install read-only. Never replace or upgrade a user's runtime without asking.
- Later: vLLM (Linux with large GPUs), MLX (Apple Silicon), LM Studio (as an OpenAI-compatible endpoint).
- The client talks to every runtime through one local proxy on a loopback port. Harnesses call the proxy. They never see runtime ports or keys.

### 2.2 Model catalog and download
- Catalog entries: source (Ollama library or Hugging Face repo), file, quantization, context length, license, content hash, size, accepted Henges.
- Download is resumable, verified by SHA-256 against the catalog, and stored under a disk budget the member sets.
- Fit check before download: "Runs well", "Runs slowly", "Will not fit", computed from detected VRAM, RAM and quantization. After download, a short local benchmark replaces the estimate with a measured tokens-per-second figure. Never show an unmeasured speed as a fact.
- License gate: the client shows the model license and requires acceptance for licenses that need it. Henges can restrict allowed licenses with a Rune.

### 2.3 A Henge's model policy
Declared in the `.henge` file under `participation.models`:
```yaml
models:
  policy: allowlist              # allowlist | any_open | any
  local_models: [qwen2.5-coder:14b-q4_K_M, llama3.3:70b-q4_K_M]
  byo_api_key: true
  allowed_providers: [openrouter, anthropic, openai, xai]
  diversity: { max_share_per_model: 0.4 }   # no single model does more than 40% of tasks (example value)
```

## 3. BYO API keys

### 3.1 Rules
1. Keys are entered only in the desktop client, never on the web.
2. Keys are stored in the OS keychain (`@napi-rs/keyring`: macOS Keychain, Windows Credential Manager, libsecret on Linux). If secure storage is unavailable, API mode is disabled. There is no plaintext fallback.
3. Keys never leave the device. Not to Henge web, not to a coordinator, not to other members, not to a harness, not in logs or telemetry or crash reports.
4. Requests to the provider go directly from the member's machine through the local proxy, which injects the key at send time.
5. A key test uses the smallest supported request and tells the member it may cost money.

### 3.2 Sync across a member's own devices (optional, later)
If a member wants the same key on two of their own machines, the client encrypts it end to end: X25519 key agreement between the member's own device keys, XChaCha20-Poly1305 for the payload, relayed as an opaque blob. The relay never holds a decryption key. Off by default.

### 3.3 Spend controls
- Global daily cap, monthly cap and per-task cap per node. Per-Henge caps on top. Hard stop is the default: when a cap is hit, queued API work is cancelled, not delayed.
- Every remote call is metered locally: provider, model, input and output tokens, provider-reported cost when available, estimated cost when not (labeled "estimate").
- Lowering a cap takes effect on the next call.

## 4. Metering contributions

The node writes a signed usage receipt for each task:

```json
{
  "task_id": "t_123",
  "henge": "example-org/resolved-forecasts",
  "node": "<node key>",
  "mode": "local | api | hybrid",
  "model": "qwen2.5-coder:14b-q4_K_M",
  "tokens_in": 0, "tokens_out": 0,
  "wall_ms": 0,
  "cost": { "amount": null, "currency": "USD", "source": "provider | estimate | none" },
  "result_hash": "sha256-...",
  "sig": "<ed25519>"
}
```

Receipts feed the Factory ("compute by project or deliverable") and contribution records. Receipts are claims, not proof: credit is awarded only after the task's result passes verification (Swarm Explorer spec section 8).

## 5. Credits earned

- Credits are earned for verified accepted work in funded pools, as defined in the Swarm Explorer and communities specs. Volunteer Henges award impact and contribution records only.
- Credits are not a token. No member-to-member transfers. No cash-out of earned credits.
- Members who pay their own provider bills are not reimbursed in dollars by default. A Henge can choose, by vote, to weight API-backed contributions higher in its payout rules (see `HENGE-FILE.md`, `payouts`).

## 6. Contributing credits to a Henge

Members can donate earned credits to a Henge's pool or Treasury. This is the one allowed outbound flow (Swarm Explorer spec 1.3: "Donations to swarm pools are allowed").

- A donation is a ledger entry `donation` from the member's account to the Henge's Treasury account, with an optional earmark (a sub-project, a bounty or a deliverable).
- Donations are final. They are not transfers to another member and cannot be routed to one.
- The Treasury's spend rules (Treasury Glyph Runes, Constitution clauses) decide how donated credits are used.
- Publishers can fund pools with purchased credits under the existing pool rules. Members cannot buy credits to donate in the first release.

## 7. Contributing idle compute

- "Your node: worker, when idle" (Factory mockup) means the node joins the Henge's idle pool when the machine is idle, inside the member's caps and schedule.
- Idle detection: no user input for N minutes, on AC power, GPU utilization below a threshold, all configurable.
- The member can pin their node to one sub-project or leave it in the pool for the scheduler (see `SWARM-CONTROL.md`).

## 8. Data model

| Table | Where | Columns |
|---|---|---|
| `compute_sources` | client | `id`, `kind` (ollama, llamacpp, provider), `provider`, `endpoint`, `keychain_ref`, `status` |
| `local_models` | client | `id`, `source`, `file`, `sha256`, `quant`, `ctx`, `license`, `size`, `measured_tps` |
| `spend_caps` | client | `scope` (global, henge), `henge_id`, `daily`, `monthly`, `per_task`, `hard_stop` |
| `usage_receipts` | client + server | as in section 4, without any key material |
| `ledger_entries` | server | existing ledger, plus kind `donation` with `earmark` |

## 9. Milestones

| Milestone | Scope |
|---|---|
| MK1 | Ollama and llama.cpp adapters, local proxy, catalog, verified download, fit check. |
| MK2 | BYO keys in OS keychain, provider adapters, spend caps, usage receipts. |
| MK3 | Hybrid routing, measured benchmarks per model per machine, Henge model policies enforced. |
| MK4 | Credit donations with earmarks, idle-pool participation, optional encrypted key sync. |

## 10. Open questions

1. Provider terms: some providers restrict using keys on behalf of third parties. Each provider needs a terms review before API mode ships for it.
2. Should a Henge be able to require local-only to keep data off third-party APIs? Proposed: yes, via `models.policy`.
3. How to price API-backed work fairly against local work without a dollar reimbursement path?
