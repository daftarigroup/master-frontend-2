import type { ColumnDef, Row } from '@tanstack/react-table';
import { useEffect, useState, useMemo } from 'react';
import DataTable from '../element/DataTable';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DialogClose,
} from '../ui/dialog';
import { Button } from '../ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel } from '../ui/form';
import { PuffLoader as Loader } from 'react-spinners';
import { toast } from 'sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Textarea } from '../ui/textarea';
import { Calculator, Search, Trash } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { useAuth } from '@/context/AuthContext';
import { fetchPaged } from '@/lib/serverPage';
import { useServerTable } from '@/hooks/useServerTable';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useProject } from '@/context/ProjectContext';
import { hasPageAccess } from '@/components/element/PermissionGuard';
import Heading from '../element/Heading';
import { Pill } from '../ui/pill';
import { Input } from '../ui/input';
import {
    fetchTallyEntryRecords,
    updateTallyEntryRecord,
    resetTallyEntryStage,
    type TallyEntryRecord
} from '@/services/tallyEntryService';

import { formatDate, formatDateTime, getPublicFileUrl } from '@/lib/utils';
import { canDeleteStoreStage } from '@/lib/roleAccess';
import StageDeleteDialog from '../element/StageDeleteDialog';

export default function TallyEntry() {
    const { user } = useAuth();
    const { effectivePermittedFirms } = useProject();
    const [allData, setAllData] = useState<TallyEntryRecord[]>([]);
    const [dataLoading, setDataLoading] = useState(true);
    const [selectedItem, setSelectedItem] = useState<TallyEntryRecord | null>(null);
    const [openDialog, setOpenDialog] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<TallyEntryRecord | null>(null);

    const [selectedPartyName, setSelectedPartyName] = useState<string>('all');
    const [searchTerm, setSearchTerm] = useState('');
    const historySearch = useDebouncedValue(searchTerm.trim(), 350);
    // History: only the visible page comes from the server.
    const history = useServerTable<TallyEntryRecord>(
        (request) => fetchPaged(
            effectivePermittedFirms || [],
            { not_null__planned4: 'true', not_null__actual4: 'true', ...(selectedPartyName !== 'all' ? { party_name: selectedPartyName } : {}) },
            { ...request, anyq: request.anyq || historySearch || undefined },
            (paging) => fetchTallyEntryRecords(effectivePermittedFirms || [], paging),
        ),
        [effectivePermittedFirms, selectedPartyName, historySearch],
    );

    const fetchData = async () => {
        history.reload();
        setDataLoading(true);
        try {
            const { rows: records } = await fetchPaged(
                effectivePermittedFirms || [],
                { not_null__planned4: 'true', is_null__actual4: 'true' },
                { page: 1, limit: 'all' },
                (paging) => fetchTallyEntryRecords(effectivePermittedFirms || [], paging),
            );
            setAllData(records);
        } catch (error) {
            console.error('Failed to fetch tally entry records:', error);
            toast.error('Failed to load data');
        } finally {
            setDataLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [user.firmNameMatch, effectivePermittedFirms]);

    const pendingData = useMemo(() => {
        return allData.filter(i => i.planned4 && !i.actual4);
    }, [allData]);

    const historyData = history.rows;

    // Get unique party names for filter
    const partyNames = useMemo(() => {
        const allParties = [...allData, ...history.rows]
            .map(item => item.partyName)
            .concat(selectedPartyName === 'all' ? [] : [selectedPartyName])
            .filter(Boolean);

        return ['all', ...Array.from(new Set(allParties))];
    }, [allData, history.rows, selectedPartyName]);

    // Filter data based on selected party and search term
    const filteredPendingData = useMemo(() => {
        let filtered = pendingData;
        if (selectedPartyName !== 'all') {
            filtered = filtered.filter(item => item.partyName === selectedPartyName);
        }
        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            filtered = filtered.filter(item =>
                item.indentNumber.toLowerCase().includes(term) ||
                item.productName.toLowerCase().includes(term) ||
                item.billNo.toLowerCase().includes(term) ||
                (item.partyName && item.partyName.toLowerCase().includes(term)) ||
                item.firmNameMatch.toLowerCase().includes(term)
            );
        }
        return filtered;
    }, [pendingData, selectedPartyName, searchTerm]);

    const filteredHistoryData = historyData;

    const canEditTally = hasPageAccess(user as any, 'tally_entry', 'EDIT', 'takeEntryByTelly');

    const pendingColumns: ColumnDef<TallyEntryRecord>[] = [
        ...(canEditTally
            ? [
                {
                    header: 'Action',
                    cell: ({ row }: { row: Row<TallyEntryRecord> }) => {
                        const item = row.original;
                        return (
                            <DialogTrigger asChild>
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        setSelectedItem(item);
                                    }}
                                >
                                    Process
                                </Button>
                            </DialogTrigger>
                        );
                    },
                },
            ]
            : []),
        { accessorKey: 'indentNumber', header: 'Indent No.' },
        { accessorKey: 'firmNameMatch', header: 'Project Name' },
        {
            accessorKey: 'materialInDate',
            header: 'Material In Date',
            cell: ({ row }) => formatDate(row.original.materialInDate)
        },
        {
            accessorKey: 'planned4',
            header: 'Planned Date',
            cell: ({ row }) => formatDate(row.original.planned4)
        },
        { accessorKey: 'productName', header: 'Product Name' },
        { accessorKey: 'billNo', header: 'Bill No.' },
        { accessorKey: 'qty', header: 'Qty' },
        { accessorKey: 'partyName', header: 'Party Name' },
        { accessorKey: 'billAmt', header: 'Bill Amt' },
        {
            accessorKey: 'billImage',
            header: 'Bill Image',
            cell: ({ row }) => {
                const image = row.original.billImage;
                return image ? (
                    <a href={getPublicFileUrl(image)} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                        View
                    </a>
                ) : null;
            },
        },
        { accessorKey: 'billReceivedLater', header: 'Bill Received Later' },
        { accessorKey: 'location', header: 'Location' },
        { accessorKey: 'typeOfBills', header: 'Type Of Bills' },
        {
            accessorKey: 'productImage',
            header: 'Product Image',
            cell: ({ row }) => {
                const image = row.original.productImage;
                return image ? (
                    <a href={getPublicFileUrl(image)} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                        View
                    </a>
                ) : null;
            },
        },
        { accessorKey: 'area', header: 'Area' },
        { accessorKey: 'indentedFor', header: 'Indented For' },
        { accessorKey: 'approvedPartyName', header: 'Approved Party Name' },
        { accessorKey: 'rate', header: 'Rate' },
        { accessorKey: 'indentQty', header: 'Indent Qty' },
        { accessorKey: 'totalRate', header: 'Total Rate' },
        {
            accessorKey: 'hodStatus',
            header: 'HOD Status',
            cell: ({ getValue }) => {
                const status = getValue() as string;
                return (
                    <Pill variant={status === 'Approved' ? 'default' : (status === 'Rejected' ? 'reject' : 'secondary')}>
                        {status || 'Pending'}
                    </Pill>
                );
            }
        },
        { accessorKey: 'hodRemark', header: 'HOD Remark' },
        { accessorKey: 'status1', header: 'Status 1' },
        { accessorKey: 'remarks1', header: 'Remarks 1' },
        { accessorKey: 'status2', header: 'Status 2' },
        { accessorKey: 'remarks2', header: 'Remarks 2' },
        { accessorKey: 'status3', header: 'Status 3' },
        { accessorKey: 'remarks3', header: 'Remarks 3' },
    ];

    const historyColumns: ColumnDef<TallyEntryRecord>[] = [
        { accessorKey: 'indentNumber', header: 'Indent No.' },
        { accessorKey: 'firmNameMatch', header: 'Project Name' },
        {
            accessorKey: 'materialInDate',
            header: 'Material In Date',
            cell: ({ row }) => formatDate(row.original.materialInDate)
        },
        { accessorKey: 'productName', header: 'Product Name' },
        { accessorKey: 'billNo', header: 'Bill No.' },
        { accessorKey: 'qty', header: 'Qty' },
        { accessorKey: 'partyName', header: 'Party Name' },
        { accessorKey: 'billAmt', header: 'Bill Amt' },
        {
            accessorKey: 'billImage',
            header: 'Bill Image',
            cell: ({ row }) => {
                const image = row.original.billImage;
                return image ? (
                    <a href={getPublicFileUrl(image)} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                        View
                    </a>
                ) : null;
            },
        },
        { accessorKey: 'billReceivedLater', header: 'Bill Received Later' },
        { accessorKey: 'location', header: 'Location' },
        { accessorKey: 'typeOfBills', header: 'Type Of Bills' },
        {
            accessorKey: 'productImage',
            header: 'Product Image',
            cell: ({ row }) => {
                const image = row.original.productImage;
                return image ? (
                    <a href={getPublicFileUrl(image)} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                        View
                    </a>
                ) : null;
            },
        },
        { accessorKey: 'area', header: 'Area' },
        { accessorKey: 'indentedFor', header: 'Indented For' },
        { accessorKey: 'approvedPartyName', header: 'Approved Party Name' },
        { accessorKey: 'rate', header: 'Rate' },
        { accessorKey: 'indentQty', header: 'Indent Qty' },
        { accessorKey: 'totalRate', header: 'Total Rate' },
        {
            accessorKey: 'hodStatus',
            header: 'HOD Status',
            cell: ({ getValue }) => {
                const status = getValue() as string;
                return (
                    <Pill variant={status === 'Approved' ? 'default' : (status === 'Rejected' ? 'reject' : 'secondary')}>
                        {status || 'Pending'}
                    </Pill>
                );
            }
        },
        { accessorKey: 'hodRemark', header: 'HOD Remark' },
        {
            accessorKey: 'status1',
            header: 'Status 1',
            cell: ({ row }) => {
                const status = row.original.status1;
                const variant = status === 'Done' ? 'secondary' : 'reject';
                return <Pill variant={variant}>{status}</Pill>;
            },
        },
        { accessorKey: 'remarks1', header: 'Remarks 1' },
        {
            accessorKey: 'status2',
            header: 'Status 2',
            cell: ({ row }) => {
                const status = row.original.status2;
                const variant = status === 'Done' ? 'secondary' : 'reject';
                return <Pill variant={variant}>{status}</Pill>;
            },
        },
        { accessorKey: 'remarks2', header: 'Remarks 2' },
        {
            accessorKey: 'status3',
            header: 'Status 3',
            cell: ({ row }) => {
                const status = row.original.status3;
                const variant = status === 'Done' ? 'secondary' : 'reject';
                return <Pill variant={variant}>{status}</Pill>;
            },
        },
        { accessorKey: 'remarks3', header: 'Remarks 3' },
        {
            accessorKey: 'status4',
            header: 'Status 4',
            cell: ({ row }) => {
                const status = row.original.status4;
                const variant = status === 'Done' ? 'secondary' : 'reject';
                return <Pill variant={variant}>{status}</Pill>;
            },
        },
        { accessorKey: 'remarks4', header: 'Remarks 4' },
        {
            id: 'stage_delete_action',
            header: 'Action',
            cell: ({ row }: { row: Row<TallyEntryRecord> }) => {
                const canDelete = canDeleteStoreStage(user as any, 'tally_entry');
                if (!canDelete) return null;
                return (
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleteTarget(row.original)}
                        className="flex items-center gap-1 text-red-600 hover:text-red-800 hover:bg-red-50 h-7 px-2 text-xs"
                        title="Delete Tally Entry"
                    >
                        <Trash className="h-3.5 w-3.5" />
                        Delete
                    </Button>
                );
            },
        }
    ];

    const schema = z.object({
        status4: z.enum(['Done', 'Not Done'], {
            required_error: 'Please select a status',
        }),
        remarks4: z.string().min(1, 'Remarks are required'),
    });

    const form = useForm<z.infer<typeof schema>>({
        resolver: zodResolver(schema),
        defaultValues: {
            status4: 'Done',
            remarks4: '',
        },
    });

    useEffect(() => {
        if (!openDialog) {
            form.reset({
                status4: 'Done',
                remarks4: '',
            });
        }
    }, [openDialog, form]);

    async function onSubmit(values: z.infer<typeof schema>) {
        try {
            if (!selectedItem) {
                toast.error('No item selected');
                return;
            }

            const currentDateTime = new Date().toISOString();

            await updateTallyEntryRecord(selectedItem.id, {
                actual4: currentDateTime,
                status4: values.status4,
                remarks4: values.remarks4
            });

            toast.success(`Successfully updated tally entry for ${selectedItem.indentNumber}`);
            setOpenDialog(false);
            fetchData();
        } catch (error) {
            console.error('❌ Update error:', error);
            toast.error('Failed to update tally entry. Please try again.');
        }
    }

    function onError(e: any) {
        console.error(e);
        toast.error('Please fill all required fields');
    }

    return (
        <div>
            <Dialog open={openDialog} onOpenChange={setOpenDialog}>
                <Tabs defaultValue="pending">
                    <Heading
                        heading="Tally Entry "
                        subtext="Process tally entries and manage status"
                        tabs
                        pendingCount={pendingData.length}
                        historyCount={history.total}
                    >
                        <Calculator size={50} className="text-primary" />
                    </Heading>

                    {/* Filter Controls Section */}
                    <div className="mb-6 space-y-4">
                        <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
                            <div className="w-full md:w-auto">
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                                    <Input
                                        placeholder="Search by Indent No., Product, Bill No., Party Name..."
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        className="pl-10 w-full md:w-[400px]"
                                    />
                                </div>
                            </div>
                            <div className="w-full md:w-auto">
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-medium">Filter by Party:</span>
                                    <Select
                                        value={selectedPartyName}
                                        onValueChange={setSelectedPartyName}
                                    >
                                        <SelectTrigger className="w-full md:w-[250px]">
                                            <SelectValue placeholder="Select Party Name" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">All Parties</SelectItem>
                                            {partyNames
                                                .filter(name => name !== 'all')
                                                .sort()
                                                .map((party) => (
                                                    <SelectItem key={party} value={party}>
                                                        {party}
                                                    </SelectItem>
                                                ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </div>
                    </div>

                    <TabsContent value="pending">
                        <DataTable
                            data={filteredPendingData}
                            columns={pendingColumns}
                            searchFields={['indentNumber', 'productName', 'partyName', 'billNo', 'firmNameMatch']}
                            dataLoading={dataLoading}
                        />
                    </TabsContent>
                    <TabsContent value="history">
                        <DataTable
                            data={filteredHistoryData}
                            server={history.server}
                            columns={historyColumns}
                            searchFields={['indentNumber', 'productName', 'partyName', 'billNo', 'status1', 'firmNameMatch']}
                            dataLoading={history.loading}
                        />
                    </TabsContent>
                </Tabs>

                {selectedItem && (
                    <DialogContent className="sm:max-w-2xl">
                        <Form {...form}>
                            <form
                                onSubmit={form.handleSubmit(onSubmit, onError)}
                                className="space-y-5"
                            >
                                <DialogHeader className="space-y-1">
                                    <DialogTitle>Process Tally Entry</DialogTitle>
                                    <DialogDescription>
                                        Process entry for indent number{' '}
                                        <span className="font-medium">{selectedItem.indentNumber}</span>
                                    </DialogDescription>
                                </DialogHeader>

                                <div className="bg-muted p-4 rounded-md grid gap-3">
                                    <h3 className="text-lg font-bold">Entry Details</h3>
                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                        <div className="space-y-1">
                                            <p className="font-medium text-nowrap">Indent No.</p>
                                            <p className="text-sm font-light">
                                                {selectedItem.indentNumber}
                                            </p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="font-medium text-nowrap">Project Name</p>
                                            <p className="text-sm font-light">
                                                {selectedItem.firmNameMatch}
                                            </p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="font-medium text-nowrap">Product Name</p>
                                            <p className="text-sm font-light">
                                                {selectedItem.productName}
                                            </p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="font-medium">Party Name</p>
                                            <p className="text-sm font-light">
                                                {selectedItem.partyName}
                                            </p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="font-medium">Bill No.</p>
                                            <p className="text-sm font-light">
                                                {selectedItem.billNo}
                                            </p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="font-medium">Quantity</p>
                                            <p className="text-sm font-light">{selectedItem.qty}</p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="font-medium">Bill Amount</p>
                                            <p className="text-sm font-light">
                                                {selectedItem.billAmt}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid gap-4">
                                    <FormField
                                        control={form.control}
                                        name="status4"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Status *</FormLabel>
                                                <Select
                                                    onValueChange={field.onChange}
                                                    value={field.value}
                                                >
                                                    <FormControl>
                                                        <SelectTrigger>
                                                            <SelectValue placeholder="Select status" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        <SelectItem value="Done">Done</SelectItem>
                                                        <SelectItem value="Not Done">
                                                            Not Done
                                                        </SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </FormItem>
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="remarks4"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Remarks *</FormLabel>
                                                <FormControl>
                                                    <Textarea
                                                        placeholder="Enter remarks..."
                                                        {...field}
                                                        rows={4}
                                                    />
                                                </FormControl>
                                            </FormItem>
                                        )}
                                    />
                                </div>

                                <DialogFooter>
                                    <DialogClose asChild>
                                        <Button variant="outline">Close</Button>
                                    </DialogClose>

                                    <Button type="submit" disabled={form.formState.isSubmitting}>
                                        {form.formState.isSubmitting && (
                                            <Loader
                                                size={20}
                                                color="white"
                                                aria-label="Loading Spinner"
                                            />
                                        )}
                                        Update Status
                                    </Button>
                                </DialogFooter>
                            </form>
                        </Form>
                    </DialogContent>
                )}
            </Dialog>

            <StageDeleteDialog
                open={!!deleteTarget}
                onOpenChange={(v) => !v && setDeleteTarget(null)}
                stageName="Take Entry by Tally"
                isPermanentDelete={false}
                indentNumber={deleteTarget?.indentNumber}
                productName={deleteTarget?.productName}
                customMessage={`Are you sure you want to delete and reset the Tally Entry for Indent ${deleteTarget?.indentNumber || ''}${deleteTarget?.productName ? ` (${deleteTarget.productName})` : ''}? This will return the item to Pending Tally Entry.`}
                onConfirm={async () => {
                    if (!deleteTarget) return;
                    const targetId = deleteTarget.id;
                    const indentNum = deleteTarget.indentNumber;
                    await resetTallyEntryStage(targetId, 'tally_entry');
                    toast.success(`Tally entry for ${indentNum} deleted and reset`);
                    setDeleteTarget(null);
                    setAllData(prev => prev.map(r => r.id === targetId ? { ...r, actual4: '' } : r));
                    await fetchData();
                }}
            />
        </div>
    );
}
