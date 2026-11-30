'use client';

import { useState } from 'react';
import { buildOwn } from '@/lib/henge-landing-copy';
import { buildYourOwnSpec, REPO_URL } from '@/lib/build-your-own-spec';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  }
}

/** "Copy the spec. Build your own." plus "View on GitHub". Copies lib/build-your-own-spec.ts. */
export function CopySpecButton() {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  return (
    <div className="hg-build-own">
      <div className="hg-btn-row">
        <button
          type="button"
          className="hg-btn hg-btn-primary hg-btn-lg hg-btn-copy"
          onClick={async () => {
            const ok = await copyText(buildYourOwnSpec);
            setState(ok ? 'copied' : 'failed');
            window.setTimeout(() => setState('idle'), 2000);
          }}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <rect x="5" y="5" width="9" height="9" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M11 3.5V3a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          {state === 'copied' ? buildOwn.copied : state === 'failed' ? buildOwn.failed : buildOwn.label}
        </button>
        <a href={REPO_URL} className="hg-btn hg-btn-ghost hg-btn-lg" target="_blank" rel="noreferrer">
          {buildOwn.github}
        </a>
      </div>
      <p className="hg-note" aria-live="polite">
        {buildOwn.note}
      </p>
    </div>
  );
}
