import type { AxiosInstance } from 'axios';

/** Tells the backend which screen a change was made from (shown in Activity Logs). */

// For saves sent in the background: the user may have moved to another page by then.
const pageOfData = new WeakMap<object, string>();

export function rememberPage(data: unknown, page: string) {
  if (data && typeof data === 'object') pageOfData.set(data, page);
}

export function attachActivityPage(client: AxiosInstance) {
  client.interceptors.request.use((config) => {
    if ((config.method || 'get').toLowerCase() !== 'get') {
      const data: any = config.data;
      // updates send the record as { data: record }
      const remembered = data && typeof data === 'object' ? pageOfData.get(data) || pageOfData.get(data.data) : undefined;
      config.headers.set('X-Page', remembered || window.location.pathname);
    }
    return config;
  });
}
