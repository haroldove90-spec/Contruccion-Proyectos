import React, { useEffect, useMemo, useState } from 'react';
import {
  useCOD,
  CODCostCenter,
  CODIncome,
  CODExpense,
  CDOLoanCredit,
  ExpenseCategory,
  EXPENSE_CATEGORY_LABELS,
  computeProjectEffectiveSummary,
  computeProjectFeeMetrics,
  computeContractEffectiveSummary,
  computeContractorRetentionLedger,
  getDisplayTrackingFolio,
  sanitizeCategoryBudgets,
} from '../../context/CODContext';
import { RecordDetailModal } from '../../components/RecordDetailModal';
import { ConfirmActionModal } from '../../components/ConfirmActionModal';
import { ReceiptPreviewModal } from '../../components/ReceiptAttachmentControl';
import { ProjectExcelImportModal } from '../../components/ProjectExcelImportModal';
import { CurrencyInput } from '../../components/CurrencyInput';
import { AutoFitMoney } from '../../components/AutoFitMoney';
import {
  exportTableToExcel,
  exportTableToPDF,
  exportProjectReportToExcel,
  exportProjectReportToPDF,
  getCompanyReportBranding,
  RecordDetailField,
} from '../../lib/exportUtils';
import {
  FolderKanban,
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
  Briefcase,
  Filter,
  RotateCcw,
  Tag,
  Paperclip,
  ShieldCheck,
  Unlock,
  Lock,
  Copy,
  Sliders,
  AlertTriangle,
  Plus,
  Minus,
  RefreshCw,
  Upload,
  Scale,
} from 'lucide-react';

const fmt = (n: number) =>
  n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ALL_EXPENSE_CATEGORIES = Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[];

type ProjectDetailTab =
  | 'movimientos'
  | 'presupuesto'
  | 'ingresos'
  | 'egresos'
  | 'contratistas'
  | 'prestamos';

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
    visibleCompanies,
    isReadOnlyUser,
    isExpensesOnlyUser,
    clients,
    contractors,
    projectContracts,
    projectAdjustments,
    contractAdjustments,
    visibleCostCenters,
    incomes,
    expenses,
    loansCredits,
    projectLoanExposuresByProjectId,
    selectedCompanyFilter,
    selectedProjectId,
    setSelectedProjectId,
    setReturnToProjectId,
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
    addContractor,
    addProjectContract,
    updateProjectContract,
    toggleProjectContractActive,
    toggleProjectContractRetentionReleased,
    deleteProjectContract,
    addProjectAdjustment,
    toggleProjectAdjustmentActive,
    deleteProjectAdjustment,
    addContractAdjustment,
    toggleContractAdjustmentActive,
    deleteContractAdjustment,
  } = useCOD();

  const isAdmin = currentUser?.role === 'admin' && !isReadOnlyUser;
  const activeCompanyObj = useMemo(
    () =>
      selectedCompanyFilter !== 'ALL'
        ? visibleCompanies.find((c) => c.id === selectedCompanyFilter) || null
        : null,
    [selectedCompanyFilter, visibleCompanies]
  );
  const todayISO = new Date().toISOString().slice(0, 10);

  // Copy folio feedback
  const [copiedFolioKey, setCopiedFolioKey] = useState<string | null>(null);
  const handleCopyFolio = (folio: string, key: string) => {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(folio).catch(() => {});
    }
    setCopiedFolioKey(key);
    window.setTimeout(() => {
      setCopiedFolioKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  // Directory state
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'active' | 'inactive'>('ALL');
  const [taxMode, setTaxMode] = useState<'con_iva' | 'sin_iva'>('con_iva');
  const [showNewForm, setShowNewForm] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjClientId, setNewProjClientId] = useState('');
  const [newProjCompanyId, setNewProjCompanyId] = useState(
    selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : ''
  );
  const [newProjContractValue, setNewProjContractValue] = useState('');
  const [newProjCostBudget, setNewProjCostBudget] = useState('');
  const [newProjForecastFee, setNewProjForecastFee] = useState('');
  const [showNewCatBudgets, setShowNewCatBudgets] = useState(false);
  const [newProjCatBudgets, setNewProjCatBudgets] = useState<Partial<Record<ExpenseCategory, string>>>({});

  // Individual project view state
  const [detailTab, setDetailTab] = useState<ProjectDetailTab>(
    isExpensesOnlyUser ? 'egresos' : 'movimientos'
  );
  const [showExcelImportModal, setShowExcelImportModal] = useState(false);
  const [feeForecastInput, setFeeForecastInput] = useState('');
  const [feeWithdrawnInput, setFeeWithdrawnInput] = useState('');
  const [feeQuickAddInput, setFeeQuickAddInput] = useState('');
  const [feeSavedFeedback, setFeeSavedFeedback] = useState<string | null>(null);
  const [dossierCompanyFilter, setDossierCompanyFilter] = useState<string>(
    selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : 'ALL'
  );
  const [syncBudgetFeedback, setSyncBudgetFeedback] = useState<string | null>(null);
  const [movSearch, setMovSearch] = useState('');
  const [movMonth, setMovMonth] = useState('');
  const [movStatusFilter, setMovStatusFilter] = useState<'ALL' | 'active' | 'inactive'>('ALL');
  const [expCategoryFilter, setExpCategoryFilter] = useState<'ALL' | 'UNASSIGNED' | ExpenseCategory>('ALL');
  const [expContractorFilter, setExpContractorFilter] = useState<'ALL' | 'NONE' | string>('ALL');
  const [isEditingHeader, setIsEditingHeader] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    clientId: '',
    companyId: '',
    contractValue: '',
    estimatedCostBudget: '',
    forecastFeeAmount: '',
  });
  const [editCatBudgets, setEditCatBudgets] = useState<Partial<Record<ExpenseCategory, string>>>({});

  // Project Adjustments (Adicionales / Deductivas de Obra) form state
  const [projAdjScope, setProjAdjScope] = useState<'venta_cliente' | 'costo_obra'>(
    isExpensesOnlyUser ? 'costo_obra' : 'venta_cliente'
  );
  const [projAdjCategory, setProjAdjCategory] = useState<'' | ExpenseCategory>('');
  const [projAdjKind, setProjAdjKind] = useState<'adicional' | 'deductiva'>('adicional');
  const [projAdjDate, setProjAdjDate] = useState(todayISO);
  const [projAdjConcept, setProjAdjConcept] = useState('');
  const [projAdjAmount, setProjAdjAmount] = useState('');
  const [projAdjNotes, setProjAdjNotes] = useState('');

  // Contractor Contract Adjustments (Adicionales / Deductivas a Contratos) inline form state
  const [addingAdjContractId, setAddingAdjContractId] = useState<string | null>(null);
  const [ctrAdjKind, setCtrAdjKind] = useState<'adicional' | 'deductiva'>('adicional');
  const [ctrAdjDate, setCtrAdjDate] = useState(todayISO);
  const [ctrAdjConcept, setCtrAdjConcept] = useState('');
  const [ctrAdjAmount, setCtrAdjAmount] = useState('');
  const [ctrAdjNotes, setCtrAdjNotes] = useState('');

  // Project contractor contract form state
  const [contractContractorId, setContractContractorId] = useState('');
  const [contractCategory, setContractCategory] = useState<ExpenseCategory>('subcontratos');
  const [contractDesc, setContractDesc] = useState('');
  const [contractAmount, setContractAmount] = useState('');
  const [contractIncludesIva, setContractIncludesIva] = useState(true);
  const [contractRetentionPct, setContractRetentionPct] = useState('0');
  const [contractNotes, setContractNotes] = useState('');
  const [showQuickContractor, setShowQuickContractor] = useState(false);
  const [quickContractorName, setQuickContractorName] = useState('');
  const [quickContractorEntityType, setQuickContractorEntityType] = useState<'contratista' | 'proveedor'>('contratista');
  const [quickContractorSpecialty, setQuickContractorSpecialty] = useState('');
  const [editingContractId, setEditingContractId] = useState<string | null>(null);
  const [editContractData, setEditContractData] = useState<{
    description: string;
    category: ExpenseCategory;
    contractedAmount: string;
    includesIva: boolean;
    retentionPct: string;
    notes: string;
  }>({
    description: '',
    category: 'subcontratos',
    contractedAmount: '0',
    includesIva: true,
    retentionPct: '0',
    notes: '',
  });

  // Modals
  const [detailModal, setDetailModal] = useState<DetailModalData | null>(null);
  const [deleteModal, setDeleteModal] = useState<DeleteConfirmData | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<{
    url: string;
    name?: string;
    title?: string;
  } | null>(null);

  useEffect(() => {
    setExpCategoryFilter('ALL');
    setExpContractorFilter('ALL');
    setDossierCompanyFilter(selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : 'ALL');
    setEditingContractId(null);
    setAddingAdjContractId(null);
    setShowQuickContractor(false);
    setSyncBudgetFeedback(null);
    setFeeSavedFeedback(null);
    if (isExpensesOnlyUser) {
      setDetailTab((prev) => (prev === 'movimientos' || prev === 'ingresos' ? 'egresos' : prev));
      setProjAdjScope('costo_obra');
    }
  }, [selectedProjectId, selectedCompanyFilter, isExpensesOnlyUser]);

  useEffect(() => {
    if (selectedCompanyFilter !== 'ALL') {
      setNewProjCompanyId(selectedCompanyFilter);
    }
  }, [selectedCompanyFilter]);

  const activeCompanies = useMemo(
    () => visibleCompanies.filter((c) => c.isActive !== false),
    [visibleCompanies]
  );
  const effectiveNewProjCompanyId =
    selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : newProjCompanyId;

  const activeClients = useMemo(
    () =>
      clients.filter((c) => {
        if (c.isActive === false) return false;
        if (effectiveNewProjCompanyId) {
          return c.companyId === effectiveNewProjCompanyId;
        }
        return true;
      }),
    [clients, effectiveNewProjCompanyId]
  );

  useEffect(() => {
    if (newProjClientId && !activeClients.some((c) => c.id === newProjClientId)) {
      setNewProjClientId('');
    }
  }, [newProjClientId, activeClients]);
  const activeContractors = useMemo(
    () => contractors.filter((c) => c.isActive !== false),
    [contractors]
  );

  // Metrics per project (strictly filtered by visibleCostCenters for project-restricted profiles)
  const projectSummaries = useMemo(() => {
    return visibleCostCenters.map((proj) => {
      const companyName = proj.companyId
        ? companies.find((c) => c.id === proj.companyId)?.name || 'Sin Empresa fija'
        : 'Sin Empresa fija (Multi-empresa)';
      const clientObj = clients.find((c) => c.id === proj.clientId);
      const clientName = clientObj?.name || proj.clientName || 'Sin cliente asignado';

      const projIncomes = incomes.filter((i) => i.projectId === proj.id);
      const projExpenses = expenses.filter((e) => e.projectId === proj.id);
      const projLoans = loansCredits.filter((l) => l.projectId === proj.id);
      const projContracts = projectContracts.filter((pc) => pc.projectId === proj.id);

      const activeIncomes = projIncomes.filter((i) => i.isActive !== false);
      const authExpenses = projExpenses.filter(
        (e) =>
          e.isActive !== false &&
          e.approvalStatus === 'autorizado' &&
          e.expenseKind !== 'retiro_honorarios'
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
      const totalIngresosReal = activeIncomes.reduce((s, i) => s + i.total, 0);
      const totalEgresos = authExpenses.reduce(
        (s, e) => s + (taxMode === 'con_iva' ? e.total : e.subtotal),
        0
      );
      const totalEgresosReal = authExpenses.reduce((s, e) => s + e.total, 0);
      const flujoNeto = totalIngresos - totalEgresos;
      const projExposures = projectLoanExposuresByProjectId[proj.id] || [];
      const deudaPrestamos =
        projExposures.length > 0
          ? projExposures.reduce((s, ex) => s + ex.remainingForProject, 0)
          : activeLoans.reduce((s, l) => s + l.remainingAmount, 0);

      const projEffSummary = computeProjectEffectiveSummary(proj, projectAdjustments);
      const contractValue = projEffSummary.effectiveContractValue;
      const estimatedCostBudget = projEffSummary.effectiveCostBudget;
      const porCobrarCliente =
        contractValue > 0 ? Math.max(0, contractValue - totalIngresosReal) : 0;

      // Compute pending balances & REAL accumulated retentions per contractor using per-movement retention records
      const contractsByContractor = new Map<string, typeof projContracts>();
      projContracts
        .filter((pc) => pc.isActive !== false)
        .forEach((pc) => {
          const list = contractsByContractor.get(pc.contractorId) || [];
          list.push(pc);
          contractsByContractor.set(pc.contractorId, list);
        });

      let porPagarContratistas = 0;
      let totalRetenidoContratistas = 0;
      contractsByContractor.forEach((ctrContracts, ctrId) => {
        const ctrPaidExpenses = authExpenses.filter((e) => e.contractorId === ctrId);
        const summary = computeContractorRetentionLedger(
          ctrContracts,
          ctrPaidExpenses,
          contractAdjustments
        );
        porPagarContratistas += summary.pendingBalance;
        totalRetenidoContratistas += summary.actualRetainedHeld;
      });

      const totalMovsCount = projIncomes.length + projExpenses.length + projLoans.length;

      return {
        proj,
        projEffSummary,
        companyName,
        clientObj,
        clientName,
        projIncomes,
        projExpenses,
        projLoans,
        projContracts,
        activeIncomesCount: activeIncomes.length,
        authExpensesCount: authExpenses.length,
        pendingExpensesCount: pendingExpenses.length,
        activeLoansCount: activeLoans.length,
        totalIngresos,
        totalIngresosReal,
        totalEgresos,
        totalEgresosReal,
        flujoNeto,
        deudaPrestamos,
        porPagarContratistas,
        totalRetenidoContratistas,
        contractValue,
        estimatedCostBudget,
        porCobrarCliente,
        totalMovsCount,
      };
    });
  }, [
    visibleCostCenters,
    companies,
    clients,
    incomes,
    expenses,
    loansCredits,
    projectContracts,
    projectAdjustments,
    contractAdjustments,
    projectLoanExposuresByProjectId,
    taxMode,
  ]);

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
    const contractCount = projectContracts.filter((pc) => pc.projectId === proj.id).length;
    const totalLinked = incCount + expCount + loanCount + contractCount;

    const parts = [
      incCount > 0 ? `${incCount} ingreso(s)` : null,
      expCount > 0 ? `${expCount} egreso(s)` : null,
      contractCount > 0 ? `${contractCount} contrato(s) con contratistas` : null,
      loanCount > 0 ? `${loanCount} préstamo(s)/crédito(s)` : null,
    ].filter(Boolean);

    const isAct = proj.isActive !== false;

    setDeleteModal({
      title: `¿Eliminar proyecto "${proj.name}"?`,
      description: `Esta acción eliminará permanentemente el proyecto del catálogo en Supabase.`,
      warningNotice:
        totalLinked > 0
          ? `ATENCIÓN: Este proyecto tiene ${parts.join(', ')} registrados. Si lo borras, los contratos de obra vinculados también se eliminarán en cascada, mientras que los movimientos históricos y saldos bancarios NO se descuadrarán pero perderán el enlace al expediente. Te recomendamos DESACTIVAR el proyecto en lugar de borrarlo.`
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
    const parsedSale = parseFloat(newProjContractValue);
    const parsedBudget = parseFloat(newProjCostBudget);
    const catBudgetNumeric: Partial<Record<ExpenseCategory, number>> = {};
    ALL_EXPENSE_CATEGORIES.forEach((cat) => {
      const n = parseFloat(newProjCatBudgets[cat] || '');
      if (Number.isFinite(n) && n > 0) catBudgetNumeric[cat] = n;
    });
    const cleanCatBudgets = sanitizeCategoryBudgets(catBudgetNumeric);
    const sumCats = Object.values(cleanCatBudgets).reduce((s, v) => s + (v || 0), 0);
    const finalBudget =
      Number.isFinite(parsedBudget) && parsedBudget > 0 ? parsedBudget : sumCats;

    const parsedFee = parseFloat(newProjForecastFee);
    const resolvedCompanyId =
      selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : newProjCompanyId || undefined;
    const created = addCostCenter(
      newProjName.trim(),
      resolvedCompanyId,
      newProjClientId || undefined,
      !isExpensesOnlyUser && Number.isFinite(parsedSale) && parsedSale > 0 ? parsedSale : 0,
      finalBudget,
      Object.keys(cleanCatBudgets).length > 0 ? cleanCatBudgets : undefined,
      !isExpensesOnlyUser && Number.isFinite(parsedFee) && parsedFee > 0
        ? { forecastFeeAmount: parsedFee }
        : undefined
    );
    setNewProjName('');
    setNewProjClientId('');
    setNewProjCompanyId(selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : '');
    setNewProjContractValue('');
    setNewProjCostBudget('');
    setNewProjForecastFee('');
    setNewProjCatBudgets({});
    setShowNewCatBudgets(false);
    setShowNewForm(false);
    setSelectedProjectId(created.id);
  };

  const jumpNewIncome = (projectId: string) => {
    setReturnToProjectId(projectId);
    setPendingAction({ type: 'new_income', projectId, returnToProjectId: projectId });
    setActiveModule('cdo_ingresos');
  };

  const jumpNewExpense = (
    projectId: string,
    contractorId?: string,
    category?: ExpenseCategory,
    extra?: { expenseKind?: 'gasto' | 'retiro_honorarios'; amount?: number; concept?: string }
  ) => {
    setReturnToProjectId(projectId);
    setPendingAction({
      type: 'new_expense',
      projectId,
      contractorId,
      category,
      expenseKind: extra?.expenseKind,
      amount: extra?.amount,
      concept: extra?.concept,
      returnToProjectId: projectId,
    });
    setActiveModule('cdo_egresos');
  };

  const scrollToAdicionales = () => {
    setDetailTab('presupuesto');
    setTimeout(() => {
      const el = document.getElementById('seccion-adicionales-deductivas');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        const input = el.querySelector<HTMLInputElement>('input[type="text"]');
        if (input) input.focus();
      }
    }, 80);
  };

  const jumpEditIncome = (recordId: string, projectId?: string) => {
    if (projectId) setReturnToProjectId(projectId);
    setPendingAction({ type: 'edit_income', recordId, returnToProjectId: projectId });
    setActiveModule('cdo_ingresos');
  };

  const jumpEditExpense = (recordId: string, projectId?: string) => {
    if (projectId) setReturnToProjectId(projectId);
    setPendingAction({ type: 'edit_expense', recordId, returnToProjectId: projectId });
    setActiveModule('cdo_egresos');
  };

  const jumpEditLoan = (recordId: string, projectId?: string) => {
    if (projectId) setReturnToProjectId(projectId);
    setPendingAction({ type: 'edit_loan', recordId, returnToProjectId: projectId });
    setActiveModule('cdo_prestamos');
  };

  const handleExportDirectory = (format: 'excel' | 'pdf') => {
    const fn = format === 'excel' ? exportTableToExcel : exportTableToPDF;
    const activeRows = filteredDirectory.filter((d) => d.proj.isActive !== false);
    const brand = getCompanyReportBranding(activeCompanyObj);
    if (isExpensesOnlyUser) {
      fn({
        ...brand,
        filename: 'CDO_Cartera_Proyectos_Egresos',
        sheetName: 'Proyectos Egresos',
        title: `Cartera de Proyectos · Control de Egresos (${taxMode === 'con_iva' ? 'Con IVA 16%' : 'Sin IVA'})`,
        subtitle: `${filteredDirectory.length} proyecto(s) asignado(s)`,
        orientation: 'landscape',
        kpis: [
          { label: 'Proyectos Activos', value: String(activeRows.length) },
          {
            label: 'Total Egresos',
            value: `$${fmt(activeRows.reduce((s, r) => s + r.totalEgresos, 0))}`,
          },
          {
            label: 'Por Pagar Contratistas',
            value: `$${fmt(activeRows.reduce((s, r) => s + r.porPagarContratistas, 0))}`,
          },
        ],
        columns: [
          { header: 'Proyecto / Obra', key: 'name', width: 26 },
          { header: 'Cliente', key: 'client', width: 20 },
          { header: 'Presupuesto Costo', key: 'budget', format: 'currency', width: 16 },
          { header: 'Egresos', key: 'egresos', format: 'currency', width: 16 },
          { header: 'Por Pagar Contratistas', key: 'porPagar', format: 'currency', width: 18 },
          { header: 'Deuda Préstamos', key: 'deuda', format: 'currency', width: 16 },
          { header: 'Estado', key: 'status', width: 10 },
        ],
        rows: filteredDirectory.map((d) => ({
          name: d.proj.name,
          client: d.clientName,
          budget: d.estimatedCostBudget,
          egresos: d.totalEgresos,
          porPagar: d.porPagarContratistas,
          deuda: d.deudaPrestamos,
          status: d.proj.isActive !== false ? 'Activo' : 'Inactivo',
        })),
        summaryRow: {
          name: 'TOTALES (ACTIVOS)',
          budget: activeRows.reduce((s, r) => s + r.estimatedCostBudget, 0),
          egresos: activeRows.reduce((s, r) => s + r.totalEgresos, 0),
          porPagar: activeRows.reduce((s, r) => s + r.porPagarContratistas, 0),
          deuda: activeRows.reduce((s, r) => s + r.deudaPrestamos, 0),
        },
      });
      return;
    }

    fn({
      ...brand,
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
          label: 'Por Cobrar Clientes',
          value: `$${fmt(activeRows.reduce((s, r) => s + r.porCobrarCliente, 0))}`,
        },
        {
          label: 'Por Pagar Contratistas',
          value: `$${fmt(activeRows.reduce((s, r) => s + r.porPagarContratistas, 0))}`,
        },
      ],
      columns: [
        { header: 'Proyecto / Obra', key: 'name', width: 24 },
        { header: 'Cliente', key: 'client', width: 18 },
        { header: 'Valor Obra', key: 'valorObra', format: 'currency', width: 15 },
        { header: 'Ingresos', key: 'ingresos', format: 'currency', width: 15 },
        { header: 'Por Cobrar', key: 'porCobrar', format: 'currency', width: 15 },
        { header: 'Egresos', key: 'egresos', format: 'currency', width: 15 },
        { header: 'Flujo / Utilidad', key: 'neto', format: 'currency', width: 15 },
        { header: 'Por Pagar Contratistas', key: 'porPagar', format: 'currency', width: 16 },
        { header: 'Deuda Préstamos', key: 'deuda', format: 'currency', width: 15 },
        { header: 'Estado', key: 'status', width: 10 },
      ],
      rows: filteredDirectory.map((d) => ({
        name: d.proj.name,
        client: d.clientName,
        valorObra: d.contractValue,
        ingresos: d.totalIngresos,
        porCobrar: d.porCobrarCliente,
        egresos: d.totalEgresos,
        neto: d.flujoNeto,
        porPagar: d.porPagarContratistas,
        deuda: d.deudaPrestamos,
        status: d.proj.isActive !== false ? 'Activo' : 'Inactivo',
      })),
      summaryRow: {
        name: 'TOTALES (ACTIVOS)',
        valorObra: activeRows.reduce((s, r) => s + r.contractValue, 0),
        ingresos: activeRows.reduce((s, r) => s + r.totalIngresos, 0),
        porCobrar: activeRows.reduce((s, r) => s + r.porCobrarCliente, 0),
        egresos: activeRows.reduce((s, r) => s + r.totalEgresos, 0),
        neto: activeRows.reduce((s, r) => s + r.flujoNeto, 0),
        porPagar: activeRows.reduce((s, r) => s + r.porPagarContratistas, 0),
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
      projEffSummary,
      companyName,
      clientObj,
      clientName,
      projIncomes: allProjIncomes,
      projExpenses: allProjExpenses,
      projLoans: allProjLoans,
      projContracts,
      contractValue,
      estimatedCostBudget,
      totalIngresosReal,
      totalEgresosReal,
      porCobrarCliente,
    } = currentProjectSummary;

    const projAdjustmentsList = projectAdjustments
      .filter((a) => a.projectId === proj.id)
      .sort((a, b) => b.date.localeCompare(a.date) || b.timestamp - a.timestamp);

    const activeProjAdjustments = projAdjustmentsList.filter((a) => a.isActive !== false);

    // Per-Category Budget vs. Real Authorized Expenses (Always c/IVA for budget control integrity)
    const categoryBudgetRows = ALL_EXPENSE_CATEGORIES.map((cat) => {
      const base = proj.categoryBudgets?.[cat] || 0;
      const adic = activeProjAdjustments
        .filter((a) => a.scope === 'costo_obra' && a.category === cat && a.kind === 'adicional')
        .reduce((s, a) => s + a.amount, 0);
      const ded = activeProjAdjustments
        .filter((a) => a.scope === 'costo_obra' && a.category === cat && a.kind === 'deductiva')
        .reduce((s, a) => s + a.amount, 0);
      const effective = Math.max(0, base + adic - ded);
      const spent = allProjExpenses
        .filter(
          (e) =>
            e.isActive !== false &&
            e.approvalStatus === 'autorizado' &&
            e.expenseKind !== 'retiro_honorarios' &&
            e.category === cat
        )
        .reduce((s, e) => s + e.total, 0);
      const count = allProjExpenses.filter(
        (e) =>
          e.isActive !== false &&
          e.approvalStatus === 'autorizado' &&
          e.expenseKind !== 'retiro_honorarios' &&
          e.category === cat
      ).length;
      const diff = effective - spent;
      const pct = effective > 0 ? (spent / effective) * 100 : spent > 0 ? 100 : 0;
      return {
        category: cat,
        label: EXPENSE_CATEGORY_LABELS[cat],
        base,
        adic,
        ded,
        effective,
        spent,
        count,
        diff,
        pct,
      };
    });

    const totalCatBudgetBase = categoryBudgetRows.reduce((s, r) => s + r.base, 0);
    const totalCatBudgetAdic = categoryBudgetRows.reduce((s, r) => s + r.adic, 0);
    const totalCatBudgetDed = categoryBudgetRows.reduce((s, r) => s + r.ded, 0);
    const totalCatBudgetEffective = categoryBudgetRows.reduce((s, r) => s + r.effective, 0);
    const totalCatBudgetSpent = categoryBudgetRows.reduce((s, r) => s + r.spent, 0);
    const uncategorizedSpent = allProjExpenses
      .filter(
        (e) =>
          e.isActive !== false &&
          e.approvalStatus === 'autorizado' &&
          e.expenseKind !== 'retiro_honorarios' &&
          !e.category
      )
      .reduce((s, e) => s + e.total, 0);

    // Participating companies inside this project for optional quick filtering (only when in Consolidated view)
    const participatingCompanyIds = Array.from(
      new Set([
        ...allProjIncomes.map((i) => i.companyId).filter(Boolean),
        ...allProjExpenses.map((e) => e.companyId).filter(Boolean),
        ...allProjLoans.map((l) => l.companyId).filter(Boolean),
      ])
    );

    const effectiveCompanyFilter =
      selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : dossierCompanyFilter;

    const projIncomes =
      effectiveCompanyFilter === 'ALL'
        ? allProjIncomes
        : allProjIncomes.filter((i) => i.companyId === effectiveCompanyFilter);
    const projExpenses =
      effectiveCompanyFilter === 'ALL'
        ? allProjExpenses
        : allProjExpenses.filter((e) => e.companyId === effectiveCompanyFilter);
    const projLoans =
      effectiveCompanyFilter === 'ALL'
        ? allProjLoans
        : allProjLoans.filter((l) => l.companyId === effectiveCompanyFilter || Boolean(l.isUniversal));

    const activeIncomes = projIncomes.filter((i) => i.isActive !== false);
    const authActiveExpenses = projExpenses.filter(
      (e) =>
        e.isActive !== false &&
        e.approvalStatus === 'autorizado' &&
        e.expenseKind !== 'retiro_honorarios'
    );
    const bankFeeWithdrawals = projExpenses
      .filter(
        (e) =>
          e.isActive !== false &&
          e.approvalStatus === 'autorizado' &&
          e.expenseKind === 'retiro_honorarios'
      )
      .reduce((s, e) => s + e.total, 0);
    const pendingExpensesCount = projExpenses.filter(
      (e) => e.isActive !== false && e.approvalStatus === 'pendiente'
    ).length;

    // Combined direct + shared/credit-card loan exposures for this project (v3.5)
    const rawProjectExposures = projectLoanExposuresByProjectId[proj.id] || [];
    const projExposures =
      effectiveCompanyFilter === 'ALL'
        ? rawProjectExposures
        : rawProjectExposures.filter(
            (ex) => ex.loan.companyId === effectiveCompanyFilter || Boolean(ex.loan.isUniversal)
          );

    const exposureLoanIds = new Set(projExposures.map((ex) => ex.loan.id));
    const extraDirectLoans = projLoans.filter((l) => !exposureLoanIds.has(l.id));

    const activeIncomesCount = activeIncomes.length;
    const authExpensesCount = authActiveExpenses.length;
    const activeLoansCount = projExposures.length;

    const totalIngresos = activeIncomes.reduce(
      (s, i) => s + (taxMode === 'con_iva' ? i.total : i.subtotal),
      0
    );
    const totalEgresos = authActiveExpenses.reduce(
      (s, e) => s + (taxMode === 'con_iva' ? e.total : e.subtotal),
      0
    );
    const flujoNeto = totalIngresos - totalEgresos;
    const deudaPrestamos = projExposures.reduce((s, ex) => s + ex.remainingForProject, 0);

    const isProjActive = proj.isActive !== false;
    const marginPct = totalIngresos > 0 ? (flujoNeto / totalIngresos) * 100 : 0;
    const collectionPct =
      contractValue > 0 ? Math.min(100, (totalIngresosReal / contractValue) * 100) : 0;
    const costBudgetPct =
      estimatedCostBudget > 0 ? (totalEgresosReal / estimatedCostBudget) * 100 : 0;

    // 1) Breakdown of authorized active expenses by Category / Rubro
    const categoryBreakdown = (() => {
      const map = new Map<
        'UNASSIGNED' | ExpenseCategory,
        { key: 'UNASSIGNED' | ExpenseCategory; label: string; total: number; count: number }
      >();
      authActiveExpenses.forEach((e) => {
        const key: 'UNASSIGNED' | ExpenseCategory = e.category || 'UNASSIGNED';
        const label = e.category ? EXPENSE_CATEGORY_LABELS[e.category] : 'Sin clasificar';
        const amt = taxMode === 'con_iva' ? e.total : e.subtotal;
        const curr = map.get(key) || { key, label, total: 0, count: 0 };
        curr.total += amt;
        curr.count += 1;
        map.set(key, curr);
      });
      return Array.from(map.values())
        .map((item) => ({
          ...item,
          pct: totalEgresos > 0 ? (item.total / totalEgresos) * 100 : 0,
        }))
        .sort((a, b) => b.total - a.total);
    })();

    // 2) Contractor Balances / Saldos por Pagar + Retenciones (independent of view taxMode toggle)
    const contractorLedger = (() => {
      const ids = new Set<string>();
      projContracts.forEach((pc) => ids.add(pc.contractorId));
      allProjExpenses.forEach((e) => {
        if (e.contractorId) ids.add(e.contractorId);
      });

      return Array.from(ids)
        .map((ctrId) => {
          const catalogCtr = contractors.find((c) => c.id === ctrId);
          const contractsForCtr = projContracts.filter((pc) => pc.contractorId === ctrId);
          const activeContractsForCtr = contractsForCtr.filter((pc) => pc.isActive !== false);
          const expensesForCtr = allProjExpenses.filter(
            (e) => e.contractorId === ctrId && e.isActive !== false
          );
          const paidExpensesForCtr = expensesForCtr.filter((e) => e.approvalStatus === 'autorizado');
          const pendingApprovalCount = expensesForCtr.filter(
            (e) => e.approvalStatus === 'pendiente'
          ).length;

          const contractorName =
            catalogCtr?.name ||
            contractsForCtr[0]?.contractorName ||
            expensesForCtr[0]?.contractorName ||
            'Contratista';

          const ledger = computeContractorRetentionLedger(
            activeContractsForCtr,
            paidExpensesForCtr,
            contractAdjustments
          );

          const primaryCategory =
            activeContractsForCtr[0]?.category ||
            paidExpensesForCtr[0]?.category ||
            undefined;

          return {
            contractorId: ctrId,
            contractorName,
            entityType: (catalogCtr?.entityType || 'contratista') as 'contratista' | 'proveedor',
            specialty: catalogCtr?.specialty,
            contact: catalogCtr?.contact,
            contracts: contractsForCtr,
            activeContractsCount: activeContractsForCtr.length,
            totalBaseContracted: ledger.totalBaseContracted,
            totalContractAdicionales: ledger.totalContractAdicionales,
            totalContractDeductivas: ledger.totalContractDeductivas,
            totalContracted: ledger.totalContracted,
            totalRetainedHeld: ledger.actualRetainedHeld,
            actualRetainedTotal: ledger.actualRetainedTotal,
            actualRetainedReleased: ledger.actualRetainedReleased,
            theoreticalRetentionOnContract: ledger.theoreticalRetentionOnContract,
            theoreticalRetentionOnAdvanced: ledger.theoreticalRetentionOnAdvanced,
            retentionVariance: ledger.retentionVariance,
            retentionVarianceOnContract: ledger.retentionVarianceOnContract,
            hasRetentionVariance: ledger.hasRetentionVariance,
            hasRetentionContracts: ledger.hasRetentionContracts,
            weightedBaseRetentionPct: ledger.weightedBaseRetentionPct,
            exemptPaymentsCount: ledger.exemptPaymentsCount,
            manualOverrideCount: ledger.manualOverrideCount,
            allRetentionsReleased: ledger.allRetentionsReleased,
            netExigible: ledger.netExigible,
            usesSubtotalOnly: ledger.usesSubtotalOnly,
            totalPaid: ledger.totalPaidNet,
            totalGrossAdvanced: ledger.totalGrossAdvanced,
            paidCount: paidExpensesForCtr.length,
            pendingApprovalCount,
            pendingBalance: ledger.pendingBalance,
            overpaidAmount: ledger.overpaidAmount,
            progressPct: ledger.progressPct,
            primaryCategory,
          };
        })
        .sort((a, b) => b.pendingBalance - a.pendingBalance || b.totalPaid - a.totalPaid);
    })();

    const totalContratadoObra = contractorLedger.reduce((s, c) => s + c.totalContracted, 0);
    const totalRetenidoObra = contractorLedger.reduce((s, c) => s + c.totalRetainedHeld, 0);
    const totalRetenidoRealAcumulado = contractorLedger.reduce(
      (s, c) => s + c.actualRetainedTotal,
      0
    );
    const totalRetencionTeoricaObra = contractorLedger.reduce(
      (s, c) => s + c.theoreticalRetentionOnContract,
      0
    );
    const totalRetencionTeoricaAvanzada = contractorLedger.reduce(
      (s, c) => s + c.theoreticalRetentionOnAdvanced,
      0
    );
    const contractorsWithVariance = contractorLedger.filter((c) => c.hasRetentionVariance);
    const totalPagadoContratistas = contractorLedger.reduce((s, c) => s + c.totalPaid, 0);
    const porPagarContratistas = contractorLedger.reduce((s, c) => s + c.pendingBalance, 0);

    const handleAddProjectAdjustment = (e: React.FormEvent) => {
      e.preventDefault();
      const amt = parseFloat(projAdjAmount);
      if (!projAdjConcept.trim() || !Number.isFinite(amt) || amt <= 0) return;
      addProjectAdjustment({
        projectId: proj.id,
        scope: projAdjScope,
        category: projAdjScope === 'costo_obra' && projAdjCategory ? projAdjCategory : undefined,
        kind: projAdjKind,
        date: projAdjDate || todayISO,
        concept: projAdjConcept.trim(),
        amount: amt,
        notes: projAdjNotes.trim() || undefined,
      });
      setProjAdjConcept('');
      setProjAdjAmount('');
      setProjAdjNotes('');
    };

    const handleAddContractAdjustment = (contractId: string) => {
      const amt = parseFloat(ctrAdjAmount);
      if (!ctrAdjConcept.trim() || !Number.isFinite(amt) || amt <= 0) return;
      addContractAdjustment({
        contractId,
        kind: ctrAdjKind,
        date: ctrAdjDate || todayISO,
        concept: ctrAdjConcept.trim(),
        amount: amt,
        notes: ctrAdjNotes.trim() || undefined,
      });
      setCtrAdjConcept('');
      setCtrAdjAmount('');
      setCtrAdjNotes('');
      setAddingAdjContractId(null);
    };

    // Contractors selectable in the project expense filter dropdown (involved in this project first, then all)
    const projectContractorOptions = (() => {
      const seen = new Set<string>();
      const list: { id: string; name: string }[] = [];
      contractorLedger.forEach((c) => {
        if (!seen.has(c.contractorId)) {
          seen.add(c.contractorId);
          list.push({ id: c.contractorId, name: c.contractorName });
        }
      });
      contractors.forEach((c) => {
        if (!seen.has(c.id)) {
          seen.add(c.id);
          list.push({ id: c.id, name: c.name });
        }
      });
      return list;
    })();

    const handleAddContract = (e: React.FormEvent) => {
      e.preventDefault();
      const amount = parseFloat(contractAmount);
      const retPct = parseFloat(contractRetentionPct);
      if (!contractContractorId || !contractDesc.trim() || !Number.isFinite(amount) || amount <= 0) {
        return;
      }
      addProjectContract({
        projectId: proj.id,
        contractorId: contractContractorId,
        category: contractCategory,
        description: contractDesc.trim(),
        contractedAmount: amount,
        includesIva: contractIncludesIva,
        retentionPct: Number.isFinite(retPct) ? Math.min(100, Math.max(0, retPct)) : 0,
        notes: contractNotes.trim() || undefined,
      });
      setContractDesc('');
      setContractAmount('');
      setContractRetentionPct('0');
      setContractNotes('');
    };

    const handleQuickCreateContractor = () => {
      if (isReadOnlyUser || !quickContractorName.trim()) return;
      const created = addContractor(
        quickContractorName.trim(),
        quickContractorSpecialty.trim() || undefined,
        undefined,
        undefined,
        quickContractorEntityType
      );
      setContractContractorId(created.id);
      setQuickContractorName('');
      setQuickContractorSpecialty('');
      setQuickContractorEntityType('contratista');
      setShowQuickContractor(false);
    };

    const handleSyncCommitmentsToBudget = () => {
      if (isReadOnlyUser) return;
      const activeContracts = projContracts.filter((pc) => pc.isActive !== false);
      if (activeContracts.length === 0) return;

      const sumByCategory: Partial<Record<ExpenseCategory, number>> = {};
      activeContracts.forEach((pc) => {
        const eff = computeContractEffectiveSummary(pc, contractAdjustments).effectiveAmount;
        sumByCategory[pc.category] = (sumByCategory[pc.category] || 0) + eff;
      });

      const nextCategoryBudgets: Partial<Record<ExpenseCategory, number>> = {
        ...(proj.categoryBudgets || {}),
      };
      let updatedCats = 0;
      (Object.entries(sumByCategory) as [ExpenseCategory, number][]).forEach(([cat, total]) => {
        const rounded = Math.round(total * 100) / 100;
        const current = nextCategoryBudgets[cat] || 0;
        if (rounded > current) {
          nextCategoryBudgets[cat] = rounded;
          updatedCats += 1;
        }
      });

      const cleanCats = sanitizeCategoryBudgets(nextCategoryBudgets);
      const sumCats = Object.values(cleanCats).reduce((s, v) => s + (v || 0), 0);
      const nextCostBudget = Math.max(proj.estimatedCostBudget || 0, Math.round(sumCats * 100) / 100);

      updateCostCenter(proj.id, {
        categoryBudgets: cleanCats,
        estimatedCostBudget: nextCostBudget,
      });

      setSyncBudgetFeedback(
        updatedCats > 0
          ? `Presupuesto actualizado en ${updatedCats} rubro(s) con los compromisos vigentes de contratistas y proveedores.`
          : 'Los presupuestos por rubro ya cubren o superan todos los compromisos vigentes.'
      );
      window.setTimeout(() => setSyncBudgetFeedback(null), 5000);
    };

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
        filterMov(
          i.date,
          `${getDisplayTrackingFolio('I', i)} #${i.movNumber} ${i.invoiceFolio || ''} ${i.concept} ${i.clientName || ''} ${i.accountName} ${i.companyName}`,
          i.isActive
        )
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.timestamp - a.timestamp);

    const filteredExpenses = projExpenses
      .filter((e) => {
        if (expCategoryFilter === 'UNASSIGNED' && e.category) return false;
        if (
          expCategoryFilter !== 'ALL' &&
          expCategoryFilter !== 'UNASSIGNED' &&
          e.category !== expCategoryFilter
        ) {
          return false;
        }
        if (expContractorFilter === 'NONE' && e.contractorId) return false;
        if (
          expContractorFilter !== 'ALL' &&
          expContractorFilter !== 'NONE' &&
          e.contractorId !== expContractorFilter
        ) {
          return false;
        }
        return filterMov(
          e.date,
          `${getDisplayTrackingFolio('E', e)} #${e.movNumber} ${e.invoiceFolio || ''} ${e.concept} ${e.clientName || ''} ${e.contractorName || ''} ${
            e.category ? EXPENSE_CATEGORY_LABELS[e.category] : ''
          } ${e.accountName} ${e.companyName} ${e.approvalStatus}`,
          e.isActive
        );
      })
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

    type DossierLoanRow = {
      loan: CDOLoanCredit;
      isDirectProjectLoan: boolean;
      usedInProject: number;
      allocatedPaid: number;
      remainingForProject: number;
      expenseCount: number;
    };

    const filteredDossierLoanRows: DossierLoanRow[] = [
      ...projExposures.map((ex) => ({
        loan: ex.loan,
        isDirectProjectLoan: ex.isDirectProjectLoan,
        usedInProject: ex.usedInProject,
        allocatedPaid: ex.allocatedPaid,
        remainingForProject: ex.remainingForProject,
        expenseCount: ex.expenseCount,
      })),
      ...extraDirectLoans.map((l) => ({
        loan: l,
        isDirectProjectLoan: true,
        usedInProject: l.originalAmount,
        allocatedPaid: l.paidAmount,
        remainingForProject: l.remainingAmount,
        expenseCount: 0,
      })),
    ]
      .filter((row) =>
        filterMov(
          row.loan.date,
          `${row.loan.title} ${row.loan.institution} ${row.loan.clientName || ''} ${row.loan.accountName || ''} ${row.loan.status}`,
          row.loan.isActive
        )
      )
      .sort((a, b) => b.loan.date.localeCompare(a.loan.date) || b.loan.timestamp - a.loan.timestamp);

    const filteredIncomesTotals = filteredIncomes
      .filter((i) => i.isActive !== false)
      .reduce(
        (acc, i) => ({
          count: acc.count + 1,
          subtotal: acc.subtotal + i.subtotal,
          iva: acc.iva + i.iva,
          total: acc.total + i.total,
        }),
        { count: 0, subtotal: 0, iva: 0, total: 0 }
      );

    const filteredExpensesTotals = filteredExpenses
      .filter((e) => e.isActive !== false && e.approvalStatus === 'autorizado')
      .reduce(
        (acc, e) => ({
          count: acc.count + 1,
          subtotal: acc.subtotal + e.subtotal,
          iva: acc.iva + e.iva,
          total: acc.total + e.total,
        }),
        { count: 0, subtotal: 0, iva: 0, total: 0 }
      );

    const hasActiveExpenseFilters =
      expCategoryFilter !== 'ALL' ||
      expContractorFilter !== 'ALL' ||
      Boolean(movSearch.trim()) ||
      Boolean(movMonth) ||
      movStatusFilter !== 'ALL';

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

    const projectCompanyObj = proj.companyId
      ? companies.find((c) => c.id === proj.companyId) || activeCompanyObj
      : activeCompanyObj;
    const projectBrand = getCompanyReportBranding(projectCompanyObj);
    const projectFeeMetrics = computeProjectFeeMetrics(
      proj,
      estimatedCostBudget,
      totalEgresosReal,
      contractValue,
      bankFeeWithdrawals
    );
    const saldoDisponibleFueraHonorarios =
      Math.round((flujoNeto - projectFeeMetrics.recognizedFeeAmount) * 100) / 100;
    const saldoTrasRetiros =
      Math.round((flujoNeto - projectFeeMetrics.withdrawnFeeAmount) * 100) / 100;

    const safeProjectSlug = proj.name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 28) || 'Proyecto';

    // Granular per-section exports (Point 6 + Point 14 Company Logo Branding)
    const handleExportBudgetOnly = (format: 'excel' | 'pdf') => {
      const fn = format === 'excel' ? exportTableToExcel : exportTableToPDF;
      fn({
        ...projectBrand,
        filename: `CDO_Presupuesto_${safeProjectSlug}`,
        sheetName: 'Presupuesto Rubros',
        title: `Presupuesto por Rubro · ${proj.name}`,
        subtitle: `Cliente: ${clientName} · Empresa: ${companyName}`,
        orientation: 'landscape',
        kpis: [
          { label: 'Presupuesto Vigente', value: `$${fmt(totalCatBudgetEffective)}` },
          { label: 'Ejercido Real', value: `$${fmt(totalCatBudgetSpent + uncategorizedSpent)}` },
          {
            label: 'Disponible / Diferencia',
            value: `$${fmt(totalCatBudgetEffective - (totalCatBudgetSpent + uncategorizedSpent))}`,
          },
        ],
        columns: [
          { header: 'Rubro / Categoría', key: 'label', width: 24 },
          { header: 'Ppto. Base', key: 'base', format: 'currency', width: 15 },
          { header: 'Adicionales (+)', key: 'adic', format: 'currency', width: 15 },
          { header: 'Deductivas (−)', key: 'ded', format: 'currency', width: 15 },
          { header: 'Ppto. Vigente', key: 'effective', format: 'currency', width: 16 },
          { header: 'Ejercido Real', key: 'spent', format: 'currency', width: 16 },
          { header: 'Disponible / Sobregiro', key: 'diff', format: 'currency', width: 16 },
          { header: 'Avance %', key: 'pct', width: 10 },
        ],
        rows: categoryBudgetRows.map((r) => ({
          label: r.label,
          base: r.base,
          adic: r.adic,
          ded: r.ded,
          effective: r.effective,
          spent: r.spent,
          diff: r.diff,
          pct: r.effective > 0 ? `${r.pct.toFixed(1)}%` : r.spent > 0 ? 'Sin ppto.' : '0.0%',
        })),
        summaryRow: {
          label: 'TOTAL PRESUPUESTO POR RUBRO',
          base: totalCatBudgetBase,
          adic: totalCatBudgetAdic,
          ded: totalCatBudgetDed,
          effective: totalCatBudgetEffective,
          spent: totalCatBudgetSpent,
          diff: totalCatBudgetEffective - totalCatBudgetSpent,
        },
      });
    };

    const handleExportIncomesOnly = (format: 'excel' | 'pdf') => {
      if (isExpensesOnlyUser) return;
      const fn = format === 'excel' ? exportTableToExcel : exportTableToPDF;
      fn({
        ...projectBrand,
        filename: `CDO_Ingresos_${safeProjectSlug}`,
        sheetName: 'Ingresos Proyecto',
        title: `Ingresos del Proyecto · ${proj.name}`,
        subtitle: `Cliente: ${clientName} · ${filteredIncomes.length} movimiento(s)`,
        orientation: 'landscape',
        kpis: [
          { label: 'Cobros Activos', value: String(filteredIncomesTotals.count) },
          { label: 'Subtotal s/IVA', value: `$${fmt(filteredIncomesTotals.subtotal)}` },
          { label: 'IVA 16%', value: `$${fmt(filteredIncomesTotals.iva)}` },
          { label: 'Total Cobrado', value: `$${fmt(filteredIncomesTotals.total)}` },
        ],
        columns: [
          { header: 'Folio Seg.', key: 'trackingFolio', width: 13 },
          { header: 'Fecha', key: 'date', width: 12 },
          { header: 'Factura / Ref.', key: 'folio', width: 15 },
          { header: 'Concepto', key: 'concept', width: 28 },
          { header: 'Cliente', key: 'client', width: 20 },
          { header: 'Cuenta Depósito', key: 'account', width: 18 },
          { header: 'Subtotal s/IVA', key: 'subtotal', format: 'currency', width: 15 },
          { header: 'IVA 16%', key: 'iva', format: 'currency', width: 14 },
          { header: 'Total Cobrado', key: 'total', format: 'currency', width: 15 },
          { header: 'Estado', key: 'status', width: 10 },
        ],
        rows: filteredIncomes.map((i) => ({
          trackingFolio: getDisplayTrackingFolio('I', i),
          date: i.date,
          folio: i.invoiceFolio || `#${i.movNumber}`,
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
          subtotal: filteredIncomesTotals.subtotal,
          iva: filteredIncomesTotals.iva,
          total: filteredIncomesTotals.total,
        },
      });
    };

    const handleExportExpensesOnly = (format: 'excel' | 'pdf') => {
      const fn = format === 'excel' ? exportTableToExcel : exportTableToPDF;
      const filterDesc = [
        expCategoryFilter !== 'ALL'
          ? expCategoryFilter === 'UNASSIGNED'
            ? 'Rubro: Sin clasificar'
            : `Rubro: ${EXPENSE_CATEGORY_LABELS[expCategoryFilter]}`
          : null,
        expContractorFilter !== 'ALL'
          ? expContractorFilter === 'NONE'
            ? 'Pago directo'
            : `Contratista/Prov.: ${projectContractorOptions.find((c) => c.id === expContractorFilter)?.name || ''}`
          : null,
      ]
        .filter(Boolean)
        .join(' · ');

      fn({
        ...projectBrand,
        filename: `CDO_Egresos_${safeProjectSlug}`,
        sheetName: 'Egresos Proyecto',
        title: `Egresos del Proyecto · ${proj.name}`,
        subtitle: filterDesc || `Todos los egresos · ${filteredExpenses.length} movimiento(s)`,
        orientation: 'landscape',
        kpis: [
          { label: 'Autorizados', value: String(filteredExpensesTotals.count) },
          { label: 'Subtotal s/IVA', value: `$${fmt(filteredExpensesTotals.subtotal)}` },
          { label: 'IVA 16%', value: `$${fmt(filteredExpensesTotals.iva)}` },
          { label: 'Total Egresos', value: `$${fmt(filteredExpensesTotals.total)}` },
        ],
        columns: [
          { header: 'Folio Seg.', key: 'trackingFolio', width: 13 },
          { header: 'Fecha', key: 'date', width: 12 },
          { header: 'Rubro', key: 'category', width: 18 },
          { header: 'Concepto', key: 'concept', width: 26 },
          { header: 'Contratista / Prov.', key: 'contractor', width: 20 },
          { header: 'Cuenta Origen', key: 'account', width: 18 },
          { header: 'Autorización', key: 'approval', width: 12 },
          { header: 'Retención', key: 'retention', format: 'currency', width: 13 },
          { header: 'Total Neto', key: 'total', format: 'currency', width: 15 },
        ],
        rows: filteredExpenses.map((e) => ({
          trackingFolio: getDisplayTrackingFolio('E', e),
          date: e.date,
          category: e.category ? EXPENSE_CATEGORY_LABELS[e.category] : 'Sin clasificar',
          concept: e.concept,
          contractor: e.contractorName || '—',
          account: e.accountName,
          approval: e.approvalStatus,
          retention: e.retentionAmount || 0,
          total: e.total,
        })),
        summaryRow: {
          concept: 'TOTAL EGRESOS AUTORIZADOS',
          retention: filteredExpenses
            .filter((e) => e.isActive !== false && e.approvalStatus === 'autorizado')
            .reduce((s, e) => s + (e.retentionAmount || 0), 0),
          total: filteredExpensesTotals.total,
        },
      });
    };

    const handleExportAllContractors = (format: 'excel' | 'pdf') => {
      const fn = format === 'excel' ? exportTableToExcel : exportTableToPDF;
      fn({
        ...projectBrand,
        filename: `CDO_Contratistas_${safeProjectSlug}`,
        sheetName: 'Contratistas y Prov',
        title: `Contratistas y Proveedores · ${proj.name}`,
        subtitle: `${contractorLedger.length} contratista(s)/proveedor(es) · Saldo exigible: $${fmt(porPagarContratistas)}`,
        orientation: 'landscape',
        kpis: [
          { label: 'Total Contratado', value: `$${fmt(totalContratadoObra)}` },
          { label: 'Pagado Neto', value: `$${fmt(totalPagadoContratistas)}` },
          { label: 'Retenido Real', value: `$${fmt(totalRetenidoRealAcumulado)}` },
          { label: 'Saldo por Pagar', value: `$${fmt(porPagarContratistas)}` },
        ],
        columns: [
          { header: 'Contratista / Proveedor', key: 'contractor', width: 22 },
          { header: 'Tipo', key: 'entityType', width: 12 },
          { header: 'Rubro Principal', key: 'category', width: 16 },
          { header: 'Contrato Vigente', key: 'contracted', format: 'currency', width: 15 },
          { header: 'Retenido Real', key: 'retainedReal', format: 'currency', width: 14 },
          { header: 'Pagado Neto', key: 'paid', format: 'currency', width: 14 },
          { header: 'Saldo Exigible', key: 'pending', format: 'currency', width: 14 },
          { header: 'Avance %', key: 'progress', width: 10 },
        ],
        rows: contractorLedger.map((c) => ({
          contractor: c.contractorName,
          entityType: c.entityType === 'proveedor' ? 'Proveedor' : 'Contratista',
          category: c.primaryCategory ? EXPENSE_CATEGORY_LABELS[c.primaryCategory] : '—',
          contracted: c.totalContracted,
          retainedReal: c.actualRetainedTotal,
          paid: c.totalPaid,
          pending: c.pendingBalance,
          progress: c.totalContracted > 0 ? `${c.progressPct.toFixed(1)}%` : 'Sin contrato',
        })),
        summaryRow: {
          contractor: 'TOTALES EN OBRA',
          contracted: totalContratadoObra,
          retainedReal: totalRetenidoRealAcumulado,
          paid: totalPagadoContratistas,
          pending: porPagarContratistas,
        },
      });
    };

    const handleExportSingleContractor = (
      row: (typeof contractorLedger)[number],
      format: 'excel' | 'pdf'
    ) => {
      const fn = format === 'excel' ? exportTableToExcel : exportTableToPDF;
      const entityLabel = row.entityType === 'proveedor' ? 'Proveedor' : 'Contratista';
      const ctrSlug = row.contractorName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
      const ctrPayments = allProjExpenses
        .filter((e) => e.contractorId === row.contractorId && e.isActive !== false)
        .sort((a, b) => b.date.localeCompare(a.date) || b.timestamp - a.timestamp);

      fn({
        ...projectBrand,
        filename: `CDO_EstadoCuenta_${ctrSlug}_${safeProjectSlug}`,
        sheetName: 'Estado de Cuenta',
        title: `Estado de Cuenta ${entityLabel} · ${row.contractorName}`,
        subtitle: `Proyecto: ${proj.name} · Contratado: $${fmt(row.totalContracted)} · Pagado: $${fmt(row.totalPaid)} · Retenido Real: $${fmt(row.actualRetainedTotal)} · Por Pagar: $${fmt(row.pendingBalance)}`,
        orientation: 'landscape',
        kpis: [
          { label: 'Contrato Vigente', value: `$${fmt(row.totalContracted)}` },
          { label: 'Retenido Real', value: `$${fmt(row.actualRetainedTotal)}` },
          { label: 'Total Pagado Neto', value: `$${fmt(row.totalPaid)}` },
          { label: 'Saldo por Pagar', value: `$${fmt(row.pendingBalance)}` },
        ],
        columns: [
          { header: 'Folio Seg.', key: 'folio', width: 13 },
          { header: 'Fecha', key: 'date', width: 12 },
          { header: 'Rubro', key: 'category', width: 18 },
          { header: 'Concepto del Pago', key: 'concept', width: 28 },
          { header: 'Cuenta Origen', key: 'account', width: 18 },
          { header: 'Estatus', key: 'status', width: 12 },
          { header: 'Retención %', key: 'retPct', width: 11 },
          { header: 'Retención ($)', key: 'retAmt', format: 'currency', width: 14 },
          { header: 'Pagado Neto', key: 'total', format: 'currency', width: 15 },
        ],
        rows: ctrPayments.map((e) => ({
          folio: getDisplayTrackingFolio('E', e),
          date: e.date,
          category: e.category ? EXPENSE_CATEGORY_LABELS[e.category] : 'Sin clasificar',
          concept: e.concept,
          account: e.accountName,
          status: e.approvalStatus,
          retPct: `${(e.retentionPct || 0).toFixed(1)}%`,
          retAmt: e.retentionAmount || 0,
          total: e.total,
        })),
        summaryRow: {
          concept: `TOTAL PAGOS AUTORIZADOS (${row.paidCount})`,
          retAmt: row.actualRetainedTotal,
          total: row.totalPaid,
        },
      });
    };

    const handleExportLoansOnly = (format: 'excel' | 'pdf') => {
      const fn = format === 'excel' ? exportTableToExcel : exportTableToPDF;
      fn({
        ...projectBrand,
        filename: `CDO_Prestamos_${safeProjectSlug}`,
        sheetName: 'Prestamos y Tarjetas',
        title: `Préstamos y Tarjetas · ${proj.name}`,
        subtitle: `Deuda atribuible a esta obra: $${fmt(deudaPrestamos)}`,
        orientation: 'landscape',
        columns: [
          { header: 'Fecha', key: 'date', width: 12 },
          { header: 'Origen', key: 'origin', width: 18 },
          { header: 'Concepto', key: 'title', width: 26 },
          { header: 'Banco / Acreedor', key: 'institution', width: 18 },
          { header: 'Usado en Obra', key: 'used', format: 'currency', width: 15 },
          { header: 'Abonado', key: 'paid', format: 'currency', width: 15 },
          { header: 'Saldo Obra', key: 'remaining', format: 'currency', width: 16 },
          { header: 'Estatus', key: 'status', width: 12 },
        ],
        rows: filteredDossierLoanRows.map((row) => ({
          date: row.loan.date,
          origin: row.isDirectProjectLoan
            ? 'Directo en Obra'
            : `Compartido (${row.expenseCount} mov.)`,
          title: row.loan.title,
          institution: row.loan.institution,
          used: row.usedInProject,
          paid: row.allocatedPaid,
          remaining: row.remainingForProject,
          status: row.loan.status,
        })),
        summaryRow: {
          title: 'TOTAL DEUDA DE ESTA OBRA',
          used: filteredDossierLoanRows
            .filter((r) => r.loan.isActive !== false && r.loan.status !== 'rechazado')
            .reduce((s, r) => s + r.usedInProject, 0),
          paid: filteredDossierLoanRows
            .filter((r) => r.loan.isActive !== false && r.loan.status !== 'rechazado')
            .reduce((s, r) => s + r.allocatedPaid, 0),
          remaining: filteredDossierLoanRows
            .filter((r) => r.loan.isActive !== false && r.loan.status !== 'rechazado')
            .reduce((s, r) => s + r.remainingForProject, 0),
        },
      });
    };

    const buildFullProjectReportConfig = () => {
      const safeFile = `CDO_Expediente_${proj.name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32)}`;
      return {
        ...projectBrand,
        filename: safeFile,
        projectName: proj.name,
        subtitle: `Cliente: ${clientName} · Empresa: ${companyName} · Base: ${taxMode === 'con_iva' ? 'Con IVA 16%' : 'Sin IVA'}`,
        statusLabel: isProjActive ? 'Activo' : 'Inactivo',
        infoFields: [
          { label: 'Proyecto / Obra', value: proj.name },
          { label: 'Empresa', value: companyName },
          { label: 'Cliente Asociado', value: clientName },
          { label: 'RFC Cliente', value: clientObj?.rfc || '—' },
          ...(!isExpensesOnlyUser
            ? [
                {
                  label: 'Valor Obra Vigente (Cliente)',
                  value: contractValue > 0 ? `$${fmt(contractValue)}` : '—',
                },
                {
                  label: 'Honorario Reconocible Hoy',
                  value:
                    projectFeeMetrics.forecastFeeAmount > 0
                      ? `$${fmt(projectFeeMetrics.recognizedFeeAmount)} de $${fmt(projectFeeMetrics.forecastFeeAmount)} (${projectFeeMetrics.progressPct.toFixed(1)}%)`
                      : '—',
                },
              ]
            : []),
          { label: 'Presupuesto Costo Vigente', value: estimatedCostBudget > 0 ? `$${fmt(estimatedCostBudget)}` : '—' },
          { label: 'Estado del Proyecto', value: isProjActive ? 'Activo' : 'Inactivo' },
        ],
        kpis: isExpensesOnlyUser
          ? [
              { label: `Egresos (${authExpensesCount})`, value: `$${fmt(totalEgresos)}` },
              { label: 'Presupuesto Costo', value: `$${fmt(estimatedCostBudget)}` },
              { label: 'Por Pagar Contratistas', value: `$${fmt(porPagarContratistas)}` },
              { label: 'Préstamos Pendientes', value: `$${fmt(deudaPrestamos)}` },
            ]
          : [
              { label: `Ingresos (${activeIncomesCount})`, value: `$${fmt(totalIngresos)}` },
              { label: `Egresos (${authExpensesCount})`, value: `$${fmt(totalEgresos)}` },
              { label: 'Utilidad / Flujo Neto', value: `$${fmt(flujoNeto)}` },
              { label: 'Por Pagar Contratistas', value: `$${fmt(porPagarContratistas)}` },
              { label: 'Préstamos Pendientes', value: `$${fmt(deudaPrestamos)}` },
            ],
        sections: [
          {
            sheetName: 'Presupuesto por Rubro',
            title: 'Control Presupuestal por Rubro vs. Egresos Reales',
            columns: [
              { header: 'Rubro / Categoría', key: 'label', width: 24 },
              { header: 'Presupuesto Base', key: 'base', format: 'currency' as const, width: 16 },
              { header: 'Adicionales (+)', key: 'adic', format: 'currency' as const, width: 15 },
              { header: 'Deductivas (−)', key: 'ded', format: 'currency' as const, width: 15 },
              { header: 'Presupuesto Vigente', key: 'effective', format: 'currency' as const, width: 17 },
              { header: 'Ejercido Autorizado', key: 'spent', format: 'currency' as const, width: 17 },
              { header: 'Disponible / Sobregiro', key: 'diff', format: 'currency' as const, width: 17 },
              { header: 'Avance %', key: 'pct', width: 11 },
            ],
            rows: categoryBudgetRows.map((r) => ({
              label: r.label,
              base: r.base,
              adic: r.adic,
              ded: r.ded,
              effective: r.effective,
              spent: r.spent,
              diff: r.diff,
              pct: r.effective > 0 ? `${r.pct.toFixed(1)}%` : r.spent > 0 ? 'Sin ppto.' : '0.0%',
            })),
            summaryRow: {
              label: 'TOTAL PRESUPUESTO POR RUBRO',
              base: totalCatBudgetBase,
              adic: totalCatBudgetAdic,
              ded: totalCatBudgetDed,
              effective: totalCatBudgetEffective,
              spent: totalCatBudgetSpent,
              diff: totalCatBudgetEffective - totalCatBudgetSpent,
            },
          },
          {
            sheetName: 'Adicionales y Deductivas',
            title: 'Historial de Adicionales y Deductivas del Proyecto',
            columns: [
              { header: 'Fecha', key: 'date', width: 12 },
              { header: 'Aplica a', key: 'scope', width: 18 },
              { header: 'Rubro', key: 'category', width: 18 },
              { header: 'Tipo', key: 'kind', width: 12 },
              { header: 'Concepto / Motivo', key: 'concept', width: 32 },
              { header: 'Importe', key: 'amount', format: 'currency' as const, width: 15 },
              { header: 'Estado', key: 'status', width: 11 },
            ],
            rows: projAdjustmentsList.map((a) => ({
              date: a.date,
              scope: a.scope === 'venta_cliente' ? 'Valor Venta Cliente' : 'Presupuesto Costo',
              category: a.category ? EXPENSE_CATEGORY_LABELS[a.category] : 'General',
              kind: a.kind === 'adicional' ? 'Adicional (+)' : 'Deductiva (−)',
              concept: a.concept,
              amount: a.kind === 'adicional' ? a.amount : -a.amount,
              status: a.isActive !== false ? 'Activo' : 'Inactivo',
            })),
          },
          ...(!isExpensesOnlyUser
            ? [
                {
                  sheetName: 'Ingresos',
                  title: 'Ingresos del Proyecto',
                  columns: [
                    { header: 'Folio Seg.', key: 'trackingFolio', width: 13 },
                    { header: 'Fecha', key: 'date', width: 12 },
                    { header: 'Factura / Ref.', key: 'folio', width: 15 },
                    { header: 'Concepto', key: 'concept', width: 28 },
                    { header: 'Cliente', key: 'client', width: 20 },
                    { header: 'Cuenta Depósito', key: 'account', width: 18 },
                    { header: 'Subtotal s/IVA', key: 'subtotal', format: 'currency' as const, width: 15 },
                    { header: 'IVA 16%', key: 'iva', format: 'currency' as const, width: 14 },
                    { header: 'Total c/IVA', key: 'total', format: 'currency' as const, width: 15 },
                    { header: 'Estado', key: 'status', width: 11 },
                  ],
                  rows: filteredIncomes.map((i) => ({
                    trackingFolio: getDisplayTrackingFolio('I', i),
                    date: i.date,
                    folio: i.invoiceFolio || `#${i.movNumber}`,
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
                    subtotal: filteredIncomesTotals.subtotal,
                    iva: filteredIncomesTotals.iva,
                    total: filteredIncomesTotals.total,
                  },
                },
              ]
            : []),
          {
            sheetName: 'Egresos',
            title: 'Egresos del Proyecto (por Rubro y Contratista)',
            columns: [
              { header: 'Folio Seg.', key: 'trackingFolio', width: 13 },
              { header: 'Fecha', key: 'date', width: 12 },
              { header: 'Factura / Ref.', key: 'folio', width: 15 },
              { header: 'Rubro / Categoría', key: 'category', width: 18 },
              { header: 'Concepto / Proveedor', key: 'concept', width: 26 },
              { header: 'Contratista / Beneficiario', key: 'contractor', width: 20 },
              { header: 'Cuenta Origen', key: 'account', width: 18 },
              { header: 'Autorización', key: 'approval', width: 13 },
              { header: 'Subtotal s/IVA', key: 'subtotal', format: 'currency' as const, width: 15 },
              { header: 'IVA 16%', key: 'iva', format: 'currency' as const, width: 14 },
              { header: 'Retención', key: 'retention', format: 'currency' as const, width: 14 },
              { header: 'Total Neto c/IVA', key: 'total', format: 'currency' as const, width: 15 },
              { header: 'Estado', key: 'status', width: 11 },
            ],
            rows: filteredExpenses.map((e) => ({
              trackingFolio: getDisplayTrackingFolio('E', e),
              date: e.date,
              folio: e.invoiceFolio || `#${e.movNumber}`,
              category: e.category ? EXPENSE_CATEGORY_LABELS[e.category] : 'Sin clasificar',
              concept: e.concept,
              contractor: e.contractorName || '—',
              account: e.accountName,
              approval: e.approvalStatus,
              subtotal: e.subtotal,
              iva: e.iva,
              retention: e.retentionAmount || 0,
              total: e.total,
              status: e.isActive !== false ? 'Activo' : 'Inactivo',
            })),
            summaryRow: {
              concept: 'TOTAL EGRESOS AUTORIZADOS',
              subtotal: filteredExpensesTotals.subtotal,
              iva: filteredExpensesTotals.iva,
              retention: filteredExpenses
                .filter((e) => e.isActive !== false && e.approvalStatus === 'autorizado')
                .reduce((s, e) => s + (e.retentionAmount || 0), 0),
              total: filteredExpensesTotals.total,
            },
          },
          {
            sheetName: 'Contratistas y Saldos',
            title: 'Saldos por Pagar y Retenciones Reales vs. Teóricas por Contratista',
            columns: [
              { header: 'Contratista / Beneficiario', key: 'contractor', width: 22 },
              { header: 'Rubro Principal', key: 'category', width: 15 },
              { header: 'Contrato Base', key: 'base', format: 'currency' as const, width: 14 },
              { header: 'Adic. / Ded.', key: 'netAdj', format: 'currency' as const, width: 13 },
              { header: 'Contrato Vigente', key: 'contracted', format: 'currency' as const, width: 15 },
              { header: 'Retenido Real', key: 'retainedReal', format: 'currency' as const, width: 14 },
              { header: 'Ret. Teórica (% Base)', key: 'retainedTheo', format: 'currency' as const, width: 15 },
              { header: 'Dif. Retención', key: 'retVar', format: 'currency' as const, width: 13 },
              { header: 'Pagado Neto', key: 'paid', format: 'currency' as const, width: 14 },
              { header: 'Saldo Exigible', key: 'pending', format: 'currency' as const, width: 14 },
              { header: 'Avance %', key: 'progress', width: 10 },
            ],
            rows: contractorLedger.map((c) => ({
              contractor: c.contractorName,
              category: c.primaryCategory ? EXPENSE_CATEGORY_LABELS[c.primaryCategory] : '—',
              base: c.totalBaseContracted,
              netAdj: c.totalContractAdicionales - c.totalContractDeductivas,
              contracted: c.totalContracted,
              retainedReal: c.actualRetainedTotal,
              retainedTheo: c.theoreticalRetentionOnAdvanced,
              retVar: c.retentionVariance,
              paid: c.totalPaid,
              pending: c.pendingBalance,
              progress: c.totalContracted > 0 ? `${c.progressPct.toFixed(1)}%` : 'Sin contrato',
            })),
            summaryRow: {
              contractor: 'TOTALES CONTRATISTAS',
              base: contractorLedger.reduce((s, c) => s + c.totalBaseContracted, 0),
              netAdj: contractorLedger.reduce(
                (s, c) => s + (c.totalContractAdicionales - c.totalContractDeductivas),
                0
              ),
              contracted: totalContratadoObra,
              retainedReal: totalRetenidoRealAcumulado,
              retainedTheo: totalRetencionTeoricaAvanzada,
              retVar: totalRetenidoRealAcumulado - totalRetencionTeoricaAvanzada,
              paid: totalPagadoContratistas,
              pending: porPagarContratistas,
            },
          },
          {
            sheetName: 'Prestamos y Tarjetas',
            title: 'Préstamos y Tarjetas Atribuibles al Proyecto',
            columns: [
              { header: 'Fecha', key: 'date', width: 12 },
              { header: 'Origen', key: 'origin', width: 18 },
              { header: 'Concepto', key: 'title', width: 24 },
              { header: 'Banco / Acreedor', key: 'institution', width: 18 },
              { header: 'Usado en Obra', key: 'used', format: 'currency' as const, width: 15 },
              { header: 'Abonado', key: 'paid', format: 'currency' as const, width: 15 },
              { header: 'Saldo que Debe Obra', key: 'remaining', format: 'currency' as const, width: 16 },
              { header: 'Estatus', key: 'loanStatus', width: 13 },
            ],
            rows: filteredDossierLoanRows.map((row) => ({
              date: row.loan.date,
              origin: row.isDirectProjectLoan
                ? 'Directo en Obra'
                : `Compartido (${row.expenseCount} egreso${row.expenseCount === 1 ? '' : 's'})`,
              title: row.loan.title,
              institution: row.loan.institution,
              used: row.usedInProject,
              paid: row.allocatedPaid,
              remaining: row.remainingForProject,
              loanStatus: row.loan.status,
            })),
            summaryRow: {
              title: 'TOTAL DEUDA DE ESTA OBRA',
              used: filteredDossierLoanRows
                .filter((r) => r.loan.isActive !== false && r.loan.status !== 'rechazado')
                .reduce((s, r) => s + r.usedInProject, 0),
              paid: filteredDossierLoanRows
                .filter((r) => r.loan.isActive !== false && r.loan.status !== 'rechazado')
                .reduce((s, r) => s + r.allocatedPaid, 0),
              remaining: filteredDossierLoanRows
                .filter((r) => r.loan.isActive !== false && r.loan.status !== 'rechazado')
                .reduce((s, r) => s + r.remainingForProject, 0),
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
              className="px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-xl text-slate-800 cursor-pointer focus:outline-hidden focus:border-[#0166FE]"
              title="Cambiar rápidamente a otro proyecto"
            >
              {(selectedCompanyFilter !== 'ALL'
                ? filteredDirectory.map((d) => d.proj)
                : visibleCostCenters
              ).map((p) => (
                <option key={p.id} value={p.id}>
                  Proyecto: {p.name} {p.isActive === false ? '(Inactivo)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Empresa scope badge (locked when an Empresa is selected in top bar; selectable only in Consolidated view) */}
            {activeCompanyObj ? (
              <div
                title="Empresa activa bloqueada desde el filtro superior para evitar cruces accidentales"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-slate-900 text-amber-300 rounded-xl"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Empresa: {activeCompanyObj.shortName || activeCompanyObj.name}</span>
              </div>
            ) : (
              <select
                value={dossierCompanyFilter}
                onChange={(e) => setDossierCompanyFilter(e.target.value)}
                title="Filtrar movimientos de esta obra por Empresa"
                className="px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-xl text-slate-800 cursor-pointer focus:outline-hidden focus:border-[#0166FE]"
              >
                <option value="ALL">Vista Consolidada (Todas las Empresas)</option>
                {visibleCompanies
                  .filter((c) => participatingCompanyIds.includes(c.id) || c.id === proj.companyId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      Solo Empresa: {c.shortName || c.name}
                    </option>
                  ))}
              </select>
            )}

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
        <div className="bg-[#08264A] text-white rounded-2xl p-5 shadow-sm">
          {isEditingHeader && !isReadOnlyUser ? (
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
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
                  {clients
                    .filter((c) => {
                      if (c.id === editForm.clientId) return true;
                      if (c.isActive === false) return false;
                      const editCoId =
                        selectedCompanyFilter !== 'ALL'
                          ? selectedCompanyFilter
                          : editForm.companyId;
                      if (editCoId) return c.companyId === editCoId;
                      return true;
                    })
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Empresa {activeCompanyObj ? '(Fija)' : '(Opcional)'}
                </label>
                {activeCompanyObj ? (
                  <div className="w-full px-3 py-2 text-xs font-bold bg-white/15 border border-white/25 text-amber-200 rounded-xl flex items-center gap-1.5">
                    <Lock className="w-3 h-3 shrink-0" />
                    <span className="truncate">{activeCompanyObj.name}</span>
                  </div>
                ) : (
                  <select
                    value={editForm.companyId}
                    onChange={(e) => setEditForm({ ...editForm, companyId: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-white text-slate-900 rounded-xl"
                  >
                    <option value="">-- Sin Empresa fija --</option>
                    {visibleCompanies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {!isExpensesOnlyUser && (
                <div>
                  <label className="block text-[11px] font-bold text-amber-300 mb-1">
                    Valor Obra / Venta Cliente ($)
                  </label>
                  <CurrencyInput
                    min={0}
                    value={editForm.contractValue}
                    onChange={(v) => setEditForm({ ...editForm, contractValue: v })}
                    placeholder="0.00"
                    maxTextSize="sm"
                    className="w-full px-3 py-2 font-bold bg-white text-slate-900 rounded-xl"
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Presupuesto Costo Base ($)
                </label>
                <CurrencyInput
                  min={0}
                  value={editForm.estimatedCostBudget}
                  onChange={(v) =>
                    setEditForm({ ...editForm, estimatedCostBudget: v })
                  }
                  placeholder="0.00"
                  maxTextSize="sm"
                  className="w-full px-3 py-2 font-bold bg-white text-slate-900 rounded-xl"
                />
              </div>
              {!isExpensesOnlyUser && (
                <div>
                  <label className="block text-[11px] font-bold text-emerald-300 mb-1">
                    Honorario Pronosticado ($)
                  </label>
                  <CurrencyInput
                    min={0}
                    value={editForm.forecastFeeAmount}
                    onChange={(v) =>
                      setEditForm({ ...editForm, forecastFeeAmount: v })
                    }
                    placeholder="0.00"
                    maxTextSize="sm"
                    className="w-full px-3 py-2 font-bold bg-white text-slate-900 rounded-xl"
                  />
                </div>
              )}

              {/* Per-Category Budget Breakdown Editor */}
              <div className="sm:col-span-6 bg-white/5 border border-white/15 rounded-xl p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Presupuesto Base por Rubro / Categoría ($) — Alerta automática en Egresos</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const sum = ALL_EXPENSE_CATEGORIES.reduce(
                        (acc, cat) => acc + (parseFloat(editCatBudgets[cat] || '') || 0),
                        0
                      );
                      if (sum > 0) {
                        setEditForm((prev) => ({
                          ...prev,
                          estimatedCostBudget: String(Math.round(sum * 100) / 100),
                        }));
                      }
                    }}
                    className="px-2.5 py-1 bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 text-[10px] font-bold rounded-lg cursor-pointer"
                  >
                    Sumar rubros al Presupuesto Costo Base
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {ALL_EXPENSE_CATEGORIES.map((cat) => (
                    <div key={cat} className="min-w-0">
                      <label className="block text-[10px] font-semibold text-slate-300 mb-0.5 truncate">
                        {EXPENSE_CATEGORY_LABELS[cat]}
                      </label>
                      <CurrencyInput
                        min={0}
                        value={editCatBudgets[cat] ?? ''}
                        onChange={(v) =>
                          setEditCatBudgets((prev) => ({ ...prev, [cat]: v }))
                        }
                        placeholder="0.00"
                        maxTextSize="xs"
                        className="w-full px-2.5 py-1.5 font-bold bg-white text-slate-900 rounded-lg"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-6 flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (editForm.name.trim()) {
                      const saleNum = parseFloat(editForm.contractValue);
                      const costNum = parseFloat(editForm.estimatedCostBudget);
                      const feeNum = parseFloat(editForm.forecastFeeAmount);
                      const parsedCats: Partial<Record<ExpenseCategory, number>> = {};
                      ALL_EXPENSE_CATEGORIES.forEach((cat) => {
                        const n = parseFloat(editCatBudgets[cat] || '');
                        if (Number.isFinite(n) && n > 0) parsedCats[cat] = n;
                      });
                      const cleanCats = sanitizeCategoryBudgets(parsedCats);
                      const sumCats = Object.values(cleanCats).reduce((s, v) => s + (v || 0), 0);
                      updateCostCenter(proj.id, {
                        name: editForm.name.trim(),
                        clientId: editForm.clientId || undefined,
                        companyId:
                          selectedCompanyFilter !== 'ALL'
                            ? selectedCompanyFilter
                            : editForm.companyId || undefined,
                        ...(!isExpensesOnlyUser
                          ? {
                              contractValue: Number.isFinite(saleNum) ? Math.max(0, saleNum) : 0,
                              forecastFeeAmount:
                                Number.isFinite(feeNum) && feeNum > 0 ? Math.max(0, feeNum) : 0,
                            }
                          : {}),
                        estimatedCostBudget:
                          Number.isFinite(costNum) && costNum > 0
                            ? Math.max(0, costNum)
                            : sumCats,
                        categoryBudgets: cleanCats,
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
            <div className="space-y-4">
              {/* Row 1: Full-Width Project Title & Identity (Zero Overlap) */}
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <FolderKanban className="w-5 h-5 text-[#00ABD0] shrink-0" />
                  <h1 className="text-xl md:text-2xl font-black tracking-tight break-words">
                    {proj.name}
                  </h1>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                      isProjActive
                        ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                        : 'bg-slate-600 text-slate-200'
                    }`}
                  >
                    {isProjActive ? 'Proyecto Activo' : 'Proyecto Inactivo'}
                  </span>
                  {isExpensesOnlyUser && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-400/20 text-amber-200 border border-amber-400/30 shrink-0">
                      Vista Solo Egresos de Obra
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-amber-400" />
                    Cliente: <strong className="text-white">{clientName}</strong>
                    {clientObj?.rfc ? ` (${clientObj.rfc})` : ''}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-amber-400" />
                    Empresa: <strong className="text-white">{companyName}</strong>
                  </span>
                  {clientObj?.contact && (
                    <span className="text-slate-300">Contacto: {clientObj.contact}</span>
                  )}
                </div>
              </div>

              {/* Row 2: Dedicated Action Bar Below Divider */}
              {!isReadOnlyUser && (
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-2">
                  {isProjActive && (
                    <>
                      {!isExpensesOnlyUser && (
                        <button
                          type="button"
                          onClick={() => jumpNewIncome(proj.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl cursor-pointer shadow-2xs"
                        >
                          <PlusCircle className="w-3.5 h-3.5" />
                          <span>Nuevo Ingreso</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => jumpNewExpense(proj.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-xl cursor-pointer shadow-2xs"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Nuevo Egreso</span>
                      </button>
                      <button
                        type="button"
                        onClick={scrollToAdicionales}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold rounded-xl cursor-pointer shadow-2xs"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>+ Adicional / Deductiva</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowExcelImportModal(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-500 hover:bg-teal-600 text-white text-xs font-bold rounded-xl cursor-pointer shadow-2xs"
                        title="Descargar plantilla oficial o importar Presupuesto, Ingresos, Egresos y Contratistas desde Excel"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Importar Excel</span>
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
                        contractValue: String(proj.contractValue || ''),
                        estimatedCostBudget: String(proj.estimatedCostBudget || ''),
                        forecastFeeAmount: String(proj.forecastFeeAmount || ''),
                      });
                      const initialCats: Partial<Record<ExpenseCategory, string>> = {};
                      ALL_EXPENSE_CATEGORIES.forEach((cat) => {
                        const v = proj.categoryBudgets?.[cat];
                        if (v && v > 0) initialCats[cat] = String(v);
                      });
                      setEditCatBudgets(initialCats);
                      setIsEditingHeader(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-xl cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar / Presupuesto</span>
                  </button>
                  {!isExpensesOnlyUser && (
                    <>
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
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Financial KPIs of the Project (hides Ingresos & Utilidad for Solo Egresos profiles) */}
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 gap-3.5 ${
            isExpensesOnlyUser ? 'lg:grid-cols-3' : 'lg:grid-cols-3 xl:grid-cols-6'
          }`}
        >
          {!isExpensesOnlyUser && (
            <button
              type="button"
              onClick={() => setDetailTab('ingresos')}
              className="min-w-0 text-left bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-4 shadow-2xs transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-500">
                <span className="truncate">INGRESOS DEL PROYECTO</span>
                <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
              </div>
              <AutoFitMoney
                text={`$${fmt(totalIngresos)}`}
                maxSize="xl"
                className="mt-2 font-black text-emerald-700"
              />
              <div className="mt-1 text-[11px] text-slate-500">
                {activeIncomesCount} ingreso(s) · {taxMode === 'con_iva' ? 'c/IVA' : 's/IVA'}
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => setDetailTab('egresos')}
            className="min-w-0 text-left bg-white border border-slate-200 hover:border-rose-300 rounded-2xl p-4 shadow-2xs transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-500">
              <span className="truncate">EGRESOS DE OBRA</span>
              <TrendingDown className="w-4 h-4 text-rose-600 shrink-0" />
            </div>
            <AutoFitMoney
              text={`$${fmt(totalEgresos)}`}
              maxSize="xl"
              className="mt-2 font-black text-rose-700"
            />
            <div className="mt-1 text-[11px] text-slate-500">
              {authExpensesCount} egreso(s) directos
              {pendingExpensesCount > 0 ? ` · ${pendingExpensesCount} pend.` : ''}
            </div>
          </button>

          {!isExpensesOnlyUser && (
            <div className="min-w-0 bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
              <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-500">
                <span className="truncate">REMANENTE / UTILIDAD</span>
                <Wallet className="w-4 h-4 text-[#08264A] shrink-0" />
              </div>
              <AutoFitMoney
                text={`${flujoNeto >= 0 ? '+' : '-'}$${fmt(Math.abs(flujoNeto))}`}
                maxSize="xl"
                className={`mt-2 font-black ${
                  flujoNeto >= 0 ? 'text-[#08264A]' : 'text-rose-700'
                }`}
              />
              <div className="mt-1 text-[11px] text-slate-500">
                {totalIngresos > 0
                  ? `Flujo neto obra · Margen ${marginPct.toFixed(1)}%`
                  : 'Ingresos menos egresos directos'}
              </div>
            </div>
          )}

          {!isExpensesOnlyUser && (
            <button
              type="button"
              onClick={() => setDetailTab('presupuesto')}
              className={`min-w-0 text-left rounded-2xl p-4 shadow-2xs border transition-colors cursor-pointer ${
                saldoDisponibleFueraHonorarios >= 0
                  ? 'bg-sky-50/70 border-sky-300 hover:border-sky-400'
                  : 'bg-rose-50/70 border-rose-300 hover:border-rose-400'
              }`}
              title="Saldo real disponible de la obra descontando los honorarios/utilidades ya reconocidos"
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-sky-900">
                <span className="truncate">DISPONIBLE FUERA DE HONORARIOS</span>
                <Scale className="w-4 h-4 text-[#0166FE] shrink-0" />
              </div>
              <AutoFitMoney
                text={`${saldoDisponibleFueraHonorarios >= 0 ? '+' : '-'}$${fmt(
                  Math.abs(saldoDisponibleFueraHonorarios)
                )}`}
                maxSize="xl"
                className={`mt-2 font-black ${
                  saldoDisponibleFueraHonorarios >= 0 ? 'text-[#08264A]' : 'text-rose-700'
                }`}
              />
              <div className="mt-1 text-[10px] text-slate-600 leading-tight">
                Hon. reconocible: ${fmt(projectFeeMetrics.recognizedFeeAmount)} · Tras retiros: $
                {fmt(saldoTrasRetiros)}
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => setDetailTab('contratistas')}
            className={`min-w-0 text-left rounded-2xl p-4 shadow-2xs border transition-colors cursor-pointer ${
              porPagarContratistas > 0
                ? 'bg-amber-50/70 border-amber-300 hover:border-amber-400'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-600">
              <span className="truncate">POR PAGAR CONTRAT. / PROV.</span>
              <Briefcase className="w-4 h-4 text-amber-600 shrink-0" />
            </div>
            <AutoFitMoney
              text={`$${fmt(porPagarContratistas)}`}
              maxSize="xl"
              className="mt-2 font-black text-amber-800"
            />
            <div className="mt-1 text-[11px] text-slate-600">
              {contractorLedger.length} contratista(s)/prov. · Ver saldos
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDetailTab('prestamos')}
            className="min-w-0 text-left bg-slate-900 text-white hover:bg-black rounded-2xl p-4 shadow-2xs transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-300">
              <span className="truncate">DEUDA PRÉSTAMOS / TARJETAS</span>
              <CreditCard className="w-4 h-4 text-amber-400 shrink-0" />
            </div>
            <AutoFitMoney
              text={`$${fmt(deudaPrestamos)}`}
              maxSize="xl"
              className="mt-2 font-black text-amber-400"
            />
            <div className="mt-1 text-[11px] text-slate-400">
              {activeLoansCount} crédito(s) / tarjeta(s) en obra
            </div>
          </button>
        </div>

        {/* Project Sale Value / Por Cobrar al Cliente & Cost Budget Control Strip */}
        {((!isExpensesOnlyUser && contractValue > 0) || estimatedCostBudget > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {!isExpensesOnlyUser && contractValue > 0 && (
              <div className="bg-white border border-emerald-200 rounded-2xl p-4 shadow-2xs space-y-2">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-black text-slate-800 uppercase tracking-wide">
                    Cobranza al Cliente (Valor Vigente)
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-emerald-700">
                      {collectionPct.toFixed(1)}% cobrado
                    </span>
                    <button
                      type="button"
                      onClick={scrollToAdicionales}
                      className="text-[10px] font-bold text-sky-700 hover:underline cursor-pointer"
                    >
                      Adicionales →
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Valor Vigente</div>
                    <div className="font-mono font-black text-slate-900">${fmt(contractValue)}</div>
                    {(projEffSummary.ventaAdic > 0 || projEffSummary.ventaDed > 0) && (
                      <div className="text-[10px] text-slate-500 font-mono">
                        Base ${fmt(projEffSummary.baseContractValue)}
                        {projEffSummary.ventaAdic > 0 ? ` +$${fmt(projEffSummary.ventaAdic)}` : ''}
                        {projEffSummary.ventaDed > 0 ? ` -$${fmt(projEffSummary.ventaDed)}` : ''}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-emerald-700 uppercase">Cobrado</div>
                    <div className="font-mono font-black text-emerald-700">
                      ${fmt(totalIngresosReal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-amber-800 uppercase">
                      Por Cobrar Cliente
                    </div>
                    <div className="font-mono font-black text-amber-800">
                      ${fmt(porCobrarCliente)}
                    </div>
                  </div>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all"
                    style={{ width: `${collectionPct}%` }}
                  />
                </div>
              </div>
            )}

            {estimatedCostBudget > 0 && (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-2">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-black text-slate-800 uppercase tracking-wide">
                    Control de Presupuesto de Costo (Vigente)
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono font-bold ${
                        costBudgetPct > 100 ? 'text-rose-700' : 'text-[#08264A]'
                      }`}
                    >
                      {costBudgetPct.toFixed(1)}% ejercido
                    </span>
                    <button
                      type="button"
                      onClick={() => setDetailTab('presupuesto')}
                      className="text-[10px] font-bold text-sky-700 hover:underline cursor-pointer"
                    >
                      Ver por Rubro →
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Presupuesto</div>
                    <div className="font-mono font-black text-slate-900">
                      ${fmt(estimatedCostBudget)}
                    </div>
                    {(projEffSummary.costoAdic > 0 || projEffSummary.costoDed > 0) && (
                      <div className="text-[10px] text-slate-500 font-mono">
                        Base ${fmt(projEffSummary.baseCostBudget)}
                        {projEffSummary.costoAdic > 0 ? ` +$${fmt(projEffSummary.costoAdic)}` : ''}
                        {projEffSummary.costoDed > 0 ? ` -$${fmt(projEffSummary.costoDed)}` : ''}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-rose-700 uppercase">Gasto Real</div>
                    <div className="font-mono font-black text-rose-700">
                      ${fmt(totalEgresosReal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-600 uppercase">
                      {estimatedCostBudget >= totalEgresosReal ? 'Disponible' : 'Excedido'}
                    </div>
                    <div
                      className={`font-mono font-black ${
                        estimatedCostBudget >= totalEgresosReal
                          ? 'text-emerald-700'
                          : 'text-rose-700'
                      }`}
                    >
                      ${fmt(Math.abs(estimatedCostBudget - totalEgresosReal))}
                    </div>
                  </div>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      costBudgetPct > 100
                        ? 'bg-rose-600'
                        : costBudgetPct > 85
                        ? 'bg-amber-500'
                        : 'bg-[#08264A]'
                    }`}
                    style={{ width: `${Math.min(100, costBudgetPct)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Category / Rubro Financial Breakdown Panel */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#08264A]" />
              <h2 className="text-xs font-black text-slate-900 uppercase tracking-wide">
                Desglose de Egresos por Categoría / Rubro ({taxMode === 'con_iva' ? 'c/IVA' : 's/IVA'})
              </h2>
            </div>
            <span className="text-[11px] text-slate-500">
              Haz clic en cualquier rubro para filtrar sus egresos en la tabla inferior
            </span>
          </div>

          {categoryBreakdown.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {categoryBreakdown.map((item) => {
                const isSelected = detailTab === 'egresos' && expCategoryFilter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setExpCategoryFilter(isSelected ? 'ALL' : item.key);
                      setDetailTab('egresos');
                    }}
                    className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#08264A] text-white border-[#08264A]'
                        : 'bg-slate-50/70 hover:bg-slate-100/80 border-slate-200 text-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold truncate">{item.label}</span>
                      <span
                        className={`font-mono tabular-nums font-bold shrink-0 ${
                          isSelected ? 'text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        {item.pct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <span className="text-sm font-black font-mono tabular-nums">
                        ${fmt(item.total)}
                      </span>
                      <span
                        className={`text-[10px] ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {item.count} mov.
                      </span>
                    </div>
                    <div
                      className={`mt-2 h-1.5 rounded-full overflow-hidden ${
                        isSelected ? 'bg-white/20' : 'bg-slate-200'
                      }`}
                    >
                      <div
                        className={`h-full rounded-full ${
                          isSelected ? 'bg-amber-400' : 'bg-[#08264A]'
                        }`}
                        style={{ width: `${Math.max(4, Math.min(100, item.pct))}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-slate-400 py-2">
              Aún no hay egresos autorizados en esta obra. Al registrar egresos con rubro (Mano de Obra, Materiales, Subcontratos, etc.), aparecerá aquí el desglose automático.
            </div>
          )}
        </div>

        {/* Sub-tabs + Local Search Bar */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ...(!isExpensesOnlyUser
                    ? [{ id: 'movimientos' as const, label: 'Estado de Cuenta', count: unifiedLedger.length }]
                    : []),
                  {
                    id: 'presupuesto' as const,
                    label: 'Presupuesto y Adicionales',
                    count: projAdjustmentsList.length,
                  },
                  ...(!isExpensesOnlyUser
                    ? [{ id: 'ingresos' as const, label: 'Ingresos', count: filteredIncomes.length }]
                    : []),
                  { id: 'egresos' as const, label: 'Egresos por Rubro', count: filteredExpenses.length },
                  {
                    id: 'contratistas' as const,
                    label: 'Contratistas, Proveedores y Saldos',
                    count: contractorLedger.length,
                  },
                  { id: 'prestamos' as const, label: 'Préstamos y Tarjetas', count: filteredDossierLoanRows.length },
                ]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDetailTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    detailTab === tab.id
                      ? 'bg-[#08264A] text-white'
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
                  placeholder="Buscar folio, concepto, banco..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:border-[#0166FE] w-48"
                />
              </div>

              <input
                type="month"
                value={movMonth}
                onChange={(e) => setMovMonth(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:border-[#0166FE]"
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
                        ? 'bg-[#08264A] text-[#00ABD0]'
                        : 'text-slate-600'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* SUBTAB NEW: PRESUPUESTO POR RUBRO + HONORARIOS + ADICIONALES Y DEDUCTIVAS */}
          {detailTab === 'presupuesto' && (
            <div className="p-4 space-y-6">
              {/* Honorarios / Utilidad Reconocible (Proporcional a lo Erogado) */}
              {!isExpensesOnlyUser && (
                <div className="bg-emerald-50/50 border border-emerald-200 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Scale className="w-4 h-4 text-emerald-700" />
                      <div>
                        <h3 className="text-xs font-black text-emerald-950 uppercase tracking-wide">
                          Honorarios / Utilidad Reconocible (Proporcional a lo Erogado Directo)
                        </h3>
                        <p className="text-[11px] text-emerald-800">
                          Avance automático: Erogado Directo (${fmt(totalEgresosReal)}) ÷ Presupuesto Costo (${fmt(estimatedCostBudget)}) ={' '}
                          <strong>{projectFeeMetrics.progressPct.toFixed(1)}%</strong> · Los retiros de honorarios NO duplican el cálculo ni inflan gastos de oficina.
                        </p>
                      </div>
                    </div>
                    {!isReadOnlyUser && (
                      <button
                        type="button"
                        onClick={() =>
                          jumpNewExpense(proj.id, undefined, undefined, {
                            expenseKind: 'retiro_honorarios',
                            amount:
                              projectFeeMetrics.availableToWithdraw > 0
                                ? projectFeeMetrics.availableToWithdraw
                                : undefined,
                            concept: `Retiro de Honorarios / Utilidad · ${proj.name}`,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#08264A] hover:bg-black text-[#00ABD0] text-xs font-bold rounded-xl cursor-pointer shadow-2xs"
                        title="Registra la salida bancaria en Egresos como Retiro de Honorarios sin afectar gastos de obra ni de oficina"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Registrar Retiro en Banco (Egreso)</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-6 gap-2.5">
                    <div className="min-w-0 bg-white border border-emerald-200/80 rounded-xl p-3">
                      <div className="text-[10px] font-bold uppercase text-slate-500 truncate">
                        Honorario Pronosticado
                      </div>
                      <AutoFitMoney
                        text={`$${fmt(projectFeeMetrics.forecastFeeAmount)}`}
                        maxSize="base"
                        className="font-black text-slate-900 mt-0.5"
                      />
                    </div>
                    <div className="min-w-0 bg-white border border-emerald-200/80 rounded-xl p-3">
                      <div className="text-[10px] font-bold uppercase text-slate-500 truncate">
                        % Avance Erogado
                      </div>
                      <div className="text-base font-black font-mono text-[#08264A] mt-0.5">
                        {projectFeeMetrics.progressPct.toFixed(1)}%
                      </div>
                    </div>
                    <div className="min-w-0 bg-emerald-600 text-white rounded-xl p-3">
                      <div className="text-[10px] font-bold uppercase text-emerald-100 truncate">
                        Reconocible Hoy
                      </div>
                      <AutoFitMoney
                        text={`$${fmt(projectFeeMetrics.recognizedFeeAmount)}`}
                        maxSize="base"
                        className="font-black mt-0.5"
                      />
                    </div>
                    <div className="min-w-0 bg-white border border-slate-200 rounded-xl p-3">
                      <div className="text-[10px] font-bold uppercase text-slate-500 truncate">
                        Ya Retirado (Banco + Man.)
                      </div>
                      <AutoFitMoney
                        text={`$${fmt(projectFeeMetrics.withdrawnFeeAmount)}`}
                        maxSize="base"
                        className="font-black text-slate-700 mt-0.5"
                      />
                      <div className="text-[9px] text-slate-500 font-mono truncate">
                        Banco: ${fmt(projectFeeMetrics.bankWithdrawnFee)} · Manual: ${fmt(projectFeeMetrics.manualWithdrawnFee)}
                      </div>
                    </div>
                    <div className="min-w-0 bg-[#08264A] text-white rounded-xl p-3">
                      <div className="text-[10px] font-bold uppercase text-[#00ABD0] truncate">
                        Disponible por Retirar
                      </div>
                      <AutoFitMoney
                        text={`$${fmt(projectFeeMetrics.availableToWithdraw)}`}
                        maxSize="base"
                        className="font-black mt-0.5"
                      />
                    </div>
                    <div className="min-w-0 bg-sky-50 border border-sky-300 rounded-xl p-3">
                      <div className="text-[10px] font-bold uppercase text-sky-900 truncate">
                        Saldo Obra Fuera Hon.
                      </div>
                      <AutoFitMoney
                        text={`${saldoDisponibleFueraHonorarios >= 0 ? '+' : '-'}$${fmt(
                          Math.abs(saldoDisponibleFueraHonorarios)
                        )}`}
                        maxSize="base"
                        className={`font-black mt-0.5 ${
                          saldoDisponibleFueraHonorarios >= 0 ? 'text-[#08264A]' : 'text-rose-700'
                        }`}
                      />
                    </div>
                  </div>

                  {!isReadOnlyUser && (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end pt-2 border-t border-emerald-200/80">
                      <div className="md:col-span-4 min-w-0">
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Pronóstico de Honorario / Utilidad ($)
                        </label>
                        <div className="flex gap-1.5">
                          <CurrencyInput
                            min={0}
                            value={feeForecastInput !== '' ? feeForecastInput : String(proj.forecastFeeAmount || '')}
                            onChange={(v) => setFeeForecastInput(v)}
                            placeholder="Ej. 250,000"
                            maxTextSize="xs"
                            className="flex-1 px-2.5 py-1.5 font-bold bg-white border border-slate-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const raw = feeForecastInput !== '' ? feeForecastInput : String(proj.forecastFeeAmount || '0');
                              const val = Math.max(0, parseFloat(raw) || 0);
                              updateCostCenter(proj.id, { forecastFeeAmount: val });
                              setFeeForecastInput('');
                              setFeeSavedFeedback(`Honorario pronosticado actualizado a $${fmt(val)}.`);
                            }}
                            className="px-3 py-1.5 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-lg cursor-pointer shrink-0"
                          >
                            Guardar
                          </button>
                        </div>
                      </div>

                      <div className="md:col-span-4 min-w-0">
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Registrar Retiro de Honorarios (+$)
                        </label>
                        <div className="flex gap-1.5">
                          <CurrencyInput
                            min={0}
                            value={feeQuickAddInput}
                            onChange={(v) => setFeeQuickAddInput(v)}
                            placeholder="Monto a retirar hoy"
                            maxTextSize="xs"
                            className="flex-1 px-2.5 py-1.5 font-bold bg-white border border-slate-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const addVal = parseFloat(feeQuickAddInput);
                              if (!Number.isFinite(addVal) || addVal <= 0) return;
                              const nextTotal = Math.round(((proj.feeWithdrawnAmount || 0) + addVal) * 100) / 100;
                              updateCostCenter(proj.id, { feeWithdrawnAmount: nextTotal });
                              setFeeQuickAddInput('');
                              setFeeSavedFeedback(`Se sumó retiro por $${fmt(addVal)}. Retirado acumulado: $${fmt(nextTotal)}.`);
                            }}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer shrink-0"
                          >
                            + Retirar
                          </button>
                        </div>
                      </div>

                      <div className="md:col-span-4 min-w-0">
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Ajustar Total Retirado Acumulado ($)
                        </label>
                        <div className="flex gap-1.5">
                          <CurrencyInput
                            min={0}
                            value={feeWithdrawnInput !== '' ? feeWithdrawnInput : String(proj.feeWithdrawnAmount || '')}
                            onChange={(v) => setFeeWithdrawnInput(v)}
                            placeholder="0.00"
                            maxTextSize="xs"
                            className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const raw = feeWithdrawnInput !== '' ? feeWithdrawnInput : String(proj.feeWithdrawnAmount || '0');
                              const val = Math.max(0, parseFloat(raw) || 0);
                              updateCostCenter(proj.id, { feeWithdrawnAmount: val });
                              setFeeWithdrawnInput('');
                              setFeeSavedFeedback(`Total retirado ajustado a $${fmt(val)}.`);
                            }}
                            className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-bold rounded-lg cursor-pointer shrink-0"
                          >
                            Ajustar
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {feeSavedFeedback && (
                    <div className="text-[11px] font-bold text-emerald-800 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{feeSavedFeedback}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Section A: Presupuesto por Rubro vs Egresos Reales */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-black text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                      <Sliders className="w-4 h-4 text-[#08264A]" />
                      <span>Control Presupuestal por Rubro vs. Gasto Real</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Compara lo presupuestado (Base + Adicionales − Deductivas) contra los egresos autorizados en cada rubro. Al capturar egresos el sistema te avisará si estás por exceder el rubro.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleExportBudgetOnly('excel')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-lg cursor-pointer"
                      title="Exportar solo Presupuesto por Rubro a Excel"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Excel Presupuesto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportBudgetOnly('pdf')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold rounded-lg cursor-pointer"
                      title="Exportar solo Presupuesto por Rubro a PDF"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>PDF Presupuesto</span>
                    </button>
                    {!isReadOnlyUser && (
                      <>
                        {projContracts.some((pc) => pc.isActive !== false) && (
                          <button
                            type="button"
                            onClick={handleSyncCommitmentsToBudget}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-xs font-bold rounded-xl cursor-pointer"
                            title="Actualiza el presupuesto por rubro (incl. Materiales y Subcontratos) con los compromisos vigentes de Contratistas y Proveedores"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Sincronizar compromisos</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditForm({
                              name: proj.name,
                              clientId: proj.clientId || '',
                              companyId: proj.companyId || '',
                              contractValue: String(proj.contractValue || ''),
                              estimatedCostBudget: String(proj.estimatedCostBudget || ''),
                              forecastFeeAmount: String(proj.forecastFeeAmount || ''),
                            });
                            const initialCats: Partial<Record<ExpenseCategory, string>> = {};
                            ALL_EXPENSE_CATEGORIES.forEach((cat) => {
                              const v = proj.categoryBudgets?.[cat];
                              if (v && v > 0) initialCats[cat] = String(v);
                            });
                            setEditCatBudgets(initialCats);
                            setIsEditingHeader(true);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#08264A] hover:bg-black text-[#00ABD0] text-xs font-bold rounded-xl cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Editar Presupuesto</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {syncBudgetFeedback && (
                  <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{syncBudgetFeedback}</span>
                  </div>
                )}

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#08264A] text-white">
                          <th className="py-2.5 px-3 text-left font-bold">Rubro / Categoría</th>
                          <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">Ppto. Base</th>
                          <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">Adic. / Ded.</th>
                          <th className="py-2.5 px-3 text-right font-black bg-[#061830] text-amber-300 whitespace-nowrap">
                            Ppto. Vigente
                          </th>
                          <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">Ejercido Real</th>
                          <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">Disponible / Excedido</th>
                          <th className="py-2.5 px-3 text-center font-bold whitespace-nowrap w-36">Avance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {categoryBudgetRows.map((row) => {
                          const netAdj = row.adic - row.ded;
                          const isOver = row.effective > 0 && row.spent > row.effective;
                          const isWarn = !isOver && row.effective > 0 && row.pct >= 80;
                          return (
                            <tr
                              key={row.category}
                              onClick={() => {
                                setExpCategoryFilter(row.category);
                                setDetailTab('egresos');
                              }}
                              className="hover:bg-slate-50 cursor-pointer"
                              title="Clic para ver los egresos de este rubro"
                            >
                              <td className="py-2.5 px-3 font-bold text-slate-900">
                                <div>{row.label}</div>
                                <div className="text-[10px] font-normal text-slate-500">
                                  {row.count} egreso(s) autorizado(s)
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                                {row.base > 0 ? `$${fmt(row.base)}` : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {netAdj !== 0 ? (
                                  <span className={netAdj > 0 ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold'}>
                                    {netAdj > 0 ? '+' : '-'}${fmt(Math.abs(netAdj))}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-black bg-slate-50/70 text-[#08264A]">
                                {row.effective > 0 ? `$${fmt(row.effective)}` : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-rose-700">
                                ${fmt(row.spent)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-black">
                                {row.effective === 0 ? (
                                  <span className="text-slate-400 font-normal">Sin tope</span>
                                ) : isOver ? (
                                  <span className="inline-flex items-center gap-1 text-rose-700">
                                    <AlertTriangle className="w-3 h-3" />
                                    Excedido ${fmt(Math.abs(row.diff))}
                                  </span>
                                ) : (
                                  <span className="text-emerald-700">${fmt(row.diff)}</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                {row.effective > 0 ? (
                                  <div className="space-y-1">
                                    <div className="flex justify-between text-[10px] font-mono font-bold">
                                      <span
                                        className={
                                          isOver
                                            ? 'text-rose-700'
                                            : isWarn
                                            ? 'text-amber-700'
                                            : 'text-emerald-700'
                                        }
                                      >
                                        {row.pct.toFixed(1)}%
                                      </span>
                                    </div>
                                    <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${
                                          isOver
                                            ? 'bg-rose-600'
                                            : isWarn
                                            ? 'bg-amber-500'
                                            : 'bg-emerald-600'
                                        }`}
                                        style={{ width: `${Math.min(100, row.pct)}%` }}
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="text-center text-[10px] text-slate-400">—</div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        {uncategorizedSpent > 0 && (
                          <tr className="bg-amber-50/40">
                            <td className="py-2 px-3 font-semibold text-amber-900">
                              Egresos sin clasificar (Sin rubro)
                            </td>
                            <td className="py-2 px-3 text-right text-slate-400">—</td>
                            <td className="py-2 px-3 text-right text-slate-400">—</td>
                            <td className="py-2 px-3 text-right text-slate-400">—</td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-amber-800">
                              ${fmt(uncategorizedSpent)}
                            </td>
                            <td colSpan={2} className="py-2 px-3 text-[10px] text-amber-800">
                              Asigna un rubro al editar estos egresos para sumarlos al control
                            </td>
                          </tr>
                        )}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
                          <td className="py-2.5 px-3 uppercase text-[11px]">Totales por Rubro</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            ${fmt(totalCatBudgetBase)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {totalCatBudgetAdic - totalCatBudgetDed >= 0 ? '+' : '-'}$
                            {fmt(Math.abs(totalCatBudgetAdic - totalCatBudgetDed))}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#08264A]">
                            ${fmt(totalCatBudgetEffective)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-700">
                            ${fmt(totalCatBudgetSpent + uncategorizedSpent)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                              totalCatBudgetEffective - (totalCatBudgetSpent + uncategorizedSpent) >= 0
                                ? 'text-emerald-700'
                                : 'text-rose-700'
                            }`}
                          >
                            ${fmt(Math.abs(totalCatBudgetEffective - (totalCatBudgetSpent + uncategorizedSpent)))}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-[11px]">
                            {totalCatBudgetEffective > 0
                              ? `${(((totalCatBudgetSpent + uncategorizedSpent) / totalCatBudgetEffective) * 100).toFixed(1)}%`
                              : '—'}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </div>

              {/* Section B: Adicionales y Deductivas al Proyecto */}
              <div
                id="seccion-adicionales-deductivas"
                className="space-y-3 pt-4 border-t border-slate-200 scroll-mt-24"
              >
                <div>
                  <h3 className="text-xs font-black text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                    <PlusCircle className="w-4 h-4 text-sky-600" />
                    <span>Adicionales (+) y Deductivas (−) del Proyecto</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Registra ampliaciones o reducciones sin sobrescribir el presupuesto original. Si aplica a <strong>Valor Venta Cliente</strong> actualiza automáticamente tu <em>Por Cobrar</em>; si aplica a <strong>Presupuesto Costo</strong> actualiza el tope del proyecto y del rubro seleccionado.
                  </p>
                </div>

                {!isReadOnlyUser && (
                <form
                  onSubmit={handleAddProjectAdjustment}
                  className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end"
                >
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Aplica a *</label>
                    <select
                      value={isExpensesOnlyUser ? 'costo_obra' : projAdjScope}
                      onChange={(e) => {
                        const val = e.target.value as 'venta_cliente' | 'costo_obra';
                        setProjAdjScope(val);
                        if (val === 'venta_cliente') setProjAdjCategory('');
                      }}
                      className="w-full px-2.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl cursor-pointer"
                    >
                      {!isExpensesOnlyUser && (
                        <option value="venta_cliente">Valor Venta Cliente</option>
                      )}
                      <option value="costo_obra">Presupuesto Costo</option>
                    </select>
                  </div>

                  {projAdjScope === 'costo_obra' && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Rubro (Opcional)
                      </label>
                      <select
                        value={projAdjCategory}
                        onChange={(e) => setProjAdjCategory(e.target.value as '' | ExpenseCategory)}
                        className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-xl cursor-pointer"
                      >
                        <option value="">General de Obra</option>
                        {ALL_EXPENSE_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {EXPENSE_CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Tipo *</label>
                    <div className="grid grid-cols-2 gap-1 bg-white border border-slate-300 rounded-xl p-0.5">
                      <button
                        type="button"
                        onClick={() => setProjAdjKind('adicional')}
                        className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                          projAdjKind === 'adicional'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Adic.</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProjAdjKind('deductiva')}
                        className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                          projAdjKind === 'deductiva'
                            ? 'bg-rose-600 text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Minus className="w-3 h-3" />
                        <span>Ded.</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Fecha *</label>
                    <input
                      type="date"
                      required
                      value={projAdjDate}
                      onChange={(e) => setProjAdjDate(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-xl"
                    />
                  </div>

                  <div className={projAdjScope === 'costo_obra' ? 'lg:col-span-1' : 'lg:col-span-2'}>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Concepto / Motivo *
                    </label>
                    <input
                      type="text"
                      required
                      value={projAdjConcept}
                      onChange={(e) => setProjAdjConcept(e.target.value)}
                      placeholder="Ej. Ampliación terraza / Cambio acabado"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                    />
                  </div>

                  <div className="min-w-0">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Importe ($) *</label>
                    <CurrencyInput
                      min={0.01}
                      required
                      value={projAdjAmount}
                      onChange={(v) => setProjAdjAmount(v)}
                      placeholder="0.00"
                      maxTextSize="sm"
                      className="w-full px-2.5 py-2 font-bold bg-white border border-slate-300 rounded-xl"
                    />
                  </div>

                  <div className="flex gap-2">
                    <div className="flex-1">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Notas</label>
                      <input
                        type="text"
                        value={projAdjNotes}
                        onChange={(e) => setProjAdjNotes(e.target.value)}
                        placeholder="Opcional"
                        className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-3.5 py-2 bg-[#08264A] hover:bg-black text-white text-xs font-bold rounded-xl cursor-pointer h-[34px] self-end shrink-0"
                    >
                      Agregar
                    </button>
                  </div>
                </form>
                )}

                {/* Project Adjustments Table */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                          <th className="py-2.5 px-3 text-left font-bold">Fecha</th>
                          <th className="py-2.5 px-3 text-left font-bold">Aplica a</th>
                          <th className="py-2.5 px-3 text-left font-bold">Tipo</th>
                          <th className="py-2.5 px-3 text-left font-bold">Concepto / Notas</th>
                          <th className="py-2.5 px-3 text-right font-bold">Importe</th>
                          <th className="py-2.5 px-3 text-center font-bold">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {projAdjustmentsList.map((adj) => {
                          const isAct = adj.isActive !== false;
                          return (
                            <tr
                              key={adj.id}
                              className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50 opacity-55'}
                            >
                              <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                                {adj.date}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    adj.scope === 'venta_cliente'
                                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                      : 'bg-sky-50 text-sky-800 border border-sky-200'
                                  }`}
                                >
                                  {adj.scope === 'venta_cliente'
                                    ? 'Valor Venta Cliente'
                                    : adj.category
                                    ? `Costo · ${EXPENSE_CATEGORY_LABELS[adj.category]}`
                                    : 'Presupuesto Costo'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {adj.kind === 'adicional' ? (
                                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                    <Plus className="w-3 h-3" />
                                    Adicional
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                                    <Minus className="w-3 h-3" />
                                    Deductiva
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className={`font-bold text-slate-900 ${!isAct ? 'line-through' : ''}`}>
                                  {adj.concept}
                                </div>
                                {adj.notes && (
                                  <div className="text-[10px] text-slate-500">{adj.notes}</div>
                                )}
                              </td>
                              <td
                                className={`py-2.5 px-3 text-right font-mono tabular-nums font-black whitespace-nowrap ${
                                  adj.kind === 'adicional' ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                {adj.kind === 'adicional' ? '+' : '-'}${fmt(adj.amount)}
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => toggleProjectAdjustmentActive(adj.id)}
                                    className={`p-1 rounded cursor-pointer ${
                                      isAct
                                        ? 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                                        : 'text-emerald-600 hover:bg-emerald-50'
                                    }`}
                                    title={isAct ? 'Desactivar ajuste' : 'Reactivar ajuste'}
                                  >
                                    <Power className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeleteModal({
                                        title: '¿Eliminar adicional / deductiva?',
                                        description: `Se eliminará "${adj.concept}" (${adj.kind === 'adicional' ? '+' : '-'}$${fmt(adj.amount)}) de Supabase.`,
                                        onConfirm: () => {
                                          deleteProjectAdjustment(adj.id);
                                          setDeleteModal(null);
                                        },
                                      })
                                    }
                                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                    title="Eliminar"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        {projAdjustmentsList.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400">
                              Aún no hay adicionales ni deductivas registrados en esta obra.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SUBTAB 1: ESTADO DE CUENTA UNIFICADO */}
          {detailTab === 'movimientos' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#08264A] text-white">
                    <th className="py-3 px-3 text-left font-bold whitespace-nowrap">Folio Seg.</th>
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

                    const tFolio = getDisplayTrackingFolio(
                      item.kind === 'ingreso' ? 'I' : 'E',
                      item.raw
                    );
                    const copyKey = `mov-${item.kind}-${item.raw.id}`;

                    return (
                      <tr
                        key={`${item.kind}-${item.raw.id}`}
                        className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50/90 opacity-60'}
                      >
                        <td className="py-3 px-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleCopyFolio(tFolio, copyKey)}
                            title="Copiar Folio para referencia bancaria SPEI"
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold cursor-pointer ${
                              copiedFolioKey === copyKey
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-slate-100 hover:bg-slate-200 text-[#08264A] border-slate-300'
                            }`}
                          >
                            <span>{tFolio}</span>
                            {copiedFolioKey === copyKey ? (
                              <Check className="w-2.5 h-2.5" />
                            ) : (
                              <Copy className="w-2.5 h-2.5 opacity-60" />
                            )}
                          </button>
                        </td>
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
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={!isAct ? 'line-through' : ''}>{item.raw.concept}</span>
                            {item.raw.invoiceFolio && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono text-[10px] font-bold">
                                Fact: {item.raw.invoiceFolio}
                              </span>
                            )}
                            {!isAct && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                                Inactivo
                              </span>
                            )}
                          </div>
                          {item.kind === 'egreso' && (item.raw.category || item.raw.contractorName) && (
                            <div className="text-[10px] text-slate-500 font-medium mt-0.5">
                              {item.raw.category ? EXPENSE_CATEGORY_LABELS[item.raw.category] : ''}
                              {item.raw.category && item.raw.contractorName ? ' · ' : ''}
                              {item.raw.contractorName ? (
                                <span className="text-[#08264A] font-semibold">
                                  {item.raw.contractorName}
                                </span>
                              ) : null}
                            </div>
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
                            item.runningBalance >= 0 ? 'text-[#08264A]' : 'text-rose-700'
                          }`}
                        >
                          ${fmt(item.runningBalance)}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {item.raw.receiptUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewReceipt({
                                    url: item.raw.receiptUrl!,
                                    name: item.raw.receiptName,
                                    title: `Comprobante · ${item.raw.concept}`,
                                  })
                                }
                                title="Ver comprobante adjunto"
                                className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                              >
                                <Paperclip className="w-3.5 h-3.5" />
                              </button>
                            )}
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
                                      { label: 'Folio Seguimiento (Banco)', value: tFolio, highlight: true },
                                      { label: 'Factura / Ref.', value: r.invoiceFolio || '—' },
                                      { label: 'Proyecto / Obra', value: proj.name },
                                      { label: 'Fecha', value: r.date },
                                      { label: 'Concepto', value: r.concept },
                                      { label: 'Cliente', value: r.clientName || '—' },
                                      { label: 'Empresa', value: r.companyName },
                                      { label: 'Cuenta Depósito', value: r.accountName },
                                      { label: 'Subtotal s/IVA', value: `$${fmt(r.subtotal)}` },
                                      { label: 'IVA 16%', value: `$${fmt(r.iva)}` },
                                      { label: 'Total c/IVA', value: `$${fmt(r.total)}`, highlight: true },
                                    ],
                                    onEdit: !isReadOnlyUser ? () => jumpEditIncome(r.id, proj.id) : undefined,
                                    onToggleActive: !isReadOnlyUser ? () => toggleIncomeActive(r.id) : undefined,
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
                                  const canModExp = !isReadOnlyUser && (isAdmin || r.approvalStatus !== 'autorizado');
                                  setDetailModal({
                                    title: 'Detalle de Egreso del Proyecto',
                                    subtitle: r.concept,
                                    filename: `CDO_Egreso_${r.id}`,
                                    isActive: r.isActive !== false,
                                    extraBadge: r.approvalStatus.toUpperCase(),
                                    fields: [
                                      { label: 'Folio Seguimiento (Banco)', value: tFolio, highlight: true },
                                      { label: 'Factura / Ref.', value: r.invoiceFolio || '—' },
                                      { label: 'Proyecto / Obra', value: proj.name },
                                      { label: 'Fecha', value: r.date },
                                      {
                                        label: 'Categoría / Rubro',
                                        value: r.category
                                          ? EXPENSE_CATEGORY_LABELS[r.category]
                                          : 'Sin clasificar',
                                      },
                                      {
                                        label: 'Contratista / Proveedor',
                                        value: r.contractorName || 'Pago directo / Sin contratista',
                                      },
                                      { label: 'Concepto / Proveedor', value: r.concept },
                                      { label: 'Cliente', value: r.clientName || '—' },
                                      { label: 'Empresa', value: r.companyName },
                                      { label: 'Cuenta Origen', value: r.accountName },
                                      { label: 'Subtotal s/IVA', value: `$${fmt(r.subtotal)}` },
                                      { label: 'IVA 16%', value: `$${fmt(r.iva)}` },
                                      { label: 'Total c/IVA', value: `$${fmt(r.total)}`, highlight: true },
                                      { label: 'Autorización', value: r.approvalStatus },
                                    ],
                                    notes: r.rejectionReason,
                                    onEdit: canModExp ? () => jumpEditExpense(r.id, proj.id) : undefined,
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
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {unifiedLedger.length === 0 && (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-400">
                        Este proyecto aún no tiene ingresos ni egresos registrados con estos filtros.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* SUBTAB 2: INGRESOS */}
          {detailTab === 'ingresos' && !isExpensesOnlyUser && (
            <div>
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-700">
                  Ingresos del Proyecto ({filteredIncomes.length} movimiento{filteredIncomes.length === 1 ? '' : 's'})
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleExportIncomesOnly('excel')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-lg cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Excel Solo Ingresos</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportIncomesOnly('pdf')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold rounded-lg cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>PDF Solo Ingresos</span>
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#08264A] text-white">
                    <th className="py-3 px-3 text-left font-bold whitespace-nowrap">Folio Seg.</th>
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
                    const tFolio = getDisplayTrackingFolio('I', inc);
                    const copyKey = `inc-${inc.id}`;
                    return (
                      <tr
                        key={inc.id}
                        className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50/90 opacity-60'}
                      >
                        <td className="py-3 px-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleCopyFolio(tFolio, copyKey)}
                            title="Copiar Folio para referencia bancaria"
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold cursor-pointer ${
                              copiedFolioKey === copyKey
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-200'
                            }`}
                          >
                            <span>{tFolio}</span>
                            {copiedFolioKey === copyKey ? (
                              <Check className="w-2.5 h-2.5" />
                            ) : (
                              <Copy className="w-2.5 h-2.5 opacity-60" />
                            )}
                          </button>
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {inc.date}
                        </td>
                        <td className="py-3 px-3 font-bold text-slate-900">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={!isAct ? 'line-through' : ''}>{inc.concept}</span>
                            {inc.invoiceFolio && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono text-[10px] font-bold">
                                Fact: {inc.invoiceFolio}
                              </span>
                            )}
                            {!isAct && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                                Inactivo
                              </span>
                            )}
                          </div>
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
                            {inc.receiptUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewReceipt({
                                    url: inc.receiptUrl!,
                                    name: inc.receiptName,
                                    title: `Comprobante · ${inc.concept}`,
                                  })
                                }
                                className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                                title="Ver comprobante adjunto"
                              >
                                <Paperclip className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setDetailModal({
                                  title: 'Ficha de Ingreso',
                                  subtitle: inc.concept,
                                  filename: `CDO_Ingreso_${inc.id}`,
                                  isActive: isAct,
                                  fields: [
                                    { label: 'Folio Seguimiento (Banco)', value: tFolio, highlight: true },
                                    { label: 'Factura / Ref.', value: inc.invoiceFolio || '—' },
                                    { label: 'Proyecto', value: proj.name },
                                    { label: 'Fecha', value: inc.date },
                                    { label: 'Concepto', value: inc.concept },
                                    { label: 'Cliente', value: inc.clientName || '—' },
                                    { label: 'Cuenta Depósito', value: inc.accountName },
                                    { label: 'Subtotal s/IVA', value: `$${fmt(inc.subtotal)}` },
                                    { label: 'IVA 16%', value: `$${fmt(inc.iva)}` },
                                    { label: 'Total c/IVA', value: `$${fmt(inc.total)}`, highlight: true },
                                  ],
                                  onEdit: !isReadOnlyUser ? () => jumpEditIncome(inc.id, proj.id) : undefined,
                                  onToggleActive: !isReadOnlyUser ? () => toggleIncomeActive(inc.id) : undefined,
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
                            {!isReadOnlyUser && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => jumpEditIncome(inc.id, proj.id)}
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
                              </>
                            )}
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
                      <td colSpan={9} className="py-10 text-center text-slate-400">
                        Sin ingresos registrados para este proyecto.
                      </td>
                    </tr>
                  )}
                </tbody>
                {filteredIncomes.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
                      <td colSpan={5} className="py-3 px-3 text-right uppercase text-[11px]">
                        Totales Ingresos Activos ({filteredIncomesTotals.count})
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        ${fmt(filteredIncomesTotals.subtotal)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        ${fmt(filteredIncomesTotals.iva)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-800">
                        ${fmt(filteredIncomesTotals.total)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
              </div>
            </div>
          )}

          {/* SUBTAB 3: EGRESOS POR RUBRO Y CONTRATISTA */}
          {detailTab === 'egresos' && (
            <div>
              {/* Dedicated Category & Contractor Filter Strip */}
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600">
                    <Filter className="w-3.5 h-3.5 text-[#08264A]" />
                    <span>Filtros de Obra:</span>
                  </span>

                  <select
                    value={expCategoryFilter}
                    onChange={(e) =>
                      setExpCategoryFilter(e.target.value as 'ALL' | 'UNASSIGNED' | ExpenseCategory)
                    }
                    className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg cursor-pointer focus:outline-hidden focus:border-[#0166FE]"
                  >
                    <option value="ALL">Todas las categorías / rubros</option>
                    <option value="UNASSIGNED">Sin clasificar</option>
                    {(Object.entries(EXPENSE_CATEGORY_LABELS) as [ExpenseCategory, string][]).map(
                      ([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      )
                    )}
                  </select>

                  <select
                    value={expContractorFilter}
                    onChange={(e) => setExpContractorFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg cursor-pointer focus:outline-hidden focus:border-[#0166FE]"
                  >
                    <option value="ALL">Todos los contratistas / beneficiarios</option>
                    <option value="NONE">Pago directo / Sin contratista</option>
                    {projectContractorOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>

                  {hasActiveExpenseFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setExpCategoryFilter('ALL');
                        setExpContractorFilter('ALL');
                        setMovSearch('');
                        setMovMonth('');
                        setMovStatusFilter('ALL');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Limpiar filtros</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="text-xs font-bold text-slate-700 font-mono tabular-nums">
                    Autorizados filtrados:{' '}
                    <span className="text-rose-700 font-black">
                      ${fmt(taxMode === 'con_iva' ? filteredExpensesTotals.total : filteredExpensesTotals.subtotal)}
                    </span>{' '}
                    <span className="text-[11px] font-sans font-normal text-slate-500">
                      ({filteredExpensesTotals.count} mov. · {taxMode === 'con_iva' ? 'c/IVA' : 's/IVA'})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleExportExpensesOnly('excel')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold rounded-lg cursor-pointer"
                    title="Exportar solo los egresos filtrados a Excel"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Excel Egresos</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportExpensesOnly('pdf')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-[11px] font-bold rounded-lg cursor-pointer"
                    title="Exportar solo los egresos filtrados a PDF"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>PDF Egresos</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#08264A] text-white">
                      <th className="py-3 px-3 text-left font-bold whitespace-nowrap">Folio Seg.</th>
                      <th className="py-3 px-3 text-left font-bold whitespace-nowrap">Fecha</th>
                      <th className="py-3 px-3 text-left font-bold whitespace-nowrap">Rubro</th>
                      <th className="py-3 px-3 text-left font-bold min-w-[180px]">Concepto / Proveedor</th>
                      <th className="py-3 px-3 text-left font-bold min-w-[150px]">Contratista / Beneficiario</th>
                      <th className="py-3 px-3 text-left font-bold">Cuenta Origen</th>
                      <th className="py-3 px-3 text-center font-bold">Autorización</th>
                      <th className="py-3 px-3 text-right font-bold whitespace-nowrap">s/IVA</th>
                      <th className="py-3 px-3 text-right font-black bg-[#061830] text-amber-300 whitespace-nowrap">
                        Total c/IVA
                      </th>
                      <th className="py-3 px-3 text-center font-bold">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredExpenses.map((exp) => {
                      const isAct = exp.isActive !== false;
                      const canModExp = !isReadOnlyUser && (isAdmin || exp.approvalStatus !== 'autorizado');
                      const tFolio = getDisplayTrackingFolio('E', exp);
                      const copyKey = `exp-${exp.id}`;
                      return (
                        <tr
                          key={exp.id}
                          className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50/90 opacity-60'}
                        >
                          <td className="py-3 px-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleCopyFolio(tFolio, copyKey)}
                              title="Copiar Folio para referencia bancaria SPEI"
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold cursor-pointer ${
                                copiedFolioKey === copyKey
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-rose-50 hover:bg-rose-100 text-rose-900 border-rose-200'
                              }`}
                            >
                              <span>{tFolio}</span>
                              {copiedFolioKey === copyKey ? (
                                <Check className="w-2.5 h-2.5" />
                              ) : (
                                <Copy className="w-2.5 h-2.5 opacity-60" />
                              )}
                            </button>
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">
                            {exp.date}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {exp.category ? (
                              <button
                                type="button"
                                onClick={() => setExpCategoryFilter(exp.category!)}
                                className="text-[11px] font-semibold text-slate-700 hover:text-[#08264A] hover:underline cursor-pointer"
                                title="Filtrar egresos por este rubro"
                              >
                                {EXPENSE_CATEGORY_LABELS[exp.category]}
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Sin clasificar</span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-bold text-slate-900">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={!isAct ? 'line-through' : ''}>{exp.concept}</span>
                              {exp.invoiceFolio && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono text-[10px] font-bold">
                                  Fact: {exp.invoiceFolio}
                                </span>
                              )}
                              {!isAct && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                                  Inactivo
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            {exp.contractorName ? (
                              <button
                                type="button"
                                onClick={() => {
                                  if (exp.contractorId) setExpContractorFilter(exp.contractorId);
                                }}
                                className="font-semibold text-[#08264A] hover:underline cursor-pointer text-left"
                                title="Ver solo pagos a este contratista"
                              >
                                {exp.contractorName}
                              </button>
                            ) : (
                              <span className="text-slate-400">—</span>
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
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            ${fmt(exp.subtotal)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-black text-rose-700 bg-slate-50/70">
                            <div>${fmt(exp.total)}</div>
                            {(exp.retentionAmount || 0) > 0 ? (
                              <div
                                title={`Bruto: $${fmt(exp.total + (exp.retentionAmount || 0))} · Retención aplicada: $${fmt(exp.retentionAmount || 0)} (${exp.retentionPct || 0}%)`}
                                className="text-[10px] font-semibold text-blue-700 mt-0.5"
                              >
                                Ret. {exp.retentionPct || 0}%: -${fmt(exp.retentionAmount || 0)}
                                {exp.retentionOverridden ? ' · Manual' : ''}
                              </div>
                            ) : exp.retentionOverridden ? (
                              <div className="text-[10px] font-semibold text-amber-700 mt-0.5">
                                Ret. exenta 0%
                              </div>
                            ) : null}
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
                                {exp.receiptUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewReceipt({
                                        url: exp.receiptUrl!,
                                        name: exp.receiptName,
                                        title: `Comprobante · ${exp.concept}`,
                                      })
                                    }
                                    className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                                    title="Ver comprobante adjunto"
                                  >
                                    <Paperclip className="w-3.5 h-3.5" />
                                  </button>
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
                                        { label: 'Folio Seguimiento (Banco)', value: tFolio, highlight: true },
                                        { label: 'Factura / Ref.', value: exp.invoiceFolio || '—' },
                                        { label: 'Proyecto', value: proj.name },
                                        { label: 'Fecha', value: exp.date },
                                        {
                                          label: 'Categoría / Rubro',
                                          value: exp.category
                                            ? EXPENSE_CATEGORY_LABELS[exp.category]
                                            : 'Sin clasificar',
                                        },
                                        {
                                          label: 'Contratista / Beneficiario',
                                          value: exp.contractorName || 'Pago directo / Sin contratista',
                                        },
                                        { label: 'Concepto', value: exp.concept },
                                        { label: 'Cuenta Origen', value: exp.accountName },
                                        { label: 'Subtotal s/IVA', value: `$${fmt(exp.subtotal)}` },
                                        { label: 'IVA 16%', value: `$${fmt(exp.iva)}` },
                                        { label: 'Total c/IVA', value: `$${fmt(exp.total)}`, highlight: true },
                                        { label: 'Estatus', value: exp.approvalStatus },
                                      ],
                                      notes: exp.rejectionReason,
                                      onEdit: canModExp ? () => jumpEditExpense(exp.id, proj.id) : undefined,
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
                                      onClick={() => jumpEditExpense(exp.id, proj.id)}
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
                        <td colSpan={10} className="py-10 text-center text-slate-400">
                          Sin egresos que coincidan con los filtros seleccionados en esta obra.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {filteredExpenses.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
                        <td colSpan={7} className="py-3 px-3 text-right uppercase text-[11px]">
                          Totales Egresos Autorizados ({filteredExpensesTotals.count})
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          ${fmt(filteredExpensesTotals.subtotal)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-800">
                          ${fmt(filteredExpensesTotals.total)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          )}

          {/* SUBTAB 4: CONTRATISTAS, RETENCIONES Y SALDOS POR PAGAR */}
          {detailTab === 'contratistas' && (
            <div className="p-4 space-y-5">
              {/* Tab-specific Report Export Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-slate-100">
                <div className="text-xs font-bold text-slate-700">
                  Resumen de Contratistas y Proveedores en esta Obra ({contractorLedger.length})
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleExportAllContractors('excel')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-lg cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Excel Contratistas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportAllContractors('pdf')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold rounded-lg cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>PDF Contratistas</span>
                  </button>
                </div>
              </div>

              {/* Summary Row inside tab */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="min-w-0 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-bold text-slate-500 uppercase truncate">Total Contratado en Obra</div>
                  <AutoFitMoney
                    text={`$${fmt(totalContratadoObra)}`}
                    maxSize="lg"
                    className="mt-1 font-black text-slate-900"
                  />
                </div>
                <div className="min-w-0 p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200">
                  <div className="text-[11px] font-bold text-emerald-800 uppercase truncate">
                    Pagado a Contratistas (Real)
                  </div>
                  <AutoFitMoney
                    text={`$${fmt(totalPagadoContratistas)}`}
                    maxSize="lg"
                    className="mt-1 font-black text-emerald-700"
                  />
                </div>
                <div className="min-w-0 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200">
                  <div className="text-[11px] font-bold text-blue-900 uppercase flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Fondo Garantía Retenido (Real)</span>
                  </div>
                  <AutoFitMoney
                    text={`$${fmt(totalRetenidoObra)}`}
                    maxSize="lg"
                    className="mt-1 font-black text-blue-800"
                  />
                  <div className="text-[10px] text-blue-900/80 mt-0.5">
                    Teórica % base (contrato): <strong className="font-mono">${fmt(totalRetencionTeoricaObra)}</strong>
                  </div>
                </div>
                <div className="min-w-0 p-3.5 rounded-xl bg-amber-50/70 border border-amber-300">
                  <div className="text-[11px] font-bold text-amber-900 uppercase truncate">Saldo Exigible por Pagar</div>
                  <AutoFitMoney
                    text={`$${fmt(porPagarContratistas)}`}
                    maxSize="lg"
                    className="mt-1 font-black text-amber-800"
                  />
                  <div className="text-[10px] text-amber-900/80 mt-0.5">
                    Incluye solo pagos y retenciones reales aplicadas
                  </div>
                </div>
              </div>

              {/* Retention Closing Variance Alert Banner */}
              {contractorsWithVariance.length > 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 text-xs text-amber-950 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-black">
                      Diferencia entre Retención Real y Retención Teórica (% base) en {contractorsWithVariance.length} contratista(s)
                    </div>
                    <p className="text-[11px] text-amber-900/90 mt-0.5">
                      El monto efectivamente retenido en los pagos (<strong className="font-mono">${fmt(totalRetenidoRealAcumulado)}</strong>) difiere del cálculo teórico al porcentaje base sobre lo avanzado (<strong className="font-mono">${fmt(totalRetencionTeoricaAvanzada)}</strong>) porque existen pagos donde la retención se dejó en <strong>0%</strong> o se editó manualmente. Al liberar el fondo de garantía se respetará únicamente el monto <strong>realmente retenido</strong>.
                    </p>
                  </div>
                </div>
              )}

              {/* Sync commitments to budget banner/button */}
              {!isReadOnlyUser && projContracts.some((pc) => pc.isActive !== false) && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-amber-50/70 border border-amber-200 rounded-xl">
                  <div className="text-[11px] text-amber-950">
                    <strong>¿Cotizaste materiales o subcontratos aquí?</strong> Puedes pasar automáticamente los compromisos vigentes de Contratistas y Proveedores al <em>Presupuesto por Rubro</em> de esta obra.
                  </div>
                  <button
                    type="button"
                    onClick={handleSyncCommitmentsToBudget}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#08264A] hover:bg-black text-[#00ABD0] text-[11px] font-bold rounded-lg cursor-pointer shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Sincronizar al Presupuesto por Rubro</span>
                  </button>
                </div>
              )}

              {syncBudgetFeedback && (
                <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{syncBudgetFeedback}</span>
                </div>
              )}

              {/* Register New Contractor / Supplier Agreement or Purchase Order for this Project */}
              {!isReadOnlyUser && (
              <form
                onSubmit={handleAddContract}
                className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-slate-900 uppercase tracking-wide">
                    <Briefcase className="w-4 h-4 text-[#08264A]" />
                    <span>Registrar Contrato / Pedido con Contratista o Proveedor en esta Obra</span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Sirve para contratos de mano de obra, subcontratos o pedidos de materiales con proveedores.
                  </span>
                </div>

                {showQuickContractor && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex flex-col sm:flex-row gap-2 items-end">
                    <div className="flex-1 w-full">
                      <label className="block text-[11px] font-bold text-amber-950 mb-1">
                        Nombre del Contratista o Proveedor *
                      </label>
                      <input
                        type="text"
                        value={quickContractorName}
                        onChange={(e) => setQuickContractorName(e.target.value)}
                        placeholder="Ej. Aceros del Norte / Eléctrica del Norte"
                        className="w-full px-3 py-1.5 text-xs bg-white border border-amber-300 rounded-lg focus:outline-hidden"
                      />
                    </div>
                    <div className="w-full sm:w-40">
                      <label className="block text-[11px] font-bold text-amber-950 mb-1">
                        Tipo *
                      </label>
                      <select
                        value={quickContractorEntityType}
                        onChange={(e) =>
                          setQuickContractorEntityType(e.target.value as 'contratista' | 'proveedor')
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-amber-300 rounded-lg cursor-pointer"
                      >
                        <option value="contratista">Contratista</option>
                        <option value="proveedor">Proveedor</option>
                      </select>
                    </div>
                    <div className="w-full sm:w-44">
                      <label className="block text-[11px] font-bold text-amber-950 mb-1">
                        Especialidad (Opcional)
                      </label>
                      <input
                        type="text"
                        value={quickContractorSpecialty}
                        onChange={(e) => setQuickContractorSpecialty(e.target.value)}
                        placeholder="Ej. Concreto, Eléctrico"
                        className="w-full px-3 py-1.5 text-xs bg-white border border-amber-300 rounded-lg focus:outline-hidden"
                      />
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={handleQuickCreateContractor}
                        className="px-3 py-1.5 bg-slate-900 text-white text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowQuickContractor(false)}
                        className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Cerrar
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-bold text-slate-700">Contratista / Prov. *</label>
                      <button
                        type="button"
                        onClick={() => setShowQuickContractor(!showQuickContractor)}
                        className="text-[10px] font-bold text-amber-700 hover:underline cursor-pointer"
                      >
                        + Nuevo
                      </button>
                    </div>
                    <select
                      required
                      value={contractContractorId}
                      onChange={(e) => setContractContractorId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl cursor-pointer focus:outline-hidden focus:border-[#0166FE]"
                    >
                      <option value="">-- Seleccionar --</option>
                      {activeContractors.map((ctr) => (
                        <option key={ctr.id} value={ctr.id}>
                          [{ctr.entityType === 'proveedor' ? 'Proveedor' : 'Contratista'}] {ctr.name}
                          {ctr.specialty ? ` (${ctr.specialty})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Categoría / Rubro *
                    </label>
                    <select
                      value={contractCategory}
                      onChange={(e) => setContractCategory(e.target.value as ExpenseCategory)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl cursor-pointer focus:outline-hidden focus:border-[#0166FE]"
                    >
                      {(Object.entries(EXPENSE_CATEGORY_LABELS) as [ExpenseCategory, string][]).map(
                        ([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Concepto / Alcance *
                    </label>
                    <input
                      type="text"
                      required
                      value={contractDesc}
                      onChange={(e) => setContractDesc(e.target.value)}
                      placeholder="Ej. Mano de obra estructura"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE]"
                    />
                  </div>

                  <div className="min-w-0">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Monto Contratado *
                    </label>
                    <CurrencyInput
                      min={0.01}
                      required
                      value={contractAmount}
                      onChange={(v) => setContractAmount(v)}
                      placeholder="0.00"
                      maxTextSize="sm"
                      className="w-full px-3 py-2 font-bold bg-white border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Base Pago
                      </label>
                      <select
                        value={contractIncludesIva ? 'con_iva' : 'sin_iva'}
                        onChange={(e) => setContractIncludesIva(e.target.value === 'con_iva')}
                        className="w-full px-2 py-2 text-xs bg-white border border-slate-300 rounded-xl cursor-pointer focus:outline-hidden focus:border-[#0166FE]"
                      >
                        <option value="con_iva">Total c/IVA</option>
                        <option value="sin_iva">Subtotal s/IVA</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        % Retención
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="100"
                        value={contractRetentionPct}
                        onChange={(e) => setContractRetentionPct(e.target.value)}
                        placeholder="0"
                        title="Porcentaje de Fondo de Garantía retenido (ej. 5 o 10)"
                        className="w-full px-2 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE]"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <div className="flex-1">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Notas
                      </label>
                      <input
                        type="text"
                        value={contractNotes}
                        onChange={(e) => setContractNotes(e.target.value)}
                        placeholder="Ej. 3 pagos"
                        className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE]"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-3.5 py-2 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl cursor-pointer shrink-0 h-[34px] self-end"
                    >
                      Guardar
                    </button>
                  </div>
                </div>
              </form>
              )}

              {/* Contractor & Supplier Balances Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#08264A] text-white">
                        <th className="py-3 px-3 text-left font-bold">Contratista / Proveedor</th>
                        <th className="py-3 px-3 text-left font-bold">Rubro / Acuerdos</th>
                        <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Contratado</th>
                        <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Retenido (Real vs. Teórico)</th>
                        <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Pagado (Neto / Bruto)</th>
                        <th className="py-3 px-3 text-right font-black bg-[#061830] text-amber-300 whitespace-nowrap">
                          Saldo Exigible
                        </th>
                        <th className="py-3 px-3 text-center font-bold whitespace-nowrap">Avance</th>
                        <th className="py-3 px-3 text-center font-bold whitespace-nowrap">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {contractorLedger.map((row) => (
                        <tr key={row.contractorId} className="hover:bg-slate-50/70">
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900">{row.contractorName}</span>
                              <span
                                className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                  row.entityType === 'proveedor'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                                }`}
                              >
                                {row.entityType === 'proveedor' ? 'Proveedor' : 'Contratista'}
                              </span>
                            </div>
                            {(row.specialty || row.contact) && (
                              <div className="text-[10px] text-slate-500">
                                {[row.specialty, row.contact].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-600">
                            <div>
                              {row.primaryCategory
                                ? EXPENSE_CATEGORY_LABELS[row.primaryCategory]
                                : 'Sin rubro'}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {row.activeContractsCount} contrato(s) · {row.paidCount} pago(s)
                              {row.usesSubtotalOnly ? ' · Base s/IVA' : ''}
                              {row.pendingApprovalCount > 0
                                ? ` · ${row.pendingApprovalCount} pend. autorizar`
                                : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-800">
                            {row.totalContracted > 0 ? (
                              <div>
                                <div>${fmt(row.totalContracted)}</div>
                                {(row.totalContractAdicionales > 0 || row.totalContractDeductivas > 0) && (
                                  <div className="text-[10px] font-normal text-slate-500">
                                    Base ${fmt(row.totalBaseContracted)}
                                    {row.totalContractAdicionales > 0
                                      ? ` +$${fmt(row.totalContractAdicionales)}`
                                      : ''}
                                    {row.totalContractDeductivas > 0
                                      ? ` -$${fmt(row.totalContractDeductivas)}`
                                      : ''}
                                  </div>
                                )}
                              </div>
                            ) : (
                              'Sin contrato'
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            {row.hasRetentionContracts || row.actualRetainedTotal > 0 ? (
                              <div className="space-y-0.5">
                                <div className="font-bold text-blue-800">
                                  Real: ${fmt(row.actualRetainedTotal)}
                                  {row.allRetentionsReleased && row.actualRetainedTotal > 0 ? (
                                    <span className="ml-1 text-[9px] font-sans font-bold text-emerald-700">
                                      (Liberado)
                                    </span>
                                  ) : null}
                                </div>
                                {row.theoreticalRetentionOnContract > 0 && (
                                  <div
                                    title={`Teórica sobre avance bruto ($${fmt(row.totalGrossAdvanced)}): $${fmt(row.theoreticalRetentionOnAdvanced)} · Teórica sobre contrato completo: $${fmt(row.theoreticalRetentionOnContract)}`}
                                    className="text-[10px] text-slate-500"
                                  >
                                    Teórica {row.weightedBaseRetentionPct}%: $
                                    {fmt(
                                      row.paidCount > 0
                                        ? row.theoreticalRetentionOnAdvanced
                                        : row.theoreticalRetentionOnContract
                                    )}
                                  </div>
                                )}
                                {row.hasRetentionVariance && (
                                  <div
                                    title="El total retenido real no coincide con el % base del contrato debido a pagos exentos (0%) o editados manualmente."
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 font-sans text-[9px] font-bold"
                                  >
                                    <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                    <span>
                                      Dif. {row.retentionVariance >= 0 ? '+' : '-'}$
                                      {fmt(Math.abs(row.retentionVariance))}
                                      {row.exemptPaymentsCount > 0
                                        ? ` (${row.exemptPaymentsCount} en 0%)`
                                        : ' (manual)'}
                                    </span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">
                            <div>${fmt(row.totalPaid)}</div>
                            {row.actualRetainedTotal > 0 && (
                              <div className="text-[10px] font-normal text-slate-500">
                                Bruto: ${fmt(row.totalGrossAdvanced)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-black bg-slate-50/70">
                            {row.totalContracted === 0 ? (
                              <span className="text-slate-400 font-semibold">—</span>
                            ) : row.overpaidAmount > 0 ? (
                              <span className="text-rose-700" title="Pagado supera monto exigible">
                                Excedido +${fmt(row.overpaidAmount)}
                              </span>
                            ) : row.pendingBalance === 0 ? (
                              <span className="text-emerald-700">Liquidado ($0.00)</span>
                            ) : (
                              <span className="text-amber-800">${fmt(row.pendingBalance)}</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            {row.totalContracted > 0 ? (
                              <div className="inline-flex flex-col items-center gap-1 w-20">
                                <span className="text-[10px] font-mono font-bold text-slate-700">
                                  {row.progressPct.toFixed(0)}%
                                </span>
                                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      row.overpaidAmount > 0
                                        ? 'bg-rose-600'
                                        : row.pendingBalance === 0
                                        ? 'bg-emerald-600'
                                        : 'bg-amber-500'
                                    }`}
                                    style={{ width: `${row.progressPct}%` }}
                                  />
                                </div>
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-400">Pago directo</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleExportSingleContractor(row, 'excel')}
                                title={`Exportar Estado de Cuenta de ${row.contractorName} (Excel)`}
                                className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg cursor-pointer"
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleExportSingleContractor(row, 'pdf')}
                                title={`Exportar Estado de Cuenta de ${row.contractorName} (PDF)`}
                                className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-lg cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setExpContractorFilter(row.contractorId);
                                  setExpCategoryFilter('ALL');
                                  setDetailTab('egresos');
                                }}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold rounded-lg cursor-pointer"
                              >
                                Pagos ({row.paidCount})
                              </button>
                              {isProjActive && !isReadOnlyUser && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    jumpNewExpense(proj.id, row.contractorId, row.primaryCategory)
                                  }
                                  className="px-2 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-bold rounded-lg cursor-pointer"
                                >
                                  + Pago
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {contractorLedger.length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-10 text-center text-slate-400">
                            Aún no hay contratistas ni pagos a contratistas en esta obra. Registra un contrato arriba o selecciona un contratista al capturar un egreso.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Individual Contracts List (Edit / Retention Release / Deactivate / Delete) */}
              {projContracts.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-black text-slate-700 uppercase tracking-wide">
                    Contratos / Acuerdos y Fondo de Garantía en esta Obra ({projContracts.length})
                  </h3>
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                            <th className="py-2.5 px-3 text-left font-bold">Contratista</th>
                            <th className="py-2.5 px-3 text-left font-bold">Rubro</th>
                            <th className="py-2.5 px-3 text-left font-bold">Concepto / Alcance</th>
                            <th className="py-2.5 px-3 text-right font-bold">Base / Vigente</th>
                            <th className="py-2.5 px-3 text-center font-bold">Fondo Garantía</th>
                            <th className="py-2.5 px-3 text-left font-bold">Notas</th>
                            <th className="py-2.5 px-3 text-center font-bold">Acciones</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {projContracts.map((pc) => {
                            const isAct = pc.isActive !== false;
                            const isEditing = editingContractId === pc.id;
                            const isAddingAdj = addingAdjContractId === pc.id;
                            const eff = computeContractEffectiveSummary(pc, contractAdjustments);
                            const thisContractAdjs = contractAdjustments
                              .filter((a) => a.contractId === pc.id)
                              .sort((a, b) => b.date.localeCompare(a.date) || b.timestamp - a.timestamp);
                            const retPct = pc.retentionPct || 0;
                            const sameCtrActiveContracts = projContracts.filter(
                              (c) => c.contractorId === pc.contractorId && c.isActive !== false
                            );
                            const thisContractPaidExpenses = allProjExpenses.filter(
                              (e) =>
                                e.isActive !== false &&
                                e.approvalStatus === 'autorizado' &&
                                e.contractorId === pc.contractorId &&
                                (e.linkedContractId
                                  ? e.linkedContractId === pc.id
                                  : sameCtrActiveContracts.length === 1)
                            );
                            const contractRetSummary = computeContractorRetentionLedger(
                              [pc],
                              thisContractPaidExpenses,
                              contractAdjustments
                            );
                            const retAmount = contractRetSummary.theoreticalRetentionOnContract;
                            return (
                              <React.Fragment key={pc.id}>
                                <tr
                                  className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50 opacity-60'}
                                >
                                  <td className="py-2.5 px-3 font-bold text-slate-900">
                                    <div>{pc.contractorName}</div>
                                    <div className="text-[10px] font-normal text-slate-500">
                                      Base: {pc.includesIva === false ? 'Subtotal s/IVA' : 'Total c/IVA'}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    {isEditing ? (
                                      <select
                                        value={editContractData.category}
                                        onChange={(e) =>
                                          setEditContractData({
                                            ...editContractData,
                                            category: e.target.value as ExpenseCategory,
                                          })
                                        }
                                        className="px-2 py-1 border border-amber-400 rounded-lg text-xs"
                                      >
                                        {(
                                          Object.entries(EXPENSE_CATEGORY_LABELS) as [
                                            ExpenseCategory,
                                            string
                                          ][]
                                        ).map(([k, l]) => (
                                          <option key={k} value={k}>
                                            {l}
                                          </option>
                                        ))}
                                      </select>
                                    ) : (
                                      EXPENSE_CATEGORY_LABELS[pc.category]
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    {isEditing ? (
                                      <input
                                        type="text"
                                        value={editContractData.description}
                                        onChange={(e) =>
                                          setEditContractData({
                                            ...editContractData,
                                            description: e.target.value,
                                          })
                                        }
                                        className="w-full px-2 py-1 border border-amber-400 rounded-lg text-xs"
                                      />
                                    ) : (
                                      <span className={!isAct ? 'line-through' : ''}>
                                        {pc.description}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold">
                                    {isEditing ? (
                                      <div className="flex flex-col items-end gap-1">
                                        <CurrencyInput
                                          min={0}
                                          value={editContractData.contractedAmount}
                                          onChange={(v) =>
                                            setEditContractData({
                                              ...editContractData,
                                              contractedAmount: v,
                                            })
                                          }
                                          maxTextSize="xs"
                                          className="w-36 min-w-[135px] px-2 py-1 border border-amber-400 rounded-lg text-right"
                                        />
                                        <select
                                          value={editContractData.includesIva ? 'con_iva' : 'sin_iva'}
                                          onChange={(e) =>
                                            setEditContractData({
                                              ...editContractData,
                                              includesIva: e.target.value === 'con_iva',
                                            })
                                          }
                                          className="px-1.5 py-0.5 border border-amber-400 rounded text-[10px]"
                                        >
                                          <option value="con_iva">Total c/IVA</option>
                                          <option value="sin_iva">Subtotal s/IVA</option>
                                        </select>
                                      </div>
                                    ) : (
                                      <div>
                                        <div className="text-slate-900">${fmt(eff.effectiveAmount)}</div>
                                        {(eff.adicionales > 0 || eff.deductivas > 0) && (
                                          <div className="text-[10px] font-normal text-slate-500">
                                            Base ${fmt(eff.baseAmount)}
                                            {eff.adicionales > 0 ? ` +$${fmt(eff.adicionales)}` : ''}
                                            {eff.deductivas > 0 ? ` -$${fmt(eff.deductivas)}` : ''}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                    {isEditing ? (
                                      <input
                                        type="number"
                                        step="0.5"
                                        min="0"
                                        max="100"
                                        value={editContractData.retentionPct}
                                        onChange={(e) =>
                                          setEditContractData({
                                            ...editContractData,
                                            retentionPct: e.target.value,
                                          })
                                        }
                                        className="w-16 px-2 py-1 border border-amber-400 rounded-lg text-xs text-center font-mono"
                                      />
                                    ) : retPct > 0 || contractRetSummary.actualRetainedTotal > 0 ? (
                                      <div className="inline-flex flex-col items-center gap-1">
                                        <span className="font-mono font-bold text-blue-800">
                                          Real: ${fmt(contractRetSummary.actualRetainedTotal)}
                                        </span>
                                        <span className="text-[10px] font-mono text-slate-500">
                                          Base {retPct}% · Teórica: ${fmt(retAmount)}
                                        </span>
                                        {contractRetSummary.hasRetentionVariance && (
                                          <span
                                            title="Diferencia entre lo realmente retenido en pagos y el % base del contrato sobre lo avanzado"
                                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[9px] font-bold"
                                          >
                                            <AlertTriangle className="w-2.5 h-2.5" />
                                            <span>
                                              Dif. {contractRetSummary.retentionVariance >= 0 ? '+' : '-'}$
                                              {fmt(Math.abs(contractRetSummary.retentionVariance))}
                                            </span>
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => toggleProjectContractRetentionReleased(pc.id)}
                                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                                            pc.retentionReleased
                                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                              : 'bg-blue-100 text-blue-900 hover:bg-blue-200'
                                          }`}
                                          title={
                                            pc.retentionReleased
                                              ? 'Fondo real ya liberado · clic para volver a retener'
                                              : `Clic para liberar el fondo real retenido ($${fmt(contractRetSummary.actualRetainedTotal)}) al cierre de obra`
                                          }
                                        >
                                          {pc.retentionReleased ? (
                                            <>
                                              <Unlock className="w-2.5 h-2.5" />
                                              <span>Liberado</span>
                                            </>
                                          ) : (
                                            <>
                                              <Lock className="w-2.5 h-2.5" />
                                              <span>Liberar Fondo</span>
                                            </>
                                          )}
                                        </button>
                                      </div>
                                    ) : (
                                      <span className="text-slate-400">0%</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-500">
                                    {isEditing ? (
                                      <input
                                        type="text"
                                        value={editContractData.notes}
                                        onChange={(e) =>
                                          setEditContractData({
                                            ...editContractData,
                                            notes: e.target.value,
                                          })
                                        }
                                        className="w-full px-2 py-1 border border-amber-400 rounded-lg text-xs"
                                      />
                                    ) : (
                                      pc.notes || '—'
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1">
                                      {isEditing ? (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const amt = parseFloat(editContractData.contractedAmount);
                                              const rp = parseFloat(editContractData.retentionPct);
                                              if (
                                                editContractData.description.trim() &&
                                                Number.isFinite(amt)
                                              ) {
                                                updateProjectContract(pc.id, {
                                                  description: editContractData.description.trim(),
                                                  category: editContractData.category,
                                                  contractedAmount: amt,
                                                  includesIva: editContractData.includesIva,
                                                  retentionPct: Number.isFinite(rp)
                                                    ? Math.min(100, Math.max(0, rp))
                                                    : 0,
                                                  notes: editContractData.notes.trim() || undefined,
                                                });
                                              }
                                              setEditingContractId(null);
                                            }}
                                            className="p-1 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                                            title="Guardar"
                                          >
                                            <Check className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setEditingContractId(null)}
                                            className="p-1 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                                            title="Cancelar"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                          </button>
                                        </>
                                      ) : (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (isAddingAdj) {
                                                setAddingAdjContractId(null);
                                              } else {
                                                setAddingAdjContractId(pc.id);
                                                setCtrAdjKind('adicional');
                                                setCtrAdjDate(todayISO);
                                                setCtrAdjConcept('');
                                                setCtrAdjAmount('');
                                                setCtrAdjNotes('');
                                              }
                                            }}
                                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                                              isAddingAdj
                                                ? 'bg-sky-600 text-white'
                                                : 'bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200'
                                            }`}
                                            title="Registrar adicional o deductiva a este contrato"
                                          >
                                            + Adic./Ded.
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingContractId(pc.id);
                                              setEditContractData({
                                                description: pc.description,
                                                category: pc.category,
                                                contractedAmount: String(pc.contractedAmount),
                                                includesIva: pc.includesIva !== false,
                                                retentionPct: String(pc.retentionPct ?? 0),
                                                notes: pc.notes || '',
                                              });
                                            }}
                                            className="p-1 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                                            title="Editar contrato base"
                                          >
                                            <Edit3 className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => toggleProjectContractActive(pc.id)}
                                            className={`p-1 rounded cursor-pointer ${
                                              isAct
                                                ? 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                                                : 'text-emerald-600 hover:bg-emerald-50'
                                            }`}
                                            title={isAct ? 'Desactivar contrato' : 'Reactivar contrato'}
                                          >
                                            <Power className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setDeleteModal({
                                                title: '¿Eliminar contrato de obra?',
                                                description: `Se eliminará el acuerdo "${pc.description}" con ${pc.contractorName} ($${fmt(eff.effectiveAmount)}) y sus adicionales/deductivas de Supabase. Los egresos ya pagados no se eliminarán.`,
                                                onConfirm: () => {
                                                  deleteProjectContract(pc.id);
                                                  setDeleteModal(null);
                                                },
                                              })
                                            }
                                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                            title="Eliminar contrato"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </td>
                                </tr>

                                {/* Inline Addenda Form for this Contract */}
                                {isAddingAdj && (
                                  <tr className="bg-sky-50/70">
                                    <td colSpan={7} className="p-3">
                                      <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-end">
                                        <div>
                                          <label className="block text-[10px] font-bold text-sky-900 mb-1">
                                            Tipo de Ajuste
                                          </label>
                                          <div className="grid grid-cols-2 gap-1 bg-white border border-sky-300 rounded-lg p-0.5">
                                            <button
                                              type="button"
                                              onClick={() => setCtrAdjKind('adicional')}
                                              className={`py-1 rounded text-[10px] font-bold cursor-pointer ${
                                                ctrAdjKind === 'adicional'
                                                  ? 'bg-emerald-600 text-white'
                                                  : 'text-slate-600'
                                              }`}
                                            >
                                              + Adicional
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setCtrAdjKind('deductiva')}
                                              className={`py-1 rounded text-[10px] font-bold cursor-pointer ${
                                                ctrAdjKind === 'deductiva'
                                                  ? 'bg-rose-600 text-white'
                                                  : 'text-slate-600'
                                              }`}
                                            >
                                              − Deductiva
                                            </button>
                                          </div>
                                        </div>
                                        <div>
                                          <label className="block text-[10px] font-bold text-sky-900 mb-1">
                                            Fecha
                                          </label>
                                          <input
                                            type="date"
                                            value={ctrAdjDate}
                                            onChange={(e) => setCtrAdjDate(e.target.value)}
                                            className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-sky-300 rounded-lg"
                                          />
                                        </div>
                                        <div className="sm:col-span-2">
                                          <label className="block text-[10px] font-bold text-sky-900 mb-1">
                                            Concepto / Trabajo Extra o Deductiva *
                                          </label>
                                          <input
                                            type="text"
                                            value={ctrAdjConcept}
                                            onChange={(e) => setCtrAdjConcept(e.target.value)}
                                            placeholder="Ej. Muro adicional en patio / Partida cancelada"
                                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-sky-300 rounded-lg"
                                          />
                                        </div>
                                        <div className="min-w-0">
                                          <label className="block text-[10px] font-bold text-sky-900 mb-1">
                                            Importe ($) *
                                          </label>
                                          <CurrencyInput
                                            min={0.01}
                                            value={ctrAdjAmount}
                                            onChange={(v) => setCtrAdjAmount(v)}
                                            placeholder="0.00"
                                            maxTextSize="xs"
                                            className="w-full px-2 py-1.5 font-bold bg-white border border-sky-300 rounded-lg"
                                          />
                                        </div>
                                        <div className="flex gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => handleAddContractAdjustment(pc.id)}
                                            className="flex-1 px-3 py-1.5 bg-[#08264A] hover:bg-black text-white text-xs font-bold rounded-lg cursor-pointer"
                                          >
                                            Guardar
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setAddingAdjContractId(null)}
                                            className="px-2.5 py-1.5 bg-white border border-slate-300 text-slate-600 text-xs font-bold rounded-lg cursor-pointer"
                                          >
                                            Cerrar
                                          </button>
                                        </div>
                                      </div>
                                    </td>
                                  </tr>
                                )}

                                {/* Existing Addenda Rows under this Contract */}
                                {thisContractAdjs.map((cadj) => {
                                  const adjAct = cadj.isActive !== false;
                                  return (
                                    <tr
                                      key={cadj.id}
                                      className={`bg-slate-50/70 text-[11px] ${!adjAct ? 'opacity-50' : ''}`}
                                    >
                                      <td className="py-1.5 px-3 pl-7 text-slate-500 font-mono whitespace-nowrap">
                                        ↳ {cadj.date}
                                      </td>
                                      <td className="py-1.5 px-3 whitespace-nowrap">
                                        {cadj.kind === 'adicional' ? (
                                          <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                            + Adicional
                                          </span>
                                        ) : (
                                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[10px]">
                                            − Deductiva
                                          </span>
                                        )}
                                      </td>
                                      <td className="py-1.5 px-3 text-slate-800 font-semibold">
                                        <span className={!adjAct ? 'line-through' : ''}>{cadj.concept}</span>
                                      </td>
                                      <td
                                        className={`py-1.5 px-3 text-right font-mono tabular-nums font-bold ${
                                          cadj.kind === 'adicional' ? 'text-emerald-700' : 'text-rose-700'
                                        }`}
                                      >
                                        {cadj.kind === 'adicional' ? '+' : '-'}${fmt(cadj.amount)}
                                      </td>
                                      <td className="py-1.5 px-3 text-center text-slate-400">—</td>
                                      <td className="py-1.5 px-3 text-slate-500">{cadj.notes || '—'}</td>
                                      <td className="py-1.5 px-3 text-center whitespace-nowrap">
                                        <div className="inline-flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() => toggleContractAdjustmentActive(cadj.id)}
                                            className="p-1 text-slate-400 hover:text-amber-700 rounded cursor-pointer"
                                            title={adjAct ? 'Desactivar' : 'Reactivar'}
                                          >
                                            <Power className="w-3 h-3" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setDeleteModal({
                                                title: '¿Eliminar ajuste de contrato?',
                                                description: `Se eliminará "${cadj.concept}" (${cadj.kind === 'adicional' ? '+' : '-'}$${fmt(cadj.amount)}) de Supabase.`,
                                                onConfirm: () => {
                                                  deleteContractAdjustment(cadj.id);
                                                  setDeleteModal(null);
                                                },
                                              })
                                            }
                                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                                            title="Eliminar ajuste"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SUBTAB 5: PRÉSTAMOS Y TARJETAS (DIRECTOS + COMPARTIDOS USADOS EN ESTA OBRA) */}
          {detailTab === 'prestamos' && (
            <div className="p-4 space-y-3">
              <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Incluye tanto <strong>préstamos/tarjetas directos de esta obra</strong> como <strong>préstamos generales o tarjetas de crédito compartidas</strong> con los que se pagaron egresos de este proyecto.
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-black text-[#08264A]">
                    Deuda obra: ${fmt(deudaPrestamos)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleExportLoansOnly('excel')}
                    className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold rounded-lg cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportLoansOnly('pdf')}
                    className="inline-flex items-center gap-1 px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-[11px] font-bold rounded-lg cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#08264A] text-white">
                        <th className="py-3 px-3 text-left font-bold">Fecha / Origen</th>
                        <th className="py-3 px-3 text-left font-bold">Concepto / Banco / Tarjeta</th>
                        <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Usado en esta Obra</th>
                        <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Abonado (Obra)</th>
                        <th className="py-3 px-3 text-right font-black bg-[#061830] text-amber-300 whitespace-nowrap">
                          Saldo que Debe Obra
                        </th>
                        <th className="py-3 px-3 text-center font-bold">Estatus</th>
                        <th className="py-3 px-3 text-center font-bold">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredDossierLoanRows.map((row) => {
                        const loan = row.loan;
                        const isAct = loan.isActive !== false;
                        const canModLoan =
                          !isReadOnlyUser &&
                          row.isDirectProjectLoan &&
                          (isAdmin || (loan.status !== 'activo' && loan.status !== 'liquidado'));
                        return (
                          <tr
                            key={`${loan.id}-${row.isDirectProjectLoan ? 'dir' : 'shr'}`}
                            className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50/90 opacity-60'}
                          >
                            <td className="py-3 px-3 whitespace-nowrap">
                              <div className="font-mono text-slate-600">{loan.date}</div>
                              <span
                                className={`inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                  row.isDirectProjectLoan
                                    ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                    : 'bg-purple-50 text-purple-800 border border-purple-200'
                                }`}
                              >
                                {row.isDirectProjectLoan
                                  ? 'Directo en Obra'
                                  : `Compartido (${row.expenseCount} mov.)`}
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              <div className={`font-bold text-slate-900 ${!isAct ? 'line-through' : ''}`}>
                                {loan.title}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {loan.institution}
                                {loan.cardLast4 ? ` · Tarjeta *${loan.cardLast4}` : ''}
                                {!row.isDirectProjectLoan && (
                                  <span className="ml-1 text-slate-400">
                                    · Total préstamo: ${fmt(loan.originalAmount)}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900">
                              ${fmt(row.usedInProject)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-emerald-700 font-semibold">
                              ${fmt(row.allocatedPaid)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-black text-[#08264A] bg-slate-50/70">
                              ${fmt(row.remainingForProject)}
                            </td>
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                                {loan.status.replace('_', ' ')}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                {isAdmin && row.isDirectProjectLoan && loan.status === 'pendiente_autorizacion' && isAct && (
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
                                {!isReadOnlyUser && loan.status === 'activo' && row.remainingForProject > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReturnToProjectId(proj.id);
                                      setActiveModule('cdo_prestamos');
                                    }}
                                    className="px-2 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 text-[10px] font-bold rounded-lg cursor-pointer"
                                    title="Ir a Préstamos y Tarjetas para registrar un abono"
                                  >
                                    Abonar
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDetailModal({
                                      title: 'Ficha de Préstamo / Tarjeta en Proyecto',
                                      subtitle: loan.title,
                                      filename: `CDO_Prestamo_${loan.id}`,
                                      isActive: isAct,
                                      extraBadge: row.isDirectProjectLoan ? 'DIRECTO' : 'COMPARTIDO',
                                      fields: [
                                        { label: 'Proyecto', value: proj.name },
                                        { label: 'Empresa', value: loan.companyName },
                                        { label: 'Banco / Acreedor', value: loan.institution },
                                        { label: 'Fecha', value: loan.date },
                                        { label: 'Vencimiento', value: loan.dueDate || '—' },
                                        { label: 'Usado en esta Obra', value: `$${fmt(row.usedInProject)}`, highlight: true },
                                        { label: 'Abonado atribuible', value: `$${fmt(row.allocatedPaid)}` },
                                        {
                                          label: 'Saldo que Debe esta Obra',
                                          value: `$${fmt(row.remainingForProject)}`,
                                          highlight: true,
                                        },
                                        { label: 'Saldo Global del Préstamo/Tarjeta', value: `$${fmt(loan.remainingAmount)}` },
                                      ],
                                      notes: loan.notes,
                                      onEdit: canModLoan ? () => jumpEditLoan(loan.id, proj.id) : undefined,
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
                                      onClick={() => jumpEditLoan(loan.id, proj.id)}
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
                      {filteredDossierLoanRows.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-400">
                            Sin préstamos ni tarjetas vinculados a este proyecto. Al registrar un egreso de esta obra con tarjeta de crédito o financiado con un préstamo, aparecerá automáticamente aquí.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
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

        {previewReceipt && (
          <ReceiptPreviewModal
            receiptUrl={previewReceipt.url}
            receiptName={previewReceipt.name}
            title={previewReceipt.title}
            onClose={() => setPreviewReceipt(null)}
          />
        )}

        {showExcelImportModal && (
          <ProjectExcelImportModal
            project={proj}
            onClose={() => setShowExcelImportModal(false)}
          />
        )}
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
            <FolderKanban className="w-6 h-6 text-[#0166FE]" />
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

          {!isReadOnlyUser && (
            <button
              type="button"
              onClick={() => setShowNewForm(!showNewForm)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5 text-amber-400" />
              <span>Nuevo Proyecto</span>
            </button>
          )}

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

      {/* Optional Inline Quick Create Project Form (2-row spacious grid so $ amounts never overlap) */}
      {showNewForm && !isReadOnlyUser && (
        <form
          onSubmit={handleCreateProject}
          className="bg-white border border-amber-300 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-end">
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
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Cliente {activeCompanyObj ? `(${activeCompanyObj.shortName || activeCompanyObj.name})` : ''}
              </label>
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

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Empresa {activeCompanyObj ? '(Fija)' : '(Opcional)'}
              </label>
              {activeCompanyObj ? (
                <div className="w-full px-3 py-2 text-xs font-bold bg-slate-100 border border-slate-300 text-slate-800 rounded-xl flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                  <span className="truncate">{activeCompanyObj.name}</span>
                </div>
              ) : (
                <select
                  value={newProjCompanyId}
                  onChange={(e) => setNewProjCompanyId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl cursor-pointer"
                >
                  <option value="">-- Multi-empresa --</option>
                  {activeCompanies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-end pt-3 border-t border-slate-100">
            {!isExpensesOnlyUser && (
              <div className="min-w-0">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Valor Venta Cliente ($)
                </label>
                <CurrencyInput
                  min={0}
                  value={newProjContractValue}
                  onChange={(v) => setNewProjContractValue(v)}
                  placeholder="0.00 (Opcional)"
                  maxTextSize="sm"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
                />
              </div>
            )}

            <div className="min-w-0">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Presupuesto Costo ($)
              </label>
              <CurrencyInput
                min={0}
                value={newProjCostBudget}
                onChange={(v) => setNewProjCostBudget(v)}
                placeholder="0.00 (Opcional)"
                maxTextSize="sm"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
              />
            </div>

            {!isExpensesOnlyUser && (
              <div className="min-w-0">
                <label className="block text-xs font-bold text-emerald-700 mb-1">
                  Honorario Pronosticado ($)
                </label>
                <CurrencyInput
                  min={0}
                  value={newProjForecastFee}
                  onChange={(v) => setNewProjForecastFee(v)}
                  placeholder="0.00 (Opcional)"
                  maxTextSize="sm"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
                />
              </div>
            )}

            <div className="flex items-end">
              <button
                type="submit"
                className="w-full px-4 py-2.5 bg-[#08264A] hover:bg-black text-white text-xs font-black rounded-xl cursor-pointer transition-colors"
              >
                + Crear Proyecto
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowNewCatBudgets(!showNewCatBudgets)}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#08264A] hover:underline cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-amber-600" />
              <span>
                {showNewCatBudgets
                  ? 'Ocultar presupuesto por rubro'
                  : 'Definir presupuesto por rubro desde el inicio (opcional)'}
              </span>
            </button>
            {showNewCatBudgets && (
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {ALL_EXPENSE_CATEGORIES.map((cat) => (
                  <div key={cat} className="min-w-0">
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5 truncate">
                      {EXPENSE_CATEGORY_LABELS[cat]}
                    </label>
                    <CurrencyInput
                      min={0}
                      value={newProjCatBudgets[cat] ?? ''}
                      onChange={(v) =>
                        setNewProjCatBudgets((prev) => ({ ...prev, [cat]: v }))
                      }
                      placeholder="0.00"
                      maxTextSize="xs"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-[#0166FE]"
                    />
                  </div>
                ))}
              </div>
            )}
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
            placeholder="Buscar proyecto por nombre, cliente o Empresa..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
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
                  ? 'bg-[#08264A] text-[#00ABD0]'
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
                        className={`text-sm font-black text-slate-900 group-hover:text-[#08264A] truncate ${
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
                  <div className="w-9 h-9 rounded-xl bg-[#08264A] text-[#00ABD0] flex items-center justify-center shrink-0">
                    <FolderOpen className="w-4 h-4" />
                  </div>
                </div>

                {isExpensesOnlyUser ? (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-100">
                      <div className="text-[10px] font-bold text-rose-800 uppercase">Egresos Obra</div>
                      <div className="text-xs font-black font-mono tabular-nums text-rose-700 mt-0.5">
                        ${fmt(item.totalEgresos)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold text-slate-600 uppercase">Presupuesto Costo</div>
                      <div className="text-xs font-black font-mono tabular-nums text-slate-900 mt-0.5">
                        ${fmt(item.estimatedCostBudget)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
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
                          item.flujoNeto >= 0 ? 'text-[#08264A]' : 'text-rose-700'
                        }`}
                      >
                        {item.flujoNeto >= 0 ? '+' : '-'}${fmt(Math.abs(item.flujoNeto))}
                      </span>
                    </div>

                    {item.porCobrarCliente > 0 && (
                      <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-[11px]">
                        <span className="font-bold text-emerald-900">Por cobrar al cliente</span>
                        <span className="font-black font-mono text-emerald-900">
                          ${fmt(item.porCobrarCliente)}
                        </span>
                      </div>
                    )}
                  </>
                )}

                {item.porPagarContratistas > 0 && (
                  <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200/80 text-[11px]">
                    <span className="font-bold text-amber-900">Por pagar contratistas</span>
                    <span className="font-black font-mono text-amber-900">
                      ${fmt(item.porPagarContratistas)}
                    </span>
                  </div>
                )}

                {item.deudaPrestamos > 0 && (
                  <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-[11px]">
                    <span className="font-bold text-slate-700">Préstamos pendientes</span>
                    <span className="font-black font-mono text-slate-900">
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
                  {!isReadOnlyUser && (
                    <>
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
                    </>
                  )}
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#08264A] text-[#00ABD0] text-[11px] font-bold rounded-lg ml-1">
                    Abrir Expediente →
                  </span>
                </div>
              </div>
            </div>
          );
        })}

        {filteredDirectory.length === 0 && (
          <div className="col-span-full bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
            <FolderKanban className="w-8 h-8 text-slate-300 mx-auto" />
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
