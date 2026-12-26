import React from 'react';

export const DashboardPage = React.lazy(() => import('@/features/asset/dashboard/Dashboard'));

export const AssetListPage = React.lazy(
  () => import('@/features/asset/asset/components/AssetList')
);

export const AssetDetailPage = React.lazy(
  () => import('@/features/asset/asset/components/AssetDetail')
);

export const ProductScanResolverPage = React.lazy(
  () => import('@/features/asset/asset/components/ProductScanResolver')
);

export const PublicAssetDetailPage = React.lazy(
  () => import('@/features/asset/asset/components/PublicAssetDetail')
);

export const EquipmentHubPage = React.lazy(() => import('@/features/asset/equipment/components/EquipmentHub'));

export const EquipmentPage = React.lazy(() => import('@/features/asset/equipment/components/EquipmentPage'));


export const CostTrackingPage = React.lazy(() => import('@/features/asset/cost/components/CostTracking'));

export const FleetCostsPage = React.lazy(() => import('@/features/asset/cost/components/FleetCosts'));

export const WorkLogsPage = React.lazy(() => import('@/features/asset/worklogs/components/WorkLogs'));


export const DieselLedgerPage = React.lazy(() => import('@/features/asset/fleet/components/DieselLedger'));

export const MachineLogbookPage = React.lazy(() => import('@/features/asset/fleet/components/MachineLogbook'));

export const DocumentsRegisterPage = React.lazy(() => import('@/features/asset/documents/pages/DocumentsRegister'));

export const EquipmentDocumentsPage = React.lazy(() => import('@/features/asset/documents/pages/EquipmentDocuments'));
