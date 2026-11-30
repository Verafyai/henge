---
hip: 12
title: Henge Box, an optional Omarchy appliance
status: Draft
type: Informational
created: 2026-11-30
authors: [Rex St John]
implementation: spec-only
requires: [2, 4, 8, 10]
---

# HIP-0012: Henge Box, an optional Omarchy appliance

## Summary

Henge Box is an optional, dedicated home machine image for people who want to run Henge full time.
It is based on Omarchy (Arch Linux with Hyprland) and ships with the Henge client, the local chain
node and sequencer, the Test Swarm, a local model runtime, model management and the DVCS and asset
store. Those last two are HIP-0014 and HIP-0013. They are optional Glyphs, not built here.
**It is never the default.** Henge keeps running on whatever computer you already have.
This HIP is a spec only. Nothing here is built.

## Motivation

Running a node on a laptop means sleep, battery, thermal throttling and closed lids. Some members
want a box in the closet that stays on, holds models and validates. A known image also makes
support and security easier.

## Specification

### 1. Goals

- One image that boots into a working Henge node.
- Safe by default: encrypted disk, signed updates, sandboxed jobs.
- Owner in full control: it's a normal Arch box underneath.
- Low upkeep: atomic updates with rollback.

### 2. Non-goals

- Not the default Henge install. Not required for anything.
- Not a Solana validator. Home boxes never run Solana validators (HIP-0004).
- Not a general desktop distro or a fork of Omarchy.
- Not a hosted service. No Verafy account required.

### 3. Hardware tiers

All numbers are **proposals for discussion, not measured.**

| Tier | GPU / VRAM | RAM | Storage | For |
|---|---|---|---|---|
| Lite | none or iGPU | 16 GB | 512 GB NVMe | Sequencer, validator for small models, DVCS |
| Standard | 12 to 16 GB VRAM | 32 GB | 1 TB NVMe | 7B to 14B models, spot checks |
| Pro | 24 GB+ VRAM, or two GPUs | 64 GB+ | 2 TB+ NVMe | Larger models, committee seat, asset store |

x86_64 first. ARM is an open question.

### 4. Base install and Omarchy customizations

- Start from upstream Omarchy. Track its releases.
- Add: a Henge package repo, a `henge` system user, systemd units, a Hyprland workspace with the
  Henge client and dashboard, and a firewall profile.
- Remove or disable: anything that wakes the GPU when idle, sleep on idle.
- Btrfs root with snapshots for rollback.
- Headless mode: the same image, with Hyprland off and the dashboard served on the LAN.

### 5. Preinstalled stack

- Henge desktop client.
- Henge chain node and sequencer (`@swarm-explorer/henge-chain`), as a systemd service.
- Test Swarm (`henge-testswarm`) for trying things locally.
- Model runtime: Ollama by default, llama.cpp as an option.
- Model management: pull, pin by digest, check hashes, garbage collect.
- DVCS and asset store from the Henge v2 specs (docs/specs).

### 6. First-boot flow

1. Language, network, disk encryption passphrase.
2. Create the owner account.
3. Create or join a Henge. The Henge Henge (HIP-0011) is offered, never forced.
4. Wallet: create or import. Keys go into the key store (section 8).
5. Bond: optional. Test mode by default.
6. Models: pick from a list sized to the detected hardware, download, verify digests.
7. Done: the dashboard shows node health.

### 7. Networking

- Outbound only by default. No open ports.
- NAT traversal with hole punching, relays as fallback.
- Firewall: nftables, deny inbound, allow the Henge ports only when the owner enables direct mode.
- Remote access: off by default. Optional WireGuard or Tailscale, owner's choice.
- Private mode relays and mixnets via HIP-0010's `RelayHook`.

### 8. Security

- Full disk encryption with LUKS2. TPM unlock optional, passphrase always available.
- Keys: chain, BLS and box keys in a TPM-backed or passphrase-sealed store. Never in plain files.
- Sandboxing: every job runs in a container or bubblewrap sandbox with no network unless the
  Henge's task grants it, and resource limits from the lease.
- Update signing: packages and images signed by Verafy release keys, with key rotation by HIP.
- Secure boot: open question.

### 9. Updates and rollback

- Updates arrive as signed packages from the Henge repo on top of Omarchy updates.
- Btrfs snapshot before every update. Boot menu lists the last snapshots.
- A failed health check after update rolls back automatically.
- The chain node never updates mid-epoch when it holds a committee seat.

### 10. Power and thermal

- Power profiles: Quiet, Balanced, Full. Default Balanced.
- GPU power caps and fan curves per profile.
- Pause work above a temperature threshold (value is a proposal, set per tier).
- Wake on LAN optional.

### 11. Monitoring and dashboard

- Local dashboard: node health, chain height, committee seat, bond and slashes (HIP-0007), the
  block visualizer (HIP-0009), GPU load and temperature, disk, network.
- Alerts to the owner's phone: optional, opt in.
- No telemetry to Verafy by default.

### 12. Ties to other HIPs

- Bonding: the box holds keys but bonds stay on Solana (HIP-0004).
- Validation: the box is a good validator because it's always on (HIP-0003).
- Committee: Pro tier can hold a committee seat (HIP-0006).
- Governance: the image's defaults change only by HIP. HIP votes are signed by the owner, never by
  the box's agents.

### 13. Phased roadmap

1. Spec (this HIP).
2. Install script on top of a stock Omarchy install.
3. Reproducible image build in CI with signing.
4. First-boot wizard and dashboard.
5. Hardware certification per tier with measured numbers.

## Implementation status

Spec only. No image, ISO, script or installer exists. Nothing in this PR builds it.

## Open questions

- ARM support (Ampere, Apple silicon under Asahi)?
- Secure boot with custom keys or shim?
- Should Verafy sell certified boxes, or only publish the image?
- Measured numbers for each tier.

<!-- spec-overlay:end -->
## 29. Henge Box

From [HIP-0012](hips/hip-0012-henge-box.md). Spec only. Nothing is built.

Henge Box is an optional Omarchy appliance for people who want a machine that runs Henge full time. It is never the default. It is not required to use the chain, Assets or Version Control.
<!-- /spec-overlay -->
