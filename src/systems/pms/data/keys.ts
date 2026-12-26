// One place for every PMS query key, so a save can invalidate exactly what it changed.
export const pmsKeys = {
  all: ['pms'] as const,
  projects: () => ['pms', 'projects'] as const,
  project: (idOrSerial: string) => ['pms', 'project', idOrSerial] as const,
  minors: (projectNo: string) => ['pms', 'minors', projectNo] as const,
  minor: (id: string) => ['pms', 'minor', id] as const,
  design: (ownerNo: string) => ['pms', 'design', ownerNo] as const,
  dashboard: (projectNo: string) => ['pms', 'dashboard', projectNo] as const,
};
