import React, { useMemo, useState } from 'react';
import {
  useCOD,
  computeProjectEffectiveSummary,
  computeProjectFeeMetrics,
  CDOFeeCutoff,
  CDOFeeCutoffProjectSnapshot,
} from '../../context/CODContext';
import {
  exportTableToExcel,
  exportTableToPDF,
  getCompanyReportBranding,
  RecordDetailField,
} from '../../lib/exportUtils';
import { RecordDetailModal } from '../../components/RecordDetailModal';
import { AutoFitMoney } from '../../components/AutoFitMoney';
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
  Scissors,
  History,
  Calendar,
  Trash2,
  CheckCircle2,
  X,
} from 'lucide-react';

const fmt = (n: number) =>
  n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function getTodayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function suggestCutoffLabel(dateIso: string): string {
  const match = dateIso.match(/^(\d{4})-(\d{2})/);
  if (!match) return 'Corte de Periodo';
  const months = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
  ];
  const mIdx = Math.max(0, Math.min(11, parseInt(match[2], 10) - 1));
  return `Cierre ${months[mIdx]} ${match[1]}`;
}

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
    feeCutoffs,
    addFeeCutoff,
    deleteFeeCutoff,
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

  // Honorarios Period Cutoff UI state (scoped exclusively to Resumen)
  const [feeViewMode, setFeeViewMode] = useState<'periodo' | 'global' | 'corte'>('periodo');
  const [selectedCutoffId, setSelectedCutoffId] = useState<string | null>(null);
  const [showCutoffModal, setShowCutoffModal] = useState(false);
  const [draftCutoffDate, setDraftCutoffDate] = useState<string>(() => getTodayISO());
  const [draftCutoffLabel, setDraftCutoffLabel] = useState<string>(() =>
    suggestCutoffLabel(getTodayISO())
  );
  const [draftCutoffNotes, setDraftCutoffNotes] = useState<string>('');
  const [confirmDeleteCutoffId, setConfirmDeleteCutoffId] = useState<string | null>(null);
  const [showCutoffHistory, setShowCutoffHistory] = useState<boolean>(false);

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

  // Cutoffs visible for the active Empresa / Consolidado scope
  const scopedCutoffs = useMemo<CDOFeeCutoff[]>(() => {
    const filtered = feeCutoffs.filter((c) => {
      if (selectedCompanyFilter === 'ALL') return true;
      return !c.companyId || c.companyId === selectedCompanyFilter;
    });
    return [...filtered].sort(
      (a, b) => b.cutoffDate.localeCompare(a.cutoffDate) || b.timestamp - a.timestamp
    );
  }, [feeCutoffs, selectedCompanyFilter]);

  const latestScopedCutoff = scopedCutoffs[0] || null;

  // Map: projectId -> total honorario already recognized/locked across all recorded cutoffs
  const alreadyCutByProjectId = useMemo<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    feeCutoffs.forEach((cutoff) => {
      (cutoff.projectSnapshots || []).forEach((snap) => {
        if (!snap.projectId) return;
        map[snap.projectId] = r2((map[snap.projectId] || 0) + (Number(snap.periodRecognizedAmount) || 0));
      });
    });
    return map;
  }, [feeCutoffs]);

  // Helper: latest cutoff date covering a given companyId (optionally up to a maxDate)
  const getLastCutoffDateForCompany = useMemo(() => {
    return (companyId?: string, upToDate?: string): string | null => {
      let latest: string | null = null;
      feeCutoffs.forEach((c) => {
        if (upToDate && c.cutoffDate > upToDate) return;
        const covers = !c.companyId || (companyId && c.companyId === companyId);
        if (covers && (!latest || c.cutoffDate > latest)) {
          latest = c.cutoffDate;
        }
      });
      return latest;
    };
  }, [feeCutoffs]);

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
        const alreadyCutAmount = alreadyCutByProjectId[obra.id] || 0;
        const periodRecognizedAmount = r2(
          Math.max(0, feeMetrics.recognizedFeeAmount - alreadyCutAmount)
        );
        return {
          obra,
          companyName,
          count: obraExpenses.length,
          spent,
          obraFeeWithdrawals,
          effectiveCostBudget: eff.effectiveCostBudget,
          feeMetrics,
          alreadyCutAmount,
          periodRecognizedAmount,
        };
      })
      .filter(
        (item) =>
          selectedCompanyFilter === 'ALL' ||
          item.obra.companyId === selectedCompanyFilter ||
          !item.obra.companyId ||
          item.count > 0
      );
  }, [
    activeCostCenters,
    companies,
    authorizedExpenses,
    projectAdjustments,
    selectedCompanyFilter,
    alreadyCutByProjectId,
  ]);

  // Indirect / Office expenses (no project assigned) - separated from Retiros de Honorarios/Utilidad
  // Computed both for Global/Historical AND for Current Period (strictly after last cutoff date)
  const indirectExpensesSummary = useMemo(() => {
    const companyScoped = authorizedExpenses.filter(
      (e) => selectedCompanyFilter === 'ALL' || e.companyId === selectedCompanyFilter
    );
    const realOfficeRows = companyScoped.filter(
      (e) => !e.projectId && e.expenseKind !== 'retiro_honorarios'
    );
    const feeWithdrawalRows = companyScoped.filter((e) => e.expenseKind === 'retiro_honorarios');
    const officeOnlyFeeWithdrawals = feeWithdrawalRows.filter((e) => !e.projectId);

    const periodRealOfficeRows = realOfficeRows.filter((e) => {
      const lastCut = getLastCutoffDateForCompany(e.companyId);
      return !lastCut || e.date > lastCut;
    });
    const periodFeeWithdrawalRows = feeWithdrawalRows.filter((e) => {
      const lastCut = getLastCutoffDateForCompany(e.companyId);
      return !lastCut || e.date > lastCut;
    });

    const realOfficeSpent = realOfficeRows.reduce((s, e) => s + e.total, 0);
    const feeWithdrawalsSpent = feeWithdrawalRows.reduce((s, e) => s + e.total, 0);
    const officeFeeWithdrawalsSpent = officeOnlyFeeWithdrawals.reduce((s, e) => s + e.total, 0);
    const totalIndirectsWithFees = r2(realOfficeSpent + feeWithdrawalsSpent);

    const periodRealOfficeSpent = periodRealOfficeRows.reduce((s, e) => s + e.total, 0);
    const periodFeeWithdrawalsSpent = periodFeeWithdrawalRows.reduce((s, e) => s + e.total, 0);
    const periodTotalIndirectsWithFees = r2(periodRealOfficeSpent + periodFeeWithdrawalsSpent);

    return {
      count: realOfficeRows.length,
      spent: realOfficeSpent,
      feeWithdrawalsCount: feeWithdrawalRows.length,
      feeWithdrawalsSpent,
      officeFeeWithdrawalsSpent,
      totalIndirectsWithFees,
      periodCount: periodRealOfficeRows.length,
      periodSpent: periodRealOfficeSpent,
      periodFeeWithdrawalsCount: periodFeeWithdrawalRows.length,
      periodFeeWithdrawalsSpent,
      periodTotalIndirectsWithFees,
    };
  }, [authorizedExpenses, selectedCompanyFilter, getLastCutoffDateForCompany]);

  // Consolidated Honorarios Reconocibles vs. Indirectos Reales de Oficina (Period & Global)
  const honorariosSummary = useMemo(() => {
    const totalForecast = costCenterSummary.reduce(
      (s, r) => s + r.feeMetrics.forecastFeeAmount,
      0
    );
    const totalRecognized = costCenterSummary.reduce(
      (s, r) => s + r.feeMetrics.recognizedFeeAmount,
      0
    );
    const totalAlreadyCut = costCenterSummary.reduce((s, r) => s + r.alreadyCutAmount, 0);
    const totalPeriodRecognized = costCenterSummary.reduce(
      (s, r) => s + r.periodRecognizedAmount,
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
    const netCoverage = r2(totalRecognized - officeExpenses);

    const periodOfficeExpenses = indirectExpensesSummary.periodSpent;
    const periodFeeWithdrawalsSpent = indirectExpensesSummary.periodFeeWithdrawalsSpent;
    const periodTotalIndirectsWithFees = indirectExpensesSummary.periodTotalIndirectsWithFees;
    const periodNetCoverage = r2(totalPeriodRecognized - periodOfficeExpenses);

    const configuredProjectsCount = costCenterSummary.filter(
      (r) => r.feeMetrics.forecastFeeAmount > 0
    ).length;

    return {
      totalForecast,
      totalRecognized,
      totalAlreadyCut,
      totalPeriodRecognized,
      totalWithdrawn,
      totalAvailable,
      officeExpenses,
      feeWithdrawalsSpent,
      totalIndirectsWithFees,
      netCoverage,
      periodOfficeExpenses,
      periodFeeWithdrawalsSpent,
      periodTotalIndirectsWithFees,
      periodNetCoverage,
      configuredProjectsCount,
    };
  }, [costCenterSummary, indirectExpensesSummary]);

  // Selected closed cutoff when inspecting a historical cutoff
  const inspectedCutoff = useMemo<CDOFeeCutoff | null>(() => {
    if (feeViewMode !== 'corte' || !selectedCutoffId) return null;
    return scopedCutoffs.find((c) => c.id === selectedCutoffId) || null;
  }, [feeViewMode, selectedCutoffId, scopedCutoffs]);

  // Live preview calculation for the "Registrar Corte de Periodo" modal (strictly up to draftCutoffDate)
  const draftCutoffPreview = useMemo(() => {
    const cutoffDate = draftCutoffDate || getTodayISO();
    const priorCutByProject: Record<string, number> = {};
    feeCutoffs.forEach((c) => {
      if (c.cutoffDate <= cutoffDate) {
        (c.projectSnapshots || []).forEach((snap) => {
          if (!snap.projectId) return;
          priorCutByProject[snap.projectId] = r2(
            (priorCutByProject[snap.projectId] || 0) + (Number(snap.periodRecognizedAmount) || 0)
          );
        });
      }
    });

    const snapshots: CDOFeeCutoffProjectSnapshot[] = costCenterSummary.map((item) => {
      const obraAllUpToDate = authorizedExpenses.filter(
        (e) =>
          e.projectId === item.obra.id &&
          e.date <= cutoffDate &&
          (selectedCompanyFilter === 'ALL' || e.companyId === selectedCompanyFilter)
      );
      const spentAtCutoff = obraAllUpToDate
        .filter((e) => e.expenseKind !== 'retiro_honorarios')
        .reduce((s, e) => s + e.total, 0);
      const withdrawalsAtCutoff = obraAllUpToDate
        .filter((e) => e.expenseKind === 'retiro_honorarios')
        .reduce((s, e) => s + e.total, 0);

      const eff = computeProjectEffectiveSummary(item.obra, projectAdjustments);
      const fmAtCutoff = computeProjectFeeMetrics(
        item.obra,
        eff.effectiveCostBudget,
        spentAtCutoff,
        eff.effectiveContractValue,
        withdrawalsAtCutoff
      );
      const previouslyCutoffAmount = priorCutByProject[item.obra.id] || 0;
      const periodRecognizedAmount = r2(
        Math.max(0, fmAtCutoff.recognizedFeeAmount - previouslyCutoffAmount)
      );

      return {
        projectId: item.obra.id,
        projectName: item.obra.name,
        companyId: item.obra.companyId,
        companyName: item.companyName,
        effectiveCostBudget: eff.effectiveCostBudget,
        spentAtCutoff,
        progressPctAtCutoff: fmAtCutoff.progressPct,
        forecastFeeAtCutoff: fmAtCutoff.forecastFeeAmount,
        cumulativeRecognizedAtCutoff: fmAtCutoff.recognizedFeeAmount,
        previouslyCutoffAmount,
        periodRecognizedAmount,
        cumulativeWithdrawnAtCutoff: fmAtCutoff.withdrawnFeeAmount,
      };
    });

    const scopedAuthUpToDate = authorizedExpenses.filter(
      (e) =>
        e.date <= cutoffDate &&
        (selectedCompanyFilter === 'ALL' || e.companyId === selectedCompanyFilter)
    );

    const periodOfficeRows = scopedAuthUpToDate.filter((e) => {
      if (e.projectId || e.expenseKind === 'retiro_honorarios') return false;
      const prevCut = getLastCutoffDateForCompany(e.companyId, cutoffDate);
      return !prevCut || e.date > prevCut;
    });

    const periodWithdrawalRows = scopedAuthUpToDate.filter((e) => {
      if (e.expenseKind !== 'retiro_honorarios') return false;
      const prevCut = getLastCutoffDateForCompany(e.companyId, cutoffDate);
      return !prevCut || e.date > prevCut;
    });

    const totalForecastAtCutoff = r2(
      snapshots.reduce((s, sn) => s + sn.forecastFeeAtCutoff, 0)
    );
    const totalCumulativeRecognized = r2(
      snapshots.reduce((s, sn) => s + sn.cumulativeRecognizedAtCutoff, 0)
    );
    const totalPreviouslyCutoff = r2(
      snapshots.reduce((s, sn) => s + sn.previouslyCutoffAmount, 0)
    );
    const totalPeriodRecognized = r2(
      snapshots.reduce((s, sn) => s + sn.periodRecognizedAmount, 0)
    );
    const totalPeriodOfficeExpenses = r2(
      periodOfficeRows.reduce((s, e) => s + e.total, 0)
    );
    const totalPeriodFeeWithdrawals = r2(
      periodWithdrawalRows.reduce((s, e) => s + e.total, 0)
    );
    const netPeriodUtility = r2(totalPeriodRecognized - totalPeriodOfficeExpenses);

    const prevDateForScope =
      selectedCompanyFilter !== 'ALL'
        ? getLastCutoffDateForCompany(selectedCompanyFilter, cutoffDate)
        : latestScopedCutoff?.cutoffDate || null;

    return {
      cutoffDate,
      periodStartDate: prevDateForScope || undefined,
      companyId: selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : undefined,
      companyName: activeCompanyObj?.name || 'Consolidado Global',
      totalForecastAtCutoff,
      totalCumulativeRecognized,
      totalPreviouslyCutoff,
      totalPeriodRecognized,
      totalPeriodOfficeExpenses,
      totalPeriodFeeWithdrawals,
      netPeriodUtility,
      periodOfficeCount: periodOfficeRows.length,
      periodWithdrawalCount: periodWithdrawalRows.length,
      projectsWithNewFeesCount: snapshots.filter((s) => s.periodRecognizedAmount > 0).length,
      projectSnapshots: snapshots,
    };
  }, [
    draftCutoffDate,
    feeCutoffs,
    costCenterSummary,
    authorizedExpenses,
    selectedCompanyFilter,
    projectAdjustments,
    getLastCutoffDateForCompany,
    latestScopedCutoff,
    activeCompanyObj,
  ]);

  const handleConfirmFeeCutoff = (e: React.FormEvent) => {
    e.preventDefault();
    const label = draftCutoffLabel.trim() || suggestCutoffLabel(draftCutoffDate);
    const created = addFeeCutoff({
      label,
      cutoffDate: draftCutoffPreview.cutoffDate,
      periodStartDate: draftCutoffPreview.periodStartDate,
      companyId: draftCutoffPreview.companyId,
      companyName: draftCutoffPreview.companyName,
      totalForecastAtCutoff: draftCutoffPreview.totalForecastAtCutoff,
      totalCumulativeRecognized: draftCutoffPreview.totalCumulativeRecognized,
      totalPreviouslyCutoff: draftCutoffPreview.totalPreviouslyCutoff,
      totalPeriodRecognized: draftCutoffPreview.totalPeriodRecognized,
      totalPeriodOfficeExpenses: draftCutoffPreview.totalPeriodOfficeExpenses,
      totalPeriodFeeWithdrawals: draftCutoffPreview.totalPeriodFeeWithdrawals,
      netPeriodUtility: draftCutoffPreview.netPeriodUtility,
      projectSnapshots: draftCutoffPreview.projectSnapshots,
      notes: draftCutoffNotes.trim() || undefined,
    });
    if (created) {
      setShowCutoffModal(false);
      setDraftCutoffNotes('');
      setFeeViewMode('periodo');
      setSelectedCutoffId(null);
    }
  };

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

    if (feeViewMode === 'corte' && inspectedCutoff) {
      fn({
        ...getCompanyReportBranding(activeCompanyObj),
        filename: `CDO_Corte_Honorarios_${inspectedCutoff.cutoffDate}`,
        sheetName: 'Corte de Honorarios',
        title: `Corte Cerrado: ${inspectedCutoff.label}`,
        subtitle: `Fecha de Corte: ${inspectedCutoff.cutoffDate} · Alcance: ${inspectedCutoff.companyName} · Indirectos Reales Oficina: $${fmt(inspectedCutoff.totalPeriodOfficeExpenses)} · Utilidad Neta Periodo: $${fmt(inspectedCutoff.netPeriodUtility)}`,
        orientation: 'landscape',
        kpis: [
          { label: 'Honorarios del Periodo', value: `$${fmt(inspectedCutoff.totalPeriodRecognized)}` },
          { label: 'Ya Cortado Antes', value: `$${fmt(inspectedCutoff.totalPreviouslyCutoff)}` },
          { label: 'Indirectos Reales Oficina', value: `$${fmt(inspectedCutoff.totalPeriodOfficeExpenses)}` },
          { label: 'Utilidad Neta del Periodo', value: `$${fmt(inspectedCutoff.netPeriodUtility)}` },
        ],
        columns: [
          { header: 'Proyecto / Obra', key: 'name', width: 26 },
          { header: 'Empresa', key: 'company', width: 18 },
          { header: 'Presupuesto Costo', key: 'budget', format: 'currency', width: 15 },
          { header: 'Erogado al Corte', key: 'spent', format: 'currency', width: 15 },
          { header: '% Avance', key: 'progress', width: 10 },
          { header: 'Hon. Pronosticado', key: 'forecast', format: 'currency', width: 16 },
          { header: 'Acum. al Corte', key: 'cumulative', format: 'currency', width: 15 },
          { header: 'Cortado Antes', key: 'previous', format: 'currency', width: 14 },
          { header: 'Del Periodo', key: 'period', format: 'currency', width: 15 },
        ],
        rows: inspectedCutoff.projectSnapshots.map((sn) => ({
          name: sn.projectName,
          company: sn.companyName,
          budget: sn.effectiveCostBudget,
          spent: sn.spentAtCutoff,
          progress: `${sn.progressPctAtCutoff.toFixed(1)}%`,
          forecast: sn.forecastFeeAtCutoff,
          cumulative: sn.cumulativeRecognizedAtCutoff,
          previous: sn.previouslyCutoffAmount,
          period: sn.periodRecognizedAmount,
        })),
        summaryRow: {
          name: `TOTAL CORTE (${inspectedCutoff.label})`,
          budget: inspectedCutoff.projectSnapshots.reduce((s, sn) => s + sn.effectiveCostBudget, 0),
          spent: inspectedCutoff.projectSnapshots.reduce((s, sn) => s + sn.spentAtCutoff, 0),
          forecast: inspectedCutoff.totalForecastAtCutoff,
          cumulative: inspectedCutoff.totalCumulativeRecognized,
          previous: inspectedCutoff.totalPreviouslyCutoff,
          period: inspectedCutoff.totalPeriodRecognized,
        },
      });
      return;
    }

    const isPeriodMode = feeViewMode === 'periodo';
    fn({
      ...getCompanyReportBranding(activeCompanyObj),
      filename: isPeriodMode ? 'CDO_Honorarios_Periodo_Actual' : 'CDO_Honorarios_Historico_Global',
      sheetName: isPeriodMode ? 'Periodo Actual' : 'Historico Global',
      title: isPeriodMode
        ? 'Honorarios del Periodo Actual vs. Indirectos Reales de Oficina'
        : 'Honorarios Reconocibles de Obra vs. Indirectos Reales (Histórico Global)',
      subtitle: isPeriodMode
        ? `${latestScopedCutoff ? `Desde último corte (${latestScopedCutoff.label} · ${latestScopedCutoff.cutoffDate})` : 'Sin cortes previos'} · Indirectos Reales Oficina: $${fmt(honorariosSummary.periodOfficeExpenses)} · Utilidad Neta Periodo: $${fmt(honorariosSummary.periodNetCoverage)}`
        : `Acumulado histórico completo · Indirectos Reales Oficina: $${fmt(honorariosSummary.officeExpenses)} · Utilidad Neta Real: $${fmt(honorariosSummary.netCoverage)}`,
      orientation: 'landscape',
      kpis: isPeriodMode
        ? [
            { label: 'Honorario Nuevo Periodo', value: `$${fmt(honorariosSummary.totalPeriodRecognized)}` },
            { label: 'Ya Cortado Antes', value: `$${fmt(honorariosSummary.totalAlreadyCut)}` },
            { label: 'Indirectos Oficina Periodo', value: `$${fmt(honorariosSummary.periodOfficeExpenses)}` },
            { label: 'Utilidad Neta Periodo', value: `$${fmt(honorariosSummary.periodNetCoverage)}` },
          ]
        : [
            { label: 'Honorario Pronosticado', value: `$${fmt(honorariosSummary.totalForecast)}` },
            { label: 'Reconocible Acumulado', value: `$${fmt(honorariosSummary.totalRecognized)}` },
            { label: 'Indirectos Reales Oficina', value: `$${fmt(honorariosSummary.officeExpenses)}` },
            { label: 'Utilidad Neta Real', value: `$${fmt(honorariosSummary.netCoverage)}` },
          ],
      columns: [
        { header: 'Proyecto / Obra', key: 'name', width: 26 },
        { header: 'Empresa', key: 'company', width: 18 },
        { header: 'Presupuesto Costo', key: 'budget', format: 'currency', width: 15 },
        { header: 'Erogado Real', key: 'spent', format: 'currency', width: 15 },
        { header: '% Avance', key: 'progress', width: 10 },
        { header: 'Hon. Pronosticado', key: 'forecast', format: 'currency', width: 16 },
        { header: 'Reconocible Acum.', key: 'recognized', format: 'currency', width: 15 },
        { header: 'Ya Cortado', key: 'alreadyCut', format: 'currency', width: 14 },
        { header: 'Nuevo del Periodo', key: 'periodNew', format: 'currency', width: 15 },
        { header: 'Por Retirar', key: 'available', format: 'currency', width: 14 },
      ],
      rows: costCenterSummary.map((r) => ({
        name: r.obra.name,
        company: r.companyName,
        budget: r.effectiveCostBudget,
        spent: r.spent,
        progress: `${r.feeMetrics.progressPct.toFixed(1)}%`,
        forecast: r.feeMetrics.forecastFeeAmount,
        recognized: r.feeMetrics.recognizedFeeAmount,
        alreadyCut: r.alreadyCutAmount,
        periodNew: r.periodRecognizedAmount,
        available: r.feeMetrics.availableToWithdraw,
      })),
      summaryRow: {
        name: 'TOTAL OBRAS ACTIVAS',
        budget: costCenterSummary.reduce((s, r) => s + r.effectiveCostBudget, 0),
        spent: costCenterSummary.reduce((s, r) => s + r.spent, 0),
        forecast: honorariosSummary.totalForecast,
        recognized: honorariosSummary.totalRecognized,
        alreadyCut: honorariosSummary.totalAlreadyCut,
        periodNew: honorariosSummary.totalPeriodRecognized,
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
        <div className="min-w-0 bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-500">
            <span className="truncate">TOTAL DE INGRESOS (Cobros)</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <AutoFitMoney
            text={`$${fmt(consolidado.totalIngresos)}`}
            maxSize="2xl"
            className="mt-2 font-black text-emerald-700"
          />
          <div className="mt-1 text-[11px] text-slate-500">
            {consolidado.incomeCount} cobros registrados · Montos Reales
          </div>
        </div>

        <div className="min-w-0 bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-500">
            <span className="truncate">TOTAL DE EGRESOS (Gastos / Compras)</span>
            <TrendingDown className="w-4 h-4 text-rose-600 shrink-0" />
          </div>
          <AutoFitMoney
            text={`$${fmt(consolidado.totalEgresos)}`}
            maxSize="2xl"
            className="mt-2 font-black text-rose-700"
          />
          <div className="mt-1 text-[11px] text-slate-500">
            {consolidado.expenseCount} egresos autorizados · obra y oficina
          </div>
        </div>

        <div className="min-w-0 bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-500">
            <span className="truncate">FLUJO DE CAJA NETO</span>
            <Wallet className="w-4 h-4 text-blue-600 shrink-0" />
          </div>
          <AutoFitMoney
            text={`$${fmt(consolidado.flujoNeto)}`}
            maxSize="2xl"
            className={`mt-2 font-black ${
              consolidado.flujoNeto >= 0 ? 'text-slate-900' : 'text-rose-700'
            }`}
          />
          <div className="mt-1 text-[11px] text-slate-500">
            Fórmula: Ingresos − Egresos (Flujo real)
          </div>
        </div>

        <div className="min-w-0 bg-slate-900 text-white border border-slate-800 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-300">
            <span className="truncate">SALDO EN BANCOS Y EFECTIVO</span>
            <Landmark className="w-4 h-4 text-amber-400 shrink-0" />
          </div>
          <AutoFitMoney
            text={`$${fmt(consolidado.saldoBancos)}`}
            maxSize="2xl"
            className="mt-2 font-black text-amber-400"
          />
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

      {/* Honorarios Reconocibles de Obra vs. Gastos de Oficina (Con Cortes Mensuales / Periódicos) */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#08264A] shrink-0" />
            <div>
              <h2 className="text-xs sm:text-sm font-black text-[#08264A] uppercase tracking-wide">
                Honorarios Reconocibles de Obra vs. Gastos de Oficina
              </h2>
              <p className="text-[11px] text-slate-500">
                {feeViewMode === 'corte' && inspectedCutoff
                  ? `Consultando corte cerrado "${inspectedCutoff.label}" (${inspectedCutoff.cutoffDate}) · ${inspectedCutoff.companyName}`
                  : feeViewMode === 'periodo'
                  ? latestScopedCutoff
                    ? `Periodo Actual (desde corte "${latestScopedCutoff.label}" · ${latestScopedCutoff.cutoffDate}) — solo avances y oficina nuevos`
                    : 'Periodo Actual (sin cortes registrados aún) — proporcional a lo erogado real en cada proyecto'
                  : 'Panorama Global / Histórico completo desde el inicio de todas las obras'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Mode Switcher: Periodo Actual vs Global Histórico */}
            <div className="inline-flex items-center bg-slate-200/70 p-0.5 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setFeeViewMode('periodo');
                  setSelectedCutoffId(null);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                  feeViewMode === 'periodo'
                    ? 'bg-[#08264A] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Periodo Actual
              </button>
              <button
                type="button"
                onClick={() => {
                  setFeeViewMode('global');
                  setSelectedCutoffId(null);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                  feeViewMode === 'global'
                    ? 'bg-[#08264A] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Panorama Global
              </button>
            </div>

            {scopedCutoffs.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCutoffHistory((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
                  showCutoffHistory || feeViewMode === 'corte'
                    ? 'bg-[#0166FE] text-white border-[#0166FE]'
                    : 'bg-white hover:bg-slate-100 text-[#08264A] border-slate-300'
                }`}
                title="Ver historial de cortes cerrados"
              >
                <History className="w-3.5 h-3.5" />
                <span>Cortes ({scopedCutoffs.length})</span>
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  const today = getTodayISO();
                  setDraftCutoffDate(today);
                  setDraftCutoffLabel(suggestCutoffLabel(today));
                  setDraftCutoffNotes('');
                  setShowCutoffModal(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#08264A] hover:bg-black text-[#00ABD0] text-xs font-black rounded-lg transition-colors cursor-pointer"
                title="Cerrar periodo mensual de honorarios para evitar arrastres en meses siguientes"
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>Hacer Corte</span>
              </button>
            )}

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
          {/* Active Cutoff Banner / Quick Status */}
          {feeViewMode === 'corte' && inspectedCutoff && (
            <div className="bg-[#0166FE]/10 border border-[#0166FE]/30 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[#08264A]">
                <Calendar className="w-4 h-4 text-[#0166FE] shrink-0" />
                <span>
                  Viendo corte cerrado: <strong>{inspectedCutoff.label}</strong> (hasta{' '}
                  <span className="font-mono font-bold">{inspectedCutoff.cutoffDate}</span> ·{' '}
                  {inspectedCutoff.companyName})
                  {inspectedCutoff.notes ? ` — ${inspectedCutoff.notes}` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFeeViewMode('periodo');
                  setSelectedCutoffId(null);
                }}
                className="px-2.5 py-1 bg-[#08264A] hover:bg-black text-white text-[11px] font-bold rounded-lg cursor-pointer"
              >
                Volver al Periodo Actual
              </button>
            </div>
          )}

          {feeViewMode === 'periodo' && latestScopedCutoff && (
            <div className="bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#08264A]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#00ABD0] shrink-0" />
                <span>
                  Último corte aplicado: <strong>{latestScopedCutoff.label}</strong> (
                  <span className="font-mono font-bold">{latestScopedCutoff.cutoffDate}</span> ·{' '}
                  {latestScopedCutoff.companyName}). Los{' '}
                  <strong className="font-mono">${fmt(honorariosSummary.totalAlreadyCut)}</strong>{' '}
                  ya cortados no se arrastran; aquí solo se suman avances nuevos y gastos de oficina posteriores al corte.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFeeViewMode('global')}
                className="text-[#0166FE] hover:underline font-bold cursor-pointer shrink-0"
              >
                Ver panorama histórico →
              </button>
            </div>
          )}

          {/* Collapsible History of Closed Cutoffs */}
          {showCutoffHistory && scopedCutoffs.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50">
              <div className="px-3.5 py-2 bg-[#08264A] text-white flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 font-bold">
                  <History className="w-3.5 h-3.5 text-[#00ABD0]" />
                  <span>Historial de Cortes de Honorarios ({scopedCutoffs.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCutoffHistory(false)}
                  className="text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                      <th className="py-2 px-3 text-left font-bold">Periodo / Corte</th>
                      <th className="py-2 px-3 text-center font-bold">Fecha Corte</th>
                      <th className="py-2 px-3 text-left font-bold">Alcance</th>
                      <th className="py-2 px-3 text-right font-bold">Hon. del Periodo</th>
                      <th className="py-2 px-3 text-right font-bold">Oficina Real</th>
                      <th className="py-2 px-3 text-right font-bold">Utilidad Periodo</th>
                      <th className="py-2 px-3 text-center font-bold">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {scopedCutoffs.map((cut) => {
                      const isSelected = feeViewMode === 'corte' && selectedCutoffId === cut.id;
                      return (
                        <tr
                          key={cut.id}
                          className={isSelected ? 'bg-sky-50/80' : 'hover:bg-slate-50'}
                        >
                          <td className="py-2 px-3">
                            <div className="font-bold text-slate-900">{cut.label}</div>
                            {cut.notes && (
                              <div className="text-[10px] text-slate-500">{cut.notes}</div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center font-mono text-slate-700">
                            {cut.cutoffDate}
                          </td>
                          <td className="py-2 px-3 text-slate-700">{cut.companyName}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                            ${fmt(cut.totalPeriodRecognized)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-amber-900">
                            ${fmt(cut.totalPeriodOfficeExpenses)}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono font-black ${
                              cut.netPeriodUtility >= 0 ? 'text-[#08264A]' : 'text-rose-700'
                            }`}
                          >
                            {cut.netPeriodUtility >= 0 ? '+' : '-'}$
                            {fmt(Math.abs(cut.netPeriodUtility))}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCutoffId(cut.id);
                                  setFeeViewMode('corte');
                                }}
                                className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                                  isSelected
                                    ? 'bg-[#0166FE] text-white'
                                    : 'bg-slate-100 hover:bg-slate-200 text-[#08264A]'
                                }`}
                              >
                                {isSelected ? 'Viendo' : 'Ver Corte'}
                              </button>
                              {isAdmin &&
                                (confirmDeleteCutoffId === cut.id ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        deleteFeeCutoff(cut.id);
                                        if (selectedCutoffId === cut.id) {
                                          setSelectedCutoffId(null);
                                          setFeeViewMode('periodo');
                                        }
                                        setConfirmDeleteCutoffId(null);
                                      }}
                                      className="px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                                    >
                                      Confirmar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteCutoffId(null)}
                                      className="px-1.5 py-1 rounded-md bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                                    >
                                      No
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCutoffId(cut.id)}
                                    title="Eliminar corte y regresar sus honorarios al periodo actual"
                                    className="p-1 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5 Executive KPI Cards (Adapts to Periodo Actual / Panorama Global / Corte Cerrado) */}
          {(() => {
            const isClosedCutoff = feeViewMode === 'corte' && Boolean(inspectedCutoff);
            const isPeriod = feeViewMode === 'periodo';

            const card1Label = isClosedCutoff
              ? 'Ya Cortado Antes'
              : isPeriod
              ? 'Ya Cortado en Periodos Previos'
              : 'Honorarios Pronosticados';
            const card1Value = isClosedCutoff
              ? inspectedCutoff!.totalPreviouslyCutoff
              : isPeriod
              ? honorariosSummary.totalAlreadyCut
              : honorariosSummary.totalForecast;
            const card1Sub = isClosedCutoff
              ? `Pronóstico al corte: $${fmt(inspectedCutoff!.totalForecastAtCutoff)}`
              : isPeriod
              ? `Pronóstico total: $${fmt(honorariosSummary.totalForecast)} · Acumulado: $${fmt(honorariosSummary.totalRecognized)}`
              : `${honorariosSummary.configuredProjectsCount} de ${costCenterSummary.length} obra(s) configurada(s)`;

            const card2Label = isClosedCutoff
              ? `Honorario del Corte (${inspectedCutoff!.label})`
              : isPeriod
              ? 'Honorario Nuevo (Periodo Actual)'
              : 'Honorario Reconocible Acumulado';
            const card2Value = isClosedCutoff
              ? inspectedCutoff!.totalPeriodRecognized
              : isPeriod
              ? honorariosSummary.totalPeriodRecognized
              : honorariosSummary.totalRecognized;
            const card2Sub = isClosedCutoff
              ? `Acumulado al corte: $${fmt(inspectedCutoff!.totalCumulativeRecognized)}`
              : isPeriod
              ? `Sin arrastrar cortes previos · Por retirar global: $${fmt(honorariosSummary.totalAvailable)}`
              : `Retirado: $${fmt(honorariosSummary.totalWithdrawn)} · Por retirar: $${fmt(honorariosSummary.totalAvailable)}`;

            const card3Label = isClosedCutoff
              ? 'Indirectos Reales Oficina (Del Corte)'
              : isPeriod
              ? 'Indirectos Reales Oficina (Periodo)'
              : 'Indirectos Reales Oficina (Global)';
            const card3Value = isClosedCutoff
              ? inspectedCutoff!.totalPeriodOfficeExpenses
              : isPeriod
              ? honorariosSummary.periodOfficeExpenses
              : honorariosSummary.officeExpenses;
            const card3Sub = isClosedCutoff
              ? 'Gastos fijos de oficina en ese periodo · sin retiros'
              : isPeriod
              ? `${indirectExpensesSummary.periodCount} gasto(s) fijos posteriores al último corte`
              : `${indirectExpensesSummary.count} gasto(s) fijos históricos · excluye retiros`;

            const card4Label = isClosedCutoff
              ? 'Retiros de Honorarios (Del Corte)'
              : isPeriod
              ? 'Retiros de Honorarios (Periodo)'
              : 'Retiros de Honorarios / Utilidades';
            const card4Value = isClosedCutoff
              ? inspectedCutoff!.totalPeriodFeeWithdrawals
              : isPeriod
              ? honorariosSummary.periodFeeWithdrawalsSpent
              : honorariosSummary.feeWithdrawalsSpent;
            const card4Sub = isClosedCutoff
              ? `Total con oficina: $${fmt(r2(inspectedCutoff!.totalPeriodOfficeExpenses + inspectedCutoff!.totalPeriodFeeWithdrawals))}`
              : isPeriod
              ? `${indirectExpensesSummary.periodFeeWithdrawalsCount} retiro(s) en bancos · Con oficina: $${fmt(honorariosSummary.periodTotalIndirectsWithFees)}`
              : `${indirectExpensesSummary.feeWithdrawalsCount} retiro(s) en bancos · Total con oficina: $${fmt(honorariosSummary.totalIndirectsWithFees)}`;

            const netVal = isClosedCutoff
              ? inspectedCutoff!.netPeriodUtility
              : isPeriod
              ? honorariosSummary.periodNetCoverage
              : honorariosSummary.netCoverage;
            const card5Label = isClosedCutoff
              ? 'Utilidad Neta Real (Del Corte)'
              : isPeriod
              ? 'Utilidad Neta Real (Periodo Actual)'
              : 'Utilidad Neta Real (Histórico Global)';

            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="min-w-0 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {card1Label}
                  </div>
                  <AutoFitMoney
                    text={`$${fmt(card1Value)}`}
                    maxSize="lg"
                    className="font-black text-slate-900 mt-1"
                  />
                  <div className="text-[10px] text-slate-500 mt-0.5">{card1Sub}</div>
                </div>

                <div className="min-w-0 bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                    {card2Label}
                  </div>
                  <AutoFitMoney
                    text={`$${fmt(card2Value)}`}
                    maxSize="lg"
                    className="font-black text-emerald-800 mt-1"
                  />
                  <div className="text-[10px] text-emerald-700 mt-0.5">{card2Sub}</div>
                </div>

                <div className="min-w-0 bg-amber-50/70 border border-amber-200 rounded-xl p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-900">
                    {card3Label}
                  </div>
                  <AutoFitMoney
                    text={`$${fmt(card3Value)}`}
                    maxSize="lg"
                    className="font-black text-amber-900 mt-1"
                  />
                  <div className="text-[10px] text-amber-800 mt-0.5">{card3Sub}</div>
                </div>

                <div className="min-w-0 bg-sky-50/70 border border-sky-200 rounded-xl p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-sky-900">
                    {card4Label}
                  </div>
                  <AutoFitMoney
                    text={`$${fmt(card4Value)}`}
                    maxSize="lg"
                    className="font-black text-sky-900 mt-1"
                  />
                  <div className="text-[10px] text-sky-800 mt-0.5">{card4Sub}</div>
                </div>

                <div
                  className={`min-w-0 rounded-xl p-3.5 border ${
                    netVal >= 0
                      ? 'bg-[#08264A] border-slate-800 text-white'
                      : 'bg-rose-50 border-rose-300 text-rose-950'
                  }`}
                >
                  <div
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      netVal >= 0 ? 'text-[#00ABD0]' : 'text-rose-700'
                    }`}
                  >
                    {card5Label}
                  </div>
                  <AutoFitMoney
                    text={`${netVal >= 0 ? '+' : '-'}$${fmt(Math.abs(netVal))}`}
                    maxSize="lg"
                    className={`font-black mt-1 ${
                      netVal >= 0 ? 'text-white' : 'text-rose-700'
                    }`}
                  />
                  <div
                    className={`text-[10px] mt-0.5 ${
                      netVal >= 0 ? 'text-slate-300' : 'text-rose-700'
                    }`}
                  >
                    {netVal >= 0
                      ? 'Utilidad real tras cubrir indirectos fijos de oficina'
                      : 'Indirectos reales de oficina exceden honorario del periodo'}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Project Honorarios Breakdown Table */}
          {feeViewMode === 'corte' && inspectedCutoff ? (
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <th className="py-2.5 px-3 text-left font-bold">Proyecto / Obra</th>
                    <th className="py-2.5 px-3 text-right font-bold">Presupuesto Costo</th>
                    <th className="py-2.5 px-3 text-right font-bold">Erogado al Corte</th>
                    <th className="py-2.5 px-3 text-center font-bold">% Avance</th>
                    <th className="py-2.5 px-3 text-right font-bold">Hon. Pronosticado</th>
                    <th className="py-2.5 px-3 text-right font-bold">Acum. al Corte</th>
                    <th className="py-2.5 px-3 text-right font-bold text-slate-600">Cortado Antes</th>
                    <th className="py-2.5 px-3 text-right font-black text-emerald-800 bg-emerald-50/60">
                      Generado en el Corte
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {inspectedCutoff.projectSnapshots.map((sn) => (
                    <tr key={sn.projectId} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{sn.projectName}</div>
                        <div className="text-[10px] text-slate-500">{sn.companyName}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                        {sn.effectiveCostBudget > 0 ? `$${fmt(sn.effectiveCostBudget)}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-rose-700">
                        ${fmt(sn.spentAtCutoff)}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-bold text-[11px]">
                          {sn.progressPctAtCutoff.toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                        {sn.forecastFeeAtCutoff > 0 ? `$${fmt(sn.forecastFeeAtCutoff)}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                        ${fmt(sn.cumulativeRecognizedAtCutoff)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-500">
                        ${fmt(sn.previouslyCutoffAmount)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-black text-emerald-700 bg-emerald-50/40">
                        ${fmt(sn.periodRecognizedAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            costCenterSummary.length > 0 && (
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                      <th className="py-2.5 px-3 text-left font-bold">Proyecto / Obra</th>
                      <th className="py-2.5 px-3 text-right font-bold">Presupuesto Costo</th>
                      <th className="py-2.5 px-3 text-right font-bold">Erogado Real</th>
                      <th className="py-2.5 px-3 text-center font-bold">% Avance</th>
                      <th className="py-2.5 px-3 text-right font-bold">Hon. Pronosticado</th>
                      <th className="py-2.5 px-3 text-right font-bold text-slate-700">
                        Reconocible Acum.
                      </th>
                      <th className="py-2.5 px-3 text-right font-bold text-slate-500">
                        Ya Cortado
                      </th>
                      <th
                        className={`py-2.5 px-3 text-right font-black ${
                          feeViewMode === 'periodo'
                            ? 'text-emerald-800 bg-emerald-50/70'
                            : 'text-emerald-800'
                        }`}
                      >
                        Nuevo del Periodo
                      </th>
                      <th className="py-2.5 px-3 text-right font-black text-[#08264A]">
                        Por Retirar
                      </th>
                      <th className="py-2.5 px-3 text-center font-bold">Obra</th>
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
                            {fm.forecastFeeAmount > 0 ? (
                              `$${fmt(fm.forecastFeeAmount)}`
                            ) : (
                              <span className="text-[10px] text-slate-400 font-sans">
                                Sin definir
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                            ${fmt(fm.recognizedFeeAmount)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-500">
                            ${fmt(row.alreadyCutAmount)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono font-black ${
                              feeViewMode === 'periodo' ? 'bg-emerald-50/40' : ''
                            } ${
                              row.periodRecognizedAmount > 0
                                ? 'text-emerald-700'
                                : 'text-slate-400'
                            }`}
                          >
                            ${fmt(row.periodRecognizedAmount)}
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
                              <span>Abrir</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          )}
        </div>
      </div>

      {/* Modal: Registrar Corte de Periodo de Honorarios (Solo Admin) */}
      {showCutoffModal && isAdmin && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full overflow-hidden">
            <div className="bg-[#08264A] text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Scissors className="w-4 h-4 text-[#00ABD0]" />
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wide">
                    Registrar Corte de Periodo de Honorarios
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Alcance: <strong className="text-[#00ABD0]">{draftCutoffPreview.companyName}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCutoffModal(false)}
                className="p-1 text-slate-300 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmFeeCutoff} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Fecha de Corte *
                  </label>
                  <input
                    type="date"
                    required
                    value={draftCutoffDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftCutoffDate(val);
                      setDraftCutoffLabel(suggestCutoffLabel(val));
                    }}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE]"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Solo incluye avances y gastos de oficina hasta esta fecha. Movimientos posteriores permanecen en el periodo nuevo.
                  </p>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Nombre del Corte *
                  </label>
                  <input
                    type="text"
                    required
                    value={draftCutoffLabel}
                    onChange={(e) => setDraftCutoffLabel(e.target.value)}
                    placeholder="Ej. Cierre Diciembre 2026"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Notas del Cierre (opcional)
                </label>
                <input
                  type="text"
                  value={draftCutoffNotes}
                  onChange={(e) => setDraftCutoffNotes(e.target.value)}
                  placeholder="Ej. Cierre mensual revisado con dirección"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE]"
                />
              </div>

              {/* Live Preview Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between text-[11px] font-black text-[#08264A] uppercase tracking-wide">
                  <span>Resumen del Corte a Guardar ({draftCutoffPreview.cutoffDate})</span>
                  <span className="font-mono text-[#0166FE]">
                    {draftCutoffPreview.projectsWithNewFeesCount} obra(s) con avance nuevo
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="bg-white border border-emerald-200 rounded-lg p-2.5">
                    <div className="text-[10px] font-bold text-emerald-800 uppercase">
                      Hon. del Periodo
                    </div>
                    <div className="text-sm font-black font-mono text-emerald-700 mt-0.5">
                      ${fmt(draftCutoffPreview.totalPeriodRecognized)}
                    </div>
                  </div>
                  <div className="bg-white border border-amber-200 rounded-lg p-2.5">
                    <div className="text-[10px] font-bold text-amber-900 uppercase">
                      Oficina Real
                    </div>
                    <div className="text-sm font-black font-mono text-amber-900 mt-0.5">
                      ${fmt(draftCutoffPreview.totalPeriodOfficeExpenses)}
                    </div>
                  </div>
                  <div className="bg-white border border-sky-200 rounded-lg p-2.5">
                    <div className="text-[10px] font-bold text-sky-900 uppercase">
                      Retiros Bancos
                    </div>
                    <div className="text-sm font-black font-mono text-sky-900 mt-0.5">
                      ${fmt(draftCutoffPreview.totalPeriodFeeWithdrawals)}
                    </div>
                  </div>
                  <div
                    className={`rounded-lg p-2.5 border ${
                      draftCutoffPreview.netPeriodUtility >= 0
                        ? 'bg-[#08264A] text-white border-slate-800'
                        : 'bg-rose-50 text-rose-900 border-rose-300'
                    }`}
                  >
                    <div
                      className={`text-[10px] font-bold uppercase ${
                        draftCutoffPreview.netPeriodUtility >= 0 ? 'text-[#00ABD0]' : 'text-rose-700'
                      }`}
                    >
                      Utilidad Periodo
                    </div>
                    <div className="text-sm font-black font-mono mt-0.5">
                      {draftCutoffPreview.netPeriodUtility >= 0 ? '+' : '-'}$
                      {fmt(Math.abs(draftCutoffPreview.netPeriodUtility))}
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-600 leading-snug">
                  Al guardar este corte, los{' '}
                  <strong className="font-mono">
                    ${fmt(draftCutoffPreview.totalPeriodRecognized)}
                  </strong>{' '}
                  quedarán marcados como cerrados en este periodo y dejarán de arrastrarse en el mes siguiente. Los nuevos avances de obras existentes o proyectos nuevos se sumarán automáticamente en <strong>Periodo Actual</strong>, y siempre podrás consultar el <strong>Panorama Global</strong> o eliminar este corte si necesitas rehacerlo.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCutoffModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-black bg-[#08264A] hover:bg-black text-[#00ABD0] rounded-xl cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  <span>Guardar Corte de Periodo</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
