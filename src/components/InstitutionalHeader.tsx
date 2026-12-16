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
  admin: { label: 'Admin', badgeClass: 'bg-[#00ABD0] text-black' },
  administracion: { label: 'Administración', badgeClass: 'bg-[#0166FE] text-white' },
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

  const renderCompanySelector = (isMobileBar = false) => {
    if (!canSeeConsolidated && activeCompanies.length === 1) {
      return (
        <div
          title="Tu cuenta tiene acceso exclusivo a esta Empresa"
          className={`inline-flex items-center gap-1.5 bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#08264A] ${
            isMobileBar ? 'w-full' : 'max-w-[180px] lg:max-w-[230px]'
          }`}
        >
          <Lock className="w-3 h-3 text-[#08264A]/70 shrink-0" />
          <span className="truncate">Empresa: {activeCompanies[0].name}</span>
        </div>
      );
    }

    return (
      <select
        value={selectedCompanyFilter}
        onChange={(e) => setSelectedCompanyFilter(e.target.value)}
        title="Filtrar vista por Empresa o Consolidado Grupo"
        className={`bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#08264A] focus:outline-hidden focus:border-[#0166FE] cursor-pointer truncate ${
          isMobileBar ? 'flex-1 min-w-0' : 'max-w-[160px] lg:max-w-[220px] xl:max-w-[260px]'
        }`}
      >
        {canSeeConsolidated && (
          <option value="ALL">
            Consolidado ({activeCompanies.length}{' '}
            {activeCompanies.length === 1 ? 'Empresa' : 'Empresas'})
          </option>
        )}
        {activeCompanies.map((c) => (
          <option key={c.id} value={c.id}>
            Empresa: {c.name}
          </option>
        ))}
      </select>
    );
  };

  return (
    <header className="sticky top-0 z-30 w-full bg-white border-b border-slate-200 shadow-2xs">
      {/* Thin Top Brand Identity Accent */}
      <div className="h-[3px] w-full bg-gradient-to-r from-[#08264A] via-[#0166FE] to-[#00ABD0]" />

      <div className="max-w-7xl mx-auto px-3 sm:px-5 h-16 lg:h-[72px] flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Full-Size Unencapsulated Brand Logo & Empresa Filter */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setActiveModule('cdo_resumen')}
            title="CDO LT - Control de proyectos"
            className="shrink-0 flex items-center cursor-pointer focus:outline-hidden"
          >
            <BrandLogo size="sm" />
          </button>

          <div className="hidden md:flex items-center gap-1.5 pl-3 border-l border-slate-200 text-xs min-w-0">
            <Building2 className="w-4 h-4 text-[#00ABD0] shrink-0" />
            {renderCompanySelector(false)}
          </div>
        </div>

        {/* Right: Clean Non-Overlapping Responsive Action Bar */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {currentUser && canAccessModule('cdo_notificaciones') && (
            <button
              type="button"
              onClick={() => setActiveModule('cdo_notificaciones')}
              title="Notificaciones y Autorizaciones"
              className="relative p-2 rounded-lg bg-slate-100 hover:bg-[#00ABD0]/15 text-[#08264A] border border-slate-200 hover:border-[#00ABD0]/40 transition-colors cursor-pointer"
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
              title={`${currentUser.fullName} (${profileBadgeText}) — Ir a Mi Perfil`}
              className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 bg-[#08264A] hover:bg-black text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
            >
              <UserCircle2 className="w-4 h-4 text-[#00ABD0] shrink-0" />
              <span className="hidden lg:inline truncate max-w-[110px]">
                {currentUser.fullName}
              </span>
              <span
                className={`hidden sm:inline px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wide max-w-[100px] truncate ${activeRoleData.badgeClass}`}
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
            className="flex items-center gap-1.5 p-2 sm:px-2.5 sm:py-1.5 text-xs font-bold text-[#08264A] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#00ABD0] ${isSyncing ? 'animate-spin' : ''}`} />
            <span className="hidden xl:inline">{isSyncing ? 'Sincronizando...' : 'Sincronizar'}</span>
          </button>

          {/* Consolidated Manuals / Reports / Install Dropdown */}
          <div className="relative" ref={docsMenuRef}>
            <button
              type="button"
              onClick={() => setShowDocsMenu((prev) => !prev)}
              aria-expanded={showDocsMenu}
              title="Manuales PDF, Reportes de Versión e Instalación"
              className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-bold text-[#08264A] bg-[#0166FE]/10 hover:bg-[#0166FE]/15 border border-[#0166FE]/25 rounded-lg transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#0166FE] shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">
                Manuales<span className="hidden lg:inline"> / PDF</span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#0166FE] transition-transform ${
                  showDocsMenu ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showDocsMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50">
                <div className="px-3 py-1.5 border-b border-slate-100">
                  <div className="text-[10px] font-black uppercase tracking-wider text-[#08264A]/60">
                    Documentación CDO LT · v3.9
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowDocsMenu(false);
                    exportUserManualToPDF();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-[#0166FE]/8 flex items-center gap-2.5 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-[#0166FE] shrink-0" />
                  <div>
                    <div className="font-bold text-[#08264A]">Manual de Usuario PDF</div>
                    <div className="text-[10px] text-slate-500">Guía completa actualizada v3.9</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDocsMenu(false);
                    exportClientUpdateReportPDF();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-[#00ABD0]/10 flex items-center gap-2.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#00ABD0] shrink-0" />
                  <div>
                    <div className="font-bold text-[#08264A]">Reporte de Mejoras v3.9 PDF</div>
                    <div className="text-[10px] text-slate-500">Resumen de novedades y guías</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDocsMenu(false);
                    setShowPDFModal(true);
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 flex items-center gap-2.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-[#08264A] shrink-0" />
                  <div>
                    <div className="font-bold text-[#08264A]">Ficha Ejecutiva (Imprimir)</div>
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
            className="flex items-center gap-1.5 p-2 sm:px-2.5 sm:py-1.5 text-xs font-semibold text-slate-700 hover:text-red-700 hover:bg-red-50 rounded-lg border border-slate-200 hover:border-red-200 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline whitespace-nowrap">Salir</span>
          </button>
        </div>
      </div>

      {/* Mobile Compact Empresa Switcher Bar (prevents header crowding on phones) */}
      <div className="md:hidden px-3 py-1.5 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <Building2 className="w-3.5 h-3.5 text-[#00ABD0] shrink-0" />
          {renderCompanySelector(true)}
        </div>
        {currentUser && activeRoleData && (
          <span
            className={`sm:hidden px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wide shrink-0 ${activeRoleData.badgeClass}`}
          >
            {profileBadgeText}
          </span>
        )}
      </div>

      <ExecutivePDFModal
        isOpen={showPDFModal}
        onClose={() => setShowPDFModal(false)}
      />
    </header>
  );
};
