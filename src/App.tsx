/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { AlertTriangle, Eye, RefreshCw, X } from 'lucide-react';
import { CODProvider, useCOD } from './context/CODContext';
import { RoleSelectionScreen } from './components/RoleSelectionScreen';
import { InstitutionalHeader } from './components/InstitutionalHeader';
import { DesktopSidebar } from './components/DesktopSidebar';
import { MobileBottomBar } from './components/MobileBottomBar';

import { CODResumenView } from './views/cod/CODResumenView';
import { CODProyectosView } from './views/cod/CODProyectosView';
import { CODIngresosView } from './views/cod/CODIngresosView';
import { CODEgresosView } from './views/cod/CODEgresosView';
import { CODBancosView } from './views/cod/CODBancosView';
import { CODPrestamosView } from './views/cod/CODPrestamosView';
import { CODNotificacionesView } from './views/cod/CODNotificacionesView';
import { CODCatalogosView } from './views/cod/CODCatalogosView';
import { CODPerfilView } from './views/cod/CODPerfilView';

const CDO_TABS = [
  { id: 'cdo_resumen', label: 'RESUMEN' },
  { id: 'cdo_proyectos', label: 'PROYECTOS' },
  { id: 'cdo_ingresos', label: 'INGRESOS' },
  { id: 'cdo_egresos', label: 'EGRESOS' },
  { id: 'cdo_bancos', label: 'CONTROL BANCARIO Y EFECTIVO' },
  { id: 'cdo_prestamos', label: 'PRÉSTAMOS Y TARJETAS' },
  { id: 'cdo_notificaciones', label: 'NOTIFICACIONES' },
  { id: 'cdo_catalogos', label: 'CATÁLOGOS Y CLIENTES' },
  { id: 'cdo_perfil', label: 'MI PERFIL' },
];

const DashboardContent: React.FC = () => {
  const {
    currentUser,
    activeModule,
    setActiveModule,
    setSelectedProjectId,
    canAccessModule,
    isReadOnlyUser,
    unreadNotificationsCount,
    pendingApprovalsCount,
    overdueLoansCount,
    upcomingLoansCount,
    lastSync,
    clearLastSync,
    isSyncing,
    refreshFromSupabase,
  } = useCOD();

  const visibleTabs = CDO_TABS.filter((tab) => canAccessModule(tab.id));

  useEffect(() => {
    if (!currentUser) return;
    if (activeModule && !canAccessModule(activeModule)) {
      const fallback = visibleTabs[0]?.id || 'cdo_perfil';
      setActiveModule(fallback);
    }
  }, [currentUser, activeModule, canAccessModule, visibleTabs, setActiveModule]);

  if (!currentUser) {
    return <RoleSelectionScreen />;
  }

  const effectiveRole = currentUser.role;
  const notifCount =
    effectiveRole === 'admin'
      ? Math.max(unreadNotificationsCount, pendingApprovalsCount)
      : unreadNotificationsCount;

  const handleTabClick = (tabId: string) => {
    if (tabId === 'cdo_proyectos') {
      setSelectedProjectId(null);
    }
    setActiveModule(tabId);
  };

  const renderCDOModule = () => {
    const safeModule = canAccessModule(activeModule)
      ? activeModule
      : visibleTabs[0]?.id || 'cdo_perfil';
    switch (safeModule) {
      case 'cdo_proyectos':
        return <CODProyectosView />;
      case 'cdo_ingresos':
        return <CODIngresosView />;
      case 'cdo_egresos':
        return <CODEgresosView />;
      case 'cdo_bancos':
        return <CODBancosView />;
      case 'cdo_prestamos':
        return <CODPrestamosView />;
      case 'cdo_notificaciones':
        return <CODNotificacionesView />;
      case 'cdo_catalogos':
        return <CODCatalogosView />;
      case 'cdo_perfil':
        return <CODPerfilView />;
      case 'cdo_resumen':
      default:
        return <CODResumenView />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-900 selection:bg-amber-500 selection:text-white">
      <InstitutionalHeader />

      <div className="flex-1 flex overflow-hidden max-w-7xl w-full mx-auto">
        <DesktopSidebar />

        <main className="flex-1 p-4 md:p-6 pb-24 lg:pb-8 overflow-y-auto w-full space-y-4">
          {isReadOnlyUser && (
            <div className="flex items-center gap-2 bg-sky-50 border border-sky-200 text-sky-900 px-3.5 py-2 rounded-xl text-xs font-semibold">
              <Eye className="w-4 h-4 text-sky-600 shrink-0" />
              <span>
                Modo <strong>Solo Consulta</strong> activo para tu cuenta: puedes revisar reportes y exportar Excel/PDF, pero la captura y edición están deshabilitadas.
              </span>
            </div>
          )}

          {lastSync?.isError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 bg-rose-50 border border-rose-300 text-rose-900 px-4 py-3 rounded-2xl shadow-2xs text-xs"
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-black text-rose-950">
                    {lastSync.title} (
                    {new Date(lastSync.timestamp).toLocaleTimeString('es-MX', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    )
                  </div>
                  <div className="text-rose-800 break-words mt-0.5">{lastSync.detail}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void refreshFromSupabase(false)}
                  disabled={isSyncing}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white font-bold rounded-lg cursor-pointer transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>Reintentar / Sincronizar</span>
                </button>
                <button
                  type="button"
                  onClick={clearLastSync}
                  title="Cerrar aviso"
                  className="p-1.5 text-rose-700 hover:bg-rose-100 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2.5">
            {visibleTabs.map((tab) => {
              const isActive =
                activeModule === tab.id || (!activeModule && tab.id === 'cdo_resumen');
              const isNotif = tab.id === 'cdo_notificaciones';
              const isLoans = tab.id === 'cdo_prestamos';
              const loanAlertsTotal = overdueLoansCount + upcomingLoansCount;

              return (
                <button
                  key={tab.id}
                  onClick={() => handleTabClick(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black tracking-wide transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#0B2545] text-white shadow-2xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  {isNotif && notifCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-black leading-tight">
                      {notifCount}
                    </span>
                  )}
                  {isLoans && loanAlertsTotal > 0 && (
                    <span
                      title={
                        overdueLoansCount > 0
                          ? `${overdueLoansCount} vencido(s) · ${upcomingLoansCount} próximo(s)`
                          : `${upcomingLoansCount} próximo(s) a vencer`
                      }
                      className={`px-1.5 py-0.2 rounded-full text-white text-[10px] font-black leading-tight ${
                        overdueLoansCount > 0 ? 'bg-rose-600' : 'bg-amber-600'
                      }`}
                    >
                      {loanAlertsTotal}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {renderCDOModule()}
        </main>
      </div>

      <MobileBottomBar />
    </div>
  );
};

export default function App() {
  return (
    <CODProvider>
      <DashboardContent />
    </CODProvider>
  );
}
