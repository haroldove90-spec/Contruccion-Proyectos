import React, { useEffect, useMemo, useState } from 'react';
import { useCOD, CODIncome, getDisplayTrackingFolio } from '../../context/CODContext';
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
  CheckCircle2,
  Trash2,
  Building2,
  Landmark,
  Calculator,
  Users,
  FolderKanban,
  Edit3,
  Plus,
  X,
  Eye,
  Power,
  FileSpreadsheet,
  FileText,
  Lock,
  ArrowLeft,
  Paperclip,
  Copy,
  Check,
} from 'lucide-react';

const fmt = (n: number) =>
  n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const CODIngresosView: React.FC = () => {
  const {
    currentUser,
    visibleCompanies,
    isReadOnlyUser,
    clients,
    accounts,
    costCenters,
    concepts,
    incomes,
    selectedCompanyFilter,
    pendingAction,
    setPendingAction,
    clearPendingAction,
    returnToProjectId,
    setReturnToProjectId,
    setSelectedProjectId,
    setActiveModule,
    addIncome,
    updateIncome,
    toggleIncomeActive,
    deleteIncome,
    addClient,
    addCostCenter,
    addAccount,
    addConcept,
    deleteConcept,
  } = useCOD();

  const isAdmin = currentUser?.role === 'admin';
  const companies = visibleCompanies;

  const [quickConceptScope, setQuickConceptScope] = useState<'company' | 'universal'>('company');

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [concept, setConcept] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [clientId, setClientId] = useState('');
  const [projectId, setProjectId] = useState('');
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
  const [subtotalInput, setSubtotalInput] = useState('');
  const [amountInputType, setAmountInputType] = useState<'sin_iva' | 'con_iva' | 'exento'>('sin_iva');
  const [invoiceFolio, setInvoiceFolio] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [receiptName, setReceiptName] = useState('');
  const [filter, setFilter] = useState<AdvancedFilterState>(INITIAL_ADVANCED_FILTER);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'active' | 'inactive'>('ALL');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lastCreatedFolio, setLastCreatedFolio] = useState<string | null>(null);
  const [copiedFolio, setCopiedFolio] = useState<string | null>(null);
  const [viewingIncome, setViewingIncome] = useState<CODIncome | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<{
    url: string;
    name?: string;
    title: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CODIncome | null>(null);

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

  const incomeConcepts = useMemo(
    () =>
      concepts.filter(
        (c) =>
          c.kind === 'ingreso' &&
          c.isActive !== false &&
          (!c.companyId || !companyId || c.companyId === companyId)
      ),
    [concepts, companyId]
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
        // Only preserve legacy mismatched account while editing that exact historical record
        return Boolean(editingId) && a.id === accountId;
      }),
    [accounts, companyId, accountId, editingId]
  );
  const effectiveFilterCompanyId =
    companyId || (selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : '');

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
  const selectableProjects = useMemo(
    () =>
      costCenters.filter((p) => {
        if (Boolean(editingId) && p.id === projectId) return true;
        if (p.isActive === false) return false;
        // Always scope projects to the active form Empresa
        if (effectiveFilterCompanyId && p.companyId && p.companyId !== effectiveFilterCompanyId) {
          return false;
        }
        return true;
      }),
    [costCenters, projectId, effectiveFilterCompanyId, editingId]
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
        ? costCenters
        : costCenters.filter((p) => !p.companyId || p.companyId === selectedCompanyFilter),
    [costCenters, selectedCompanyFilter]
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
  }, [accountId, accounts, companyId, editingId]);

  useEffect(() => {
    if (projectId && !selectableProjects.some((p) => p.id === projectId)) {
      setProjectId('');
    }
  }, [projectId, selectableProjects]);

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

  // Quick-add inline drawers
  const [quickAdd, setQuickAdd] = useState<'client' | 'project' | 'account' | 'concept' | null>(null);
  const [quickText, setQuickText] = useState('');
  const [quickInitialBal, setQuickInitialBal] = useState('0');

  const parsedAmount = useMemo(() => {
    const parsed = parseFloat(subtotalInput);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [subtotalInput]);

  const { numericSubtotal, calculatedIva, calculatedTotal } = useMemo(() => {
    const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
    if (amountInputType === 'exento') {
      const exactAmt = r2(parsedAmount);
      return { numericSubtotal: exactAmt, calculatedIva: 0, calculatedTotal: exactAmt };
    }
    if (amountInputType === 'con_iva') {
      const exactTot = r2(parsedAmount);
      const calcSub = r2(exactTot / 1.16);
      const calcIva = r2(exactTot - calcSub);
      return { numericSubtotal: calcSub, calculatedIva: calcIva, calculatedTotal: exactTot };
    }
    const calcSub = r2(parsedAmount);
    const calcIva = r2(calcSub * 0.16);
    const calcTot = r2(calcSub + calcIva);
    return { numericSubtotal: calcSub, calculatedIva: calcIva, calculatedTotal: calcTot };
  }, [parsedAmount, amountInputType]);

  const handleCompanyChange = (newCompanyId: string) => {
    setCompanyId(newCompanyId);
    const matchingAccount = accounts.find(
      (a) => a.companyId === newCompanyId && a.isActive !== false
    );
    setAccountId(matchingAccount?.id || '');
  };

  const handleProjectChange = (newProjId: string) => {
    setProjectId(newProjId);
    const proj = costCenters.find((p) => p.id === newProjId);
    if (proj?.clientId) setClientId(proj.clientId);
    if (proj?.companyId && !isCompanyLocked) handleCompanyChange(proj.companyId);
  };

  const handleQuickAddSave = () => {
    if (!quickText.trim()) return;
    const resolvedCompanyId = companyId || selectableCompanies[0]?.id || '';
    if (quickAdd === 'client') {
      const created = addClient(quickText, undefined, undefined, resolvedCompanyId || undefined);
      setClientId(created.id);
    } else if (quickAdd === 'project') {
      const created = addCostCenter(quickText, resolvedCompanyId || undefined, clientId || undefined);
      setProjectId(created.id);
    } else if (quickAdd === 'account') {
      if (!resolvedCompanyId) {
        setFeedback('Primero da de alta al menos una Empresa en Catálogos antes de crear una cuenta.');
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
      const created = addConcept(quickText, 'ingreso', targetCompanyId);
      setConcept((prev) => (prev ? prev : created.name));
    }
    setQuickText('');
    setQuickInitialBal('0');
    setQuickAdd(null);
  };

  const resetForm = () => {
    setEditingId(null);
    setConcept('');
    setSubtotalInput('');
    setProjectId('');
    setClientId('');
    setInvoiceFolio('');
    setReceiptUrl('');
    setReceiptName('');
  };

  const handleStartEdit = (row: CODIncome) => {
    setEditingId(row.id);
    setConcept(row.concept);
    setDate(row.date);
    setCompanyId(row.companyId);
    setAccountId(row.accountId);
    setProjectId(row.projectId || '');
    setClientId(row.clientId || '');
    setAmountInputType(row.iva === 0 ? 'exento' : 'con_iva');
    setSubtotalInput(String(row.total));
    setInvoiceFolio(row.invoiceFolio || '');
    setReceiptUrl(row.receiptUrl || '');
    setReceiptName(row.receiptName || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Consume quick-create or edit jump triggered from Project Dossier
  useEffect(() => {
    if (!pendingAction) return;
    if (pendingAction.type === 'new_income') {
      resetForm();
      handleProjectChange(pendingAction.projectId);
      clearPendingAction();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (pendingAction.type === 'edit_income') {
      const target = incomes.find((i) => i.id === pendingAction.recordId);
      if (target) {
        handleStartEdit(target);
      }
      clearPendingAction();
    }
  }, [pendingAction, incomes, clearPendingAction]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedCompanyId = companyId || selectableCompanies[0]?.id || '';
    const resolvedAccountId = accountId || selectableAccounts[0]?.id || '';
    const selectedAcc = accounts.find((a) => a.id === resolvedAccountId);
    if (!concept.trim() || numericSubtotal <= 0 || !resolvedCompanyId || !resolvedAccountId) return;
    if (!editingId && selectedAcc && selectedAcc.companyId !== resolvedCompanyId) {
      setFeedback('La cuenta seleccionada no pertenece a la Empresa elegida. Elige una cuenta de la misma Empresa.');
      return;
    }

    const isExempt = amountInputType === 'exento';
    const payload = {
      concept,
      date,
      companyId: resolvedCompanyId,
      subtotal: numericSubtotal,
      exactTotal: amountInputType === 'con_iva' || isExempt ? calculatedTotal : undefined,
      taxExempt: isExempt,
      accountId: resolvedAccountId,
      projectId: projectId || undefined,
      clientId: clientId || undefined,
      invoiceFolio: invoiceFolio.trim() || undefined,
      receiptUrl: receiptUrl.trim() || undefined,
      receiptName: receiptName.trim() || undefined,
    };

    const taxTag = isExempt ? 'Sin IVA (0%)' : 'c/IVA';
    if (editingId) {
      updateIncome(editingId, payload);
      setLastCreatedFolio(null);
      setFeedback(`Ingreso actualizado con recálculo automático: Total $${fmt(calculatedTotal)} (${taxTag}).`);
      resetForm();
    } else {
      const created = addIncome(payload);
      const folio = getDisplayTrackingFolio('I', created);
      setLastCreatedFolio(folio);
      setFeedback(
        `Ingreso ${folio} guardado: +$${fmt(created.total)} (${taxTag}) depositado en ${created.accountName} (${created.companyName}).`
      );
      resetForm();
    }
  };

  const allowedCompanyIdSet = useMemo(() => new Set(companies.map((c) => c.id)), [companies]);

  const filteredIncomes = useMemo(() => {
    return incomes.filter((item) => {
      if (!allowedCompanyIdSet.has(item.companyId)) return false;
      if (selectedCompanyFilter !== 'ALL' && item.companyId !== selectedCompanyFilter) {
        return false;
      }
      const isAct = item.isActive !== false;
      if (activeFilter === 'active' && !isAct) return false;
      if (activeFilter === 'inactive' && isAct) return false;
      const trackFolio = getDisplayTrackingFolio('I', item);
      const searchableText = [
        trackFolio,
        `#${item.movNumber}`,
        String(item.movNumber),
        item.invoiceFolio || '',
        item.concept,
        item.clientName || '',
        item.projectName || '',
        item.companyName,
        item.accountName,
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
  }, [incomes, selectedCompanyFilter, activeFilter, filter]);

  const totals = useMemo(() => {
    return filteredIncomes
      .filter((i) => i.isActive !== false)
      .reduce(
        (acc, i) => ({
          subtotal: acc.subtotal + i.subtotal,
          iva: acc.iva + i.iva,
          total: acc.total + i.total,
          activeCount: acc.activeCount + 1,
        }),
        { subtotal: 0, iva: 0, total: 0, activeCount: 0 }
      );
  }, [filteredIncomes]);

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
    filename: 'CDO_Ingresos',
    sheetName: 'Ingresos',
    title: `Registro Centralizado de Ingresos · ${activeCompanyScopeLabel}`,
    subtitle: `${filteredIncomes.length} movimientos listados (${totals.activeCount} activos)`,
    kpis: [
      { label: 'Registros Activos', value: String(totals.activeCount) },
      { label: 'Subtotal s/IVA', value: `$${fmt(totals.subtotal)}` },
      { label: 'IVA (16%)', value: `$${fmt(totals.iva)}` },
      { label: 'Total c/IVA', value: `$${fmt(totals.total)}` },
    ],
    columns: [
      { header: 'Folio Seg.', key: 'trackingFolio', align: 'center' as const, width: 14 },
      { header: 'Folio / Factura', key: 'invoiceFolio', width: 16 },
      { header: 'Fecha', key: 'date', width: 12 },
      { header: 'Concepto', key: 'concept', width: 28 },
      { header: 'Cliente', key: 'clientName', width: 22 },
      { header: 'Proyecto', key: 'projectName', width: 22 },
      { header: 'Empresa', key: 'companyName', width: 20 },
      { header: 'Monto s/IVA', key: 'subtotal', format: 'currency' as const, width: 15 },
      { header: 'IVA (16%)', key: 'iva', format: 'currency' as const, width: 14 },
      { header: 'Total c/IVA', key: 'total', format: 'currency' as const, width: 16 },
      { header: 'Cuenta Depósito', key: 'accountName', width: 18 },
      { header: 'Estado', key: 'estado', align: 'center' as const, width: 12 },
    ],
    rows: filteredIncomes.map((r) => ({
      trackingFolio: getDisplayTrackingFolio('I', r),
      invoiceFolio: r.invoiceFolio || '—',
      date: r.date,
      concept: r.concept,
      clientName: r.clientName || '—',
      projectName: r.projectName || '—',
      companyName: r.companyName,
      subtotal: r.subtotal,
      iva: r.iva,
      total: r.total,
      accountName: r.accountName,
      estado: r.isActive === false ? 'Inactivo' : 'Activo',
    })),
    summaryRow: {
      trackingFolio: '',
      concept: `TOTALES ACTIVOS (${totals.activeCount})`,
      subtotal: totals.subtotal,
      iva: totals.iva,
      total: totals.total,
    },
    orientation: 'landscape' as const,
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
            Módulo de Ingresos
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Captura Monto s/IVA (+16%), c/IVA o 0% (Sin IVA), selecciona Cliente, Proyecto opcional, Empresa y Cuenta de Depósito (Banco o Efectivo)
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

      {/* Registration / Edit Form Card */}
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
              <PlusCircle className="w-4 h-4 text-emerald-600" />
            )}
            <h2 className="text-sm font-black text-slate-900 uppercase tracking-wide">
              {editingId ? 'Editando Ingreso Registrado' : 'Registrar Nuevo Cobro / Ingreso'}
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
            <span className="text-[11px] font-mono font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg">
              Sincroniza Bancos y Resumen
            </span>
          </div>
        </div>

        {/* Concept Quick Suggestions (v3.6: Empresa-scoped + inline delete + manage shortcut) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-500 mr-1">Conceptos rápidos:</span>
          {incomeConcepts.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center rounded-lg bg-slate-100 border border-slate-200 overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setConcept(c.name)}
                title={c.companyId ? 'Concepto exclusivo de esta Empresa' : 'Concepto Universal'}
                className="px-2.5 py-1 text-[11px] font-semibold hover:bg-emerald-50 hover:text-emerald-800 text-slate-700 transition-colors cursor-pointer"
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
                  : quickAdd === 'project'
                  ? 'Nuevo Proyecto / Obra:'
                  : quickAdd === 'account'
                  ? 'Nueva Cuenta (Banco o Efectivo):'
                  : 'Nuevo Concepto de Ingreso:'}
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

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Concepto / Descripción *
            </label>
            <input
              type="text"
              required
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
              placeholder="Ej. Estimación 2 - Obra Juárez 150"
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
                <Users className="w-3.5 h-3.5 text-slate-500" />
                <span>Cliente</span>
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
              <option value="">-- Seleccionar cliente --</option>
              {selectableClients.map((cli) => (
                <option key={cli.id} value={cli.id}>
                  {cli.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
                <FolderKanban className="w-3.5 h-3.5 text-slate-500" />
                <span>Proyecto / Obra</span>
              </label>
              <button
                type="button"
                onClick={() => setQuickAdd(quickAdd === 'project' ? null : 'project')}
                className="text-[10px] font-bold text-amber-700 hover:underline cursor-pointer"
              >
                + Nuevo
              </button>
            </div>
            <select
              value={projectId}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white cursor-pointer"
            >
              <option value="">-- Sin obra / Operación General --</option>
              {selectableProjects.map((obra) => (
                <option key={obra.id} value={obra.id}>
                  {obra.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Fecha *
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white font-mono"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
              <Building2 className="w-3.5 h-3.5 text-slate-500" />
              <span>Empresa *</span>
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

          <div className="md:col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
                <Landmark className="w-3.5 h-3.5 text-slate-500" />
                <span>Cuenta Depósito (Banco o Efectivo) *</span>
              </label>
              <button
                type="button"
                onClick={() => setQuickAdd(quickAdd === 'account' ? null : 'account')}
                className="text-[10px] font-bold text-amber-700 hover:underline cursor-pointer"
              >
                + Cuenta
              </button>
            </div>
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
          </div>

          <div className="md:col-span-2 lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 shrink-0">
                  <Calculator className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Monto *</span>
                </label>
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
                        ? 'bg-emerald-700 text-white'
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
                value={subtotalInput}
                onChange={(v) => setSubtotalInput(v)}
                placeholder="0.00"
                maxTextSize="sm"
                className="w-full px-3 py-2 font-bold text-slate-900 bg-white border-2 border-emerald-400 rounded-xl focus:outline-hidden focus:border-emerald-600"
              />
            </div>

            <div className="min-w-0 bg-slate-900 text-white rounded-xl px-4 py-2.5 flex flex-col justify-center">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                <span className="truncate">
                  {amountInputType === 'exento'
                    ? 'IVA 0% (Sin IVA):'
                    : amountInputType === 'con_iva'
                    ? 'Subtotal s/IVA:'
                    : 'IVA (16%):'}
                </span>
                <span className="font-mono tabular-nums font-semibold whitespace-nowrap shrink-0">
                  $
                  {fmt(
                    amountInputType === 'exento'
                      ? 0
                      : amountInputType === 'con_iva'
                      ? numericSubtotal
                      : calculatedIva
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-black text-amber-400 mt-1">
                <span className="truncate">Total a Depositar:</span>
                <span className="font-mono tabular-nums whitespace-nowrap shrink-0">${fmt(calculatedTotal)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Folio / Factura / Referencia + Digital Receipt Attachment */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-start">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Folio / No. Factura / Nota / Ref. (Opcional)
            </label>
            <input
              type="text"
              value={invoiceFolio}
              onChange={(e) => setInvoiceFolio(e.target.value)}
              placeholder="Ej. FAC-1042, Nota 25, SPEI-8821"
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

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          {feedback ? (
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{feedback}</span>
              {lastCreatedFolio && (
                <button
                  type="button"
                  onClick={() => handleCopyFolio(lastCreatedFolio)}
                  title="Copia este folio para ponerlo en la referencia o concepto de tu banco"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#08264A] hover:bg-black text-[#00ABD0] font-mono text-[11px] font-black rounded-lg cursor-pointer"
                >
                  {copiedFolio === lastCreatedFolio ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>¡Copiado {lastCreatedFolio}!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar Folio Banco: {lastCreatedFolio}</span>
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
          ) : selectableCompanies.length === 0 || selectableAccounts.length === 0 ? (
            <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
              Da de alta al menos una Empresa (Catálogos) y una Cuenta (Banco o Efectivo) para poder registrar ingresos.
            </span>
          ) : (
            <span className="text-[11px] text-slate-500">
              {amountInputType === 'exento'
                ? 'Modo 0% (Sin IVA): Se guarda sin impuesto (IVA = $0.00, Total = Monto capturado).'
                : amountInputType === 'sin_iva'
                ? 'Modo s/IVA: IVA (16%) = Monto × 0.16 · Total c/IVA = Monto + IVA'
                : 'Modo c/IVA: Desglose exacto automático de Subtotal s/IVA e IVA (16%) desde el depósito total'}
            </span>
          )}

          <button
            type="submit"
            disabled={!companyId || !accountId || selectableCompanies.length === 0 || selectableAccounts.length === 0}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{editingId ? 'Guardar Cambios del Ingreso' : 'Registrar Ingreso y Abonar a Cuenta'}</span>
          </button>
        </div>
      </form>
      )}

      {/* Centralized Incomes Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
          <h2 className="text-sm font-black text-[#08264A] uppercase tracking-wide">
            REGISTRO CENTRALIZADO DE INGRESOS ({filteredIncomes.length})
          </h2>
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

        <AdvancedFilterBar
          filter={filter}
          onChange={setFilter}
          projects={filterBarProjects}
          clients={filterBarClients}
          includeUnassignedProject
          unassignedProjectLabel="Sin obra / Operación General"
          placeholder="Buscar concepto, folio/factura, cliente, proyecto, Empresa, cuenta..."
          extraSlot={
            <select
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value as 'ALL' | 'active' | 'inactive')}
              className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-lg cursor-pointer"
            >
              <option value="ALL">Todos (Activos e Inactivos)</option>
              <option value="active">Solo Activos</option>
              <option value="inactive">Solo Inactivos</option>
            </select>
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#08264A] text-white">
                <th className="py-3 px-3 text-left font-bold whitespace-nowrap">Folio Seg.</th>
                <th className="py-3 px-3 text-left font-bold min-w-[200px]">Concepto / Cliente / Proyecto</th>
                <th className="py-3 px-3 text-left font-bold whitespace-nowrap">Fecha</th>
                <th className="py-3 px-3 text-left font-bold min-w-[150px]">Empresa</th>
                <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Monto s/IVA</th>
                <th className="py-3 px-3 text-right font-bold whitespace-nowrap">IVA (16%)</th>
                <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Total c/IVA</th>
                <th className="py-3 px-3 text-left font-bold min-w-[130px]">Cuenta Depósito</th>
                <th className="py-3 px-3 text-center font-bold whitespace-nowrap">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredIncomes.map((row) => {
                const isAct = row.isActive !== false;
                const trackFolio = getDisplayTrackingFolio('I', row);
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
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 font-mono text-[11px] font-black text-emerald-900 cursor-pointer"
                      >
                        <span>{trackFolio}</span>
                        {copiedFolio === trackFolio ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3 text-emerald-700/70" />
                        )}
                      </button>
                      <div className="text-[9px] font-mono text-slate-400 mt-0.5">Mov #{row.movNumber}</div>
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-900">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={!isAct ? 'line-through text-slate-500' : ''}>{row.concept}</span>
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
                      {(row.clientName || row.projectName) && (
                        <div className="text-[10px] text-slate-500 font-normal mt-0.5">
                          {row.clientName ? `Cliente: ${row.clientName}` : ''}
                          {row.clientName && row.projectName ? ' · ' : ''}
                          {row.projectName ? `Proyecto: ${row.projectName}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="py-3 px-3 text-slate-700 font-medium">{row.companyName}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                      ${fmt(row.subtotal)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      ${fmt(row.iva)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">
                      ${fmt(row.total)}
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-800">{row.accountName}</td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {row.receiptUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewReceipt({
                                url: row.receiptUrl!,
                                name: row.receiptName,
                                title: `Comprobante · Ingreso #${row.movNumber}`,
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
                          onClick={() => setViewingIncome(row)}
                          title="Ver detalle / Exportar ficha"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {!isReadOnlyUser && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(row)}
                              title="Editar ingreso"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleIncomeActive(row.id)}
                              title={isAct ? 'Desactivar ingreso' : 'Reactivar ingreso'}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isAct
                                  ? 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                                  : 'text-emerald-600 hover:bg-emerald-50'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                            {isAdmin ? (
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(row)}
                                title="Eliminar ingreso"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <span
                                title="Solo el rol Admin puede eliminar ingresos permanentemente"
                                className="inline-flex items-center p-1.5 rounded-lg text-slate-300"
                              >
                                <Lock className="w-3 h-3" />
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredIncomes.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400 text-xs">
                    No hay ingresos registrados. Utiliza el formulario superior para capturar el primero.
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
                <td colSpan={4} className="py-3 px-3 text-right uppercase text-[11px]">
                  Totales Activos ({totals.activeCount} de {filteredIncomes.length})
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  ${fmt(totals.subtotal)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  ${fmt(totals.iva)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-800">
                  ${fmt(totals.total)}
                </td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {viewingIncome && (
        <RecordDetailModal
          isOpen={true}
          onClose={() => setViewingIncome(null)}
          title={`Ingreso ${getDisplayTrackingFolio('I', viewingIncome)}`}
          subtitle={viewingIncome.concept}
          filename={`CDO_Ingreso_${getDisplayTrackingFolio('I', viewingIncome)}`}
          isActive={viewingIncome.isActive !== false}
          fields={[
            {
              label: 'Folio de Seguimiento (Cruce Banco)',
              value: getDisplayTrackingFolio('I', viewingIncome),
              highlight: true,
            },
            { label: 'No. Movimiento Interno', value: `#${viewingIncome.movNumber}` },
            { label: 'Folio / Factura / Nota / Ref.', value: viewingIncome.invoiceFolio || 'Sin folio externo' },
            { label: 'Fecha', value: viewingIncome.date },
            { label: 'Concepto', value: viewingIncome.concept },
            { label: 'Empresa', value: viewingIncome.companyName },
            { label: 'Cliente', value: viewingIncome.clientName || 'Sin cliente' },
            { label: 'Proyecto / Obra', value: viewingIncome.projectName || 'Operación General / Sin obra' },
            { label: 'Cuenta de Depósito', value: viewingIncome.accountName },
            { label: 'Monto s/IVA', value: `$${fmt(viewingIncome.subtotal)}` },
            { label: 'IVA (16%)', value: `$${fmt(viewingIncome.iva)}` },
            { label: 'Total c/IVA', value: `$${fmt(viewingIncome.total)}`, highlight: true },
          ]}
          onEdit={!isReadOnlyUser ? () => handleStartEdit(viewingIncome) : undefined}
          onToggleActive={!isReadOnlyUser ? () => toggleIncomeActive(viewingIncome.id) : undefined}
          onDelete={isAdmin ? () => setConfirmDelete(viewingIncome) : undefined}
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
        title="Eliminar Ingreso"
        description={
          confirmDelete
            ? `¿Deseas eliminar permanentemente el Ingreso #${confirmDelete.movNumber} ("${confirmDelete.concept}") por $${fmt(confirmDelete.total)} de Supabase?`
            : ''
        }
        onConfirm={() => {
          if (confirmDelete) {
            deleteIncome(confirmDelete.id);
            setConfirmDelete(null);
          }
        }}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
};
