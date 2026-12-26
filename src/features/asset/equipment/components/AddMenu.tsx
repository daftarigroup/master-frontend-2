import { Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAuth } from '@/context/AuthContext';
import { hasPageAccess } from '@/lib/permissions';

/** The one way to add something: a machine, another asset, or a machine bought through a PMS purchase order. */
export function AddMenu({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const options = [
    { label: 'Machine or vehicle', to: '/maintenance/machines/new', show: hasPageAccess(user, 'maint_add_machine', 'VIEW', 'maintAddMachine') },
    { label: 'From a purchase order', to: '/asset/equipment?section=onboarding', show: hasPageAccess(user, 'asset_onboarding', 'VIEW', 'assetOnboarding') },
    { label: 'Other asset (IT, furniture, tools)', to: '/asset/assets?add=1', show: hasPageAccess(user, 'asset_all', 'EDIT', 'assetAll') },
  ].filter((o) => o.show);
  if (options.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {compact ? (
          <Button size="icon" className="size-11 rounded-full" aria-label="Add" data-view-only-allow="true"><Plus className="size-5" /></Button>
        ) : (
          <Button data-view-only-allow="true"><Plus className="size-4" /> Add</Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {options.map((o) => <DropdownMenuItem key={o.to} onSelect={() => navigate(o.to)}>{o.label}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
