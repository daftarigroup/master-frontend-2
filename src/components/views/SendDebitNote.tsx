import type { ColumnDef, Row } from '@tanstack/react-table';
import { useEffect, useState, useMemo } from 'react';
import DataTable from '../element/DataTable';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
    fetchStoreInPage,
    updateStoreInDebitNote,
    uploadDebitNoteCopy,
    type StoreInRecord,
} from '@/services/storeInService';
import { useServerTable } from '@/hooks/useServerTable';
import { createTallyEntryRecord } from '@/services/tallyEntryService';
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
import { Input } from '../ui/input';
import { Truck } from 'lucide-react';
import { Tabs, TabsContent } from '../ui/tabs';
import { useAuth } from '@/context/AuthContext';
import { useProject } from '@/context/ProjectContext';
import { useSheets } from '@/context/SheetsContext';
import { hasPageAccess } from '@/components/element/PermissionGuard';
import Heading from '../element/Heading';
import { formatDateTime, parseCustomDate, getPublicFileUrl } from '@/lib/utils';
import { Pill } from '../ui/pill';
import { AttachmentUploadField } from '../element/AttachmentUploadField';
import { useAttachmentUpload } from '@/hooks/useAttachmentUpload';

function formatDateDisplay(dateString: string): string {
    if (!dateString) return '';
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return dateString;
        const day = date.getDate().toString().padStart(2, '0');
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const year = date.getFullYear().toString().slice(-2);
        return `${day}/${month}/${year}`;
    } catch (error) {
        console.error('Date formatting error:', error);
        return dateString;
    }
}

interface StoreInPendingData {
    liftNumber: string;
    indentNumber: string;
    billNo: string;
    vendorName: string;
    productName: string;
    qty: number;
    typeOfBill: string;
    billAmount: number;
    paymentType: string;
    advanceAmountIfAny: number;
    photoOfBill: string;
    transportationInclude: string;
    transporterName: string;
    amount: number;
    firmNameMatch: string;
    poNumber: string;
    firm_id?: number;
    reason: string;
    plannedDate: string;
    timestamp: string;
}

interface StoreInHistoryData {
    liftNumber: string;
    indentNumber: string;
    billNo: string;
    vendorName: string;
    productName: string;
    qty: number;
    typeOfBill: string;
    billAmount: number;
    paymentType: string;
    advanceAmountIfAny: number;
    photoOfBill: string;
    transportationInclude: string;
    status: string;
    reason: string;
    billNumber: string;
    statusPurchaser: string;
    debitNoteCopy: string;
    billCopy: string;
    returnCopy: string;
    firmNameMatch: string;
    timestamp: string;
}

const schema = z.object({
    // Holds an already-uploaded S3 URL string by submit time (upload happens
    // on file-select — see AttachmentUploadField), not the raw File.
    debitNoteCopy: z.any().optional(),
    debitNoteNumber: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

export default () => {
    const { user } = useAuth();
    const { effectivePermittedFirms } = useProject();
    const { updateAll } = useSheets();

    const [storeInRecords, setStoreInRecords] = useState<StoreInRecord[]>([]);
    const [dataLoading, setDataLoading] = useState(false);
    const [pendingData, setPendingData] = useState<StoreInPendingData[]>([]);
    const [historyData, setHistoryData] = useState<StoreInHistoryData[]>([]);
    const [selectedItem, setSelectedItem] = useState<StoreInPendingData | null>(null);
    const [openDialog, setOpenDialog] = useState(false);

    const form = useForm<FormValues>({
        resolver: zodResolver(schema),
        defaultValues: {
            debitNoteCopy: undefined,
            debitNoteNumber: '',
        },
    });

    const debitNoteAttachment = useAttachmentUpload(uploadDebitNoteCopy);

    const historyFirms = useMemo(() => {
        if (!effectivePermittedFirms) return undefined;
        return effectivePermittedFirms.includes('all') ? undefined : effectivePermittedFirms.filter((f) => /^\d+$/.test(f));
    }, [effectivePermittedFirms]);

    // History: only the visible page comes from the server.
    const history = useServerTable<StoreInRecord>(
        (request) => fetchStoreInPage(historyFirms, { send_debit_note: 'Yes', not_null__actual9: 'true' }, { ...request }),
        [historyFirms],
    );

    const fetchAllData = async () => {
        history.reload();
        setDataLoading(true);
        try {
            const { rows: records } = await fetchStoreInPage(historyFirms, { send_debit_note: 'Yes', is_null__actual9: 'true' }, { page: 1, limit: 'all' });
            setStoreInRecords(records);
        } catch (error) {
            console.error('Failed to fetch store-in records:', error);
            toast.error('Failed to load data');
        } finally {
            setDataLoading(false);
        }
    };

    useEffect(() => {
        fetchAllData();
    }, [historyFirms]);

    useEffect(() => {
        const permittedFirms = effectivePermittedFirms;
        const permittedIds = (permittedFirms || [])
            .filter(f => /^\d+$/.test(f))
            .map(Number);
        const hasAll = !permittedFirms || permittedFirms.includes('all');

        const filteredByFirm = storeInRecords.filter((item) => {
            if (hasAll) return true;
            // Primary: match by firm_id (ID-based security model)
            if (item.firm_id != null) return permittedIds.includes(item.firm_id);
            // Fallback: if firm_id is missing, deny access to keep data isolated
            return false;
        });

        setPendingData(
            filteredByFirm
                .filter((i) => i.sendDebitNote === 'Yes' && i.actual9 === '')
                .map((i) => ({
                    liftNumber: i.liftNumber || '',
                    indentNumber: i.indentNo || '',
                    billNo: i.billNo || '',
                    vendorName: i.vendorName || '',
                    productName: i.productName || '',
                    qty: i.qty || 0,
                    typeOfBill: i.typeOfBill || '',
                    billAmount: i.billAmount || 0,
                    paymentType: i.paymentType || '',
                    advanceAmountIfAny: Number(i.advanceAmountIfAny) || 0,
                    photoOfBill: i.photoOfBill || '',
                    transportationInclude: i.transportationInclude || '',
                    transporterName: i.transporterName || '',
                    amount: i.amount || 0,
                    firmNameMatch: i.firmNameMatch || '',
                    poNumber: i.poNumber || '',
                    firm_id: i.firm_id,
                    reason: i.reason || '',
                    plannedDate: i.planned9 || '',
                    timestamp: i.timestamp || '',
                }))
        );

        setHistoryData(
            history.rows
                .filter((i) => i.sendDebitNote === 'Yes' && i.actual9 !== '')
                .map((i) => ({
                    liftNumber: i.liftNumber || '',
                    indentNumber: i.indentNo || '',
                    billNo: i.billNo || '',
                    vendorName: i.vendorName || '',
                    productName: i.productName || '',
                    qty: i.qty || 0,
                    typeOfBill: i.typeOfBill || '',
                    billAmount: i.billAmount || 0,
                    paymentType: i.paymentType || '',
                    advanceAmountIfAny: Number(i.advanceAmountIfAny) || 0,
                    photoOfBill: i.photoOfBill || '',
                    transportationInclude: i.transportationInclude || '',
                    status: i.status || '',
                    reason: i.reason || '',
                    billNumber: i.billNo || '',
                    statusPurchaser: i.statusPurchaser || '',
                    debitNoteCopy: i.debitNoteCopy || '',
                    billCopy: i.billCopy || '',
                    returnCopy: i.returnCopy || '',
                    firmNameMatch: i.firmNameMatch || '',
                    timestamp: i.timestamp || '',
                }))
        );
    }, [storeInRecords, effectivePermittedFirms, history.rows]);

    useEffect(() => {
        if (!openDialog) {
            form.reset({
                debitNoteCopy: undefined,
                debitNoteNumber: '',
            });
            debitNoteAttachment.reset();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [openDialog, form]);

    async function onSubmit(values: FormValues) {
        try {
            // Already uploaded directly to S3 at selection time.
            const debitNoteCopyUrl = (values.debitNoteCopy as unknown as string) || '';

            const currentDateTime = new Date().toISOString();

            if (!selectedItem?.liftNumber) {
                toast.error('No record selected');
                return;
            }


            await updateStoreInDebitNote(
                selectedItem.liftNumber,
                selectedItem.indentNumber,
                selectedItem.productName,
                {
                    actual9: currentDateTime,
                    debitNoteCopy: debitNoteCopyUrl,
                    debitNoteNumber: values.debitNoteNumber || '',
                    firmNameMatch: selectedItem.firmNameMatch, // Pass project name to sync
                }
            );

            // ✅ Create Audit Data (tally_entry) after Debit Note is processed
            try {
                const formattedDateOnly = currentDateTime.split('T')[0];
                await createTallyEntryRecord({
                    timestamp: currentDateTime,
                    lift_number: selectedItem.liftNumber || '',
                    indent_number: selectedItem.indentNumber || '',
                    po_number: selectedItem.poNumber || '',
                    material_in_date: formattedDateOnly,
                    product_name: selectedItem.productName || '',
                    bill_status: 'Bill Received',
                    qty: Number(selectedItem.qty || 0),
                    party_name: selectedItem.vendorName || '',
                    bill_amt: Number(selectedItem.billAmount || 0),
                    bill_image: selectedItem.photoOfBill || '',
                    bill_no: selectedItem.billNo || '',
                    planned1: formattedDateOnly,
                    firmNameMatch: selectedItem.firmNameMatch,
                    firm_id: selectedItem.firm_id,
                });
            } catch (auditError) {
                console.error('Failed to create audit entry during Debit Note:', auditError);
            }

            toast.success(`Updated status for ${selectedItem.indentNumber}`);
            debitNoteAttachment.reset({ committed: true });
            setOpenDialog(false);

            // Refresh data
            fetchAllData();
        } catch (error) {
            console.error('❌ Error in onSubmit:', error);
            if (error instanceof Error) {
                toast.error(`Failed to update: ${error.message}`);
            } else {
                toast.error('Failed to update status');
            }
        }
    }


    const canEditDebitNote = hasPageAccess(user as any, 'debit_note', 'EDIT', 'sendDebitNote');

    const pendingColumns: ColumnDef<StoreInPendingData>[] = [
        ...(canEditDebitNote
            ? [
                {
                    header: 'Action',
                    cell: ({ row }: { row: Row<StoreInPendingData> }) => {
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
        {
            accessorKey: 'timestamp',
            header: 'Timestamp',
            cell: ({ getValue }) => <div>{getValue() ? formatDateTime(parseCustomDate(getValue())) : '-'}</div>,
        },
        { accessorKey: 'liftNumber', header: 'Lift Number' },
        { accessorKey: 'indentNumber', header: 'Indent No.' },
        { accessorKey: 'firmNameMatch', header: 'Project Name' },
        { accessorKey: 'billNo', header: 'Bill No.' },
        { accessorKey: 'vendorName', header: 'Vendor Name' },
        { accessorKey: 'productName', header: 'Product Name' },
        { accessorKey: 'qty', header: 'Qty' },
        { accessorKey: 'typeOfBill', header: 'Type Of Bill' },
        { accessorKey: 'billAmount', header: 'Bill Amount' },
        { accessorKey: 'paymentType', header: 'Payment Type' },
        { accessorKey: 'advanceAmountIfAny', header: 'Advance Amount If Any' },
        {
            accessorKey: 'photoOfBill',
            header: 'Photo Of Bill',
            cell: ({ row }) => {
                const photo = row.original.photoOfBill;
                return photo ? (
                    <a href={getPublicFileUrl(photo)} target="_blank" rel="noopener noreferrer">
                        Bill
                    </a>
                ) : (
                    <></>
                );
            },
        },
        { accessorKey: 'transportationInclude', header: 'Transportation Include' },
        { accessorKey: 'transporterName', header: 'Transporter Name' },
        { accessorKey: 'amount', header: 'Amount' },
        { accessorKey: 'reason', header: 'Reason' },
        {
            accessorKey: 'plannedDate',
            header: 'Planned Date',
            cell: ({ row }) => formatDateDisplay(row.original.plannedDate)
        },
    ];

    const historyColumns: ColumnDef<StoreInHistoryData>[] = [
        {
            accessorKey: 'timestamp',
            header: 'Timestamp',
            cell: ({ getValue }) => <div>{getValue() ? formatDateTime(parseCustomDate(getValue())) : '-'}</div>,
        },
        { accessorKey: 'liftNumber', header: 'Lift Number' },
        { accessorKey: 'firmNameMatch', header: 'Project Name' },
        { accessorKey: 'indentNumber', header: 'Indent No.' },
        { accessorKey: 'billNo', header: 'Bill No.' },
        { accessorKey: 'vendorName', header: 'Vendor Name' },
        { accessorKey: 'productName', header: 'Product Name' },
        { accessorKey: 'qty', header: 'Qty' },
        { accessorKey: 'typeOfBill', header: 'Type Of Bill' },
        { accessorKey: 'billAmount', header: 'Bill Amount' },
        { accessorKey: 'paymentType', header: 'Payment Type' },
        { accessorKey: 'advanceAmountIfAny', header: 'Advance Amount If Any' },
        {
            accessorKey: 'photoOfBill',
            header: 'Photo Of Bill',
            cell: ({ row }) => {
                const photo = row.original.photoOfBill;
                return photo ? (
                    <a href={getPublicFileUrl(photo)} target="_blank" rel="noopener noreferrer">
                        Bill
                    </a>
                ) : (
                    <></>
                );
            },
        },
        { accessorKey: 'transportationInclude', header: 'Transportation Include' },
        {
            accessorKey: 'status',
            header: 'Status',
            cell: ({ row }) => {
                const status = row.original.status;
                const variant = status === 'Return' ? 'secondary' : 'reject';
                return <Pill variant={variant}>{status}</Pill>;
            },
        },
        { accessorKey: 'reason', header: 'Reason' },
        { accessorKey: 'billNumber', header: 'Bill Number' },
        {
            accessorKey: 'statusPurchaser',
            header: 'Status Purchaser',
            cell: ({ row }) => {
                const status = row.original.statusPurchaser;
                const variant = status === 'Return to Party' ? 'secondary' : 'reject';
                return <Pill variant={variant}>{status}</Pill>;
            },
        },
        {
            accessorKey: 'debitNoteCopy',
            header: 'Debit Note Copy',
            cell: ({ row }) => {
                const file = row.original.debitNoteCopy;
                return file ? (
                    <a href={getPublicFileUrl(file)} target="_blank" rel="noopener noreferrer">
                        View
                    </a>
                ) : (
                    <></>
                );
            },
        },
        {
            accessorKey: 'billCopy',
            header: 'Bill Copy',
            cell: ({ row }) => {
                const file = row.original.billCopy;
                return file ? (
                    <a href={getPublicFileUrl(file)} target="_blank" rel="noopener noreferrer">
                        View
                    </a>
                ) : (
                    <></>
                );
            },
        },
        {
            accessorKey: 'returnCopy',
            header: 'Return Copy',
            cell: ({ row }) => {
                const file = row.original.returnCopy;
                return file ? (
                    <a href={getPublicFileUrl(file)} target="_blank" rel="noopener noreferrer">
                        View
                    </a>
                ) : (
                    <></>
                );
            },
        },
    ];

    function onError(e: any) {
        console.log(e);
        toast.error('Please fill all required fields');
    }

    return (
        <div>
            <Dialog open={openDialog} onOpenChange={setOpenDialog}>
                <Tabs defaultValue="pending">
                    <Heading
                        heading="Send Debit Note"
                        subtext="Process store items and manage returns"
                        tabs
                        pendingCount={pendingData.length}
                        historyCount={history.total}
                    >
                        <Truck size={50} className="text-primary" />
                    </Heading>

                    <TabsContent value="pending">
                        <DataTable
                            data={pendingData}
                            columns={pendingColumns}
                            searchFields={[
                                'liftNumber',
                                'indentNumber',
                                'productName',
                                'vendorName',
                            ]}
                            dataLoading={dataLoading}
                        />
                    </TabsContent>
                    <TabsContent value="history">
                        <DataTable
                            data={historyData}
                            server={history.server}
                            columns={historyColumns}
                            searchFields={[
                                'liftNumber',
                                'indentNumber',
                                'productName',
                                'vendorName',
                                'status',
                            ]}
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
                                    <DialogTitle>Process Store Item</DialogTitle>
                                    <DialogDescription>
                                        Process item from lift number{' '}
                                        <span className="font-medium">
                                            {selectedItem.liftNumber}
                                        </span>
                                    </DialogDescription>
                                </DialogHeader>

                                <div className="bg-muted p-4 rounded-md grid gap-3">
                                    <h3 className="text-lg font-bold">Item Details</h3>
                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                        <div className="space-y-1">
                                            <p className="font-medium text-nowrap">Indent Number</p>
                                            <p className="text-sm font-light">
                                                {selectedItem.indentNumber}
                                            </p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="font-medium text-nowrap">Lift Number</p>
                                            <p className="text-sm font-light">
                                                {selectedItem.liftNumber}
                                            </p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="font-medium">Product Name</p>
                                            <p className="text-sm font-light">
                                                {selectedItem.productName}
                                            </p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="font-medium">Vendor Name</p>
                                            <p className="text-sm font-light">
                                                {selectedItem.vendorName}
                                            </p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="font-medium">Quantity</p>
                                            <p className="text-sm font-light">{selectedItem.qty}</p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="font-medium">Bill Amount</p>
                                            <p className="text-sm font-light">
                                                {selectedItem.billAmount}
                                            </p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="font-medium">Payment Type</p>
                                            <p className="text-sm font-light">
                                                {selectedItem.paymentType}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid gap-4">
                                    <FormField
                                        control={form.control}
                                        name="debitNoteCopy"
                                        render={() => (
                                            <FormItem>
                                                <FormLabel>Debit Note Copy</FormLabel>
                                                <FormControl>
                                                    <AttachmentUploadField
                                                        id="debit-note-copy"
                                                        status={debitNoteAttachment.status}
                                                        progress={debitNoteAttachment.progress}
                                                        fileName={debitNoteAttachment.fileName}
                                                        error={debitNoteAttachment.error}
                                                        onSelect={async (file) => {
                                                            const url = await debitNoteAttachment.select(file);
                                                            form.setValue('debitNoteCopy', url ?? undefined, { shouldValidate: true });
                                                        }}
                                                        onRemove={() => {
                                                            debitNoteAttachment.remove();
                                                            form.setValue('debitNoteCopy', undefined, { shouldValidate: true });
                                                        }}
                                                    />
                                                </FormControl>
                                            </FormItem>
                                        )}
                                    />
                                    <FormField
                                        control={form.control}
                                        name="debitNoteNumber"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Debit Note Number</FormLabel>
                                                <FormControl>
                                                    <Input
                                                        type="text"
                                                        placeholder="Enter debit note number"
                                                        {...field}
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

                                    <Button type="submit" disabled={form.formState.isSubmitting || debitNoteAttachment.status === 'uploading'}>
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
        </div>
    );
};
