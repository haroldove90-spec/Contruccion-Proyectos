import React, { useEffect, useMemo, useState } from 'react';
import {
  useCOD,
  CODAccountComputed,
  CODBankTransfer,
  InterUnitLoanComputed,
  EXPENSE_CATEGORY_LABELS,
  getDisplayTrackingFolio,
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
  RecordDetailField,
} from '../../lib/exportUtils';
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
  Building2,
  RotateCcw,
  HandCoins,
  Lock,
} from 'lucide-react';

const fmt = (n: number) =>
  n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const CODBancosView: React.FC = () => {
  const {
    currentUser,
    companies,
    visibleCompanies,
    clients,
    costCenters,
    accounts,
    incomes,
    expenses,
    loansCredits,
    bankTransfers,
    interUnitLoans,
    interUnitNetPairs,
    selectedCompanyFilter,
    isReadOnlyUser,
    pendingAction,
    clearPendingAction,
    addAccount,
    updateAccount,
    toggleAccountActive,
    deleteAccount,
    addBankTransfer,
    toggleBankTransferActive,
    deleteBankTransfer,
  } = useCOD();

  const isAdmin = currentUser?.role === 'admin';
  const isCompanyLocked = selectedCompanyFilter !== 'ALL';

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
  const [ledgerKindFilter, setLedgerKindFilter] = useState<
    'ALL' | 'ingreso' | 'egreso' | 'prestamo_deposito' | 'traspaso' | 'interunidad'
  >('ALL');
  const [ledgerFilter, setLedgerFilter] = useState<AdvancedFilterState>(INITIAL_ADVANCED_FILTER);
  const [showNewAccountForm, setShowNewAccountForm] = useState(false);
  const [showTransferForm, setShowTransferForm] = useState(false);
  const [transferMode, setTransferMode] = useState<'traspaso' | 'prestamo_interunidad'>('traspaso');
  const [interUnitStatusFilter, setInterUnitStatusFilter] = useState<'pendiente' | 'ALL'>('pendiente');

  // New account form
  const [newAccName, setNewAccName] = useState('');
  const [newAccNumber, setNewAccNumber] = useState('');
  const [newAccType, setNewAccType] = useState<'banco' | 'efectivo'>('banco');
  const [newAccCompanyId, setNewAccCompanyId] = useState(companies.find((c) => c.isActive !== false)?.id || '');
  const [newAccInitial, setNewAccInitial] = useState('0');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Transfer / Inter-Unit Loan form (Explicit Business Unit + Account Origin & Destination)
  const [trFromCompanyId, setTrFromCompanyId] = useState('');
  const [trToCompanyId, setTrToCompanyId] = useState('');
  const [trFromAccountId, setTrFromAccountId] = useState('');
  const [trToAccountId, setTrToAccountId] = useState('');
  const [trAmount, setTrAmount] = useState('');
  const [trDate, setTrDate] = useState(new Date().toISOString().split('T')[0]);
  const [trConcept, setTrConcept] = useState('');
  const [trReference, setTrReference] = useState('');
  const [transferError, setTransferError] = useState<string | null>(null);

  // Repayment modal/inline state for Inter-Unit Loans
  const [repayingLoan, setRepayingLoan] = useState<InterUnitLoanComputed | null>(null);
  const [repFromAccountId, setRepFromAccountId] = useState('');
  const [repToAccountId, setRepToAccountId] = useState('');
  const [repAmount, setRepAmount] = useState('');
  const [repDate, setRepDate] = useState(new Date().toISOString().split('T')[0]);
  const [repReference, setRepReference] = useState('');
  const [repConcept, setRepConcept] = useState('');
  const [repError, setRepError] = useState<string | null>(null);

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
    () => visibleCompanies.filter((c) => c.isActive !== false),
    [visibleCompanies]
  );

  const activeAccountsList = useMemo(
    () => accounts.filter((a) => a.isActive !== false),
    [accounts]
  );

  // Handle pending action from Resumen (open inter-unit loan form directly)
  useEffect(() => {
    if (pendingAction?.type === 'open_interunit_transfer') {
      setTransferMode('prestamo_interunidad');
      setShowTransferForm(true);
      setShowNewAccountForm(false);
      setTransferError(null);
      clearPendingAction();
    }
  }, [pendingAction, clearPendingAction]);

  // Accounts belonging strictly to the selected Origin and Destination Business Units
  const originUnitAccounts = useMemo(
    () => activeAccountsList.filter((a) => a.companyId === trFromCompanyId),
    [activeAccountsList, trFromCompanyId]
  );

  const destUnitAccounts = useMemo(() => {
    const targetCoId = transferMode === 'traspaso' ? trFromCompanyId : trToCompanyId;
    return activeAccountsList.filter((a) => a.companyId === targetCoId);
  }, [activeAccountsList, transferMode, trFromCompanyId, trToCompanyId]);

  const destCompanyOptions = useMemo(() => {
    if (transferMode === 'traspaso') {
      return activeCompanies.filter((c) => c.id === trFromCompanyId);
    }
    return activeCompanies.filter((c) => c.id !== trFromCompanyId);
  }, [activeCompanies, transferMode, trFromCompanyId]);

  const trFromAcc = useMemo(
    () => originUnitAccounts.find((a) => a.id === trFromAccountId) || null,
    [originUnitAccounts, trFromAccountId]
  );
  const trToAcc = useMemo(
    () => destUnitAccounts.find((a) => a.id === trToAccountId) || null,
    [destUnitAccounts, trToAccountId]
  );

  const selectedFilterCompanyObj = useMemo(
    () =>
      selectedCompanyFilter === 'ALL'
        ? null
        : companies.find((c) => c.id === selectedCompanyFilter) || null,
    [selectedCompanyFilter, companies]
  );
  const selectedFilterCompanyName = selectedFilterCompanyObj?.name || null;

  // Filtered Inter-Unit Balances & Loans (respects top Unidad de Negocio filter)
  const visibleInterUnitPairs = useMemo(() => {
    return interUnitNetPairs.filter((p) => {
      if (selectedCompanyFilter === 'ALL') return true;
      return (
        p.lenderCompanyId === selectedCompanyFilter ||
        p.borrowerCompanyId === selectedCompanyFilter
      );
    });
  }, [interUnitNetPairs, selectedCompanyFilter]);

  const visibleInterUnitLoans = useMemo(() => {
    return interUnitLoans.filter((loan) => {
      if (
        selectedCompanyFilter !== 'ALL' &&
        loan.lenderCompanyId !== selectedCompanyFilter &&
        loan.borrowerCompanyId !== selectedCompanyFilter
      ) {
        return false;
      }
      if (interUnitStatusFilter === 'pendiente' && loan.status !== 'pendiente') {
        return false;
      }
      return true;
    });
  }, [interUnitLoans, selectedCompanyFilter, interUnitStatusFilter]);

  const totalInterUnitPending = useMemo(
    () =>
      interUnitLoans
        .filter((l) => {
          if (l.status !== 'pendiente') return false;
          if (selectedCompanyFilter === 'ALL') return true;
          return (
            l.lenderCompanyId === selectedCompanyFilter ||
            l.borrowerCompanyId === selectedCompanyFilter
          );
        })
        .reduce((sum, l) => sum + l.remainingAmount, 0),
    [interUnitLoans, selectedCompanyFilter]
  );

  // Sync new account default Unidad de Negocio with global filter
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

  // Sync transfer Origin & Destination Business Units
  useEffect(() => {
    if (activeCompanies.length === 0) {
      setTrFromCompanyId('');
      setTrToCompanyId('');
      return;
    }
    let nextFromCo = trFromCompanyId;
    if (
      selectedCompanyFilter !== 'ALL' &&
      activeCompanies.some((c) => c.id === selectedCompanyFilter) &&
      (!nextFromCo || !activeCompanies.some((c) => c.id === nextFromCo))
    ) {
      nextFromCo = selectedCompanyFilter;
    } else if (!nextFromCo || !activeCompanies.some((c) => c.id === nextFromCo)) {
      nextFromCo =
        selectedCompanyFilter !== 'ALL' &&
        activeCompanies.some((c) => c.id === selectedCompanyFilter)
          ? selectedCompanyFilter
          : activeCompanies[0].id;
    }
    if (nextFromCo !== trFromCompanyId) {
      setTrFromCompanyId(nextFromCo);
    }

    if (transferMode === 'traspaso') {
      if (trToCompanyId !== nextFromCo) setTrToCompanyId(nextFromCo);
    } else {
      const otherUnits = activeCompanies.filter((c) => c.id !== nextFromCo);
      const validDestCo = otherUnits.some((c) => c.id === trToCompanyId)
        ? trToCompanyId
        : otherUnits[0]?.id || '';
      if (validDestCo !== trToCompanyId) {
        setTrToCompanyId(validDestCo);
      }
    }
  }, [activeCompanies, selectedCompanyFilter, transferMode, trFromCompanyId, trToCompanyId]);

  // Keep Origin Unit synced when user switches top Unidad de Negocio filter
  useEffect(() => {
    if (
      selectedCompanyFilter !== 'ALL' &&
      activeCompanies.some((c) => c.id === selectedCompanyFilter)
    ) {
      setTrFromCompanyId(selectedCompanyFilter);
    }
  }, [selectedCompanyFilter, activeCompanies]);

  // Sync Origin & Destination Account selects inside their respective Business Units
  useEffect(() => {
    const validFrom = originUnitAccounts.some((a) => a.id === trFromAccountId)
      ? trFromAccountId
      : originUnitAccounts[0]?.id || '';
    if (validFrom !== trFromAccountId) {
      setTrFromAccountId(validFrom);
    }

    const validTo = destUnitAccounts.some((a) => a.id === trToAccountId) ? trToAccountId : '';
    if (transferMode === 'traspaso') {
      if (!validTo || validTo === validFrom) {
        const secondSameUnit = destUnitAccounts.find((a) => a.id !== validFrom);
        const nextTo = secondSameUnit?.id || '';
        if (nextTo !== trToAccountId) setTrToAccountId(nextTo);
      }
    } else {
      if (!validTo) {
        const nextTo = destUnitAccounts[0]?.id || '';
        if (nextTo !== trToAccountId) setTrToAccountId(nextTo);
      }
    }
  }, [originUnitAccounts, destUnitAccounts, trFromAccountId, trToAccountId, transferMode]);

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
          totalLoanDeposits: acc.totalLoanDeposits + (item.totalLoanDeposits || 0),
          totalExpenses: acc.totalExpenses + item.totalExpenses,
          netTransfers: acc.netTransfers + (item.totalTransfersIn - item.totalTransfersOut),
          currentBalance: acc.currentBalance + item.currentBalance,
          activeCount: acc.activeCount + 1,
        }),
        {
          initialBalance: 0,
          totalIncomes: 0,
          totalLoanDeposits: 0,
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
      kind: 'ingreso' | 'egreso' | 'prestamo_deposito' | 'traspaso_salida' | 'traspaso_entrada';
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
      .filter((e) => e.isActive !== false && e.approvalStatus === 'autorizado' && Boolean(e.accountId))
      .map((e) => {
        const tf = getDisplayTrackingFolio('E', e);
        const extraParts = [
          tf,
          e.invoiceFolio ? `Fact: ${e.invoiceFolio}` : null,
          e.projectId ? `Obra: ${e.projectName}` : 'Operación General / Oficina',
          e.category ? EXPENSE_CATEGORY_LABELS[e.category] : null,
          e.contractorName ? `Benef.: ${e.contractorName}` : null,
          e.fundedByLoanName ? `Fondeado con: ${e.fundedByLoanName}` : null,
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

    const loanDepositRows: LedgerRow[] = loansCredits
      .filter(
        (l) =>
          l.isActive !== false &&
          l.status !== 'rechazado' &&
          l.status !== 'pendiente_autorizacion' &&
          l.depositToAccount &&
          !l.sourceExpenseId &&
          Boolean(l.accountId) &&
          l.originalAmount > 0
      )
      .map((l) => {
        const acc = accounts.find((a) => a.id === l.accountId);
        return {
          id: `loan-dep-${l.id}`,
          date: l.date,
          kind: 'prestamo_deposito',
          concept: `${l.kind === 'prestamo' ? 'Préstamo recibido' : 'Disposición crédito'}: ${l.title}`,
          companyId: l.companyId,
          companyName: l.companyName,
          accountId: l.accountId || '',
          accountName: acc?.name || l.accountName || 'Cuenta',
          projectId: l.projectId,
          clientId: l.clientId,
          extra: [
            `Acreedor: ${l.institution}`,
            l.projectName ? `Obra: ${l.projectName}` : 'Fondo general',
            'Depósito de préstamo (+)',
          ].join(' · '),
          amount: l.originalAmount,
          timestamp: l.timestamp,
        };
      });

    const transferRows: LedgerRow[] = [];
    bankTransfers
      .filter((t) => t.isActive !== false)
      .forEach((t) => {
        const fromAcc = accounts.find((a) => a.id === t.fromAccountId);
        const toAcc = accounts.find((a) => a.id === t.toAccountId);
        const fromCoName = fromAcc?.companyName || t.fromCompanyName;
        const toCoName = toAcc?.companyName || t.toCompanyName;
        const isInterUnit =
          t.transferKind === 'prestamo_interunidad' ||
          t.transferKind === 'devolucion_interunidad' ||
          t.fromCompanyId !== t.toCompanyId;
        const kindLabel =
          t.transferKind === 'prestamo_interunidad'
            ? `Préstamo entre Empresas (${fromCoName} → ${toCoName})`
            : t.transferKind === 'devolucion_interunidad'
            ? `Devolución entre Empresas (${fromCoName} → ${toCoName})`
            : isInterUnit
            ? `Cruce entre Empresas (${fromCoName} → ${toCoName})`
            : 'Traspaso interno (misma Empresa)';
        const refPart = t.reference ? ` · Ref: ${t.reference}` : '';

        if (selectedAccountId === 'ALL') {
          const isIncomingForFilteredUnit =
            selectedCompanyFilter !== 'ALL' &&
            t.toCompanyId === selectedCompanyFilter &&
            t.fromCompanyId !== selectedCompanyFilter;
          transferRows.push({
            id: `${t.id}-${isIncomingForFilteredUnit ? 'in' : 'out'}`,
            date: t.date,
            kind: isIncomingForFilteredUnit ? 'traspaso_entrada' : 'traspaso_salida',
            concept: t.concept,
            companyId: isIncomingForFilteredUnit
              ? t.toCompanyId
              : fromAcc?.companyId || t.fromCompanyId || '',
            companyName:
              fromCoName === toCoName ? fromCoName : `${fromCoName} → ${toCoName}`,
            accountId: isIncomingForFilteredUnit ? t.toAccountId : t.fromAccountId,
            accountName: `${t.fromAccountName} → ${t.toAccountName}`,
            extra: `${kindLabel}${refPart}`,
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
              companyId: fromAcc?.companyId || t.fromCompanyId || '',
              companyName: fromCoName,
              accountId: t.fromAccountId,
              accountName: t.fromAccountName,
              extra: `${
                t.transferKind === 'prestamo_interunidad'
                  ? `Préstamo enviado a ${toCoName} (${t.toAccountName})`
                  : t.transferKind === 'devolucion_interunidad'
                  ? `Devolución enviada a ${toCoName} (${t.toAccountName})`
                  : `Enviado hacia ${t.toAccountName} (${toCoName})`
              }${refPart}`,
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
              companyId: toAcc?.companyId || t.toCompanyId || '',
              companyName: toCoName,
              accountId: t.toAccountId,
              accountName: t.toAccountName,
              extra: `${
                t.transferKind === 'prestamo_interunidad'
                  ? `Préstamo recibido de ${fromCoName} (${t.fromAccountName})`
                  : t.transferKind === 'devolucion_interunidad'
                  ? `Devolución recibida de ${fromCoName} (${t.fromAccountName})`
                  : `Recibido desde ${t.fromAccountName} (${fromCoName})`
              }${refPart}`,
              amount: t.amount,
              timestamp: t.timestamp,
              transferRecord: t,
            });
          }
        }
      });

    return [...incRows, ...loanDepositRows, ...expRows, ...transferRows]
      .filter((m) => {
        if (ledgerKindFilter === 'ingreso' && m.kind !== 'ingreso') return false;
        if (ledgerKindFilter === 'egreso' && m.kind !== 'egreso') return false;
        if (ledgerKindFilter === 'prestamo_deposito' && m.kind !== 'prestamo_deposito') return false;
        if (
          ledgerKindFilter === 'traspaso' &&
          (!m.transferRecord ||
            m.transferRecord.transferKind === 'prestamo_interunidad' ||
            m.transferRecord.transferKind === 'devolucion_interunidad')
        ) {
          return false;
        }
        if (
          ledgerKindFilter === 'interunidad' &&
          (!m.transferRecord ||
            (m.transferRecord.transferKind !== 'prestamo_interunidad' &&
              m.transferRecord.transferKind !== 'devolucion_interunidad' &&
              m.transferRecord.fromCompanyId === m.transferRecord.toCompanyId))
        ) {
          return false;
        }
        const matchCo =
          selectedCompanyFilter === 'ALL' ||
          m.companyId === selectedCompanyFilter ||
          (m.transferRecord &&
            (m.transferRecord.toCompanyId === selectedCompanyFilter ||
              m.transferRecord.fromCompanyId === selectedCompanyFilter ||
              accounts.find((a) => a.id === m.transferRecord!.toAccountId)?.companyId ===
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
    loansCredits,
    bankTransfers,
    accounts,
    selectedCompanyFilter,
    selectedAccountId,
    ledgerKindFilter,
    ledgerFilter,
  ]);

  const buildAccountsExport = () => ({
    ...getCompanyReportBranding(selectedFilterCompanyObj),
    filename: 'CDO_Control_Bancario',
    sheetName: 'Cuentas Bancos y Efectivo',
    title: selectedFilterCompanyName
      ? `Control Bancario y Efectivo · ${selectedFilterCompanyName}`
      : 'Control y Conciliación Bancaria y Efectivo',
    subtitle: `${filteredAccounts.length} cuentas listadas (${totals.activeCount} activas)`,
    kpis: [
      { label: 'Saldo Inicial', value: `$${fmt(totals.initialBalance)}` },
      { label: 'Ingresos (+)', value: `+$${fmt(totals.totalIncomes)}` },
      { label: 'Préstamos (+)', value: `+$${fmt(totals.totalLoanDeposits)}` },
      { label: 'Egresos (−)', value: `-$${fmt(totals.totalExpenses)}` },
      { label: 'Saldo Actual Activo', value: `$${fmt(totals.currentBalance)}` },
    ],
    columns: [
      { header: 'Cuenta (Banco o Efectivo)', key: 'name', width: 22 },
      { header: 'No. Cuenta', key: 'accountNumber', width: 15 },
      { header: 'Tipo', key: 'type', width: 11 },
      { header: 'Empresa', key: 'companyName', width: 18 },
      { header: 'Saldo Inicial', key: 'initialBalance', format: 'currency' as const, width: 14 },
      { header: 'Ingresos (+)', key: 'totalIncomes', format: 'currency' as const, width: 14 },
      { header: 'Préstamos (+)', key: 'totalLoanDeposits', format: 'currency' as const, width: 14 },
      { header: 'Egresos (−)', key: 'totalExpenses', format: 'currency' as const, width: 14 },
      { header: 'Traspasos / Cruces (±)', key: 'netTransfers', format: 'currency' as const, width: 16 },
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
      totalLoanDeposits: a.totalLoanDeposits || 0,
      totalExpenses: a.totalExpenses,
      netTransfers: a.totalTransfersIn - a.totalTransfersOut,
      currentBalance: a.currentBalance,
      estado: a.isActive === false ? 'Inactivo' : 'Activo',
    })),
    summaryRow: {
      name: `CONSOLIDADO ACTIVO (${totals.activeCount})`,
      initialBalance: totals.initialBalance,
      totalIncomes: totals.totalIncomes,
      totalLoanDeposits: totals.totalLoanDeposits,
      totalExpenses: totals.totalExpenses,
      netTransfers: totals.netTransfers,
      currentBalance: totals.currentBalance,
    },
    orientation: 'landscape' as const,
  });

  const buildLedgerExport = () => ({
    ...getCompanyReportBranding(selectedFilterCompanyObj),
    filename: 'CDO_Movimientos_Bancarios',
    sheetName: 'Movimientos Cuentas',
    title: selectedFilterCompanyName
      ? `Movimientos de Bancos y Efectivo · ${selectedFilterCompanyName}`
      : 'Movimientos Sincronizados de Bancos y Efectivo',
    subtitle: `${ledgerMovements.length} movimientos`,
    columns: [
      { header: 'Folio Seg.', key: 'trackingFolio', width: 13 },
      { header: 'Fecha', key: 'date', width: 12 },
      { header: 'Tipo', key: 'tipo', width: 20 },
      { header: 'Factura / Ref.', key: 'folio', width: 16 },
      { header: 'Concepto', key: 'concept', width: 28 },
      { header: 'Cuenta', key: 'accountName', width: 20 },
      { header: 'Empresa', key: 'companyName', width: 20 },
      { header: 'Referencia / Rubro / Beneficiario', key: 'extra', width: 28 },
      { header: 'Monto', key: 'amount', format: 'currency' as const, width: 16 },
    ],
    rows: ledgerMovements.map((m) => ({
      trackingFolio: m.trackingFolio || '—',
      date: m.date,
      tipo:
        m.kind === 'ingreso'
          ? 'Ingreso (+)'
          : m.kind === 'prestamo_deposito'
          ? 'Préstamo Recibido (+)'
          : m.kind === 'egreso'
          ? 'Egreso (−)'
          : m.transferRecord?.transferKind === 'prestamo_interunidad'
          ? 'Préstamo Inter-Empresa'
          : m.transferRecord?.transferKind === 'devolucion_interunidad'
          ? 'Devolución Inter-Empresa'
          : m.kind === 'traspaso_entrada'
          ? 'Traspaso (+)'
          : 'Traspaso (⇄)',
      folio: m.folio || m.transferRecord?.reference || '—',
      concept: m.concept,
      accountName: m.accountName,
      companyName: m.companyName,
      extra: m.extra,
      amount:
        m.kind === 'ingreso' || m.kind === 'prestamo_deposito' || m.kind === 'traspaso_entrada'
          ? m.amount
          : -m.amount,
    })),
    orientation: 'landscape' as const,
  });

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyUser) return;
    const resolvedCompanyId = isCompanyLocked
      ? selectedCompanyFilter
      : newAccCompanyId || activeCompanies[0]?.id || '';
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
    if (isReadOnlyUser) return;
    setTransferError(null);
    const amt = parseFloat(trAmount);
    if (!trFromCompanyId || !trFromAccountId) {
      setTransferError('Selecciona la Empresa y Cuenta de origen.');
      return;
    }
    if (transferMode === 'prestamo_interunidad' && (!trToCompanyId || trToCompanyId === trFromCompanyId)) {
      setTransferError('Selecciona una Empresa destino distinta a la de origen.');
      return;
    }
    if (!trToAccountId) {
      setTransferError('Selecciona la cuenta destino dentro de la Empresa receptora.');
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
    const created = addBankTransfer({
      date: trDate,
      fromAccountId: trFromAccountId,
      toAccountId: trToAccountId,
      amount: amt,
      transferKind: transferMode,
      concept:
        trConcept.trim() ||
        (transferMode === 'prestamo_interunidad'
          ? `Préstamo entre Empresas: ${trFromAcc?.companyName || ''} → ${trToAcc?.companyName || ''}`
          : 'Traspaso interno entre cuentas propias'),
      reference: trReference.trim() || undefined,
    });
    if (created) {
      setFeedback(
        transferMode === 'prestamo_interunidad'
          ? `Préstamo entre Empresas guardado: ${created.fromCompanyName} (${created.fromAccountName}) prestó $${fmt(created.amount)} → ${created.toCompanyName} (${created.toAccountName}). Saldos y deuda interna actualizados.`
          : `Traspaso interno guardado: $${fmt(created.amount)} movidos de ${created.fromAccountName} → ${created.toAccountName}. Saldos actualizados sin alterar Ingresos ni Egresos.`
      );
      setTrAmount('');
      setTrConcept('');
      setTrReference('');
      setShowTransferForm(false);
    }
  };

  const openRepayLoan = (loan: InterUnitLoanComputed) => {
    const borrowerAccs = activeAccountsList.filter((a) => a.companyId === loan.borrowerCompanyId);
    const lenderAccs = activeAccountsList.filter((a) => a.companyId === loan.lenderCompanyId);
    const defaultFrom =
      borrowerAccs.find((a) => a.id === loan.transfer.toAccountId)?.id || borrowerAccs[0]?.id || '';
    const defaultTo =
      lenderAccs.find((a) => a.id === loan.transfer.fromAccountId)?.id || lenderAccs[0]?.id || '';
    setRepayingLoan(loan);
    setRepFromAccountId(defaultFrom);
    setRepToAccountId(defaultTo);
    setRepAmount(loan.remainingAmount.toFixed(2));
    setRepDate(new Date().toISOString().split('T')[0]);
    setRepReference('');
    setRepConcept(`Devolución préstamo: ${loan.borrowerCompanyName} → ${loan.lenderCompanyName}`);
    setRepError(null);
  };

  const handleSubmitRepayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayingLoan) return;
    setRepError(null);
    const amt = parseFloat(repAmount);
    if (!repFromAccountId || !repToAccountId) {
      setRepError('Selecciona la cuenta origen (quien devuelve) y la cuenta destino (quien recibe).');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setRepError('Ingresa un monto de devolución mayor a $0.00.');
      return;
    }
    if (amt > repayingLoan.remainingAmount + 0.01) {
      setRepError(
        `El monto excede el saldo pendiente de este préstamo ($${fmt(repayingLoan.remainingAmount)}).`
      );
      return;
    }
    const created = addBankTransfer({
      date: repDate,
      fromAccountId: repFromAccountId,
      toAccountId: repToAccountId,
      amount: amt,
      transferKind: 'devolucion_interunidad',
      linkedTransferId: repayingLoan.transfer.id,
      concept:
        repConcept.trim() ||
        `Devolución préstamo: ${repayingLoan.borrowerCompanyName} → ${repayingLoan.lenderCompanyName}`,
      reference: repReference.trim() || undefined,
    });
    if (created) {
      setFeedback(
        `Devolución registrada: ${created.fromCompanyName} (${created.fromAccountName}) devolvió $${fmt(created.amount)} → ${created.toCompanyName} (${created.toAccountName}).`
      );
      setRepayingLoan(null);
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
            Administra cuentas bancarias, cajas y cruces por Empresa · Saldo Actual = Inicial + Ingresos (+) + Préstamos (+) − Egresos (−) ± Traspasos y Cruces
          </p>
        </div>

        {!isReadOnlyUser && (
          <div className="flex flex-wrap items-center gap-2 self-start">
            <button
              type="button"
              onClick={() => {
                if (showTransferForm && transferMode === 'prestamo_interunidad') {
                  setShowTransferForm(false);
                } else {
                  setTransferMode('prestamo_interunidad');
                  setShowTransferForm(true);
                  setShowNewAccountForm(false);
                  setTransferError(null);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-violet-700 hover:bg-violet-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              <Building2 className="w-4 h-4 text-amber-300" />
              <span>
                {showTransferForm && transferMode === 'prestamo_interunidad'
                  ? 'Cerrar Cruce'
                  : 'Préstamo / Cruce entre Empresas'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (showTransferForm && transferMode === 'traspaso') {
                  setShowTransferForm(false);
                } else {
                  setTransferMode('traspaso');
                  setShowTransferForm(true);
                  setShowNewAccountForm(false);
                  setTransferError(null);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4 text-amber-300" />
              <span>
                {showTransferForm && transferMode === 'traspaso'
                  ? 'Cerrar Traspaso'
                  : 'Traspaso Interno'}
              </span>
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
              <span>{showNewAccountForm ? 'Cerrar Formulario' : '+ Nueva Cuenta'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Transfer / Inter-Company Loan Form with Explicit Origin & Destination Empresa + Account */}
      {showTransferForm && !isReadOnlyUser && (
        <form
          onSubmit={handleCreateTransfer}
          className={`bg-white border-2 rounded-2xl p-5 shadow-2xs space-y-4 ${
            transferMode === 'prestamo_interunidad' ? 'border-violet-300' : 'border-indigo-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              {transferMode === 'prestamo_interunidad' ? (
                <Building2 className="w-4 h-4 text-violet-700" />
              ) : (
                <ArrowLeftRight className="w-4 h-4 text-indigo-700" />
              )}
              <h2 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                {transferMode === 'prestamo_interunidad'
                  ? 'Préstamo / Cruce entre Empresas'
                  : 'Traspaso Interno (Misma Empresa)'}
              </h2>
            </div>

            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setTransferMode('traspaso');
                  setTransferError(null);
                }}
                className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  transferMode === 'traspaso'
                    ? 'bg-indigo-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Traspaso Interno
              </button>
              <button
                type="button"
                onClick={() => {
                  setTransferMode('prestamo_interunidad');
                  setTransferError(null);
                }}
                className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  transferMode === 'prestamo_interunidad'
                    ? 'bg-violet-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Préstamo entre Empresas
              </button>
            </div>
          </div>

          {transferMode === 'prestamo_interunidad' && activeCompanies.length < 2 && (
            <div className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-3.5 py-2.5 rounded-xl">
              Necesitas al menos <strong>2 Empresas activas</strong> (ej. Empresa A y Empresa B) en Catálogos para registrar un préstamo o cruce entre empresas.
            </div>
          )}

          {/* Two explicit side-by-side blocks: ORIGIN (Empresa + Account) and DESTINATION (Empresa + Account) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* ORIGIN BLOCK */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wide text-rose-700">
                  1. Origen (Sale dinero)
                </span>
                <span className="text-[10px] font-semibold text-slate-500">
                  {transferMode === 'prestamo_interunidad' ? 'Empresa que presta' : 'Cuenta que envía'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Empresa Origen *
                  </label>
                  <select
                    required
                    value={trFromCompanyId}
                    onChange={(e) => setTrFromCompanyId(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-xl cursor-pointer"
                  >
                    {activeCompanies.length === 0 && (
                      <option value="">-- Sin Empresas --</option>
                    )}
                    {activeCompanies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Cuenta Origen *
                  </label>
                  <select
                    required
                    value={trFromAccountId}
                    onChange={(e) => setTrFromAccountId(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl cursor-pointer"
                  >
                    {originUnitAccounts.length === 0 && (
                      <option value="">-- Sin cuentas en esta Empresa --</option>
                    )}
                    {originUnitAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} [{a.type === 'banco' ? 'Banco' : 'Efectivo'}] · ${fmt(a.currentBalance)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* DESTINATION BLOCK */}
            <div
              className={`border rounded-xl p-3.5 space-y-2.5 ${
                transferMode === 'prestamo_interunidad'
                  ? 'bg-violet-50/60 border-violet-200'
                  : 'bg-indigo-50/50 border-indigo-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wide text-emerald-700">
                  2. Destino (Entra dinero)
                </span>
                <span className="text-[10px] font-semibold text-slate-500">
                  {transferMode === 'prestamo_interunidad'
                    ? 'Empresa receptora'
                    : 'Misma Empresa'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Empresa Destino *
                  </label>
                  <select
                    required
                    disabled={transferMode === 'traspaso'}
                    value={transferMode === 'traspaso' ? trFromCompanyId : trToCompanyId}
                    onChange={(e) => setTrToCompanyId(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-xl cursor-pointer disabled:bg-slate-100 disabled:text-slate-600"
                  >
                    {destCompanyOptions.length === 0 && (
                      <option value="">-- Sin otra Empresa activa --</option>
                    )}
                    {destCompanyOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Cuenta Destino *
                  </label>
                  <select
                    required
                    value={trToAccountId}
                    onChange={(e) => setTrToAccountId(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl cursor-pointer"
                  >
                    {destUnitAccounts.filter((a) => transferMode === 'prestamo_interunidad' || a.id !== trFromAccountId).length === 0 && (
                      <option value="">-- Sin cuentas destino disponibles --</option>
                    )}
                    {destUnitAccounts
                      .filter((a) => transferMode === 'prestamo_interunidad' || a.id !== trFromAccountId)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} [{a.type === 'banco' ? 'Banco' : 'Efectivo'}] · ${fmt(a.currentBalance)}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Amount, Date, Concept & Reference */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Monto (MXN) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={trAmount}
                onChange={(e) => setTrAmount(e.target.value)}
                placeholder="30000.00"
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

            <div className="lg:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Concepto / Motivo</label>
              <input
                type="text"
                value={trConcept}
                onChange={(e) => setTrConcept(e.target.value)}
                placeholder={
                  transferMode === 'prestamo_interunidad'
                    ? 'Ej. Préstamo de Empresa A a Empresa B para liquidez de obra'
                    : 'Ej. Fondeo Caja Chica / Traspaso interbancario'
                }
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Referencia / Folio SPEI (Opcional)
              </label>
              <input
                type="text"
                value={trReference}
                onChange={(e) => setTrReference(e.target.value)}
                placeholder="Ej. SPEI-88241 o Efectivo"
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:bg-white"
              />
            </div>
          </div>

          {/* Live Summary Preview */}
          {trFromAcc && trToAcc && parseFloat(trAmount) > 0 && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs border flex flex-wrap items-center justify-between gap-2 ${
                transferMode === 'prestamo_interunidad'
                  ? 'bg-violet-50 border-violet-200 text-violet-950'
                  : 'bg-indigo-50 border-indigo-200 text-indigo-950'
              }`}
            >
              <div>
                <strong>{trFromAcc.companyName}</strong> ({trFromAcc.name}){' '}
                {transferMode === 'prestamo_interunidad' ? 'presta' : 'traspasa'}{' '}
                <strong className="font-mono">${fmt(parseFloat(trAmount) || 0)}</strong> →{' '}
                <strong>{trToAcc.companyName}</strong> ({trToAcc.name})
              </div>
              <span className="text-[11px] font-semibold">
                {transferMode === 'prestamo_interunidad'
                  ? `Quedará saldo pendiente por devolver: ${trToAcc.companyName} debe a ${trFromAcc.companyName}`
                  : 'No altera Ingresos ni Egresos del Resumen'}
              </span>
            </div>
          )}

          {transferError && (
            <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
              {transferError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              Se descontará de la cuenta origen y se abonará a la cuenta destino al instante, sin distorsionar Ingresos ni Egresos operativos.
            </span>
            <button
              type="submit"
              disabled={
                !trFromAccountId ||
                !trToAccountId ||
                trFromAccountId === trToAccountId ||
                (transferMode === 'prestamo_interunidad' && activeCompanies.length < 2)
              }
              className={`px-5 py-2 disabled:opacity-40 text-white text-xs font-bold rounded-xl cursor-pointer ${
                transferMode === 'prestamo_interunidad'
                  ? 'bg-violet-700 hover:bg-violet-800'
                  : 'bg-indigo-700 hover:bg-indigo-800'
              }`}
            >
              {transferMode === 'prestamo_interunidad'
                ? 'Registrar Préstamo entre Empresas'
                : 'Aplicar Traspaso Interno'}
            </button>
          </div>
        </form>
      )}

      {/* Add New Bank / Cash Account Form */}
      {showNewAccountForm && !isReadOnlyUser && (
        <form
          onSubmit={handleCreateAccount}
          className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4"
        >
          <h2 className="text-sm font-black text-slate-900 uppercase tracking-wide border-b border-slate-100 pb-2.5">
            Alta de Cuenta (Banco o Efectivo)
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nombre de Cuenta *
              </label>
              <input
                type="text"
                required
                value={newAccName}
                onChange={(e) => setNewAccName(e.target.value)}
                placeholder="Ej. Efectivo Empresa A / BBVA Empresa B"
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
                Empresa *
              </label>
              {isCompanyLocked && selectedFilterCompanyName ? (
                <div className="w-full px-3 py-2 text-xs font-bold bg-slate-100 border border-slate-300 text-slate-800 rounded-xl flex items-center justify-between gap-2">
                  <span className="truncate">{selectedFilterCompanyName}</span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-200 text-[10px] font-bold text-slate-600 shrink-0">
                    <Lock className="w-2.5 h-2.5" />
                    Activa
                  </span>
                </div>
              ) : (
                <select
                  required
                  value={newAccCompanyId}
                  onChange={(e) => setNewAccCompanyId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-amber-500 cursor-pointer"
                >
                  {activeCompanies.length === 0 && (
                    <option value="">-- Da de alta una Empresa en Catálogos --</option>
                  )}
                  {activeCompanies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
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
                Primero registra una Empresa en Catálogos y Clientes.
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={activeCompanies.length === 0 || (!isCompanyLocked && !newAccCompanyId)}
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
                <th className="py-3 px-4 text-left font-bold min-w-[165px]">Cuenta (Banco o Efectivo)</th>
                <th className="py-3 px-3 text-left font-bold whitespace-nowrap">No. Cuenta</th>
                <th className="py-3 px-3 text-center font-bold whitespace-nowrap">Tipo</th>
                <th className="py-3 px-4 text-left font-bold min-w-[140px]">Empresa</th>
                <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Saldo Inicial</th>
                <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Ingresos (+)</th>
                <th className="py-3 px-3 text-right font-bold whitespace-nowrap">Préstamos (+)</th>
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
                    <td
                      className={`py-3.5 px-3 text-right font-mono tabular-nums font-semibold ${
                        (acc.totalLoanDeposits || 0) > 0 ? 'text-blue-700' : 'text-slate-400'
                      }`}
                    >
                      {(acc.totalLoanDeposits || 0) > 0 ? `+$${fmt(acc.totalLoanDeposits || 0)}` : '$0.00'}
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
                            {!isReadOnlyUser && (
                              <>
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
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredAccounts.length === 0 && (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-xs text-slate-400">
                    No hay cuentas registradas. Usa "+ Nueva Cuenta" para dar de alta la primera (banco o efectivo).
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
                <td className="py-3.5 px-3 text-right font-mono tabular-nums text-blue-800">
                  +${fmt(totals.totalLoanDeposits)}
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

      {/* Inter-Business-Unit Loans & Balances Panel */}
      {(interUnitLoans.length > 0 || activeCompanies.length >= 2) && (
        <div className="bg-white border border-violet-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="px-5 py-3.5 border-b border-violet-100 flex flex-wrap items-center justify-between gap-2 bg-violet-50/60">
            <div>
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-violet-700" />
                <h3 className="text-xs font-black text-violet-950 uppercase tracking-wide">
                  Préstamos y Saldos entre Empresas
                </h3>
                {totalInterUnitPending > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-violet-700 text-white text-[10px] font-black font-mono">
                    Pendiente: ${fmt(totalInterUnitPending)}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5">
                {selectedFilterCompanyName
                  ? `Mostrando préstamos y cruces donde participa ${selectedFilterCompanyName}`
                  : 'Control en tiempo real de cruces y préstamos internos entre todas las Empresas'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {interUnitLoans.length > 0 && (
                <select
                  value={interUnitStatusFilter}
                  onChange={(e) =>
                    setInterUnitStatusFilter(e.target.value as 'pendiente' | 'ALL')
                  }
                  className="px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-violet-200 rounded-lg cursor-pointer"
                >
                  <option value="pendiente">Solo con saldo pendiente</option>
                  <option value="ALL">Todos (pendientes y liquidados)</option>
                </select>
              )}
              {!isReadOnlyUser && (
                <button
                  type="button"
                  onClick={() => {
                    setTransferMode('prestamo_interunidad');
                    setShowTransferForm(true);
                    setShowNewAccountForm(false);
                    setTransferError(null);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-violet-700 hover:bg-violet-800 text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-amber-300" />
                  <span>+ Registrar Préstamo / Cruce</span>
                </button>
              )}
            </div>
          </div>

          {/* Net Pairs Strip */}
          {visibleInterUnitPairs.length > 0 && (
            <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-100 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {visibleInterUnitPairs.map((pair) => {
                const isLenderView =
                  selectedCompanyFilter !== 'ALL' &&
                  pair.lenderCompanyId === selectedCompanyFilter;
                const isBorrowerView =
                  selectedCompanyFilter !== 'ALL' &&
                  pair.borrowerCompanyId === selectedCompanyFilter;
                return (
                  <div
                    key={pair.key}
                    className={`rounded-xl border px-3.5 py-2.5 bg-white flex items-center justify-between gap-2 ${
                      pair.netOwed <= 0.009
                        ? 'border-emerald-200'
                        : isLenderView
                        ? 'border-emerald-300'
                        : isBorrowerView
                        ? 'border-amber-300'
                        : 'border-violet-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 truncate">
                        {pair.netOwed <= 0.009
                          ? `${pair.lenderCompanyName} ↔ ${pair.borrowerCompanyName}`
                          : `${pair.borrowerCompanyName} debe a ${pair.lenderCompanyName}`}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        Prestado: ${fmt(pair.totalLent)} · Devuelto: ${fmt(pair.totalRepaid)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-sm font-mono font-black ${
                          pair.netOwed <= 0.009
                            ? 'text-emerald-700'
                            : isLenderView
                            ? 'text-emerald-700'
                            : isBorrowerView
                            ? 'text-amber-700'
                            : 'text-violet-800'
                        }`}
                      >
                        {pair.netOwed <= 0.009 ? 'Saldado' : `$${fmt(pair.netOwed)}`}
                      </div>
                      {pair.netOwed > 0.009 && (
                        <div className="text-[10px] font-bold text-slate-500">
                          {isLenderView
                            ? 'Por cobrar'
                            : isBorrowerView
                            ? 'Por pagar'
                            : `${pair.pendingLoansCount} activo(s)`}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Repayment Inline Form when user clicks "+ Devolver" */}
          {repayingLoan && (
            <form
              onSubmit={handleSubmitRepayment}
              className="mx-5 my-3.5 bg-emerald-50/70 border-2 border-emerald-300 rounded-xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 pb-2">
                <div className="flex items-center gap-2 text-xs font-black text-emerald-950">
                  <RotateCcw className="w-4 h-4 text-emerald-700" />
                  <span>
                    Registrar Devolución: {repayingLoan.borrowerCompanyName} →{' '}
                    {repayingLoan.lenderCompanyName} (Pendiente: ${fmt(repayingLoan.remainingAmount)})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setRepayingLoan(null)}
                  className="text-slate-500 hover:text-slate-800 p-1 rounded cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Cuenta Origen ({repayingLoan.borrowerCompanyName}) *
                  </label>
                  <select
                    required
                    value={repFromAccountId}
                    onChange={(e) => setRepFromAccountId(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl cursor-pointer"
                  >
                    {activeAccountsList
                      .filter((a) => a.companyId === repayingLoan.borrowerCompanyId)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} [{a.type === 'banco' ? 'Banco' : 'Efectivo'}] · ${fmt(a.currentBalance)}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Cuenta Destino ({repayingLoan.lenderCompanyName}) *
                  </label>
                  <select
                    required
                    value={repToAccountId}
                    onChange={(e) => setRepToAccountId(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl cursor-pointer"
                  >
                    {activeAccountsList
                      .filter((a) => a.companyId === repayingLoan.lenderCompanyId)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} [{a.type === 'banco' ? 'Banco' : 'Efectivo'}] · ${fmt(a.currentBalance)}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Monto a devolver *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={repayingLoan.remainingAmount}
                    required
                    value={repAmount}
                    onChange={(e) => setRepAmount(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border-2 border-emerald-400 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Fecha *</label>
                  <input
                    type="date"
                    required
                    value={repDate}
                    onChange={(e) => setRepDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-xl"
                  />
                </div>

                <div className="lg:col-span-4">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Concepto</label>
                  <input
                    type="text"
                    value={repConcept}
                    onChange={(e) => setRepConcept(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Referencia / SPEI (Opcional)
                  </label>
                  <input
                    type="text"
                    value={repReference}
                    onChange={(e) => setRepReference(e.target.value)}
                    placeholder="Ej. SPEI-DEV-01"
                    className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              {repError && (
                <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
                  {repError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRepayingLoan(null)}
                  className="px-3.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  Confirmar Devolución
                </button>
              </div>
            </form>
          )}

          {/* Individual Inter-Unit Loans List */}
          <div className="divide-y divide-slate-100">
            {visibleInterUnitLoans.map((loan) => (
              <div
                key={loan.transfer.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                        loan.status === 'liquidado'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-violet-100 text-violet-800'
                      }`}
                    >
                      {loan.status === 'liquidado' ? 'Liquidado' : 'Pendiente'}
                    </span>
                    <span className="text-xs font-black text-slate-900">
                      {loan.lenderCompanyName} → {loan.borrowerCompanyName}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">
                      {loan.transfer.date}
                    </span>
                    {loan.transfer.reference && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
                        Ref: {loan.transfer.reference}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-700 mt-0.5 truncate">
                    {loan.transfer.concept}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Sale de: <strong>{loan.transfer.fromAccountName}</strong> ({loan.lenderCompanyName}) → Entra a:{' '}
                    <strong>{loan.transfer.toAccountName}</strong> ({loan.borrowerCompanyName})
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-xs font-bold text-slate-500">
                      Prestado: ${fmt(loan.originalAmount)}
                      {loan.repaidAmount > 0 ? ` · Devuelto: $${fmt(loan.repaidAmount)}` : ''}
                    </div>
                    <div
                      className={`text-sm font-black ${
                        loan.status === 'liquidado' ? 'text-emerald-700' : 'text-violet-800'
                      }`}
                    >
                      {loan.status === 'liquidado'
                        ? 'Liquidado ($0.00)'
                        : `Pendiente: $${fmt(loan.remainingAmount)}`}
                    </div>
                  </div>

                  {loan.status === 'pendiente' && !isReadOnlyUser && (
                    <button
                      type="button"
                      onClick={() => openRepayLoan(loan)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Devolver</span>
                    </button>
                  )}

                  {isAdmin && !isReadOnlyUser && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTransfer(loan.transfer)}
                      title="Eliminar préstamo entre empresas (Solo Admin)"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}

            {visibleInterUnitLoans.length === 0 && (
              <div className="px-5 py-6 text-center text-xs text-slate-400">
                {interUnitLoans.length === 0
                  ? 'Aún no hay préstamos entre Empresas registrados. Usa "+ Registrar Préstamo / Cruce" para mover fondos entre empresas (ej. Empresa A → Empresa B).'
                  : 'No hay préstamos entre empresas pendientes con los filtros actuales.'}
              </div>
            )}
          </div>
        </div>
      )}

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
          unassignedProjectLabel="Operación General / Oficina (Sin obra)"
          placeholder="Buscar movimiento, contratista/proveedor, rubro, cuenta, obra, Empresa..."
          extraSlot={
            <select
              value={ledgerKindFilter}
              onChange={(e) =>
                setLedgerKindFilter(
                  e.target.value as
                    | 'ALL'
                    | 'ingreso'
                    | 'egreso'
                    | 'prestamo_deposito'
                    | 'traspaso'
                    | 'interunidad'
                )
              }
              className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-lg cursor-pointer"
            >
              <option value="ALL">Todos los movimientos</option>
              <option value="ingreso">Solo Ingresos (+)</option>
              <option value="prestamo_deposito">Solo Préstamos Recibidos (+)</option>
              <option value="egreso">Solo Egresos (−)</option>
              <option value="traspaso">Solo Traspasos Internos (⇄)</option>
              <option value="interunidad">Préstamos / Cruces entre Empresas</option>
            </select>
          }
        />

        <div className="divide-y divide-slate-100">
          {ledgerMovements.map((mov) => {
            const isTransfer =
              mov.kind === 'traspaso_salida' || mov.kind === 'traspaso_entrada';
            const isLoanDep = mov.kind === 'prestamo_deposito';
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
                        : isLoanDep
                        ? 'bg-blue-50 text-blue-700'
                        : isTransfer
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {mov.kind === 'ingreso' ? (
                      <ArrowDownLeft className="w-4 h-4" />
                    ) : isLoanDep ? (
                      <HandCoins className="w-4 h-4" />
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
                      {isLoanDep && (
                        <span className="px-1.5 py-0.2 rounded border bg-blue-50 text-blue-800 border-blue-200 text-[10px] font-bold">
                          Préstamo Recibido (+)
                        </span>
                      )}
                      {isTransfer && (
                        <span
                          className={`px-1.5 py-0.2 rounded border text-[10px] font-bold ${
                            mov.transferRecord?.transferKind === 'prestamo_interunidad'
                              ? 'bg-violet-50 text-violet-800 border-violet-200'
                              : mov.transferRecord?.transferKind === 'devolucion_interunidad'
                              ? 'bg-teal-50 text-teal-800 border-teal-200'
                              : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          }`}
                        >
                          {mov.transferRecord?.transferKind === 'prestamo_interunidad'
                            ? 'Préstamo Inter-Empresa'
                            : mov.transferRecord?.transferKind === 'devolucion_interunidad'
                            ? 'Devolución Inter-Empresa'
                            : 'Traspaso'}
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
                        : isLoanDep
                        ? 'text-blue-700'
                        : mov.kind === 'traspaso_entrada'
                        ? 'text-indigo-700'
                        : mov.kind === 'traspaso_salida'
                        ? 'text-indigo-900'
                        : 'text-rose-700'
                    }`}
                  >
                    {mov.kind === 'ingreso' || isLoanDep || mov.kind === 'traspaso_entrada'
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
                            : isLoanDep
                            ? 'Préstamo Depositado en Cuenta'
                            : mov.transferRecord?.transferKind === 'prestamo_interunidad'
                            ? 'Préstamo entre Empresas'
                            : mov.transferRecord?.transferKind === 'devolucion_interunidad'
                            ? 'Devolución entre Empresas'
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
                                : isLoanDep
                                ? 'Préstamo Recibido (+)'
                                : mov.transferRecord?.transferKind === 'prestamo_interunidad'
                                ? 'Préstamo entre Empresas'
                                : mov.transferRecord?.transferKind === 'devolucion_interunidad'
                                ? 'Devolución entre Empresas'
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
                          { label: 'Empresa', value: mov.companyName },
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
                  {mov.transferRecord && isAdmin && !isReadOnlyUser && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTransfer(mov.transferRecord!)}
                      title="Eliminar traspaso / cruce (Solo Admin)"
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
            { label: 'Empresa', value: viewingAccount.companyName },
            { label: 'Saldo Inicial', value: `$${fmt(viewingAccount.initialBalance)}` },
            { label: 'Total Ingresos (+)', value: `+$${fmt(viewingAccount.totalIncomes)}` },
            {
              label: 'Préstamos Depositados (+)',
              value: `+$${fmt(viewingAccount.totalLoanDeposits || 0)}`,
            },
            { label: 'Total Egresos (−)', value: `-$${fmt(viewingAccount.totalExpenses)}` },
            { label: 'Traspasos / Cruces Recibidos (+)', value: `+$${fmt(viewingAccount.totalTransfersIn)}` },
            { label: 'Traspasos / Cruces Enviados (−)', value: `-$${fmt(viewingAccount.totalTransfersOut)}` },
            { label: 'Saldo Actual', value: `$${fmt(viewingAccount.currentBalance)}`, highlight: true },
          ]}
          onEdit={
            !isReadOnlyUser
              ? () => {
                  setEditingAccountId(viewingAccount.id);
                  setEditForm({
                    name: viewingAccount.name,
                    accountNumber: viewingAccount.accountNumber || '',
                    type: viewingAccount.type,
                    companyId: viewingAccount.companyId,
                    initialBalance: String(viewingAccount.initialBalance),
                  });
                }
              : undefined
          }
          onToggleActive={!isReadOnlyUser ? () => toggleAccountActive(viewingAccount.id) : undefined}
          onDelete={isAdmin && !isReadOnlyUser ? () => setConfirmDeleteAcc(viewingAccount) : undefined}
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
        title={
          confirmDeleteTransfer?.transferKind === 'prestamo_interunidad'
            ? 'Eliminar Préstamo entre Empresas'
            : confirmDeleteTransfer?.transferKind === 'devolucion_interunidad'
            ? 'Eliminar Devolución entre Empresas'
            : 'Eliminar Traspaso entre Cuentas'
        }
        description={
          confirmDeleteTransfer
            ? `¿Deseas eliminar el movimiento de $${fmt(confirmDeleteTransfer.amount)} (${confirmDeleteTransfer.fromCompanyName}: ${confirmDeleteTransfer.fromAccountName} → ${confirmDeleteTransfer.toCompanyName}: ${confirmDeleteTransfer.toAccountName})? Los saldos de ambas cuentas se revertirán automáticamente.`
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
