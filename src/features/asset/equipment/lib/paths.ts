import type { EquipmentItem } from '../types';

/** Where "View details" goes: the equipment page, keyed by machine id. */
export const detailPath = (m: Pick<EquipmentItem, 'id'>) => `/asset/equipment/${m.id}`;
