import React from 'react';
import { pdf } from '@react-pdf/renderer';
import { toast } from 'sonner';
import BillPdf, { type BillPdfProps } from './BillPdf';

// Renders into a tab the caller has already opened (opening it after the await would be blocked as a pop-up)
export function openSubContractorBill(win: Window, props: BillPdfProps) {
  win.document.write('<p style="font-family:sans-serif;padding:32px">Preparing the bill…</p>');
  pdf(<BillPdf {...props} />)
    .toBlob()
    .then((blob) => { win.location.href = URL.createObjectURL(blob); })
    .catch((e: any) => { win.close(); toast.error(e?.message || 'Could not build the PDF'); });
}
