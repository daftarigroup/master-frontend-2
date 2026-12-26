// @ts-nocheck
import { getActiveProject } from '../utils/activeProject';
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { pmsApi } from '../services/pmsApiClient';
import type { PMSProject } from '../types/pms.types';

export interface PMSContextType {
  projects: PMSProject[];
  selectedProject: PMSProject | null;
  selectedProjectId: string | null;
  selectedProjectSerial: string | null;
  isProjectSelected: boolean;
  loadingProjects: boolean;
  selectProject: (project: PMSProject | null) => void;
  selectProjectById: (idOrSerial: string) => void;
  clearProject: () => void;
  refreshProjects: () => Promise<void>;
  filterRecordsByProject: <T>(
    records: T[],
    accessors?: { serialNo?: (r: T) => any; id?: (r: T) => any }
  ) => T[];
}

const STORAGE_PROJECT_KEY = 'pms_selected_project';

// localStorage can be full (old browser cache) or blocked: that must never crash a render. Keeps a slim copy.
const persistSelected = (project: any) => {
  try {
    localStorage.setItem(STORAGE_PROJECT_KEY, JSON.stringify(project));
  } catch {
    try {
      const { id, serial_no, serialNo, project_name, projectName } = project || {};
      localStorage.setItem(STORAGE_PROJECT_KEY, JSON.stringify({ id, serial_no, serialNo, project_name, projectName }));
    } catch { /* ignore: the in-memory selection still works */ }
  }
};

const PMSContext = createContext<PMSContextType | undefined>(undefined);

export const PMSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [projects, setProjects] = useState<PMSProject[]>([]);
  const [loadingProjects, setLoadingProjects] = useState<boolean>(true);

  // Restore selected project from localStorage
  const [selectedProject, setSelectedProjectState] = useState<PMSProject | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_PROJECT_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch {
      // ignore
    }
    return null;
  });

  // Keep the header in step with the sidebar's active project (set from the All Projects page)
  useEffect(() => {
    const sync = () => {
      const a: any = getActiveProject();
      setSelectedProjectState(a ? { ...a, serial_no: a.serial_no || a.serialNo, project_name: a.project_name || a.projectName } : null);
    };
    window.addEventListener('pms-active-project-change', sync);
    return () => window.removeEventListener('pms-active-project-change', sync);
  }, []);

  const refreshProjects = useCallback(async () => {
    setLoadingProjects(true);
    try {
      const res: any = await pmsApi.listProjects({ light: 1 });
      const list = res?.data || res || [];
      setProjects(list);

      // If a project was selected, sync it with fresh data from server
      setSelectedProjectState((prev) => {
        if (!prev) return null;
        const matched = list.find((p: PMSProject) => p.id === prev.id || p.serial_no === prev.serial_no);
        if (matched) {
          // the sidebar reads the same saved record by its camelCase names, so keep both spellings
          const fresh: any = { ...matched, serialNo: (matched as any).serial_no, projectName: (matched as any).project_name };
          persistSelected(fresh);
          return fresh;
        }
        return prev;
      });
    } catch (err) {
      console.error('PMS: Failed to fetch projects list', err);
    } finally {
      setLoadingProjects(false);
    }
  }, []);

  useEffect(() => {
    refreshProjects();
  }, [refreshProjects, user?.username]);

  const selectProject = useCallback((project: PMSProject | null) => {
    setSelectedProjectState(project);
    try {
      if (project) {
        persistSelected(project);
      } else {
        localStorage.removeItem(STORAGE_PROJECT_KEY);
      }
    } catch {
      // ignore
    }
  }, []);

  const selectProjectById = useCallback(
    (idOrSerial: string) => {
      const match = projects.find((p) => p.id === idOrSerial || p.serial_no === idOrSerial);
      if (match) {
        selectProject(match);
      }
    },
    [projects, selectProject]
  );

  const clearProject = useCallback(() => {
    selectProject(null);
  }, [selectProject]);

  const selectedProjectId = selectedProject ? selectedProject.id : null;
  const selectedProjectSerial = selectedProject ? selectedProject.serial_no : null;
  const isProjectSelected = Boolean(selectedProject);

  const filterRecordsByProject = useCallback(
    <T,>(records: T[], accessors?: { serialNo?: (r: T) => any; id?: (r: T) => any }): T[] => {
      if (!selectedProject || !Array.isArray(records)) return records;

      return records.filter((r: any) => {
        const itemSerial = accessors?.serialNo
          ? accessors.serialNo(r)
          : r.project_no || r.projectNo || r.serialNo || r.serial_no;
        const itemId = accessors?.id ? accessors.id(r) : r.project_id || r.projectId;

        if (itemSerial && itemSerial === selectedProject.serial_no) return true;
        if (itemId && String(itemId) === String(selectedProject.id)) return true;
        return false;
      });
    },
    [selectedProject]
  );

  const value = useMemo(
    () => ({
      projects,
      selectedProject,
      selectedProjectId,
      selectedProjectSerial,
      isProjectSelected,
      loadingProjects,
      selectProject,
      selectProjectById,
      clearProject,
      refreshProjects,
      filterRecordsByProject,
    }),
    [
      projects,
      selectedProject,
      selectedProjectId,
      selectedProjectSerial,
      isProjectSelected,
      loadingProjects,
      selectProject,
      selectProjectById,
      clearProject,
      refreshProjects,
      filterRecordsByProject,
    ]
  );

  return <PMSContext.Provider value={value}>{children}</PMSContext.Provider>;
};

export const usePMS = (): PMSContextType => {
  const context = useContext(PMSContext);
  if (!context) {
    throw new Error('usePMS must be used within a PMSProvider');
  }
  return context;
};
