import { useCallback, useMemo } from 'react';
import { toOptions } from '../api/schemas';
import { catalogFrom, labelFrom, useCatalogsStore, type CatalogName } from '../store/catalogs';
import { COMPLETED, EXPORTABLE_STATUSES, SYSTEM_STATUSES } from '../data/types';
import type { RequestStatus } from '../data/types';

/**
 * Tres selectores atómicos y no uno que arme un objeto: zustand v5 compara
 * snapshots por identidad, así que un selector que construye algo nuevo en cada
 * llamada dispara el warning de getSnapshot.
 */
export function useLookups() {
  const lookups = useCatalogsStore((state) => state.lookups);
  const error = useCatalogsStore((state) => state.error);
  const retry = useCatalogsStore((state) => state.refreshLookups);
  return { lookups, error, retry };
}

/**
 * Devuelve el traductor, no un label: las pantallas de detalle y lista tienen
 * diez y tres campos por resolver, y así es una suscripción por componente.
 */
export function useLabelFor() {
  const lookups = useCatalogsStore((state) => state.lookups);
  return useCallback(
    (name: CatalogName, code: string) => labelFrom(lookups, name, code),
    [lookups],
  );
}

/**
 * Antepone el valor actual si el catálogo no lo trae (un status retirado, una
 * specialty de texto libre de antes del dropdown): un <select> sin option que
 * matchee muestra la primera en silencio, y el siguiente click parecería un
 * no-op que en realidad cambia el valor.
 *
 * El useMemo va fuera del selector: zustand v5 compara la referencia del snapshot.
 */
export function useCatalogOptions(name: CatalogName, current?: string) {
  const lookups = useCatalogsStore((state) => state.lookups);
  return useMemo(() => {
    const options = toOptions(catalogFrom(lookups, name));
    if (!current) return options;
    if (options.some((option) => option.value === current)) return options;
    return [{ value: current, label: current }, ...options];
  }, [lookups, name, current]);
}

/**
 * Update Completed (COMPLETED) no se elige a mano: solo lo pone el checkbox
 * Loaded to Chart/Closed de la lista. Por eso no aparece ni en el dropdown del
 * detalle ni en el filtro. La excepción es una request que ya está completed:
 * su status actual se sigue mostrando para que el <select> no mienta.
 *
 * Los SYSTEM_STATUSES (Exported to File) tampoco se eligen a mano, con la misma
 * excepción; a diferencia de completed, sí van en el filtro.
 */
export function useStatusOptions(current?: RequestStatus) {
  const options = useCatalogOptions('requestStatuses', current);
  return useMemo(
    () => options.filter((option) =>
      option.value === current ||
      (option.value !== COMPLETED && !SYSTEM_STATUSES.includes(option.value as RequestStatus))),
    [options, current],
  );
}

export function useStatusFilterOptions() {
  const options = useCatalogOptions('requestStatuses');
  return useMemo(
    () => [{ value: 'all', label: 'All' }, ...options.filter((option) => option.value !== COMPLETED)],
    [options],
  );
}

export function useRequestedSourceFilterOptions() {
  const options = useCatalogOptions('requestedSources');
  return useMemo(() => [{ value: 'all', label: 'All' }, ...options], [options]);
}

/** "A, B, and C" — coma de Oxford, como estaba escrito el copy a mano. */
function joinList(items: string[], conjunction: string): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')}, ${conjunction} ${items[items.length - 1]}`;
}

/**
 * El detalle y el diálogo de export nombran los mismos estatus con distinta
 * conjunción, así que se devuelve el armador y no la frase ya resuelta.
 */
export function useExportableLabels() {
  const labelFor = useLabelFor();
  return useCallback(
    (conjunction: string) =>
      joinList(EXPORTABLE_STATUSES.map((status) => labelFor('requestStatuses', status)), conjunction),
    [labelFor],
  );
}
