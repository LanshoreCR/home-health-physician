import { useState, type CSSProperties } from 'react';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';
import { Skeleton } from '../ui/Skeleton';
import { StatusBadge } from '../ui/StatusBadge';
import { formatCreated } from '../api/dates';
import { useLabelFor, useRequestedSourceFilterOptions, useStatusFilterOptions } from '../hooks/useLookups';
import { ALL, nextSort, useBranchOptions, useRequesterOptions, useVisibleRequests } from '../hooks/useListView';
import { Combobox } from '../ui/Combobox';
import type { Sort, SortDir, SortKey } from '../hooks/useListView';
import { CLOSABLE_STATUSES, COMPLETED } from '../data/types';
import type { PhysicianRequestListItem, StatusFilter } from '../data/types';

const DownloadIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
);
const PlusIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
);
const SearchIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--slate-400)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
);

/**
 * Las columnas fijas son las de contenido acotado. Loaded y Patient Status van
 * fijas además para que su header quede en tres y dos líneas: con fr crecerían
 * en pantallas anchas y volverían a ocupar una línea larga.
 */
const COLS = [
  '68px',
  'minmax(96px,1.2fr)',
  '80px',
  'minmax(84px,1fr)',
  '52px',
  'minmax(76px,0.9fr)',
  '56px',
  'minmax(90px,1fr)',
  'minmax(72px,0.8fr)',
  '84px',
  'minmax(96px,1.1fr)',
  'minmax(112px,1.5fr)',
  '88px',
].join(' ');
const COL_GAP = '12px';

/**
 * La tabla scrollea dentro de su propia caja para que el header sticky tenga un
 * contenedor que de verdad se mueva: con el scroll horizontal (< ~1340px) un
 * ancestro con overflow le roba el sticky a la página. Header y filas comparten
 * el mismo scroll, así que quedan alineados al moverse de lado. El tope deja la
 * caja a una pantalla de alto bajo el AppBar, con un piso para ventanas bajas.
 */
const TABLE_MAX_H = 'max(320px, calc(100dvh - var(--appbar-h) - 56px))';

const LOADED_LABEL = 'Loaded to Chart/Closed';

const breakAfterSlash = (text: string) => text.replace('/', '/\u200B');

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'physician', label: 'Physician' },
  { key: 'npi', label: 'NPI' },
  { key: 'branch', label: 'Branch Code' },
  { key: 'degree', label: 'Degree' },
  { key: 'physicianType', label: 'Type' },
  { key: 'vaTricare', label: 'VA/Tricare' },
  { key: 'patientName', label: 'Patient' },
  { key: 'mrn', label: 'MRN' },
  { key: 'patientStatus', label: 'Patient Status' },
  { key: 'requesterName', label: 'Requester' },
  { key: 'status', label: 'Status' },
  { key: 'created', label: 'Created' },
];

const CELL: CSSProperties = { minWidth: 0, overflowWrap: 'anywhere' };
const HEADER_CELL: CSSProperties = { ...CELL, overflowWrap: 'normal' };

interface RequestsListProps {
  requests: PhysicianRequestListItem[];
  totalCount: number;
  exportableCount: number;
  loading: boolean;
  error: string | null;
  search: string;
  onSearchChange: (value: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (value: StatusFilter) => void;
  branchFilter: string;
  onBranchFilterChange: (value: string) => void;
  requestedSourceFilter: string;
  onRequestedSourceFilterChange: (value: string) => void;
  requesterFilter: string;
  onRequesterFilterChange: (value: string) => void;
  sort: Sort;
  onSortChange: (value: Sort) => void;
  branches: string[];
  onOpen: (id: number) => void;
  onNew: () => void;
  onExport: () => void;
  onMarkLoaded: (id: number) => void;
  /** La fila cuyo checkbox está en vuelo, para no mandar el PATCH dos veces. */
  loadingId: number | null;
  canCreate: boolean;
  canExport: boolean;
  canMarkLoaded: boolean;
}

/**
 * RequestsList — portal home. Scannable table of physician requests with
 * status chips, working search + filters, sortable headers, and the New /
 * Export primary actions.
 */
export function RequestsList({
  requests, totalCount, exportableCount, loading, error,
  search, onSearchChange,
  statusFilter, onStatusFilterChange,
  branchFilter, onBranchFilterChange,
  requestedSourceFilter, onRequestedSourceFilterChange,
  requesterFilter, onRequesterFilterChange,
  sort, onSortChange,
  branches,
  onOpen, onNew, onExport, onMarkLoaded, loadingId,
  canCreate, canExport, canMarkLoaded,
}: RequestsListProps) {
  const branchOptions = useBranchOptions(branches);
  const statusOptions = useStatusFilterOptions();
  const requestedSourceOptions = useRequestedSourceFilterOptions();
  const requesterOptions = useRequesterOptions(requests, requesterFilter);
  const visible = useVisibleRequests(requests, branchFilter, requesterFilter, sort);

  /**
   * Con el filtro de Branch o de Requester puesto el conteo del servidor deja de
   * describir lo que se ve, y exportableCount ya no se puede recalcular acá: la
   * fila de lista no trae exportedAt. Así que se muestra lo que sí es cierto.
   */
  const filteredInClient = branchFilter !== ALL || requesterFilter !== ALL;

  return (
    <div style={{ background: 'var(--surface-page)', maxWidth: 'var(--page-max)', margin: '0 auto' }}>
      <div style={{ padding: '28px var(--page-gutter) 36px' }}>
        <header style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: '24px' }}>
          <div>
            <h1 style={{ margin: '0 0 6px', fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: 'var(--fs-page-title)', color: 'var(--text-heading)', letterSpacing: 'var(--ls-tight)' }}>Physician requests</h1>
            <p style={{ margin: 0, fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', color: 'var(--text-muted)' }}>
              {filteredInClient
                ? `${visible.length} requests`
                : `${totalCount} requests · ${exportableCount} ready to export`}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            {canExport && <Button variant="secondary" icon={DownloadIcon} onClick={onExport}>Export to Excel</Button>}
            {canCreate && <Button variant="primary" icon={PlusIcon} onClick={onNew}>New Physician Request</Button>}
          </div>
        </header>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
          <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '340px' }}>
            <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', display: 'flex' }}>{SearchIcon}</span>
            <input
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search physician, patient, requester, MRN or NPI…"
              style={{ width: '100%', height: 'var(--control-h)', padding: '0 12px 0 36px', background: 'var(--surface-card)', border: '1px solid var(--border-field)', borderRadius: 'var(--radius-md)', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', color: 'var(--text-body)', outline: 'none', boxSizing: 'border-box' }}
            />
          </div>
          <FilterSelect label="Status" value={statusFilter} options={statusOptions} onChange={(v) => onStatusFilterChange(v as StatusFilter)} />
          <FilterCombobox label="Branch" value={branchFilter} options={branchOptions} onChange={onBranchFilterChange} />
          <FilterSelect label="Requester" value={requesterFilter} options={requesterOptions} onChange={onRequesterFilterChange} />
          <FilterSelect label="Requested source" value={requestedSourceFilter} options={requestedSourceOptions} onChange={onRequestedSourceFilterChange} />
        </div>

        <div style={{ background: 'var(--surface-card)', border: '1px solid var(--border-card)', borderRadius: 'var(--radius-xl)', overflow: 'auto', maxHeight: TABLE_MAX_H }}>
          <div style={{ minWidth: 'min-content' }}>
            <div style={{ position: 'sticky', top: 0, zIndex: 1, display: 'grid', gridTemplateColumns: COLS, gap: COL_GAP, padding: '14px 24px', background: 'var(--surface-subtle)', borderBottom: '1px solid var(--border-card)', fontFamily: 'var(--font-sans)', fontSize: '11px', fontWeight: 600, letterSpacing: 'var(--ls-eyebrow)', textTransform: 'uppercase', color: 'var(--text-faint)' }}>
              <span style={HEADER_CELL}>{breakAfterSlash(LOADED_LABEL)}</span>
              {COLUMNS.map((column) => (
                <SortHeader
                  key={column.key}
                  label={column.label}
                  active={sort.key === column.key ? sort.dir : null}
                  onClick={() => onSortChange(nextSort(sort, column.key))}
                />
              ))}
            </div>
            {loading && <TableSkeleton />}
            {!loading && error && <TableNotice text={error} tone="error" />}
            {!loading && !error && visible.length === 0 && (
              <TableNotice text="No requests match your filters." />
            )}
            {!loading && !error && visible.map((r, i) => (
              <Row
                key={r.id}
                r={r}
                last={i === visible.length - 1}
                onOpen={onOpen}
                onMarkLoaded={onMarkLoaded}
                busy={loadingId === r.id}
                canMarkLoaded={canMarkLoaded}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function SortHeader({ label, active, onClick }: {
  label: string;
  /** La dirección cuando esta columna manda el orden, null cuando no. */
  active: SortDir | null;
  onClick: () => void;
}) {
  return (
    <span
      onClick={onClick}
      aria-sort={active === null ? 'none' : active === 'asc' ? 'ascending' : 'descending'}
      style={{ ...HEADER_CELL, display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer', userSelect: 'none', color: active === null ? 'inherit' : 'var(--text-label)' }}
    >
      {breakAfterSlash(label)}
      {active !== null && <SortCaret dir={active} />}
    </span>
  );
}

function SortCaret({ dir }: { dir: SortDir }) {
  return (
    <svg
      width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
      style={{ flexShrink: 0, transform: dir === 'asc' ? 'rotate(180deg)' : 'none' }}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function FilterSelect({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  /**
   * El tope de ancho no es estético: un <select> toma su ancho natural del
   * <option> más largo, y branch llega de la base con hasta 255 caracteres, así
   * que sin esto un solo valor largo estira el control y desarma la fila.
   *
   * Lo que el select NO puede llevar es width 0: sin ancho intrínseco los cuatro
   * filtros colapsan al minWidth y truncan todos, incluso los que entraban de
   * sobra. Se deja que cada uno se dimensione por su contenido y que el maxWidth
   * recorte solo al que se pasa — overflow hidden porque text-overflow solo no
   * recorta un select.
   */
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: '180px', maxWidth: '260px', height: 'var(--control-h)', padding: '0 12px', background: 'var(--surface-card)', border: '1px solid var(--border-field)', borderRadius: 'var(--radius-md)', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', color: 'var(--text-body)' }}>
      <span style={{ color: 'var(--text-faint)', whiteSpace: 'nowrap' }}>{label}:</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        title={options.find((o) => o.value === value)?.label ?? value}
        style={{ flex: 1, height: '100%', border: 'none', background: 'transparent', appearance: 'none', WebkitAppearance: 'none', outline: 'none', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', color: 'var(--text-body)', cursor: 'pointer', padding: 0, minWidth: 0, textOverflow: 'ellipsis', whiteSpace: 'nowrap', overflow: 'hidden' }}
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--slate-400)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ pointerEvents: 'none', flexShrink: 0 }}><polyline points="6 9 12 15 18 9" /></svg>
    </div>
  );
}

/**
 * Como FilterSelect pero se escribe para buscar: con cientos de branch codes un
 * <select> obliga a scrollear. Vacío equivale a "All"; la × lo devuelve ahí.
 */
function FilterCombobox({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: '180px', maxWidth: '260px', height: 'var(--control-h)', padding: '0 12px', background: 'var(--surface-card)', border: '1px solid var(--border-field)', borderRadius: 'var(--radius-md)', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', color: 'var(--text-body)' }}>
      <span style={{ color: 'var(--text-faint)', whiteSpace: 'nowrap' }}>{label}:</span>
      <div style={{ flex: 1, minWidth: 0, height: '100%' }}>
        <Combobox
          bare
          value={value === ALL ? '' : value}
          options={options}
          onChange={(next) => onChange(next === '' ? ALL : next)}
          placeholder="All"
        />
      </div>
    </div>
  );
}

const SKELETON_ROWS = 8;
/** Un ancho por columna de COLUMNS, para que las filas fantasma no queden todas iguales. */
const SKELETON_WIDTHS = ['18px', '64%', '52%', '46%', '34%', '58%', '30%', '70%', '48%', '56%', '62%', '78%', '50%'];
const STATUS_COL = 11;

function TableSkeleton() {
  return (
    <>
      {Array.from({ length: SKELETON_ROWS }, (_, row) => (
        <div
          key={row}
          style={{ display: 'grid', gridTemplateColumns: COLS, gap: COL_GAP, padding: '18px 24px', alignItems: 'center', borderBottom: row === SKELETON_ROWS - 1 ? 'none' : '1px solid var(--border-divider)' }}
        >
          {SKELETON_WIDTHS.map((w, col) => (
            col === STATUS_COL
              ? <Skeleton key={col} w={w} h={24} radius="var(--radius-pill)" />
              : <Skeleton key={col} w={w} />
          ))}
        </div>
      ))}
    </>
  );
}

function TableNotice({ text, tone }: { text: string; tone?: 'error' }) {
  return (
    <div style={{ padding: '40px 24px', textAlign: 'center', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', color: tone === 'error' ? 'var(--danger-600)' : 'var(--text-faint)' }}>{text}</div>
  );
}

function Row({ r, last, onOpen, onMarkLoaded, busy, canMarkLoaded }: {
  r: PhysicianRequestListItem;
  last: boolean;
  onOpen: (id: number) => void;
  onMarkLoaded: (id: number) => void;
  busy: boolean;
  canMarkLoaded: boolean;
}) {
  const [hover, setHover] = useState(false);
  const labelFor = useLabelFor();
  return (
    <div
      onClick={() => onOpen(r.id)}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{ display: 'grid', gridTemplateColumns: COLS, gap: COL_GAP, padding: '18px 24px', alignItems: 'center', borderBottom: last ? 'none' : '1px solid var(--border-divider)', background: hover ? '#f8fbff' : 'transparent', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', color: 'var(--text-body)', cursor: 'pointer' }}
    >
      <LoadedCell r={r} busy={busy} canMarkLoaded={canMarkLoaded} onMarkLoaded={onMarkLoaded} />
      <span style={{ ...CELL, fontWeight: 600 }}>{r.first} {r.last}</span>
      <span style={{ ...CELL, fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-mono)', color: 'var(--text-label)' }}>{r.npi}</span>
      <span style={{ ...CELL, fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-mono)', color: 'var(--text-label)' }}>{r.branch}</span>
      <span style={{ ...CELL, color: 'var(--text-label)' }}>{labelFor('degrees', r.degree)}</span>
      <span style={CELL}>{breakAfterSlash(labelFor('physicianTypes', r.physicianType)) || '—'}</span>
      <span style={CELL}>{r.vaTricare ? 'Yes' : '—'}</span>
      <span style={CELL}>{r.patientName}</span>
      <span style={{ ...CELL, fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-mono)', color: 'var(--text-label)' }}>{r.mrn}</span>
      <span style={CELL}>{labelFor('patientStatuses', r.patientStatus)}</span>
      <span style={CELL}>
        {r.requesterName}
        {r.requestedSource && (
          <span style={{ display: 'block', fontSize: 'var(--fs-label)', color: 'var(--text-faint)' }}>
            {labelFor('requestedSources', r.requestedSource)}
          </span>
        )}
      </span>
      <StatusBadge status={r.status} label={labelFor('requestStatuses', r.status)} style={{ minWidth: 0, whiteSpace: 'normal' }} />
      <span style={{ ...CELL, color: 'var(--text-muted)' }}>{formatCreated(r.created)}</span>
    </div>
  );
}

/** El checkbox deshabilitado no dice por qué lo está; el tooltip sí. */
function loadedHint(status: PhysicianRequestListItem['status'], canMarkLoaded: boolean): string {
  if (status === COMPLETED) return 'Already loaded to the chart or closed';
  if (status === 'approved') return 'Available once the approved request is exported to HCHB';
  if (status === 'exportfile') return 'Available once it moves to Imported Into HCHB, 2 hours after export';
  if (!CLOSABLE_STATUSES.includes(status)) return 'Available once the request is denied, duplicated or imported to HCHB';
  if (!canMarkLoaded) return 'You do not have access to change this';
  return 'Mark as loaded to the chart or closed';
}

/**
 * Un solo sentido: se marca desde CLOSABLE_STATUSES y con eso pasa a
 * Completed, que la saca de la lista. Desmarcar no existe — por eso el checkbox
 * de una fila completed queda deshabilitado en vez de volver a ser editable.
 */
function LoadedCell({ r, busy, canMarkLoaded, onMarkLoaded }: {
  r: PhysicianRequestListItem;
  busy: boolean;
  canMarkLoaded: boolean;
  onMarkLoaded: (id: number) => void;
}) {
  const checked = r.status === COMPLETED;
  const disabled = busy || !canMarkLoaded || !CLOSABLE_STATUSES.includes(r.status);
  return (
    <span
      style={{ ...CELL, display: 'flex' }}
      title={loadedHint(r.status, canMarkLoaded)}
      onClick={(e) => e.stopPropagation()}
    >
      <Checkbox
        label=""
        ariaLabel={`${LOADED_LABEL} — ${r.first} ${r.last}`}
        checked={checked}
        disabled={disabled}
        onChange={() => onMarkLoaded(r.id)}
      />
    </span>
  );
}
