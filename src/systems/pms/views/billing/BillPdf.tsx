// Bills (sub contractor, equipment hire) laid out like the Purchase Order PDF. No terms & conditions are printed: they are
// the ones on the PO / WO the bill refers to. An annexure, when given, starts on its own page.
import React from 'react';
import { Document, Page, Text, View, Image } from '@react-pdf/renderer';
import { ToWords } from 'to-words';
import { poStyles as s } from '@/components/element/POPdf';
import { PO_COMPANY } from '../../utils/poCompany';
import sealImg from '@/assets/seal (2).png';
import daftariImg from '@/assets/daftari2.png';

const toWords = new ToWords({ localeCode: 'en-IN', converterOptions: { currency: true, ignoreDecimal: false, ignoreZeroCurrency: false } });

export interface BillColumn { label: string; width: string; align?: 'left' | 'center' | 'right' }
export interface BillTable { heading: string; note?: string; columns: BillColumn[]; rows: string[][]; foot?: string[] }
export interface BillPdfProps {
  title: string;
  billNo: string;
  billDate: string;
  refType: 'Work Order' | 'Purchase Order';
  refNo: string;
  partyHeading: string;
  partyName: string;
  party: [string, string][];
  boxes: [string, string][];
  table: BillTable;
  totals: [string, string][];
  payable: [string, number];
  remarks?: string;
  annexure?: BillTable;
}

export const amount = (v: any) => Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Grid({ table }: { table: BillTable }) {
  const cell = (c: BillColumn, i: number) => ({ width: c.width, textAlign: c.align ?? 'center', ...(i === table.columns.length - 1 ? { borderRight: 0 } : {}) } as any);
  const line = (values: string[], key: React.Key, bold = false) => (
    <View style={[s.tableRow, bold ? { backgroundColor: '#e2e8f0' } : {}]} key={key} wrap={false}>
      {table.columns.map((c, i) => (
        <Text key={i} style={[s.tableCell, cell(c, i), bold ? { fontFamily: 'Helvetica-Bold' } : {}]}>{values[i] ?? ''}</Text>
      ))}
    </View>
  );
  return (
    <View style={s.tableContainer}>
      <View style={s.poDetailsHeaderRow}>
        <Text style={s.poDetailsHeading}>{table.heading}</Text>
        <Text style={s.poDeliveryDateHeading}>{table.note ?? ''}</Text>
      </View>
      <View style={s.tableHeaderRow} wrap={false}>
        {table.columns.map((c, i) => (
          <Text key={i} style={[s.tableHeaderCell, cell(c, i), { textAlign: 'center' }]}>{c.label}</Text>
        ))}
      </View>
      {table.rows.map((r, i) => line(r, i))}
      {table.foot && line(table.foot, 'foot', true)}
    </View>
  );
}

export default function BillPdf(p: BillPdfProps) {
  const signature = (
    <View style={s.signatureContainer} fixed>
      <View style={s.signatureLeft}>
        <Text style={s.forText}>For, Pooja Constructions</Text>
        <View style={s.authImagesRow}><Image src={sealImg} style={s.authSealImg} /></View>
        <View style={s.lineContainer}><View style={s.signLine} /><Text style={s.stampText}>Authorized Signatory</Text></View>
      </View>
      <View style={s.signatureRight}>
        <Text style={s.signText}>Authorized Signatory</Text>
        <Text style={s.supplierStampName}>{p.partyName}</Text>
        <View style={s.lineContainer}><View style={s.stampLine} /><Text style={s.stampText}>(Seal & Stamp)</Text></View>
      </View>
    </View>
  );
  const info = (rows: [string, string][]) => rows.map(([label, value]) => (
    <View style={s.infoRow} key={label}>
      <Text style={s.infoLabel}>{label}:</Text>
      <Text style={s.infoValue}>{value || '-'}</Text>
    </View>
  ));

  return (
    <Document title={`${p.title} ${p.billNo}`}>
      <Page size="A4" style={s.page}>
        <View style={s.mainContainer}>
          <View style={s.headerContainer}>
            <View style={s.daftariLogoContainer}><Image src={daftariImg} style={s.daftariLogo} /></View>
            <View style={s.logoContainer}><Image src={PO_COMPANY.logo} style={s.logo} /></View>
          </View>
          <Text style={{ textAlign: 'center', fontSize: 11, fontFamily: 'Helvetica-Bold', padding: 4, borderBottom: '1 solid #000000' }}>{p.title}</Text>
          <View style={s.poHeader}>
            <Text style={s.poNumber}>Bill No.: {p.billNo}</Text>
            <Text style={s.poDate}>Bill Date : {p.billDate}</Text>
          </View>

          <View style={s.splitSection}>
            <View style={s.leftCol}>
              <Text style={s.sectionHeading}>{p.partyHeading}:</Text>
              {info([['Company Name', p.partyName], ...p.party])}
            </View>
            <View style={s.rightCol}>
              <Text style={s.sectionHeading}>Contact Details:</Text>
              {info([
                ['Company Name', PO_COMPANY.companyName],
                ['Billing Address', PO_COMPANY.companyAddress],
                ['GST IN', PO_COMPANY.companyGstin],
                ['Phone No.', PO_COMPANY.companyPhone],
                ['Email ID', PO_COMPANY.companyEmail],
              ])}
            </View>
          </View>

          <View style={s.commercialSection}>
            {p.boxes.map(([label, value], i) => (
              <View key={label} style={i === p.boxes.length - 1 ? s.commercialBox4Last : s.commercialBox4}>
                <Text style={s.commercialLabel}>{label}:</Text>
                <Text style={s.commercialValue}>{value || '-'}</Text>
              </View>
            ))}
          </View>

          <Grid table={p.table} />

          <View wrap={false} style={[s.totalSection, { justifyContent: 'space-between', alignItems: 'stretch', gap: 10 }]}>
            <View style={{ flex: 1, border: '1 solid #000000', padding: 6 }}>
              <Text style={{ fontSize: 7.5, fontFamily: 'Helvetica-Bold', marginBottom: 2 }}>{p.payable[0]} (in Words):</Text>
              <Text style={{ fontSize: 7.5, lineHeight: 1.3 }}>
                {p.payable[1] < 0 ? 'Minus ' : ''}{toWords.convert(Math.abs(p.payable[1] || 0))}
              </Text>
            </View>
            <View style={[s.totalBox, { width: '45%' }]}>
              {p.totals.map(([label, value]) => (
                <View style={s.totalRow} key={label}>
                  <Text style={s.totalLabel}>{label}:</Text>
                  <Text style={s.totalValue}>{value}</Text>
                </View>
              ))}
              <View style={[s.totalRow, { borderTop: '1 solid #000000', marginTop: 2, paddingTop: 2 }]}>
                <Text style={s.totalLabel}>{p.payable[0]}:</Text>
                <Text style={s.totalValue}>Rs. {amount(p.payable[1])}</Text>
              </View>
            </View>
          </View>

          {p.remarks ? <Text style={{ fontSize: 8, padding: 6, borderBottom: '1 solid #000000' }}>Remarks: {p.remarks}</Text> : null}
          <Text style={{ fontSize: 8, fontFamily: 'Helvetica-Bold', padding: 6, borderBottom: '1 solid #000000' }}>
            Terms & Conditions: As per {p.refType}{p.refNo ? ` No. ${p.refNo}` : ''}. Please refer to the {p.refType}.
          </Text>
        </View>
        {signature}
      </Page>

      {p.annexure && (
        <Page size="A4" style={s.page}>
          <View style={s.mainContainer}>
            <View style={s.poHeader}>
              <Text style={s.poNumber}>Bill No.: {p.billNo}</Text>
              <Text style={s.poDate}>{p.partyName}</Text>
            </View>
            <Grid table={p.annexure} />
          </View>
          {signature}
        </Page>
      )}
    </Document>
  );
}
