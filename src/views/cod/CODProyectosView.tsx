import React, { useMemo, useState } from 'react';
import {
  useCOD,
  CODCostCenter,
  CODIncome,
  CODExpense,
  CDOLoanCredit,
} from '../../context/CODContext';
import { RecordDetailModal } from '../../components/RecordDetailModal';
import { ConfirmActionModal } from '../../components/ConfirmActionModal';
import {
  exportTableToExcel,
  exportTableToPDF,
  exportProjectReportToExcel,
  exportProjectReportToPDF,
  RecordDetailField,
} from '../../lib/exportUtils';
import {
  HardHat,
  ArrowLeft,
  Building2,
  Users,
  TrendingUp,
  TrendingDown,
  Wallet,
  CreditCard,
  Search,
  Eye,
  Edit3,
  Power,
  Trash2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Check,
  X,
  Clock,
  CheckCircle2,
  XCircle,
  ArrowUpRight,
  ArrowDownLeft,
  PlusCircle,
} from 'lucide-react';

const fmt = (n: number) =>
  n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type ProjectDetailTab = 'movimientos' | 'ingresos' | 'egresos' | 'prestamos';

interface DetailModalData {
  title: string;
  subtitle?: string;
  filename: string;
  isActive: boolean;
  extraBadge?: string;
  fields: RecordDetailField[];
  notes?: string;
  onEdit?: () => void;
  onToggleActive?: () => void;
  onDelete?: () => void;
}

interface DeleteConfirmData {
  title: string;
  description: string;
  warningNotice?: string;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  onConfirm: () => void;
}

export const CODProyectosView: React.FC = () => {
  const {
    currentUser,
    companies,
    clients,
    costCenters,
    incomes,
    expenses,
    loansCredits,
    selectedCompanyFilter,
    selectedProjectId,
    setSelectedProjectId,
    setActiveModule,
    setPendingAction,
    addCostCenter,
    updateCostCenter,
    toggleCostCenterActive,
    deleteCostCenter,
    toggleIncomeActive,
    deleteIncome,
    toggleExpenseActive,
    deleteExpense,
    approveExpense,
    rejectExpense,
    toggleLoanCreditActive,
    deleteLoanCredit,
    approveLoanDirect,
    rejectLoanDirect,
  } = useCOD();

  const isAdmin = currentUser?.role === 'admin';

  // Directory state
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'active' | 'inactive'>('ALL');
  const [taxMode, setTaxMode] = useState<'con_iva' | 'sin_iva'>('con_iva');
  const [showNewForm, setShowNewForm] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjClientId, setNewProjClientId] = useState('');
  const [newProjCompanyId, setNewProjCompanyId] = useState('');

  // Individual project view state
  const [detailTab, setDetailTab] = useState<ProjectDetailTab>('movimientos');
  const [movSearch, setMovSearch] = useState('');
  const [movMonth, setMovMonth] = useState('');
  const [movStatusFilter, setMovStatusFilter] = useState<'ALL' | 'active' | 'inactive'>('ALL');
  const [isEditingHeader, setIsEditingHeader] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', clientId: '', companyId: '' });

  // Modals
  const [detailModal, setDetailModal] = useState<DetailModalData | null>(null);
  const [deleteModal, setDeleteModal] = useState<DeleteConfirmData | null>(null);

  const activeCompanies = useMemo(
    () => companies.filter((c) => c.isActive !== false),
    [companies]
  );
  const activeClients = useMemo(
    () => clients.filter((c) => c.isActive !== false),
    [clients]
  );

  // Metrics per project
  const projectSummaries = useMemo(() => {
    return costCenters.map((proj) => {
      const companyName = proj.companyId
        ? companies.find((c) => c.id === proj.companyId)?.name || 'Sin S.A. fija'
        : 'Sin S.A. fija (Multi-empresa)';
      const clientObj = clients.find((c) => c.id === proj.clientId);
      const clientName = clientObj?.name || proj.clientName || 'Sin cliente asignado';

      const projIncomes = incomes.filter((i) => i.projectId === proj.id);
      const projExpenses = expenses.filter((e) => e.projectId === proj.id);
      const projLoans = loansCredits.filter((l) => l.projectId === proj.id);

      const activeIncomes = projIncomes.filter((i) => i.isActive !== false);
      const authExpenses = projExpenses.filter(
        (e) => e.isActive !== false && e.approvalStatus === 'autorizado'
      );
      const pendingExpenses = projExpenses.filter(
        (e) => e.isActive !== false && e.approvalStatus === 'pendiente'
      );
      const activeLoans = projLoans.filter(
        (l) => l.isActive !== false && l.status !== 'rechazado' && l.status !== 'pendiente_autorizacion'
      );

      const totalIngresos = activeIncomes.reduce(
        (s, i) => s + (taxMode === 'con_iva' ? i.total : i.subtotal),
        0
      );
      const totalEgresos = authExpenses.reduce(
        (s, e) => s + (taxMode === 'con_iva' ? e.total : e.subtotal),
        0
      );
      const flujoNeto = totalIngresos - totalEgresos;
      const deudaPrestamos = activeLoans.reduce((s, l) => s + l.remainingAmount, 0);
      const totalMovsCount = projIncomes.length + projExpenses.length + projLoans.length;

      return {
        proj,
        companyName,
        clientObj,
        clientName,
        projIncomes,
        projExpenses,
        projLoans,
        activeIncomesCount: activeIncomes.length,
        authExpensesCount: authExpenses.length,
        pendingExpensesCount: pendingExpenses.length,
        activeLoansCount: activeLoans.length,
        totalIngresos,
        totalEgresos,
        flujoNeto,
        deudaPrestamos,
        totalMovsCount,
      };
    });
  }, [costCenters, companies, clients, incomes, expenses, loansCredits, taxMode]);

  const filteredDirectory = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return projectSummaries.filter((item) => {
      if (selectedCompanyFilter !== 'ALL') {
        const matchesCompany =
          item.proj.companyId === selectedCompanyFilter ||
          !item.proj.companyId ||
          item.projIncomes.some((i) => i.companyId === selectedCompanyFilter) ||
          item.projExpenses.some((e) => e.companyId === selectedCompanyFilter) ||
          item.projLoans.some((l) => l.companyId === selectedCompanyFilter);
        if (!matchesCompany) return false;
      }
      const isAct = item.proj.isActive !== false;
      if (activeFilter === 'active' && !isAct) return false;
      if (activeFilter === 'inactive' && isAct) return false;
      if (q) {
        const hay = `${item.proj.name} ${item.clientName} ${item.companyName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projectSummaries, selectedCompanyFilter, activeFilter, searchTerm]);

  const currentProjectSummary = useMemo(() => {
    if (!selectedProjectId) return null;
    return projectSummaries.find((s) => s.proj.id === selectedProjectId) || null;
  }, [projectSummaries, selectedProjectId]);

  const openDeleteProjectModal = (proj: CODCostCenter) => {
    const incCount = incomes.filter((i) => i.projectId === proj.id).length;
    const expCount = expenses.filter((e) => e.projectId === proj.id).length;
    const loanCount = loansCredits.filter((l) => l.projectId === proj.id).length;
    const totalLinked = incCount + expCount + loanCount;

    const parts = [
      incCount > 0 ? `${incCount} ingreso(s)` : null,
      expCount > 0 ? `${expCount} egreso(s)` : null,
      loanCount > 0 ? `${loanCount} préstamo(s)/crédito(s)` : null,
    ].filter(Boolean);

    const isAct = proj.isActive !== false;

    setDeleteModal({
      title: `¿Eliminar proyecto "${proj.name}"?`,
      description: `Esta acción eliminará permanentemente el proyecto del catálogo en Supabase.`,
      warningNotice:
        totalLinked > 0
          ? `ATENCIÓN: Este proyecto tiene ${parts.join(', ')} registrados. Si lo borras, esos movimientos y los saldos bancarios NO se eliminarán ni se descuadrarán y conservarán el nombre histórico del proyecto, pero se perderá el enlace al expediente. Te recomendamos DESACTIVAR el proyecto en lugar de borrarlo.`
          : undefined,
      secondaryActionLabel:
        totalLinked > 0 && isAct ? 'Desactivar en su lugar (Recomendado)' : undefined,
      onSecondaryAction:
        totalLinked > 0 && isAct
          ? () => {
              toggleCostCenterActive(proj.id);
              setDeleteModal(null);
            }
          : undefined,
      onConfirm: () => {
        deleteCostCenter(proj.id);
        if (selectedProjectId === proj.id) {
          setSelectedProjectId(null);
        }
        setDeleteModal(null);
      },
    });
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;
    const created = addCostCenter(
      newProjName.trim(),
      newProjCompanyId || undefined,
      newProjClientId || undefined
    );
    setNewProjName('');
    setNewProjClientId('');
    setNewProjCompanyId('');
    setShowNewForm(false);
    setSelectedProjectId(created.id);
  };

  const jumpNewIncome = (projectId: string) => {
    setPendingAction({ type: 'new_income', projectId });
    setActiveModule('cdo_ingresos');
  };

  const jumpNewExpense = (projectId: string) => {
    setPendingAction({ type: 'new_expense', projectId });
    setActiveModule('cdo_egresos');
  };

  const jumpEditIncome = (recordId: string) => {
    setPendingAction({ type: 'edit_income', recordId });
    setActiveModule('cdo_ingresos');
  };

  const jumpEditExpense = (recordId: string) => {
    setPendingAction({ type: 'edit_expense', recordId });
    setActiveModule('cdo_egresos');
  };

  const jumpEditLoan = (recordId: string) => {
    setPendingAction({ type: 'edit_loan', recordId });
    setActiveModule('cdo_prestamos');
  };

  const handleExportDirectory = (format: 'excel' | 'pdf') => {
    const fn = format === 'excel' ? exportTableToExcel : exportTableToPDF;
    const activeRows = filteredDirectory.filter((d) => d.proj.isActive !== false);
    fn({
      filename: 'CDO_Cartera_Proyectos',
      sheetName: 'Proyectos',
      title: `Cartera de Proyectos (${taxMode === 'con_iva' ? 'Con IVA 16%' : 'Sin IVA'})`,
      subtitle: `${filteredDirectory.length} proyecto(s)`,
      orientation: 'landscape',
      kpis: [
        { label: 'Proyectos Activos', value: String(activeRows.length) },
        {
          label: 'Total Ingresos',
          value: `$${fmt(activeRows.reduce((s, r) => s + r.totalIngresos, 0))}`,
        },
        {
          label: 'Total Egresos',
          value: `$${fmt(activeRows.reduce((s, r) => s + r.totalEgresos, 0))}`,
        },
        {
          label: 'Utilidad / Flujo Neto',
          value: `$${fmt(activeRows.reduce((s, r) => s + r.flujoNeto, 0))}`,
        },
      ],
      columns: [
        { header: 'Proyecto / Obra', key: 'name', width: 28 },
        { header: 'Cliente', key: 'client', width: 22 },
        { header: 'S.A. Responsable', key: 'company', width: 20 },
        { header: 'Ingresos', key: 'ingresos', format: 'currency', width: 16 },
        { header: 'Egresos', key: 'egresos', format: 'currency', width: 16 },
        { header: 'Flujo / Utilidad', key: 'neto', format: 'currency', width: 16 },
        { header: 'Deuda Préstamos', key: 'deuda', format: 'currency', width: 16 },
        { header: 'Estado', key: 'status', width: 11 },
      ],
      rows: filteredDirectory.map((d) => ({
        name: d.proj.name,
        client: d.clientName,
        company: d.companyName,
        ingresos: d.totalIngresos,
        egresos: d.totalEgresos,
        neto: d.flujoNeto,
        deuda: d.deudaPrestamos,
        status: d.proj.isActive !== false ? 'Activo' : 'Inactivo',
      })),
      summaryRow: {
        name: 'TOTALES (ACTIVOS)',
        ingresos: activeRows.reduce((s, r) => s + r.totalIngresos, 0),
        egresos: activeRows.reduce((s, r) => s + r.totalEgresos, 0),
        neto: activeRows.reduce((s, r) => s + r.flujoNeto, 0),
        deuda: activeRows.reduce((s, r) => s + r.deudaPrestamos, 0),
      },
    });
  };

  // =========================================================================
  // INDIVIDUAL PROJECT DOSSIER VIEW
  // =========================================================================
  if (currentProjectSummary) {
    const {
      proj,
      companyName,
      clientObj,
      clientName,
      projIncomes,
      projExpenses,
      projLoans,
      activeIncomesCount,
      authExpensesCount,
      pendingExpensesCount,
      activeLoansCount,
      totalIngresos,
      totalEgresos,
      flujoNeto,
      deudaPrestamos,
    } = currentProjectSummary;

    const isProjActive = proj.isActive !== false;
    const marginPct = totalIngresos > 0 ? (flujoNeto / totalIngresos) * 100 : 0;

    const filterMov = (date: string, text: string, isActive?: boolean) => {
      const act = isActive !== false;
      if (movStatusFilter === 'active' && !act) return false;
      if (movStatusFilter === 'inactive' && act) return false;
      if (movMonth && !date.startsWith(movMonth)) return false;
      const q = movSearch.trim().toLowerCase();
      if (q && !text.toLowerCase().includes(q)) return false;
      return true;
    };

    const filteredIncomes = projIncomes
      .filter((i) =>
        filterMov(i.date, `${i.concept} ${i.clientName || ''} ${i.accountName} ${i.companyName}`, i.isActive)
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.timestamp - a.timestamp);

    const filteredExpenses = projExpenses
      .filter((e) =>
        filterMov(
          e.date,
          `${e.concept} ${e.clientName || ''} ${e.accountName} ${e.companyName} ${e.approvalStatus}`,
          e.isActive
        )
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.timestamp - a.timestamp);

    const filteredLoans = projLoans
      .filter((l) =>
        filterMov(
          l.date,
          `${l.title} ${l.institution} ${l.clientName || ''} ${l.accountName || ''} ${l.status}`,
          l.isActive
        )
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.timestamp - a.timestamp);

    // Unified chronological ledger (oldest -> newest to compute running balance, then reversed)
    type UnifiedItem =
      | { kind: 'ingreso'; date: string; timestamp: number; raw: CODIncome; amount: number; runningBalance: number }
      | { kind: 'egreso'; date: string; timestamp: number; raw: CODExpense; amount: number; runningBalance: number };

    const unifiedLedger: UnifiedItem[] = (() => {
      const merged: (
        | { kind: 'ingreso'; date: string; timestamp: number; raw: CODIncome; amount: number }
        | { kind: 'egreso'; date: string; timestamp: number; raw: CODExpense; amount: number }
      )[] = [
        ...filteredIncomes.map((inc) => ({
          kind: 'ingreso' as const,
          date: inc.date,
          timestamp: inc.timestamp,
          raw: inc,
          amount: taxMode === 'con_iva' ? inc.total : inc.subtotal,
        })),
        ...filteredExpenses.map((exp) => ({
          kind: 'egreso' as const,
          date: exp.date,
          timestamp: exp.timestamp,
          raw: exp,
          amount: taxMode === 'con_iva' ? exp.total : exp.subtotal,
        })),
      ];

      merged.sort((a, b) => a.date.localeCompare(b.date) || a.timestamp - b.timestamp);
      let acc = 0;
      const withBalance: UnifiedItem[] = merged.map((m) => {
        const countsInBalance =
          m.raw.isActive !== false &&
          (m.kind === 'ingreso' || m.raw.approvalStatus === 'autorizado');
        if (countsInBalance) {
          acc += m.kind === 'ingreso' ? m.amount : -m.amount;
        }
        return { ...m, runningBalance: acc };
      });
      return withBalance.reverse();
    })();

    const buildFullProjectReportConfig = () => {
      const safeFile = `CDO_Expediente_${proj.name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32)}`;
      return {
        filename: safeFile,
        projectName: proj.name,
        subtitle: `Cliente: ${clientName} · S.A.: ${companyName} · Base: ${taxMode === 'con_iva' ? 'Con IVA 16%' : 'Sin IVA'}`,
        statusLabel: isProjActive ? 'Activo' : 'Inactivo',
        infoFields: [
          { label: 'Proyecto / Obra', value: proj.name },
          { label: 'Sociedad Anónima (S.A.)', value: companyName },
          { label: 'Cliente Asociado', value: clientName },
          { label: 'RFC Cliente', value: clientObj?.rfc || '—' },
          { label: 'Contacto Cliente', value: clientObj?.contact || '—' },
          { label: 'Estado del Proyecto', value: isProjActive ? 'Activo' : 'Inactivo' },
        ],
        kpis: [
          { label: `Ingresos (${activeIncomesCount})`, value: `$${fmt(totalIngresos)}` },
          { label: `Egresos (${authExpensesCount})`, value: `$${fmt(totalEgresos)}` },
          { label: 'Utilidad / Flujo Neto', value: `$${fmt(flujoNeto)}` },
          { label: 'Préstamos Pendientes', value: `$${fmt(deudaPrestamos)}` },
        ],
        sections: [
          {
            sheetName: 'Ingresos',
            title: 'Ingresos del Proyecto',
            columns: [
              { header: 'Fecha', key: 'date', width: 12 },
              { header: 'Concepto', key: 'concept', width: 30 },
              { header: 'Cliente', key: 'client', width: 22 },
              { header: 'Cuenta Depósito', key: 'account', width: 20 },
              { header: 'Subtotal s/IVA', key: 'subtotal', format: 'currency' as const, width: 15 },
              { header: 'IVA 16%', key: 'iva', format: 'currency' as const, width: 14 },
              { header: 'Total c/IVA', key: 'total', format: 'currency' as const, width: 15 },
              { header: 'Estado', key: 'status', width: 11 },
            ],
            rows: filteredIncomes.map((i) => ({
              date: i.date,
              concept: i.concept,
              client: i.clientName || '—',
              account: i.accountName,
              subtotal: i.subtotal,
              iva: i.iva,
              total: i.total,
              status: i.isActive !== false ? 'Activo' : 'Inactivo',
            })),
            summaryRow: {
              concept: 'TOTAL INGRESOS ACTIVOS',
              subtotal: filteredIncomes
                .filter((i) => i.isActive !== false)
                .reduce((s, i) => s + i.subtotal, 0),
              iva: filteredIncomes
                .filter((i) => i.isActive !== false)
                .reduce((s, i) => s + i.iva, 0),
              total: filteredIncomes
                .filter((i) => i.isActive !== false)
                .reduce((s, i) => s + i.total, 0),
            },
          },
          {
            sheetName: 'Egresos',
            title: 'Egresos del Proyecto',
            columns: [
              { header: 'Fecha', key: 'date', width: 12 },
              { header: 'Concepto / Proveedor', key: 'concept', width: 30 },
              { header: 'Cuenta Origen', key: 'account', width: 20 },
              { header: 'Autorización', key: 'approval', width: 13 },
              { header: 'Subtotal s/IVA', key: 'subtotal', format: 'currency' as const, width: 15 },
              { header: 'IVA 16%', key: 'iva', format: 'currency' as const, width: 14 },
              { header: 'Total c/IVA', key: 'total', format: 'currency' as const, width: 15 },
              { header: 'Estado', key: 'status', width: 11 },
            ],
            rows: filteredExpenses.map((e) => ({
              date: e.date,
              concept: e.concept,
              account: e.accountName,
              approval: e.approvalStatus,
              subtotal: e.subtotal,
              iva: e.iva,
              total: e.total,
              status: e.isActive !== false ? 'Activo' : 'Inactivo',
            })),
            summaryRow: {
              concept: 'TOTAL EGRESOS AUTORIZADOS',
              subtotal: filteredExpenses
                .filter((e) => e.isActive !== false && e.approvalStatus === 'autorizado')
                .reduce((s, e) => s + e.subtotal, 0),
              iva: filteredExpenses
                .filter((e) => e.isActive !== false && e.approvalStatus === 'autorizado')
                .reduce((s, e) => s + e.iva, 0),
              total: filteredExpenses
                .filter((e) => e.isActive !== false && e.approvalStatus === 'autorizado')
                .reduce((s, e) => s + e.total, 0),
            },
          },
          {
            sheetName: 'Prestamos y Creditos',
            title: 'Préstamos y Tarjetas del Proyecto',
            columns: [
              { header: 'Fecha', key: 'date', width: 12 },
              { header: 'Tipo', key: 'kind', width: 16 },
              { header: 'Concepto', key: 'title', width: 26 },
              { header: 'Banco / Acreedor', key: 'institution', width: 20 },
              { header: 'Original', key: 'original', format: 'currency' as const, width: 15 },
              { header: 'Abonado', key: 'paid', format: 'currency' as const, width: 15 },
              { header: 'Saldo Pendiente', key: 'remaining', format: 'currency' as const, width: 15 },
              { header: 'Estatus', key: 'loanStatus', width: 14 },
            ],
            rows: filteredLoans.map((l) => ({
              date: l.date,
              kind: l.kind === 'prestamo' ? 'Préstamo' : 'Crédito / Tarjeta',
              title: l.title,
              institution: l.institution,
              original: l.originalAmount,
              paid: l.paidAmount,
              remaining: l.remainingAmount,
              loanStatus: l.status,
            })),
            summaryRow: {
              title: 'TOTAL PENDIENTE ACTIVO',
              original: filteredLoans
                .filter((l) => l.isActive !== false && l.status !== 'rechazado')
                .reduce((s, l) => s + l.originalAmount, 0),
              paid: filteredLoans
                .filter((l) => l.isActive !== false && l.status !== 'rechazado')
                .reduce((s, l) => s + l.paidAmount, 0),
              remaining: filteredLoans
                .filter((l) => l.isActive !== false && l.status !== 'rechazado')
                .reduce((s, l) => s + l.remainingAmount, 0),
            },
          },
        ],
      };
    };

    return (
      <div className="space-y-5">
        {/* Top Bar: Back + Quick Project Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setSelectedProjectId(null);
                setIsEditingHeader(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-bold rounded-xl cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Todos los Proyectos</span>
            </button>

            <select
              value={proj.id}
              onChange={(e) => {
                setSelectedProjectId(e.target.value);
                setIsEditingHeader(false);
              }}
              className="px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-xl text-slate-800 cursor-pointer focus:outline-hidden focus:border-amber-500"
              title="Cambiar rápidamente a otro proyecto"
            >
              {costCenters.map((p) => (
                <option key={p.id} value={p.id}>
                  Proyecto: {p.name} {p.isActive === false ? '(Inactivo)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1 text-xs">
              <button
                type="button"
                onClick={() => setTaxMode('con_iva')}
                className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                  taxMode === 'con_iva' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                Con IVA
              </button>
              <button
                type="button"
                onClick={() => setTaxMode('sin_iva')}
                className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                  taxMode === 'sin_iva' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                Sin IVA
              </button>
            </div>

            <button
              type="button"
              onClick={() => exportProjectReportToExcel(buildFullProjectReportConfig())}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Reporte Excel</span>
            </button>

            <button
              type="button"
              onClick={() => exportProjectReportToPDF(buildFullProjectReportConfig())}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Reporte PDF</span>
            </button>
          </div>
        </div>

        {/* Project Identity Hero Card */}
        <div className="bg-[#0B2545] text-white rounded-2xl p-5 shadow-sm">
          {isEditingHeader ? (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Nombre del Proyecto / Obra *
                </label>
                <input
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-white text-slate-900 rounded-xl font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Cliente</label>
                <select
                  value={editForm.clientId}
                  onChange={(e) => setEditForm({ ...editForm, clientId: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-white text-slate-900 rounded-xl"
                >
                  <option value="">-- Sin cliente --</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  S.A. Sugerida (Opcional)
                </label>
                <select
                  value={editForm.companyId}
                  onChange={(e) => setEditForm({ ...editForm, companyId: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-white text-slate-900 rounded-xl"
                >
                  <option value="">-- Sin S.A. fija (Multi-empresa) --</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4 flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (editForm.name.trim()) {
                      updateCostCenter(proj.id, {
                        name: editForm.name.trim(),
                        clientId: editForm.clientId || undefined,
                        companyId: editForm.companyId || undefined,
                      });
                    }
                    setIsEditingHeader(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Guardar Cambios</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingHeader(false)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancelar</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <HardHat className="w-5 h-5 text-amber-400 shrink-0" />
                  <h1 className="text-xl md:text-2xl font-black tracking-tight">{proj.name}</h1>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                      isProjActive
                        ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                        : 'bg-slate-600 text-slate-200'
                    }`}
                  >
                    {isProjActive ? 'Proyecto Activo' : 'Proyecto Inactivo'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-amber-400" />
                    Cliente: <strong className="text-white">{clientName}</strong>
                    {clientObj?.rfc ? ` (${clientObj.rfc})` : ''}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-amber-400" />
                    S.A.: <strong className="text-white">{companyName}</strong>
                  </span>
                  {clientObj?.contact && (
                    <span className="text-slate-300">Contacto: {clientObj.contact}</span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isProjActive && (
                  <>
                    <button
                      type="button"
                      onClick={() => jumpNewIncome(proj.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl cursor-pointer shadow-2xs"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Nuevo Ingreso</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpNewExpense(proj.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-xl cursor-pointer shadow-2xs"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Nuevo Egreso</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditForm({
                      name: proj.name,
                      clientId: proj.clientId || '',
                      companyId: proj.companyId || '',
                    });
                    setIsEditingHeader(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editar</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleCostCenterActive(proj.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-amber-400/20 text-amber-300 text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{isProjActive ? 'Desactivar' : 'Reactivar'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openDeleteProjectModal(proj)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-500/20 hover:bg-rose-600 text-rose-200 hover:text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Borrar</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 4 Financial KPIs of the Project */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>INGRESOS DEL PROYECTO</span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-black text-emerald-700 font-mono tabular-nums">
              ${fmt(totalIngresos)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {activeIncomesCount} ingreso(s) activo(s) · {taxMode === 'con_iva' ? 'c/IVA' : 's/IVA'}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>EGRESOS AUTORIZADOS</span>
              <TrendingDown className="w-4 h-4 text-rose-600" />
            </div>
            <div className="mt-2 text-2xl font-black text-rose-700 font-mono tabular-nums">
              ${fmt(totalEgresos)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {authExpensesCount} egreso(s)
              {pendingExpensesCount > 0 ? ` · ${pendingExpensesCount} por autorizar` : ''}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>UTILIDAD / FLUJO NETO</span>
              <Wallet className="w-4 h-4 text-[#0B2545]" />
            </div>
            <div
              className={`mt-2 text-2xl font-black font-mono tabular-nums ${
                flujoNeto >= 0 ? 'text-[#0B2545]' : 'text-rose-700'
              }`}
            >
              {flujoNeto >= 0 ? '+' : '-'}${fmt(Math.abs(flujoNeto))}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {totalIngresos > 0
                ? `Margen neto: ${marginPct.toFixed(1)}%`
                : 'Ingresos menos egresos autorizados'}
            </div>
          </div>

          <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
              <span>PRÉSTAMOS / CRÉDITOS</span>
              <CreditCard className="w-4 h-4 text-amber-400" />
            </div>
            <div className="mt-2 text-2xl font-black text-amber-400 font-mono tabular-nums">
              ${fmt(deudaPrestamos)}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              {activeLoansCount} crédito(s) activo(s) asignado(s) a esta obra
            </div>
          </div>
        </div>

        {/* Sub-tabs + Local Search Bar */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'movimientos', label: 'Estado de Cuenta', count: unifiedLedger.length },
                  { id: 'ingresos', label: 'Ingresos', count: filteredIncomes.length },
                  { id: 'egresos', label: 'Egresos', count: filteredExpenses.length },
                  { id: 'prestamos', label: 'Préstamos y Tarjetas', count: filteredLoans.length },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDetailTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    detailTab === tab.id
                      ? 'bg-[#0B2545] text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 rounded ${
                      detailTab === tab.id ? 'bg-amber-400/20 text-amber-300' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={movSearch}
                  onChange={(e) => setMovSearch(e.target.value)}
                  placeholder="Buscar concepto, banco..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:border-amber-500 w-44"
                />
              </div>

              <input
                type="month"
                value={movMonth}
                onChange={(e) => setMovMonth(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:border-amber-500"
                title="Filtrar por mes"
              />

              <div className="inline-flex bg-white border border-slate-200 rounded-lg p-0.5 text-[11px]">
                {(
                  [
                    { id: 'ALL', label: 'Todos' },
                    { id: 'active', label: 'Activos' },
                    { id: 'inactive', label: 'Inactivos' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setMovStatusFilter(st.id)}
                    className={`px-2 py-1 rounded-md font-bold cursor-pointer ${
                      movStatusFilter === st.id
                        ? 'bg-slate-900 text-amber-400'
                        : 'text-slate-600'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* SUBTAB 1: ESTADO DE CUENTA UNIFICADO */}
          {detailTab === 'movimientos' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#0B2545] text-white">
                    <th className="py-3 px-3 text-left font-bold whitespace-nowrap">Fecha</th>
                    <th className="py-3 px-3 text-left font-bold">Tipo</th>
                    <th className="py-3 px-3 text-left font-bold min-w-[200px]">Concepto</th>
                    <th className="py-3 px-3 text-left font-bold">Cuenta / Banco</th>
                    <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Ingreso (+)</th>
                    <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Egreso (−)</th>
                    <th className="py-3 px-3 text-right font-black bg-[#061830] text-amber-300 whitespace-nowrap">
                      Flujo Acumulado
                    </th>
                    <th className="py-3 px-3 text-center font-bold">Ver</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {unifiedLedger.map((item) => {
                    const isAct = item.raw.isActive !== false;
                    const isPendingExp =
                      item.kind === 'egreso' && item.raw.approvalStatus === 'pendiente';
                    const isRejectedExp =
                      item.kind === 'egreso' && item.raw.approvalStatus === 'rechazado';

                    return (
                      <tr
                        key={`${item.kind}-${item.raw.id}`}
                        className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50/90 opacity-60'}
                      >
                        <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {item.date}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {item.kind === 'ingreso' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              <ArrowDownLeft className="w-3 h-3" />
                              Ingreso
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                              <ArrowUpRight className="w-3 h-3" />
                              Egreso
                              {isPendingExp ? ' (Pend.)' : isRejectedExp ? ' (Rech.)' : ''}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-semibold text-slate-900">
                          <span className={!isAct ? 'line-through' : ''}>{item.raw.concept}</span>
                          {!isAct && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                              Inactivo
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-slate-600">{item.raw.accountName}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">
                          {item.kind === 'ingreso' ? `+$${fmt(item.amount)}` : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-rose-700">
                          {item.kind === 'egreso' ? `-$${fmt(item.amount)}` : '—'}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums font-black bg-slate-50/70 ${
                            item.runningBalance >= 0 ? 'text-[#0B2545]' : 'text-rose-700'
                          }`}
                        >
                          ${fmt(item.runningBalance)}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              if (item.kind === 'ingreso') {
                                const r = item.raw;
                                setDetailModal({
                                  title: 'Detalle de Ingreso del Proyecto',
                                  subtitle: r.concept,
                                  filename: `CDO_Ingreso_${r.id}`,
                                  isActive: r.isActive !== false,
                                  fields: [
                                    { label: 'Proyecto / Obra', value: proj.name },
                                    { label: 'Fecha', value: r.date },
                                    { label: 'Concepto', value: r.concept },
                                    { label: 'Cliente', value: r.clientName || '—' },
                                    { label: 'S.A.', value: r.companyName },
                                    { label: 'Cuenta Depósito', value: r.accountName },
                                    { label: 'Subtotal s/IVA', value: `$${fmt(r.subtotal)}` },
                                    { label: 'IVA 16%', value: `$${fmt(r.iva)}` },
                                    { label: 'Total c/IVA', value: `$${fmt(r.total)}`, highlight: true },
                                  ],
                                  onEdit: () => jumpEditIncome(r.id),
                                  onToggleActive: () => toggleIncomeActive(r.id),
                                  onDelete: isAdmin
                                    ? () =>
                                        setDeleteModal({
                                          title: '¿Eliminar ingreso?',
                                          description: `Se eliminará "${r.concept}" ($${fmt(r.total)}) de Supabase.`,
                                          onConfirm: () => {
                                            deleteIncome(r.id);
                                            setDeleteModal(null);
                                          },
                                        })
                                    : undefined,
                                });
                              } else {
                                const r = item.raw;
                                const canModExp = isAdmin || r.approvalStatus !== 'autorizado';
                                setDetailModal({
                                  title: 'Detalle de Egreso del Proyecto',
                                  subtitle: r.concept,
                                  filename: `CDO_Egreso_${r.id}`,
                                  isActive: r.isActive !== false,
                                  extraBadge: r.approvalStatus.toUpperCase(),
                                  fields: [
                                    { label: 'Proyecto / Obra', value: proj.name },
                                    { label: 'Fecha', value: r.date },
                                    { label: 'Concepto / Proveedor', value: r.concept },
                                    { label: 'Cliente', value: r.clientName || '—' },
                                    { label: 'S.A.', value: r.companyName },
                                    { label: 'Cuenta Origen', value: r.accountName },
                                    { label: 'Subtotal s/IVA', value: `$${fmt(r.subtotal)}` },
                                    { label: 'IVA 16%', value: `$${fmt(r.iva)}` },
                                    { label: 'Total c/IVA', value: `$${fmt(r.total)}`, highlight: true },
                                    { label: 'Autorización', value: r.approvalStatus },
                                  ],
                                  notes: r.rejectionReason,
                                  onEdit: canModExp ? () => jumpEditExpense(r.id) : undefined,
                                  onToggleActive: canModExp ? () => toggleExpenseActive(r.id) : undefined,
                                  onDelete: canModExp
                                    ? () =>
                                        setDeleteModal({
                                          title: '¿Eliminar egreso?',
                                          description: `Se eliminará "${r.concept}" ($${fmt(r.total)}) de Supabase.`,
                                          warningNotice: r.linkedLoanId
                                            ? r.expenseKind === 'abono_prestamo'
                                              ? 'Este egreso es un abono a préstamo: al eliminarlo se revertirá el saldo abonado en Préstamos y Tarjetas.'
                                              : 'Este egreso está vinculado a un Préstamo/Tarjeta: al eliminarlo también se eliminará el registro asociado.'
                                            : undefined,
                                          onConfirm: () => {
                                            deleteExpense(r.id);
                                            setDeleteModal(null);
                                          },
                                        })
                                    : undefined,
                                });
                              }
                            }}
                            title="Ver ficha y exportar"
                            className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {unifiedLedger.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        Este proyecto aún no tiene ingresos ni egresos registrados con estos filtros.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* SUBTAB 2: INGRESOS */}
          {detailTab === 'ingresos' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#0B2545] text-white">
                    <th className="py-3 px-3 text-left font-bold">Fecha</th>
                    <th className="py-3 px-3 text-left font-bold">Concepto</th>
                    <th className="py-3 px-3 text-left font-bold">Cliente</th>
                    <th className="py-3 px-3 text-left font-bold">Cuenta Depósito</th>
                    <th className="py-3 px-3 text-right font-bold">s/IVA</th>
                    <th className="py-3 px-3 text-right font-bold">IVA 16%</th>
                    <th className="py-3 px-3 text-right font-black bg-[#061830] text-amber-300">
                      Total c/IVA
                    </th>
                    <th className="py-3 px-3 text-center font-bold">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredIncomes.map((inc) => {
                    const isAct = inc.isActive !== false;
                    return (
                      <tr
                        key={inc.id}
                        className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50/90 opacity-60'}
                      >
                        <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {inc.date}
                        </td>
                        <td className="py-3 px-3 font-bold text-slate-900">
                          <span className={!isAct ? 'line-through' : ''}>{inc.concept}</span>
                          {!isAct && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                              Inactivo
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-slate-600">{inc.clientName || '—'}</td>
                        <td className="py-3 px-3 text-slate-700">{inc.accountName}</td>
                        <td className="py-3 px-3 text-right font-mono">${fmt(inc.subtotal)}</td>
                        <td className="py-3 px-3 text-right font-mono text-slate-500">
                          ${fmt(inc.iva)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-black text-emerald-700 bg-slate-50/70">
                          ${fmt(inc.total)}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setDetailModal({
                                  title: 'Ficha de Ingreso',
                                  subtitle: inc.concept,
                                  filename: `CDO_Ingreso_${inc.id}`,
                                  isActive: isAct,
                                  fields: [
                                    { label: 'Proyecto', value: proj.name },
                                    { label: 'Fecha', value: inc.date },
                                    { label: 'Concepto', value: inc.concept },
                                    { label: 'Cliente', value: inc.clientName || '—' },
                                    { label: 'Cuenta Depósito', value: inc.accountName },
                                    { label: 'Subtotal s/IVA', value: `$${fmt(inc.subtotal)}` },
                                    { label: 'IVA 16%', value: `$${fmt(inc.iva)}` },
                                    { label: 'Total c/IVA', value: `$${fmt(inc.total)}`, highlight: true },
                                  ],
                                  onEdit: () => jumpEditIncome(inc.id),
                                  onToggleActive: () => toggleIncomeActive(inc.id),
                                  onDelete: isAdmin
                                    ? () =>
                                        setDeleteModal({
                                          title: '¿Eliminar ingreso?',
                                          description: `Se eliminará "${inc.concept}" por $${fmt(inc.total)} de Supabase.`,
                                          onConfirm: () => {
                                            deleteIncome(inc.id);
                                            setDeleteModal(null);
                                          },
                                        })
                                    : undefined,
                                })
                              }
                              className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                              title="Ver"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => jumpEditIncome(inc.id)}
                              className="p-1.5 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                              title="Editar en Ingresos"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleIncomeActive(inc.id)}
                              className={`p-1.5 rounded-lg cursor-pointer ${
                                isAct
                                  ? 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                                  : 'text-emerald-600 hover:bg-emerald-50'
                              }`}
                              title={isAct ? 'Desactivar' : 'Reactivar'}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteModal({
                                    title: '¿Eliminar ingreso?',
                                    description: `Se eliminará "${inc.concept}" por $${fmt(inc.total)} de Supabase.`,
                                    onConfirm: () => {
                                      deleteIncome(inc.id);
                                      setDeleteModal(null);
                                    },
                                  })
                                }
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                title="Eliminar (Solo Admin)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredIncomes.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        Sin ingresos registrados para este proyecto.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* SUBTAB 3: EGRESOS */}
          {detailTab === 'egresos' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#0B2545] text-white">
                    <th className="py-3 px-3 text-left font-bold">Fecha</th>
                    <th className="py-3 px-3 text-left font-bold">Concepto / Proveedor</th>
                    <th className="py-3 px-3 text-left font-bold">Cuenta Origen</th>
                    <th className="py-3 px-3 text-center font-bold">Autorización</th>
                    <th className="py-3 px-3 text-right font-bold">s/IVA</th>
                    <th className="py-3 px-3 text-right font-black bg-[#061830] text-amber-300">
                      Total c/IVA
                    </th>
                    <th className="py-3 px-3 text-center font-bold">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredExpenses.map((exp) => {
                    const isAct = exp.isActive !== false;
                    const canModExp = isAdmin || exp.approvalStatus !== 'autorizado';
                    return (
                      <tr
                        key={exp.id}
                        className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50/90 opacity-60'}
                      >
                        <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {exp.date}
                        </td>
                        <td className="py-3 px-3 font-bold text-slate-900">
                          <span className={!isAct ? 'line-through' : ''}>{exp.concept}</span>
                          {!isAct && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                              Inactivo
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-slate-700">{exp.accountName}</td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          {exp.approvalStatus === 'autorizado' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              Autorizado
                            </span>
                          )}
                          {exp.approvalStatus === 'pendiente' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                              <Clock className="w-3 h-3" />
                              Pendiente
                            </span>
                          )}
                          {exp.approvalStatus === 'rechazado' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                              <XCircle className="w-3 h-3" />
                              Rechazado
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono">${fmt(exp.subtotal)}</td>
                        <td className="py-3 px-3 text-right font-mono font-black text-rose-700 bg-slate-50/70">
                          ${fmt(exp.total)}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {isAdmin && exp.approvalStatus === 'pendiente' && isAct && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => approveExpense(exp.id)}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded-lg cursor-pointer"
                                >
                                  Autorizar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => rejectExpense(exp.id)}
                                  className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold rounded-lg cursor-pointer"
                                >
                                  Rechazar
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setDetailModal({
                                  title: 'Ficha de Egreso',
                                  subtitle: exp.concept,
                                  filename: `CDO_Egreso_${exp.id}`,
                                  isActive: isAct,
                                  extraBadge: exp.approvalStatus.toUpperCase(),
                                  fields: [
                                    { label: 'Proyecto', value: proj.name },
                                    { label: 'Fecha', value: exp.date },
                                    { label: 'Concepto', value: exp.concept },
                                    { label: 'Cuenta Origen', value: exp.accountName },
                                    { label: 'Subtotal s/IVA', value: `$${fmt(exp.subtotal)}` },
                                    { label: 'IVA 16%', value: `$${fmt(exp.iva)}` },
                                    { label: 'Total c/IVA', value: `$${fmt(exp.total)}`, highlight: true },
                                    { label: 'Estatus', value: exp.approvalStatus },
                                  ],
                                  notes: exp.rejectionReason,
                                  onEdit: canModExp ? () => jumpEditExpense(exp.id) : undefined,
                                  onToggleActive: canModExp ? () => toggleExpenseActive(exp.id) : undefined,
                                  onDelete: canModExp
                                    ? () =>
                                        setDeleteModal({
                                          title: '¿Eliminar egreso?',
                                          description: `Se eliminará "${exp.concept}" por $${fmt(exp.total)} de Supabase.`,
                                          warningNotice: exp.linkedLoanId
                                            ? exp.expenseKind === 'abono_prestamo'
                                              ? 'Al eliminar este abono, el saldo pagado del préstamo vinculado se revertirá.'
                                              : 'Al eliminar este egreso, también se eliminará el préstamo o crédito vinculado.'
                                            : undefined,
                                          onConfirm: () => {
                                            deleteExpense(exp.id);
                                            setDeleteModal(null);
                                          },
                                        })
                                    : undefined,
                                })
                              }
                              className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                              title="Ver"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {canModExp && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => jumpEditExpense(exp.id)}
                                  className="p-1.5 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                                  title="Editar en Egresos"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleExpenseActive(exp.id)}
                                  className={`p-1.5 rounded-lg cursor-pointer ${
                                    isAct
                                      ? 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                                      : 'text-emerald-600 hover:bg-emerald-50'
                                  }`}
                                  title={isAct ? 'Desactivar' : 'Reactivar'}
                                >
                                  <Power className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteModal({
                                      title: '¿Eliminar egreso?',
                                      description: `Se eliminará "${exp.concept}" por $${fmt(exp.total)} de Supabase.`,
                                      warningNotice: exp.linkedLoanId
                                        ? exp.expenseKind === 'abono_prestamo'
                                          ? 'Al eliminar este abono, el saldo pagado del préstamo vinculado se revertirá.'
                                          : 'Al eliminar este egreso, también se eliminará el préstamo o crédito vinculado.'
                                        : undefined,
                                      onConfirm: () => {
                                        deleteExpense(exp.id);
                                        setDeleteModal(null);
                                      },
                                    })
                                  }
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                  title="Eliminar"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredExpenses.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Sin egresos registrados para este proyecto.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* SUBTAB 4: PRÉSTAMOS Y TARJETAS */}
          {detailTab === 'prestamos' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#0B2545] text-white">
                    <th className="py-3 px-3 text-left font-bold">Fecha</th>
                    <th className="py-3 px-3 text-left font-bold">Concepto / Banco</th>
                    <th className="py-3 px-3 text-right font-bold">Original</th>
                    <th className="py-3 px-3 text-right font-bold">Abonado</th>
                    <th className="py-3 px-3 text-right font-black bg-[#061830] text-amber-300">
                      Saldo Pendiente
                    </th>
                    <th className="py-3 px-3 text-center font-bold">Estatus</th>
                    <th className="py-3 px-3 text-center font-bold">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredLoans.map((loan) => {
                    const isAct = loan.isActive !== false;
                    const canModLoan = isAdmin || (loan.status !== 'activo' && loan.status !== 'liquidado');
                    return (
                      <tr
                        key={loan.id}
                        className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50/90 opacity-60'}
                      >
                        <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {loan.date}
                        </td>
                        <td className="py-3 px-3">
                          <div className={`font-bold text-slate-900 ${!isAct ? 'line-through' : ''}`}>
                            {loan.title}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {loan.institution}
                            {loan.cardLast4 ? ` · Tarjeta *${loan.cardLast4}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono">${fmt(loan.originalAmount)}</td>
                        <td className="py-3 px-3 text-right font-mono text-emerald-700">
                          ${fmt(loan.paidAmount)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-black text-[#0B2545] bg-slate-50/70">
                          ${fmt(loan.remainingAmount)}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                            {loan.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {isAdmin && loan.status === 'pendiente_autorizacion' && isAct && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => approveLoanDirect(loan.id)}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded-lg cursor-pointer"
                                >
                                  Autorizar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => rejectLoanDirect(loan.id)}
                                  className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold rounded-lg cursor-pointer"
                                >
                                  Rechazar
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setDetailModal({
                                  title: 'Ficha de Préstamo / Crédito',
                                  subtitle: loan.title,
                                  filename: `CDO_Prestamo_${loan.id}`,
                                  isActive: isAct,
                                  extraBadge: loan.status.toUpperCase(),
                                  fields: [
                                    { label: 'Proyecto', value: proj.name },
                                    { label: 'Banco / Acreedor', value: loan.institution },
                                    { label: 'Fecha', value: loan.date },
                                    { label: 'Vencimiento', value: loan.dueDate || '—' },
                                    { label: 'Original', value: `$${fmt(loan.originalAmount)}` },
                                    { label: 'Abonado', value: `$${fmt(loan.paidAmount)}` },
                                    {
                                      label: 'Saldo Pendiente',
                                      value: `$${fmt(loan.remainingAmount)}`,
                                      highlight: true,
                                    },
                                  ],
                                  notes: loan.notes,
                                  onEdit: canModLoan ? () => jumpEditLoan(loan.id) : undefined,
                                  onToggleActive: canModLoan ? () => toggleLoanCreditActive(loan.id) : undefined,
                                  onDelete: canModLoan
                                    ? () =>
                                        setDeleteModal({
                                          title: '¿Eliminar préstamo / crédito?',
                                          description: `Se eliminará "${loan.title}" de Supabase.`,
                                          warningNotice: loan.sourceExpenseId
                                            ? 'Este préstamo se creó desde Egresos: al eliminarlo, también se eliminará el egreso de origen.'
                                            : undefined,
                                          onConfirm: () => {
                                            deleteLoanCredit(loan.id);
                                            setDeleteModal(null);
                                          },
                                        })
                                    : undefined,
                                })
                              }
                              className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                              title="Ver"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {canModLoan && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => jumpEditLoan(loan.id)}
                                  className="p-1.5 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                                  title="Editar en Préstamos"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleLoanCreditActive(loan.id)}
                                  className={`p-1.5 rounded-lg cursor-pointer ${
                                    isAct
                                      ? 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                                      : 'text-emerald-600 hover:bg-emerald-50'
                                  }`}
                                  title={isAct ? 'Desactivar' : 'Reactivar'}
                                >
                                  <Power className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteModal({
                                      title: '¿Eliminar préstamo / crédito?',
                                      description: `Se eliminará "${loan.title}" de Supabase.`,
                                      warningNotice: loan.sourceExpenseId
                                        ? 'Este préstamo se creó desde Egresos: al eliminarlo, también se eliminará el egreso de origen.'
                                        : undefined,
                                      onConfirm: () => {
                                        deleteLoanCredit(loan.id);
                                        setDeleteModal(null);
                                      },
                                    })
                                  }
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                  title="Eliminar"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredLoans.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Sin préstamos o créditos bancarios asociados a este proyecto.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modals */}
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
            notes={detailModal.notes}
            onEdit={detailModal.onEdit}
            onToggleActive={detailModal.onToggleActive}
            onDelete={detailModal.onDelete}
          />
        )}

        <ConfirmActionModal
          isOpen={Boolean(deleteModal)}
          title={deleteModal?.title || ''}
          description={deleteModal?.description || ''}
          warningNotice={deleteModal?.warningNotice}
          secondaryActionLabel={deleteModal?.secondaryActionLabel}
          onSecondaryAction={deleteModal?.onSecondaryAction}
          confirmLabel="Sí, eliminar"
          onConfirm={() => deleteModal?.onConfirm()}
          onCancel={() => setDeleteModal(null)}
        />
      </div>
    );
  }

  // =========================================================================
  // DIRECTORY / PORTFOLIO OF PROJECTS
  // =========================================================================
  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <HardHat className="w-6 h-6 text-amber-500" />
            <span>Proyectos y Expedientes de Obra</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Selecciona cualquier proyecto para entrar a su expediente individual con ingresos, egresos, utilidad y préstamos
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1 text-xs">
            <button
              type="button"
              onClick={() => setTaxMode('con_iva')}
              className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                taxMode === 'con_iva' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Con IVA
            </button>
            <button
              type="button"
              onClick={() => setTaxMode('sin_iva')}
              className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                taxMode === 'sin_iva' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Sin IVA
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowNewForm(!showNewForm)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5 text-amber-400" />
            <span>Nuevo Proyecto</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportDirectory('excel')}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportDirectory('pdf')}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Optional Inline Quick Create Project Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreateProject}
          className="bg-white border border-amber-300 rounded-2xl p-4 shadow-2xs grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Nombre del Nuevo Proyecto / Obra *
            </label>
            <input
              type="text"
              required
              value={newProjName}
              onChange={(e) => setNewProjName(e.target.value)}
              placeholder="Ej. Residencial Cumbres Etapa 2"
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-amber-500 focus:bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Cliente</label>
            <select
              value={newProjClientId}
              onChange={(e) => setNewProjClientId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl cursor-pointer"
            >
              <option value="">-- Sin cliente --</option>
              {activeClients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-700 mb-1">S.A. (Opcional)</label>
              <select
                value={newProjCompanyId}
                onChange={(e) => setNewProjCompanyId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl cursor-pointer"
              >
                <option value="">-- Sin S.A. fija (Multi-empresa) --</option>
                {activeCompanies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer h-[34px] self-end"
            >
              Crear
            </button>
          </div>
        </form>
      )}

      {/* Search + Status Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar proyecto por nombre, cliente o S.A..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-amber-500 focus:bg-white"
          />
        </div>

        <div className="inline-flex bg-slate-100 border border-slate-200 rounded-xl p-1 text-xs self-start sm:self-auto">
          {(
            [
              { id: 'ALL', label: `Todos (${projectSummaries.length})` },
              {
                id: 'active',
                label: `Activos (${projectSummaries.filter((p) => p.proj.isActive !== false).length})`,
              },
              {
                id: 'inactive',
                label: `Inactivos (${projectSummaries.filter((p) => p.proj.isActive === false).length})`,
              },
            ] as const
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setActiveFilter(st.id)}
              className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                activeFilter === st.id
                  ? 'bg-slate-900 text-amber-400'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Project Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredDirectory.map((item) => {
          const isAct = item.proj.isActive !== false;
          return (
            <div
              key={item.proj.id}
              onClick={() => setSelectedProjectId(item.proj.id)}
              className={`group bg-white border rounded-2xl p-5 shadow-2xs transition-all cursor-pointer flex flex-col justify-between gap-4 ${
                isAct
                  ? 'border-slate-200 hover:border-amber-400 hover:shadow-md'
                  : 'border-slate-200 bg-slate-50/90 opacity-65'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h2
                        className={`text-sm font-black text-slate-900 group-hover:text-[#0B2545] truncate ${
                          !isAct ? 'line-through' : ''
                        }`}
                      >
                        {item.proj.name}
                      </h2>
                      {!isAct && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                          Inactivo
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {item.clientName} · {item.companyName}
                    </div>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
                    <FolderOpen className="w-4 h-4" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
                    <div className="text-[10px] font-bold text-emerald-800 uppercase">Ingresos</div>
                    <div className="text-xs font-black font-mono tabular-nums text-emerald-700 mt-0.5">
                      ${fmt(item.totalIngresos)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-100">
                    <div className="text-[10px] font-bold text-rose-800 uppercase">Egresos</div>
                    <div className="text-xs font-black font-mono tabular-nums text-rose-700 mt-0.5">
                      ${fmt(item.totalEgresos)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
                  <span className="font-bold text-slate-600">Flujo / Utilidad</span>
                  <span
                    className={`font-black font-mono tabular-nums ${
                      item.flujoNeto >= 0 ? 'text-[#0B2545]' : 'text-rose-700'
                    }`}
                  >
                    {item.flujoNeto >= 0 ? '+' : '-'}${fmt(Math.abs(item.flujoNeto))}
                  </span>
                </div>

                {item.deudaPrestamos > 0 && (
                  <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200/80 text-[11px]">
                    <span className="font-bold text-amber-900">Préstamos pendientes</span>
                    <span className="font-black font-mono text-amber-900">
                      ${fmt(item.deudaPrestamos)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-[11px] font-semibold text-slate-500">
                  {item.totalMovsCount} movimiento(s)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleCostCenterActive(item.proj.id);
                    }}
                    title={isAct ? 'Desactivar proyecto' : 'Reactivar proyecto'}
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      isAct
                        ? 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                        : 'text-emerald-600 hover:bg-emerald-50'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openDeleteProjectModal(item.proj);
                    }}
                    title="Eliminar proyecto"
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0B2545] text-amber-300 text-[11px] font-bold rounded-lg ml-1">
                    Abrir Expediente →
                  </span>
                </div>
              </div>
            </div>
          );
        })}

        {filteredDirectory.length === 0 && (
          <div className="col-span-full bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
            <HardHat className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-slate-700">
              No hay proyectos registrados con estos filtros
            </div>
            <p className="text-xs text-slate-500">
              Crea un proyecto con el botón &quot;Nuevo Proyecto&quot; o desde Catálogos para comenzar a llevar su expediente individual.
            </p>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmActionModal
        isOpen={Boolean(deleteModal)}
        title={deleteModal?.title || ''}
        description={deleteModal?.description || ''}
        warningNotice={deleteModal?.warningNotice}
        secondaryActionLabel={deleteModal?.secondaryActionLabel}
        onSecondaryAction={deleteModal?.onSecondaryAction}
        confirmLabel="Sí, eliminar"
        onConfirm={() => deleteModal?.onConfirm()}
        onCancel={() => setDeleteModal(null)}
      />
    </div>
  );
};
