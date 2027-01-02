import React from 'react';
import { Users } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';
import { EmptyState } from '../ui/EmptyState';
import { Field } from '../ui/Field';
import { ScrollRegion } from '../ui/ScrollRegion';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { TicketClassificationCatalogManager } from '../catalogs/TicketClassificationCatalogManager';
import { NonWorkingDaysManager } from '../catalogs/NonWorkingDaysManager';
import type { NonWorkingDay } from '../../../shared/non-working-days.js';
import { can } from '../../utils/roles';
import type {
  CatalogBranch,
  TicketAreaCatalogItem,
  TicketCategoryCatalogItem,
  UserFormState,
  UserItem,
  UserRole,
  UserSession,
} from '../../types/app';
import { USER_ROLE_LABEL, USER_ROLE_PERMISSIONS } from '../../constants/app';
import { normalizeForCompare } from '../../utils/format';

const MANAGER_ROLE_HINT_ID = 'user-form-rol-hint';
const SHARED_ACCOUNT_HINT_ID = 'user-form-compartida-hint';

interface UsersViewProps {
  nonWorkingDays?: NonWorkingDay[];
  saveNonWorkingDays?: (days: NonWorkingDay[]) => Promise<boolean>;
  today?: string;
  canManageUsers: boolean;
  users: UserItem[];
  activeUsersCount: number;
  ticketEligibleUsersCount: number;
  handleCreateUser: (e: React.FormEvent<HTMLFormElement>) => void;
  editingUserId: number | null;
  newUserForm: UserFormState;
  setNewUserForm: React.Dispatch<React.SetStateAction<UserFormState>>;
  userCargoOptions: Array<{ value: string; label: string }>;
  activeBranches: CatalogBranch[];
  formatBranch: (value?: string) => string;
  roleCatalogOptions: Array<{ value: string; label: string }>;
  roleFilterOptions: Array<{ value: string; label: string }>;
  isCreatingUser: boolean;
  resetNewUserForm: () => void;
  sortedUsers: UserItem[];
  userSearchTerm: string;
  setUserSearchTerm: React.Dispatch<React.SetStateAction<string>>;
  userRoleFilter: 'TODOS' | UserRole;
  setUserRoleFilter: React.Dispatch<React.SetStateAction<'TODOS' | UserRole>>;
  userStatusFilter: 'TODOS' | 'ACTIVOS' | 'INACTIVOS';
  setUserStatusFilter: React.Dispatch<React.SetStateAction<'TODOS' | 'ACTIVOS' | 'INACTIVOS'>>;
  userDepartmentFilter: string;
  setUserDepartmentFilter: React.Dispatch<React.SetStateAction<string>>;
  formatCargoFromCatalog: (cargo?: string) => string;
  roleLabelByValue: Record<string, string>;
  rolePermissionsByValue: Record<string, string>;
  sessionUser: UserSession | null;
  userActionLoadingId: number | null;
  handleEditUser: (user: UserItem) => void;
  handleToggleUserActive: (user: UserItem) => Promise<void>;
  handleDeleteUser: (user: UserItem) => Promise<void>;
  ticketAreas: TicketAreaCatalogItem[];
  ticketCategories: TicketCategoryCatalogItem[];
  saveTicketClassificationCatalogs: (areas: TicketAreaCatalogItem[], categories: TicketCategoryCatalogItem[]) => Promise<boolean>;
  applyRetailClassificationCatalogs: () => Promise<boolean>;
}

export const UsersView: React.FC<UsersViewProps> = ({
  nonWorkingDays = [],
  saveNonWorkingDays,
  today = '',
  canManageUsers,
  users,
  activeUsersCount,
  ticketEligibleUsersCount,
  handleCreateUser,
  editingUserId,
  newUserForm,
  setNewUserForm,
  userCargoOptions,
  activeBranches,
  formatBranch,
  roleCatalogOptions,
  roleFilterOptions,
  isCreatingUser,
  resetNewUserForm,
  sortedUsers,
  userSearchTerm,
  setUserSearchTerm,
  userRoleFilter,
  setUserRoleFilter,
  userStatusFilter,
  setUserStatusFilter,
  userDepartmentFilter,
  setUserDepartmentFilter,
  formatCargoFromCatalog,
  roleLabelByValue,
  rolePermissionsByValue,
  sessionUser,
  userActionLoadingId,
  handleEditUser,
  handleToggleUserActive,
  handleDeleteUser,
  ticketAreas,
  ticketCategories,
  saveTicketClassificationCatalogs,
  applyRetailClassificationCatalogs,
}) => {
  // Solo informativo: el cargo nunca otorga permisos; la visibilidad la decide el rol.
  const showManagerRoleHint = normalizeForCompare(newUserForm.departamento || '').includes('gerente') && newUserForm.rol !== 'gerente';

  const cardClass = 'bg-surface border border-border rounded-(--radius-card) shadow-(--shadow-card)';
  const kicker = 'text-xs font-medium tracking-wide text-text-subtle';
  const summaryCards = [
    { label: 'Total de usuarios', value: users.length },
    { label: 'Activos', value: activeUsersCount },
    { label: 'Generan tickets', value: ticketEligibleUsersCount },
  ];
  return (
    <div className="space-y-6">
      {!canManageUsers ? (
        <div className={`${cardClass} p-4 sm:p-6 text-center text-sm text-text-subtle`}>
          Solo administradores pueden gestionar usuarios.
        </div>
      ) : (
        <>
          <TicketClassificationCatalogManager
            areas={ticketAreas}
            categorias={ticketCategories}
            onSave={saveTicketClassificationCatalogs}
            onApplyRetail={applyRetailClassificationCatalogs}
          />
          {saveNonWorkingDays && <NonWorkingDaysManager days={nonWorkingDays} today={today}
            canManage={can(sessionUser?.rol, 'catalogos.manage')} onSave={saveNonWorkingDays} />}
          <div className={`${cardClass} overflow-hidden`}>
            <div className="p-4 sm:p-6 border-b border-border flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <p className={kicker}>Control de accesos</p>
                <h3 className="text-lg font-semibold text-text">Alta de usuarios por cargo</h3>
              </div>
              <span className="text-xs text-text-subtle">
                Usuarios que pueden generar tickets
              </span>
            </div>
            <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
              {summaryCards.map((card) => (
                <div key={card.label} className="rounded-(--radius-card) border border-border bg-surface p-4 sm:p-6">
                  <p className={kicker}>{card.label}</p>
                  <p className="mt-1 text-3xl font-semibold tabular-nums text-text">{card.value}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <form onSubmit={handleCreateUser} className={`lg:col-span-2 ${cardClass} p-4 sm:p-6 space-y-4`}>
              <div>
                <p className={kicker}>{editingUserId !== null ? 'Editar usuario' : 'Nuevo usuario'}</p>
                <h4 className="text-lg font-semibold text-text">{editingUserId !== null ? 'Actualización de cuenta' : 'Registro de cuenta'}</h4>
              </div>
              <Field label="Nombre completo" htmlFor="user-form-nombre">
                <Input
                  id="user-form-nombre"
                  required
                  placeholder="Nombre completo"
                  value={newUserForm.nombre}
                  className="w-full"
                  onChange={(e) => setNewUserForm((prev) => ({ ...prev, nombre: e.target.value }))}
                />
              </Field>
              <Field label="Usuario" htmlFor="user-form-username">
                <Input
                  id="user-form-username"
                  required
                  placeholder="usuario"
                  value={newUserForm.username}
                  className="w-full lowercase"
                  onChange={(e) => setNewUserForm((prev) => ({ ...prev, username: e.target.value }))}
                />
              </Field>
              <Field label="Contraseña" htmlFor="user-form-password">
                <Input
                  id="user-form-password"
                  required={editingUserId === null}
                  type="password"
                  placeholder={editingUserId !== null ? 'Opcional, mínimo 12 caracteres' : 'Mínimo 12 caracteres'}
                  value={newUserForm.password}
                  className="w-full"
                  onChange={(e) => setNewUserForm((prev) => ({ ...prev, password: e.target.value }))}
                />
              </Field>
              {/* Opcional a proposito: obligarlo bloquearia dar de alta a quien no tiene
                  correo de empresa. Sin el, ese usuario simplemente no recibe avisos. */}
              <Field label="Correo (para avisos de tickets)" htmlFor="user-form-email">
                <Input
                  id="user-form-email"
                  type="email"
                  placeholder="correo@empresa.com"
                  value={newUserForm.email}
                  className="w-full lowercase"
                  onChange={(e) => setNewUserForm((prev) => ({ ...prev, email: e.target.value }))}
                />
              </Field>
              <Field label="Cargo" htmlFor="user-form-departamento">
                <Select
                  id="user-form-departamento"
                  required
                  value={newUserForm.departamento}
                  className="w-full"
                  onChange={(e) => setNewUserForm((prev) => ({ ...prev, departamento: e.target.value }))}
                >
                  <option value="">Selecciona cargo...</option>
                  {userCargoOptions.map((cargo) => (
                    <option key={cargo.value} value={cargo.value}>{cargo.label}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Sucursal" htmlFor="user-form-sucursal">
                <Select
                  id="user-form-sucursal"
                  required={newUserForm.rol === 'gerente'}
                  value={newUserForm.sucursal}
                  className="w-full"
                  onChange={(e) => setNewUserForm((prev) => ({ ...prev, sucursal: e.target.value }))}
                >
                  <option value="">Sin sucursal</option>
                  {newUserForm.sucursal && !activeBranches.some((branch) => branch.code === newUserForm.sucursal) && (
                    <option value={newUserForm.sucursal} disabled>{formatBranch(newUserForm.sucursal)} (no disponible)</option>
                  )}
                  {activeBranches.map((branch) => (
                    <option key={branch.code} value={branch.code}>{formatBranch(branch.code)}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Rol" htmlFor="user-form-rol"
                hint={showManagerRoleHint ? <span id={MANAGER_ROLE_HINT_ID}>Este usuario solo verá sus propios tickets. Para que vea los de su sucursal, elige el rol Gerente de sucursal.</span> : undefined}>
                <Select
                  id="user-form-rol"
                  aria-describedby={showManagerRoleHint ? MANAGER_ROLE_HINT_ID : undefined}
                  value={newUserForm.rol}
                  className="w-full"
                  onChange={(e) => setNewUserForm((prev) => ({ ...prev, rol: e.target.value as UserRole }))}
                >
                  {roleCatalogOptions.map((role) => (
                    <option key={role.value} value={role.value}>{role.label}</option>
                  ))}
                </Select>
              </Field>
              <Field hint={<span id={SHARED_ACCOUNT_HINT_ID}>La usan varias personas. Solo un administrador puede cambiar su contraseña.</span>}>
                <Checkbox
                  id="user-form-compartida"
                  aria-describedby={SHARED_ACCOUNT_HINT_ID}
                  checked={newUserForm.cuentaCompartida}
                  className="min-h-11"
                  onChange={(e) => setNewUserForm((prev) => ({ ...prev, cuentaCompartida: e.target.checked }))}
                >
                  Cuenta compartida
                </Checkbox>
              </Field>
              <Button
                variant="primary"
                size="md"
                className="w-full"
                type="submit"
                disabled={isCreatingUser}
              >
                {isCreatingUser ? (editingUserId !== null ? 'Guardando...' : 'Creando...') : (editingUserId !== null ? 'Guardar cambios' : 'Crear usuario')}
              </Button>
              {editingUserId !== null && (
                <Button
                  variant="secondary"
                  size="md"
                  className="w-full"
                  onClick={resetNewUserForm}
                >
                  Cancelar edición
                </Button>
              )}
            </form>

            <div className={`lg:col-span-3 ${cardClass} overflow-hidden`}>
              <div className="p-4 sm:p-6 border-b border-border">
                <div className="flex flex-col gap-4">
                  <div>
                    <h4 className="text-lg font-semibold text-text">Usuarios registrados</h4>
                    <p className="mt-1 text-xs tabular-nums text-text-subtle">
                      Mostrando {sortedUsers.length} de {users.length}
                    </p>
                  </div>
                  <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(12rem,1fr))]">
                    <Field label="Buscar" htmlFor="users-search-filter">
                      <Input
                        id="users-search-filter"
                        variant="filter"
                        value={userSearchTerm}
                        placeholder="Nombre, usuario o cargo"
                        className="w-full"
                        onChange={(e) => setUserSearchTerm(e.target.value)}
                      />
                    </Field>
                    <Field label="Rol" htmlFor="users-role-filter">
                      <Select
                        id="users-role-filter"
                        variant="filter"
                        value={userRoleFilter}
                        className="w-full"
                        onChange={(e) => setUserRoleFilter(e.target.value as 'TODOS' | UserRole)}
                      >
                        <option value="TODOS">Todos los roles</option>
                        {roleFilterOptions.map((role) => (
                          <option key={role.value} value={role.value}>{role.label}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Estado" htmlFor="users-status-filter">
                      <Select
                        id="users-status-filter"
                        variant="filter"
                        value={userStatusFilter}
                        className="w-full"
                        onChange={(e) => setUserStatusFilter(e.target.value as 'TODOS' | 'ACTIVOS' | 'INACTIVOS')}
                      >
                        <option value="TODOS">Todos</option>
                        <option value="ACTIVOS">Activos</option>
                        <option value="INACTIVOS">Inactivos</option>
                      </Select>
                    </Field>
                    <Field label="Cargo" htmlFor="users-department-filter">
                      <Select
                        id="users-department-filter"
                        variant="filter"
                        value={userDepartmentFilter}
                        className="w-full"
                        onChange={(e) => setUserDepartmentFilter(e.target.value)}
                      >
                        <option value="TODOS">Todos los cargos</option>
                        {userCargoOptions.map((cargo) => (
                          <option key={cargo.value} value={cargo.value}>{cargo.label}</option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                </div>
              </div>
              <ScrollRegion aria-label="Tabla de usuarios">
                <table className="w-full text-left min-w-[720px]">
                  <thead className="border-b border-border text-xs font-medium text-text-subtle">
                    <tr>
                      <th className="px-4 py-3">Nombre</th>
                      <th className="px-4 py-3">Usuario</th>
                      <th className="px-4 py-3">Correo</th>
                      <th className="px-4 py-3">Cargo</th>
                      <th className="px-4 py-3">Sucursal</th>
                      <th className="px-4 py-3">Rol</th>
                      <th className="px-4 py-3">Permisos</th>
                      <th className="px-4 py-3">Estado</th>
                      <th className="px-4 py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {sortedUsers.map((user) => (
                      <tr key={`user-${user.id}`} className="hover:bg-surface-hover">
                        <td className="px-4 py-3 text-sm font-medium text-text">{user.nombre}</td>
                        <td className="px-4 py-3 text-sm text-text-muted">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{user.username}</span>
                            {user.cuentaCompartida && <Badge variant="neutral">Compartida</Badge>}
                          </div>
                        </td>
                        {/* Quien no tiene correo no recibe ningun aviso: conviene que se
                            note en la lista, no solo al abrir la ficha. */}
                        <td className="px-4 py-3 text-sm lowercase text-text-muted">
                          {user.email
                            ? user.email
                            : <span className="text-xs normal-case text-warning">Sin correo</span>}
                        </td>
                        <td className="px-4 py-3 text-sm text-text-muted">{formatCargoFromCatalog(user.departamento)}</td>
                        <td className="px-4 py-3"><Badge variant="neutral">{formatBranch(user.sucursal)}</Badge></td>
                        <td className="px-4 py-3">
                          <Badge variant="neutral">{roleLabelByValue[user.rol] || USER_ROLE_LABEL[user.rol]}</Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-text-subtle">{rolePermissionsByValue[user.rol] || USER_ROLE_PERMISSIONS[user.rol]}</td>
                        <td className="px-4 py-3">
                          <Badge variant={user.activo !== false ? 'operativo' : 'baja'}>
                            {user.activo !== false ? 'Activo' : 'Inactivo'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="secondary"
                              type="button"
                              disabled={userActionLoadingId === user.id}
                              onClick={() => handleEditUser(user)}
                              className="px-3 py-1 text-xs"
                            >
                              Editar
                            </Button>
                            <Button
                              variant="secondary"
                              type="button"
                              disabled={userActionLoadingId === user.id || (sessionUser?.id === user.id)}
                              onClick={() => void handleToggleUserActive(user)}
                              className="px-3 py-1 text-xs"
                            >
                              {user.activo !== false ? 'Desactivar' : 'Activar'}
                            </Button>
                            <Button
                              variant="quietDanger"
                              type="button"
                              disabled={userActionLoadingId === user.id || (sessionUser?.id === user.id)}
                              onClick={() => void handleDeleteUser(user)}
                              className="px-3 py-1 text-xs"
                            >
                              Eliminar
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {sortedUsers.length === 0 && (
                      <tr>
                        <td colSpan={9}>
                          <EmptyState
                            title="Sin resultados"
                            description="No se encontraron usuarios para los filtros actuales."
                            icon={<Users size={20} />}
                          />
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </ScrollRegion>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
export default UsersView;
