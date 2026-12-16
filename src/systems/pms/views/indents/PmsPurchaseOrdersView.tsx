// @ts-nocheck
// Pending PO queue + Create PO + PO History in one page. Clicking a pending row opens Create PO prefilled for that indent.
import React, { useState } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Clock, FilePlus, History, Wrench } from 'lucide-react';
import PmsPendingPOView from './PmsPendingPOView';
import PmsCreatePOView from './PmsCreatePOView';
import PmsPOHistoryView from './PmsPOHistoryView';

export default function PmsPurchaseOrdersView() {
  const [tab, setTab] = useState<'pending' | 'create' | 'pending-wo' | 'create-wo' | 'history'>('pending');
  const [prefill, setPrefill] = useState<{ indentId: any; itemId: any; itemIds?: any[] } | null>(null);
  const [createKey, setCreateKey] = useState(0);

  const openCreate = (sel: { indentId: any; itemId: any; itemIds?: any[] } | null, kind: 'create' | 'create-wo' = 'create') => {
    setPrefill(sel);
    setCreateKey((k) => k + 1); // fresh form for every selection
    setTab(kind);
  };

  return (
    <div className="space-y-2">
      <Tabs value={tab} onValueChange={(v: any) => (v === 'create' || v === 'create-wo' ? openCreate(null, v) : setTab(v))} className="w-full">
        <div className="px-6 pt-6 max-w-7xl mx-auto">
          <TabsList className="grid w-full grid-cols-5 max-w-4xl bg-slate-100 p-1 rounded-xl">
            <TabsTrigger value="pending" className="font-semibold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <Clock className="w-4 h-4 mr-2 text-blue-600" /> Pending PO
            </TabsTrigger>
            <TabsTrigger value="create" className="font-semibold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <FilePlus className="w-4 h-4 mr-2 text-emerald-600" /> Create PO
            </TabsTrigger>
            <TabsTrigger value="pending-wo" className="font-semibold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <Wrench className="w-4 h-4 mr-2 text-amber-600" /> Pending WO
            </TabsTrigger>
            <TabsTrigger value="create-wo" className="font-semibold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <FilePlus className="w-4 h-4 mr-2 text-amber-600" /> Create WO
            </TabsTrigger>
            <TabsTrigger value="history" className="font-semibold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <History className="w-4 h-4 mr-2 text-slate-600" /> PO History
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="pending" className="mt-0">
          <PmsPendingPOView onSelect={openCreate} />
        </TabsContent>
        <TabsContent value="create" className="mt-0">
          <PmsCreatePOView key={createKey} prefill={prefill} onCreated={() => setTab('history')} />
        </TabsContent>
        <TabsContent value="pending-wo" className="mt-0">
          <PmsPendingPOView docType="WO" onSelect={(sel: any) => openCreate(sel, 'create-wo')} />
        </TabsContent>
        <TabsContent value="create-wo" className="mt-0">
          <PmsCreatePOView key={`wo-${createKey}`} variant="wo" prefill={prefill} onCreated={() => setTab('history')} />
        </TabsContent>
        <TabsContent value="history" className="mt-0">
          <PmsPOHistoryView />
        </TabsContent>
      </Tabs>
    </div>
  );
}
