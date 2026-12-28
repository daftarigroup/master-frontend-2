import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import ViewOnlyGuard from '@/app/guards/ViewOnlyGuard';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/context/AuthContext';
import { hasPageAccess } from '@/lib/permissions';
import { AddMenu } from './AddMenu';

const EquipmentMaster = lazy(() => import('./EquipmentMaster'));
const EquipmentOnboarding = lazy(() => import('@/features/asset/onboarding/components/EquipmentOnboarding'));

/** /asset/equipment: the equipment list, with equipment waiting to be onboarded beside it. */
export default function EquipmentHub() {
  const { user } = useAuth();
  const [search, setSearch] = useSearchParams();
  const canList = (mode: 'VIEW' | 'EDIT') => hasPageAccess(user, 'asset_equipment', mode, 'assetEquipment');
  const canOnboard = (mode: 'VIEW' | 'EDIT') => hasPageAccess(user, 'asset_onboarding', mode, 'assetOnboarding');
  const onboarding = canOnboard('VIEW') && (search.get('section') === 'onboarding' || !canList('VIEW'));

  return (
    <div className="space-y-3">
      {canList('VIEW') && canOnboard('VIEW') && (
        <Tabs value={onboarding ? 'onboarding' : 'list'} onValueChange={(v) => setSearch(v === 'onboarding' ? { section: v } : {}, { replace: true })}>
          <TabsList>
            <TabsTrigger value="list">Equipment</TabsTrigger>
            <TabsTrigger value="onboarding">Pending onboarding</TabsTrigger>
          </TabsList>
        </Tabs>
      )}
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        {onboarding ? (
          <ViewOnlyGuard locked={!canOnboard('EDIT')}><EquipmentOnboarding /></ViewOnlyGuard>
        ) : canList('VIEW') ? (
          <ViewOnlyGuard locked={!canList('EDIT')}><EquipmentMaster /></ViewOnlyGuard>
        ) : (
          <div className="flex justify-end"><AddMenu /></div>
        )}
      </Suspense>
    </div>
  );
}
