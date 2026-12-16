import React, { useState } from 'react';
import { useCOD } from '../context/CODContext';
import {
  PieChart,
  FolderKanban,
  TrendingUp,
  Receipt,
  Landmark,
  CreditCard,
  Bell,
  FolderCog,
  UserCircle2,
  Database,
  ChevronLeft,
  ChevronRight,
  Zap,
  ShieldCheck,
} from 'lucide-react';

interface CDOModuleItem {
  id: string;
  label: string;
  sublabel: string;
  icon: React.FC<{ className?: string }>;
  badge?: string;
}

const CDO_MODULES: CDOModuleItem[] = [
  {
    id: 'cdo_resumen',
    label: 'Resumen',
    sublabel: 'Flujo y Saldos por Empresa',
    icon: PieChart,
    badge: 'Global',
  },
  {
    id: 'cdo_proyectos',
    label: 'Proyectos',
    sublabel: 'Dashboard y Expedientes',
    icon: FolderKanban,
    badge: 'Control',
  },
  {
    id: 'cdo_ingresos',
    label: 'Ingresos',
    sublabel: 's/IVA + 16% IVA · Cliente y Cuenta',
    icon: TrendingUp,
    badge: 'Cobros',
  },
  {
    id: 'cdo_egresos',
    label: 'Egresos',
    sublabel: 'Empresa + Cuenta / Tarjeta + OCR',
    icon: Receipt,
    badge: 'Gastos',
  },
  {
    id: 'cdo_bancos',
    label: 'Control Bancario y Efectivo',
    sublabel: 'Cuentas, Cajas y Cruces Empresas',
    icon: Landmark,
    badge: 'Tiempo Real',
  },
  {
    id: 'cdo_prestamos',
    label: 'Préstamos y Tarjetas',
    sublabel: 'Créditos y Desglose por Proyecto',
    icon: CreditCard,
    badge: 'Deuda',
  },
  {
    id: 'cdo_notificaciones',
    label: 'Notificaciones',
    sublabel: 'Autorizaciones Admin ↔ Contadora',
    icon: Bell,
  },
  {
    id: 'cdo_catalogos',
    label: 'Catálogos y Clientes',
    sublabel: 'Clientes, Proyectos, Empresas y Prov.',
    icon: FolderCog,
    badge: 'Control',
  },
  {
    id: 'cdo_perfil',
    label: 'Mi Perfil',
    sublabel: 'Datos personales y contraseña',
    icon: UserCircle2,
    badge: 'Cuenta',
  },
  {
    id: 'cdo_supabase',
    label: 'Supabase',
    sublabel: 'Nube, credenciales y plan Pro',
    icon: Database,
    badge: 'Admin',
  },
];

export const DesktopSidebar: React.FC = () => {
  const {
    activeModule,
    setActiveModule,
    setSelectedProjectId,
    setReturnToProjectId,
    canAccessModule,
    lastSync,
    currentUser,
    unreadNotificationsCount,
    pendingApprovalsCount,
    overdueLoansCount,
    upcomingLoansCount,
  } = useCOD();
  const [collapsed, setCollapsed] = useState(false);

  const currentRole = currentUser?.role ?? 'administracion';
  const roleLabel =
    currentUser?.profileLabel?.trim() || (currentRole === 'admin' ? 'Admin' : 'Administración');
  const notifCount =
    currentRole === 'admin'
      ? Math.max(unreadNotificationsCount, pendingApprovalsCount)
      : unreadNotificationsCount;

  return (
    <aside
      className={`hidden lg:flex flex-col border-r border-slate-200 bg-white transition-all duration-200 shrink-0 ${
        collapsed ? 'w-20' : 'w-72'
      }`}
    >
      <div className="p-3 border-b border-slate-100 flex items-center justify-between">
        {!collapsed && (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 pl-1">
              <span className="text-xs font-black text-[#08264A] uppercase tracking-wider">
                CDO <span className="text-[#00ABD0]">LT</span>
              </span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  currentRole === 'admin'
                    ? 'bg-black text-[#00ABD0]'
                    : 'bg-[#0166FE]/10 text-[#0166FE] border border-[#0166FE]/25'
                }`}
              >
                {roleLabel}
              </span>
            </div>
            <span className="text-[11px] text-slate-500 pl-1 block truncate">
              {currentUser?.fullName || 'Control de proyectos'}
            </span>
          </div>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="p-1.5 rounded-lg text-slate-400 hover:text-[#08264A] hover:bg-slate-100 transition-colors cursor-pointer ml-auto"
          title={collapsed ? 'Expandir menú' : 'Colapsar menú'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      <div className="flex-1 py-3 px-2 space-y-1 overflow-y-auto">
        {CDO_MODULES.filter((mod) => canAccessModule(mod.id)).map((mod) => {
          const Icon = mod.icon;
          const isActive = activeModule === mod.id;
          const isNotif = mod.id === 'cdo_notificaciones';
          const isLoans = mod.id === 'cdo_prestamos';
          const loanAlertsTotal = overdueLoansCount + upcomingLoansCount;
          const dynamicBadge =
            isNotif && notifCount > 0
              ? String(notifCount)
              : isLoans && loanAlertsTotal > 0
              ? `${loanAlertsTotal} venc.`
              : mod.badge;

          return (
            <button
              key={mod.id}
              onClick={() => {
                setReturnToProjectId(null);
                if (mod.id === 'cdo_proyectos') {
                  setSelectedProjectId(null);
                }
                setActiveModule(mod.id);
              }}
              className={`w-full group flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer relative ${
                isActive
                  ? 'bg-[#08264A] text-white shadow-xs font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#08264A]'
              }`}
              title={collapsed ? mod.label : undefined}
            >
              <div className="relative shrink-0">
                <Icon
                  className={`w-5 h-5 ${
                    isActive
                      ? 'text-[#00ABD0]'
                      : 'text-slate-500 group-hover:text-[#0166FE]'
                  }`}
                />
                {collapsed && isNotif && notifCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-600" />
                )}
                {collapsed && isLoans && loanAlertsTotal > 0 && (
                  <span
                    className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full ${
                      overdueLoansCount > 0 ? 'bg-rose-600' : 'bg-[#0166FE]'
                    }`}
                  />
                )}
              </div>

              {!collapsed && (
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs truncate">{mod.label}</span>
                    {dynamicBadge && (
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-md font-bold shrink-0 ${
                          isNotif && notifCount > 0
                            ? 'bg-rose-600 text-white'
                            : isLoans && loanAlertsTotal > 0
                            ? overdueLoansCount > 0
                              ? 'bg-rose-600 text-white'
                              : 'bg-[#0166FE] text-white'
                            : isActive
                            ? 'bg-[#00ABD0]/20 text-[#00ABD0]'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {dynamicBadge}
                      </span>
                    )}
                  </div>
                  <div
                    className={`text-[11px] truncate ${
                      isActive ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {mod.sublabel}
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {!collapsed && lastSync && (
        <div
          className={`p-3 mx-2 mb-3 border rounded-xl ${
            lastSync.isError
              ? 'bg-rose-50 border-rose-200/80'
              : 'bg-emerald-50 border-emerald-200/80'
          }`}
        >
          <div
            className={`flex items-center gap-1.5 text-xs font-bold ${
              lastSync.isError ? 'text-rose-800' : 'text-emerald-800'
            }`}
          >
            <Zap
              className={`w-3.5 h-3.5 ${
                lastSync.isError ? 'text-rose-600' : 'text-emerald-600'
              }`}
            />
            <span>{lastSync.title}</span>
          </div>
          <p
            className={`text-[11px] mt-1 line-clamp-2 ${
              lastSync.isError ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {lastSync.detail}
          </p>
          <div
            className={`mt-1 flex items-center gap-1 text-[10px] font-medium ${
              lastSync.isError ? 'text-rose-600' : 'text-emerald-600'
            }`}
          >
            <ShieldCheck className="w-3 h-3" />
            <span>
              {lastSync.isError ? 'Error al guardar en Supabase' : 'Sincronización en tiempo real'}
            </span>
          </div>
        </div>
      )}

      {!collapsed && (
        <div className="p-3 border-t border-slate-100 text-[11px] text-slate-400 flex items-center justify-between">
          <span className="truncate font-semibold text-[#08264A]/70">CDO LT · {roleLabel}</span>
          <span className="font-mono shrink-0">v3.7</span>
        </div>
      )}
    </aside>
  );
};
export default DesktopSidebar;
