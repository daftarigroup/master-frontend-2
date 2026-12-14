// Mirror of the backend's lib/rmBill.ts: the full browser bill lives in calculations.__bill
export const unwrapBill = (row: any): any | null => {
  const b = row?.calculations && typeof row.calculations === 'object' ? row.calculations.__bill : null;
  return b ? { ...b, serverId: String(row.id) } : null;
};
