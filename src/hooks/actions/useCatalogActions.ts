import { useCallback } from 'react';
import { applyRetailTicketCatalogs, updateTicketClassificationCatalogs, updateNonWorkingDays } from '../../api/catalogs';
import type { NonWorkingDay } from '../../../shared/non-working-days.js';
import type { TicketAreaCatalogItem, TicketCategoryCatalogItem } from '../../types/app';
import type { RefreshAppData, ShowToast } from '../../types/actionDependencies';
import { getApiErrorMessage } from '../../utils/api';

interface UseCatalogActionsProps {
  backendConnected: boolean;
  canManageCatalogs: boolean;
  refreshAppData: RefreshAppData | null;
  showToast: ShowToast;
}

export function useCatalogActions({
  backendConnected,
  canManageCatalogs,
  refreshAppData,
  showToast,
}: UseCatalogActionsProps) {
  const saveTicketClassificationCatalogs = useCallback(async (
    areas: TicketAreaCatalogItem[],
    categorias: TicketCategoryCatalogItem[],
  ): Promise<boolean> => {
    if (!canManageCatalogs) {
      showToast('Solo administradores pueden gestionar catálogos', 'warning');
      return false;
    }
    if (!backendConnected) {
      showToast('Guardar catálogos requiere conexión con el backend', 'warning');
      return false;
    }

    try {
      await updateTicketClassificationCatalogs(areas, categorias);
      await refreshAppData?.({ silent: true, force: true });
      showToast('Catálogos de tickets actualizados', 'success');
      return true;
    } catch (error) {
      showToast(getApiErrorMessage(error) || 'No se pudieron guardar los catálogos', 'error');
      return false;
    }
  }, [backendConnected, canManageCatalogs, refreshAppData, showToast]);

  const applyRetailClassificationCatalogs = useCallback(async (): Promise<boolean> => {
    if (!canManageCatalogs) {
      showToast('Solo administradores pueden gestionar catálogos', 'warning');
      return false;
    }
    if (!backendConnected) {
      showToast('Agregar catálogo retail requiere conexión con el backend', 'warning');
      return false;
    }
    try {
      const { agregadas } = await applyRetailTicketCatalogs();
      await refreshAppData?.({ silent: true, force: true });
      const areas = agregadas.areas.length;
      const categories = agregadas.categorias.length;
      showToast(areas || categories ? `Se agregaron ${areas} áreas y ${categories} categorías` : 'El catálogo ya tenía todo', 'success');
      return true;
    } catch (error) {
      showToast(getApiErrorMessage(error) || 'No se pudo agregar el catálogo retail', 'error');
      return false;
    }
  }, [backendConnected, canManageCatalogs, refreshAppData, showToast]);

  const saveNonWorkingDays = useCallback(async (days: NonWorkingDay[]): Promise<boolean> => {
    if (!canManageCatalogs || !backendConnected) {
      showToast('Guardar días no laborables requiere permiso de administración y conexión con el backend', 'warning');
      return false;
    }
    try {
      await updateNonWorkingDays(days);
      await refreshAppData?.({ silent: true, force: true });
      showToast('Días no laborables actualizados', 'success');
      return true;
    } catch (error) {
      showToast(getApiErrorMessage(error) || 'No se pudieron guardar los días no laborables', 'error');
      return false;
    }
  }, [backendConnected, canManageCatalogs, refreshAppData, showToast]);

  return { saveTicketClassificationCatalogs, applyRetailClassificationCatalogs, saveNonWorkingDays };
}
