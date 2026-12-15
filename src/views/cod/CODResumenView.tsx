import React, { useMemo, useState } from 'react';
import {
  useCOD,
  computeProjectEffectiveSummary,
  computeProjectFeeMetrics,
} from '../../context/CODContext';
import {
  exportTableToExcel,
  exportTableToPDF,
  getCompanyReportBranding,
  RecordDetailField,
} from '../../lib/exportUtils';
import { RecordDetailModal } from '../../components/RecordDetailModal';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Landmark,
  ArrowUpRight,
  ArrowDownLeft,
  Building2,
  Bell,
  Clock,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Eye,
  FolderPlus,
  FolderOpen,
  AlertTriangle,
  ArrowLeftRight,
  Scale,
} from 'lucide-react';

const fmt = (n: number) =>
  n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const CODResumenView: React.FC = () => {
  const {
    currentUser,
    companies,
    visibleCompanies,
    accounts,
    incomes,
    expenses,
    loansCredits,
    interUnitNetPairs,
    costCenters,
    projectAdjustments,
    pendingApprovalsCount,
    overdueLoansCount,
    upcomingLoansCount,
    selectedCompanyFilter,
    isReadOnlyUser,
    canAccessModule,
    setSelectedProjectId,
    setActiveModule,
    setPendingAction,
  } = useCOD();

  const [detailModal, setDetailModal] = useState<{
    title: string;
    subtitle?: string;
    filename: string;
    isActive: boolean;
    extraBadge?: string;
    fields: RecordDetailField[];
  } | null>(null);
  const isAdmin = currentUser?.role === 'admin';

  const activeCompanyObj = useMemo(
    () =>
      selectedCompanyFilter !== 'ALL'
        ? visibleCompanies.find((c) => c.id === selectedCompanyFilter) || null
        : null,
    [selectedCompanyFilter, visibleCompanies]
  );

  const activeCompanies = useMemo(
    () => visibleCompanies.filter((c) => c.isActive !== false),
    [visibleCompanies]
  );

  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.isActive !== false),
    [accounts]
  );

  const activeIncomes = useMemo(
    () => incomes.filter((i) => i.isActive !== false),
    [incomes]
  );

  const authorizedExpenses = useMemo(
    () => expenses.filter((e) => e.isActive !== false && e.approvalStatus === 'autorizado'),
    [expenses]
  );

  const activeCostCenters = useMemo(
    () => costCenters.filter((o) => o.isActive !== false),
    [costCenters]
  );

  // Dynamic metrics per active Empresa (always Montos Reales)
  const companyColumns = useMemo(() => {
    return activeCompanies.map((co) => {
      const coIncomes = activeIncomes.filter((i) => i.companyId === co.id);
      const coExpenses = authorizedExpenses.filter((e) => e.companyId === co.id);
      const coAccounts = activeAccounts.filter((a) => a.companyId === co.id);

      const totalIngresos = coIncomes.reduce((s, i) => s + i.total, 0);
      const totalEgresos = coExpenses.reduce((s, e) => s + e.total, 0);
      const flujoNeto = totalIngresos - totalEgresos;

      const saldoBancos = coAccounts.reduce((s, a) => s + a.currentBalance, 0);
      const saldoInicial = coAccounts.reduce((s, a) => s + a.initialBalance, 0);

      return {
        company: co,
        incomeCount: coIncomes.length,
        expenseCount: coExpenses.length,
        totalIngresos,
        totalEgresos,
        flujoNeto,
        saldoBancos,
        saldoInicial,
      };
    });
  }, [activeCompanies, activeIncomes, authorizedExpenses, activeAccounts]);

  const visibleColumns = useMemo(() => {
    if (selectedCompanyFilter === 'ALL') return companyColumns;
    return companyColumns.filter((c) => c.company.id === selectedCompanyFilter);
  }, [companyColumns, selectedCompanyFilter]);

  const consolidado = useMemo(() => {
    return visibleColumns.reduce(
      (acc, col) => ({
        totalIngresos: acc.totalIngresos + col.totalIngresos,
        totalEgresos: acc.totalEgresos + col.totalEgresos,
        flujoNeto: acc.flujoNeto + col.flujoNeto,
        saldoBancos: acc.saldoBancos + col.saldoBancos,
        incomeCount: acc.incomeCount + col.incomeCount,
        expenseCount: acc.expenseCount + col.expenseCount,
      }),
      {
        totalIngresos: 0,
        totalEgresos: 0,
        flujoNeto: 0,
        saldoBancos: 0,
        incomeCount: 0,
        expenseCount: 0,
      }
    );
  }, [visibleColumns]);

  const activeLoansTotal = useMemo(() => {
    return loansCredits
      .filter(
        (l) =>
          l.isActive !== false &&
          (selectedCompanyFilter === 'ALL' ||
            l.companyId === selectedCompanyFilter ||
            Boolean(l.isUniversal)) &&
          l.status === 'activo'
      )
      .reduce((s, l) => s + l.remainingAmount, 0);
  }, [loansCredits, selectedCompanyFilter]);

  const visibleInterUnitPairs = useMemo(() => {
    return interUnitNetPairs.filter((p) => {
      if (p.netOwed <= 0.009) return false;
      if (selectedCompanyFilter === 'ALL') return true;
      return (
        p.lenderCompanyId === selectedCompanyFilter ||
        p.borrowerCompanyId === selectedCompanyFilter
      );
    });
  }, [interUnitNetPairs, selectedCompanyFilter]);

  // Gasto acumulado por Obra (Centro de Costos) - Montos Reales (excluyendo retiros de honorarios para no duplicar cálculo)
  const costCenterSummary = useMemo(() => {
    return activeCostCenters
      .map((obra) => {
        const companyName = obra.companyId
          ? companies.find((c) => c.id === obra.companyId)?.name || 'Sin Empresa fija'
          : 'Multi-empresa';
        const obraAllAuth = authorizedExpenses.filter(
          (e) =>
            e.projectId === obra.id &&
            (selectedCompanyFilter === 'ALL' || e.companyId === selectedCompanyFilter)
        );
        const obraExpenses = obraAllAuth.filter((e) => e.expenseKind !== 'retiro_honorarios');
        const obraFeeWithdrawals = obraAllAuth
          .filter((e) => e.expenseKind === 'retiro_honorarios')
          .reduce((s, e) => s + e.total, 0);
        const spent = obraExpenses.reduce((s, e) => s + e.total, 0);
        const eff = computeProjectEffectiveSummary(obra, projectAdjustments);
        const feeMetrics = computeProjectFeeMetrics(
          obra,
          eff.effectiveCostBudget,
          spent,
          eff.effectiveContractValue,
          obraFeeWithdrawals
        );
        return {
          obra,
          companyName,
          count: obraExpenses.length,
          spent,
          obraFeeWithdrawals,
          effectiveCostBudget: eff.effectiveCostBudget,
          feeMetrics,
        };
      })
      .filter(
        (item) =>
          selectedCompanyFilter === 'ALL' ||
          item.obra.companyId === selectedCompanyFilter ||
          !item.obra.companyId ||
          item.count > 0
      );
  }, [activeCostCenters, companies, authorizedExpenses, projectAdjustments, selectedCompanyFilter]);

  // Indirect / Office expenses (no project assigned) - separated from Retiros de Honorarios/Utilidad
  const indirectExpensesSummary = useMemo(() => {
    const companyScoped = authorizedExpenses.filter(
      (e) => selectedCompanyFilter === 'ALL' || e.companyId === selectedCompanyFilter
    );
    const realOfficeRows = companyScoped.filter(
      (e) => !e.projectId && e.expenseKind !== 'retiro_honorarios'
    );
    const feeWithdrawalRows = companyScoped.filter((e) => e.expenseKind === 'retiro_honorarios');
    const officeOnlyFeeWithdrawals = feeWithdrawalRows.filter((e) => !e.projectId);

    const realOfficeSpent = realOfficeRows.reduce((s, e) => s + e.total, 0);
    const feeWithdrawalsSpent = feeWithdrawalRows.reduce((s, e) => s + e.total, 0);
    const officeFeeWithdrawalsSpent = officeOnlyFeeWithdrawals.reduce((s, e) => s + e.total, 0);
    const totalIndirectsWithFees =
      Math.round((realOfficeSpent + feeWithdrawalsSpent) * 100) / 100;

    return {
      count: realOfficeRows.length,
      spent: realOfficeSpent,
      feeWithdrawalsCount: feeWithdrawalRows.length,
      feeWithdrawalsSpent,
      officeFeeWithdrawalsSpent,
      totalIndirectsWithFees,
    };
  }, [authorizedExpenses, selectedCompanyFilter]);

  // Consolidated Honorarios Reconocibles vs. Indirectos Reales de Oficina (Fuera de Honorarios)
  const honorariosSummary = useMemo(() => {
    const totalForecast = costCenterSummary.reduce(
      (s, r) => s + r.feeMetrics.forecastFeeAmount,
      0
    );
    const totalRecognized = costCenterSummary.reduce(
      (s, r) => s + r.feeMetrics.recognizedFeeAmount,
      0
    );
    const totalWithdrawn = costCenterSummary.reduce(
      (s, r) => s + r.feeMetrics.withdrawnFeeAmount,
      0
    );
    const totalAvailable = costCenterSummary.reduce(
      (s, r) => s + r.feeMetrics.availableToWithdraw,
      0
    );
    const officeExpenses = indirectExpensesSummary.spent;
    const feeWithdrawalsSpent = indirectExpensesSummary.feeWithdrawalsSpent;
    const totalIndirectsWithFees = indirectExpensesSummary.totalIndirectsWithFees;
    const netCoverage = Math.round((totalRecognized - officeExpenses) * 100) / 100;
    const configuredProjectsCount = costCenterSummary.filter(
      (r) => r.feeMetrics.forecastFeeAmount > 0
    ).length;

    return {
      totalForecast,
      totalRecognized,
      totalWithdrawn,
      totalAvailable,
      officeExpenses,
      feeWithdrawalsSpent,
      totalIndirectsWithFees,
      netCoverage,
      configuredProjectsCount,
    };
  }, [costCenterSummary, indirectExpensesSummary]);

  const buildResumenExportConfig = () => {
    const columns = [
      { header: 'Concepto', key: 'concepto', width: 32 },
      ...visibleColumns.map((col) => ({
        header: col.company.name,
        key: col.company.id,
        format: 'currency' as const,
        width: 20,
      })),
      {
        header: 'CONSOLIDADO GLOBAL',
        key: 'consolidado',
        format: 'currency' as const,
        width: 22,
      },
    ];

    const makeRow = (
      concepto: string,
      getter: (col: (typeof visibleColumns)[number]) => number,
      totalVal: number
    ) => {
      const r: Record<string, string | number> = { concepto, consolidado: totalVal };
      visibleColumns.forEach((col) => {
        r[col.company.id] = getter(col);
      });
      return r;
    };

    return {
      ...getCompanyReportBranding(activeCompanyObj),
      filename: 'CDO_Resumen_Consolidado',
      sheetName: 'Resumen Consolidado',
      title: 'Resumen Financiero Consolidado',
      subtitle: 'Montos Reales Sincronizados en Tiempo Real',
      kpis: [
        { label: 'Total Ingresos', value: `$${fmt(consolidado.totalIngresos)}` },
        { label: 'Total Egresos', value: `$${fmt(consolidado.totalEgresos)}` },
        { label: 'Flujo Neto', value: `$${fmt(consolidado.flujoNeto)}` },
        { label: 'Saldo Bancos y Efectivo', value: `$${fmt(consolidado.saldoBancos)}` },
      ],
      columns,
      rows: [
        makeRow('TOTAL DE INGRESOS (Cobros)', (c) => c.totalIngresos, consolidado.totalIngresos),
        makeRow('TOTAL DE EGRESOS (Gastos / Compras)', (c) => c.totalEgresos, consolidado.totalEgresos),
        makeRow('FLUJO DE CAJA NETO', (c) => c.flujoNeto, consolidado.flujoNeto),
        makeRow('SALDO EN BANCOS Y EFECTIVO', (c) => c.saldoBancos, consolidado.saldoBancos),
      ],
    };
  };

  const handleExportHonorarios = (format: 'excel' | 'pdf') => {
    const fn = format === 'excel' ? exportTableToExcel : exportTableToPDF;
    fn({
      ...getCompanyReportBranding(activeCompanyObj),
      filename: 'CDO_Honorarios_vs_Oficina',
      sheetName: 'Honorarios vs Oficina',
      title: 'Honorarios Reconocibles de Obra vs. Gastos de Oficina',
      subtitle: `Proporcional a lo erogado · Gastos Oficina: $${fmt(honorariosSummary.officeExpenses)} · Cobertura Neta: $${fmt(honorariosSummary.netCoverage)}`,
      orientation: 'landscape',
      kpis: [
        { label: 'Honorario Pronosticado', value: `$${fmt(honorariosSummary.totalForecast)}` },
        { label: 'Reconocible Hoy', value: `$${fmt(honorariosSummary.totalRecognized)}` },
        { label: 'Gastos de Oficina', value: `$${fmt(honorariosSummary.officeExpenses)}` },
        { label: 'Cobertura Neta', value: `$${fmt(honorariosSummary.netCoverage)}` },
      ],
      columns: [
        { header: 'Proyecto / Obra', key: 'name', width: 28 },
        { header: 'Empresa', key: 'company', width: 20 },
        { header: 'Presupuesto Costo', key: 'budget', format: 'currency', width: 16 },
        { header: 'Erogado Real', key: 'spent', format: 'currency', width: 16 },
        { header: '% Avance', key: 'progress', width: 11 },
        { header: 'Honorario Pronosticado', key: 'forecast', format: 'currency', width: 18 },
        { header: 'Reconocible Hoy', key: 'recognized', format: 'currency', width: 16 },
        { header: 'Retirado', key: 'withdrawn', format: 'currency', width: 15 },
        { header: 'Por Retirar', key: 'available', format: 'currency', width: 15 },
      ],
      rows: costCenterSummary.map((r) => ({
        name: r.obra.name,
        company: r.companyName,
        budget: r.effectiveCostBudget,
        spent: r.spent,
        progress: `${r.feeMetrics.progressPct.toFixed(1)}%`,
        forecast: r.feeMetrics.forecastFeeAmount,
        recognized: r.feeMetrics.recognizedFeeAmount,
        withdrawn: r.feeMetrics.withdrawnFeeAmount,
        available: r.feeMetrics.availableToWithdraw,
      })),
      summaryRow: {
        name: 'TOTAL OBRAS ACTIVAS',
        budget: costCenterSummary.reduce((s, r) => s + r.effectiveCostBudget, 0),
        spent: costCenterSummary.reduce((s, r) => s + r.spent, 0),
        forecast: honorariosSummary.totalForecast,
        recognized: honorariosSummary.totalRecognized,
        withdrawn: honorariosSummary.totalWithdrawn,
        available: honorariosSummary.totalAvailable,
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* Pending Approvals Alert Banner */}
      {pendingApprovalsCount > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-xs text-amber-950">
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Hay <strong>{pendingApprovalsCount}</strong> solicitud(es) de egresos / préstamos pendientes de autorización del Admin (aún no descontadas de bancos).
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('cdo_notificaciones')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl cursor-pointer self-start"
          >
            <Bell className="w-3.5 h-3.5 text-amber-400" />
            <span>{isAdmin ? 'Revisar y Autorizar' : 'Ver Notificaciones'}</span>
          </button>
        </div>
      )}

      {/* Loan / Credit Card Due-Date Alert Banner */}
      {(overdueLoansCount > 0 || upcomingLoansCount > 0) && (
        <div
          className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            overdueLoansCount > 0
              ? 'bg-rose-50 border-rose-300 text-rose-950'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 ${
                overdueLoansCount > 0 ? 'text-rose-600' : 'text-amber-600'
              }`}
            />
            <span>
              <strong>Alertas de Vencimiento en Préstamos / Tarjetas:</strong>{' '}
              {overdueLoansCount > 0 && (
                <span>
                  <strong>{overdueLoansCount}</strong> vencido(s)
                </span>
              )}
              {overdueLoansCount > 0 && upcomingLoansCount > 0 ? ' y ' : ''}
              {upcomingLoansCount > 0 && (
                <span>
                  <strong>{upcomingLoansCount}</strong> próximo(s) a vencer en los próximos 7 días
                </span>
              )}
              .
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('cdo_prestamos')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-white text-xs font-bold rounded-xl cursor-pointer self-start ${
              overdueLoansCount > 0
                ? 'bg-rose-700 hover:bg-rose-800'
                : 'bg-amber-700 hover:bg-amber-800'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Revisar Préstamos →</span>
          </button>
        </div>
      )}

      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
            Resumen Financiero Consolidado
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Montos Reales sincronizados en tiempo real por Empresa y Consolidado Global
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isReadOnlyUser && canAccessModule('cdo_ingresos') && (
            <button
              onClick={() => setActiveModule('cdo_ingresos')}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>+ Ingreso</span>
            </button>
          )}

          {!isReadOnlyUser && canAccessModule('cdo_egresos') && (
            <button
              onClick={() => setActiveModule('cdo_egresos')}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              <ArrowUpRight className="w-3.5 h-3.5 text-amber-400" />
              <span>+ Egreso</span>
            </button>
          )}

          {!isReadOnlyUser && canAccessModule('cdo_bancos') && (
            <button
              type="button"
              onClick={() => {
                setPendingAction({ type: 'open_interunit_transfer' });
                setActiveModule('cdo_bancos');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-violet-50 hover:bg-violet-100 text-violet-900 border border-violet-200 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              title="Registrar préstamo o cruce de fondos entre dos Empresas"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-violet-700" />
              <span>Cruce Empresas</span>
            </button>
          )}

          {canAccessModule('cdo_prestamos') && (
            <button
              onClick={() => setActiveModule('cdo_prestamos')}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Préstamos (${fmt(activeLoansTotal)})</span>
            </button>
          )}

          {canAccessModule('cdo_catalogos') && (
            <>
              <button
                type="button"
                onClick={() => {
                  setPendingAction({ type: 'open_catalog_tab', tab: 'empresas' });
                  setActiveModule('cdo_catalogos');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                title="Administrar, editar o agregar Empresas"
              >
                <Building2 className="w-3.5 h-3.5 text-amber-700" />
                <span>Empresas</span>
              </button>

              <button
                onClick={() => setActiveModule('cdo_catalogos')}
                className="inline-flex items-center gap-1 px-3 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                <span>Catálogos</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => exportTableToExcel(buildResumenExportConfig())}
            className="inline-flex items-center gap-1 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={() => exportTableToPDF(buildResumenExportConfig())}
            className="inline-flex items-center gap-1 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Empty State Banner when starting from Zero */}
      {activeCompanies.length === 0 && (
        <div className="bg-white border-2 border-dashed border-amber-300 rounded-2xl p-6 text-center space-y-2.5">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
            <FolderPlus className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-black text-slate-900">
            Sistema listo en cero — sin datos de muestra
          </h3>
          <p className="text-xs text-slate-500 max-w-lg mx-auto">
            Comienza dando de alta tus Empresas, Cuentas (Bancos y Efectivo), Clientes y Proyectos reales desde el módulo de Catálogos. Todo se guardará directamente en Supabase.
          </p>
          <button
            type="button"
            onClick={() => setActiveModule('cdo_catalogos')}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#08264A] hover:bg-black text-white text-xs font-bold rounded-xl cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
            <span>Ir a Catálogos para comenzar</span>
          </button>
        </div>
      )}

      {/* KPI Strip (Montos Reales) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>TOTAL DE INGRESOS (Cobros)</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-700 font-mono tabular-nums">
            ${fmt(consolidado.totalIngresos)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {consolidado.incomeCount} cobros registrados · Montos Reales
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>TOTAL DE EGRESOS (Gastos / Compras)</span>
            <TrendingDown className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-rose-700 font-mono tabular-nums">
            ${fmt(consolidado.totalEgresos)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {consolidado.expenseCount} egresos autorizados · obra y oficina
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>FLUJO DE CAJA NETO</span>
            <Wallet className="w-4 h-4 text-blue-600" />
          </div>
          <div
            className={`mt-2 text-2xl font-black font-mono tabular-nums ${
              consolidado.flujoNeto >= 0 ? 'text-slate-900' : 'text-rose-700'
            }`}
          >
            ${fmt(consolidado.flujoNeto)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Fórmula: Ingresos − Egresos (Flujo real)
          </div>
        </div>

        <div className="bg-slate-900 text-white border border-slate-800 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>SALDO EN BANCOS Y EFECTIVO</span>
            <Landmark className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-amber-400 font-mono tabular-nums">
            ${fmt(consolidado.saldoBancos)}
          </div>
          <button
            onClick={() => setActiveModule('cdo_bancos')}
            className="mt-1 text-[11px] text-slate-300 hover:text-amber-300 underline cursor-pointer"
          >
            Ver conciliación por banco y efectivo →
          </button>
        </div>
      </div>

      {/* Main Consolidated Matrix Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70">
          <h2 className="text-sm font-black text-[#08264A] uppercase tracking-wide">
            RESUMEN FINANCIERO CONSOLIDADO (SINCRONIZADO EN TIEMPO REAL)
          </h2>
          <span className="text-[11px] font-mono font-semibold text-slate-500">
            Vista: Montos Reales (Flujo efectivo y bancario)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-[#08264A] text-white text-xs">
                <th className="py-3 px-4 text-left font-bold min-w-[240px]">Concepto</th>
                {visibleColumns.map((col) => (
                  <th key={col.company.id} className="py-3 px-4 text-right font-bold min-w-[170px]">
                    {col.company.name}
                  </th>
                ))}
                <th className="py-3 px-4 text-right font-black bg-[#061830] text-amber-300 min-w-[180px]">
                  CONSOLIDADO GLOBAL
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
              <tr className="hover:bg-slate-50/80 transition-colors">
                <td className="py-3.5 px-4 font-semibold text-slate-800">
                  TOTAL DE INGRESOS (Cobros)
                </td>
                {visibleColumns.map((col) => (
                  <td
                    key={col.company.id}
                    className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700"
                  >
                    ${fmt(col.totalIngresos)}
                  </td>
                ))}
                <td className="py-3.5 px-4 text-right font-mono tabular-nums font-black text-emerald-800 bg-emerald-50/50">
                  ${fmt(consolidado.totalIngresos)}
                </td>
              </tr>

              <tr className="hover:bg-slate-50/80 transition-colors">
                <td className="py-3.5 px-4 font-semibold text-slate-800">
                  TOTAL DE EGRESOS (Gastos / Compras)
                </td>
                {visibleColumns.map((col) => (
                  <td
                    key={col.company.id}
                    className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-rose-700"
                  >
                    ${fmt(col.totalEgresos)}
                  </td>
                ))}
                <td className="py-3.5 px-4 text-right font-mono tabular-nums font-black text-rose-800 bg-rose-50/50">
                  ${fmt(consolidado.totalEgresos)}
                </td>
              </tr>

              <tr className="bg-slate-50/70 hover:bg-slate-100/70 transition-colors">
                <td className="py-3.5 px-4 font-bold text-slate-900">
                  FLUJO DE CAJA NETO
                </td>
                {visibleColumns.map((col) => (
                  <td
                    key={col.company.id}
                    className={`py-3.5 px-4 text-right font-mono tabular-nums font-bold ${
                      col.flujoNeto >= 0 ? 'text-slate-900' : 'text-rose-700'
                    }`}
                  >
                    ${fmt(col.flujoNeto)}
                  </td>
                ))}
                <td
                  className={`py-3.5 px-4 text-right font-mono tabular-nums font-black bg-slate-100 ${
                    consolidado.flujoNeto >= 0 ? 'text-slate-950' : 'text-rose-700'
                  }`}
                >
                  ${fmt(consolidado.flujoNeto)}
                </td>
              </tr>

              <tr className="bg-amber-50/40 hover:bg-amber-50/70 transition-colors">
                <td className="py-4 px-4 font-black text-slate-900">
                  SALDO EN BANCOS Y EFECTIVO
                </td>
                {visibleColumns.map((col) => (
                  <td
                    key={col.company.id}
                    className="py-4 px-4 text-right font-mono tabular-nums font-black text-[#08264A]"
                  >
                    ${fmt(col.saldoBancos)}
                  </td>
                ))}
                <td className="py-4 px-4 text-right font-mono tabular-nums font-black text-[#08264A] bg-[#00ABD0]/15">
                  ${fmt(consolidado.saldoBancos)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Honorarios Reconocibles de Obra vs. Gastos de Oficina (Proporcional a lo Erogado) */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#08264A]" />
            <div>
              <h2 className="text-xs sm:text-sm font-black text-[#08264A] uppercase tracking-wide">
                Honorarios Reconocibles de Obra vs. Gastos de Oficina
              </h2>
              <p className="text-[11px] text-slate-500">
                Cálculo automático proporcional a lo erogado real en cada proyecto (Erogado ÷ Presupuesto Costo × Honorario Pronosticado)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleExportHonorarios('excel')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-lg cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportHonorarios('pdf')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold rounded-lg cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Honorarios Pronosticados
              </div>
              <div className="text-lg font-black font-mono text-slate-900 mt-1">
                ${fmt(honorariosSummary.totalForecast)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {honorariosSummary.configuredProjectsCount} de {costCenterSummary.length} obra(s) configurada(s)
              </div>
            </div>

            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                Honorario Reconocible Hoy
              </div>
              <div className="text-lg font-black font-mono text-emerald-800 mt-1">
                ${fmt(honorariosSummary.totalRecognized)}
              </div>
              <div className="text-[10px] text-emerald-700 mt-0.5">
                Retirado: ${fmt(honorariosSummary.totalWithdrawn)} · Por retirar: ${fmt(honorariosSummary.totalAvailable)}
              </div>
            </div>

            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-900">
                Indirectos Reales de Oficina (Sin Honorarios)
              </div>
              <div className="text-lg font-black font-mono text-amber-900 mt-1">
                ${fmt(honorariosSummary.officeExpenses)}
              </div>
              <div className="text-[10px] text-amber-800 mt-0.5">
                {indirectExpensesSummary.count} gasto(s) fijos de oficina · excluye retiros
              </div>
            </div>

            <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-900">
                Retiros de Honorarios / Utilidades
              </div>
              <div className="text-lg font-black font-mono text-sky-900 mt-1">
                ${fmt(honorariosSummary.feeWithdrawalsSpent)}
              </div>
              <div className="text-[10px] text-sky-800 mt-0.5">
                {indirectExpensesSummary.feeWithdrawalsCount} retiro(s) en bancos · Total con oficina: ${fmt(honorariosSummary.totalIndirectsWithFees)}
              </div>
            </div>

            <div
              className={`rounded-xl p-3.5 border ${
                honorariosSummary.netCoverage >= 0
                  ? 'bg-[#08264A] border-slate-800 text-white'
                  : 'bg-rose-50 border-rose-300 text-rose-950'
              }`}
            >
              <div
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  honorariosSummary.netCoverage >= 0 ? 'text-[#00ABD0]' : 'text-rose-700'
                }`}
              >
                Utilidad Neta Real (Reconocible − Oficina Real)
              </div>
              <div
                className={`text-lg font-black font-mono mt-1 ${
                  honorariosSummary.netCoverage >= 0 ? 'text-white' : 'text-rose-700'
                }`}
              >
                {honorariosSummary.netCoverage >= 0 ? '+' : '-'}$
                {fmt(Math.abs(honorariosSummary.netCoverage))}
              </div>
              <div
                className={`text-[10px] mt-0.5 ${
                  honorariosSummary.netCoverage >= 0 ? 'text-slate-300' : 'text-rose-700'
                }`}
              >
                {honorariosSummary.netCoverage >= 0
                  ? 'Utilidad real tras cubrir indirectos fijos de oficina'
                  : 'Indirectos reales de oficina exceden honorario reconocible'}
              </div>
            </div>
          </div>

          {costCenterSummary.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <th className="py-2.5 px-3 text-left font-bold">Proyecto / Obra</th>
                    <th className="py-2.5 px-3 text-right font-bold">Presupuesto Costo</th>
                    <th className="py-2.5 px-3 text-right font-bold">Erogado Real</th>
                    <th className="py-2.5 px-3 text-center font-bold">% Avance</th>
                    <th className="py-2.5 px-3 text-right font-bold">Hon. Pronosticado</th>
                    <th className="py-2.5 px-3 text-right font-black text-emerald-800">Reconocible Hoy</th>
                    <th className="py-2.5 px-3 text-right font-bold">Retirado</th>
                    <th className="py-2.5 px-3 text-right font-black text-[#08264A]">Por Retirar</th>
                    <th className="py-2.5 px-3 text-center font-bold">Configurar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {costCenterSummary.map((row) => {
                    const fm = row.feeMetrics;
                    return (
                      <tr key={row.obra.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{row.obra.name}</div>
                          <div className="text-[10px] text-slate-500">{row.companyName}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                          {row.effectiveCostBudget > 0 ? `$${fmt(row.effectiveCostBudget)}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-rose-700">
                          ${fmt(row.spent)}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-bold text-[11px]">
                            {fm.progressPct.toFixed(1)}%
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                          {fm.forecastFeeAmount > 0 ? `$${fmt(fm.forecastFeeAmount)}` : (
                            <span className="text-[10px] text-slate-400 font-sans">Sin definir</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-black text-emerald-700">
                          ${fmt(fm.recognizedFeeAmount)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                          ${fmt(fm.withdrawnFeeAmount)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-black text-[#08264A]">
                          ${fmt(fm.availableToWithdraw)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProjectId(row.obra.id);
                              setActiveModule('cdo_proyectos');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#08264A] hover:bg-black text-[#00ABD0] text-[10px] font-bold rounded-lg cursor-pointer"
                          >
                            <span>Abrir Obra</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Active Inter-Business-Unit Balances Snapshot */}
      {visibleInterUnitPairs.length > 0 && (
        <div className="bg-white border border-violet-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="px-4 py-3 border-b border-violet-100 flex flex-wrap items-center justify-between gap-2 bg-violet-50/60">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-violet-700" />
              <h3 className="text-xs font-black text-violet-950 uppercase tracking-wide">
                Saldos Pendientes entre Empresas
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('cdo_bancos')}
              className="text-xs font-bold text-violet-800 hover:underline cursor-pointer"
            >
              Ver cruces y registrar devoluciones →
            </button>
          </div>
          <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {visibleInterUnitPairs.map((pair) => {
              const isLenderView =
                selectedCompanyFilter !== 'ALL' && pair.lenderCompanyId === selectedCompanyFilter;
              const isBorrowerView =
                selectedCompanyFilter !== 'ALL' && pair.borrowerCompanyId === selectedCompanyFilter;
              return (
                <div
                  key={pair.key}
                  className="rounded-xl border border-violet-200 bg-violet-50/30 px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 truncate">
                      {pair.borrowerCompanyName} debe a {pair.lenderCompanyName}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      Prestado: ${fmt(pair.totalLent)} · Devuelto: ${fmt(pair.totalRepaid)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-sm font-mono font-black ${
                        isLenderView
                          ? 'text-emerald-700'
                          : isBorrowerView
                          ? 'text-amber-700'
                          : 'text-violet-800'
                      }`}
                    >
                      ${fmt(pair.netOwed)}
                    </div>
                    <div className="text-[10px] font-bold text-slate-500">
                      {isLenderView ? 'Por cobrar' : isBorrowerView ? 'Por pagar' : 'Pendiente'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Two-Column Operational Breakdown: Banks + Cost Centers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Live Bank & Cash Snapshot */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
            <div className="flex items-center gap-2">
              <Landmark className="w-4 h-4 text-[#08264A]" />
              <h3 className="text-xs font-black text-slate-800 uppercase tracking-wide">
                Saldos por Banco y Efectivo
              </h3>
            </div>
            <button
              onClick={() => setActiveModule('cdo_bancos')}
              className="text-xs font-bold text-amber-700 hover:text-amber-800 cursor-pointer"
            >
              Abrir Control Bancario →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {activeAccounts
              .filter((a) => selectedCompanyFilter === 'ALL' || a.companyId === selectedCompanyFilter)
              .map((acc) => (
                <div key={acc.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{acc.name}</span>
                      <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        {acc.type === 'banco' ? 'Banco' : 'Efectivo'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{acc.companyName}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-sm font-black text-[#08264A]">${fmt(acc.currentBalance)}</div>
                      <div className="text-[10px] text-slate-500">
                        +{fmt(acc.totalIncomes)} / -{fmt(acc.totalExpenses)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDetailModal({
                          title: `Cuenta · ${acc.name}`,
                          subtitle: acc.companyName,
                          filename: `CDO_Cuenta_${acc.name.replace(/\s+/g, '_')}`,
                          isActive: acc.isActive !== false,
                          extraBadge: acc.type === 'banco' ? 'Banco' : 'Efectivo',
                          fields: [
                            { label: 'Nombre de Cuenta', value: acc.name },
                            { label: 'No. Cuenta / CLABE', value: acc.accountNumber || '—' },
                            { label: 'Tipo', value: acc.type === 'banco' ? 'Cuenta Bancaria' : 'Efectivo / Caja' },
                            { label: 'Empresa', value: acc.companyName },
                            { label: 'Saldo Inicial', value: `$${fmt(acc.initialBalance)}` },
                            { label: 'Total Ingresos (+)', value: `+$${fmt(acc.totalIncomes)}` },
                            { label: 'Préstamos Depositados (+)', value: `+$${fmt(acc.totalLoanDeposits || 0)}` },
                            { label: 'Total Egresos (−)', value: `-$${fmt(acc.totalExpenses)}` },
                            { label: 'Saldo Actual', value: `$${fmt(acc.currentBalance)}`, highlight: true },
                          ],
                        })
                      }
                      title="Ver detalle de cuenta"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            {activeAccounts.filter((a) => selectedCompanyFilter === 'ALL' || a.companyId === selectedCompanyFilter).length === 0 && (
              <div className="px-4 py-6 text-center text-xs text-slate-400">
                No hay cuentas bancarias activas registradas.
              </div>
            )}
          </div>
        </div>

        {/* Cost Centers (Obras) Expense Summary */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#08264A]" />
              <h3 className="text-xs font-black text-slate-800 uppercase tracking-wide">
                Egresos Acumulados por Obra (Centro de Costos)
              </h3>
            </div>
            <button
              onClick={() => {
                setSelectedProjectId(null);
                setActiveModule('cdo_proyectos');
              }}
              className="text-xs font-bold text-amber-700 hover:text-amber-800 cursor-pointer"
            >
              Ver Proyectos →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {costCenterSummary.map((row) => (
              <div key={row.obra.id} className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProjectId(row.obra.id);
                    setActiveModule('cdo_proyectos');
                  }}
                  className="min-w-0 text-left cursor-pointer group"
                >
                  <div className="text-xs font-bold text-slate-900 group-hover:text-amber-700 truncate">
                    {row.obra.name}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {row.companyName} · {row.count} {row.count === 1 ? 'egreso' : 'egresos'}
                  </div>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-sm font-black text-rose-700">${fmt(row.spent)}</div>
                    <div className="text-[10px] text-slate-500">Monto real</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProjectId(row.obra.id);
                      setActiveModule('cdo_proyectos');
                    }}
                    title="Abrir expediente completo del proyecto"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#08264A] hover:bg-black text-[#00ABD0] text-[10px] font-bold cursor-pointer"
                  >
                    <FolderOpen className="w-3 h-3" />
                    <span>Expediente</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDetailModal({
                        title: `Obra / Proyecto · ${row.obra.name}`,
                        subtitle: row.companyName,
                        filename: `CDO_Obra_${row.obra.name.replace(/\s+/g, '_')}`,
                        isActive: row.obra.isActive !== false,
                        fields: [
                          { label: 'Proyecto / Obra', value: row.obra.name },
                          { label: 'Empresa', value: row.companyName },
                          { label: 'Cliente Asociado', value: row.obra.clientName || 'Sin cliente asignado' },
                          { label: 'Egresos Autorizados', value: String(row.count) },
                          {
                            label: 'Gasto Acumulado (Monto Real)',
                            value: `$${fmt(row.spent)}`,
                            highlight: true,
                          },
                        ],
                      })
                    }
                    title="Ver ficha rápida de obra"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {indirectExpensesSummary.count > 0 && (
              <div className="px-4 py-3 flex items-center justify-between gap-3 bg-amber-50/40 hover:bg-amber-50/70">
                <button
                  type="button"
                  onClick={() => {
                    setPendingAction({ type: 'filter_expenses', projectId: 'NONE' });
                    setActiveModule('cdo_egresos');
                  }}
                  className="min-w-0 text-left cursor-pointer group"
                >
                  <div className="text-xs font-bold text-slate-900 group-hover:text-amber-800 truncate">
                    Indirectos Reales de Oficina (Fuera de Honorarios)
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Sin obra asignada · {indirectExpensesSummary.count}{' '}
                    {indirectExpensesSummary.count === 1 ? 'egreso fijo' : 'egresos fijos'}
                  </div>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-sm font-black text-amber-800">
                      ${fmt(indirectExpensesSummary.spent)}
                    </div>
                    <div className="text-[10px] text-slate-500">Sin honorarios</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingAction({ type: 'filter_expenses', projectId: 'NONE' });
                      setActiveModule('cdo_egresos');
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-bold cursor-pointer"
                  >
                    <span>Ver Egresos</span>
                  </button>
                </div>
              </div>
            )}
            {indirectExpensesSummary.feeWithdrawalsCount > 0 && (
              <div className="px-4 py-3 flex items-center justify-between gap-3 bg-sky-50/40 hover:bg-sky-50/70">
                <div className="min-w-0 text-left">
                  <div className="text-xs font-bold text-sky-950 truncate">
                    Retiros de Honorarios / Utilidades (Separados de Oficina)
                  </div>
                  <div className="text-[11px] text-sky-700 mt-0.5">
                    {indirectExpensesSummary.feeWithdrawalsCount} retiro(s) bancarios · No inflan costo de obra ni gastos de oficina
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="text-sm font-black text-sky-800">
                    ${fmt(indirectExpensesSummary.feeWithdrawalsSpent)}
                  </div>
                  <div className="text-[10px] text-sky-600">Honorarios / Utilidad</div>
                </div>
              </div>
            )}
            {costCenterSummary.length === 0 &&
              indirectExpensesSummary.count === 0 &&
              indirectExpensesSummary.feeWithdrawalsCount === 0 && (
                <div className="px-4 py-6 text-center text-xs text-slate-400">
                  No hay obras o proyectos activos registrados.
                </div>
              )}
          </div>
        </div>
      </div>

      {detailModal && (
        <RecordDetailModal
          isOpen={true}
          onClose={() => setDetailModal(null)}
          title={detailModal.title}
          subtitle={detailModal.subtitle}
          filename={detailModal.filename}
          isActive={detailModal.isActive}
          extraBadge={detailModal.extraBadge}
          fields={detailModal.fields}
        />
      )}
    </div>
  );
};
