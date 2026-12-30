import React, { useEffect, useMemo, useState } from 'react';
import { useCOD, CDOLoanCredit } from '../../context/CODContext';
import {
  AdvancedFilterBar,
  AdvancedFilterState,
  INITIAL_ADVANCED_FILTER,
  matchesAdvancedFilter,
} from '../../components/AdvancedFilterBar';
import { RecordDetailModal } from '../../components/RecordDetailModal';
import { ConfirmActionModal } from '../../components/ConfirmActionModal';
import { CurrencyInput } from '../../components/CurrencyInput';
import { AutoFitMoney } from '../../components/AutoFitMoney';
import {
  exportTableToExcel,
  exportTableToPDF,
  getCompanyReportBranding,
} from '../../lib/exportUtils';
import {
  CreditCard,
  HandCoins,
  PlusCircle,
  CheckCircle2,
  Clock,
  XCircle,
  Trash2,
  DollarSign,
  Building2,
  FolderKanban,
  Users,
  Landmark,
  X,
  Eye,
  Edit3,
  Power,
  FileSpreadsheet,
  FileText,
  Save,
  Lock,
  Bell,
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Layers,
} from 'lucide-react';

const fmt = (n: number) =>
  n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function getDueAlertState(loan: CDOLoanCredit): {
  kind: 'overdue' | 'upcoming' | 'ok' | 'none';
  daysDiff: number;
  label?: string;
} {
  if (loan.isActive === false || loan.status !== 'activo' || loan.remainingAmount <= 0 || !loan.dueDate) {
    return { kind: 'none', daysDiff: 9999 };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${loan.dueDate}T00:00:00`);
  if (Number.isNaN(due.getTime())) return { kind: 'none', daysDiff: 9999 };
  const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return {
      kind: 'overdue',
      daysDiff: diffDays,
      label: `Vencido hace ${Math.abs(diffDays)} día${Math.abs(diffDays) === 1 ? '' : 's'}`,
    };
  }
  if (diffDays === 0) {
    return { kind: 'upcoming', daysDiff: 0, label: 'Vence hoy' };
  }
  if (diffDays <= 7) {
    return {
      kind: 'upcoming',
      daysDiff: diffDays,
      label: `Vence en ${diffDays} día${diffDays === 1 ? '' : 's'}`,
    };
  }
  return { kind: 'ok', daysDiff: diffDays };
}

const statusLabel = (status: CDOLoanCredit['status']) => {
  switch (status) {
    case 'activo':
      return 'Vigente';
    case 'liquidado':
      return 'Liquidado';
    case 'pendiente_autorizacion':
      return 'Por Autorizar';
    case 'rechazado':
      return 'Rechazado';
  }
};

export const CODPrestamosView: React.FC = () => {
  const {
    currentUser,
    companies,
    visibleCompanies,
    clients,
    costCenters,
    accounts,
    expenses,
    loansCredits,
    loanAnalyticsById,
    selectedCompanyFilter,
    isReadOnlyUser,
    pendingAction,
    clearPendingAction,
    returnToProjectId,
    setReturnToProjectId,
    setSelectedProjectId,
    setActiveModule,
    addLoanCredit,
    updateLoanCredit,
    toggleLoanCreditActive,
    registerLoanPayment,
    approveLoanDirect,
    rejectLoanDirect,
    deleteLoanCredit,
  } = useCOD();

  // Form state (create / edit)
  const [editingId, setEditingId] = useState<string | null>(null);
  const isAdmin = currentUser?.role === 'admin';
  const isAutoApprovedUser = isAdmin || Boolean(currentUser?.autoApproveExpenses);
  const isCompanyLocked = selectedCompanyFilter !== 'ALL' && !editingId;
  const activeFilterCompany = useMemo(
    () =>
      selectedCompanyFilter !== 'ALL'
        ? visibleCompanies.find((c) => c.id === selectedCompanyFilter) ||
          companies.find((c) => c.id === selectedCompanyFilter) ||
          null
        : null,
    [selectedCompanyFilter, visibleCompanies, companies]
  );

  const activeCompanies = useMemo(
    () => visibleCompanies.filter((c) => c.isActive !== false),
    [visibleCompanies]
  );
  const activeClients = useMemo(
    () => clients.filter((c) => c.isActive !== false),
    [clients]
  );
  const activeProjects = useMemo(
    () => costCenters.filter((p) => p.isActive !== false),
    [costCenters]
  );
  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.isActive !== false),
    [accounts]
  );

  const [kind, setKind] = useState<'prestamo' | 'credito_bancario'>('prestamo');
  const [title, setTitle] = useState('');
  const [institution, setInstitution] = useState('');
  const [cardLast4, setCardLast4] = useState('');
  const [isUniversal, setIsUniversal] = useState(false);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState('');
  const [companyId, setCompanyId] = useState(() => {
    if (selectedCompanyFilter !== 'ALL' && activeCompanies.some((c) => c.id === selectedCompanyFilter)) {
      return selectedCompanyFilter;
    }
    return activeCompanies[0]?.id || '';
  });
  const [clientId, setClientId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [accountId, setAccountId] = useState(() => {
    const initCo =
      selectedCompanyFilter !== 'ALL' && activeCompanies.some((c) => c.id === selectedCompanyFilter)
        ? selectedCompanyFilter
        : activeCompanies[0]?.id || '';
    return activeAccounts.find((a) => a.companyId === initCo)?.id || '';
  });
  const [originalAmount, setOriginalAmount] = useState('');
  const [paidAmountInput, setPaidAmountInput] = useState('0');
  const [depositToAccount, setDepositToAccount] = useState(true);
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [expandedBreakdownId, setExpandedBreakdownId] = useState<string | null>(null);

  // Sync form company with global top S.A. filter when not editing
  useEffect(() => {
    if (editingId) return;
    if (
      selectedCompanyFilter !== 'ALL' &&
      activeCompanies.some((c) => c.id === selectedCompanyFilter)
    ) {
      setCompanyId(selectedCompanyFilter);
    }
  }, [selectedCompanyFilter, activeCompanies, editingId]);

  // Sync defaults & clear stale IDs when Supabase hydrates or catalogs change
  useEffect(() => {
    if (!editingId) {
      if (!companyId || !activeCompanies.some((c) => c.id === companyId)) {
        const preferred =
          selectedCompanyFilter !== 'ALL' && activeCompanies.some((c) => c.id === selectedCompanyFilter)
            ? selectedCompanyFilter
            : activeCompanies[0]?.id || '';
        setCompanyId(preferred);
      }
    } else if (companyId && !companies.some((c) => c.id === companyId)) {
      setCompanyId(activeCompanies[0]?.id || '');
    }
  }, [activeCompanies, companies, companyId, editingId, selectedCompanyFilter]);

  useEffect(() => {
    const companyActiveAccounts = activeAccounts.filter((a) => a.companyId === companyId);
    if (!editingId) {
      if (kind === 'credito_bancario') {
        // Point 7: Credit cards are independent revolving instruments; NEVER force-link a bank account
        if (accountId && !companyActiveAccounts.some((a) => a.id === accountId)) {
          setAccountId('');
        }
      } else {
        if (accountId && !companyActiveAccounts.some((a) => a.id === accountId)) {
          setAccountId(companyActiveAccounts[0]?.id || '');
        }
      }
    } else if (accountId && !accounts.some((a) => a.id === accountId)) {
      setAccountId('');
    }
  }, [activeAccounts, accounts, accountId, companyId, editingId, kind]);

  useEffect(() => {
    if (projectId) {
      const valid = editingId
        ? costCenters.some((p) => p.id === projectId)
        : activeProjects.some(
            (p) =>
              p.id === projectId &&
              (isUniversal || !companyId || !p.companyId || p.companyId === companyId)
          );
      if (!valid) setProjectId('');
    }
  }, [activeProjects, costCenters, projectId, editingId, companyId, isUniversal]);

  useEffect(() => {
    if (clientId) {
      const valid = editingId
        ? clients.some((c) => c.id === clientId)
        : activeClients.some(
            (c) =>
              c.id === clientId &&
              (isUniversal || !companyId || c.companyId === companyId)
          );
      if (!valid) setClientId('');
    }
  }, [activeClients, clients, clientId, editingId, companyId, isUniversal]);

  // Consume cross-module quick edit action from Project Dossier
  useEffect(() => {
    if (pendingAction?.type !== 'edit_loan') return;
    const target = loansCredits.find((l) => l.id === pendingAction.recordId);
    if (target) {
      setEditingId(target.id);
      setKind(target.kind);
      setTitle(target.title);
      setInstitution(target.institution);
      setCardLast4(target.cardLast4 || '');
      setIsUniversal(Boolean(target.isUniversal));
      setDate(target.date);
      setDueDate(target.dueDate || '');
      setCompanyId(target.companyId);
      setClientId(target.clientId || '');
      setProjectId(target.projectId || '');
      setAccountId(target.accountId || '');
      setOriginalAmount(String(target.originalAmount));
      setPaidAmountInput(String(target.paidAmount));
      setDepositToAccount(Boolean(target.depositToAccount));
      setNotes(target.notes || '');
      setFeedback(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    clearPendingAction();
  }, [pendingAction, loansCredits, clearPendingAction]);

  const editingLoan = useMemo(
    () => (editingId ? loansCredits.find((l) => l.id === editingId) || null : null),
    [editingId, loansCredits]
  );

  const isResubmittingRejected = Boolean(!isAdmin && editingLoan?.status === 'rechazado');

  const hasLinkedAbonoExpenses = Boolean(
    editingId &&
      expenses.some(
        (e) =>
          e.linkedLoanId === editingId &&
          e.expenseKind === 'abono_prestamo' &&
          e.approvalStatus === 'autorizado' &&
          e.isActive !== false
      )
  );

  // Payment inline drawer
  const [payingLoanId, setPayingLoanId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDeductAccountId, setPaymentDeductAccountId] = useState('');
  const [paymentProjectId, setPaymentProjectId] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');

  // Detail & Delete modals
  const [viewingLoan, setViewingLoan] = useState<CDOLoanCredit | null>(null);
  const [deletingLoan, setDeletingLoan] = useState<CDOLoanCredit | null>(null);

  // Filters
  const [kindFilter, setKindFilter] = useState<'ALL' | 'prestamo' | 'credito_bancario'>('ALL');
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'active' | 'inactive'>('ALL');
  const [dueAlertOnly, setDueAlertOnly] = useState(false);
  const [filter, setFilter] = useState<AdvancedFilterState>(INITIAL_ADVANCED_FILTER);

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

  const dueAlerts = useMemo(() => {
    const scoped = loansCredits.filter(
      (l) =>
        selectedCompanyFilter === 'ALL' ||
        l.companyId === selectedCompanyFilter ||
        Boolean(l.isUniversal)
    );
    const overdue: { loan: CDOLoanCredit; label: string }[] = [];
    const upcoming: { loan: CDOLoanCredit; label: string }[] = [];
    scoped.forEach((loan) => {
      const st = getDueAlertState(loan);
      if (st.kind === 'overdue' && st.label) overdue.push({ loan, label: st.label });
      else if (st.kind === 'upcoming' && st.label) upcoming.push({ loan, label: st.label });
    });
    return { overdue, upcoming };
  }, [loansCredits, selectedCompanyFilter]);

  const resetForm = () => {
    setEditingId(null);
    setKind('prestamo');
    setTitle('');
    setInstitution('');
    setCardLast4('');
    setIsUniversal(false);
    setDate(new Date().toISOString().split('T')[0]);
    setDueDate('');
    const defaultCo =
      selectedCompanyFilter !== 'ALL' && activeCompanies.some((c) => c.id === selectedCompanyFilter)
        ? selectedCompanyFilter
        : activeCompanies[0]?.id || '';
    setCompanyId(defaultCo);
    setClientId('');
    setProjectId('');
    setAccountId(activeAccounts.find((a) => a.companyId === defaultCo)?.id || '');
    setOriginalAmount('');
    setPaidAmountInput('0');
    setDepositToAccount(true);
    setNotes('');
  };

  const handleStartEdit = (row: CDOLoanCredit) => {
    setEditingId(row.id);
    setKind(row.kind);
    setTitle(row.title);
    setInstitution(row.institution);
    setCardLast4(row.cardLast4 || '');
    setIsUniversal(Boolean(row.isUniversal));
    setDate(row.date);
    setDueDate(row.dueDate || '');
    setCompanyId(row.companyId);
    setClientId(row.clientId || '');
    setProjectId(row.projectId || '');
    setAccountId(row.accountId || '');
    setOriginalAmount(String(row.originalAmount));
    setPaidAmountInput(String(row.paidAmount));
    setDepositToAccount(Boolean(row.depositToAccount));
    setNotes(row.notes || '');
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleProjectChange = (newProjId: string) => {
    setProjectId(newProjId);
    const proj = costCenters.find((p) => p.id === newProjId);
    if (proj?.clientId) setClientId(proj.clientId);
    if (proj?.companyId && !isCompanyLocked) setCompanyId(proj.companyId);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyUser) return;
    const rawNum = originalAmount.trim() === '' && kind === 'credito_bancario' ? 0 : parseFloat(originalAmount);
    const isAmountValid =
      kind === 'credito_bancario'
        ? Number.isFinite(rawNum) && rawNum >= 0
        : Number.isFinite(rawNum) && rawNum > 0;
    if (!title.trim() || !institution.trim() || !isAmountValid) {
      return;
    }

    const resolvedCompanyId = isCompanyLocked
      ? selectedCompanyFilter
      : companyId || activeCompanies[0]?.id || companies[0]?.id || '';
    if (!resolvedCompanyId) {
      setFeedback('Primero da de alta al menos una Empresa en Catálogos.');
      return;
    }

    const effectiveDate = date || new Date().toISOString().split('T')[0];
    const effectiveDeposit = Boolean(depositToAccount && accountId && rawNum > 0);
    const effectiveUniversal = kind === 'credito_bancario' && isUniversal;

    if (editingId) {
      const canEditPaidManually = isAdmin && !hasLinkedAbonoExpenses;
      const parsedPaid = canEditPaidManually
        ? Math.max(0, parseFloat(paidAmountInput) || 0)
        : editingLoan?.paidAmount ?? 0;
      const directCharges = editingLoan?.directCardCharges || 0;
      const totalDebt = rawNum + directCharges;
      const remaining = Math.max(0, totalDebt - parsedPaid);
      const companyObj = companies.find((c) => c.id === resolvedCompanyId);
      const clientObj = clients.find((c) => c.id === clientId);
      const projectObj = costCenters.find((p) => p.id === projectId);
      const accountObj = accounts.find((a) => a.id === accountId);

      updateLoanCredit(editingId, {
        kind,
        title: title.trim(),
        institution: institution.trim(),
        cardLast4: kind === 'credito_bancario' ? cardLast4.trim() || undefined : undefined,
        date: effectiveDate,
        dueDate: dueDate || undefined,
        companyId: resolvedCompanyId,
        companyName: effectiveUniversal ? 'Universal (Todas las Empresas)' : companyObj?.name || 'Sin Empresa',
        isUniversal: effectiveUniversal,
        clientId: clientId || undefined,
        clientName: clientObj?.name,
        projectId: projectId || undefined,
        projectName: projectObj?.name,
        accountId: accountId || undefined,
        accountName: accountObj?.name,
        originalAmount: rawNum,
        depositToAccount: effectiveDeposit,
        ...(canEditPaidManually ? { paidAmount: parsedPaid, remainingAmount: remaining } : {}),
        notes: notes.trim() || undefined,
      });
      setFeedback(
        isResubmittingRejected
          ? `Solicitud "${title.trim()}" corregida y reenviada al Admin para autorización.`
          : `Registro "${title.trim()}" actualizado correctamente.`
      );
      resetForm();
      return;
    }

    const created = addLoanCredit({
      kind,
      title,
      institution,
      cardLast4: kind === 'credito_bancario' ? cardLast4 : undefined,
      date: effectiveDate,
      dueDate: dueDate || undefined,
      companyId: resolvedCompanyId,
      isUniversal: effectiveUniversal,
      clientId: clientId || undefined,
      projectId: projectId || undefined,
      accountId: accountId || undefined,
      originalAmount: rawNum,
      depositToAccount: effectiveDeposit,
      notes: notes || undefined,
    });

    const accName = accounts.find((a) => a.id === accountId)?.name;
    setFeedback(
      isAutoApprovedUser
        ? `${created.kind === 'prestamo' ? 'Préstamo' : 'Tarjeta / Crédito'} "${created.title}" registrado por $${fmt(created.originalAmount)}${
            effectiveUniversal ? ' · Tarjeta Universal compartida entre Empresas' : ''
          }${effectiveDeposit && accName ? ` · Sumado al saldo disponible de ${accName}` : ''}${
            !isAdmin ? ' · Aplicado automáticamente (Admin notificado)' : ''
          }.`
        : `Solicitud de ${created.kind === 'prestamo' ? 'Préstamo' : 'Crédito Bancario'} "${created.title}" enviada al Admin para su autorización.`
    );
    resetForm();
  };

  const handleConfirmPayment = (loan: CDOLoanCredit) => {
    if (isReadOnlyUser) return;
    const val = parseFloat(paymentAmount);
    if (!Number.isFinite(val) || val <= 0) return;
    if (!isAdmin && !paymentDeductAccountId) return;

    registerLoanPayment(loan.id, val, {
      deductFromAccountId: paymentDeductAccountId || undefined,
      projectId: paymentProjectId || undefined,
      date: new Date().toISOString().split('T')[0],
      notes: paymentNotes || undefined,
    });

    setFeedback(
      paymentDeductAccountId && !isAutoApprovedUser
        ? `Solicitud de abono de $${fmt(val)} enviada al Admin para autorizar retiro de cuenta.`
        : `Abono de $${fmt(val)} registrado en "${loan.title}".`
    );
    setPayingLoanId(null);
    setPaymentAmount('');
    setPaymentDeductAccountId('');
    setPaymentProjectId('');
    setPaymentNotes('');
  };

  const filteredLoans = useMemo(() => {
    return loansCredits.filter((item) => {
      if (
        selectedCompanyFilter !== 'ALL' &&
        item.companyId !== selectedCompanyFilter &&
        !item.isUniversal
      ) {
        return false;
      }
      if (kindFilter !== 'ALL' && item.kind !== kindFilter) {
        return false;
      }
      if (dueAlertOnly) {
        const st = getDueAlertState(item);
        if (st.kind !== 'overdue' && st.kind !== 'upcoming') return false;
      }
      const isAct = item.isActive !== false;
      if (activeFilter === 'active' && !isAct) return false;
      if (activeFilter === 'inactive' && isAct) return false;

      const searchableText = [
        item.title,
        item.institution,
        item.cardLast4 || '',
        item.companyName,
        item.isUniversal ? 'universal compartida todas empresas' : '',
        item.clientName || '',
        item.projectName || '',
        item.accountName || '',
        item.notes || '',
        item.status,
      ].join(' ');

      return matchesAdvancedFilter(
        {
          date: item.date,
          projectId: item.projectId,
          clientId: item.clientId,
          amount: item.remainingAmount > 0 ? item.remainingAmount : item.originalAmount,
          searchableText,
        },
        filter
      );
    });
  }, [loansCredits, selectedCompanyFilter, kindFilter, dueAlertOnly, activeFilter, filter]);

  const summary = useMemo(() => {
    const activeItems = loansCredits.filter(
      (l) =>
        l.isActive !== false &&
        (selectedCompanyFilter === 'ALL' ||
          l.companyId === selectedCompanyFilter ||
          Boolean(l.isUniversal)) &&
        l.status !== 'rechazado'
    );
    const loansDebt = activeItems
      .filter((l) => l.kind === 'prestamo' && l.status !== 'pendiente_autorizacion')
      .reduce((s, l) => s + l.remainingAmount, 0);
    const loansAvailableCash = activeItems
      .filter((l) => l.kind === 'prestamo' && l.status === 'activo')
      .reduce((s, l) => s + (loanAnalyticsById[l.id]?.unallocatedCash ?? 0), 0);
    const cardsDebt = activeItems
      .filter((l) => l.kind === 'credito_bancario' && l.status !== 'pendiente_autorizacion')
      .reduce((s, l) => s + l.remainingAmount, 0);
    const totalPaid = activeItems
      .filter((l) => l.status !== 'pendiente_autorizacion')
      .reduce((s, l) => s + l.paidAmount, 0);
    const pendingCount = activeItems.filter((l) => l.status === 'pendiente_autorizacion').length;

    return {
      loansDebt,
      loansAvailableCash,
      cardsDebt,
      totalDebt: loansDebt + cardsDebt,
      totalPaid,
      pendingCount,
    };
  }, [loansCredits, selectedCompanyFilter, loanAnalyticsById]);

  const buildExportConfig = () => {
    const activeFiltered = filteredLoans.filter((r) => r.isActive !== false);
    const sumTotalDebt = activeFiltered.reduce(
      (s, r) => s + (r.totalDebt ?? r.originalAmount),
      0
    );
    const sumPaid = activeFiltered.reduce((s, r) => s + r.paidAmount, 0);
    const sumRemaining = activeFiltered.reduce((s, r) => s + r.remainingAmount, 0);

    return {
      ...getCompanyReportBranding(activeFilterCompany),
      filename: 'CDO_Prestamos_Tarjetas',
      sheetName: 'Prestamos y Tarjetas',
      title: activeFilterCompany
        ? `Préstamos y Tarjetas · ${activeFilterCompany.name}`
        : 'Préstamos y Tarjetas Bancarias',
      subtitle: `${filteredLoans.length} registro(s) · Activos incluidos en totales`,
      orientation: 'landscape' as const,
      kpis: [
        { label: 'Saldo Adeudado', value: `$${fmt(summary.totalDebt)}` },
        { label: 'Préstamos', value: `$${fmt(summary.loansDebt)}` },
        { label: 'Tarjetas / Créditos', value: `$${fmt(summary.cardsDebt)}` },
        { label: 'Total Abonado', value: `$${fmt(summary.totalPaid)}` },
      ],
      columns: [
        { header: 'Tipo', key: 'tipo', width: 18 },
        { header: 'Concepto', key: 'title', width: 26 },
        { header: 'Banco / Acreedor', key: 'institution', width: 20 },
        { header: 'Tarjeta', key: 'card', width: 10 },
        { header: 'Fecha', key: 'date', width: 12 },
        { header: 'Vencimiento', key: 'dueDate', width: 12 },
        { header: 'Destino / Proyectos', key: 'project', width: 26 },
        { header: 'Empresa / Alcance', key: 'company', width: 20 },
        { header: 'Deuda Total', key: 'totalDebt', format: 'currency' as const, width: 15 },
        { header: 'Disponible s/Ejercer', key: 'availableCash', format: 'currency' as const, width: 16 },
        { header: 'Abonado', key: 'paidAmount', format: 'currency' as const, width: 15 },
        { header: 'Saldo Pendiente', key: 'remainingAmount', format: 'currency' as const, width: 16 },
        { header: 'Estatus', key: 'status', width: 13 },
      ],
      rows: filteredLoans.map((r) => {
        const analytics = loanAnalyticsById[r.id];
        const destSummary =
          analytics && analytics.projectShares.length > 0
            ? analytics.projectShares
                .map((s) => `${s.projectName}${s.companyName && r.isUniversal ? ` [${s.companyName}]` : ''} ($${fmt(s.spentAmount)})`)
                .join(', ')
            : r.projectName || 'Operación General';
        return {
          tipo: r.kind === 'prestamo' ? 'Préstamo' : r.isUniversal ? 'Tarjeta Universal' : 'Tarjeta / Crédito',
          title: r.title,
          institution: r.institution,
          card: r.cardLast4 ? `*${r.cardLast4}` : '—',
          date: r.date,
          dueDate: r.dueDate || '—',
          project: destSummary,
          company: r.isUniversal ? 'Universal (Todas)' : r.companyName,
          totalDebt: r.totalDebt ?? r.originalAmount,
          availableCash: r.kind === 'prestamo' ? (analytics?.unallocatedCash ?? 0) : 0,
          paidAmount: r.paidAmount,
          remainingAmount: r.remainingAmount,
          status: statusLabel(r.status),
        };
      }),
      summaryRow: {
        tipo: 'TOTALES (ACTIVOS)',
        totalDebt: sumTotalDebt,
        availableCash: activeFiltered.reduce(
          (s, r) => s + (r.kind === 'prestamo' ? (loanAnalyticsById[r.id]?.unallocatedCash ?? 0) : 0),
          0
        ),
        paidAmount: sumPaid,
        remainingAmount: sumRemaining,
      },
    };
  };

  // Dropdown options include active entries scoped to active company (unless Universal card)
  const companyOptions = useMemo(() => {
    if (!companyId || activeCompanies.some((c) => c.id === companyId)) return activeCompanies;
    const extra = companies.find((c) => c.id === companyId);
    return extra ? [extra, ...activeCompanies] : activeCompanies;
  }, [activeCompanies, companies, companyId]);

  const effectiveScopeCompanyId = isUniversal
    ? 'ALL'
    : companyId || (selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : '');

  const clientOptions = useMemo(() => {
    const scoped =
      effectiveScopeCompanyId && effectiveScopeCompanyId !== 'ALL'
        ? activeClients.filter((c) => c.companyId === effectiveScopeCompanyId)
        : activeClients;
    if (!clientId || scoped.some((c) => c.id === clientId)) return scoped;
    const extra = editingId ? clients.find((c) => c.id === clientId) : undefined;
    return extra ? [extra, ...scoped] : scoped;
  }, [activeClients, clients, clientId, effectiveScopeCompanyId, editingId]);

  const projectOptions = useMemo(() => {
    const scoped =
      effectiveScopeCompanyId && effectiveScopeCompanyId !== 'ALL'
        ? activeProjects.filter((p) => !p.companyId || p.companyId === effectiveScopeCompanyId)
        : activeProjects;
    if (!projectId || scoped.some((p) => p.id === projectId)) return scoped;
    const extra = costCenters.find((p) => p.id === projectId);
    return extra ? [extra, ...scoped] : scoped;
  }, [activeProjects, costCenters, projectId, effectiveScopeCompanyId]);

  // Strict Empresa isolation for accounts (except universal cards can stay unlinked or pick any)
  const accountOptions = useMemo(() => {
    const sameCoActive = activeAccounts.filter((a) => a.companyId === companyId);
    if (!accountId || sameCoActive.some((a) => a.id === accountId)) return sameCoActive;
    const extra = editingId ? accounts.find((a) => a.id === accountId) : undefined;
    return extra ? [extra, ...sameCoActive] : sameCoActive;
  }, [activeAccounts, accounts, accountId, companyId, editingId]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
            Préstamos y Tarjetas Bancarias
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Control de préstamos y créditos bancarios por Cliente o Proyecto · Sincronizado automáticamente con Egresos
          </p>
        </div>

        {returnProject && (
          <button
            type="button"
            onClick={handleReturnToProject}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#08264A] hover:bg-black text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer self-start"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
            <span>Volver al Expediente de {returnProject.name}</span>
          </button>
        )}
      </div>

      {/* Due-Date Alerts Banner (Feature D) */}
      {(dueAlerts.overdue.length > 0 || dueAlerts.upcoming.length > 0) && (
        <div
          className={`rounded-2xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            dueAlerts.overdue.length > 0
              ? 'bg-rose-50 border-rose-300 text-rose-950'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                dueAlerts.overdue.length > 0 ? 'text-rose-600' : 'text-amber-600'
              }`}
            />
            <div className="space-y-1">
              <div className="font-black">
                {dueAlerts.overdue.length > 0 && (
                  <span>
                    {dueAlerts.overdue.length} préstamo(s)/tarjeta(s) VENCIDO(S)
                  </span>
                )}
                {dueAlerts.overdue.length > 0 && dueAlerts.upcoming.length > 0 ? ' · ' : ''}
                {dueAlerts.upcoming.length > 0 && (
                  <span>
                    {dueAlerts.upcoming.length} próximo(s) a vencer (≤ 7 días)
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {[...dueAlerts.overdue, ...dueAlerts.upcoming].slice(0, 4).map(({ loan, label }) => (
                  <span
                    key={loan.id}
                    className="px-2 py-0.5 rounded-lg bg-white/80 border border-current/20 font-semibold"
                  >
                    {loan.title} · ${fmt(loan.remainingAmount)} ({label})
                  </span>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDueAlertOnly((v) => !v)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer shrink-0 self-start sm:self-center ${
              dueAlertOnly
                ? 'bg-slate-900 text-amber-300'
                : dueAlerts.overdue.length > 0
                ? 'bg-rose-700 hover:bg-rose-800 text-white'
                : 'bg-amber-700 hover:bg-amber-800 text-white'
            }`}
          >
            {dueAlertOnly ? 'Mostrar Todos' : 'Filtrar Vencidos / Próximos'}
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="min-w-0 bg-slate-900 text-white rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-300">
            <span className="truncate">SALDO TOTAL ADEUDADO</span>
            <DollarSign className="w-4 h-4 text-amber-400 shrink-0" />
          </div>
          <AutoFitMoney
            text={`$${fmt(summary.totalDebt)}`}
            maxSize="2xl"
            className="mt-2 font-black text-amber-400"
          />
          <div className="mt-1 text-[11px] text-slate-400">
            Préstamos + Créditos activos por liquidar
          </div>
        </div>

        <div className="min-w-0 bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-500">
            <span className="truncate">PRÉSTAMOS PENDIENTES</span>
            <HandCoins className="w-4 h-4 text-blue-600 shrink-0" />
          </div>
          <AutoFitMoney
            text={`$${fmt(summary.loansDebt)}`}
            maxSize="2xl"
            className="mt-2 font-black text-slate-900"
          />
          <div className="mt-1 text-[11px] text-slate-500">
            Disponible por ejercer:{' '}
            <strong className="font-mono text-[#0166FE]">${fmt(summary.loansAvailableCash)}</strong>
          </div>
        </div>

        <div className="min-w-0 bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-500">
            <span className="truncate">TARJETAS Y CRÉDITOS BANCARIOS</span>
            <CreditCard className="w-4 h-4 text-indigo-600 shrink-0" />
          </div>
          <AutoFitMoney
            text={`$${fmt(summary.cardsDebt)}`}
            maxSize="2xl"
            className="mt-2 font-black text-indigo-700"
          />
          <div className="mt-1 text-[11px] text-slate-500">
            Saldo dispuesto pendiente de pago
          </div>
        </div>

        <div className="min-w-0 bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-500">
            <span className="truncate">TOTAL ABONADO / PAGADO</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <AutoFitMoney
            text={`$${fmt(summary.totalPaid)}`}
            maxSize="2xl"
            className="mt-2 font-black text-emerald-700"
          />
          <div className="mt-1 text-[11px] text-slate-500">
            {summary.pendingCount > 0
              ? `${summary.pendingCount} solicitud(es) por autorizar`
              : 'Pagos aplicados a capital y tarjetas'}
          </div>
        </div>
      </div>

      {/* Registration / Edit Form */}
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
            ) : (
              <PlusCircle className="w-4 h-4 text-[#08264A]" />
            )}
            <h2 className="text-sm font-black text-slate-900 uppercase tracking-wide">
              {editingId
                ? 'Editar Préstamo / Tarjeta Bancaria'
                : 'Registrar Préstamo o Tarjeta / Crédito Bancario'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() => {
                  setKind('prestamo');
                  setIsUniversal(false);
                  if (!editingId) {
                    setDepositToAccount(true);
                    const defAcc = activeAccounts.find((a) => a.companyId === companyId)?.id || '';
                    if (!accountId && defAcc) setAccountId(defAcc);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold cursor-pointer ${
                  kind === 'prestamo'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <HandCoins className="w-3.5 h-3.5" />
                <span>Préstamo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setKind('credito_bancario');
                  if (!editingId) {
                    setAccountId('');
                    setDepositToAccount(false);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold cursor-pointer ${
                  kind === 'credito_bancario'
                    ? 'bg-indigo-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Tarjeta / Crédito Bancario</span>
              </button>
            </div>

            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancelar Edición</span>
              </button>
            )}
          </div>
        </div>

        {isResubmittingRejected && (
          <div className="flex items-start gap-2.5 px-3.5 py-2.5 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900">
            <Bell className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Reenvío automático a autorización:</span> Esta solicitud fue
              rechazada anteriormente. Al guardar tus correcciones volverá a estatus{' '}
              <strong>Por Autorizar</strong> y se notificará nuevamente al Admin.
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="lg:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {kind === 'prestamo' ? 'Concepto del Préstamo *' : 'Nombre de Tarjeta o Crédito Bancario *'}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === 'prestamo'
                  ? 'Ej. Préstamo Liquidez Obra Juárez 150'
                  : 'Ej. Tarjeta Empresarial Banorte / Crédito Puente'
              }
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Banco / Acreedor *
            </label>
            <input
              type="text"
              required
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="Ej. Banorte / Banregio / Financiera"
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
            />
          </div>

          {kind === 'credito_bancario' ? (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Últimos 4 dígitos Tarjeta
              </label>
              <input
                type="text"
                maxLength={4}
                value={cardLast4}
                onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, ''))}
                placeholder="Ej. 4421"
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Fecha de Disposición *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
              />
            </div>
          )}

          {kind === 'credito_bancario' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Fecha de Alta / Corte (Opcional)
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
              />
            </div>
          )}

          <div>
            <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
              <FolderKanban className="w-3.5 h-3.5 text-[#0166FE]" />
              <span>Proyecto / Obra Asociada</span>
            </label>
            <select
              value={projectId}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] cursor-pointer"
            >
              <option value="">-- General / Sin obra --</option>
              {projectOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.isActive === false ? ' (Inactivo)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
              <Users className="w-3.5 h-3.5 text-slate-500" />
              <span>Cliente Asociado</span>
            </label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] cursor-pointer"
            >
              <option value="">-- Sin cliente específico --</option>
              {clientOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.isActive === false ? ' (Inactivo)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
              <Building2 className="w-3.5 h-3.5 text-slate-500" />
              <span>Empresa *</span>
            </label>
            {isCompanyLocked && activeFilterCompany ? (
              <div className="w-full px-3 py-2 text-xs font-bold bg-slate-100 border border-slate-300 text-slate-800 rounded-xl flex items-center justify-between gap-2">
                <span className="truncate">{activeFilterCompany.name}</span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-200 text-[10px] font-bold text-slate-600 shrink-0">
                  <Lock className="w-2.5 h-2.5" />
                  Activa
                </span>
              </div>
            ) : (
              <select
                required
                value={companyId}
                onChange={(e) => setCompanyId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] cursor-pointer"
              >
                {companyOptions.length === 0 && (
                  <option value="">-- Da de alta una Empresa en Catálogos --</option>
                )}
                {companyOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.isActive === false ? ' (Inactiva)' : ''}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
              <Landmark className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {kind === 'credito_bancario'
                  ? 'Cuenta Vinculada (Opcional · solo si transfieres efectivo)'
                  : 'Cuenta Vinculada (Banco o Efectivo)'}
              </span>
            </label>
            <select
              value={accountId}
              onChange={(e) => {
                setAccountId(e.target.value);
                if (!e.target.value) setDepositToAccount(false);
              }}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] cursor-pointer"
            >
              <option value="">
                {accountOptions.length === 0
                  ? '-- Sin cuenta vinculada --'
                  : '-- Sin cuenta vinculada (Independiente) --'}
              </option>
              {accountOptions.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} [{a.type === 'banco' ? 'Banco' : 'Efectivo'}]
                  {a.isActive === false ? ' (Inactiva)' : ''}
                  {a.companyId !== companyId ? ` [Otra Empresa: ${a.companyName}]` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {kind === 'prestamo'
                ? 'Monto Total del Préstamo (MXN) *'
                : 'Saldo Inicial Adeudado (MXN · $0 si inicias en cero) *'}
            </label>
            <CurrencyInput
              min={kind === 'credito_bancario' ? 0 : 0.01}
              required={kind === 'prestamo'}
              value={originalAmount}
              onChange={(v) => setOriginalAmount(v)}
              placeholder={kind === 'prestamo' ? 'Ej. 50,000' : '0.00 (los cargos se suman en Egresos)'}
              maxTextSize="sm"
              className="w-full px-3 py-2 font-bold bg-white border-2 border-amber-400 rounded-xl focus:outline-hidden focus:border-[#0166FE]"
            />
          </div>

          {editingId && (
            <div className="min-w-0">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Monto Ya Abonado (MXN){' '}
                {hasLinkedAbonoExpenses
                  ? '· Controlado por Egresos'
                  : !isAdmin
                  ? '· Solo Admin'
                  : ''}
              </label>
              <CurrencyInput
                min={0}
                disabled={hasLinkedAbonoExpenses || !isAdmin}
                value={
                  hasLinkedAbonoExpenses || !isAdmin
                    ? String(editingLoan?.paidAmount ?? 0)
                    : paidAmountInput
                }
                onChange={(v) => setPaidAmountInput(v)}
                maxTextSize="sm"
                className={`w-full px-3 py-2 font-bold border rounded-xl focus:outline-hidden ${
                  hasLinkedAbonoExpenses || !isAdmin
                    ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed'
                    : 'bg-emerald-50 border-emerald-300 focus:border-emerald-500'
                }`}
              />
              <p className="text-[10px] text-slate-500 mt-1">
                {hasLinkedAbonoExpenses
                  ? 'Sincronizado con abonos en Egresos; usa "+ Abonar" para registrar pagos.'
                  : !isAdmin
                  ? 'Para registrar pagos usa el botón "+ Abonar" en la tabla.'
                  : 'Solo ajuste histórico; para pagos nuevos usa "+ Abonar".'}
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Fecha Límite / Vencimiento
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE]"
            />
          </div>

          <div className={kind === 'credito_bancario' && !editingId ? 'lg:col-span-2' : 'lg:col-span-1'}>
            <label className="block text-xs font-bold text-slate-700 mb-1">Notas / Condiciones</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Tasa, plazo o referencia..."
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE]"
            />
          </div>
        </div>

        {/* Universal Credit Card Toggle (Point 8) */}
        {kind === 'credito_bancario' && (
          <label className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-indigo-50/80 border border-indigo-200 cursor-pointer">
            <input
              type="checkbox"
              checked={isUniversal}
              onChange={(e) => setIsUniversal(e.target.checked)}
              className="mt-0.5 rounded border-indigo-400 text-indigo-700 focus:ring-indigo-500"
            />
            <div className="text-xs text-indigo-950 leading-snug">
              <span className="font-bold">
                Tarjeta Universal (compartida entre todas mis Empresas)
              </span>
              <div className="text-[11px] text-indigo-800/85 mt-0.5">
                Al activarlo, podrás pagar gastos con esta tarjeta desde cualquiera de tus Empresas y ver en "¿Hacia dónde se fue?" exactamente cuánto gastó cada Empresa y cada proyecto.
              </div>
            </div>
          </label>
        )}

        {/* Deposit-to-account real balance checkbox */}
        {accountId && (
          <label className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-blue-50/70 border border-blue-200 cursor-pointer">
            <input
              type="checkbox"
              checked={depositToAccount}
              onChange={(e) => setDepositToAccount(e.target.checked)}
              className="mt-0.5 rounded border-blue-400 text-[#08264A] focus:ring-blue-500"
            />
            <div className="text-xs text-blue-950 leading-snug">
              <span className="font-bold">
                Sumar el monto de este {kind === 'prestamo' ? 'préstamo' : 'crédito'} al saldo disponible de{' '}
                {accounts.find((a) => a.id === accountId)?.name || 'la cuenta seleccionada'}
              </span>
              <div className="text-[11px] text-blue-800/80 mt-0.5">
                {kind === 'prestamo'
                  ? 'Actívalo cuando te depositan o entregan el efectivo en esa cuenta para poder gastar desde ahí (sin inflar tus Ingresos operativos).'
                  : 'Déjalo desmarcado si es una Tarjeta de Crédito revolvente donde vas a cargar gastos directo desde Egresos (solo actívalo si estás transfiriendo dinero en efectivo desde la tarjeta hacia una cuenta bancaria).'}
              </div>
            </div>
          </label>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          {feedback ? (
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{feedback}</span>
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
          ) : (
            <span className="text-[11px] text-slate-500">
              {editingId
                ? 'Editando registro existente · Los cambios se guardan directamente en Supabase.'
                : isAdmin
                ? 'También puedes registrar préstamos y créditos bancarios directo desde Egresos para sincronización automática.'
                : 'Al enviar, el Admin recibirá una notificación automática para autorizar esta solicitud.'}
            </span>
          )}

          <button
            type="submit"
            disabled={companyOptions.length === 0}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-black disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
          >
            {editingId ? (
              <Save className="w-4 h-4 text-amber-400" />
            ) : (
              <PlusCircle className="w-4 h-4 text-amber-400" />
            )}
            <span>
              {editingId
                ? isResubmittingRejected
                  ? 'Corregir y Reenviar a Autorización'
                  : 'Guardar Cambios'
                : isAdmin
                ? kind === 'prestamo'
                  ? 'Registrar Préstamo'
                  : 'Registrar Tarjeta / Crédito'
                : 'Enviar Solicitud al Admin'}
            </span>
          </button>
        </div>
      </form>
      )}

      {/* Loans & Credit Cards Table with Advanced Multi-Criteria Search */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-black text-[#08264A] uppercase tracking-wide">
              CONTROL DE PRÉSTAMOS Y CRÉDITOS ({filteredLoans.length})
            </h2>

            <div className="inline-flex bg-white border border-slate-200 rounded-lg p-0.5 text-[11px]">
              {(
                [
                  { id: 'ALL', label: 'Todos' },
                  { id: 'prestamo', label: 'Préstamos' },
                  { id: 'credito_bancario', label: 'Tarjetas / Créditos' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setKindFilter(t.id)}
                  className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                    kindFilter === t.id
                      ? 'bg-[#08264A] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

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
                  onClick={() => setActiveFilter(st.id)}
                  className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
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

          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => exportTableToExcel(buildExportConfig())}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => exportTableToPDF(buildExportConfig())}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        <AdvancedFilterBar
          filter={filter}
          onChange={setFilter}
          projects={costCenters}
          clients={clients}
          placeholder="Buscar banco, tarjeta, concepto, cliente..."
        />

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#08264A] text-white">
                <th className="py-3 px-3 text-left font-bold">Tipo</th>
                <th className="py-3 px-3 text-left font-bold min-w-[190px]">Concepto / Banco</th>
                <th className="py-3 px-3 text-left font-bold whitespace-nowrap">Fecha</th>
                <th className="py-3 px-3 text-left font-bold min-w-[170px]">Destino / Proyecto</th>
                <th className="py-3 px-3 text-left font-bold">Empresa / Cuenta</th>
                <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Deuda / Disponible</th>
                <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Abonado</th>
                <th className="py-3 px-3 text-right font-black bg-[#061830] text-amber-300 whitespace-nowrap">
                  Por Pagar
                </th>
                <th className="py-3 px-3 text-center font-bold">Estatus</th>
                <th className="py-3 px-3 text-center font-bold">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredLoans.map((row) => {
                const isAct = row.isActive !== false;
                const canModifyLoan =
                  !isReadOnlyUser && (isAdmin || (row.status !== 'activo' && row.status !== 'liquidado'));
                const analytics = loanAnalyticsById[row.id];
                const shares = analytics?.projectShares || [];
                const isExpanded = expandedBreakdownId === row.id;
                const totalDebtVal = row.totalDebt ?? row.originalAmount;
                return (
                  <React.Fragment key={row.id}>
                    <tr className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50/90 opacity-60'}>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                            row.kind === 'prestamo'
                              ? 'bg-blue-50 text-blue-800 border border-blue-200'
                              : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                          }`}
                        >
                          {row.kind === 'prestamo' ? (
                            <HandCoins className="w-3 h-3" />
                          ) : (
                            <CreditCard className="w-3 h-3" />
                          )}
                          {row.kind === 'prestamo' ? 'Préstamo' : 'Tarjeta / Crédito'}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`font-bold text-slate-900 ${!isAct ? 'line-through' : ''}`}>
                            {row.title}
                          </span>
                          {row.isUniversal && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-300">
                              Universal · Todas las Empresas
                            </span>
                          )}
                          {row.depositToAccount && row.accountName && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              + Sumado a cuenta
                            </span>
                          )}
                          {!isAct && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">
                              Inactivo
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.institution}
                          {row.cardLast4 ? ` · Tarjeta *${row.cardLast4}` : ''}
                          {row.sourceExpenseId ? ' · Sincronizado desde Egresos' : ''}
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">
                        <div>{row.date}</div>
                        {row.dueDate && (
                          <div className="text-[10px] text-slate-500">Vence: {row.dueDate}</div>
                        )}
                        {(() => {
                          const dueInfo = getDueAlertState(row);
                          if (dueInfo.kind === 'overdue') {
                            return (
                              <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-sans font-bold">
                                {dueInfo.label}
                              </span>
                            );
                          }
                          if (dueInfo.kind === 'upcoming') {
                            return (
                              <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-sans font-bold">
                                {dueInfo.label}
                              </span>
                            );
                          }
                          return null;
                        })()}
                      </td>

                      <td className="py-3 px-3">
                        <div className="font-semibold text-amber-800">
                          {row.projectName || (shares.length > 1 ? `Múltiples (${shares.length})` : shares[0]?.projectName || 'Operación General')}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.clientName || 'Sin cliente asignado'}
                        </div>
                        {shares.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedBreakdownId(isExpanded ? null : row.id)}
                            className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[10px] font-bold text-indigo-800 cursor-pointer"
                          >
                            <Layers className="w-3 h-3" />
                            <span>
                              ¿Hacia dónde se fue? ({shares.length})
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-800">
                          {row.isUniversal ? 'Todas las Empresas' : row.companyName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.accountName || (row.kind === 'credito_bancario' ? 'Independiente (sin cuenta)' : '—')}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                        <div className="font-bold">${fmt(totalDebtVal)}</div>
                        {row.kind === 'prestamo' && analytics && (
                          <div className="mt-0.5 space-y-0.5">
                            <div
                              className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-sans font-bold ${
                                analytics.unallocatedCash > 0.01
                                  ? 'bg-[#00ABD0]/15 text-[#08264A] border border-[#00ABD0]/40'
                                  : 'bg-slate-100 text-slate-500 border border-slate-200'
                              }`}
                            >
                              Queda: ${fmt(analytics.unallocatedCash)}
                            </div>
                            {analytics.totalTrackedSpent > 0 && (
                              <div className="text-[10px] text-slate-500 font-sans">
                                Ejercido: ${fmt(analytics.totalTrackedSpent)}
                              </div>
                            )}
                          </div>
                        )}
                        {row.kind === 'credito_bancario' && (row.directCardCharges || 0) > 0 && (
                          <div className="text-[10px] text-indigo-700 font-semibold font-sans">
                            +${fmt(row.directCardCharges || 0)} en gastos
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        ${fmt(row.paidAmount)}
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums font-black text-[#08264A] bg-slate-50/70">
                        ${fmt(row.remainingAmount)}
                      </td>

                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {row.status === 'activo' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                            Vigente
                          </span>
                        )}
                        {row.status === 'liquidado' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            Liquidado
                          </span>
                        )}
                        {row.status === 'pendiente_autorizacion' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-orange-50 text-orange-800 border border-orange-200 text-[10px] font-bold">
                            <Clock className="w-3 h-3" />
                            Por Autorizar
                          </span>
                        )}
                        {row.status === 'rechazado' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                            <XCircle className="w-3 h-3" />
                            Rechazado
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {row.status === 'pendiente_autorizacion' && isAdmin && isAct && !isReadOnlyUser && (
                            <>
                              <button
                                type="button"
                                onClick={() => approveLoanDirect(row.id)}
                                title="Autorizar solicitud"
                                className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded-lg cursor-pointer"
                              >
                                Autorizar
                              </button>
                              <button
                                type="button"
                                onClick={() => rejectLoanDirect(row.id)}
                                title="Rechazar solicitud"
                                className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold rounded-lg cursor-pointer"
                              >
                                Rechazar
                              </button>
                            </>
                          )}

                          {row.status === 'activo' && row.remainingAmount > 0 && isAct && !isReadOnlyUser && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayingLoanId(payingLoanId === row.id ? null : row.id);
                                setPaymentAmount(String(row.remainingAmount));
                                setPaymentProjectId(row.projectId || '');
                                const loanCompanyAccounts = activeAccounts.filter(
                                  (a) => a.companyId === row.companyId
                                );
                                const defaultAcc =
                                  row.accountId && loanCompanyAccounts.some((a) => a.id === row.accountId)
                                    ? row.accountId
                                    : loanCompanyAccounts[0]?.id || '';
                                setPaymentDeductAccountId(
                                  isAdmin
                                    ? loanCompanyAccounts.some((a) => a.id === row.accountId)
                                      ? row.accountId || ''
                                      : ''
                                    : defaultAcc
                                );
                              }}
                              className="px-2 py-1 bg-slate-900 hover:bg-black text-white text-[10px] font-bold rounded-lg cursor-pointer"
                            >
                              + Abonar
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setViewingLoan(row)}
                            title="Ver ficha y exportar"
                            className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {canModifyLoan ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleStartEdit(row)}
                                title="Editar préstamo / tarjeta"
                                className="p-1.5 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => toggleLoanCreditActive(row.id)}
                                title={isAct ? 'Desactivar registro' : 'Reactivar registro'}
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
                                onClick={() => setDeletingLoan(row)}
                                title="Eliminar registro"
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <span
                              title={
                                isReadOnlyUser
                                  ? 'Usuario en modo Solo Consulta.'
                                  : 'Autorizado por Admin: solo el rol Admin puede editar, desactivar o eliminar este préstamo.'
                              }
                              className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-lg text-slate-400 bg-slate-100 text-[10px] font-semibold"
                            >
                              <Lock className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>

                    {/* Expandable "¿Hacia dónde se fue?" Breakdown */}
                    {isExpanded && analytics && (
                      <tr className="bg-indigo-50/50">
                        <td colSpan={10} className="px-5 py-3.5">
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-[11px] font-black text-indigo-950 uppercase tracking-wide flex items-center gap-1.5">
                                <Layers className="w-3.5 h-3.5 text-indigo-600" />
                                <span>
                                  Desglose de destino · ¿En qué obras / gastos se usó "{row.title}"?
                                </span>
                              </div>
                              {analytics.unallocatedCash > 0.01 && (
                                <span className="px-2 py-0.5 rounded-lg bg-white border border-indigo-200 text-[11px] font-bold text-slate-700 font-mono">
                                  Sin asignar en gastos aún: ${fmt(analytics.unallocatedCash)}
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                              {shares.map((sh) => (
                                <div
                                  key={`${sh.companyId || 'CO'}::${sh.projectId || 'GENERAL'}`}
                                  className="bg-white border border-indigo-200/80 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-xs font-black text-slate-900 truncate">
                                        {sh.projectName}
                                      </span>
                                      {row.isUniversal && sh.companyName && (
                                        <span className="px-1.5 py-0.2 rounded bg-slate-100 border border-slate-200 text-[9px] font-bold text-slate-700">
                                          {sh.companyName}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-slate-500 mt-0.5">
                                      Usado: <strong className="font-mono">${fmt(sh.spentAmount)}</strong> · Abonado:{' '}
                                      <strong className="font-mono text-emerald-700">${fmt(sh.allocatedPaid)}</strong>
                                      {sh.expenseCount > 0 ? ` · ${sh.expenseCount} mov.` : ''}
                                    </div>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <div className="text-xs font-mono font-black text-indigo-900">
                                      ${fmt(sh.remainingOwed)}
                                    </div>
                                    <div className="text-[10px] font-bold text-slate-400">
                                      Debe obra
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}

                    {payingLoanId === row.id && !isReadOnlyUser && (
                      <tr className="bg-amber-50/70">
                        <td colSpan={10} className="px-4 py-3">
                          <div className="flex flex-wrap items-end gap-3">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-700 mb-1">
                                Monto del Abono (Pendiente: ${fmt(row.remainingAmount)})
                              </label>
                              <CurrencyInput
                                min={0.01}
                                value={paymentAmount}
                                onChange={(v) => setPaymentAmount(v)}
                                maxTextSize="sm"
                                className="w-44 min-w-[160px] px-2.5 py-1.5 font-bold bg-white border border-amber-400 rounded-lg"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-700 mb-1">
                                {isAdmin
                                  ? `Descontar de Cuenta${row.isUniversal ? ' (Cualquier Empresa)' : ` de ${row.companyName}`} (Opcional)`
                                  : `Cuenta${row.isUniversal ? '' : ` de ${row.companyName}`} (Obligatoria) *`}
                              </label>
                              <select
                                value={paymentDeductAccountId}
                                onChange={(e) => setPaymentDeductAccountId(e.target.value)}
                                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg cursor-pointer"
                              >
                                {isAdmin ? (
                                  <option value="">-- Solo registrar abono sin descontar cuenta --</option>
                                ) : (
                                  <option value="">-- Selecciona cuenta --</option>
                                )}
                                {activeAccounts
                                  .filter(
                                    (a) =>
                                      row.isUniversal
                                        ? selectedCompanyFilter === 'ALL' || a.companyId === selectedCompanyFilter
                                        : a.companyId === row.companyId
                                  )
                                  .map((a) => (
                                    <option key={a.id} value={a.id}>
                                      {a.name} [{a.type === 'banco' ? 'Banco' : 'Efectivo'}]
                                      {row.isUniversal ? ` · ${a.companyName}` : ''} (Saldo ${fmt(a.currentBalance)})
                                    </option>
                                  ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-700 mb-1">
                                Aplicar abono a Obra (Opcional)
                              </label>
                              <select
                                value={paymentProjectId}
                                onChange={(e) => setPaymentProjectId(e.target.value)}
                                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg cursor-pointer"
                              >
                                <option value="">-- General / Proporcional --</option>
                                {activeProjects.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex-1 min-w-[160px]">
                              <label className="block text-[10px] font-bold text-slate-700 mb-1">
                                Nota / Referencia
                              </label>
                              <input
                                type="text"
                                value={paymentNotes}
                                onChange={(e) => setPaymentNotes(e.target.value)}
                                placeholder="Ej. Parcialidad 2 / Pago mensual tarjeta"
                                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                              />
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={!isAdmin && !paymentDeductAccountId}
                                onClick={() => handleConfirmPayment(row)}
                                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold rounded-lg cursor-pointer"
                              >
                                {isAdmin ? 'Aplicar Abono' : 'Solicitar Abono al Admin'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setPayingLoanId(null)}
                                className="p-1.5 bg-white border border-slate-300 text-slate-600 rounded-lg cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {filteredLoans.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400">
                    No se encontraron préstamos o créditos con los filtros aplicados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Detail Modal */}
      {viewingLoan && (
        <RecordDetailModal
          isOpen={true}
          onClose={() => setViewingLoan(null)}
          title={
            viewingLoan.kind === 'prestamo'
              ? 'Ficha de Préstamo'
              : 'Ficha de Tarjeta / Crédito Bancario'
          }
          subtitle={viewingLoan.title}
          filename={`CDO_Prestamo_${viewingLoan.id}`}
          isActive={viewingLoan.isActive !== false}
          extraBadge={statusLabel(viewingLoan.status)}
          fields={[
            {
              label: 'Tipo',
              value: viewingLoan.kind === 'prestamo' ? 'Préstamo' : 'Tarjeta / Crédito Bancario',
            },
            { label: 'Banco / Acreedor', value: viewingLoan.institution },
            { label: 'Tarjeta (4 dígitos)', value: viewingLoan.cardLast4 ? `*${viewingLoan.cardLast4}` : '—' },
            { label: 'Fecha de Solicitud', value: viewingLoan.date },
            { label: 'Fecha de Vencimiento', value: viewingLoan.dueDate || '—' },
            { label: 'Empresa / Alcance', value: viewingLoan.isUniversal ? 'Universal (Todas las Empresas)' : viewingLoan.companyName },
            { label: 'Proyecto / Obra', value: viewingLoan.projectName || 'Operación General' },
            { label: 'Cliente Asociado', value: viewingLoan.clientName || '—' },
            {
              label: 'Cuenta Vinculada (Banco o Efectivo)',
              value: viewingLoan.accountName
                ? `${viewingLoan.accountName}${viewingLoan.depositToAccount ? ' (Sumado a saldo)' : ''}`
                : 'Independiente (sin cuenta vinculada)',
            },
            { label: 'Monto Inicial / Original', value: `$${fmt(viewingLoan.originalAmount)}` },
            ...(viewingLoan.kind === 'prestamo' && loanAnalyticsById[viewingLoan.id]
              ? [
                  {
                    label: 'Disponible del Préstamo (Sin ejercer)',
                    value: `$${fmt(loanAnalyticsById[viewingLoan.id].unallocatedCash)}`,
                    highlight: true,
                  },
                ]
              : []),
            ...((viewingLoan.directCardCharges || 0) > 0
              ? [{ label: 'Cargos Directos en Egresos', value: `+$${fmt(viewingLoan.directCardCharges || 0)}` }]
              : []),
            {
              label: 'Deuda Total Acumulada',
              value: `$${fmt(viewingLoan.totalDebt ?? viewingLoan.originalAmount)}`,
              highlight: true,
            },
            { label: 'Total Abonado', value: `$${fmt(viewingLoan.paidAmount)}` },
            { label: 'Saldo Pendiente por Pagar', value: `$${fmt(viewingLoan.remainingAmount)}`, highlight: true },
            ...((loanAnalyticsById[viewingLoan.id]?.projectShares || []).length > 0
              ? [
                  {
                    label: '¿Hacia dónde se fue?',
                    value: loanAnalyticsById[viewingLoan.id].projectShares
                      .map(
                        (s) =>
                          `${s.projectName}: Usado $${fmt(s.spentAmount)} · Pendiente $${fmt(s.remainingOwed)}`
                      )
                      .join(' | '),
                  },
                ]
              : []),
            { label: 'Solicitado Por', value: viewingLoan.requestedByName || '—' },
            {
              label: 'Origen',
              value: viewingLoan.sourceExpenseId ? 'Sincronizado desde Egresos' : 'Registro directo',
            },
          ]}
          notes={viewingLoan.notes}
          onEdit={
            !isReadOnlyUser &&
            (isAdmin || (viewingLoan.status !== 'activo' && viewingLoan.status !== 'liquidado'))
              ? () => handleStartEdit(viewingLoan)
              : undefined
          }
          onToggleActive={
            !isReadOnlyUser &&
            (isAdmin || (viewingLoan.status !== 'activo' && viewingLoan.status !== 'liquidado'))
              ? () => toggleLoanCreditActive(viewingLoan.id)
              : undefined
          }
          onDelete={
            !isReadOnlyUser &&
            (isAdmin || (viewingLoan.status !== 'activo' && viewingLoan.status !== 'liquidado'))
              ? () => setDeletingLoan(viewingLoan)
              : undefined
          }
        />
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmActionModal
        isOpen={Boolean(deletingLoan)}
        title="¿Eliminar préstamo / crédito?"
        description={
          deletingLoan
            ? `Se eliminará permanentemente "${deletingLoan.title}" (${deletingLoan.institution}) por $${fmt(deletingLoan.originalAmount)} de Supabase.`
            : ''
        }
        warningNotice={
          deletingLoan?.sourceExpenseId
            ? 'Este registro se originó desde el módulo de Egresos: al eliminarlo, también se eliminará el egreso vinculado y se recalculará automáticamente el saldo bancario.'
            : undefined
        }
        confirmLabel="Sí, eliminar"
        onConfirm={() => {
          if (deletingLoan) {
            deleteLoanCredit(deletingLoan.id);
            if (editingId === deletingLoan.id) resetForm();
          }
          setDeletingLoan(null);
        }}
        onCancel={() => setDeletingLoan(null)}
      />
    </div>
  );
};
