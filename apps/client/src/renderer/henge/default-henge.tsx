import { HENGE_HENGE, shouldOfferDefaultHenge, type DefaultHengePrefs } from '@swarm-explorer/henge-chain';
import { useState } from 'react';
import type { LocalHenge } from '../../shared/henge';

const KEY = 'henge.defaultHenge';

function read(): DefaultHengePrefs {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as DefaultHengePrefs;
  } catch {
    return {};
  }
}

/**
 * First-run prompt for the Henge Henge (HIP-0011). On by default: shown until the user joins,
 * dismisses or leaves. Joining inside the desktop client waits on .henge 1.2 support in the
 * client's resolver (planned, HIP-0011 section 10), so for now Join opens the Henge Henge in the
 * browser and the pinned repo.
 */
export function DefaultHengePrompt({ henges }: { henges: LocalHenge[] }) {
  const [prefs, setPrefs] = useState<DefaultHengePrefs>(read);
  const joined = henges.map((h) => h.henge.id);
  if (!shouldOfferDefaultHenge(joined, prefs)) return null;
  const dismiss = () => {
    const next = { ...prefs, dismissed: true };
    localStorage.setItem(KEY, JSON.stringify(next));
    setPrefs(next);
  };
  return (
    <section className="hg-card" aria-label="Default Henge" style={{ padding: 16, display: 'flex', gap: 16, alignItems: 'center', justifyContent: 'space-between', borderColor: '#5a1a22', background: '#2a0f13', marginTop: 18 }}>
      <div>
        <div className="hg-kicker">Default Henge</div>
        <div style={{ fontWeight: 700, fontSize: 17, marginTop: 4 }}>Join the {HENGE_HENGE.name}</div>
        <p className="hg-muted" style={{ marginTop: 4, maxWidth: 520 }}>
          {HENGE_HENGE.summary} You can leave any time.
        </p>
      </div>
      <div style={{ display: 'flex', gap: 10, flex: 'none' }}>
        <button type="button" className="hg-btn primary" onClick={() => void window.swarm.openExternal('https://henge.verafy.ai/chain')}>
          Join Henge Henge
        </button>
        <button type="button" className="hg-btn ghost" onClick={dismiss}>
          Not now
        </button>
      </div>
    </section>
  );
}
