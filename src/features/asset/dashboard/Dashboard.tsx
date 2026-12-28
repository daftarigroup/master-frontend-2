import { useAuth } from '@/context/AuthContext';
import { useProject } from '@/context/ProjectContext';
import AssetDashboard from '@/features/asset/asset/components/AssetDashboard';
import { DocumentAlertsCard } from '@/features/asset/documents/components/DocumentAlertsCard';
import { FleetSnapshotCard } from '@/features/asset/equipment/components/FleetSnapshotCard';
import { FleetAlertsCard } from '@/features/asset/fleet/components/FleetAlertsCard';
import MaintenanceOverview from '@/features/maintenancepro/dashboard/components/main_maintenancepro_dashboard';
import { toFirmParam } from '@/features/maintenancepro/shared/lib/common';
import { hasPageAccess } from '@/lib/permissions';

/** The one Assets & Maintenance dashboard: what needs attention first, then the fleet, then the asset register. */
export default function Dashboard() {
  const { user } = useAuth();
  const { selectedProject } = useProject();
  const assets = hasPageAccess(user, 'asset_dashboard', 'VIEW', 'assetDash');
  const maintenance = hasPageAccess(user, 'maint_dash', 'VIEW', 'maintDash');

  return (
    <div className="space-y-4 p-1">
      <h1 className="text-xl font-bold">Dashboard</h1>
      {maintenance && <MaintenanceOverview />}
      {assets && <FleetSnapshotCard firmId={toFirmParam(selectedProject)} />}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <FleetAlertsCard />
        <DocumentAlertsCard />
      </div>
      {assets && <AssetDashboard />}
    </div>
  );
}
