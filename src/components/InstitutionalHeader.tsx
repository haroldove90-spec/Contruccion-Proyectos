import React, { useEffect, useRef, useState } from 'react';
import { useCOD } from '../context/CODContext';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { ExecutivePDFModal } from './ExecutivePDFModal';
import { exportUserManualToPDF } from '../lib/userManualPdf';
import { exportClientUpdateReportPDF } from '../lib/clientUpdateReportPdf';
import {
  LogOut,
  Building2,
  Printer,
  UserCircle2,
  Bell,
  RefreshCw,
  BookOpen,
  FileText,
  Lock,
  ChevronDown,
} from 'lucide-react';
import { UserRole } from '../types/erp';

const ROLE_NAMES: Record<UserRole, { label: string; badgeClass: string }> = {
  admin: { label: 'Admin', badgeClass: 'bg-amber-400 text-slate-950' },
  administracion: { label: 'Administración', badgeClass: 'bg-blue-500 text-white' },
};

export const InstitutionalHeader: React.FC<{ onToggleSidebar?: () => void }> = () => {
  const [showPDFModal, setShowPDFModal] = useState(false);
  const [showDocsMenu, setShowDocsMenu] = useState(false);
  const docsMenuRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (!showDocsMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (docsMenuRef.current && !docsMenuRef.current.contains(e.target as Node)) {
        setShowDocsMenu(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDocsMenu(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [showDocsMenu]);

  const currentRole = currentUser?.role ?? null;
  const activeCompanies = visibleCompanies.filter((c) => c.isActive !== false);
  const activeRoleData = currentRole ? ROLE_NAMES[currentRole] : null;
  const profileBadgeText = currentUser?.profileLabel?.trim() || activeRoleData?.label || '';
  const bellBadge =
    currentRole === 'admin'
      ? Math.max(unreadNotificationsCount, pendingApprovalsCount)
      : unreadNotificationsCount;

  const handleLogout = () => {
    logout();
  };

  return (
    <header className="sticky top-0 z-30 w-full bg-white border-b border-slate-200 shadow-2xs">
      <div className="max-w-7xl mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-3">
        {/* Left: Brand Logo & Empresa Filter */}
        <div className="flex items-center gap-3 min-w-0 flex-1 overflow-hidden">
          <div className="shrink-0">
            <BrandLogo size="sm" showText={true} />
          </div>

          <div className="hidden md:flex items-center gap-1.5 pl-3 border-l border-slate-200 text-xs min-w-0">
            <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
            {!canSeeConsolidated && activeCompanies.length === 1 ? (
              <div
                title="Tu cuenta tiene acceso exclusivo a esta Empresa"
                className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 max-w-[220px]"
              >
                <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                <span className="truncate">Empresa: {activeCompanies[0].name}</span>
              </div>
            ) : (
              <select
                value={selectedCompanyFilter}
                onChange={(e) => setSelectedCompanyFilter(e.target.value)}
                title="Filtrar vista por Empresa o Consolidado Grupo"
                className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-hidden focus:border-amber-500 cursor-pointer max-w-[220px] truncate"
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

        {/* Right: Clean Non-Overlapping Action Bar */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
            >
              <UserCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="hidden sm:inline truncate max-w-[115px]">
                {currentUser.fullName}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wide max-w-[105px] truncate ${activeRoleData.badgeClass}`}
              >
                {profileBadgeText}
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
            <span className="hidden xl:inline">{isSyncing ? 'Sincronizando...' : 'Sincronizar'}</span>
          </button>

          {/* Consolidated Manuals / Reports / Install Dropdown */}
          <div className="relative" ref={docsMenuRef}>
            <button
              type="button"
              onClick={() => setShowDocsMenu((prev) => !prev)}
              aria-expanded={showDocsMenu}
              title="Manuales PDF, Reportes de Versión e Instalación"
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-[#0B2545] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-blue-700 shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">Manuales / PDF</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-blue-700 transition-transform ${
                  showDocsMenu ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showDocsMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50">
                <div className="px-3 py-1.5 border-b border-slate-100">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Documentación y Reportes v3.6
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowDocsMenu(false);
                    exportUserManualToPDF();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-blue-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-blue-700 shrink-0" />
                  <div>
                    <div className="font-bold">Manual de Usuario PDF</div>
                    <div className="text-[10px] text-slate-500">Guía genérica completa v3.6</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDocsMenu(false);
                    exportClientUpdateReportPDF();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-emerald-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                  <div>
                    <div className="font-bold">Reporte de Mejoras v3.6 PDF</div>
                    <div className="text-[10px] text-slate-500">Resumen de novedades y guías</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDocsMenu(false);
                    setShowPDFModal(true);
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-amber-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-amber-600 shrink-0" />
                  <div>
                    <div className="font-bold">Ficha Ejecutiva (Imprimir)</div>
                    <div className="text-[10px] text-slate-500">Resumen imprimible del sistema</div>
                  </div>
                </button>
                <div className="border-t border-slate-100 mt-1 pt-1.5 px-3 pb-1.5">
                  <div className="text-[10px] font-bold text-slate-400 mb-1.5">
                    Acceso Directo (Opcional)
                  </div>
                  <PWAInstallButton compact={false} />
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Cerrar sesión"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg border border-slate-200 hover:border-red-200 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline whitespace-nowrap">Salir</span>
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
