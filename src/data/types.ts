export type {
  PhysicianRequest,
  PhysicianRequestListItem,
  RequestDraft,
  RequestStatus,
} from '../api/schemas';

import type { RequestStatus } from '../api/schemas';

/**
 * Espejo de BHS_HHP_REF_RequestStatus.IsExportable, que /lookups todavía no
 * expone: si allá cambia el flag, hay que cambiar esta lista también.
 */
export const EXPORTABLE_STATUSES: RequestStatus[] = ['approved'];

/**
 * Desde donde se puede marcar COMPLETED: ya entró a HCHB, o se cerró sin llegar
 * (denegada o duplicada). Una aprobada no: tiene que pasar por el export (y
 * quedar imported) antes de cerrarse. Espejo de RequestStatuses.IsClosable en
 * la API.
 */
export const CLOSABLE_STATUSES: RequestStatus[] = ['denied', 'duplicate', 'imported'];

/**
 * El final del camino: la request ya quedó cargada en el chart del paciente o
 * se cerró. Solo se llega desde CLOSABLE_STATUSES con el checkbox de la lista,
 * que la esconde; no se ofrece en el dropdown de status ni en el filtro.
 */
export const COMPLETED: RequestStatus = 'completed';

/**
 * Exported to File lo pone solo el export (approved → exportfile) y el scheduler
 * lo pasa a imported dos horas después. No se elige a mano: no sale en el
 * dropdown del detalle, pero sí en el filtro de la lista para encontrarlas.
 * Espejo de RequestStatuses.IsSystemOnly en la API.
 */
export const SYSTEM_STATUSES: RequestStatus[] = ['exportfile'];

/** States that fire a response back to the requester. */
export const TRIGGER_STATUSES: RequestStatus[] = ['denied', 'approved'];

export type StatusFilter = 'all' | RequestStatus;
