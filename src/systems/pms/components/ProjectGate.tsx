import React from 'react';

/**
 * Loading / error screens for pages that need one project.
 * Returns null when the page should render itself (project ready, or the server genuinely said 404,
 * in which case the page keeps showing its own "Project not found").
 */
export function projectGate(res: { state: string; error?: any; retry?: () => void }): React.ReactElement | null {
  if (res.state === 'loading') {
    return <div className="p-8 text-center text-sm text-gray-500">Loading project…</div>;
  }
  if (res.state === 'error') {
    return (
      <div className="p-8 text-center space-y-3">
        <p className="text-sm text-red-600">Could not load the project{res.error?.message ? `: ${res.error.message}` : ''}.</p>
        {res.retry && (
          <button onClick={() => res.retry!()} className="px-3 py-1.5 text-sm rounded-md border border-gray-300 hover:bg-gray-50">
            Try again
          </button>
        )}
      </div>
    );
  }
  return null;
}
