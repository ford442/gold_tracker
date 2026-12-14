import { create } from 'zustand';

/**
 * Upstreams that actually answered this session — drives footer attribution so
 * the page never credits a source it did not fetch from. Session-only (not persisted).
 */
interface DataSourcesState {
  /** Live news outlets seen in a successful (non-mock) fetch-news response. */
  newsSources: string[];
  setNewsSources: (sources: string[]) => void;
}

export const useDataSourcesStore = create<DataSourcesState>()((set) => ({
  newsSources: [],
  setNewsSources: (sources) =>
    set((s) => ({ newsSources: Array.from(new Set([...s.newsSources, ...sources])).sort() })),
}));
