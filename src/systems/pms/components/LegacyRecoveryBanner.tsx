// @ts-nocheck
import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { hasLegacyData, planRecovery, runRecovery, clearLegacyData } from '../utils/legacyRecovery';
import { downloadLegacyBackup } from '../utils/legacyData';

/** Shown only on a browser that still holds data from the old local-storage design. */
export default function LegacyRecoveryBanner() {
  const [plans, setPlans] = useState<any[] | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => { if (hasLegacyData()) { try { setPlans(planRecovery()); } catch { setPlans([]); } } }, []);
  if (hidden || plans === null) return null;
  if (!finished && plans.length === 0) return null; // nothing the server is missing

  const missing = plans.reduce((n, p) => n + p.missing, 0);
  const start = async () => {
    setBusy(true);
    try {
      const { result, complete } = await runRecovery(plans, (label, done, total) => setStatus(`${label}: ${done}/${total}`));
      setStatus(result.map(r => `${r.label} ${r.uploaded}/${r.total}`).join(' · '));
      setFinished(complete);
      if (!complete) setStatus(s => `${s} — some items failed; you can try again`);
    } finally { setBusy(false); }
  };

  return (
    <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      {!finished ? (
        <>
          <p className="font-semibold">{missing} record(s) on this computer are not saved on the server.</p>
          <p className="mt-1">{plans.map(p => `${p.label}: ${p.missing}`).join(' · ')}</p>
          <p className="mt-1 text-xs">Download a backup first, then upload. Nothing on this computer is deleted.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={downloadLegacyBackup}>1. Download backup</Button>
            <Button size="sm" disabled={busy} onClick={start}>{busy ? 'Uploading…' : '2. Upload to server'}</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setHidden(true)}>Not now</Button>
          </div>
        </>
      ) : (
        <>
          <p className="font-semibold">All records from this computer are now on the server.</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="outline" onClick={() => { if (window.confirm('Delete the old copies on this computer? You downloaded a backup first, right?')) { clearLegacyData(); setHidden(true); } }}>Delete old copies</Button>
            <Button size="sm" variant="ghost" onClick={() => setHidden(true)}>Keep them</Button>
          </div>
        </>
      )}
      {status && <p className="mt-2 text-xs">{status}</p>}
    </div>
  );
}
