import React, { useEffect, useMemo, useState } from 'react';
import {
  useCOD,
  CODAccountComputed,
  CODBankTransfer,
  EXPENSE_CATEGORY_LABELS,
  getDisplayTrackingFolio,
} from '../../context/CODContext';
import {
  AdvancedFilterBar,
  AdvancedFilterState,
  INITIAL_ADVANCED_FILTER,
  matchesAdvancedFilter,
} from '../../components/AdvancedFilterBar';
import { exportTableToExcel, exportTableToPDF, RecordDetailField } from '../../lib/exportUtils';
import { RecordDetailModal } from '../../components/RecordDetailModal';
import { ConfirmActionModal } from '../../components/ConfirmActionModal';
import { ReceiptPreviewModal } from '../../components/ReceiptAttachmentControl';
import {
  Landmark,
  Banknote,
  PlusCircle,
  CheckCircle2,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Edit3,
  Trash2,
  Check,
  X,
  Eye,
  Power,
  FileSpreadsheet,
  FileText,
  Paperclip,
  Copy,
  AlertTriangle,
} from 'lucide-react';

const fmt = (n: number) =>
  n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const CODBancosView: React.FC = () => {
  const {
    currentUser,
    companies,
    clients,
    costCenters,
    accounts,
    incomes,
    expenses,
    loansCredits,
    bankTransfers,
    selectedCompanyFilter,
    addAccount,
    updateAccount,
    toggleAccountActive,
    deleteAccount,
    addBankTransfer,
    toggleBankTransferActive,
    deleteBankTransfer,
  } = useCOD();

  const isAdmin = currentUser?.role === 'admin';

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

  const [selectedAccountId, setSelectedAccountId] = useState<string>('ALL');
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'active' | 'inactive'>('ALL');
  const [ledgerKindFilter, setLedgerKindFilter] = useState<'ALL' | 'ingreso' | 'egreso' | 'traspaso'>('ALL');
  const [ledgerFilter, setLedgerFilter] = useState<AdvancedFilterState>(INITIAL_ADVANCED_FILTER);
  const [showNewAccountForm, setShowNewAccountForm] = useState(false);
  const [showTransferForm, setShowTransferForm] = useState(false);

  // New account form
  const [newAccName, setNewAccName] = useState('');
  const [newAccNumber, setNewAccNumber] = useState('');
  const [newAccType, setNewAccType] = useState<'banco' | 'efectivo'>('banco');
  const [newAccCompanyId, setNewAccCompanyId] = useState(companies.find((c) => c.isActive !== false)?.id || '');
  const [newAccInitial, setNewAccInitial] = useState('0');
  const [feedback, setFeedback] = useState<string | null>(null);

  // New transfer form (Feature A)
  const [trFromAccountId, setTrFromAccountId] = useState('');
  const [trToAccountId, setTrToAccountId] = useState('');
  const [trAmount, setTrAmount] = useState('');
  const [trDate, setTrDate] = useState(new Date().toISOString().split('T')[0]);
  const [trConcept, setTrConcept] = useState('');
  const [trReference, setTrReference] = useState('');
  const [confirmCrossCompany, setConfirmCrossCompany] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  // Detail, Receipt & Delete modals
  const [viewingAccount, setViewingAccount] = useState<CODAccountComputed | null>(null);
  const [viewingMovement, setViewingMovement] = useState<{
    title: string;
    subtitle: string;
    filename: string;
    fields: RecordDetailField[];
  } | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<{
    url: string;
    name?: string;
    title: string;
  } | null>(null);
  const [confirmDeleteAcc, setConfirmDeleteAcc] = useState<CODAccountComputed | null>(null);
  const [confirmDeleteTransfer, setConfirmDeleteTransfer] = useState<CODBankTransfer | null>(null);

  const activeCompanies = useMemo(
    () => companies.filter((c) => c.isActive !== false),
    [companies]
  );

  const activeAccountsList = useMemo(
    () => accounts.filter((a) => a.isActive !== false),
    [accounts]
  );

  // Strict S.A. isolation for transfers when an individual S.A. is selected in top bar
  const transferAvailableAccounts = useMemo(() => {
    if (selectedCompanyFilter === 'ALL') return activeAccountsList;
    return activeAccountsList.filter((a) => a.companyId === selectedCompanyFilter);
  }, [activeAccountsList, selectedCompanyFilter]);

  const trFromAcc = useMemo(
    () => transferAvailableAccounts.find((a) => a.id === trFromAccountId) || null,
    [transferAvailableAccounts, trFromAccountId]
  );
  const trToAcc = useMemo(
    () => transferAvailableAccounts.find((a) => a.id === trToAccountId) || null,
    [transferAvailableAccounts, trToAccountId]
  );
  const isCrossCompanyTransfer = Boolean(
    trFromAcc && trToAcc && trFromAcc.companyId !== trToAcc.companyId
  );

  // Sort destination accounts so same-S.A. accounts always appear first in Consolidado mode
  const transferDestOptions = useMemo(() => {
    if (!trFromAcc) return transferAvailableAccounts;
    return [...transferAvailableAccounts].sort((a, b) => {
      const aSame = a.companyId === trFromAcc.companyId ? 0 : 1;
      const bSame = b.companyId === trFromAcc.companyId ? 0 : 1;
      return aSame - bSame;
    });
  }, [transferAvailableAccounts, trFromAcc]);

  const selectedFilterCompanyName = useMemo(
    () =>
      selectedCompanyFilter === 'ALL'
        ? null
        : companies.find((c) => c.id === selectedCompanyFilter)?.name || null,
    [selectedCompanyFilter, companies]
  );

  // Sync new account default S.A. with global filter
  useEffect(() => {
    if (
      selectedCompanyFilter !== 'ALL' &&
      activeCompanies.some((c) => c.id === selectedCompanyFilter)
    ) {
      setNewAccCompanyId(selectedCompanyFilter);
      return;
    }
    if (!newAccCompanyId || !activeCompanies.some((c) => c.id === newAccCompanyId)) {
      setNewAccCompanyId(activeCompanies[0]?.id || '');
    }
  }, [newAccCompanyId, activeCompanies, selectedCompanyFilter]);

  useEffect(() => {
    const validFrom = transferAvailableAccounts.some((a) => a.id === trFromAccountId)
      ? trFromAccountId
      : transferAvailableAccounts[0]?.id || '';
    if (validFrom !== trFromAccountId) {
      setTrFromAccountId(validFrom);
    }
    const validTo = transferAvailableAccounts.some((a) => a.id === trToAccountId)
      ? trToAccountId
      : '';
    if (!validTo || validTo === validFrom) {
      const fromCo = transferAvailableAccounts.find((a) => a.id === validFrom)?.companyId;
      const sameCompanySecond = transferAvailableAccounts.find(
        (a) => a.id !== validFrom && (!fromCo || a.companyId === fromCo)
      );
      const anySecond = transferAvailableAccounts.find((a) => a.id !== validFrom);
      const nextTo = sameCompanySecond?.id || anySecond?.id || validFrom;
      if (nextTo !== trToAccountId) {
        setTrToAccountId(nextTo);
      }
    }
  }, [trFromAccountId, trToAccountId, transferAvailableAccounts]);

  useEffect(() => {
    setConfirmCrossCompany(false);
  }, [trFromAccountId, trToAccountId, showTransferForm]);

  useEffect(() => {
    if (selectedAccountId === 'ALL') return;
    const acc = accounts.find((a) => a.id === selectedAccountId);
    if (!acc || (selectedCompanyFilter !== 'ALL' && acc.companyId !== selectedCompanyFilter)) {
      setSelectedAccountId('ALL');
    }
  }, [selectedAccountId, accounts, selectedCompanyFilter]);

  // Inline edit account
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    accountNumber: '',
    type: 'banco' as 'banco' | 'efectivo',
    companyId: '',
    initialBalance: '0',
  });

  const filteredAccounts = useMemo(() => {
    return accounts.filter((a) => {
      if (selectedCompanyFilter !== 'ALL' && a.companyId !== selectedCompanyFilter) return false;
      const isAct = a.isActive !== false;
      if (activeFilter === 'active' && !isAct) return false;
      if (activeFilter === 'inactive' && isAct) return false;
      return true;
    });
  }, [accounts, selectedCompanyFilter, activeFilter]);

  const totals = useMemo(() => {
    return filteredAccounts
      .filter((a) => a.isActive !== false)
      .reduce(
        (acc, item) => ({
          initialBalance: acc.initialBalance + item.initialBalance,
          totalIncomes: acc.totalIncomes + item.totalIncomes,
          totalExpenses: acc.totalExpenses + item.totalExpenses,
          netTransfers: acc.netTransfers + (item.totalTransfersIn - item.totalTransfersOut),
          currentBalance: acc.currentBalance + item.currentBalance,
          activeCount: acc.activeCount + 1,
        }),
        {
          initialBalance: 0,
          totalIncomes: 0,
          totalExpenses: 0,
          netTransfers: 0,
          currentBalance: 0,
          activeCount: 0,
        }
      );
  }, [filteredAccounts]);

  const ledgerMovements = useMemo(() => {
    type LedgerRow = {
      id: string;
      date: string;
      kind: 'ingreso' | 'egreso' | 'traspaso_salida' | 'traspaso_entrada';
      concept: string;
      companyId: string;
      companyName: string;
      accountId: string;
      accountName: string;
      projectId?: string;
      clientId?: string;
      extra: string;
      trackingFolio?: string;
      folio?: string;
      amount: number;
      altAmount?: number;
      timestamp: number;
      receiptUrl?: string;
      receiptName?: string;
      transferRecord?: CODBankTransfer;
    };

    const incRows: LedgerRow[] = incomes
      .filter((i) => i.isActive !== false)
      .map((i) => {
        const tf = getDisplayTrackingFolio('I', i);
        return {
          id: i.id,
          date: i.date,
          kind: 'ingreso',
          concept: i.concept,
          companyId: i.companyId,
          companyName: i.companyName,
          accountId: i.accountId,
          accountName: i.accountName,
          projectId: i.projectId,
          clientId: i.clientId,
          extra: [
            tf,
            i.invoiceFolio ? `Fact: ${i.invoiceFolio}` : null,
            i.projectName
              ? `Obra: ${i.projectName}`
              : i.clientName
              ? `Cliente: ${i.clientName}`
              : 'Cobro directo',
          ]
            .filter(Boolean)
            .join(' · '),
          trackingFolio: tf,
          folio: i.invoiceFolio,
          amount: i.total,
          altAmount: i.subtotal,
          timestamp: i.timestamp,
          receiptUrl: i.receiptUrl,
          receiptName: i.receiptName,
        };
      });

    const expRows: LedgerRow[] = expenses
      .filter((e) => e.isActive !== false && e.approvalStatus === 'autorizado')
      .map((e) => {
        const tf = getDisplayTrackingFolio('E', e);
        const extraParts = [
          tf,
          e.invoiceFolio ? `Fact: ${e.invoiceFolio}` : null,
          e.projectId ? `Obra: ${e.projectName}` : 'Gasto General / Oficina',
          e.category ? EXPENSE_CATEGORY_LABELS[e.category] : null,
          e.contractorName ? `Benef.: ${e.contractorName}` : null,
          e.capturedVia,
        ].filter(Boolean);
        return {
          id: e.id,
          date: e.date,
          kind: 'egreso',
          concept: e.concept,
          companyId: e.companyId,
          companyName: e.companyName,
          accountId: e.accountId,
          accountName: e.accountName,
          projectId: e.projectId,
          clientId: e.clientId,
          extra: extraParts.join(' · '),
          trackingFolio: tf,
          folio: e.invoiceFolio,
          amount: e.total,
          altAmount: e.subtotal,
          timestamp: e.timestamp,
          receiptUrl: e.receiptUrl,
          receiptName: e.receiptName,
        };
      });

    const transferRows: LedgerRow[] = [];
    bankTransfers
      .filter((t) => t.isActive !== false)
      .forEach((t) => {
        const fromAcc = accounts.find((a) => a.id === t.fromAccountId);
        const toAcc = accounts.find((a) => a.id === t.toAccountId);
        const refPart = t.reference ? ` · Ref: ${t.reference}` : '';

        if (selectedAccountId === 'ALL') {
          // Show one clear transfer line when viewing all accounts
          transferRows.push({
            id: `${t.id}-out`,
            date: t.date,
            kind: 'traspaso_salida',
            concept: t.concept,
            companyId: fromAcc?.companyId || toAcc?.companyId || '',
            companyName: fromAcc?.companyName || toAcc?.companyName || 'Traspaso interno',
            accountId: t.fromAccountId,
            accountName: `${t.fromAccountName} → ${t.toAccountName}`,
            extra: `Traspaso entre cuentas propias${refPart}`,
            amount: t.amount,
            timestamp: t.timestamp,
            transferRecord: t,
          });
        } else {
          if (t.fromAccountId === selectedAccountId) {
            transferRows.push({
              id: `${t.id}-out`,
              date: t.date,
              kind: 'traspaso_salida',
              concept: t.concept,
              companyId: fromAcc?.companyId || '',
              companyName: fromAcc?.companyName || '',
              accountId: t.fromAccountId,
              accountName: t.fromAccountName,
              extra: `Traspaso enviado hacia ${t.toAccountName}${refPart}`,
              amount: t.amount,
              timestamp: t.timestamp,
              transferRecord: t,
            });
          }
          if (t.toAccountId === selectedAccountId) {
            transferRows.push({
              id: `${t.id}-in`,
              date: t.date,
              kind: 'traspaso_entrada',
              concept: t.concept,
              companyId: toAcc?.companyId || '',
              companyName: toAcc?.companyName || '',
              accountId: t.toAccountId,
              accountName: t.toAccountName,
              extra: `Traspaso recibido desde ${t.fromAccountName}${refPart}`,
              amount: t.amount,
              timestamp: t.timestamp,
              transferRecord: t,
            });
          }
        }
      });

    return [...incRows, ...expRows, ...transferRows]
      .filter((m) => {
        if (ledgerKindFilter === 'ingreso' && m.kind !== 'ingreso') return false;
        if (ledgerKindFilter === 'egreso' && m.kind !== 'egreso') return false;
        if (
          ledgerKindFilter === 'traspaso' &&
          m.kind !== 'traspaso_salida' &&
          m.kind !== 'traspaso_entrada'
        ) {
          return false;
        }
        const matchCo =
          selectedCompanyFilter === 'ALL' ||
          m.companyId === selectedCompanyFilter ||
          (m.transferRecord &&
            (accounts.find((a) => a.id === m.transferRecord!.toAccountId)?.companyId ===
              selectedCompanyFilter ||
              accounts.find((a) => a.id === m.transferRecord!.fromAccountId)?.companyId ===
                selectedCompanyFilter));
        const matchAcc =
          selectedAccountId === 'ALL' || m.accountId === selectedAccountId;
        if (!matchCo || !matchAcc) return false;

        return matchesAdvancedFilter(
          {
            date: m.date,
            projectId: m.projectId,
            clientId: m.clientId,
            amount: m.amount,
            altAmount: m.altAmount,
            searchableText: `${m.trackingFolio || ''} ${m.folio || ''} ${m.concept} ${m.accountName} ${m.companyName} ${m.extra}`,
          },
          ledgerFilter
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.timestamp - a.timestamp);
  }, [
    incomes,
    expenses,
    bankTransfers,
    accounts,
    selectedCompanyFilter,
    selectedAccountId,
    ledgerKindFilter,
    ledgerFilter,
  ]);

  const buildAccountsExport = () => ({
    filename: 'CDO_Control_Bancario',
    sheetName: 'Cuentas Bancarias',
    title: 'Control y Conciliación Bancaria y Efectivo',
    subtitle: `${filteredAccounts.length} cuentas listadas (${totals.activeCount} activas)`,
    kpis: [
      { label: 'Saldo Inicial', value: `$${fmt(totals.initialBalance)}` },
      { label: 'Ingresos (+)', value: `+$${fmt(totals.totalIncomes)}` },
      { label: 'Egresos (−)', value: `-$${fmt(totals.totalExpenses)}` },
      { label: 'Saldo Actual Activo', value: `$${fmt(totals.currentBalance)}` },
    ],
    columns: [
      { header: 'Cuenta / Banco', key: 'name', width: 22 },
      { header: 'No. Cuenta', key: 'accountNumber', width: 16 },
      { header: 'Tipo', key: 'type', width: 12 },
      { header: 'S.A. Asociada', key: 'companyName', width: 20 },
      { header: 'Saldo Inicial', key: 'initialBalance', format: 'currency' as const, width: 14 },
      { header: 'Ingresos (+)', key: 'totalIncomes', format: 'currency' as const, width: 14 },
      { header: 'Egresos (−)', key: 'totalExpenses', format: 'currency' as const, width: 14 },
      { header: 'Traspasos (±)', key: 'netTransfers', format: 'currency' as const, width: 14 },
      { header: 'Saldo Actual', key: 'currentBalance', format: 'currency' as const, width: 15 },
      { header: 'Estado', key: 'estado', align: 'center' as const, width: 11 },
    ],
    rows: filteredAccounts.map((a) => ({
      name: a.name,
      accountNumber: a.accountNumber || '—',
      type: a.type === 'banco' ? 'Banco' : 'Efectivo',
      companyName: a.companyName,
      initialBalance: a.initialBalance,
      totalIncomes: a.totalIncomes,
      totalExpenses: a.totalExpenses,
      netTransfers: a.totalTransfersIn - a.totalTransfersOut,
      currentBalance: a.currentBalance,
      estado: a.isActive === false ? 'Inactivo' : 'Activo',
    })),
    summaryRow: {
      name: `CONSOLIDADO ACTIVO (${totals.activeCount})`,
      initialBalance: totals.initialBalance,
      totalIncomes: totals.totalIncomes,
      totalExpenses: totals.totalExpenses,
      netTransfers: totals.netTransfers,
      currentBalance: totals.currentBalance,
    },
    orientation: 'landscape' as const,
  });

  const buildLedgerExport = () => ({
    filename: 'CDO_Movimientos_Bancarios',
    sheetName: 'Movimientos Bancos',
    title: 'Movimientos Sincronizados de Bancos y Efectivo',
    subtitle: `${ledgerMovements.length} movimientos`,
    columns: [
      { header: 'Folio Seg.', key: 'trackingFolio', width: 13 },
      { header: 'Fecha', key: 'date', width: 12 },
      { header: 'Tipo', key: 'tipo', width: 16 },
      { header: 'Factura / Ref.', key: 'folio', width: 16 },
      { header: 'Concepto', key: 'concept', width: 28 },
      { header: 'Cuenta', key: 'accountName', width: 20 },
      { header: 'S.A.', key: 'companyName', width: 18 },
      { header: 'Referencia / Rubro / Beneficiario', key: 'extra', width: 26 },
      { header: 'Monto', key: 'amount', format: 'currency' as const, width: 16 },
    ],
    rows: ledgerMovements.map((m) => ({
      trackingFolio: m.trackingFolio || '—',
      date: m.date,
      tipo:
        m.kind === 'ingreso'
          ? 'Ingreso (+)'
          : m.kind === 'egreso'
          ? 'Egreso (−)'
          : m.kind === 'traspaso_entrada'
          ? 'Traspaso (+)'
          : 'Traspaso (⇄)',
      folio: m.folio || m.transferRecord?.reference || '—',
      concept: m.concept,
      accountName: m.accountName,
      companyName: m.companyName,
      extra: m.extra,
      amount: m.kind === 'ingreso' || m.kind === 'traspaso_entrada' ? m.amount : -m.amount,
    })),
    orientation: 'landscape' as const,
  });

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedCompanyId = newAccCompanyId || activeCompanies[0]?.id || '';
    if (!newAccName.trim() || !resolvedCompanyId) return;
    const initialNum = parseFloat(newAccInitial);
    const created = addAccount({
      name: newAccName,
      accountNumber: newAccNumber,
      type: newAccType,
      companyId: resolvedCompanyId,
      initialBalance: isAdmin && Number.isFinite(initialNum) ? initialNum : 0,
    });
    setFeedback(
      `Cuenta "${created.name}" (${created.type === 'banco' ? 'Banco' : 'Efectivo'}) dada de alta con Saldo Inicial $${fmt(created.initialBalance)}.`
    );
    setNewAccName('');
    setNewAccNumber('');
    setNewAccInitial('0');
    setShowNewAccountForm(false);
  };

  const handleCreateTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    setTransferError(null);
    const amt = parseFloat(trAmount);
    if (!trFromAccountId || !trToAccountId) {
      setTransferError('Selecciona la cuenta de origen y la cuenta destino.');
      return;
    }
    if (trFromAccountId === trToAccountId) {
      setTransferError('La cuenta origen y destino deben ser distintas.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setTransferError('Ingresa un monto mayor a $0.00.');
      return;
    }
    if (isCrossCompanyTransfer && !confirmCrossCompany) {
      setTransferError(
        'Confirma la casilla de autorización para realizar un traspaso entre dos Sociedades Anónimas distintas.'
      );
      return;
    }
    const created = addBankTransfer({
      date: trDate,
      fromAccountId: trFromAccountId,
      toAccountId: trToAccountId,
      amount: amt,
      concept: trConcept.trim() || 'Traspaso entre cuentas propias',
      reference: trReference.trim() || undefined,
    });
    if (created) {
      setFeedback(
        `Traspaso guardado: $${fmt(created.amount)} movidos de ${created.fromAccountName} → ${created.toAccountName}. Saldos actualizados sin alterar Ingresos ni Egresos.`
      );
      setTrAmount('');
      setTrConcept('');
      setTrReference('');
      setConfirmCrossCompany(false);
      setShowTransferForm(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
            Control Bancario y Efectivo
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Administra tus cuentas bancarias y cajas de efectivo · Saldo Actual = Saldo Inicial + Ingresos (+) − Egresos (−) ± Traspasos
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => {
              setShowTransferForm((v) => !v);
              setShowNewAccountForm(false);
              setTransferError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4 text-amber-300" />
            <span>{showTransferForm ? 'Cerrar Traspaso' : 'Traspaso entre Cuentas'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowNewAccountForm((v) => !v);
              setShowTransferForm(false);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 text-amber-400" />
            <span>{showNewAccountForm ? 'Cerrar Formulario' : '+ Nueva Cuenta Bancaria / Efectivo'}</span>
          </button>
        </div>
      </div>

      {/* Transfer Between Own Accounts Form (Feature A) */}
      {showTransferForm && (
        <form
          onSubmit={handleCreateTransfer}
          className="bg-white border-2 border-indigo-200 rounded-2xl p-5 shadow-2xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 pb-2.5">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-indigo-700" />
              <h2 className="text-sm font-black text-indigo-950 uppercase tracking-wide">
                Traspaso entre Cuentas Propias (Banco ↔ Banco / Caja Chica)
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectedFilterCompanyName && (
                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                  Aislamiento S.A.: solo cuentas de {selectedFilterCompanyName}
                </span>
              )}
              <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg">
                No altera Ingresos ni Egresos del Resumen
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="lg:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Cuenta Origen (Sale dinero) *</label>
              <select
                required
                value={trFromAccountId}
                onChange={(e) => setTrFromAccountId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl cursor-pointer"
              >
                {transferAvailableAccounts.length === 0 && (
                  <option value="">-- Sin cuentas activas en esta S.A. --</option>
                )}
                {transferAvailableAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.companyName}) · Saldo ${fmt(a.currentBalance)}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Cuenta Destino (Entra dinero) *</label>
              <select
                required
                value={trToAccountId}
                onChange={(e) => setTrToAccountId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl cursor-pointer"
              >
                {transferDestOptions.length === 0 && (
                  <option value="">-- Sin cuentas activas en esta S.A. --</option>
                )}
                {transferDestOptions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.companyName}) · Saldo ${fmt(a.currentBalance)}
                    {trFromAcc && a.companyId !== trFromAcc.companyId ? ' ⚠ Otra S.A.' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Monto (MXN) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={trAmount}
                onChange={(e) => setTrAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border-2 border-indigo-300 rounded-xl focus:outline-hidden focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Fecha *</label>
              <input
                type="date"
                required
                value={trDate}
                onChange={(e) => setTrDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl"
              />
            </div>

            <div className="lg:col-span-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">Concepto / Motivo</label>
              <input
                type="text"
                value={trConcept}
                onChange={(e) => setTrConcept(e.target.value)}
                placeholder="Ej. Fondeo Caja Chica semana 14 / Traspaso interbancario"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Referencia / Folio SPEI (Opcional)</label>
              <input
                type="text"
                value={trReference}
                onChange={(e) => setTrReference(e.target.value)}
                placeholder="Ej. SPEI-88241"
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:bg-white"
              />
            </div>
          </div>

          {isCrossCompanyTransfer && trFromAcc && trToAcc && (
            <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-3.5 space-y-2 text-xs text-amber-950">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-black">
                    Aviso: Traspaso entre dos Sociedades Anónimas distintas
                  </div>
                  <p className="text-[11px] text-amber-900 mt-0.5">
                    Estás moviendo fondos de <span className="font-bold">{trFromAcc.companyName}</span> ({trFromAcc.name}) hacia{' '}
                    <span className="font-bold">{trToAcc.companyName}</span> ({trToAcc.name}). Si deseas operar únicamente con las cuentas de una sola S.A., selecciónala en el filtro superior.
                  </p>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-[11px] font-bold text-amber-950 cursor-pointer select-none pl-6">
                <input
                  type="checkbox"
                  checked={confirmCrossCompany}
                  onChange={(e) => setConfirmCrossCompany(e.target.checked)}
                  className="rounded border-amber-400 text-amber-700 cursor-pointer"
                />
                <span>Confirmo que este traspaso intercompañía entre dos S.A. distintas es intencional</span>
              </label>
            </div>
          )}

          {transferError && (
            <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
              {transferError}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              {transferAvailableAccounts.length < 2
                ? selectedFilterCompanyName
                  ? `${selectedFilterCompanyName} necesita al menos 2 cuentas activas para hacer un traspaso interno.`
                  : 'Necesitas al menos 2 cuentas activas para realizar un traspaso.'
                : 'Se restará de la cuenta origen y se sumará a la cuenta destino al instante.'}
            </span>
            <button
              type="submit"
              disabled={transferAvailableAccounts.length < 2 || (isCrossCompanyTransfer && !confirmCrossCompany)}
              className="px-5 py-2 bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              Aplicar Traspaso entre Cuentas
            </button>
          </div>
        </form>
      )}

      {/* Add New Bank / Cash Account Form */}
      {showNewAccountForm && (
        <form
          onSubmit={handleCreateAccount}
          className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4"
        >
          <h2 className="text-sm font-black text-slate-900 uppercase tracking-wide border-b border-slate-100 pb-2.5">
            Alta de Cuenta Bancaria o Caja de Efectivo
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Banco o Cuenta *
              </label>
              <input
                type="text"
                required
                value={newAccName}
                onChange={(e) => setNewAccName(e.target.value)}
                placeholder="Ej. BBVA Cuenta 1 / Santander"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-amber-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                No. Cuenta / CLABE
              </label>
              <input
                type="text"
                value={newAccNumber}
                onChange={(e) => setNewAccNumber(e.target.value)}
                placeholder="Ej. *9921"
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-amber-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tipo *</label>
              <select
                value={newAccType}
                onChange={(e) => setNewAccType(e.target.value as 'banco' | 'efectivo')}
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-amber-500 cursor-pointer"
              >
                <option value="banco">Cuenta Bancaria</option>
                <option value="efectivo">Efectivo / Caja Chica</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                S.A. Asociada *
              </label>
              <select
                required
                value={newAccCompanyId}
                onChange={(e) => setNewAccCompanyId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-amber-500 cursor-pointer"
              >
                {activeCompanies.length === 0 && (
                  <option value="">-- Da de alta una S.A. en Catálogos --</option>
                )}
                {activeCompanies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Saldo Inicial (MXN) {isAdmin ? '*' : '· Solo Admin'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                disabled={!isAdmin}
                value={isAdmin ? newAccInitial : '0'}
                onChange={(e) => setNewAccInitial(e.target.value)}
                title={!isAdmin ? 'Solo el rol Admin puede asignar saldo inicial' : undefined}
                className="w-full px-3 py-2 text-xs font-mono font-bold bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-amber-500 focus:bg-white disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {activeCompanies.length === 0 ? (
              <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
                Primero registra una Sociedad Anónima (S.A.) en Catálogos y Clientes.
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={activeCompanies.length === 0 || !newAccCompanyId}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              Guardar Cuenta en Control Bancario
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 rounded-xl">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Main Reconciliation Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-2 bg-slate-50/70">
          <div>
            <h2 className="text-sm font-black text-[#0B2545] uppercase tracking-wide">
              CONTROL Y CONCILIACIÓN DE CUENTAS BANCARIAS Y EFECTIVO ({filteredAccounts.length})
            </h2>
            <span className="text-[11px] text-slate-500">
              Haz clic en una cuenta para ver sus movimientos · Puedes ver, editar, desactivar o eliminar cualquier cuenta
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value as 'ALL' | 'active' | 'inactive')}
              className="px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-slate-300 rounded-lg cursor-pointer"
            >
              <option value="ALL">Activas e Inactivas</option>
              <option value="active">Solo Activas</option>
              <option value="inactive">Solo Inactivas</option>
            </select>
            <button
              type="button"
              onClick={() => exportTableToExcel(buildAccountsExport())}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-lg cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => exportTableToPDF(buildAccountsExport())}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold rounded-lg cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#0B2545] text-white">
                <th className="py-3 px-4 text-left font-bold min-w-[170px]">Cuenta / Banco</th>
                <th className="py-3 px-3 text-left font-bold whitespace-nowrap">No. Cuenta</th>
                <th className="py-3 px-3 text-center font-bold whitespace-nowrap">Tipo</th>
                <th className="py-3 px-4 text-left font-bold min-w-[140px]">S.A. Asociada</th>
                <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Saldo Inicial</th>
                <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Ingresos (+)</th>
                <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Egresos (−)</th>
                <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Traspasos (±)</th>
                <th className="py-3 px-4 text-right font-black bg-[#061830] text-amber-300 whitespace-nowrap">
                  Saldo Actual
                </th>
                <th className="py-3 px-3 text-center font-bold w-20">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredAccounts.map((acc) => {
                const isSelected = selectedAccountId === acc.id;
                const isEditing = editingAccountId === acc.id;
                const isAct = acc.isActive !== false;

                return (
                  <tr
                    key={acc.id}
                    onClick={() => {
                      if (!isEditing) {
                        setSelectedAccountId((prev) => (prev === acc.id ? 'ALL' : acc.id));
                      }
                    }}
                    className={`cursor-pointer transition-colors ${
                      !isAct
                        ? 'bg-slate-50/90 opacity-60'
                        : isSelected
                        ? 'bg-amber-50/70'
                        : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="py-3.5 px-4 font-bold text-slate-900" onClick={(e) => isEditing && e.stopPropagation()}>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editForm.name}
                          onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                          className="w-full px-2 py-1 border border-amber-500 rounded bg-white text-xs"
                        />
                      ) : (
                        <div className="flex items-center gap-2 flex-wrap">
                          {acc.type === 'banco' ? (
                            <Landmark className="w-4 h-4 text-[#0B2545] shrink-0" />
                          ) : (
                            <Banknote className="w-4 h-4 text-emerald-700 shrink-0" />
                          )}
                          <span className={!isAct ? 'line-through text-slate-500' : ''}>{acc.name}</span>
                          {!isAct && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                              Inactiva
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-slate-600" onClick={(e) => isEditing && e.stopPropagation()}>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editForm.accountNumber}
                          onChange={(e) => setEditForm({ ...editForm, accountNumber: e.target.value })}
                          className="w-24 px-2 py-1 border border-amber-500 rounded bg-white text-xs font-mono"
                        />
                      ) : (
                        acc.accountNumber || '—'
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-center" onClick={(e) => isEditing && e.stopPropagation()}>
                      {isEditing ? (
                        <select
                          value={editForm.type}
                          onChange={(e) => setEditForm({ ...editForm, type: e.target.value as 'banco' | 'efectivo' })}
                          className="px-2 py-1 border border-amber-500 rounded bg-white text-xs"
                        >
                          <option value="banco">Banco</option>
                          <option value="efectivo">Efectivo</option>
                        </select>
                      ) : (
                        <span
                          className={`inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                            acc.type === 'banco'
                              ? 'bg-blue-50 text-blue-800'
                              : 'bg-emerald-50 text-emerald-800'
                          }`}
                        >
                          {acc.type === 'banco' ? 'Banco' : 'Efectivo'}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 font-medium" onClick={(e) => isEditing && e.stopPropagation()}>
                      {isEditing ? (
                        <select
                          value={editForm.companyId}
                          onChange={(e) => setEditForm({ ...editForm, companyId: e.target.value })}
                          className="w-full px-2 py-1 border border-amber-500 rounded bg-white text-xs"
                        >
                          {companies.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        acc.companyName
                      )}
                    </td>
                    <td
                      className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700"
                      onClick={(e) => isEditing && e.stopPropagation()}
                    >
                      {isEditing && isAdmin ? (
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={editForm.initialBalance}
                          onChange={(e) => setEditForm({ ...editForm, initialBalance: e.target.value })}
                          className="w-28 px-2 py-1 text-xs text-right font-mono border border-amber-500 rounded bg-white"
                        />
                      ) : (
                        `$${fmt(acc.initialBalance)}`
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      +${fmt(acc.totalIncomes)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold text-rose-700">
                      −${fmt(acc.totalExpenses)}
                    </td>
                    <td
                      className={`py-3.5 px-3 text-right font-mono tabular-nums font-semibold ${
                        acc.totalTransfersIn - acc.totalTransfersOut > 0
                          ? 'text-indigo-700'
                          : acc.totalTransfersIn - acc.totalTransfersOut < 0
                          ? 'text-indigo-900'
                          : 'text-slate-400'
                      }`}
                    >
                      {acc.totalTransfersIn - acc.totalTransfersOut === 0
                        ? '$0.00'
                        : `${acc.totalTransfersIn - acc.totalTransfersOut > 0 ? '+' : '−'}$${fmt(
                            Math.abs(acc.totalTransfersIn - acc.totalTransfersOut)
                          )}`}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-black text-[#0B2545] bg-slate-50/70">
                      ${fmt(acc.currentBalance)}
                    </td>
                    <td className="py-3.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        {isEditing ? (
                          <>
                            <button
                              onClick={() => {
                                const parsed = parseFloat(editForm.initialBalance);
                                updateAccount(acc.id, {
                                  name: editForm.name.trim() || acc.name,
                                  accountNumber: editForm.accountNumber.trim() || undefined,
                                  type: editForm.type,
                                  companyId: editForm.companyId,
                                  initialBalance:
                                    isAdmin && Number.isFinite(parsed)
                                      ? parsed
                                      : acc.initialBalance,
                                });
                                setEditingAccountId(null);
                              }}
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setEditingAccountId(null)}
                              className="p-1 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setViewingAccount(acc)}
                              title="Ver detalle / Exportar ficha"
                              className="p-1 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAccountId(acc.id);
                                setEditForm({
                                  name: acc.name,
                                  accountNumber: acc.accountNumber || '',
                                  type: acc.type,
                                  companyId: acc.companyId,
                                  initialBalance: String(acc.initialBalance),
                                });
                              }}
                              title="Editar cuenta"
                              className="p-1 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleAccountActive(acc.id)}
                              title={isAct ? 'Desactivar cuenta' : 'Reactivar cuenta'}
                              className={`p-1 rounded cursor-pointer ${
                                isAct
                                  ? 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                                  : 'text-emerald-600 hover:bg-emerald-50'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAcc(acc)}
                                title="Eliminar cuenta"
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredAccounts.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-xs text-slate-400">
                    No hay cuentas bancarias registradas. Usa "+ Nueva Cuenta Bancaria / Efectivo" para dar de alta la primera.
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
                <td colSpan={4} className="py-3.5 px-4 text-right uppercase text-[11px]">
                  Consolidado Activo ({totals.activeCount} de {filteredAccounts.length} cuentas)
                </td>
                <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                  ${fmt(totals.initialBalance)}
                </td>
                <td className="py-3.5 px-3 text-right font-mono tabular-nums text-emerald-800">
                  +${fmt(totals.totalIncomes)}
                </td>
                <td className="py-3.5 px-3 text-right font-mono tabular-nums text-rose-800">
                  −${fmt(totals.totalExpenses)}
                </td>
                <td className="py-3.5 px-3 text-right font-mono tabular-nums text-indigo-800">
                  {totals.netTransfers === 0
                    ? '$0.00'
                    : `${totals.netTransfers > 0 ? '+' : '−'}$${fmt(Math.abs(totals.netTransfers))}`}
                </td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#0B2545] bg-amber-100/70">
                  ${fmt(totals.currentBalance)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Real-time Synchronized Movements Ledger */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
          <div>
            <h3 className="text-xs font-black text-slate-900 uppercase tracking-wide">
              Movimientos Sincronizados en Tiempo Real ({ledgerMovements.length})
            </h3>
            <p className="text-[11px] text-slate-500">
              {selectedAccountId === 'ALL'
                ? 'Mostrando todas las cuentas bancarias y de efectivo'
                : `Filtrado por: ${accounts.find((a) => a.id === selectedAccountId)?.name}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedAccountId !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedAccountId('ALL')}
                className="text-xs font-bold text-amber-700 hover:underline cursor-pointer mr-1"
              >
                Mostrar todas
              </button>
            )}
            <button
              type="button"
              onClick={() => exportTableToExcel(buildLedgerExport())}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-lg cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => exportTableToPDF(buildLedgerExport())}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold rounded-lg cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        <AdvancedFilterBar
          filter={ledgerFilter}
          onChange={setLedgerFilter}
          projects={costCenters}
          clients={clients}
          includeUnassignedProject
          unassignedProjectLabel="Gasto General / Oficina (Indirectos)"
          placeholder="Buscar movimiento, contratista, rubro, cuenta, obra, S.A..."
          extraSlot={
            <select
              value={ledgerKindFilter}
              onChange={(e) =>
                setLedgerKindFilter(e.target.value as 'ALL' | 'ingreso' | 'egreso' | 'traspaso')
              }
              className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-lg cursor-pointer"
            >
              <option value="ALL">Todos los movimientos</option>
              <option value="ingreso">Solo Ingresos (+)</option>
              <option value="egreso">Solo Egresos (−)</option>
              <option value="traspaso">Solo Traspasos (⇄)</option>
            </select>
          }
        />

        <div className="divide-y divide-slate-100">
          {ledgerMovements.map((mov) => {
            const isTransfer =
              mov.kind === 'traspaso_salida' || mov.kind === 'traspaso_entrada';
            return (
              <div
                key={`${mov.kind}-${mov.id}`}
                className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      mov.kind === 'ingreso'
                        ? 'bg-emerald-50 text-emerald-700'
                        : isTransfer
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {mov.kind === 'ingreso' ? (
                      <ArrowDownLeft className="w-4 h-4" />
                    ) : isTransfer ? (
                      <ArrowLeftRight className="w-4 h-4" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {mov.trackingFolio && (
                        <button
                          type="button"
                          onClick={() => handleCopyFolio(mov.trackingFolio!, `${mov.kind}-${mov.id}`)}
                          title="Copiar Folio de Seguimiento para cruce bancario SPEI"
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold cursor-pointer ${
                            copiedFolioKey === `${mov.kind}-${mov.id}`
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : mov.kind === 'ingreso'
                              ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-200'
                              : 'bg-rose-50 hover:bg-rose-100 text-rose-900 border-rose-200'
                          }`}
                        >
                          <span>{mov.trackingFolio}</span>
                          {copiedFolioKey === `${mov.kind}-${mov.id}` ? (
                            <Check className="w-2.5 h-2.5" />
                          ) : (
                            <Copy className="w-2.5 h-2.5 opacity-60" />
                          )}
                        </button>
                      )}
                      <span className="text-xs font-bold text-slate-900 truncate">{mov.concept}</span>
                      {(mov.folio || mov.transferRecord?.reference) && (
                        <span className="px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono text-[10px] font-bold">
                          Ref: {mov.folio || mov.transferRecord?.reference}
                        </span>
                      )}
                      {isTransfer && (
                        <span className="px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                          Traspaso
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {mov.date} · {mov.accountName} · {mov.companyName} · {mov.extra}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <div
                    className={`text-sm font-mono tabular-nums font-black ${
                      mov.kind === 'ingreso'
                        ? 'text-emerald-700'
                        : mov.kind === 'traspaso_entrada'
                        ? 'text-indigo-700'
                        : mov.kind === 'traspaso_salida'
                        ? 'text-indigo-900'
                        : 'text-rose-700'
                    }`}
                  >
                    {mov.kind === 'ingreso' || mov.kind === 'traspaso_entrada'
                      ? '+'
                      : mov.kind === 'traspaso_salida' && selectedAccountId === 'ALL'
                      ? '⇄'
                      : '−'}
                    ${fmt(mov.amount)}
                  </div>
                  {mov.receiptUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewReceipt({
                          url: mov.receiptUrl!,
                          name: mov.receiptName,
                          title: `Comprobante · ${mov.concept}`,
                        })
                      }
                      title="Ver comprobante adjunto"
                      className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                    >
                      <Paperclip className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setViewingMovement({
                        title:
                          mov.kind === 'ingreso'
                            ? 'Movimiento de Ingreso'
                            : isTransfer
                            ? 'Traspaso entre Cuentas Propias'
                            : 'Movimiento de Egreso',
                        subtitle: mov.concept,
                        filename: `CDO_Movimiento_${mov.date}`,
                        fields: [
                          ...(mov.trackingFolio
                            ? [{ label: 'Folio Seguimiento (Banco)', value: mov.trackingFolio, highlight: true }]
                            : []),
                          {
                            label: 'Tipo',
                            value:
                              mov.kind === 'ingreso'
                                ? 'Ingreso (+)'
                                : mov.kind === 'traspaso_entrada'
                                ? 'Traspaso Entrada (+)'
                                : mov.kind === 'traspaso_salida'
                                ? 'Traspaso entre Cuentas (⇄)'
                                : 'Egreso (−)',
                          },
                          { label: 'Fecha', value: mov.date },
                          {
                            label: 'Factura / Ref. Externa',
                            value: mov.folio || mov.transferRecord?.reference || 'Sin folio externo',
                          },
                          { label: 'Concepto', value: mov.concept },
                          { label: 'Cuenta(s)', value: mov.accountName },
                          { label: 'Empresa S.A.', value: mov.companyName },
                          { label: 'Detalle / Referencia', value: mov.extra },
                          {
                            label: 'Monto',
                            value: `$${fmt(mov.amount)}`,
                            highlight: true,
                          },
                        ],
                      })
                    }
                    title="Ver detalle del movimiento"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  {mov.transferRecord && isAdmin && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTransfer(mov.transferRecord!)}
                      title="Eliminar traspaso (Solo Admin)"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {ledgerMovements.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-400">
              No hay movimientos con los filtros aplicados.
            </div>
          )}
        </div>
      </div>

      {viewingAccount && (
        <RecordDetailModal
          isOpen={true}
          onClose={() => setViewingAccount(null)}
          title={`Cuenta · ${viewingAccount.name}`}
          subtitle={viewingAccount.companyName}
          filename={`CDO_Cuenta_${viewingAccount.name.replace(/\s+/g, '_')}`}
          isActive={viewingAccount.isActive !== false}
          extraBadge={viewingAccount.type === 'banco' ? 'Banco' : 'Efectivo'}
          fields={[
            { label: 'Nombre de Cuenta', value: viewingAccount.name },
            { label: 'No. Cuenta / CLABE', value: viewingAccount.accountNumber || '—' },
            { label: 'Tipo', value: viewingAccount.type === 'banco' ? 'Cuenta Bancaria' : 'Efectivo / Caja' },
            { label: 'Empresa S.A.', value: viewingAccount.companyName },
            { label: 'Saldo Inicial', value: `$${fmt(viewingAccount.initialBalance)}` },
            { label: 'Total Ingresos (+)', value: `+$${fmt(viewingAccount.totalIncomes)}` },
            { label: 'Total Egresos (−)', value: `-$${fmt(viewingAccount.totalExpenses)}` },
            { label: 'Traspasos Recibidos (+)', value: `+$${fmt(viewingAccount.totalTransfersIn)}` },
            { label: 'Traspasos Enviados (−)', value: `-$${fmt(viewingAccount.totalTransfersOut)}` },
            { label: 'Saldo Actual', value: `$${fmt(viewingAccount.currentBalance)}`, highlight: true },
          ]}
          onEdit={() => {
            setEditingAccountId(viewingAccount.id);
            setEditForm({
              name: viewingAccount.name,
              accountNumber: viewingAccount.accountNumber || '',
              type: viewingAccount.type,
              companyId: viewingAccount.companyId,
              initialBalance: String(viewingAccount.initialBalance),
            });
          }}
          onToggleActive={() => toggleAccountActive(viewingAccount.id)}
          onDelete={isAdmin ? () => setConfirmDeleteAcc(viewingAccount) : undefined}
        />
      )}

      {viewingMovement && (
        <RecordDetailModal
          isOpen={true}
          onClose={() => setViewingMovement(null)}
          title={viewingMovement.title}
          subtitle={viewingMovement.subtitle}
          filename={viewingMovement.filename}
          isActive={true}
          fields={viewingMovement.fields}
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
        isOpen={Boolean(confirmDeleteTransfer)}
        title="Eliminar Traspaso entre Cuentas"
        description={
          confirmDeleteTransfer
            ? `¿Deseas eliminar el traspaso de $${fmt(confirmDeleteTransfer.amount)} (${confirmDeleteTransfer.fromAccountName} → ${confirmDeleteTransfer.toAccountName})? Los saldos de ambas cuentas se revertirán automáticamente.`
            : ''
        }
        secondaryActionLabel={
          confirmDeleteTransfer && confirmDeleteTransfer.isActive !== false
            ? 'Desactivar en su lugar'
            : undefined
        }
        onSecondaryAction={
          confirmDeleteTransfer
            ? () => {
                toggleBankTransferActive(confirmDeleteTransfer.id);
                setConfirmDeleteTransfer(null);
              }
            : undefined
        }
        onConfirm={() => {
          if (confirmDeleteTransfer) {
            deleteBankTransfer(confirmDeleteTransfer.id);
            setConfirmDeleteTransfer(null);
          }
        }}
        onCancel={() => setConfirmDeleteTransfer(null)}
      />

      {(() => {
        const incCount = confirmDeleteAcc
          ? incomes.filter((i) => i.accountId === confirmDeleteAcc.id).length
          : 0;
        const expCount = confirmDeleteAcc
          ? expenses.filter((e) => e.accountId === confirmDeleteAcc.id).length
          : 0;
        const loanCount = confirmDeleteAcc
          ? loansCredits.filter((l) => l.accountId === confirmDeleteAcc.id).length
          : 0;
        const trCount = confirmDeleteAcc
          ? bankTransfers.filter(
              (t) => t.fromAccountId === confirmDeleteAcc.id || t.toAccountId === confirmDeleteAcc.id
            ).length
          : 0;
        const totalLinked = incCount + expCount + loanCount + trCount;
        const parts = [
          incCount > 0 ? `${incCount} ingreso(s)` : null,
          expCount > 0 ? `${expCount} egreso(s)` : null,
          loanCount > 0 ? `${loanCount} préstamo(s)/crédito(s)` : null,
          trCount > 0 ? `${trCount} traspaso(s)` : null,
        ].filter(Boolean);
        const canDeactivateInstead =
          Boolean(confirmDeleteAcc) && totalLinked > 0 && confirmDeleteAcc?.isActive !== false;

        return (
          <ConfirmActionModal
            isOpen={Boolean(confirmDeleteAcc)}
            title="Eliminar Cuenta Bancaria"
            description={
              confirmDeleteAcc
                ? `¿Deseas eliminar permanentemente la cuenta "${confirmDeleteAcc.name}" de Supabase?`
                : ''
            }
            warningNotice={
              totalLinked > 0
                ? `ATENCIÓN CONTABLE: Esta cuenta tiene ${parts.join(', ')} registrados. Si la eliminas permanentemente, esos movimientos históricos perderán su vínculo de cuenta y dejarán de sumarse en los saldos bancarios. Te recomendamos DESACTIVARLA en su lugar.`
                : undefined
            }
            secondaryActionLabel={
              canDeactivateInstead ? 'Desactivar en su lugar (Recomendado)' : undefined
            }
            onSecondaryAction={
              canDeactivateInstead && confirmDeleteAcc
                ? () => {
                    toggleAccountActive(confirmDeleteAcc.id);
                    setConfirmDeleteAcc(null);
                  }
                : undefined
            }
            onConfirm={() => {
              if (confirmDeleteAcc) {
                deleteAccount(confirmDeleteAcc.id);
                if (selectedAccountId === confirmDeleteAcc.id) setSelectedAccountId('ALL');
                setConfirmDeleteAcc(null);
              }
            }}
            onCancel={() => setConfirmDeleteAcc(null)}
          />
        );
      })()}
    </div>
  );
};
