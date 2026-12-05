// @ts-nocheck
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { parseDesignFile, readSheetNames, matchSheet } from '@/systems/pms/views/execution/UploadDesign';
import { getTodayDate } from '@/systems/pms/utils/helpers';

/** State of a design file upload: file, chosen sheet, parsed rows and work date. */
export function useSheetUpload(ownerName) {
  const [file, setFile] = useState(null);
  const [sheets, setSheets] = useState([]);
  const [picked, setPicked] = useState(null); // null: follow the name match
  const [rows, setRows] = useState([]);
  const [workDate, setWorkDate] = useState(getTodayDate());

  const sheet = picked ?? (sheets.length > 1 ? matchSheet(sheets, ownerName) : sheets[0] || '');

  useEffect(() => {
    setRows([]);
    if (!file || !sheet) return;
    let stale = false;
    parseDesignFile(file, sheet)
      .then(parsed => {
        if (stale) return;
        setRows(parsed);
        if (parsed.length) toast.success(`${parsed.length} rows loaded from ${sheet}`);
        else toast.error('No valid rows found in this sheet');
      })
      .catch(() => !stale && toast.error('Could not read this sheet'));
    return () => { stale = true; };
  }, [file, sheet]);

  const handleFile = async (e) => {
    const next = e.target.files?.[0];
    e.target.value = '';
    if (!next) return;
    try {
      const names = await readSheetNames(next);
      setPicked(null);
      setSheets(names);
      setFile(next);
    } catch {
      toast.error('Could not read file. Please upload a valid Excel/CSV file.');
    }
  };

  const reset = () => {
    setFile(null); setSheets([]); setPicked(null); setRows([]); setWorkDate(getTodayDate());
  };

  return { fileName: file?.name || '', sheets, sheet, setSheet: setPicked, rows, workDate, setWorkDate, handleFile, reset };
}
