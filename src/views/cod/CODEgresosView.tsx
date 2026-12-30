import React, { useEffect, useMemo, useState } from 'react';
import {
  useCOD,
  CODExpense,
  ExpenseKind,
  ExpenseCategory,
  EXPENSE_CATEGORY_LABELS,
  ExpenseApprovalStatus,
  getDisplayTrackingFolio,
  computeExpenseNetAfterRetention,
} from '../../context/CODContext';
import {
  AdvancedFilterBar,
  AdvancedFilterState,
  INITIAL_ADVANCED_FILTER,
  matchesAdvancedFilter,
} from '../../components/AdvancedFilterBar';
import {
  exportTableToExcel,
  exportTableToPDF,
  getCompanyReportBranding,
} from '../../lib/exportUtils';
import { RecordDetailModal } from '../../components/RecordDetailModal';
import { ConfirmActionModal } from '../../components/ConfirmActionModal';
import {
  ReceiptAttachmentInput,
  ReceiptPreviewModal,
} from '../../components/ReceiptAttachmentControl';
import { CurrencyInput } from '../../components/CurrencyInput';
import {
  PlusCircle,
  MessageSquare,
  CheckCircle2,
  Trash2,
  Building2,
  Landmark,
  FolderKanban,
  Receipt,
  Sparkles,
  Plus,
  Edit3,
  X,
  HandCoins,
  CreditCard,
  Users,
  Clock,
  XCircle,
  ShieldCheck,
  Bell,
  Eye,
  Power,
  FileSpreadsheet,
  FileText,
  Lock,
  Briefcase,
  Tag,
  ArrowLeft,
  Paperclip,
  Copy,
  Check,
  AlertTriangle,
} from 'lucide-react';

const fmt = (n: number) =>
  n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function extractAmountFromWhatsAppText(raw: string): number | null {
  // 1) Prioritize explicit currency patterns like "$18,560.50", "MXN 14,500", "Total: 12,300"
  const currencyPatterns = [
    /\$\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/g,
    /(?:total|monto|importe|pago|pagado|mxn|pesos)\s*[:=]?\s*\$?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/gi,
  ];
  for (const regex of currencyPatterns) {
    const matches: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = regex.exec(raw)) !== null) {
      const val = parseFloat(m[1].replace(/,/g, ''));
      if (Number.isFinite(val) && val > 0) matches.push(val);
    }
    if (matches.length > 0) {
      return matches[matches.length - 1];
    }
  }
  // 2) Fallback: pick the largest valid monetary number (ignores small counts like "40 bultos")
  const allNums = [...raw.matchAll(/\b(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\b/g)]
    .map((m) => parseFloat(m[1].replace(/,/g, '')))
    .filter((v) => Number.isFinite(v) && v > 0);
  if (allNums.length === 0) return null;
  return Math.max(...allNums);
}

function extractFolioFromWhatsAppText(raw: string): string | null {
  const m = raw.match(
    /(?:factura|fact\.?|folio|nota|remisi[oó]n|ticket|ref(?:erencia)?|spei|recibo)\s*(?:no\.?|n[uú]m\.?|#|:|-)?\s*([A-Za-z0-9][A-Za-z0-9\-/]{1,24})/i
  );
  if (!m) return null;
  const candidate = m[1].trim();
  // Avoid accidentally capturing currency labels or plain words
  if (/^(mxn|pesos|iva|total|obra|pago)$/i.test(candidate)) return null;
  return candidate;
}

const EXPENSE_KIND_LABELS: Record<ExpenseKind, string> = {
  gasto: 'Gasto Operativo',
  prestamo: 'Préstamo',
  credito_bancario: 'Crédito / Tarjeta',
  abono_prestamo: 'Abono a Préstamo',
  retiro_honorarios: 'Retiro de Honorarios / Utilidad',
};

export const CODEgresosView: React.FC = () => {
  const {
    currentUser,
    visibleCompanies,
    isReadOnlyUser,
    clients,
    contractors,
    costCenters,
    visibleCostCenters,
    canAccessProject,
    hasRestrictedProjects,
    projectContracts,
    projectAdjustments,
    accounts,
    concepts,
    expenses,
    loansCredits,
    selectedCompanyFilter,
    pendingAction,
    setPendingAction,
    clearPendingAction,
    returnToProjectId,
    setReturnToProjectId,
    setSelectedProjectId,
    setActiveModule,
    addExpense,
    updateExpense,
    toggleExpenseActive,
    deleteExpense,
    approveExpense,
    rejectExpense,
    addClient,
    addContractor,
    addCostCenter,
    addAccount,
    addConcept,
    deleteConcept,
  } = useCOD();

  const isAdmin = currentUser?.role === 'admin';
  const isAutoApprovedUser = isAdmin || Boolean(currentUser?.autoApproveExpenses);
  const isSupervisorMode = Boolean(!isAdmin && currentUser?.onlyExpensesView);
  const companies = visibleCompanies;

  const [quickConceptScope, setQuickConceptScope] = useState<'company' | 'universal'>('company');

  const activeLoansForPayment = useMemo(
    () =>
      loansCredits.filter(
        (l) =>
          l.isActive !== false &&
          l.status === 'activo' &&
          l.remainingAmount > 0 &&
          (selectedCompanyFilter === 'ALL' ||
            l.companyId === selectedCompanyFilter ||
            Boolean(l.isUniversal))
      ),
    [loansCredits, selectedCompanyFilter]
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [captureMode, setCaptureMode] = useState<'Manual' | 'WhatsApp OCR'>('Manual');
  const [expenseKind, setExpenseKind] = useState<ExpenseKind>('gasto');
  const [concept, setConcept] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [projectId, setProjectId] = useState('');
  const [clientId, setClientId] = useState('');
  const [category, setCategory] = useState<ExpenseCategory | ''>('');
  const [contractorId, setContractorId] = useState('');
  const [companyId, setCompanyId] = useState(() => {
    if (selectedCompanyFilter !== 'ALL' && companies.some((c) => c.id === selectedCompanyFilter && c.isActive !== false)) {
      return selectedCompanyFilter;
    }
    return companies.find((c) => c.isActive !== false)?.id || '';
  });
  const [accountId, setAccountId] = useState(() => {
    const initCo =
      selectedCompanyFilter !== 'ALL' && companies.some((c) => c.id === selectedCompanyFilter && c.isActive !== false)
        ? selectedCompanyFilter
        : companies.find((c) => c.isActive !== false)?.id || '';
    return accounts.find((a) => a.isActive !== false && a.companyId === initCo)?.id || '';
  });
  const [paymentSourceMode, setPaymentSourceMode] = useState<'account' | 'credit_card'>('account');
  const [fundedByLoanId, setFundedByLoanId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [amountInputType, setAmountInputType] = useState<'sin_iva' | 'con_iva' | 'exento'>('sin_iva');
  const [invoiceFolio, setInvoiceFolio] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [receiptName, setReceiptName] = useState('');

  // Per-movement Contractor Retention (Option 1: Gross - Retention = Net Bank Payment)
  const [linkedContractId, setLinkedContractId] = useState('');
  const [retentionMode, setRetentionMode] = useState<'pct' | 'amount'>('pct');
  const [retentionPctInput, setRetentionPctInput] = useState('0');
  const [retentionAmountInput, setRetentionAmountInput] = useState('0');
  const [retentionOverridden, setRetentionOverridden] = useState(false);
  const [retentionTouched, setRetentionTouched] = useState(false);

  // Conditional loan / credit fields
  const [loanInstitution, setLoanInstitution] = useState('');
  const [cardLast4, setCardLast4] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [linkedLoanId, setLinkedLoanId] = useState('');

  const [whatsappRawText, setWhatsappRawText] = useState('');
  const [whatsappDetectedNote, setWhatsappDetectedNote] = useState<string | null>(null);

  // Quick-add inline drawers
  const [quickAdd, setQuickAdd] = useState<
    'client' | 'contractor' | 'project' | 'account' | 'concept' | null
  >(null);
  const [quickText, setQuickText] = useState('');
  const [quickInitialBal, setQuickInitialBal] = useState('0');

  // Advanced Filters
  const [filter, setFilter] = useState<AdvancedFilterState>(INITIAL_ADVANCED_FILTER);
  const [statusFilter, setStatusFilter] = useState<'ALL' | ExpenseApprovalStatus>('ALL');
  const [kindFilter, setKindFilter] = useState<'ALL' | ExpenseKind | 'pagos_tarjeta'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'UNASSIGNED' | ExpenseCategory>('ALL');
  const [contractorFilter, setContractorFilter] = useState<'ALL' | 'NONE' | string>('ALL');
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'active' | 'inactive'>('ALL');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'pending'; text: string; folio?: string } | null>(null);
  const [copiedFolio, setCopiedFolio] = useState<string | null>(null);
  const [viewingExpense, setViewingExpense] = useState<CODExpense | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<{
    url: string;
    name?: string;
    title: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CODExpense | null>(null);

  const handleCopyFolio = (folio: string) => {
    try {
      void navigator.clipboard?.writeText(folio);
    } catch {
      // ignore
    }
    setCopiedFolio(folio);
    window.setTimeout(() => {
      setCopiedFolio((prev) => (prev === folio ? null : prev));
    }, 2000);
  };

  const returnProject = useMemo(
    () => (returnToProjectId ? costCenters.find((p) => p.id === returnToProjectId) || null : null),
    [returnToProjectId, costCenters]
  );

  const handleReturnToProject = () => {
    if (!returnToProjectId) return;
    setSelectedProjectId(returnToProjectId);
    setReturnToProjectId(null);
    setActiveModule('cdo_proyectos');
  };

  const isCompanyLocked = !editingId && selectedCompanyFilter !== 'ALL';
  const lockedCompanyObj = useMemo(
    () => (isCompanyLocked ? companies.find((c) => c.id === selectedCompanyFilter) || null : null),
    [isCompanyLocked, companies, selectedCompanyFilter]
  );

  const selectableCompanies = useMemo(
    () => companies.filter((c) => c.isActive !== false || c.id === companyId),
    [companies, companyId]
  );
  // Strict Empresa isolation: only show accounts belonging to the selected Empresa
  const selectableAccounts = useMemo(
    () =>
      accounts.filter((a) => {
        if (a.companyId === companyId) {
          return a.isActive !== false || (Boolean(editingId) && a.id === accountId);
        }
        return Boolean(editingId) && a.id === accountId;
      }),
    [accounts, companyId, accountId, editingId]
  );
  const effectiveFilterCompanyId =
    companyId || (selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : '');

  const selectableCreditCards = useMemo(
    () =>
      loansCredits.filter(
        (l) =>
          l.isActive !== false &&
          l.kind === 'credito_bancario' &&
          (l.status === 'activo' || l.status === 'liquidado' || l.id === fundedByLoanId) &&
          (!effectiveFilterCompanyId ||
            l.companyId === effectiveFilterCompanyId ||
            Boolean(l.isUniversal) ||
            l.id === fundedByLoanId)
      ),
    [loansCredits, effectiveFilterCompanyId, fundedByLoanId]
  );
  const selectableLoansForFunding = useMemo(
    () =>
      loansCredits.filter(
        (l) =>
          l.isActive !== false &&
          (l.status === 'activo' || l.status === 'liquidado' || l.id === fundedByLoanId) &&
          (!effectiveFilterCompanyId ||
            l.companyId === effectiveFilterCompanyId ||
            Boolean(l.isUniversal) ||
            l.id === fundedByLoanId)
      ),
    [loansCredits, effectiveFilterCompanyId, fundedByLoanId]
  );
  const selectableClients = useMemo(
    () =>
      clients.filter((c) => {
        if (Boolean(editingId) && c.id === clientId) return true;
        if (c.isActive === false) return false;
        if (effectiveFilterCompanyId) {
          return c.companyId === effectiveFilterCompanyId;
        }
        return true;
      }),
    [clients, clientId, effectiveFilterCompanyId, editingId]
  );
  const selectableContractors = useMemo(
    () => contractors.filter((c) => c.isActive !== false || c.id === contractorId),
    [contractors, contractorId]
  );
  const expenseConcepts = useMemo(
    () =>
      concepts.filter(
        (c) =>
          c.kind === 'egreso' &&
          c.isActive !== false &&
          (!c.companyId || !companyId || c.companyId === companyId)
      ),
    [concepts, companyId]
  );

  const selectableProjects = useMemo(
    () =>
      visibleCostCenters.filter((p) => {
        if (Boolean(editingId) && p.id === projectId) return true;
        if (p.isActive === false) return false;
        // Always scope projects to active Empresa
        if (effectiveFilterCompanyId && p.companyId && p.companyId !== effectiveFilterCompanyId) {
          return false;
        }
        return true;
      }),
    [visibleCostCenters, projectId, effectiveFilterCompanyId, editingId]
  );

  // Scoped arrays for the centralized search bar (strictly isolated per Empresa when selected)
  const filterBarClients = useMemo(
    () =>
      selectedCompanyFilter === 'ALL'
        ? clients
        : clients.filter((c) => c.companyId === selectedCompanyFilter),
    [clients, selectedCompanyFilter]
  );
  const filterBarProjects = useMemo(
    () =>
      selectedCompanyFilter === 'ALL'
        ? visibleCostCenters
        : visibleCostCenters.filter((p) => !p.companyId || p.companyId === selectedCompanyFilter),
    [visibleCostCenters, selectedCompanyFilter]
  );

  const editingExpense = useMemo(
    () => (editingId ? expenses.find((e) => e.id === editingId) || null : null),
    [editingId, expenses]
  );
  const isResubmittingRejected = Boolean(
    !isAdmin && editingExpense && editingExpense.approvalStatus === 'rechazado'
  );

  // Sync form company with global top S.A. filter when not editing
  useEffect(() => {
    if (editingId) return;
    if (
      selectedCompanyFilter !== 'ALL' &&
      companies.some((c) => c.id === selectedCompanyFilter && c.isActive !== false)
    ) {
      setCompanyId(selectedCompanyFilter);
    }
  }, [selectedCompanyFilter, companies, editingId]);

  useEffect(() => {
    const active = companies.filter((c) => c.isActive !== false);
    const exists = companies.some((c) => c.id === companyId);
    if (!companyId || !exists || (!editingId && !active.some((c) => c.id === companyId))) {
      const preferred =
        selectedCompanyFilter !== 'ALL' && active.some((c) => c.id === selectedCompanyFilter)
          ? selectedCompanyFilter
          : active[0]?.id || '';
      setCompanyId(preferred);
    }
  }, [companyId, companies, editingId, selectedCompanyFilter]);

  useEffect(() => {
    if (paymentSourceMode === 'credit_card' && expenseKind === 'gasto') return;
    const companyActiveAccounts = accounts.filter(
      (a) => a.isActive !== false && a.companyId === companyId
    );
    if (editingId) {
      if (accountId && !accounts.some((a) => a.id === accountId)) {
        setAccountId(companyActiveAccounts[0]?.id || '');
      }
      return;
    }
    if (!accountId || !companyActiveAccounts.some((a) => a.id === accountId)) {
      setAccountId(companyActiveAccounts[0]?.id || '');
    }
  }, [accountId, accounts, companyId, editingId, paymentSourceMode, expenseKind]);

  useEffect(() => {
    if (projectId && !selectableProjects.some((p) => p.id === projectId)) {
      setProjectId('');
    }
    if (hasRestrictedProjects && !projectId && selectableProjects.length > 0) {
      setProjectId(selectableProjects[0].id);
    }
  }, [projectId, hasRestrictedProjects, selectableProjects]);

  useEffect(() => {
    if (clientId && !selectableClients.some((c) => c.id === clientId)) {
      setClientId('');
    }
  }, [clientId, selectableClients]);

  // Clear stale search filter client/project when switching top Empresa
  useEffect(() => {
    if (selectedCompanyFilter === 'ALL') return;
    setFilter((prev) => {
      const nextClientId =
        prev.clientId && !filterBarClients.some((c) => c.id === prev.clientId) ? '' : prev.clientId;
      const nextProjectId =
        prev.projectId &&
        prev.projectId !== '__NONE__' &&
        !filterBarProjects.some((p) => p.id === prev.projectId)
          ? ''
          : prev.projectId;
      if (nextClientId === prev.clientId && nextProjectId === prev.projectId) return prev;
      return { ...prev, clientId: nextClientId, projectId: nextProjectId };
    });
  }, [selectedCompanyFilter, filterBarClients, filterBarProjects]);

  useEffect(() => {
    if (contractorId && !contractors.some((c) => c.id === contractorId)) {
      setContractorId('');
    }
  }, [contractorId, contractors]);

  const matchingContracts = useMemo(() => {
    if (!projectId || !contractorId || expenseKind !== 'gasto') return [];
    return projectContracts.filter(
      (pc) =>
        pc.projectId === projectId &&
        pc.contractorId === contractorId &&
        pc.isActive !== false
    );
  }, [projectContracts, projectId, contractorId, expenseKind]);

  const selectedContract = useMemo(() => {
    if (matchingContracts.length === 0) return null;
    if (linkedContractId) {
      const exact = matchingContracts.find((c) => c.id === linkedContractId);
      if (exact) return exact;
    }
    return (
      matchingContracts.find((c) => (c.retentionPct || 0) > 0 && !c.retentionReleased) ||
      matchingContracts[0]
    );
  }, [matchingContracts, linkedContractId]);

  // Auto-prefill contract retention % ONLY when user has not manually modified or zeroed retention
  useEffect(() => {
    if (editingId || retentionTouched) return;
    if (expenseKind !== 'gasto' || !contractorId) {
      setLinkedContractId('');
      setRetentionMode('pct');
      setRetentionPctInput('0');
      setRetentionAmountInput('0');
      setRetentionOverridden(false);
      return;
    }
    if (selectedContract) {
      setLinkedContractId(selectedContract.id);
      const suggestedPct = selectedContract.retentionReleased
        ? 0
        : selectedContract.retentionPct || 0;
      setRetentionMode('pct');
      setRetentionPctInput(String(suggestedPct));
      setRetentionOverridden(false);
    } else {
      setLinkedContractId('');
      setRetentionMode('pct');
      setRetentionPctInput('0');
      setRetentionAmountInput('0');
      setRetentionOverridden(false);
    }
  }, [editingId, retentionTouched, expenseKind, contractorId, selectedContract]);

  const parsedAmount = useMemo(() => {
    const val = parseFloat(amountInput);
    return Number.isFinite(val) && val > 0 ? val : 0;
  }, [amountInput]);

  const { grossSubtotal, grossIva, grossTotal } = useMemo(() => {
    const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
    if (amountInputType === 'exento') {
      const exactAmt = r2(parsedAmount);
      return { grossSubtotal: exactAmt, grossIva: 0, grossTotal: exactAmt };
    }
    if (amountInputType === 'con_iva') {
      const exactTot = r2(parsedAmount);
      const calcSub = r2(exactTot / 1.16);
      const calcIva = r2(exactTot - calcSub);
      return { grossSubtotal: calcSub, grossIva: calcIva, grossTotal: exactTot };
    }
    const calcSub = r2(parsedAmount);
    const calcIva = r2(calcSub * 0.16);
    const calcTot = r2(calcSub + calcIva);
    return { grossSubtotal: calcSub, grossIva: calcIva, grossTotal: calcTot };
  }, [parsedAmount, amountInputType]);

  const retentionBase = useMemo(
    () => (selectedContract?.includesIva === false ? grossSubtotal : grossTotal),
    [selectedContract, grossSubtotal, grossTotal]
  );

  const retentionEnabledForForm = expenseKind === 'gasto' && Boolean(contractorId);

  const effectiveRetentionAmount = useMemo(() => {
    if (!retentionEnabledForForm || grossTotal <= 0) return 0;
    const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
    if (retentionMode === 'amount') {
      const parsed = parseFloat(retentionAmountInput);
      const clean = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
      return r2(Math.min(grossTotal, clean));
    }
    const parsedPct = parseFloat(retentionPctInput);
    const cleanPct = Number.isFinite(parsedPct) && parsedPct > 0 ? Math.min(100, parsedPct) : 0;
    return r2(Math.min(grossTotal, (retentionBase * cleanPct) / 100));
  }, [
    retentionEnabledForForm,
    grossTotal,
    retentionMode,
    retentionAmountInput,
    retentionPctInput,
    retentionBase,
  ]);

  const effectiveRetentionPct = useMemo(() => {
    if (!retentionEnabledForForm) return 0;
    const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
    if (retentionMode === 'pct') {
      const parsedPct = parseFloat(retentionPctInput);
      return Number.isFinite(parsedPct) && parsedPct > 0 ? r2(Math.min(100, parsedPct)) : 0;
    }
    if (retentionBase <= 0 || effectiveRetentionAmount <= 0) return 0;
    return r2(Math.min(100, (effectiveRetentionAmount / retentionBase) * 100));
  }, [retentionEnabledForForm, retentionMode, retentionPctInput, retentionBase, effectiveRetentionAmount]);

  const { subtotal, iva, total } = useMemo(() => {
    const res = computeExpenseNetAfterRetention(
      grossSubtotal,
      amountInputType === 'con_iva' || amountInputType === 'exento' ? grossTotal : undefined,
      amountInputType === 'exento',
      effectiveRetentionAmount
    );
    return { subtotal: res.subtotal, iva: res.iva, total: res.total };
  }, [grossSubtotal, grossTotal, amountInputType, effectiveRetentionAmount]);

  // Live preventive budget check per Project + Category (Punto 1)
  const categoryBudgetCheck = useMemo(() => {
    if (!projectId || !category) return null;
    const proj = costCenters.find((p) => p.id === projectId);
    if (!proj) return null;
    const baseBudget = proj.categoryBudgets?.[category] || 0;
    const catAdjs = projectAdjustments.filter(
      (a) =>
        a.projectId === projectId &&
        a.scope === 'costo_obra' &&
        a.category === category &&
        a.isActive !== false
    );
    const adic = catAdjs.filter((a) => a.kind === 'adicional').reduce((s, a) => s + a.amount, 0);
    const ded = catAdjs.filter((a) => a.kind === 'deductiva').reduce((s, a) => s + a.amount, 0);
    const effectiveBudget = Math.max(0, baseBudget + adic - ded);
    if (effectiveBudget <= 0) return null;

    const spentSoFar = expenses
      .filter(
        (e) =>
          e.id !== editingId &&
          e.projectId === projectId &&
          e.category === category &&
          e.isActive !== false &&
          e.approvalStatus === 'autorizado'
      )
      .reduce((s, e) => s + e.total + (e.retentionAmount || 0), 0);

    const projected = spentSoFar + grossTotal;
    const remainingAfter = effectiveBudget - projected;
    const pctAfter = (projected / effectiveBudget) * 100;
    const status: 'ok' | 'warning' | 'exceeded' =
      projected > effectiveBudget ? 'exceeded' : pctAfter >= 80 ? 'warning' : 'ok';

    return {
      projectName: proj.name,
      categoryLabel: EXPENSE_CATEGORY_LABELS[category],
      effectiveBudget,
      spentSoFar,
      projected,
      remainingAfter,
      pctAfter,
      status,
    };
  }, [projectId, category, costCenters, projectAdjustments, expenses, editingId, grossTotal]);

  const handleCompanyChange = (newCompanyId: string) => {
    setCompanyId(newCompanyId);
    const matchingAccount = accounts.find(
      (a) => a.companyId === newCompanyId && a.isActive !== false
    );
    setAccountId(matchingAccount?.id || '');
  };

  const handleProjectChange = (newProjId: string) => {
    setProjectId(newProjId);
    if (!editingId) {
      setLinkedContractId('');
      setRetentionTouched(false);
    }
    const proj = costCenters.find((p) => p.id === newProjId);
    if (proj?.clientId) setClientId(proj.clientId);
    if (proj?.companyId && !isCompanyLocked) handleCompanyChange(proj.companyId);
  };

  const handleContractorChange = (newContractorId: string) => {
    setContractorId(newContractorId);
    if (!editingId) {
      setLinkedContractId('');
      setRetentionTouched(false);
    }
  };

  const handleLinkedLoanSelect = (loanId: string) => {
    setLinkedLoanId(loanId);
    const loan = loansCredits.find((l) => l.id === loanId);
    if (loan) {
      if (loan.projectId) setProjectId(loan.projectId);
      if (loan.clientId) setClientId(loan.clientId);
      if (loan.companyId && !isCompanyLocked) handleCompanyChange(loan.companyId);
      if (!concept.trim()) {
        setConcept(`Abono a ${loan.title}`);
      }
    }
  };

  const handleParseWhatsAppText = () => {
    const text = whatsappRawText.trim();
    if (!text) return;
    const detectedParts: string[] = [];

    const detectedAmount = extractAmountFromWhatsAppText(text);
    if (detectedAmount !== null) {
      setAmountInputType('con_iva');
      setAmountInput(String(detectedAmount));
      detectedParts.push(`Monto $${fmt(detectedAmount)}`);
    }

    const detectedFolio = extractFolioFromWhatsAppText(text);
    if (detectedFolio) {
      setInvoiceFolio(detectedFolio);
      detectedParts.push(`Folio: ${detectedFolio}`);
    }

    const normalize = (s: string) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    const lowerText = normalize(text);

    // 1) Auto-match active Project or Company
    const matchedProj = selectableProjects.find((p) =>
      lowerText.includes(normalize(p.name.trim()))
    );
    if (matchedProj) {
      handleProjectChange(matchedProj.id);
      detectedParts.push(`Obra: ${matchedProj.name}`);
    } else {
      const matchedComp = selectableCompanies.find((c) =>
        lowerText.includes(normalize(c.name.trim()))
      );
      if (matchedComp && !isCompanyLocked) {
        handleCompanyChange(matchedComp.id);
        detectedParts.push(`Empresa: ${matchedComp.name}`);
      }
    }

    // 2) Auto-match Contractor / Beneficiary (full name or distinctive tokens >= 4 chars)
    const matchedCtr = selectableContractors.find((ctr) => {
      const normName = normalize(ctr.name.trim());
      if (normName.length >= 3 && lowerText.includes(normName)) return true;
      const tokens = normName.split(/\s+/).filter((t) => t.length >= 4 && !['ing.', 'arq.', 'sa', 'cv', 'del', 'los', 'las'].includes(t));
      return tokens.length > 0 && tokens.some((tok) => lowerText.includes(tok));
    });
    if (matchedCtr) {
      setContractorId(matchedCtr.id);
      detectedParts.push(`Contratista: ${matchedCtr.name}`);
    }

    // 3) Auto-detect Category / Rubro by construction keywords
    const categoryKeywords: { cat: ExpenseCategory; words: string[] }[] = [
      {
        cat: 'mano_obra',
        words: ['mano de obra', 'nomina', 'raya', 'albanil', 'cuadrilla', 'destajo', 'jornal', 'maestro', 'peon', 'sueldo'],
      },
      {
        cat: 'material',
        words: ['cemento', 'varilla', 'block', 'arena', 'grava', 'concreto', 'ferreteria', 'acero', 'pintura', 'tablaroca', 'tuberia', 'cable', 'material', 'ladrillo', 'bulto', 'mortero', 'cimbra', 'madera'],
      },
      {
        cat: 'subcontratos',
        words: ['subcontrato', 'estimacion', 'electrico', 'electrica', 'plomeria', 'carpinteria', 'herreria', 'canceleria', 'aluminio', 'clima', 'aire acondicionado', 'impermeabilizacion', 'yeso', 'piso', 'azulejo'],
      },
      {
        cat: 'maquinaria',
        words: ['maquinaria', 'renta', 'retroexcavadora', 'revolvedora', 'andamio', 'vibrador', 'grua', 'herramienta', 'compactadora', 'excavadora', 'diesel'],
      },
      {
        cat: 'fletes',
        words: ['flete', 'acarreo', 'volteo', 'envio', 'mudanza', 'camion', 'transporte', 'escombro'],
      },
      {
        cat: 'indirectos',
        words: ['oficina', 'cfe', 'luz', 'internet', 'telefono', 'papeleria', 'gasolina', 'viaticos', 'comida', 'honorarios', 'contador', 'imss', 'renta oficina'],
      },
    ];

    const matchedCat = categoryKeywords.find((entry) =>
      entry.words.some((w) => lowerText.includes(w))
    );
    if (matchedCat) {
      setCategory(matchedCat.cat);
      detectedParts.push(`Rubro: ${EXPENSE_CATEGORY_LABELS[matchedCat.cat]}`);
    }

    const cleanedConcept = text
      .replace(/\$\s*\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    setConcept(cleanedConcept.slice(0, 72) || text.slice(0, 72));
    setWhatsappDetectedNote(
      detectedParts.length > 0
        ? `Detectado automáticamente: ${detectedParts.join(' · ')}`
        : 'Texto copiado al concepto. Revisa monto, obra, rubro y contratista.'
    );
  };

  const handleQuickAddSave = () => {
    if (!quickText.trim()) return;
    const resolvedCompanyId = companyId || selectableCompanies[0]?.id || '';
    if (quickAdd === 'client') {
      const created = addClient(quickText, undefined, undefined, resolvedCompanyId || undefined);
      setClientId(created.id);
    } else if (quickAdd === 'contractor') {
      const created = addContractor(quickText);
      setContractorId(created.id);
    } else if (quickAdd === 'project') {
      const created = addCostCenter(quickText, resolvedCompanyId || undefined, clientId || undefined);
      setProjectId(created.id);
    } else if (quickAdd === 'account') {
      if (!resolvedCompanyId) {
        setFeedback({
          kind: 'pending',
          text: 'Primero da de alta al menos una Empresa en Catálogos antes de crear una cuenta.',
        });
        return;
      }
      const initBal = parseFloat(quickInitialBal);
      const created = addAccount({
        name: quickText,
        type: 'banco',
        companyId: resolvedCompanyId,
        initialBalance: isAdmin && Number.isFinite(initBal) ? initBal : 0,
      });
      setAccountId(created.id);
    } else if (quickAdd === 'concept') {
      const targetCompanyId =
        quickConceptScope === 'company' ? resolvedCompanyId || undefined : undefined;
      const created = addConcept(quickText, 'egreso', targetCompanyId);
      setConcept((prev) => (prev ? prev : created.name));
    }
    setQuickText('');
    setQuickInitialBal('0');
    setQuickAdd(null);
  };

  const resetForm = () => {
    setEditingId(null);
    setConcept('');
    setAmountInput('');
    setCategory('');
    setContractorId('');
    setLinkedContractId('');
    setRetentionMode('pct');
    setRetentionPctInput('0');
    setRetentionAmountInput('0');
    setRetentionOverridden(false);
    setRetentionTouched(false);
    setWhatsappRawText('');
    setWhatsappDetectedNote(null);
    setLoanInstitution('');
    setCardLast4('');
    setDueDate('');
    setLinkedLoanId('');
    setPaymentSourceMode('account');
    setFundedByLoanId('');
    setInvoiceFolio('');
    setReceiptUrl('');
    setReceiptName('');
  };

  const handleStartEdit = (row: CODExpense) => {
    const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
    const savedRetAmt = r2(Math.max(0, row.retentionAmount || 0));
    const savedRetPct = r2(Math.max(0, row.retentionPct || 0));
    const restoredGrossTotal = r2(row.total + savedRetAmt);

    // Lock retentionTouched FIRST so auto-prefill never overwrites the saved per-movement retention
    setRetentionTouched(true);
    setEditingId(row.id);
    setCaptureMode(row.capturedVia);
    setExpenseKind(row.expenseKind || 'gasto');
    setConcept(row.concept);
    setDate(row.date);
    setProjectId(row.projectId || '');
    setClientId(row.clientId || '');
    setCategory(row.category || '');
    setContractorId(row.contractorId || '');
    setLinkedContractId(row.linkedContractId || '');
    setRetentionOverridden(Boolean(row.retentionOverridden));
    if (savedRetAmt > 0 && row.retentionOverridden) {
      setRetentionMode('amount');
      setRetentionAmountInput(String(savedRetAmt));
      setRetentionPctInput(String(savedRetPct));
    } else {
      setRetentionMode('pct');
      setRetentionPctInput(String(savedRetPct));
      setRetentionAmountInput(String(savedRetAmt));
    }
    setCompanyId(row.companyId);
    const isDirectCard = !row.accountId && Boolean(row.fundedByLoanId);
    setPaymentSourceMode(isDirectCard ? 'credit_card' : 'account');
    setAccountId(row.accountId || '');
    setFundedByLoanId(row.fundedByLoanId || '');
    // Preserve exact gross total (or Sin IVA 0%) so editing never introduces rounding drift
    setAmountInputType(row.iva === 0 ? 'exento' : 'con_iva');
    setAmountInput(String(restoredGrossTotal));
    setLinkedLoanId(row.linkedLoanId || '');
    setInvoiceFolio(row.invoiceFolio || '');
    setReceiptUrl(row.receiptUrl || '');
    setReceiptName(row.receiptName || '');
    if (row.linkedLoanId && (row.expenseKind === 'prestamo' || row.expenseKind === 'credito_bancario')) {
      const linked = loansCredits.find((l) => l.id === row.linkedLoanId);
      setLoanInstitution(linked?.institution || '');
      setCardLast4(linked?.cardLast4 || '');
      setDueDate(linked?.dueDate || '');
    } else {
      setLoanInstitution('');
      setCardLast4('');
      setDueDate('');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Consume quick-create, edit jump, or filter_expenses shortcut (Fix 5 + Part A Retiro Honorarios)
  useEffect(() => {
    if (!pendingAction) return;
    if (pendingAction.type === 'new_expense') {
      resetForm();
      handleProjectChange(pendingAction.projectId);
      if (pendingAction.contractorId) setContractorId(pendingAction.contractorId);
      if (pendingAction.category) setCategory(pendingAction.category);
      if (pendingAction.expenseKind) {
        setExpenseKind(pendingAction.expenseKind);
        if (pendingAction.expenseKind === 'retiro_honorarios') {
          setAmountInputType('exento');
        }
      }
      if (pendingAction.concept) setConcept(pendingAction.concept);
      if (pendingAction.amount && pendingAction.amount > 0) {
        setAmountInput(String(pendingAction.amount));
      }
      clearPendingAction();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (pendingAction.type === 'edit_expense') {
      const target = expenses.find((e) => e.id === pendingAction.recordId);
      if (target) {
        handleStartEdit(target);
      }
      clearPendingAction();
    } else if (pendingAction.type === 'filter_expenses') {
      setFilter({ ...INITIAL_ADVANCED_FILTER, projectId: pendingAction.projectId });
      setStatusFilter('ALL');
      setKindFilter('ALL');
      setCategoryFilter('ALL');
      setContractorFilter('ALL');
      setActiveFilter('ALL');
      clearPendingAction();
      window.scrollTo({ top: 450, behavior: 'smooth' });
    }
  }, [pendingAction, expenses, clearPendingAction]);

  const isUsingDirectCard = expenseKind === 'gasto' && paymentSourceMode === 'credit_card';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!concept.trim() || !companyId || grossSubtotal <= 0) return;
    if (hasRestrictedProjects && (!projectId || !canAccessProject(projectId))) {
      setFeedback({
        kind: 'pending',
        text: 'Tu perfil tiene proyectos asignados: debes seleccionar una de tus obras autorizadas.',
      });
      return;
    }
    if (isUsingDirectCard) {
      if (!fundedByLoanId) {
        setFeedback({
          kind: 'pending',
          text: 'Selecciona la Tarjeta de Crédito con la que pagaste este gasto.',
        });
        return;
      }
    } else {
      if (!accountId) return;
      const selectedAcc = accounts.find((a) => a.id === accountId);
      if (!editingId && selectedAcc && selectedAcc.companyId !== companyId) {
        setFeedback({
          kind: 'pending',
          text: 'La cuenta de origen seleccionada no pertenece a la Empresa pagadora. Selecciona una cuenta de la misma Empresa.',
        });
        return;
      }
    }

    const isExempt = amountInputType === 'exento';
    const payload = {
      concept,
      date,
      projectId: projectId || undefined,
      clientId: clientId || undefined,
      companyId,
      accountId: isUsingDirectCard ? '' : accountId,
      subtotal: grossSubtotal,
      exactTotal: amountInputType === 'con_iva' || isExempt ? grossTotal : undefined,
      taxExempt: isExempt,
      capturedVia: captureMode,
      expenseKind,
      category: category || undefined,
      contractorId: contractorId || undefined,
      linkedContractId: retentionEnabledForForm
        ? selectedContract?.id || linkedContractId || undefined
        : undefined,
      retentionPct: retentionEnabledForForm ? effectiveRetentionPct : 0,
      retentionAmount: retentionEnabledForForm ? effectiveRetentionAmount : 0,
      retentionOverridden: retentionEnabledForForm ? retentionOverridden : false,
      invoiceFolio: invoiceFolio.trim() || undefined,
      receiptUrl: receiptUrl.trim() || undefined,
      receiptName: receiptName.trim() || undefined,
      loanInstitution:
        expenseKind === 'prestamo' || expenseKind === 'credito_bancario'
          ? loanInstitution || undefined
          : undefined,
      cardLast4: expenseKind === 'credito_bancario' ? cardLast4 || undefined : undefined,
      dueDate:
        expenseKind === 'prestamo' || expenseKind === 'credito_bancario'
          ? dueDate || undefined
          : undefined,
      linkedLoanId: expenseKind === 'abono_prestamo' ? linkedLoanId || undefined : undefined,
      fundedByLoanId: expenseKind === 'gasto' ? fundedByLoanId || undefined : undefined,
    };

    const taxTag = isExempt ? 'Sin IVA (0%)' : 'c/IVA';
    const retNote =
      retentionEnabledForForm && effectiveRetentionAmount > 0
        ? ` · Retención aplicada: $${fmt(effectiveRetentionAmount)} (${effectiveRetentionPct}%) sobre bruto $${fmt(grossTotal)}`
        : retentionEnabledForForm && retentionOverridden && effectiveRetentionAmount === 0
        ? ' · Retención dejada en 0% ($0.00)'
        : '';

    if (editingId) {
      const wasRejectedNonAdmin = isResubmittingRejected;
      updateExpense(editingId, payload);
      setFeedback({
        kind: wasRejectedNonAdmin ? 'pending' : 'success',
        text: wasRejectedNonAdmin
          ? `Egreso corregido y reenviado al Admin para autorización (Neto $${fmt(total)} ${taxTag}${retNote}).`
          : `Egreso actualizado: Neto $${fmt(total)} (${taxTag}${retNote}) recalculado solo para este movimiento.`,
      });
      resetForm();
    } else {
      const created = addExpense(payload);
      const folio = getDisplayTrackingFolio('E', created);
      if (created.approvalStatus === 'pendiente') {
        setFeedback({
          kind: 'pending',
          folio,
          text: `Solicitud ${folio} enviada al Admin: Neto $${fmt(created.total)} (${taxTag}${retNote}) desde ${created.accountName} (${created.projectName}). Se reflejará al ser autorizada.`,
        });
      } else {
        const loanExtra =
          created.expenseKind === 'prestamo' || created.expenseKind === 'credito_bancario'
            ? ' · Sincronizado también en Préstamos y Tarjetas.'
            : created.expenseKind === 'abono_prestamo'
            ? ' · Abono aplicado al saldo pendiente en Préstamos y Tarjetas.'
            : isUsingDirectCard
            ? ` · Cargado directo a la deuda de ${created.fundedByLoanName || 'Tarjeta'} (sin tocar cuentas bancarias/efectivo).`
            : created.fundedByLoanName
            ? ` · Vinculado al financiamiento "${created.fundedByLoanName}".`
            : '';
        setFeedback({
          kind: 'success',
          folio,
          text: `Egreso ${folio} (${created.capturedVia}) aplicado: -$${fmt(created.total)} (${taxTag}) · ${isUsingDirectCard ? created.accountName : `descontado de ${created.accountName}`} · Destino: ${created.projectName} (${created.companyName})${retNote}${loanExtra}`,
        });
      }
      resetForm();
    }
  };

  const allowedCompanyIdSet = useMemo(() => new Set(companies.map((c) => c.id)), [companies]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((item) => {
      if (!allowedCompanyIdSet.has(item.companyId)) return false;
      if (hasRestrictedProjects && (!item.projectId || !canAccessProject(item.projectId))) {
        return false;
      }
      if (isSupervisorMode && item.expenseKind === 'retiro_honorarios') {
        return false;
      }
      if (selectedCompanyFilter !== 'ALL' && item.companyId !== selectedCompanyFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && item.approvalStatus !== statusFilter) {
        return false;
      }

      const fundedLoan = item.fundedByLoanId
        ? loansCredits.find((l) => l.id === item.fundedByLoanId)
        : undefined;
      const linkedLoan = item.linkedLoanId
        ? loansCredits.find((l) => l.id === item.linkedLoanId)
        : undefined;
      const isDirectCardCharge =
        (!item.accountId && Boolean(item.fundedByLoanId)) ||
        fundedLoan?.kind === 'credito_bancario';
      const isCardRelated =
        isDirectCardCharge ||
        item.expenseKind === 'credito_bancario' ||
        (item.expenseKind === 'abono_prestamo' && linkedLoan?.kind === 'credito_bancario');

      if (kindFilter === 'pagos_tarjeta') {
        if (!isCardRelated) return false;
      } else if (kindFilter === 'credito_bancario') {
        if (item.expenseKind !== 'credito_bancario' && !isDirectCardCharge) return false;
      } else if (kindFilter !== 'ALL' && item.expenseKind !== kindFilter) {
        return false;
      }
      if (categoryFilter === 'UNASSIGNED' && item.category) {
        return false;
      }
      if (categoryFilter !== 'ALL' && categoryFilter !== 'UNASSIGNED' && item.category !== categoryFilter) {
        return false;
      }
      if (contractorFilter === 'NONE' && item.contractorId) {
        return false;
      }
      if (contractorFilter !== 'ALL' && contractorFilter !== 'NONE' && item.contractorId !== contractorFilter) {
        return false;
      }
      const isAct = item.isActive !== false;
      if (activeFilter === 'active' && !isAct) return false;
      if (activeFilter === 'inactive' && isAct) return false;
      const trackFolio = getDisplayTrackingFolio('E', item);
      const searchableText = [
        trackFolio,
        `#${item.movNumber}`,
        String(item.movNumber),
        item.invoiceFolio || '',
        item.concept,
        item.projectName,
        item.clientName || '',
        item.contractorName || '',
        item.category ? EXPENSE_CATEGORY_LABELS[item.category] : '',
        item.companyName,
        item.accountName,
        item.fundedByLoanName || '',
        isCardRelated ? 'tarjeta credito pago con tarjeta pagos con tarjeta tdc' : '',
        item.capturedVia,
        EXPENSE_KIND_LABELS[item.expenseKind],
        item.approvalStatus,
        item.requestedByName || '',
      ].join(' ');

      return matchesAdvancedFilter(
        {
          date: item.date,
          projectId: item.projectId,
          clientId: item.clientId,
          amount: item.total,
          altAmount: item.subtotal,
          searchableText,
        },
        filter
      );
    });
  }, [
    expenses,
    loansCredits,
    allowedCompanyIdSet,
    hasRestrictedProjects,
    canAccessProject,
    isSupervisorMode,
    selectedCompanyFilter,
    statusFilter,
    kindFilter,
    categoryFilter,
    contractorFilter,
    activeFilter,
    filter,
  ]);

  const totals = useMemo(() => {
    const activeRows = filteredExpenses.filter((e) => e.isActive !== false);
    const authorizedRows = activeRows.filter((e) => e.approvalStatus === 'autorizado');
    const pendingRows = activeRows.filter((e) => e.approvalStatus === 'pendiente');

    const authTotals = authorizedRows.reduce(
      (acc, e) => ({
        subtotal: acc.subtotal + e.subtotal,
        iva: acc.iva + e.iva,
        total: acc.total + e.total,
      }),
      { subtotal: 0, iva: 0, total: 0 }
    );

    const pendingTotal = pendingRows.reduce((s, e) => s + e.total, 0);

    return {
      subtotal: authTotals.subtotal,
      iva: authTotals.iva,
      total: authTotals.total,
      authorizedCount: authorizedRows.length,
      pendingFilteredCount: pendingRows.length,
      pendingTotal,
    };
  }, [filteredExpenses]);

  const pendingCount = useMemo(
    () => expenses.filter((e) => e.isActive !== false && e.approvalStatus === 'pendiente').length,
    [expenses]
  );

  const activeCompanyObj = useMemo(
    () =>
      selectedCompanyFilter !== 'ALL'
        ? companies.find((c) => c.id === selectedCompanyFilter) || null
        : null,
    [selectedCompanyFilter, companies]
  );

  const activeCompanyScopeLabel =
    selectedCompanyFilter === 'ALL'
      ? 'Consolidado Grupo'
      : activeCompanyObj?.name || 'Empresa';

  const buildExportConfig = () => ({
    ...getCompanyReportBranding(activeCompanyObj),
    filename: 'CDO_Egresos',
    sheetName: 'Egresos',
    title: `Registro Centralizado de Egresos · ${activeCompanyScopeLabel}`,
    subtitle: `${filteredExpenses.length} movimientos listados (${totals.authorizedCount} autorizados activos${
      totals.pendingFilteredCount > 0 ? ` · ${totals.pendingFilteredCount} por autorizar` : ''
    })`,
    kpis: [
      { label: 'Autorizados Activos', value: String(totals.authorizedCount) },
      { label: 'Subtotal s/IVA', value: `$${fmt(totals.subtotal)}` },
      { label: 'IVA (16%)', value: `$${fmt(totals.iva)}` },
      { label: 'Total Autorizado c/IVA', value: `$${fmt(totals.total)}` },
    ],
    columns: [
      { header: 'Folio Seg.', key: 'trackingFolio', align: 'center' as const, width: 14 },
      { header: 'Folio / Factura', key: 'invoiceFolio', width: 16 },
      { header: 'Fecha', key: 'date', width: 12 },
      { header: 'Tipo', key: 'tipo', width: 16 },
      { header: 'Rubro / Categoría', key: 'category', width: 18 },
      { header: 'Concepto / Proveedor', key: 'concept', width: 28 },
      { header: 'Contratista / Proveedor', key: 'contractorName', width: 22 },
      { header: 'Proyecto', key: 'projectName', width: 20 },
      { header: 'Cliente', key: 'clientName', width: 20 },
      { header: 'Empresa', key: 'companyName', width: 20 },
      { header: 'Monto s/IVA (Neto)', key: 'subtotal', format: 'currency' as const, width: 15 },
      { header: 'IVA (16%)', key: 'iva', format: 'currency' as const, width: 13 },
      { header: 'Retención Aplicada', key: 'retentionAmount', format: 'currency' as const, width: 15 },
      { header: 'Total Neto', key: 'total', format: 'currency' as const, width: 15 },
      { header: 'Importe Bruto', key: 'grossTotal', format: 'currency' as const, width: 15 },
      { header: 'Cuenta / Tarjeta', key: 'accountName', width: 18 },
      { header: 'Financiado con', key: 'fundedByLoanName', width: 20 },
      { header: 'Autorización', key: 'approvalStatus', align: 'center' as const, width: 13 },
      { header: 'Estado', key: 'estado', align: 'center' as const, width: 11 },
    ],
    rows: filteredExpenses.map((r) => ({
      trackingFolio: getDisplayTrackingFolio('E', r),
      invoiceFolio: r.invoiceFolio || '—',
      date: r.date,
      tipo: EXPENSE_KIND_LABELS[r.expenseKind],
      category: r.category ? EXPENSE_CATEGORY_LABELS[r.category] : 'Sin clasificar',
      concept: r.concept,
      contractorName: r.contractorName || '—',
      projectName: r.projectName,
      clientName: r.clientName || '—',
      companyName: r.companyName,
      subtotal: r.subtotal,
      iva: r.iva,
      retentionAmount: r.retentionAmount || 0,
      total: r.total,
      grossTotal: r.total + (r.retentionAmount || 0),
      accountName: r.accountName,
      fundedByLoanName: r.fundedByLoanName || '—',
      approvalStatus: r.approvalStatus,
      estado: r.isActive === false ? 'Inactivo' : 'Activo',
    })),
    summaryRow: {
      concept: `TOTALES AUTORIZADOS ACTIVOS (${totals.authorizedCount})`,
      subtotal: totals.subtotal,
      iva: totals.iva,
      retentionAmount: filteredExpenses
        .filter((e) => e.isActive !== false && e.approvalStatus === 'autorizado')
        .reduce((s, e) => s + (e.retentionAmount || 0), 0),
      total: totals.total,
      grossTotal: filteredExpenses
        .filter((e) => e.isActive !== false && e.approvalStatus === 'autorizado')
        .reduce((s, e) => s + e.total + (e.retentionAmount || 0), 0),
    },
    orientation: 'landscape' as const,
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
            {isSupervisorMode ? 'Egresos de Mis Proyectos' : 'Módulo de Egresos'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isSupervisorMode
              ? 'Vista simplificada de obra: captura y consulta los gastos de tus proyectos asignados'
              : 'Registra gastos de obra, gastos de oficina (indirectos), retiros de honorarios, préstamos o créditos · s/IVA, c/IVA o 0%'}
          </p>
        </div>

        {/* Right Controls: Return to Project + Mode Switcher */}
        <div className="flex flex-wrap items-center gap-2 self-start">
          {returnProject && (
            <button
              type="button"
              onClick={handleReturnToProject}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#08264A] hover:bg-black text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
              <span>Volver a {returnProject.name}</span>
            </button>
          )}
          <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setCaptureMode('Manual')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                captureMode === 'Manual'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Captura Manual</span>
            </button>
            <button
              type="button"
              onClick={() => setCaptureMode('WhatsApp OCR')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                captureMode === 'WhatsApp OCR'
                  ? 'bg-emerald-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Pegar Texto WhatsApp</span>
            </button>
          </div>
        </div>
      </div>

      {/* Role Workflow Banner */}
      {!isAdmin && !isReadOnlyUser && (
        <div
          className={`border rounded-2xl px-4 py-3 flex items-center gap-3 text-xs ${
            isAutoApprovedUser
              ? 'bg-sky-50 border-sky-200 text-[#08264A]'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <Bell className={`w-4 h-4 shrink-0 ${isAutoApprovedUser ? 'text-[#0166FE]' : 'text-amber-600'}`} />
          <span>
            {isAutoApprovedUser ? (
              <>
                <strong>Modo Solo Notificación Activo:</strong> Tus registros se aplican automáticamente y envían un aviso informativo al <strong>Admin</strong> sin requerir autorización previa.
              </>
            ) : isSupervisorMode ? (
              <>
                <strong>Envío a Autorización:</strong> Al registrar un gasto de obra se notificará al <strong>Admin</strong> para su visto bueno.
              </>
            ) : (
              <>
                <strong>Flujo de Autorización Activo:</strong> Al registrar un egreso, préstamo o crédito bancario, se enviará una notificación automática al <strong>Admin</strong> indicando la cuenta o tarjeta de origen para su autorización antes de descontar el saldo.
              </>
            )}
          </span>
        </div>
      )}

      {/* Form Card */}
      {!isReadOnlyUser && (
      <form
        onSubmit={handleSubmit}
        className={`bg-white border rounded-2xl p-5 shadow-2xs space-y-4 ${
          editingId ? 'border-amber-400 ring-2 ring-amber-100' : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            {editingId ? (
              <Edit3 className="w-4 h-4 text-amber-600" />
            ) : captureMode === 'WhatsApp OCR' ? (
              <MessageSquare className="w-4 h-4 text-emerald-600" />
            ) : (
              <PlusCircle className="w-4 h-4 text-rose-600" />
            )}
            <h2 className="text-sm font-black text-slate-900 uppercase tracking-wide">
              {editingId
                ? 'Editando Egreso Registrado'
                : captureMode === 'WhatsApp OCR'
                ? 'Captura Rápida desde Mensaje de WhatsApp'
                : 'Registrar Nuevo Egreso / Préstamo / Crédito'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-900 px-2.5 py-1 rounded-lg bg-slate-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancelar Edición</span>
              </button>
            )}
            <span className="text-[11px] font-mono font-semibold text-rose-700 bg-rose-50 px-2.5 py-1 rounded-lg">
              Vínculo: Empresa + Cuenta o Tarjeta · Proyecto opcional
            </span>
          </div>
        </div>

        {isResubmittingRejected && editingExpense && (
          <div className="bg-amber-50 border border-amber-300 rounded-xl px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2.5">
            <Bell className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Corrigiendo solicitud rechazada:</span>{' '}
              {editingExpense.rejectionReason
                ? `Motivo indicado por Admin: "${editingExpense.rejectionReason}". `
                : ''}
              Al guardar los cambios, el egreso volverá automáticamente a <strong>Pendiente</strong> y se enviará una nueva notificación al Admin.
            </div>
          </div>
        )}

        {/* Expense Classification Selector (hidden in Supervisor Mode; includes Retiro Honorarios) */}
        {!isSupervisorMode && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Clasificación del Movimiento:
            </span>
            {editingId && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                <Lock className="w-3 h-3" />
                <span>Clasificación fija al editar para mantener sincronizado Préstamos y Bancos</span>
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'gasto', label: 'Gasto / Compra (Obra u Oficina)', icon: Receipt },
                { id: 'retiro_honorarios', label: 'Retiro de Honorarios / Utilidad', icon: Sparkles },
                { id: 'prestamo', label: 'Préstamo (Sincroniza a Préstamos)', icon: HandCoins },
                { id: 'credito_bancario', label: 'Crédito / Tarjeta Bancaria', icon: CreditCard },
                { id: 'abono_prestamo', label: 'Abono a Préstamo / Tarjeta', icon: CheckCircle2 },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = expenseKind === opt.id;
              const locked = Boolean(editingId && !active);
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={Boolean(editingId)}
                  onClick={() => {
                    if (editingId) return;
                    setExpenseKind(opt.id);
                    if (opt.id === 'retiro_honorarios') {
                      setPaymentSourceMode('account');
                      setFundedByLoanId('');
                      setContractorId('');
                      setCategory('');
                      setAmountInputType('exento');
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                    active
                      ? opt.id === 'retiro_honorarios'
                        ? 'bg-[#0166FE] text-white border-[#0166FE]'
                        : 'bg-[#08264A] text-white border-[#08264A]'
                      : locked
                      ? 'bg-slate-50 text-slate-400 border-slate-200 opacity-50 cursor-not-allowed'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#00ABD0]' : 'text-slate-500'}`} />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
          {expenseKind === 'retiro_honorarios' && (
            <div className="bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2.5 text-[11px] text-[#08264A]">
              <strong>Retiro de Honorarios / Utilidad:</strong> Descuenta el dinero real de tu cuenta bancaria/efectivo y se refleja en el Resumen separado de tus <strong>Indirectos Reales de Oficina</strong>.{' '}
              <strong>NO</strong> duplica ni infla el % de avance erogado de la obra ni el gasto fijo de oficina.
            </div>
          )}
        </div>
        )}

        {/* Concept Quick Suggestions (v3.6: Empresa-scoped + inline delete + manage shortcut) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-500 mr-1">Conceptos rápidos:</span>
          {expenseConcepts.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center rounded-lg bg-slate-100 border border-slate-200 overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setConcept(c.name)}
                title={c.companyId ? 'Concepto exclusivo de esta Empresa' : 'Concepto Universal'}
                className="px-2.5 py-1 text-[11px] font-semibold hover:bg-rose-50 hover:text-rose-800 text-slate-700 transition-colors cursor-pointer"
              >
                {c.name}
              </button>
              {!isReadOnlyUser && (
                <button
                  type="button"
                  onClick={() => deleteConcept(c.id)}
                  title={`Quitar "${c.name}" de conceptos rápidos`}
                  className="px-1.5 py-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 border-l border-slate-200 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}
          <button
            type="button"
            onClick={() => setQuickAdd(quickAdd === 'concept' ? null : 'concept')}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 hover:bg-amber-100 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Concepto</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPendingAction({ type: 'open_catalog_tab', tab: 'conceptos' });
              setActiveModule('cdo_catalogos');
            }}
            className="px-2 py-1 rounded-lg text-[10px] font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
            title="Administrar o editar todos los conceptos en Catálogos"
          >
            Gestionar
          </button>
        </div>

        {/* Inline Quick-Add Drawer */}
        {quickAdd && (
          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 flex flex-col sm:flex-row items-end gap-2">
            <div className="flex-1 w-full">
              <label className="block text-[11px] font-bold text-amber-900 mb-1">
                {quickAdd === 'client'
                  ? 'Nuevo Cliente:'
                  : quickAdd === 'contractor'
                  ? 'Nuevo Contratista / Proveedor:'
                  : quickAdd === 'project'
                  ? 'Nuevo Proyecto / Obra:'
                  : quickAdd === 'account'
                  ? 'Nueva Cuenta (Banco o Efectivo):'
                  : 'Nuevo Concepto de Egreso:'}
              </label>
              <input
                type="text"
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                placeholder="Escribe el nombre..."
                className="w-full px-3 py-1.5 text-xs bg-white border border-amber-300 rounded-lg focus:outline-hidden"
              />
            </div>
            {quickAdd === 'concept' && (
              <div className="w-full sm:w-52">
                <label className="block text-[11px] font-bold text-amber-900 mb-1">
                  Alcance del Concepto:
                </label>
                <select
                  value={quickConceptScope}
                  onChange={(e) => setQuickConceptScope(e.target.value as 'company' | 'universal')}
                  className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-amber-300 rounded-lg cursor-pointer"
                >
                  <option value="company">
                    Solo {companies.find((c) => c.id === companyId)?.shortName || companies.find((c) => c.id === companyId)?.name || 'esta Empresa'}
                  </option>
                  <option value="universal">Universal (Todas las Empresas)</option>
                </select>
              </div>
            )}
            {quickAdd === 'account' && (
              <div className="w-full sm:w-44 min-w-0">
                <label className="block text-[11px] font-bold text-amber-900 mb-1">
                  Saldo Inicial {isAdmin ? '' : '(Solo Admin)'}:
                </label>
                <CurrencyInput
                  min={0}
                  disabled={!isAdmin}
                  value={isAdmin ? quickInitialBal : '0'}
                  onChange={(v) => setQuickInitialBal(v)}
                  maxTextSize="xs"
                  title={!isAdmin ? 'Solo el rol Admin puede asignar saldo inicial a una cuenta' : undefined}
                  className="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-lg disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>
            )}
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={handleQuickAddSave}
                className="px-3 py-1.5 bg-slate-900 text-white text-xs font-bold rounded-lg cursor-pointer"
              >
                Guardar
              </button>
              <button
                type="button"
                onClick={() => setQuickAdd(null)}
                className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 text-xs font-bold rounded-lg cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}

        {/* WhatsApp Text Quick Extractor Drawer */}
        {captureMode === 'WhatsApp OCR' && (
          <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Pega el mensaje o ticket copiado de WhatsApp: detecta automáticamente importe (c/IVA), folio/factura/nota, obra, contratista/beneficiario y rubro (material, mano de obra, etc.).
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={whatsappRawText}
                onChange={(e) => setWhatsappRawText(e.target.value)}
                placeholder="Ej. Factura A-1042 40 bultos cemento Obra Norte Eléctrica del Norte total $18,560.00"
                className="flex-1 px-3 py-2 text-xs bg-white border border-emerald-300 rounded-xl focus:outline-hidden focus:border-emerald-600"
              />
              <button
                type="button"
                onClick={handleParseWhatsAppText}
                disabled={!whatsappRawText.trim()}
                className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shrink-0"
              >
                Extraer Datos del Mensaje
              </button>
            </div>
            {whatsappDetectedNote && (
              <div className="text-[11px] font-semibold text-emerald-800 bg-white/80 border border-emerald-200 px-3 py-1.5 rounded-lg">
                {whatsappDetectedNote}
              </div>
            )}
          </div>
        )}

        {/* Conditional Loan / Bank Credit Synchronization Fields */}
        {(expenseKind === 'prestamo' || expenseKind === 'credito_bancario') && (
          <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-indigo-950 mb-1">
                Banco / Financiera / Acreedor *
              </label>
              <input
                type="text"
                value={loanInstitution}
                onChange={(e) => setLoanInstitution(e.target.value)}
                placeholder="Ej. Banorte / Financiera Regio"
                className="w-full px-3 py-1.5 text-xs bg-white border border-indigo-300 rounded-lg focus:outline-hidden"
              />
            </div>

            {expenseKind === 'credito_bancario' && (
              <div>
                <label className="block text-[11px] font-bold text-indigo-950 mb-1">
                  Últimos 4 dígitos de Tarjeta
                </label>
                <input
                  type="text"
                  maxLength={4}
                  value={cardLast4}
                  onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, ''))}
                  placeholder="Ej. 4421"
                  className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-indigo-300 rounded-lg focus:outline-hidden"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-indigo-950 mb-1">
                Fecha Límite / Vencimiento
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-indigo-300 rounded-lg focus:outline-hidden"
              />
            </div>
          </div>
        )}

        {expenseKind === 'abono_prestamo' && (
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5 space-y-1.5">
            <label className="block text-[11px] font-bold text-blue-950">
              Seleccionar Préstamo o Tarjeta a Abonar (se descontará de su saldo pendiente):
            </label>
            <select
              value={linkedLoanId}
              onChange={(e) => handleLinkedLoanSelect(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold bg-white border border-blue-300 rounded-lg cursor-pointer"
            >
              <option value="">-- Selecciona un préstamo o crédito vigente --</option>
              {activeLoansForPayment.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.kind === 'prestamo' ? 'Préstamo' : 'Tarjeta'}: {l.title} · Saldo pendiente: ${fmt(l.remainingAmount)} ({l.projectName || l.clientName || l.companyName})
                </option>
              ))}
            </select>
            <p className="text-[10px] text-blue-800">
              Tip: Si el préstamo/tarjeta financió varios proyectos, elige el <strong>Proyecto</strong> abajo para abonar directo a la parte que debe esa obra (o déjalo en <em>Operación General</em> para prorratear el abono automáticamente).
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Concepto / Proveedor *
            </label>
            <input
              type="text"
              required
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
              placeholder={
                expenseKind === 'prestamo'
                  ? 'Ej. Préstamo para arranque Obra Juárez 150'
                  : expenseKind === 'credito_bancario'
                  ? 'Ej. Disposición Tarjeta Banorte Materiales'
                  : 'Ej. Concreto Premezclado · Cemex'
              }
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Fecha *</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white font-mono"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
                <FolderKanban className="w-3.5 h-3.5 text-[#0166FE]" />
                <span>{hasRestrictedProjects ? '1. Obra / Proyecto Asignado *' : '1. Obra / Proyecto (Opcional)'}</span>
              </label>
              {!hasRestrictedProjects && (
                <button
                  type="button"
                  onClick={() => setQuickAdd(quickAdd === 'project' ? null : 'project')}
                  className="text-[10px] font-bold text-amber-700 hover:underline cursor-pointer"
                >
                  + Nuevo
                </button>
              )}
            </div>
            <select
              required={hasRestrictedProjects}
              value={projectId}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white cursor-pointer"
            >
              {!hasRestrictedProjects && (
                <option value="">-- Sin obra / Operación General (Oficina) --</option>
              )}
              {hasRestrictedProjects && selectableProjects.length === 0 && (
                <option value="">-- Sin proyectos asignados --</option>
              )}
              {selectableProjects.map((obra) => (
                <option key={obra.id} value={obra.id}>
                  {obra.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
              <Tag className="w-3.5 h-3.5 text-slate-500" />
              <span>Categoría / Rubro</span>
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory | '')}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white cursor-pointer"
            >
              <option value="">-- Sin clasificar --</option>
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
            <div className="flex items-center justify-between mb-1">
              <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
                <Briefcase className="w-3.5 h-3.5 text-slate-500" />
                <span>Contratista / Proveedor</span>
              </label>
              <button
                type="button"
                onClick={() => setQuickAdd(quickAdd === 'contractor' ? null : 'contractor')}
                className="text-[10px] font-bold text-amber-700 hover:underline cursor-pointer"
              >
                + Nuevo
              </button>
            </div>
            <select
              value={contractorId}
              onChange={(e) => handleContractorChange(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white cursor-pointer"
            >
              <option value="">-- Pago directo / Sin contratista o proveedor --</option>
              {selectableContractors.map((ctr) => (
                <option key={ctr.id} value={ctr.id}>
                  {ctr.name}
                  {ctr.entityType === 'proveedor' ? ' [Proveedor]' : ' [Contratista]'}
                  {ctr.specialty ? ` · ${ctr.specialty}` : ''}
                </option>
              ))}
            </select>
          </div>

          {!isSupervisorMode && expenseKind !== 'retiro_honorarios' && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
                <Users className="w-3.5 h-3.5 text-slate-500" />
                <span>Cliente Asociado</span>
              </label>
              <button
                type="button"
                onClick={() => setQuickAdd(quickAdd === 'client' ? null : 'client')}
                className="text-[10px] font-bold text-amber-700 hover:underline cursor-pointer"
              >
                + Nuevo
              </button>
            </div>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white cursor-pointer"
            >
              <option value="">-- Sin cliente específico --</option>
              {selectableClients.map((cli) => (
                <option key={cli.id} value={cli.id}>
                  {cli.name}
                </option>
              ))}
            </select>
          </div>
          )}

          {!isSupervisorMode && (
          <div>
            <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
              <Building2 className="w-3.5 h-3.5 text-slate-500" />
              <span>2. Empresa *</span>
            </label>
            {isCompanyLocked && lockedCompanyObj ? (
              <div
                title="Fijada por la Empresa activa en la barra superior. Cambia a Consolidado Grupo para elegir otra."
                className="w-full px-3 py-2 text-xs font-bold bg-slate-100 border border-slate-300 rounded-xl text-slate-800 flex items-center justify-between gap-2"
              >
                <span className="truncate">{lockedCompanyObj.name}</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 shrink-0">
                  <Lock className="w-3 h-3" />
                  Activa
                </span>
              </div>
            ) : (
              <select
                required
                value={companyId}
                onChange={(e) => handleCompanyChange(e.target.value)}
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white cursor-pointer"
              >
                {selectableCompanies.length === 0 && (
                  <option value="">-- Da de alta una Empresa en Catálogos --</option>
                )}
                {selectableCompanies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          )}

          {!isSupervisorMode && (
          <div className="md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
              <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
                {isUsingDirectCard ? (
                  <CreditCard className="w-3.5 h-3.5 text-indigo-600" />
                ) : (
                  <Landmark className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>
                  {isUsingDirectCard
                    ? '3. Tarjeta de Crédito (Cargo Directo) *'
                    : '3. Cuenta de Origen (Banco o Efectivo) *'}
                </span>
              </label>

              <div className="flex items-center gap-1.5">
                {expenseKind === 'gasto' && (
                  <div className="inline-flex bg-slate-100 rounded-lg p-0.5 border border-slate-200 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentSourceMode('account');
                      }}
                      className={`px-2 py-0.5 rounded-md cursor-pointer ${
                        !isUsingDirectCard
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Cuenta / Efectivo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentSourceMode('credit_card');
                        if (!selectableCreditCards.some((c) => c.id === fundedByLoanId)) {
                          setFundedByLoanId(selectableCreditCards[0]?.id || '');
                        }
                      }}
                      className={`px-2 py-0.5 rounded-md cursor-pointer ${
                        isUsingDirectCard
                          ? 'bg-indigo-700 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Tarjeta Crédito
                    </button>
                  </div>
                )}
                {!isUsingDirectCard && (
                  <button
                    type="button"
                    onClick={() => setQuickAdd(quickAdd === 'account' ? null : 'account')}
                    className="text-[10px] font-bold text-amber-700 hover:underline cursor-pointer"
                  >
                    + Cuenta
                  </button>
                )}
              </div>
            </div>

            {isUsingDirectCard ? (
              <>
                <select
                  required
                  value={fundedByLoanId}
                  onChange={(e) => setFundedByLoanId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-indigo-50/70 border border-indigo-300 rounded-xl focus:outline-hidden focus:border-indigo-600 focus:bg-white cursor-pointer"
                >
                  {selectableCreditCards.length === 0 && (
                    <option value="">-- Da de alta primero tu Tarjeta en Préstamos y Tarjetas --</option>
                  )}
                  {selectableCreditCards.map((card) => (
                    <option key={card.id} value={card.id}>
                      {card.title} ({card.institution}
                      {card.cardLast4 ? ` •••• ${card.cardLast4}` : ''})
                      {card.isUniversal ? ' [Universal]' : ''} · Deuda actual: ${fmt(card.remainingAmount)}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] font-medium text-indigo-800 mt-1">
                  No toca cuentas bancarias ni efectivo: suma directo a la deuda de esta Tarjeta y se refleja en el proyecto elegido.
                </p>
              </>
            ) : (
              <>
                <select
                  required
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white cursor-pointer"
                >
                  {selectableAccounts.length === 0 && (
                    <option value="">-- Esta Empresa aún no tiene cuentas activas --</option>
                  )}
                  {selectableAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} {acc.accountNumber ? `(${acc.accountNumber})` : ''} · Saldo ${fmt(acc.currentBalance)}
                      {acc.companyId !== companyId ? ` [Otra Empresa: ${acc.companyName}]` : ''}
                    </option>
                  ))}
                </select>
                {selectableAccounts.length === 0 && companyId && (
                  <p className="text-[10px] font-semibold text-amber-700 mt-1">
                    Solo se muestran cuentas de la Empresa elegida. Usa <span className="font-bold">+ Cuenta</span> para crear una.
                  </p>
                )}
              </>
            )}
          </div>
          )}

          {!isSupervisorMode && expenseKind === 'gasto' && !isUsingDirectCard && (
            <div className="md:col-span-2">
              <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
                <HandCoins className="w-3.5 h-3.5 text-indigo-600" />
                <span>¿Financiado con Préstamo / Tarjeta? (Opcional)</span>
              </label>
              <select
                value={fundedByLoanId}
                onChange={(e) => setFundedByLoanId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-indigo-500 focus:bg-white cursor-pointer"
              >
                <option value="">-- Recursos propios (sin vincular a préstamo) --</option>
                {selectableLoansForFunding.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.kind === 'prestamo' ? 'Préstamo' : 'Tarjeta'}: {l.title} ({l.institution})
                    {l.isUniversal ? ' [Universal]' : ''} · Saldo ${fmt(l.remainingAmount)}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-slate-500 mt-0.5">
                Vincúlalo si estás gastando dinero que entró de un préstamo para ver en qué proyecto(s) se usó y cuánto debe cada obra.
              </p>
            </div>
          )}

          <div className="md:col-span-2 lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-bold text-slate-700 shrink-0">Monto *</label>
                <div className="inline-flex bg-slate-100 rounded-lg p-0.5 border border-slate-200 text-[10px] font-bold gap-0.5">
                  <button
                    type="button"
                    onClick={() => setAmountInputType('sin_iva')}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                      amountInputType === 'sin_iva'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title="Capturar subtotal y sumar 16% de IVA"
                  >
                    s/IVA
                  </button>
                  <button
                    type="button"
                    onClick={() => setAmountInputType('con_iva')}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                      amountInputType === 'con_iva'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title="Capturar total ya con 16% de IVA incluido"
                  >
                    c/IVA
                  </button>
                  <button
                    type="button"
                    onClick={() => setAmountInputType('exento')}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                      amountInputType === 'exento'
                        ? 'bg-rose-700 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title="Tasa 0% / Sin IVA (IVA = $0.00)"
                  >
                    0%
                  </button>
                </div>
              </div>
              <CurrencyInput
                min={0.01}
                required
                value={amountInput}
                onChange={(v) => setAmountInput(v)}
                placeholder="0.00"
                maxTextSize="sm"
                className="w-full px-3 py-2 font-bold text-slate-900 bg-white border-2 border-rose-300 rounded-xl focus:outline-hidden focus:border-rose-500"
              />
            </div>

            <div className="min-w-0 bg-slate-900 text-white rounded-xl px-4 py-2.5 flex flex-col justify-center">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                <span className="truncate">
                  {effectiveRetentionAmount > 0
                    ? 'Importe Bruto:'
                    : amountInputType === 'exento'
                    ? 'IVA 0% (Sin IVA):'
                    : amountInputType === 'con_iva'
                    ? 'Subtotal s/IVA:'
                    : 'IVA (16%):'}
                </span>
                <span className="font-mono tabular-nums font-semibold whitespace-nowrap shrink-0">
                  $
                  {fmt(
                    effectiveRetentionAmount > 0
                      ? grossTotal
                      : amountInputType === 'exento'
                      ? 0
                      : amountInputType === 'con_iva'
                      ? grossSubtotal
                      : grossIva
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-black text-amber-400 mt-1">
                <span className="truncate">
                  {effectiveRetentionAmount > 0
                    ? isUsingDirectCard
                      ? 'Neto a Tarjeta:'
                      : 'Neto a Cuenta:'
                    : isUsingDirectCard
                    ? 'Cargo a Tarjeta:'
                    : 'Total Egreso:'}
                </span>
                <span className="font-mono tabular-nums whitespace-nowrap shrink-0">${fmt(total)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Per-Movement Contractor Retention Panel (Option 1: Gross - Retention = Net Bank) */}
        {retentionEnabledForForm && (
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-black text-blue-950 uppercase tracking-wide">
                  Retención / Fondo de Garantía de este Pago
                </span>
                {selectedContract ? (
                  <span className="px-2 py-0.5 rounded-md bg-white border border-blue-200 text-[10px] font-bold text-blue-900">
                    Contrato base: {selectedContract.retentionPct || 0}%
                    {selectedContract.retentionReleased ? ' (Fondo liberado · 0% sugerido)' : ''}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-semibold text-slate-600">
                    Sin contrato con retención en esta obra (editable manualmente)
                  </span>
                )}
                {retentionOverridden && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-[10px] font-bold text-amber-900">
                    {effectiveRetentionAmount === 0
                      ? 'Exento manual (0%)'
                      : 'Ajuste manual en este pago'}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setRetentionTouched(true);
                    setRetentionMode('pct');
                    setRetentionPctInput('0');
                    setRetentionAmountInput('0');
                    setRetentionOverridden(
                      Boolean(
                        selectedContract &&
                          !selectedContract.retentionReleased &&
                          (selectedContract.retentionPct || 0) > 0
                      )
                    );
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                    effectiveRetentionAmount === 0
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
                  }`}
                >
                  Dejar en 0% ($0)
                </button>
                {selectedContract &&
                  !selectedContract.retentionReleased &&
                  (selectedContract.retentionPct || 0) > 0 &&
                  (retentionOverridden ||
                    retentionMode === 'amount' ||
                    effectiveRetentionPct !== (selectedContract.retentionPct || 0)) && (
                    <button
                      type="button"
                      onClick={() => {
                        setRetentionTouched(true);
                        setRetentionMode('pct');
                        setRetentionPctInput(String(selectedContract.retentionPct || 0));
                        setRetentionOverridden(false);
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                    >
                      Usar % contrato ({selectedContract.retentionPct}%)
                    </button>
                  )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
              {matchingContracts.length > 1 && (
                <div>
                  <label className="block text-[11px] font-bold text-blue-950 mb-1">
                    Contrato vinculado
                  </label>
                  <select
                    value={selectedContract?.id || ''}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setLinkedContractId(nextId);
                      const matched = matchingContracts.find((c) => c.id === nextId);
                      if (matched && !retentionTouched) {
                        setRetentionMode('pct');
                        setRetentionPctInput(
                          String(matched.retentionReleased ? 0 : matched.retentionPct || 0)
                        );
                        setRetentionOverridden(false);
                      }
                    }}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-blue-300 rounded-lg cursor-pointer"
                  >
                    {matchingContracts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.description} ({c.retentionPct || 0}%)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-blue-950 mb-1">
                  % Retención en este pago {retentionMode === 'pct' ? '(Activo)' : ''}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={
                    retentionMode === 'pct'
                      ? retentionPctInput
                      : String(effectiveRetentionPct)
                  }
                  onChange={(e) => {
                    const raw = e.target.value;
                    setRetentionTouched(true);
                    setRetentionMode('pct');
                    setRetentionPctInput(raw);
                    const parsed = parseFloat(raw);
                    const cleanPct = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
                    const contractDefault =
                      selectedContract && !selectedContract.retentionReleased
                        ? selectedContract.retentionPct || 0
                        : 0;
                    setRetentionOverridden(Math.abs(cleanPct - contractDefault) >= 0.01);
                  }}
                  placeholder="0"
                  className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-blue-300 rounded-lg focus:outline-hidden focus:border-blue-600"
                />
              </div>

              <div className="min-w-0">
                <label className="block text-[11px] font-bold text-blue-950 mb-1">
                  Monto Retenido ($) {retentionMode === 'amount' ? '(Fijo manual)' : ''}
                </label>
                <CurrencyInput
                  min={0}
                  value={
                    retentionMode === 'amount'
                      ? retentionAmountInput
                      : effectiveRetentionAmount > 0
                      ? String(effectiveRetentionAmount)
                      : '0'
                  }
                  onChange={(raw) => {
                    setRetentionTouched(true);
                    setRetentionMode('amount');
                    setRetentionAmountInput(raw);
                    setRetentionOverridden(true);
                  }}
                  placeholder="0.00"
                  className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-blue-300 rounded-lg focus:outline-hidden focus:border-blue-600"
                />
              </div>

              <div
                className={`${
                  matchingContracts.length > 1 ? '' : 'sm:col-span-2'
                } bg-white border border-blue-200 rounded-xl px-3 py-2 grid grid-cols-3 gap-2 text-[11px]`}
              >
                <div>
                  <div className="text-[10px] text-slate-500 font-semibold">Bruto Estimación</div>
                  <div className="font-mono font-bold text-slate-900">${fmt(grossTotal)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-blue-700 font-semibold">
                    − Retención ({effectiveRetentionPct}%)
                  </div>
                  <div className="font-mono font-bold text-blue-800">
                    -${fmt(effectiveRetentionAmount)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-rose-700 font-semibold">= Sale del Banco</div>
                  <div className="font-mono font-black text-rose-700">${fmt(total)}</div>
                </div>
              </div>
            </div>
            <p className="text-[10px] text-blue-900/80">
              Tu valor manual (incluyendo 0%) nunca se sobrescribe al editar el importe o al agregar adicionales/deductivas al contrato. Solo descuenta del banco el <strong>Neto a Pagar</strong> y acredita el <strong>Bruto</strong> al avance del contrato.
            </p>
          </div>
        )}

        {/* Folio / Factura / Nota / Referencia + Digital Receipt Attachment */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-start">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Folio / No. Factura / Nota / Ref. (Opcional)
            </label>
            <input
              type="text"
              value={invoiceFolio}
              onChange={(e) => setInvoiceFolio(e.target.value)}
              placeholder="Ej. FAC-1042, Nota 25, Ticket 504"
              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
            />
          </div>
          <div className="md:col-span-2">
            <ReceiptAttachmentInput
              receiptUrl={receiptUrl}
              receiptName={receiptName}
              onChange={({ receiptUrl: url, receiptName: name }) => {
                setReceiptUrl(url);
                setReceiptName(name);
              }}
            />
          </div>
        </div>

        {/* Live Preventive Budget Check Banner per Project + Category */}
        {categoryBudgetCheck && (
          <div
            className={`rounded-xl px-4 py-3 border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              categoryBudgetCheck.status === 'exceeded'
                ? 'bg-rose-50 border-rose-300 text-rose-950'
                : categoryBudgetCheck.status === 'warning'
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {categoryBudgetCheck.status === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    categoryBudgetCheck.status === 'exceeded' ? 'text-rose-600' : 'text-amber-600'
                  }`}
                />
              )}
              <div>
                <div className="font-black">
                  {categoryBudgetCheck.status === 'exceeded'
                    ? `¡Presupuesto excedido en ${categoryBudgetCheck.categoryLabel} (${categoryBudgetCheck.projectName})!`
                    : categoryBudgetCheck.status === 'warning'
                    ? `Alerta de presupuesto (${categoryBudgetCheck.pctAfter.toFixed(0)}%) en ${categoryBudgetCheck.categoryLabel} · ${categoryBudgetCheck.projectName}`
                    : `Control presupuestal · ${categoryBudgetCheck.categoryLabel} (${categoryBudgetCheck.projectName})`}
                </div>
                <div className="text-[11px] opacity-90 mt-0.5">
                  Presupuesto vigente: <strong className="font-mono">${fmt(categoryBudgetCheck.effectiveBudget)}</strong> · Ejercido previo:{' '}
                  <strong className="font-mono">${fmt(categoryBudgetCheck.spentSoFar)}</strong>
                  {total > 0 && (
                    <>
                      {' '}
                      · Con este gasto: <strong className="font-mono">${fmt(categoryBudgetCheck.projected)}</strong>
                    </>
                  )}
                </div>
              </div>
            </div>
            <div className="font-mono font-black text-xs shrink-0">
              {categoryBudgetCheck.remainingAfter < 0
                ? `Sobregiro: -$${fmt(Math.abs(categoryBudgetCheck.remainingAfter))}`
                : `Disponible: $${fmt(categoryBudgetCheck.remainingAfter)}`}
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          {feedback ? (
            <div
              className={`flex flex-wrap items-center gap-2 text-xs font-semibold px-3 py-2 rounded-xl border ${
                feedback.kind === 'pending'
                  ? 'text-amber-900 bg-amber-50 border-amber-300'
                  : 'text-emerald-800 bg-emerald-50 border-emerald-200'
              }`}
            >
              {feedback.kind === 'pending' ? (
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              <span>{feedback.text}</span>
              {feedback.folio && (
                <button
                  type="button"
                  onClick={() => handleCopyFolio(feedback.folio!)}
                  title="Copia este folio para ponerlo en la referencia o concepto de tu transferencia bancaria"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#08264A] hover:bg-black text-[#00ABD0] font-mono text-[11px] font-black rounded-lg cursor-pointer"
                >
                  {copiedFolio === feedback.folio ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>¡Copiado {feedback.folio}!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar Folio Banco: {feedback.folio}</span>
                    </>
                  )}
                </button>
              )}
              {returnProject && (
                <button
                  type="button"
                  onClick={handleReturnToProject}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#08264A] text-white text-[11px] font-bold rounded-lg cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3 text-amber-300" />
                  <span>Volver a {returnProject.name}</span>
                </button>
              )}
            </div>
          ) : !companyId || (!isUsingDirectCard && !accountId) || (isUsingDirectCard && !fundedByLoanId) ? (
            <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
              {isUsingDirectCard
                ? 'Selecciona una Tarjeta de Crédito activa (regístrala primero en Préstamos y Tarjetas).'
                : 'Para registrar un egreso debes tener al menos una Empresa y una Cuenta (Banco o Efectivo) activas.'}
            </span>
          ) : (
            <span className="text-[11px] text-slate-500">
              {amountInputType === 'exento'
                ? 'Modo 0% (IVA = $0.00). '
                : ''}
              {isUsingDirectCard
                ? 'Cargo directo a Tarjeta: aumenta la deuda de la tarjeta y se suma al proyecto sin tocar tus cuentas bancarias/efectivo.'
                : isAutoApprovedUser
                ? isAdmin
                  ? 'Como Admin, el egreso se autoriza automáticamente y actualiza Cuentas y Préstamos en tiempo real.'
                  : 'Tu perfil está en Modo Solo Notificación: se aplica al instante y avisa al Admin.'
                : 'Al enviar, el Admin recibirá la notificación para autorizar este gasto.'}
            </span>
          )}

          <button
            type="submit"
            disabled={!companyId || (!isUsingDirectCard && !accountId) || (isUsingDirectCard && !fundedByLoanId)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer shrink-0 disabled:opacity-40"
          >
            <PlusCircle className="w-4 h-4 text-amber-400" />
            <span>
              {isResubmittingRejected
                ? 'Corregir y Reenviar a Autorización'
                : editingId
                ? 'Guardar Cambios del Egreso'
                : !isAutoApprovedUser
                ? 'Enviar Solicitud al Admin'
                : isUsingDirectCard
                ? 'Registrar Cargo en Tarjeta de Crédito'
                : expenseKind === 'retiro_honorarios'
                ? 'Registrar Retiro de Honorarios'
                : captureMode === 'WhatsApp OCR'
                ? 'Confirmar Ticket OCR y Descontar'
                : 'Registrar Egreso y Descontar de Cuenta'}
            </span>
          </button>
        </div>
      </form>
      )}

      {/* Centralized Expenses Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-black text-[#08264A] uppercase tracking-wide">
              REGISTRO CENTRALIZADO DE EGRESOS ({filteredExpenses.length})
            </h2>
            {pendingCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 text-[11px] font-bold">
                <Clock className="w-3 h-3" />
                {pendingCount} pendiente(s) de autorizar
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start">
            <button
              type="button"
              onClick={() => exportTableToExcel(buildExportConfig())}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-lg cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Exportar Excel</span>
            </button>
            <button
              type="button"
              onClick={() => exportTableToPDF(buildExportConfig())}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold rounded-lg cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Exportar PDF</span>
            </button>
          </div>
        </div>

        {/* Multi-criteria search bar: simplified for Supervisor Mode (Point 14) + Card Filter (Point 15) */}
        <AdvancedFilterBar
          filter={filter}
          onChange={setFilter}
          projects={filterBarProjects}
          clients={isSupervisorMode ? [] : filterBarClients}
          includeUnassignedProject={!hasRestrictedProjects && !isSupervisorMode}
          unassignedProjectLabel="Sin obra / Operación General (Oficina)"
          placeholder={
            isSupervisorMode
              ? 'Buscar concepto, folio/nota, contratista o proveedor...'
              : 'Buscar concepto, tarjeta, folio/factura, proveedor, Empresa, cuenta...'
          }
          extraSlot={
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ExpenseApprovalStatus)}
                className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                <option value="ALL">Todos los estatus</option>
                <option value="autorizado">Autorizados</option>
                <option value="pendiente">Pendientes de autorizar</option>
                <option value="rechazado">Rechazados</option>
              </select>

              {!isSupervisorMode && (
                <select
                  value={kindFilter}
                  onChange={(e) => setKindFilter(e.target.value as 'ALL' | ExpenseKind | 'pagos_tarjeta')}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-lg cursor-pointer"
                >
                  <option value="ALL">Todos los tipos</option>
                  <option value="gasto">Gasto Operativo</option>
                  <option value="pagos_tarjeta">Pagos con Tarjeta de Crédito</option>
                  <option value="retiro_honorarios">Retiro de Honorarios / Utilidad</option>
                  <option value="prestamo">Préstamo</option>
                  <option value="credito_bancario">Crédito / Tarjeta</option>
                  <option value="abono_prestamo">Abono a Préstamo / Tarjeta</option>
                </select>
              )}

              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as 'ALL' | 'UNASSIGNED' | ExpenseCategory)
                }
                className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                <option value="ALL">Todos los rubros</option>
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
                value={contractorFilter}
                onChange={(e) => setContractorFilter(e.target.value)}
                className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                <option value="ALL">Todos (Contratistas y Proveedores)</option>
                <option value="NONE">Sin contratista / proveedor</option>
                {contractors.map((ctr) => (
                  <option key={ctr.id} value={ctr.id}>
                    {ctr.name} {ctr.entityType === 'proveedor' ? '(Prov.)' : ''}
                  </option>
                ))}
              </select>

              {!isSupervisorMode && (
                <select
                  value={activeFilter}
                  onChange={(e) => setActiveFilter(e.target.value as 'ALL' | 'active' | 'inactive')}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-lg cursor-pointer"
                >
                  <option value="ALL">Activos e Inactivos</option>
                  <option value="active">Solo Activos</option>
                  <option value="inactive">Solo Inactivos</option>
                </select>
              )}
            </div>
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#08264A] text-white">
                <th className="py-3 px-3 text-left font-bold whitespace-nowrap">Folio Seg.</th>
                <th className="py-3 px-3 text-left font-bold min-w-[200px]">
                  {isSupervisorMode ? 'Concepto / Rubro / Contratista' : 'Concepto / Tipo'}
                </th>
                <th className="py-3 px-3 text-left font-bold whitespace-nowrap">Fecha</th>
                <th className="py-3 px-3 text-left font-bold min-w-[150px]">
                  {isSupervisorMode ? 'Proyecto / Obra' : 'Proyecto / Cliente'}
                </th>
                {!isSupervisorMode && (
                  <th className="py-3 px-3 text-left font-bold min-w-[140px]">Empresa</th>
                )}
                {!isSupervisorMode && (
                  <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Monto s/IVA</th>
                )}
                {!isSupervisorMode && (
                  <th className="py-3 px-3 text-right font-bold whitespace-nowrap">IVA (16%)</th>
                )}
                <th className="py-3 px-3 text-right font-bold whitespace-nowrap">
                  {isSupervisorMode ? 'Monto Total' : 'Total c/IVA'}
                </th>
                {!isSupervisorMode && (
                  <th className="py-3 px-3 text-left font-bold min-w-[140px]">Cuenta / Tarjeta</th>
                )}
                <th className="py-3 px-3 text-center font-bold whitespace-nowrap">Estatus</th>
                <th className="py-3 px-3 text-center font-bold whitespace-nowrap">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredExpenses.map((row) => {
                const isAct = row.isActive !== false;
                const canModifyRow = !isReadOnlyUser && (isAdmin || row.approvalStatus !== 'autorizado');
                const trackFolio = getDisplayTrackingFolio('E', row);
                return (
                  <tr
                    key={row.id}
                    className={`transition-colors ${
                      isAct ? 'hover:bg-slate-50/80' : 'bg-slate-50/90 opacity-60'
                    }`}
                  >
                    <td className="py-3 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleCopyFolio(trackFolio)}
                        title="Copiar folio de seguimiento para cruce bancario"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 hover:bg-rose-100 border border-rose-200 font-mono text-[11px] font-black text-rose-900 cursor-pointer"
                      >
                        <span>{trackFolio}</span>
                        {copiedFolio === trackFolio ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3 text-rose-700/70" />
                        )}
                      </button>
                      <div className="text-[9px] font-mono text-slate-400 mt-0.5">Mov #{row.movNumber}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`font-semibold ${isAct ? 'text-slate-900' : 'line-through text-slate-500'}`}>
                          {row.concept}
                        </span>
                        {row.invoiceFolio && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono text-[10px] font-bold">
                            Folio: {row.invoiceFolio}
                          </span>
                        )}
                        {!isAct && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                            Inactivo
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px]">
                        {!isSupervisorMode && (
                          <span
                            className={`inline-block font-bold px-1.5 py-0.2 rounded ${
                              row.expenseKind === 'retiro_honorarios'
                                ? 'bg-sky-100 text-[#08264A] border border-sky-300'
                                : row.expenseKind === 'prestamo'
                                ? 'bg-blue-50 text-blue-800'
                                : row.expenseKind === 'credito_bancario'
                                ? 'bg-indigo-50 text-indigo-800'
                                : row.expenseKind === 'abono_prestamo'
                                ? 'bg-teal-50 text-teal-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {EXPENSE_KIND_LABELS[row.expenseKind]}
                          </span>
                        )}
                        {row.category && (
                          <span className="font-semibold text-slate-700">
                            {EXPENSE_CATEGORY_LABELS[row.category]}
                          </span>
                        )}
                        {row.contractorName && (
                          <span className="font-semibold text-[#08264A]">
                            · {row.contractorName}
                          </span>
                        )}
                        {!isSupervisorMode && row.fundedByLoanName && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-indigo-50 border border-indigo-200 font-bold text-indigo-800">
                            {!row.accountId ? 'Cargo Tarjeta:' : 'Financiado:'} {row.fundedByLoanName}
                          </span>
                        )}
                        {row.capturedVia === 'WhatsApp OCR' && (
                          <span className="font-semibold text-emerald-700">· WhatsApp OCR</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-amber-800">{row.projectName}</div>
                      {!isSupervisorMode && row.clientName && (
                        <div className="text-[10px] text-slate-500">{row.clientName}</div>
                      )}
                    </td>
                    {!isSupervisorMode && (
                      <td className="py-3 px-3 text-slate-700 font-medium">{row.companyName}</td>
                    )}
                    {!isSupervisorMode && (
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                        ${fmt(row.subtotal)}
                      </td>
                    )}
                    {!isSupervisorMode && (
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                        ${fmt(row.iva)}
                      </td>
                    )}
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-rose-700">
                      <div>${fmt(row.total)}</div>
                      {(row.retentionAmount || 0) > 0 ? (
                        <div
                          title={`Importe Bruto: $${fmt(row.total + (row.retentionAmount || 0))} · Retención aplicada en este pago: $${fmt(row.retentionAmount || 0)} (${row.retentionPct || 0}%)`}
                          className="text-[10px] font-semibold text-blue-700 mt-0.5"
                        >
                          Ret. {row.retentionPct || 0}%: -${fmt(row.retentionAmount || 0)}
                          {row.retentionOverridden ? ' · Manual' : ''}
                        </div>
                      ) : row.retentionOverridden ? (
                        <div className="text-[10px] font-semibold text-amber-700 mt-0.5">
                          Ret. exenta 0%
                        </div>
                      ) : null}
                    </td>
                    {!isSupervisorMode && (
                      <td className="py-3 px-3 font-semibold text-slate-800">
                        <div>{row.accountName}</div>
                        {!row.accountId && row.fundedByLoanName && (
                          <div className="text-[10px] font-bold text-indigo-700">Sin cargo bancario</div>
                        )}
                      </td>
                    )}
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      {row.approvalStatus === 'autorizado' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          Autorizado
                        </span>
                      )}
                      {row.approvalStatus === 'pendiente' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                          <Clock className="w-3 h-3" />
                          Pendiente
                        </span>
                      )}
                      {row.approvalStatus === 'rechazado' && (
                        <span
                          title={row.rejectionReason || 'Rechazado'}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold"
                        >
                          <XCircle className="w-3 h-3" />
                          Rechazado
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {isAdmin && isAct && row.approvalStatus === 'pendiente' && (
                          <>
                            <button
                              type="button"
                              onClick={() => approveExpense(row.id)}
                              title="Autorizar egreso y descontar de cuenta"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                            >
                              <ShieldCheck className="w-3 h-3" />
                              <span>Autorizar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => rejectExpense(row.id)}
                              title="Rechazar solicitud"
                              className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Rechazar
                            </button>
                          </>
                        )}
                        {row.receiptUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewReceipt({
                                url: row.receiptUrl!,
                                name: row.receiptName,
                                title: `Comprobante · Egreso #${row.movNumber}`,
                              })
                            }
                            title="Ver comprobante adjunto"
                            className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                          >
                            <Paperclip className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setViewingExpense(row)}
                          title="Ver detalle / Exportar ficha"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {canModifyRow ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(row)}
                              title="Editar egreso"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleExpenseActive(row.id)}
                              title={isAct ? 'Desactivar egreso' : 'Reactivar egreso'}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isAct
                                  ? 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                                  : 'text-emerald-600 hover:bg-emerald-50'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(row)}
                              title="Eliminar egreso"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : !isReadOnlyUser ? (
                          <span
                            title="Autorizado por Admin: solo el rol Admin puede editar, desactivar o eliminar este egreso."
                            className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-lg text-slate-400 bg-slate-100 text-[10px] font-semibold"
                          >
                            <Lock className="w-3 h-3" />
                          </span>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredExpenses.length === 0 && (
                <tr>
                  <td colSpan={isSupervisorMode ? 7 : 11} className="py-8 text-center text-slate-400 text-xs">
                    No se encontraron egresos con los filtros aplicados.
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
                <td colSpan={isSupervisorMode ? 4 : 5} className="py-3 px-3 text-right uppercase text-[11px]">
                  Totales Autorizados Activos ({totals.authorizedCount} de {filteredExpenses.length})
                  {totals.pendingFilteredCount > 0 && (
                    <span className="ml-2 font-semibold normal-case text-amber-800">
                      · Pendientes: ${fmt(totals.pendingTotal)} ({totals.pendingFilteredCount})
                    </span>
                  )}
                </td>
                {!isSupervisorMode && (
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    ${fmt(totals.subtotal)}
                  </td>
                )}
                {!isSupervisorMode && (
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    ${fmt(totals.iva)}
                  </td>
                )}
                <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-800">
                  ${fmt(totals.total)}
                </td>
                <td colSpan={isSupervisorMode ? 2 : 3} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {viewingExpense && (
        <RecordDetailModal
          isOpen={true}
          onClose={() => setViewingExpense(null)}
          title={`Egreso ${getDisplayTrackingFolio('E', viewingExpense)}`}
          subtitle={viewingExpense.concept}
          filename={`CDO_Egreso_${getDisplayTrackingFolio('E', viewingExpense)}`}
          isActive={viewingExpense.isActive !== false}
          extraBadge={viewingExpense.approvalStatus.toUpperCase()}
          fields={[
            {
              label: 'Folio de Seguimiento (Cruce Banco)',
              value: getDisplayTrackingFolio('E', viewingExpense),
              highlight: true,
            },
            { label: 'No. Movimiento Interno', value: `#${viewingExpense.movNumber}` },
            { label: 'Folio / Factura / Nota / Ref.', value: viewingExpense.invoiceFolio || 'Sin folio externo' },
            { label: 'Fecha', value: viewingExpense.date },
            { label: 'Clasificación', value: EXPENSE_KIND_LABELS[viewingExpense.expenseKind] },
            {
              label: 'Categoría / Rubro',
              value: viewingExpense.category
                ? EXPENSE_CATEGORY_LABELS[viewingExpense.category]
                : 'Sin clasificar',
            },
            {
              label: 'Contratista / Proveedor',
              value: viewingExpense.contractorName || 'Pago directo / Sin contratista o proveedor',
            },
            { label: 'Vía de Captura', value: viewingExpense.capturedVia },
            { label: 'Concepto / Proveedor', value: viewingExpense.concept },
            { label: 'Proyecto / Obra', value: viewingExpense.projectName },
            { label: 'Cliente Asociado', value: viewingExpense.clientName || 'Sin cliente' },
            { label: 'Empresa', value: viewingExpense.companyName },
            { label: 'Cuenta / Medio de Pago', value: viewingExpense.accountName },
            ...(viewingExpense.fundedByLoanName
              ? [
                  {
                    label: !viewingExpense.accountId
                      ? 'Tarjeta de Crédito Cargada'
                      : 'Financiado con Préstamo / Tarjeta',
                    value: viewingExpense.fundedByLoanName,
                    highlight: true,
                  },
                ]
              : []),
            { label: 'Estatus Autorización', value: viewingExpense.approvalStatus },
            { label: 'Solicitado por', value: viewingExpense.requestedByName || '—' },
            { label: 'Revisado por', value: viewingExpense.reviewedByName || 'Pendiente' },
            { label: 'Monto s/IVA (Neto)', value: `$${fmt(viewingExpense.subtotal)}` },
            { label: 'IVA (16%)', value: `$${fmt(viewingExpense.iva)}` },
            ...((viewingExpense.retentionAmount || 0) > 0 || viewingExpense.retentionOverridden
              ? [
                  {
                    label: 'Importe Bruto Estimación',
                    value: `$${fmt(viewingExpense.total + (viewingExpense.retentionAmount || 0))}`,
                  },
                  {
                    label: 'Retención Aplicada en este Pago',
                    value:
                      (viewingExpense.retentionAmount || 0) > 0
                        ? `-$${fmt(viewingExpense.retentionAmount || 0)} (${viewingExpense.retentionPct || 0}%${viewingExpense.retentionOverridden ? ' · Manual' : ''})`
                        : '$0.00 (Exenta manualmente · 0%)',
                  },
                ]
              : []),
            {
              label: (viewingExpense.retentionAmount || 0) > 0 ? 'Total Neto (c/IVA)' : 'Total c/IVA',
              value: `$${fmt(viewingExpense.total)}`,
              highlight: true,
            },
          ]}
          notes={viewingExpense.rejectionReason ? `Motivo de rechazo: ${viewingExpense.rejectionReason}` : undefined}
          onEdit={
            !isReadOnlyUser && (isAdmin || viewingExpense.approvalStatus !== 'autorizado')
              ? () => handleStartEdit(viewingExpense)
              : undefined
          }
          onToggleActive={
            !isReadOnlyUser && (isAdmin || viewingExpense.approvalStatus !== 'autorizado')
              ? () => toggleExpenseActive(viewingExpense.id)
              : undefined
          }
          onDelete={
            !isReadOnlyUser && (isAdmin || viewingExpense.approvalStatus !== 'autorizado')
              ? () => setConfirmDelete(viewingExpense)
              : undefined
          }
        />
      )}

      {previewReceipt && (
        <ReceiptPreviewModal
          receiptUrl={previewReceipt.url}
          receiptName={previewReceipt.name}
          title={previewReceipt.title}
          onClose={() => setPreviewReceipt(null)}
        />
      )}

      <ConfirmActionModal
        isOpen={Boolean(confirmDelete)}
        title="Eliminar Egreso"
        description={
          confirmDelete
            ? `¿Deseas eliminar permanentemente el Egreso #${confirmDelete.movNumber} ("${confirmDelete.concept}") por $${fmt(confirmDelete.total)} de Supabase?`
            : ''
        }
        warningNotice={
          confirmDelete?.linkedLoanId
            ? confirmDelete.expenseKind === 'abono_prestamo'
              ? 'Este egreso corresponde a un abono vinculado: al eliminarlo, el saldo abonado del préstamo/tarjeta se revertirá automáticamente.'
              : 'Este egreso está sincronizado con un Préstamo/Tarjeta Bancaria: al eliminarlo, también se eliminará el registro vinculado en Préstamos y Tarjetas.'
            : undefined
        }
        onConfirm={() => {
          if (confirmDelete) {
            deleteExpense(confirmDelete.id);
            setConfirmDelete(null);
          }
        }}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
};
