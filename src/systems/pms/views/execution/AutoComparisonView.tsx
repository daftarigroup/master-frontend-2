// @ts-nocheck
import React, { useEffect, useState } from 'react';
import { useProjectOrMinor } from '@/systems/pms/data/hooks';
import { projectGate } from '@/systems/pms/components/ProjectGate';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, MapPin, Calendar, Tag, Search, Check, X } from 'lucide-react';
import { getProjects, getDesignByProject, getExecutions, getActuals, getProjectOrMinor } from '@/systems/pms/utils/storageManager';
import { buildChainageDiffMap, allStagesDone } from '@/systems/pms/utils/helpers';
import DataTable from '@/systems/pms/components/DataTable';
import SearchableDropdown from '@/systems/pms/components/SearchableDropdown';
import { DESIGN_COLUMNS } from './UploadDesign';

// Alignment already has its own column - exclude it from the measurement fields
const MEASURE_COLUMNS = DESIGN_COLUMNS.filter(col => col.key !== 'alignment' && col.key !== 'valve');

// Identify a design row by Alignment + all of its own Design values (already scoped to one project)
const designKey = (entry) => {
  const d = entry.design || entry;
  return [
    entry.alignment || d?.alignment,
    ...MEASURE_COLUMNS.map(col => String(d?.[col.key] ?? ''))
  ].join('|');
};

const parseNum = (v) => {
  const n = parseFloat(v);
  return Number.isNaN(n) ? null : n;
};

// Show the value as-is (0 included) - only fall back to '-' when it's actually empty
const displayVal = (v) => {
  if (v === undefined || v === null || v === '') return '-';
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(3) : v;
};

// Per-field comparison against Design: 'match' (equal), 'over' (design < value -> red),
// 'under' (design > value -> yellow), or null when the field hasn't been filled in yet
const getFieldStatus = (designVal, otherVal) => {
  if (otherVal === undefined || otherVal === null || String(otherVal).trim() === '') return null;
  const d = parseNum(designVal);
  const o = parseNum(otherVal);
  if (d !== null && o !== null) {
    if (Math.abs(d - o) < 0.0001) return 'match';
    return d < o ? 'over' : 'under';
  }
  return String(designVal ?? '').trim() === String(otherVal).trim() ? 'match' : 'over';
};

const cellClass = (status) =>
  status === 'match' ? 'bg-emerald-100 text-emerald-800 font-semibold'
  : status === 'over' ? 'bg-red-100 text-red-800 font-semibold'
  : status === 'under' ? 'bg-yellow-100 text-yellow-800 font-semibold'
  : 'text-gray-700';

const TYPE_COLORS = { Design: 'text-gray-500', Execution: 'text-indigo-600', Actual: 'text-emerald-600' };
const TypeBadge = ({ type }) => (
  <span className={`${TYPE_COLORS[type] || 'text-gray-500'} font-bold text-[10px] uppercase tracking-wide`}>{type}</span>
);

// A header cell split in two: the label on top, E (Execution) and A (Actual) underneath
const splitHeader = (label) => ({
  name: label,
  label: (
    <div className="flex flex-col items-stretch gap-1">
      <span>{label}</span>
      <div className="flex border-t border-gray-300 pt-1 text-[10px] font-bold tracking-wide">
        <span className="flex-1 min-w-[64px] text-indigo-600">E</span>
        <span className="flex-1 min-w-[64px] text-emerald-600 border-l border-gray-200">A</span>
      </div>
    </div>
  )
});

// One table cell holding the Execution reading (left) and the Actual reading (right)
const SplitCell = ({ e, a, eClass = '', aClass = '' }) => (
  <td className="p-0 text-center text-[11px] whitespace-nowrap">
    <div className="flex">
      <div className={`flex-1 min-w-[64px] px-2 py-2.5 flex items-center justify-center ${eClass}`}>{e}</div>
      <div className={`flex-1 min-w-[64px] px-2 py-2.5 flex items-center justify-center border-l border-gray-100 ${aClass}`}>{a}</div>
    </div>
  </td>
);

const BackFillBadge = ({ flags, type }) => {
  if (!flags) return <span className="text-gray-300">-</span>;
  if (flags.backFilling === false) return <BoolBadge value={false} />;
  return (
    <span className="inline-flex items-center gap-1.5">
      <BoolBadge value={true} />
      {flags.backFillingValue ? (
        <span className={`font-semibold ${type === 'Actual' ? 'text-emerald-700' : 'text-indigo-600'}`}>{flags.backFillingValue}</span>
      ) : null}
    </span>
  );
};

const ValveText = ({ value, type }) =>
  value ? (
    <span className={`font-semibold ${type === 'Actual' ? 'text-emerald-700' : 'text-indigo-600'}`}>{value}</span>
  ) : (
    <span className="text-gray-300">-</span>
  );

// True/False badge for the stage checkboxes and the combined Status column - shown as a
// dash for Design rows, which don't carry these flags
const BoolBadge = ({ value }) => (
  value === null
    ? <span className="text-gray-300">-</span>
    : <span
        title={value ? 'Done' : 'Not done'}
        className={`inline-flex items-center justify-center w-5 h-5 rounded-full border ${value ? 'bg-emerald-100 border-emerald-300 text-emerald-600' : 'bg-red-100 border-red-300 text-red-600'}`}
      >
        {value ? <Check className="w-3 h-3" strokeWidth={3.5} /> : <X className="w-3 h-3" strokeWidth={3.5} />}
      </span>
);

export default function AutoComparison() {
  const { projectNo } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const projRes = useProjectOrMinor(decodeURIComponent(projectNo || ''));
  const [groups, setGroups] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [alignmentFilter, setAlignmentFilter] = useState('');
  const [pipeDiaFilter, setPipeDiaFilter] = useState('');

  useEffect(() => {
    const decodedNo = decodeURIComponent(projectNo || '');
    const found = projRes.data;
    setProject(found || null);

    const designs = getDesignByProject(decodedNo);
    const executions = getExecutions().filter(e => e.projectNo === decodedNo);
    const actuals = getActuals().filter(a => a.projectNo === decodedNo);
    const map = new Map();

    designs.forEach((d, idx) => {
      const key = designKey(d);
      const dValve = (typeof d.valveName === 'string' && d.valveName.trim())
        || (typeof d.valve === 'string' && !['false', '0', 'no', '-', 'null', 'undefined'].includes(d.valve.trim().toLowerCase()) ? d.valve.trim() : '')
        || (typeof d.design?.valve === 'string' && !['false', '0', 'no', '-', 'null', 'undefined'].includes(d.design.valve.trim().toLowerCase()) ? d.design.valve.trim() : '');

      if (!map.has(key)) {
        map.set(key, {
          key,
          serialNo: d.serialNo ?? (idx + 1),
          alignment: d.alignment,
          design: d.design || d,
          execution: null,
          actual: null,
          executionFlags: null,
          actualFlags: null,
          designValve: dValve || ''
        });
      } else if (dValve && !map.get(key).designValve) {
        map.get(key).designValve = dValve;
      }
    });

    executions.forEach(e => {
      let key = designKey(e);
      if (!map.has(key)) {
        for (const [k, v] of map.entries()) {
          if (String(v.serialNo) === String(e.serialNo) && (!e.alignment || v.alignment === e.alignment)) {
            key = k;
            break;
          }
        }
      }
      if (!map.has(key)) {
        map.set(key, {
          key,
          serialNo: e.serialNo,
          alignment: e.alignment,
          design: e.design || e,
          execution: null,
          actual: null,
          executionFlags: null,
          actualFlags: null,
          designValve: ''
        });
      }
      map.get(key).execution = e.execution || e;
      const eHasValve = Boolean(e.valve ?? e.isValve ?? e.execution?.valve);
      const eValveName = (typeof e.valveName === 'string' && e.valveName.trim())
        || (typeof e.valve === 'string' && !['true', 'false', '0', '1', 'no', 'yes', '-', 'null', 'undefined'].includes(e.valve.trim().toLowerCase()) ? e.valve.trim() : '')
        || (typeof e.execution?.valve === 'string' && !['true', 'false', '0', '1', 'no', 'yes', '-', 'null', 'undefined'].includes(e.execution.valve.trim().toLowerCase()) ? e.execution.valve.trim() : '')
        || (typeof e.design?.valve === 'string' && !['true', 'false', '0', '1', 'no', 'yes', '-', 'null', 'undefined'].includes(e.design.valve.trim().toLowerCase()) ? e.design.valve.trim() : '')
        || (eHasValve ? (map.get(key).designValve || 'Yes') : '');

      map.get(key).executionFlags = {
        excavation: e.excavation,
        pipeLaying: e.pipeLaying,
        backFilling: e.backFilling,
        backFillingValue: e.backFillingValue,
        valve: eHasValve,
        valveName: eHasValve ? (eValveName || 'Yes') : ''
      };
    });

    actuals.forEach(a => {
      let key = designKey(a);
      if (!map.has(key)) {
        for (const [k, v] of map.entries()) {
          if (String(v.serialNo) === String(a.serialNo) && (!a.alignment || v.alignment === a.alignment)) {
            key = k;
            break;
          }
        }
      }
      if (!map.has(key)) {
        map.set(key, {
          key,
          serialNo: a.serialNo,
          alignment: a.alignment,
          design: a.design || a,
          execution: null,
          actual: null,
          executionFlags: null,
          actualFlags: null,
          designValve: ''
        });
      }
      map.get(key).actual = a.actual || a;
      const aHasValve = Boolean(a.valve ?? a.isValve ?? a.actual?.valve);
      const aValveName = (typeof a.valveName === 'string' && a.valveName.trim())
        || (typeof a.valve === 'string' && !['true', 'false', '0', '1', 'no', 'yes', '-', 'null', 'undefined'].includes(a.valve.trim().toLowerCase()) ? a.valve.trim() : '')
        || (typeof a.actual?.valve === 'string' && !['true', 'false', '0', '1', 'no', 'yes', '-', 'null', 'undefined'].includes(a.actual.valve.trim().toLowerCase()) ? a.actual.valve.trim() : '')
        || (typeof a.design?.valve === 'string' && !['true', 'false', '0', '1', 'no', 'yes', '-', 'null', 'undefined'].includes(a.design.valve.trim().toLowerCase()) ? a.design.valve.trim() : '')
        || (aHasValve ? (map.get(key).designValve || 'Yes') : '');

      map.get(key).actualFlags = {
        excavation: a.excavation,
        pipeLaying: a.pipeLaying,
        backFilling: a.backFilling,
        backFillingValue: a.backFillingValue,
        valve: aHasValve,
        valveName: aHasValve ? (aValveName || 'Yes') : ''
      };
    });

    // Only show records that exist on the execution page (linked with execution)
    const validGroups = Array.from(map.values()).filter(g =>
      g.serialNo != null &&
      String(g.serialNo).trim() !== '' &&
      (g.executionFlags !== null || g.execution !== null)
    );
    setGroups(validGroups);
  }, [projectNo, projRes.data]);

  // Unique Pipe Dia values across Design, Execution and Actual snapshots, sorted ascending
  // (small to high) - rendered as extra headers after the Status column
  const uniquePipeDias = Array.from(new Set(groups.flatMap(g => [g.design?.pipeDia, g.execution?.pipeDia, g.actual?.pipeDia])))
    .filter(v => v !== undefined && v !== null && v !== '')
    .sort((a, b) => Number(a) - Number(b));

  // Value shown under a row's matching Pipe Dia column: this row's own Chainage minus the
  // upper (previous, by Serial No) group's Chainage of the same type - Design compares against
  // Design, Execution against Execution, Actual against Actual. See buildChainageDiffMap for
  // the 0/missing-Chainage rule.
  const bySerialNo = [...groups].sort((a, b) => (a.serialNo ?? 0) - (b.serialNo ?? 0));
  const chainageDiffMapsByType = {
    Design: buildChainageDiffMap(bySerialNo, g => g.design?.chainage, g => g.key),
    Execution: buildChainageDiffMap(bySerialNo, g => g.execution?.chainage, g => g.key),
    Actual: buildChainageDiffMap(bySerialNo, g => g.actual?.chainage, g => g.key)
  };

  const tableHeaders = [
    "Serial No",
    "Alignment",
    ...MEASURE_COLUMNS.map(col => splitHeader(col.label)),
    ...["Excavation", "Pipe Laying", "Back Filling", "Valve", "Status"].map(splitHeader),
    ...uniquePipeDias.map(dia => splitHeader(String(dia)))
  ];

  const uniqueAlignments = Array.from(new Set(groups.map(g => g.alignment))).filter(Boolean).sort();
  const alignmentOptions = uniqueAlignments.map(a => ({ value: a, label: a }));
  const pipeDiaOptions = uniquePipeDias.map(v => ({ value: v, label: String(v) }));

  const filteredGroups = groups.filter(g => {
    if (alignmentFilter && g.alignment !== alignmentFilter) return false;
    if (pipeDiaFilter) {
      const hasPipeDia = String(g.design?.pipeDia) === String(pipeDiaFilter) || 
                         String(g.execution?.pipeDia) === String(pipeDiaFilter) || 
                         String(g.actual?.pipeDia) === String(pipeDiaFilter);
      if (!hasPipeDia) return false;
    }
    if (searchQuery && !String(g.alignment).toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  }).sort((a, b) => (a.serialNo ?? 0) - (b.serialNo ?? 0));

  // Totals footer: a single compact row - each Pipe Dia cell packs the Design/Execution/Actual
  // totals inline (instead of three separate sub-rows) to save vertical space for the table.
  const TOTAL_TYPE_STYLES = { Design: 'text-gray-500', Execution: 'text-indigo-600', Actual: 'text-emerald-600' };
  const totalRow = [
    'Total',
    '',
    ...MEASURE_COLUMNS.map(() => ''),
    '',
    '',
    '',
    '',
    '',
    ...uniquePipeDias.map(dia => (
      <div key={dia} className="flex items-center justify-center gap-2 whitespace-nowrap">
        {['Execution', 'Actual'].map(type => {
          const total = filteredGroups.reduce((sum, group) => {
            const values = type === 'Execution' ? group.execution : group.actual;
            if (String(values?.pipeDia) !== String(dia)) return sum;
            const diff = chainageDiffMapsByType[type].get(group.key);
            return diff !== undefined ? sum + diff : sum;
          }, 0);
          return (
            <span key={type} className={TOTAL_TYPE_STYLES[type]}>
              {type[0]} {total.toFixed(3)}
            </span>
          );
        })}
      </div>
    ))
  ];

  // One row per group: Execution (E) and Actual (A) readings sit side by side, both compared against Design
  const displayRows = filteredGroups.map((group) => ({
    key: group.key,
    entryId: group.key,
    serialNo: group.serialNo,
    alignment: group.alignment,
    design: group.design,
    execution: group.execution,
    actual: group.actual,
    executionFlags: group.executionFlags,
    actualFlags: group.actualFlags
  }));

  const renderRow = (item) => (
    <tr key={item.key} className="transition-colors border-b border-gray-100 hover:bg-gray-50/70">
      <td className="px-4 py-2.5 text-center text-xs text-indigo-600 font-bold whitespace-nowrap">{item.serialNo}</td>
      <td className="px-4 py-2.5 text-center text-[11px] text-gray-700 whitespace-nowrap">{item.alignment}</td>
      {MEASURE_COLUMNS.map(col => {
        const eVal = item.execution?.[col.key];
        const aVal = item.actual?.[col.key];
        const eStatus = getFieldStatus(item.design?.[col.key], eVal);
        const aStatus = getFieldStatus(item.design?.[col.key], aVal);
        return (
          <SplitCell
            key={col.key}
            e={displayVal(eVal)}
            a={displayVal(aVal)}
            eClass={eStatus ? cellClass(eStatus) : 'text-gray-700'}
            aClass={aStatus ? cellClass(aStatus) : 'text-gray-700'}
          />
        );
      })}
      <SplitCell
        key="excavation"
        e={<BoolBadge value={item.executionFlags ? item.executionFlags.excavation !== false : null} />}
        a={<BoolBadge value={item.actualFlags ? item.actualFlags.excavation !== false : null} />}
      />
      <SplitCell
        key="pipeLaying"
        e={<BoolBadge value={item.executionFlags ? item.executionFlags.pipeLaying !== false : null} />}
        a={<BoolBadge value={item.actualFlags ? item.actualFlags.pipeLaying !== false : null} />}
      />
      <SplitCell
        key="backFilling"
        e={<BackFillBadge flags={item.executionFlags} type="Execution" />}
        a={<BackFillBadge flags={item.actualFlags} type="Actual" />}
      />
      <SplitCell
        key="valve"
        e={<ValveText value={item.executionFlags?.valveName} type="Execution" />}
        a={<ValveText value={item.actualFlags?.valveName} type="Actual" />}
      />
      <SplitCell
        key="status"
        e={<BoolBadge value={item.executionFlags ? allStagesDone(item.executionFlags) : null} />}
        a={<BoolBadge value={item.actualFlags ? allStagesDone(item.actualFlags) : null} />}
      />
      {uniquePipeDias.map(dia => {
        const diffFor = (type, values) => {
          const own = values?.pipeDia;
          const isMatch = own !== undefined && own !== null && own !== '' && String(own) === String(dia);
          return isMatch ? chainageDiffMapsByType[type]?.get(item.entryId) : undefined;
        };
        const eDiff = diffFor('Execution', item.execution);
        const aDiff = diffFor('Actual', item.actual);
        return (
          <SplitCell
            key={`dia-${dia}`}
            e={eDiff !== undefined ? eDiff.toFixed(3) : '-'}
            a={aDiff !== undefined ? aDiff.toFixed(3) : '-'}
            eClass={eDiff !== undefined ? 'text-gray-700 font-semibold' : 'text-gray-300'}
            aClass={aDiff !== undefined ? 'text-gray-700 font-semibold' : 'text-gray-300'}
          />
        );
      })}
    </tr>
  );

  const renderCard = (item) => (
    <div key={item.key} className="rounded-lg border border-gray-200 shadow-sm p-3 space-y-1.5 bg-white mt-1">
      <div className="flex justify-between items-start border-b border-gray-200 pb-1.5 mb-1">
        <span className="text-[9px] text-indigo-500 uppercase tracking-widest">#{item.serialNo}</span>
        <span className="text-[10px] text-gray-700 font-medium">Alignment: {item.alignment}</span>
      </div>
      <div className="grid grid-cols-[1fr_auto_auto] gap-x-2 gap-y-1 text-[10px] items-center">
        <span />
        <span className="text-center font-bold text-indigo-600 min-w-[56px]">E</span>
        <span className="text-center font-bold text-emerald-600 min-w-[56px]">A</span>
        {MEASURE_COLUMNS.map(col => {
          const eVal = item.execution?.[col.key];
          const aVal = item.actual?.[col.key];
          const eStatus = getFieldStatus(item.design?.[col.key], eVal);
          const aStatus = getFieldStatus(item.design?.[col.key], aVal);
          return (
            <React.Fragment key={col.key}>
              <span className="text-gray-500">{col.label}</span>
              <span className={`text-center rounded px-1.5 py-0.5 ${eStatus ? cellClass(eStatus) : 'text-gray-800'}`}>{displayVal(eVal)}</span>
              <span className={`text-center rounded px-1.5 py-0.5 ${aStatus ? cellClass(aStatus) : 'text-gray-800'}`}>{displayVal(aVal)}</span>
            </React.Fragment>
          );
        })}
        <span className="text-gray-500 pt-1 border-t border-gray-100">Excavation</span>
        <span className="text-center pt-1 border-t border-gray-100"><BoolBadge value={item.executionFlags ? item.executionFlags.excavation !== false : null} /></span>
        <span className="text-center pt-1 border-t border-gray-100"><BoolBadge value={item.actualFlags ? item.actualFlags.excavation !== false : null} /></span>
        <span className="text-gray-500">Pipe Laying</span>
        <span className="text-center"><BoolBadge value={item.executionFlags ? item.executionFlags.pipeLaying !== false : null} /></span>
        <span className="text-center"><BoolBadge value={item.actualFlags ? item.actualFlags.pipeLaying !== false : null} /></span>
        <span className="text-gray-500">Back Filling</span>
        <span className="text-center"><BackFillBadge flags={item.executionFlags} type="Execution" /></span>
        <span className="text-center"><BackFillBadge flags={item.actualFlags} type="Actual" /></span>
        <span className="text-gray-500">Valve</span>
        <span className="text-center"><ValveText value={item.executionFlags?.valveName} type="Execution" /></span>
        <span className="text-center"><ValveText value={item.actualFlags?.valveName} type="Actual" /></span>
        <span className="text-gray-500">Status</span>
        <span className="text-center"><BoolBadge value={item.executionFlags ? allStagesDone(item.executionFlags) : null} /></span>
        <span className="text-center"><BoolBadge value={item.actualFlags ? allStagesDone(item.actualFlags) : null} /></span>
      </div>
    </div>
  );

  const gate = projectGate(projRes);
  if (gate) return gate;
  if (!project) {
    return (
      <div className="p-6 space-y-4">
        <button
          onClick={() => project?.isMinor ? navigate(`/pms/auto-comparison/${encodeURIComponent(project.parentProjectNo)}`) : navigate('/pms/projects/new')}
          className="flex items-center gap-2 text-indigo-600 hover:text-indigo-800 text-sm font-semibold"
        >
          <ArrowLeft size={16} /> Back
        </button>
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-8 text-center text-gray-500 text-sm">
          Project not found.
        </div>
      </div>
    );
  }

  return (
    <div className="p-0 sm:p-2 md:p-6 space-y-3 md:space-y-6 flex flex-col h-full min-h-0">
      {/* Back + Search + Legend */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-2 lg:gap-3 w-full px-2 sm:px-0">
        <button
          onClick={() => navigate(`/pms/view-design/${encodeURIComponent(project.serialNo)}`)}
          className="flex items-center gap-2 text-indigo-600 hover:text-indigo-800 text-sm font-semibold w-fit flex-shrink-0"
        >
          <ArrowLeft size={16} /> Back
        </button>

        <div className="flex-1 min-w-0 relative max-w-sm">
          <Search className="absolute left-2.5 top-[9px] md:top-[11px] text-gray-400" size={14} />
          <input
            type="text"
            placeholder="Search alignment..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white border border-gray-300 rounded-lg md:rounded pl-8 pr-2 py-1.5 focus:outline-none focus:border-sky-500 text-xs md:text-sm h-[32px] md:h-[38px]"
          />
        </div>

        <div className="w-40 md:w-48 flex-shrink-0">
          <SearchableDropdown
            options={alignmentOptions}
            value={alignmentFilter}
            onChange={(val) => setAlignmentFilter(val)}
            placeholder="All Alignments"
            height="h-[32px] md:h-[38px]"
          />
        </div>

        <div className="w-40 md:w-48 flex-shrink-0">
          <SearchableDropdown
            options={pipeDiaOptions}
            value={pipeDiaFilter}
            onChange={(val) => setPipeDiaFilter(val)}
            placeholder="All Pipe Dia"
            height="h-[32px] md:h-[38px]"
          />
        </div>

        <div className="flex items-center gap-3 text-[10px] md:text-xs flex-shrink-0 flex-wrap">
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-emerald-100 border border-emerald-300 inline-block" /> Equal</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-red-100 border border-red-300 inline-block" /> Higher than Design</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-yellow-100 border border-yellow-300 inline-block" /> Lower than Design</span>
        </div>
      </div>

      {/* Project Header */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 md:p-5 mx-2 sm:mx-0">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          <div className="flex items-start gap-2 min-w-0">
            <Building2 size={20} className="text-indigo-500 mt-0.5 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] md:text-xs font-bold text-gray-500 uppercase tracking-wide">Project Name</p>
              <p className="text-base md:text-lg text-gray-900 font-bold truncate">{project.originalProjectName || project.projectName}</p>
            </div>
          </div>
          {project.isMinor && (
            <div className="flex items-start gap-2 min-w-0">
              <Tag size={20} className="text-indigo-500 mt-0.5 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] md:text-xs font-bold text-gray-500 uppercase tracking-wide">Minor Name</p>
                <p className="text-base md:text-lg text-indigo-600 font-bold truncate">{project.minorName}</p>
              </div>
            </div>
          )}
          <div className="flex items-start gap-2 min-w-0">
            <Calendar size={20} className="text-indigo-500 mt-0.5 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] md:text-xs font-bold text-gray-500 uppercase tracking-wide">Start Date</p>
              <p className="text-base md:text-lg text-gray-900 font-bold truncate">{project.startDate}</p>
            </div>
          </div>
          <div className="flex items-start gap-2 min-w-0">
            <Calendar size={20} className="text-indigo-500 mt-0.5 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] md:text-xs font-bold text-gray-500 uppercase tracking-wide">Planned End Date</p>
              <p className="text-base md:text-lg text-gray-900 font-bold truncate">{project.plannedEndDate}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-none h-[calc(100vh-140px)] min-h-[420px] bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col mx-2 sm:mx-0">
        <DataTable
          headers={tableHeaders}
          data={displayRows}
          renderRow={renderRow}
          renderCard={renderCard}
          minWidth="1200px"
          stickyColumns={3}
          totalRow={totalRow}
        />
      </div>
    </div>
  );
}
