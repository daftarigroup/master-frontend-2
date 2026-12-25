// @ts-nocheck
import React, { useEffect, useState } from 'react';
import { CloudUpload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { hasLegacyData, planRecovery, runRecovery, clearLegacyData } from '../utils/legacyRecovery';
import { downloadLegacyBackup } from '../utils/legacyData';

/** Shown only on a browser that still holds data from the old local-storage design. */
export default function LegacyRecoveryBanner() {
  const [plans, setPlans] = useState<any[] | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);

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
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 shadow-md hover:bg-amber-100"
      >
        <CloudUpload className="h-4 w-4" />
        {finished ? 'Upload complete' : busy ? 'Uploading…' : `${missing} unsaved record(s)`}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{finished ? 'Upload complete' : `${missing} record(s) not saved on the server`}</DialogTitle>
            <DialogDescription>
              {finished
                ? 'All records from this computer are now on the server.'
                : 'These records exist only on this computer. Download a backup first, then upload. Nothing on this computer is deleted.'}
            </DialogDescription>
          </DialogHeader>

          {!finished && (
            <ul className="divide-y rounded-md border text-sm">
              {plans.filter(p => p.missing > 0).map(p => (
                <li key={p.label} className="flex justify-between px-3 py-2">
                  <span>{p.label}</span>
                  <span className="font-semibold">{p.missing}</span>
                </li>
              ))}
            </ul>
          )}
          {status && <p className="text-xs text-muted-foreground">{status}</p>}

          <DialogFooter>
            {!finished ? (
              <>
                <Button size="sm" variant="outline" disabled={busy} onClick={downloadLegacyBackup}>1. Download backup</Button>
                <Button size="sm" disabled={busy} onClick={start}>{busy ? 'Uploading…' : '2. Upload to server'}</Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="ghost" onClick={() => setHidden(true)}>Keep old copies</Button>
                <Button size="sm" variant="outline" onClick={() => { if (window.confirm('Delete the old copies on this computer? You downloaded a backup first, right?')) { clearLegacyData(); setHidden(true); } }}>Delete old copies</Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
