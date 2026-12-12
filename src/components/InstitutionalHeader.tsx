import React, { useState } from 'react';
import { useCOD } from '../context/CODContext';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { ExecutivePDFModal } from './ExecutivePDFModal';
import { exportUserManualToPDF } from '../lib/userManualPdf';
import { exportClientUpdateReportPDF } from '../lib/clientUpdateReportPdf';
import { LogOut, Building2, Printer, UserCircle2, Bell, RefreshCw, BookOpen, FileText, Lock } from 'lucide-react';
import { UserRole } from '../types/erp';

const ROLE_NAMES: Record<UserRole, { label: string; badgeClass: string }> = {
  admin: { label: 'Admin', badgeClass: 'bg-amber-400 text-slate-950' },
  administracion: { label: 'Administración', badgeClass: 'bg-blue-500 text-white' },
};

export const InstitutionalHeader: React.FC<{ onToggleSidebar?: () => void }> = () => {
  const [showPDFModal, setShowPDFModal] = useState(false);
  const {
    visibleCompanies,
    canSeeConsolidated,
    canAccessModule,
    selectedCompanyFilter,
    setSelectedCompanyFilter,
    currentUser,
    setActiveModule,
    unreadNotificationsCount,
    pendingApprovalsCount,
    isSyncing,
    refreshFromSupabase,
    logout,
  } = useCOD();

  const currentRole = currentUser?.role ?? null;
  const activeCompanies = visibleCompanies.filter((c) => c.isActive !== false);
  const activeRoleData = currentRole ? ROLE_NAMES[currentRole] : null;
  const bellBadge =
    currentRole === 'admin'
      ? Math.max(unreadNotificationsCount, pendingApprovalsCount)
      : unreadNotificationsCount;

  const handleLogout = () => {
    logout();
  };

  return (
    <header className="sticky top-0 z-30 w-full bg-white border-b border-slate-200 shadow-2xs">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Left: Brand Logo & Empresa Filter */}
        <div className="flex items-center gap-3 sm:gap-6 min-w-0">
          <BrandLogo size="sm" showText={true} />

          <div className="hidden md:flex items-center gap-1.5 pl-4 border-l border-slate-200 text-xs">
            <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
            {!canSeeConsolidated && activeCompanies.length === 1 ? (
              <div
                title="Tu cuenta tiene acceso exclusivo a esta Empresa"
                className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800"
              >
                <Lock className="w-3 h-3 text-slate-500" />
                <span>Empresa: {activeCompanies[0].name}</span>
              </div>
            ) : (
              <select
                value={selectedCompanyFilter}
                onChange={(e) => setSelectedCompanyFilter(e.target.value)}
                title="Filtrar vista por Empresa o Consolidado Grupo"
                className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-hidden focus:border-amber-500 cursor-pointer"
              >
                {canSeeConsolidated && (
                  <option value="ALL">
                    Consolidado Grupo ({activeCompanies.length}{' '}
                    {activeCompanies.length === 1 ? 'Empresa' : 'Empresas'})
                  </option>
                )}
                {activeCompanies.map((c) => (
                  <option key={c.id} value={c.id}>
                    Empresa: {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Right: Notifications Bell, Active User + Role, PDF, PWA Install & Logout */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {currentUser && canAccessModule('cdo_notificaciones') && (
            <button
              type="button"
              onClick={() => setActiveModule('cdo_notificaciones')}
              title="Notificaciones y Autorizaciones"
              className="relative p-2 rounded-lg bg-slate-100 hover:bg-amber-50 text-slate-700 hover:text-amber-700 border border-slate-200 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {bellBadge > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center">
                  {bellBadge}
                </span>
              )}
            </button>
          )}

          {currentUser && activeRoleData && (
            <button
              type="button"
              onClick={() => setActiveModule('cdo_perfil')}
              title="Ir a Mi Perfil y Configuración Personal"
              className="flex items-center gap-2 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
            >
              <UserCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="hidden sm:inline truncate max-w-[140px]">
                {currentUser.fullName}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wide ${activeRoleData.badgeClass}`}
              >
                {activeRoleData.label}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void refreshFromSupabase(false)}
            disabled={isSyncing}
            title="Sincronizar datos en tiempo real con Supabase"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-600 ${isSyncing ? 'animate-spin' : ''}`} />
            <span className="hidden lg:inline">{isSyncing ? 'Sincronizando...' : 'Sincronizar'}</span>
          </button>

          <button
            type="button"
            onClick={() => exportUserManualToPDF()}
            title="Descargar Manual de Usuario completo v3.5 en PDF"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-[#0B2545] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-blue-700" />
            <span className="hidden sm:inline">Manual PDF</span>
          </button>

          <button
            type="button"
            onClick={() => exportClientUpdateReportPDF()}
            title="Descargar Reporte de Cambios v3.5 y Guía Rápida para el Cliente (PDF)"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-emerald-700" />
            <span className="hidden sm:inline">Reporte v3.5 PDF</span>
          </button>

          <button
            onClick={() => setShowPDFModal(true)}
            title="Ver / Imprimir Ficha Técnica en PDF para el Cliente"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-slate-800 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-amber-600" />
            <span className="hidden sm:inline">PDF Cliente</span>
          </button>

          <PWAInstallButton compact={true} />

          <button
            onClick={handleLogout}
            title="Cerrar sesión"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg border border-slate-200 hover:border-red-200 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Cerrar sesión</span>
          </button>
        </div>
      </div>

      <ExecutivePDFModal
        isOpen={showPDFModal}
        onClose={() => setShowPDFModal(false)}
      />
    </header>
  );
};
