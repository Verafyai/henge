import { defineConfig } from 'vitest/config';

// BLS pairings and full Test Swarm runs are CPU-heavy; leave room when turbo runs every package at once.
export default defineConfig({ test: { testTimeout: 180_000 } });
