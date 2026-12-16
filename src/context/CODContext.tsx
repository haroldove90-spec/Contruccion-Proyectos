import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  fetchAllCDOFromSupabase,
  fetchCDOUsersFromSupabase,
  getLastSupabaseSyncError,
  subscribeToCDORealtime,
  dbUpsertCompany,
  dbDeleteCompany,
  dbUpsertClient,
  dbDeleteClient,
  dbUpsertProject,
  dbDeleteProject,
  dbUpsertAccount,
  dbDeleteAccount,
  dbUpsertConcept,
  dbDeleteConcept,
  dbUpsertIncome,
  dbDeleteIncome,
  dbUpsertExpense,
  dbDeleteExpense,
  dbUpsertContractor,
  dbDeleteContractor,
  dbUpsertProjectContract,
  dbDeleteProjectContract,
  dbUpsertProjectAdjustment,
  dbDeleteProjectAdjustment,
  dbUpsertContractAdjustment,
  dbDeleteContractAdjustment,
  dbUpsertBankTransfer,
  dbDeleteBankTransfer,
  dbUpsertLoanCredit,
  dbDeleteLoanCredit,
  dbUpsertNotification,
  dbDeleteNotification,
  dbUpsertFeeCutoff,
  dbDeleteFeeCutoff,
  dbUpsertProfilePreset,
  dbDeleteProfilePreset,
  dbUpsertUser,
  dbDeleteUser,
  dbClearMovementsToZero,
  dbClearAllDataToZero,
  dbPropagateCompanyName,
  dbPropagateClientName,
  dbPropagateProjectName,
  dbPropagateContractorName,
  dbPropagateAccountName,
} from '../lib/cdoSupabaseSync';
import { sha256Hex } from '../lib/hash';

export interface CDOUser {
  id: string;
  fullName: string;
  username: string;
  passwordHash: string;
  role: 'admin' | 'administracion';
  email?: string;
  phone?: string;
  position?: string;
  profileLabel?: string;
  allowedModules?: string[];
  allowedCompanyIds?: string[];
  allowedProjectIds?: string[];
  onlyExpensesView?: boolean;
  autoApproveExpenses?: boolean;
  accessLevel?: 'captura' | 'consulta';
  isActive?: boolean;
}

export interface CDOProfilePreset {
  id: string;
  name: string;
  profileLabel: string;
  defaultPosition?: string;
  role: 'admin' | 'administracion';
  accessLevel: 'captura' | 'consulta';
  onlyExpensesView: boolean;
  autoApproveExpenses: boolean;
  allowedModules: string[];
  sortOrder: number;
}

export const DEFAULT_PROFILE_PRESETS: CDOProfilePreset[] = [
  {
    id: 'preset-admin',
    name: 'Admin (Dirección)',
    profileLabel: 'Director / Admin',
    role: 'admin',
    accessLevel: 'captura',
    onlyExpensesView: false,
    autoApproveExpenses: true,
    allowedModules: [],
    sortOrder: 0,
  },
  {
    id: 'preset-admin-cont',
    name: 'Administración / Contabilidad',
    profileLabel: 'Administración / Contabilidad',
    role: 'administracion',
    accessLevel: 'captura',
    onlyExpensesView: false,
    autoApproveExpenses: false,
    allowedModules: [],
    sortOrder: 1,
  },
  {
    id: 'preset-supervisor',
    name: 'Supervisor de Obra (Solo Egresos)',
    profileLabel: 'Supervisor de Obra',
    defaultPosition: 'Supervisor de Obra',
    role: 'administracion',
    accessLevel: 'captura',
    onlyExpensesView: true,
    autoApproveExpenses: false,
    allowedModules: ['cdo_proyectos', 'cdo_egresos'],
    sortOrder: 2,
  },
  {
    id: 'preset-consulta',
    name: 'Solo Consulta (Socio / Auditor)',
    profileLabel: 'Socio / Consulta',
    role: 'administracion',
    accessLevel: 'consulta',
    onlyExpensesView: false,
    autoApproveExpenses: false,
    allowedModules: ['cdo_proyectos', 'cdo_bancos'],
    sortOrder: 3,
  },
];

export interface CODCompany {
  id: string;
  name: string;
  shortName: string;
  rfc?: string;
  logoUrl?: string;
  isActive?: boolean;
}

export interface CODClient {
  id: string;
  name: string;
  companyId?: string;
  rfc?: string;
  contact?: string;
  isActive?: boolean;
}

export interface CODCostCenter {
  id: string;
  name: string;
  clientId?: string;
  clientName?: string;
  companyId?: string;
  contractValue?: number;
  estimatedCostBudget?: number;
  categoryBudgets?: Partial<Record<ExpenseCategory, number>>;
  forecastFeeAmount?: number;
  forecastFeePct?: number;
  feeWithdrawnAmount?: number;
  isActive?: boolean;
}

export interface CDOFeeCutoffProjectSnapshot {
  projectId: string;
  projectName: string;
  companyId?: string;
  companyName: string;
  effectiveCostBudget: number;
  spentAtCutoff: number;
  progressPctAtCutoff: number;
  forecastFeeAtCutoff: number;
  cumulativeRecognizedAtCutoff: number;
  previouslyCutoffAmount: number;
  periodRecognizedAmount: number;
  cumulativeWithdrawnAtCutoff: number;
}

export interface CDOFeeCutoff {
  id: string;
  label: string;
  cutoffDate: string;
  periodStartDate?: string;
  companyId?: string;
  companyName: string;
  totalForecastAtCutoff: number;
  totalCumulativeRecognized: number;
  totalPreviouslyCutoff: number;
  totalPeriodRecognized: number;
  totalPeriodOfficeExpenses: number;
  totalPeriodFeeWithdrawals: number;
  netPeriodUtility: number;
  projectSnapshots: CDOFeeCutoffProjectSnapshot[];
  notes?: string;
  createdByUserId?: string;
  createdByName?: string;
  timestamp: number;
}

export type AddCDOFeeCutoffInput = Omit<
  CDOFeeCutoff,
  'id' | 'timestamp' | 'createdByUserId' | 'createdByName'
>;

export interface ProjectFeeMetrics {
  forecastFeeTotal: number;
  forecastFeeAmount: number;
  erogadoProgressPct: number;
  progressPct: number;
  recognizedFeeAmount: number;
  manualWithdrawnFee: number;
  bankWithdrawnFee: number;
  withdrawnFeeAmount: number;
  availableToWithdraw: number;
  overWithdrawn: number;
}

export function computeProjectFeeMetrics(
  project: CODCostCenter,
  effectiveCostBudget: number,
  totalAuthorizedEgresos: number,
  effectiveContractValue = 0,
  bankFeeWithdrawals = 0
): ProjectFeeMetrics {
  const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  const manualFee = Math.max(0, Number(project.forecastFeeAmount) || 0);
  const feePct = Math.max(0, Number(project.forecastFeePct) || 0);
  const baseForPct = effectiveCostBudget > 0 ? effectiveCostBudget : Math.max(0, effectiveContractValue);
  const forecastFeeTotal =
    manualFee > 0 ? r2(manualFee) : feePct > 0 && baseForPct > 0 ? r2(baseForPct * (feePct / 100)) : 0;

  const progressRatio =
    effectiveCostBudget > 0 ? Math.min(1, Math.max(0, totalAuthorizedEgresos / effectiveCostBudget)) : 0;
  const erogadoProgressPct = r2(progressRatio * 100);

  let recognizedFeeAmount = 0;
  if (effectiveCostBudget > 0 && forecastFeeTotal > 0) {
    recognizedFeeAmount = r2(forecastFeeTotal * progressRatio);
  } else if (feePct > 0 && totalAuthorizedEgresos > 0) {
    recognizedFeeAmount = r2(totalAuthorizedEgresos * (feePct / 100));
  }

  const manualWithdrawnFee = r2(Math.max(0, Number(project.feeWithdrawnAmount) || 0));
  const bankWithdrawnFee = r2(Math.max(0, Number(bankFeeWithdrawals) || 0));
  const withdrawnFeeAmount = r2(manualWithdrawnFee + bankWithdrawnFee);
  const availableToWithdraw = r2(Math.max(0, recognizedFeeAmount - withdrawnFeeAmount));
  const overWithdrawn = r2(Math.max(0, withdrawnFeeAmount - recognizedFeeAmount));

  return {
    forecastFeeTotal,
    forecastFeeAmount: forecastFeeTotal,
    erogadoProgressPct,
    progressPct: erogadoProgressPct,
    recognizedFeeAmount,
    manualWithdrawnFee,
    bankWithdrawnFee,
    withdrawnFeeAmount,
    availableToWithdraw,
    overWithdrawn,
  };
}

export interface CODAccount {
  id: string;
  name: string;
  accountNumber?: string;
  type: 'banco' | 'efectivo';
  companyId: string;
  initialBalance: number;
  isActive?: boolean;
}

export interface CODAccountComputed extends CODAccount {
  companyName: string;
  totalIncomes: number;
  totalLoanDeposits: number;
  totalExpenses: number;
  totalTransfersIn: number;
  totalTransfersOut: number;
  currentBalance: number;
}

export interface CODConceptItem {
  id: string;
  name: string;
  kind: 'ingreso' | 'egreso';
  companyId?: string;
  isActive?: boolean;
}

export interface CODIncome {
  id: string;
  movNumber: number;
  trackingFolio?: string;
  concept: string;
  date: string;
  companyId: string;
  companyName: string;
  clientId?: string;
  clientName?: string;
  subtotal: number;
  iva: number;
  total: number;
  accountId: string;
  accountName: string;
  projectId?: string;
  projectName?: string;
  invoiceFolio?: string;
  receiptUrl?: string;
  receiptName?: string;
  isActive?: boolean;
  timestamp: number;
}

export type ExpenseKind =
  | 'gasto'
  | 'prestamo'
  | 'credito_bancario'
  | 'abono_prestamo'
  | 'retiro_honorarios';
export type ExpenseApprovalStatus = 'pendiente' | 'autorizado' | 'rechazado';
export type ExpenseCategory =
  | 'mano_obra'
  | 'material'
  | 'subcontratos'
  | 'maquinaria'
  | 'fletes'
  | 'indirectos'
  | 'otros';

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  mano_obra: 'Mano de Obra',
  material: 'Materiales',
  subcontratos: 'Subcontratos',
  maquinaria: 'Maquinaria y Equipo',
  fletes: 'Fletes y Acarreos',
  indirectos: 'Indirectos de Obra',
  otros: 'Otros / Varios',
};

export interface CODContractor {
  id: string;
  name: string;
  entityType?: 'contratista' | 'proveedor';
  specialty?: string;
  rfc?: string;
  contact?: string;
  isActive?: boolean;
}

export interface CODProjectContract {
  id: string;
  projectId: string;
  projectName?: string;
  contractorId: string;
  contractorName: string;
  category: ExpenseCategory;
  description: string;
  contractedAmount: number;
  includesIva?: boolean;
  retentionPct?: number;
  retentionReleased?: boolean;
  retentionReleasedAt?: number;
  notes?: string;
  isActive?: boolean;
  timestamp: number;
}

export interface AddCODProjectContractInput {
  projectId: string;
  contractorId: string;
  category: ExpenseCategory;
  description: string;
  contractedAmount: number;
  includesIva?: boolean;
  retentionPct?: number;
  notes?: string;
}

export type BankTransferKind = 'traspaso' | 'prestamo_interunidad' | 'devolucion_interunidad';

export interface CODBankTransfer {
  id: string;
  date: string;
  fromAccountId: string;
  fromAccountName: string;
  fromCompanyId: string;
  fromCompanyName: string;
  toAccountId: string;
  toAccountName: string;
  toCompanyId: string;
  toCompanyName: string;
  amount: number;
  transferKind?: BankTransferKind;
  linkedTransferId?: string;
  reference?: string;
  concept: string;
  createdByUserId?: string;
  createdByName?: string;
  isActive?: boolean;
  timestamp: number;
}

export interface AddCODBankTransferInput {
  date: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  transferKind?: BankTransferKind;
  linkedTransferId?: string;
  concept: string;
  reference?: string;
}

export interface InterUnitLoanComputed {
  transfer: CODBankTransfer;
  lenderCompanyId: string;
  lenderCompanyName: string;
  borrowerCompanyId: string;
  borrowerCompanyName: string;
  originalAmount: number;
  repaidAmount: number;
  remainingAmount: number;
  status: 'pendiente' | 'liquidado';
  repayments: CODBankTransfer[];
}

export interface InterUnitNetPair {
  key: string;
  lenderCompanyId: string;
  lenderCompanyName: string;
  borrowerCompanyId: string;
  borrowerCompanyName: string;
  totalLent: number;
  totalRepaid: number;
  netOwed: number;
  pendingLoansCount: number;
}

export interface CODProjectAdjustment {
  id: string;
  projectId: string;
  projectName?: string;
  scope: 'venta_cliente' | 'costo_obra';
  category?: ExpenseCategory;
  kind: 'adicional' | 'deductiva';
  date: string;
  concept: string;
  amount: number;
  notes?: string;
  isActive?: boolean;
  timestamp: number;
}

export interface AddCODProjectAdjustmentInput {
  projectId: string;
  scope: 'venta_cliente' | 'costo_obra';
  category?: ExpenseCategory;
  kind: 'adicional' | 'deductiva';
  date: string;
  concept: string;
  amount: number;
  notes?: string;
}

export interface CODContractAdjustment {
  id: string;
  contractId: string;
  projectId: string;
  contractorId: string;
  kind: 'adicional' | 'deductiva';
  date: string;
  concept: string;
  amount: number;
  notes?: string;
  isActive?: boolean;
  timestamp: number;
}

export interface AddCODContractAdjustmentInput {
  contractId: string;
  kind: 'adicional' | 'deductiva';
  date: string;
  concept: string;
  amount: number;
  notes?: string;
}

export interface CODExpense {
  id: string;
  movNumber: number;
  trackingFolio?: string;
  concept: string;
  date: string;
  projectId?: string;
  projectName: string;
  clientId?: string;
  clientName?: string;
  companyId: string;
  companyName: string;
  subtotal: number;
  iva: number;
  total: number;
  accountId: string;
  accountName: string;
  capturedVia: 'Manual' | 'WhatsApp OCR';
  expenseKind: ExpenseKind;
  category?: ExpenseCategory;
  contractorId?: string;
  contractorName?: string;
  linkedContractId?: string;
  retentionPct?: number;
  retentionAmount?: number;
  retentionOverridden?: boolean;
  linkedLoanId?: string;
  fundedByLoanId?: string;
  fundedByLoanName?: string;
  approvalStatus: ExpenseApprovalStatus;
  requestedByUserId?: string;
  requestedByName?: string;
  reviewedByUserId?: string;
  reviewedByName?: string;
  reviewedAt?: number;
  rejectionReason?: string;
  invoiceFolio?: string;
  receiptUrl?: string;
  receiptName?: string;
  isActive?: boolean;
  timestamp: number;
}

export interface CDOLoanCredit {
  id: string;
  kind: 'prestamo' | 'credito_bancario';
  title: string;
  institution: string;
  cardLast4?: string;
  date: string;
  dueDate?: string;
  companyId: string;
  companyName: string;
  clientId?: string;
  clientName?: string;
  projectId?: string;
  projectName?: string;
  accountId?: string;
  accountName?: string;
  depositToAccount?: boolean;
  isUniversal?: boolean;
  originalAmount: number;
  directCardCharges?: number;
  totalDebt?: number;
  paidAmount: number;
  remainingAmount: number;
  sourceExpenseId?: string;
  status: 'activo' | 'liquidado' | 'pendiente_autorizacion' | 'rechazado';
  notes?: string;
  requestedByUserId?: string;
  requestedByName?: string;
  isActive?: boolean;
  timestamp: number;
}

export interface CDOLoanProjectShare {
  projectId: string;
  projectName: string;
  companyId?: string;
  companyName?: string;
  spentAmount: number;
  directCardAmount: number;
  fromAccountAmount: number;
  allocatedPaid: number;
  remainingOwed: number;
  expenseCount: number;
}

export interface CDOLoanUsageSummary {
  loanId: string;
  effectiveTotalDebt: number;
  directCardCharges: number;
  totalTrackedSpent: number;
  unallocatedCash: number;
  projectShares: CDOLoanProjectShare[];
}

export interface CDOProjectLoanExposure {
  loan: CDOLoanCredit;
  isDirectProjectLoan: boolean;
  usedInProject: number;
  allocatedPaid: number;
  remainingForProject: number;
  expenseCount: number;
}

export interface CDONotification {
  id: string;
  type: 'solicitud_egreso' | 'solicitud_prestamo' | 'egreso_autorizado' | 'egreso_rechazado';
  targetRole: 'admin' | 'administracion';
  title: string;
  message: string;
  expenseId?: string;
  loanId?: string;
  trackingFolio?: string;
  amount?: number;
  accountName?: string;
  companyName?: string;
  projectName?: string;
  clientName?: string;
  expenseKind?: ExpenseKind;
  createdByUserId: string;
  createdByName: string;
  readByUserIds: string[];
  actionStatus?: 'pendiente' | 'autorizado' | 'rechazado';
  rejectionReason?: string;
  timestamp: number;
}

export interface CODSyncBanner {
  id: string;
  kind: 'ingreso' | 'egreso' | 'cuenta' | 'catalogo' | 'perfil' | 'prestamo' | 'notificacion';
  title: string;
  detail: string;
  isError?: boolean;
  timestamp: number;
}

export const INITIAL_CDO_USERS: CDOUser[] = [
  {
    id: 'usr-luis',
    fullName: 'Luis Treviño',
    username: 'luis_trevi',
    passwordHash: sha256Hex('Chevropar#1970'),
    role: 'admin',
    email: '',
    phone: '',
    position: 'Director / Admin',
    isActive: true,
  },
  {
    id: 'usr-contadora',
    fullName: 'Contadora General',
    username: 'contadora',
    passwordHash: sha256Hex('Contadora_123'),
    role: 'administracion',
    email: '',
    phone: '',
    position: 'Administración y Contabilidad',
    isActive: true,
  },
  {
    id: 'usr-harold',
    fullName: 'Harold Anguiano',
    username: 'haroldo90',
    passwordHash: sha256Hex('Chevropar#1970'),
    role: 'admin',
    email: '',
    phone: '',
    position: 'Socio / Admin',
    isActive: true,
  },
];

export interface AddCODIncomeInput {
  concept: string;
  date: string;
  companyId: string;
  subtotal: number;
  exactTotal?: number;
  taxExempt?: boolean;
  accountId: string;
  projectId?: string;
  clientId?: string;
  invoiceFolio?: string;
  receiptUrl?: string;
  receiptName?: string;
}

export type CDOPendingAction =
  | { type: 'new_income'; projectId: string; returnToProjectId?: string }
  | {
      type: 'new_expense';
      projectId: string;
      contractorId?: string;
      category?: ExpenseCategory;
      expenseKind?: ExpenseKind;
      amount?: number;
      concept?: string;
      returnToProjectId?: string;
    }
  | { type: 'edit_income'; recordId: string; returnToProjectId?: string }
  | { type: 'edit_expense'; recordId: string; returnToProjectId?: string }
  | { type: 'edit_loan'; recordId: string; returnToProjectId?: string }
  | { type: 'filter_expenses'; projectId: string }
  | {
      type: 'open_catalog_tab';
      tab: 'clientes' | 'proyectos' | 'bancos' | 'empresas' | 'conceptos' | 'contratistas';
    }
  | { type: 'open_interunit_transfer' };

export interface AddCODExpenseInput {
  concept: string;
  date: string;
  projectId?: string;
  clientId?: string;
  companyId: string;
  accountId: string;
  subtotal: number;
  exactTotal?: number;
  taxExempt?: boolean;
  capturedVia: 'Manual' | 'WhatsApp OCR';
  expenseKind?: ExpenseKind;
  category?: ExpenseCategory;
  contractorId?: string;
  linkedContractId?: string;
  retentionPct?: number;
  retentionAmount?: number;
  retentionOverridden?: boolean;
  loanInstitution?: string;
  cardLast4?: string;
  dueDate?: string;
  linkedLoanId?: string;
  fundedByLoanId?: string;
  invoiceFolio?: string;
  receiptUrl?: string;
  receiptName?: string;
}

export interface AddCDOLoanCreditInput {
  kind: 'prestamo' | 'credito_bancario';
  title: string;
  institution: string;
  cardLast4?: string;
  date: string;
  dueDate?: string;
  companyId: string;
  clientId?: string;
  projectId?: string;
  accountId?: string;
  depositToAccount?: boolean;
  isUniversal?: boolean;
  originalAmount: number;
  paidAmount?: number;
  notes?: string;
}

export interface AddCODAccountInput {
  name: string;
  accountNumber?: string;
  type: 'banco' | 'efectivo';
  companyId: string;
  initialBalance: number;
}

interface CODContextType {
  users: CDOUser[];
  currentUser: CDOUser | null;
  login: (
    username: string,
    password: string
  ) => Promise<{ ok: true; user: CDOUser } | { ok: false; error: string }>;
  logout: () => void;
  updateCurrentUserProfile: (data: {
    fullName: string;
    username: string;
    email?: string;
    phone?: string;
    position?: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  changeCurrentUserPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  upsertTeamUser: (data: {
    id?: string;
    fullName: string;
    username: string;
    role: 'admin' | 'administracion';
    password?: string;
    email?: string;
    phone?: string;
    position?: string;
    profileLabel?: string;
    allowedModules?: string[];
    allowedCompanyIds?: string[];
    allowedProjectIds?: string[];
    onlyExpensesView?: boolean;
    autoApproveExpenses?: boolean;
    accessLevel?: 'captura' | 'consulta';
  }) => Promise<{ ok: true; user: CDOUser } | { ok: false; error: string }>;
  deleteTeamUser: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  toggleTeamUserActive: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  canAccessModule: (moduleId: string) => boolean;
  canAccessProject: (projectId: string) => boolean;
  visibleCompanies: CODCompany[];
  visibleCostCenters: CODCostCenter[];
  canSeeConsolidated: boolean;
  isReadOnlyUser: boolean;
  isExpensesOnlyUser: boolean;
  hasRestrictedProjects: boolean;

  companies: CODCompany[];
  clients: CODClient[];
  contractors: CODContractor[];
  projectContracts: CODProjectContract[];
  projectAdjustments: CODProjectAdjustment[];
  contractAdjustments: CODContractAdjustment[];
  bankTransfers: CODBankTransfer[];
  interUnitLoans: InterUnitLoanComputed[];
  interUnitNetPairs: InterUnitNetPair[];
  costCenters: CODCostCenter[];
  accounts: CODAccountComputed[];
  concepts: CODConceptItem[];
  incomes: CODIncome[];
  expenses: CODExpense[];
  loansCredits: CDOLoanCredit[];
  loanAnalyticsById: Record<string, CDOLoanUsageSummary>;
  projectLoanExposuresByProjectId: Record<string, CDOProjectLoanExposure[]>;
  notifications: CDONotification[];
  feeCutoffs: CDOFeeCutoff[];
  profilePresets: CDOProfilePreset[];
  unreadNotificationsCount: number;
  pendingApprovalsCount: number;
  overdueLoansCount: number;
  upcomingLoansCount: number;
  activeModule: string;
  setActiveModule: (mod: string) => void;
  pendingAction: CDOPendingAction | null;
  setPendingAction: (action: CDOPendingAction | null) => void;
  clearPendingAction: () => void;
  returnToProjectId: string | null;
  setReturnToProjectId: (id: string | null) => void;
  selectedCompanyFilter: string;
  setSelectedCompanyFilter: (id: string) => void;
  selectedProjectId: string | null;
  setSelectedProjectId: (id: string | null) => void;
  lastSync: CODSyncBanner | null;
  clearLastSync: () => void;
  isSyncing: boolean;
  lastRemoteSyncAt: number | null;
  refreshFromSupabase: (silent?: boolean) => Promise<boolean>;

  // Incomes CRUD
  addIncome: (input: AddCODIncomeInput) => CODIncome;
  updateIncome: (id: string, input: AddCODIncomeInput) => void;
  toggleIncomeActive: (id: string) => void;
  deleteIncome: (id: string) => void;

  // Expenses CRUD & Approvals
  addExpense: (input: AddCODExpenseInput) => CODExpense;
  updateExpense: (id: string, input: AddCODExpenseInput) => void;
  toggleExpenseActive: (id: string) => void;
  deleteExpense: (id: string) => void;
  approveExpense: (expenseId: string) => void;
  rejectExpense: (expenseId: string, reason?: string) => void;

  // Loans & Bank Credit Cards CRUD
  addLoanCredit: (input: AddCDOLoanCreditInput) => CDOLoanCredit;
  updateLoanCredit: (id: string, data: Partial<Omit<CDOLoanCredit, 'id'>>) => void;
  toggleLoanCreditActive: (id: string) => void;
  registerLoanPayment: (
    loanId: string,
    amount: number,
    options?: { deductFromAccountId?: string; date?: string; notes?: string; projectId?: string }
  ) => void;
  approveLoanDirect: (loanId: string) => void;
  rejectLoanDirect: (loanId: string, reason?: string) => void;
  deleteLoanCredit: (id: string) => void;

  // Notifications
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  deleteNotification: (id: string) => void;

  // Companies (Empresas) CRUD
  addCompany: (name: string, shortName?: string, rfc?: string, logoUrl?: string) => CODCompany;
  updateCompany: (id: string, data: Partial<Omit<CODCompany, 'id'>>) => void;
  toggleCompanyActive: (id: string) => void;
  deleteCompany: (id: string) => boolean;

  // Clients CRUD
  addClient: (name: string, rfc?: string, contact?: string, companyId?: string) => CODClient;
  updateClient: (id: string, data: Partial<Omit<CODClient, 'id'>>) => void;
  toggleClientActive: (id: string) => void;
  deleteClient: (id: string) => void;

  // Projects / Obras (Cost Centers) CRUD
  addCostCenter: (
    name: string,
    companyId?: string,
    clientId?: string,
    contractValue?: number,
    estimatedCostBudget?: number,
    categoryBudgets?: Partial<Record<ExpenseCategory, number>>,
    feeConfig?: { forecastFeeAmount?: number; forecastFeePct?: number }
  ) => CODCostCenter;
  updateCostCenter: (id: string, data: Partial<Omit<CODCostCenter, 'id'>>) => void;
  toggleCostCenterActive: (id: string) => void;
  deleteCostCenter: (id: string) => void;

  // Project Budget Adjustments (Adicionales / Deductivas de Obra) CRUD
  addProjectAdjustment: (input: AddCODProjectAdjustmentInput) => CODProjectAdjustment;
  updateProjectAdjustment: (id: string, data: Partial<Omit<CODProjectAdjustment, 'id'>>) => void;
  toggleProjectAdjustmentActive: (id: string) => void;
  deleteProjectAdjustment: (id: string) => void;

  // Accounts (Banks & Cash) CRUD
  addAccount: (input: AddCODAccountInput) => CODAccount;
  updateAccount: (id: string, data: Partial<Omit<CODAccount, 'id'>>) => void;
  updateAccountInitialBalance: (accountId: string, newInitialBalance: number) => void;
  toggleAccountActive: (id: string) => void;
  deleteAccount: (id: string) => boolean;

  // Bank Transfers (Traspasos entre Cuentas Propias) CRUD
  addBankTransfer: (input: AddCODBankTransferInput) => CODBankTransfer | null;
  toggleBankTransferActive: (id: string) => void;
  deleteBankTransfer: (id: string) => void;

  // Concepts CRUD
  addConcept: (name: string, kind: 'ingreso' | 'egreso', companyId?: string) => CODConceptItem;
  updateConcept: (id: string, data: Partial<Omit<CODConceptItem, 'id'>>) => void;
  toggleConceptActive: (id: string) => void;
  deleteConcept: (id: string) => void;

  // Contractors & Suppliers CRUD
  addContractor: (
    name: string,
    specialty?: string,
    rfc?: string,
    contact?: string,
    entityType?: 'contratista' | 'proveedor'
  ) => CODContractor;
  updateContractor: (id: string, data: Partial<Omit<CODContractor, 'id'>>) => void;
  toggleContractorActive: (id: string) => void;
  deleteContractor: (id: string) => void;

  // Project Contracts (Por Pagar / Saldos por Contratista + Retenciones) CRUD
  addProjectContract: (input: AddCODProjectContractInput) => CODProjectContract;
  updateProjectContract: (id: string, data: Partial<Omit<CODProjectContract, 'id'>>) => void;
  toggleProjectContractActive: (id: string) => void;
  toggleProjectContractRetentionReleased: (id: string) => void;
  deleteProjectContract: (id: string) => void;

  // Contractor Contract Adjustments (Adicionales / Deductivas de Contrato) CRUD
  addContractAdjustment: (input: AddCODContractAdjustmentInput) => CODContractAdjustment | null;
  updateContractAdjustment: (id: string, data: Partial<Omit<CODContractAdjustment, 'id'>>) => void;
  toggleContractAdjustmentActive: (id: string) => void;
  deleteContractAdjustment: (id: string) => void;

  // Periodic Fee Cutoffs (Cortes Mensuales / Periódicos de Honorarios en Resumen — Solo Admin)
  addFeeCutoff: (input: AddCDOFeeCutoffInput) => CDOFeeCutoff | null;
  deleteFeeCutoff: (id: string) => void;

  // Editable Quick Profile Presets (Perfiles rápidos en Mi Perfil — Solo Admin)
  upsertProfilePreset: (
    input: Omit<CDOProfilePreset, 'id' | 'sortOrder'> & { id?: string; sortOrder?: number }
  ) => CDOProfilePreset | null;
  deleteProfilePreset: (id: string) => boolean;
  resetProfilePresetsToDefault: () => void;

  // Client Data Reset / Start from Zero (Supabase + Browser Cache)
  clearMovementsToZero: () => Promise<{ ok: true } | { ok: false; error: string }>;
  clearAllToZero: () => Promise<{ ok: true } | { ok: false; error: string }>;
}

const CODContext = createContext<CODContextType | undefined>(undefined);

const STORAGE_KEYS = {
  version: 'pc_cdo_schema_v3',
  users: 'pc_cdo_v3_users',
  sessionUserId: 'pc_cdo_session_user_id',
  companies: 'pc_cdo_v3_companies',
  clients: 'pc_cdo_v3_clients',
  contractors: 'pc_cdo_v3_contractors',
  projectContracts: 'pc_cdo_v3_project_contracts',
  projectAdjustments: 'pc_cdo_v3_project_adjustments',
  contractAdjustments: 'pc_cdo_v3_contract_adjustments',
  bankTransfers: 'pc_cdo_v3_bank_transfers',
  costCenters: 'pc_cdo_v3_obras',
  accounts: 'pc_cdo_v3_accounts',
  concepts: 'pc_cdo_v3_concepts',
  incomes: 'pc_cdo_v3_incomes',
  expenses: 'pc_cdo_v3_expenses',
  loans: 'pc_cdo_v3_loans',
  notifications: 'pc_cdo_v3_notifications',
  feeCutoffs: 'pc_cdo_v3_fee_cutoffs',
  profilePresets: 'pc_cdo_v3_profile_presets',
};

const LEGACY_STORAGE_KEYS = [
  'pc_cdo_schema_v2',
  'pc_cdo_v2_users',
  'pc_cdo_v2_companies',
  'pc_cdo_v2_clients',
  'pc_cdo_v2_obras',
  'pc_cdo_v2_accounts',
  'pc_cdo_v2_concepts',
  'pc_cdo_v2_incomes',
  'pc_cdo_v2_expenses',
  'pc_cdo_v2_loans',
  'pc_cdo_v2_notifications',
  'pc_erp_schema_v2',
  'pc_erp_role',
  'pc_erp_active_module',
  'pc_erp_v2_projects',
  'pc_erp_v2_accounts',
  'pc_erp_v2_incomes',
  'pc_erp_v2_expenses',
  'pc_erp_v2_movements',
  'pc_erp_v2_payables',
  'pc_erp_v2_receivables',
  'pc_erp_v2_estimations',
  'pc_erp_v2_seats',
  'pc_erp_controlled_projects',
  'pc_erp_active_controlled_proj_id',
  'pc_erp_tipo1_by_project',
  'pc_erp_control_tipo1',
  'pc_erp_tipo3m_by_project',
  'pc_erp_control_tipo4d',
];

const VALID_CDO_MODULES = new Set([
  'cdo_resumen',
  'cdo_proyectos',
  'cdo_ingresos',
  'cdo_egresos',
  'cdo_bancos',
  'cdo_prestamos',
  'cdo_notificaciones',
  'cdo_catalogos',
  'cdo_perfil',
  'cdo_supabase',
]);

function readInitialCdoModule(): string {
  try {
    const hash = window.location.hash.replace(/^#/, '');
    if (VALID_CDO_MODULES.has(hash)) return hash;
    const saved =
      localStorage.getItem('pc_cdo_active_module') ||
      sessionStorage.getItem('pc_cdo_active_module');
    if (saved && VALID_CDO_MODULES.has(saved)) return saved;
  } catch {
    // ignore
  }
  return 'cdo_resumen';
}

function loadCODStored<T>(key: string, fallback: T): T {
  try {
    if (localStorage.getItem(STORAGE_KEYS.version) !== '3') {
      return fallback;
    }
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const makeId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

function extractYearMonthParts(dateStr?: string): { yy: string; mm: string; ymKey: string } {
  const clean = (dateStr || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})/);
  if (match) {
    return { yy: match[1].slice(2), mm: match[2], ymKey: `${match[1]}-${match[2]}` };
  }
  const now = new Date();
  const y = String(now.getFullYear());
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return { yy: y.slice(2), mm: m, ymKey: `${y}-${m}` };
}

/**
 * Generates an alphanumeric tracking folio that resets automatically every month.
 * Format: E{YY}{MM}-{NNN} for Egresos (e.g. E2612-001) or I{YY}{MM}-{NNN} for Ingresos (e.g. I2612-001).
 * 9 characters total so it fits inside Mexican bank SPEI concepts and references cleanly.
 */
export function generateMonthlyTrackingFolio(
  prefix: 'I' | 'E',
  dateStr: string,
  existingItems: Array<{ date: string; trackingFolio?: string; movNumber: number }>
): string {
  const { yy, mm, ymKey } = extractYearMonthParts(dateStr);
  const tokenPrefix = `${prefix}${yy}${mm}-`;
  let maxSeq = 0;

  existingItems.forEach((item) => {
    const tf = (item.trackingFolio || '').trim().toUpperCase();
    if (tf.startsWith(tokenPrefix)) {
      const seq = Number.parseInt(tf.slice(tokenPrefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
      return;
    }
    const itemYm = extractYearMonthParts(item.date).ymKey;
    if (itemYm === ymKey && !tf) {
      maxSeq += 1;
    }
  });

  return `${tokenPrefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function getDisplayTrackingFolio(
  prefix: 'I' | 'E',
  item: { date?: string; trackingFolio?: string; movNumber: number }
): string {
  if (item.trackingFolio && item.trackingFolio.trim()) {
    return item.trackingFolio.trim().toUpperCase();
  }
  const { yy, mm } = extractYearMonthParts(item.date);
  return `${prefix}${yy}${mm}-${String(Math.max(1, item.movNumber || 1)).padStart(3, '0')}`;
}

export function sanitizeCategoryBudgets(
  input?: Partial<Record<ExpenseCategory, number>>
): Partial<Record<ExpenseCategory, number>> {
  if (!input) return {};
  const clean: Partial<Record<ExpenseCategory, number>> = {};
  Object.entries(input).forEach(([k, v]) => {
    const num = Number(v);
    if (Number.isFinite(num) && num > 0) {
      clean[k as ExpenseCategory] = round2(num);
    }
  });
  return clean;
}

export function computeContractEffectiveSummary(
  contract: CODProjectContract,
  contractAdjustments: CODContractAdjustment[]
) {
  const adjs = contractAdjustments.filter(
    (a) => a.contractId === contract.id && a.isActive !== false
  );
  const adicionales = round2(
    adjs.filter((a) => a.kind === 'adicional').reduce((s, a) => s + a.amount, 0)
  );
  const deductivas = round2(
    adjs.filter((a) => a.kind === 'deductiva').reduce((s, a) => s + a.amount, 0)
  );
  const netAdjustments = round2(adicionales - deductivas);
  const effectiveAmount = round2(Math.max(0, contract.contractedAmount + netAdjustments));
  return {
    baseAmount: contract.contractedAmount,
    adicionales,
    deductivas,
    netAdjustments,
    effectiveAmount,
    adjustmentsCount: adjs.length,
  };
}

export function computeProjectEffectiveSummary(
  project: CODCostCenter,
  projectAdjustments: CODProjectAdjustment[]
) {
  const activeAdjs = projectAdjustments.filter(
    (a) => a.projectId === project.id && a.isActive !== false
  );
  const ventaAdic = round2(
    activeAdjs
      .filter((a) => a.scope === 'venta_cliente' && a.kind === 'adicional')
      .reduce((s, a) => s + a.amount, 0)
  );
  const ventaDed = round2(
    activeAdjs
      .filter((a) => a.scope === 'venta_cliente' && a.kind === 'deductiva')
      .reduce((s, a) => s + a.amount, 0)
  );
  const costoAdic = round2(
    activeAdjs
      .filter((a) => a.scope === 'costo_obra' && a.kind === 'adicional')
      .reduce((s, a) => s + a.amount, 0)
  );
  const costoDed = round2(
    activeAdjs
      .filter((a) => a.scope === 'costo_obra' && a.kind === 'deductiva')
      .reduce((s, a) => s + a.amount, 0)
  );
  const baseContractValue = project.contractValue || 0;
  const effectiveContractValue = round2(Math.max(0, baseContractValue + ventaAdic - ventaDed));

  const sumCategoryBudgets = round2(
    Object.values(project.categoryBudgets || {}).reduce((s, v) => s + (Number(v) || 0), 0)
  );
  const baseCostBudget =
    (project.estimatedCostBudget || 0) > 0 ? project.estimatedCostBudget || 0 : sumCategoryBudgets;
  const effectiveCostBudget = round2(Math.max(0, baseCostBudget + costoAdic - costoDed));

  return {
    baseContractValue,
    ventaAdic,
    ventaDed,
    ventaNet: round2(ventaAdic - ventaDed),
    effectiveContractValue,
    baseCostBudget,
    costoAdic,
    costoDed,
    costoNet: round2(costoAdic - costoDed),
    effectiveCostBudget,
    sumCategoryBudgets,
    adjustmentsCount: activeAdjs.length,
  };
}

const computeTaxBreakdown = (
  subtotalInput: number,
  exactTotal?: number,
  taxExempt?: boolean
) => {
  if (taxExempt) {
    const base = round2(Math.max(0, exactTotal !== undefined && Number.isFinite(exactTotal) ? exactTotal : subtotalInput));
    return { subtotal: base, iva: 0, total: base };
  }
  if (exactTotal !== undefined && Number.isFinite(exactTotal) && exactTotal >= 0) {
    const total = round2(Math.max(0, exactTotal));
    const subtotal = round2(total / 1.16);
    const iva = round2(total - subtotal);
    return { subtotal, iva, total };
  }
  const subtotal = round2(Math.max(0, subtotalInput));
  const iva = round2(subtotal * 0.16);
  const total = round2(subtotal + iva);
  return { subtotal, iva, total };
};

/**
 * Option 1 Gross-to-Net calculation for contractor payments with per-movement retention:
 * Preserves BOTH `subtotal + iva === total` (for bank & Resumen reconciliation)
 * AND `total + retentionAmount === grossTotal` / `subtotal + retentionAmount === grossSubtotal`.
 */
export function computeExpenseNetAfterRetention(
  subtotalInput: number,
  exactTotal?: number,
  taxExempt?: boolean,
  retentionAmountInput?: number
) {
  const gross = computeTaxBreakdown(subtotalInput, exactTotal, taxExempt);
  const retentionAmount = round2(
    Math.min(gross.total, Math.max(0, Number(retentionAmountInput) || 0))
  );
  if (retentionAmount <= 0) {
    return {
      grossSubtotal: gross.subtotal,
      grossIva: gross.iva,
      grossTotal: gross.total,
      retentionAmount: 0,
      subtotal: gross.subtotal,
      iva: gross.iva,
      total: gross.total,
    };
  }
  if (gross.iva === 0) {
    const netTotal = round2(Math.max(0, gross.total - retentionAmount));
    return {
      grossSubtotal: gross.subtotal,
      grossIva: 0,
      grossTotal: gross.total,
      retentionAmount,
      subtotal: netTotal,
      iva: 0,
      total: netTotal,
    };
  }
  if (retentionAmount <= gross.subtotal) {
    const netSubtotal = round2(gross.subtotal - retentionAmount);
    const netIva = gross.iva;
    const netTotal = round2(netSubtotal + netIva);
    return {
      grossSubtotal: gross.subtotal,
      grossIva: gross.iva,
      grossTotal: gross.total,
      retentionAmount,
      subtotal: netSubtotal,
      iva: netIva,
      total: netTotal,
    };
  }
  const netTotal = round2(Math.max(0, gross.total - retentionAmount));
  const netSubtotal = round2(netTotal / 1.16);
  const netIva = round2(netTotal - netSubtotal);
  return {
    grossSubtotal: gross.subtotal,
    grossIva: gross.iva,
    grossTotal: gross.total,
    retentionAmount,
    subtotal: netSubtotal,
    iva: netIva,
    total: netTotal,
  };
}

export interface ContractorRetentionLedgerSummary {
  totalBaseContracted: number;
  totalContractAdicionales: number;
  totalContractDeductivas: number;
  totalContracted: number;
  usesSubtotalOnly: boolean;
  hasRetentionContracts: boolean;
  weightedBaseRetentionPct: number;
  actualRetainedTotal: number;
  actualRetainedHeld: number;
  actualRetainedReleased: number;
  theoreticalRetentionOnContract: number;
  theoreticalRetentionOnAdvanced: number;
  retentionVariance: number;
  retentionVarianceOnContract: number;
  hasRetentionVariance: boolean;
  exemptPaymentsCount: number;
  manualOverrideCount: number;
  totalPaidNet: number;
  totalGrossAdvanced: number;
  netExigible: number;
  pendingBalance: number;
  overpaidAmount: number;
  progressPct: number;
  allRetentionsReleased: boolean;
}

/**
 * Computes real per-movement retention totals vs. theoretical contract-base retention.
 * Modifying contract additions/deductions NEVER alters past per-movement retention amounts.
 */
export function computeContractorRetentionLedger(
  activeContracts: CODProjectContract[],
  paidExpenses: CODExpense[],
  contractAdjustments: CODContractAdjustment[]
): ContractorRetentionLedgerSummary {
  const totalBaseContracted = round2(
    activeContracts.reduce((s, pc) => s + pc.contractedAmount, 0)
  );
  const totalContractAdicionales = round2(
    activeContracts.reduce(
      (s, pc) => s + computeContractEffectiveSummary(pc, contractAdjustments).adicionales,
      0
    )
  );
  const totalContractDeductivas = round2(
    activeContracts.reduce(
      (s, pc) => s + computeContractEffectiveSummary(pc, contractAdjustments).deductivas,
      0
    )
  );
  const totalContracted = round2(
    activeContracts.reduce(
      (s, pc) => s + computeContractEffectiveSummary(pc, contractAdjustments).effectiveAmount,
      0
    )
  );

  const usesSubtotalOnly =
    activeContracts.length > 0 &&
    activeContracts.every((pc) => pc.includesIva === false);

  const retentionContracts = activeContracts.filter(
    (pc) => (pc.retentionPct || 0) > 0
  );
  const hasRetentionContracts = retentionContracts.length > 0;
  const allRetentionsReleased =
    hasRetentionContracts && retentionContracts.every((pc) => Boolean(pc.retentionReleased));

  const theoreticalRetentionOnContract = round2(
    activeContracts.reduce((s, pc) => {
      const pct = pc.retentionPct || 0;
      if (pct <= 0) return s;
      const effAmt = computeContractEffectiveSummary(pc, contractAdjustments).effectiveAmount;
      return s + (effAmt * pct) / 100;
    }, 0)
  );

  const weightedBaseRetentionPct =
    totalContracted > 0
      ? round2((theoreticalRetentionOnContract / totalContracted) * 100)
      : retentionContracts[0]?.retentionPct || 0;

  const totalPaidNet = round2(
    paidExpenses.reduce((s, e) => s + (usesSubtotalOnly ? e.subtotal : e.total), 0)
  );

  let actualRetainedTotal = 0;
  let actualRetainedHeld = 0;
  let actualRetainedReleased = 0;
  let theoreticalRetentionOnAdvanced = 0;
  let exemptPaymentsCount = 0;
  let manualOverrideCount = 0;

  const contractById = new Map(activeContracts.map((c) => [c.id, c]));

  paidExpenses.forEach((e) => {
    const retAmt = round2(Math.max(0, e.retentionAmount || 0));
    actualRetainedTotal = round2(actualRetainedTotal + retAmt);

    const matchedContract =
      (e.linkedContractId ? contractById.get(e.linkedContractId) : undefined) ||
      (activeContracts.length === 1 ? activeContracts[0] : undefined);

    const isReleased = matchedContract
      ? Boolean(matchedContract.retentionReleased)
      : allRetentionsReleased;

    if (isReleased) {
      actualRetainedReleased = round2(actualRetainedReleased + retAmt);
    } else {
      actualRetainedHeld = round2(actualRetainedHeld + retAmt);
    }

    const expectedPct = matchedContract
      ? matchedContract.retentionPct || 0
      : weightedBaseRetentionPct;

    const expNet = usesSubtotalOnly ? e.subtotal : e.total;
    const expGross = round2(expNet + retAmt);

    if (expectedPct > 0) {
      // Do not penalize release payout if contract fund was already released and payment has 0%
      if (!(isReleased && retAmt === 0 && e.retentionOverridden !== true)) {
        theoreticalRetentionOnAdvanced = round2(
          theoreticalRetentionOnAdvanced + (expGross * expectedPct) / 100
        );
      }
      if (retAmt <= 0 && !isReleased) {
        exemptPaymentsCount += 1;
      }
    }

    if (e.retentionOverridden) {
      manualOverrideCount += 1;
    }
  });

  // Cap theoretical on advanced at theoretical on full contract so closing never exceeds contract base
  if (
    theoreticalRetentionOnContract > 0 &&
    theoreticalRetentionOnAdvanced > theoreticalRetentionOnContract
  ) {
    theoreticalRetentionOnAdvanced = theoreticalRetentionOnContract;
  }

  const totalGrossAdvanced = round2(totalPaidNet + actualRetainedTotal);
  const retentionVariance = round2(actualRetainedTotal - theoreticalRetentionOnAdvanced);
  const retentionVarianceOnContract = round2(
    actualRetainedTotal - theoreticalRetentionOnContract
  );
  const hasRetentionVariance =
    hasRetentionContracts &&
    paidExpenses.length > 0 &&
    (Math.abs(retentionVariance) >= 0.01 ||
      exemptPaymentsCount > 0 ||
      manualOverrideCount > 0);

  const netExigible = round2(Math.max(0, totalContracted - actualRetainedHeld));
  const pendingBalance = round2(Math.max(0, netExigible - totalPaidNet));
  const overpaidAmount =
    totalContracted > 0 && totalPaidNet > netExigible
      ? round2(totalPaidNet - netExigible)
      : 0;
  const progressPct =
    totalContracted > 0
      ? Math.min(100, (totalGrossAdvanced / totalContracted) * 100)
      : 0;

  return {
    totalBaseContracted,
    totalContractAdicionales,
    totalContractDeductivas,
    totalContracted,
    usesSubtotalOnly,
    hasRetentionContracts,
    weightedBaseRetentionPct,
    actualRetainedTotal,
    actualRetainedHeld,
    actualRetainedReleased,
    theoreticalRetentionOnContract,
    theoreticalRetentionOnAdvanced,
    retentionVariance,
    retentionVarianceOnContract,
    hasRetentionVariance,
    exemptPaymentsCount,
    manualOverrideCount,
    totalPaidNet,
    totalGrossAdvanced,
    netExigible,
    pendingBalance,
    overpaidAmount,
    progressPct,
    allRetentionsReleased,
  };
}

export const CODProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeModule, setActiveModuleState] = useState<string>(() => readInitialCdoModule());
  const [pendingAction, setPendingAction] = useState<CDOPendingAction | null>(null);
  const [returnToProjectId, setReturnToProjectId] = useState<string | null>(null);

  const setActiveModule = useCallback((mod: string) => {
    const next = VALID_CDO_MODULES.has(mod) ? mod : 'cdo_resumen';
    setActiveModuleState(next);
    try {
      localStorage.setItem('pc_cdo_active_module', next);
      sessionStorage.setItem('pc_cdo_active_module', next);
      if (window.location.hash !== `#${next}`) {
        window.history.replaceState(null, '', `#${next}`);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      const hashMod = window.location.hash.replace(/^#/, '');
      if (VALID_CDO_MODULES.has(hashMod)) {
        setActiveModuleState(hashMod);
        try {
          localStorage.setItem('pc_cdo_active_module', hashMod);
          sessionStorage.setItem('pc_cdo_active_module', hashMod);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const [selectedCompanyFilter, setSelectedCompanyFilter] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('pc_cdo_company_filter') ||
        sessionStorage.getItem('pc_cdo_company_filter') ||
        'ALL'
      );
    } catch {
      return 'ALL';
    }
  });

  const [selectedProjectId, setSelectedProjectIdState] = useState<string | null>(() => {
    try {
      return (
        localStorage.getItem('pc_cdo_selected_project_id') ||
        sessionStorage.getItem('pc_cdo_selected_project_id') ||
        null
      );
    } catch {
      return null;
    }
  });

  const setSelectedProjectId = (id: string | null) => {
    setSelectedProjectIdState(id);
    try {
      if (id) {
        localStorage.setItem('pc_cdo_selected_project_id', id);
        sessionStorage.setItem('pc_cdo_selected_project_id', id);
      } else {
        localStorage.removeItem('pc_cdo_selected_project_id');
        sessionStorage.removeItem('pc_cdo_selected_project_id');
      }
    } catch {
      // ignore
    }
  };

  const [users, setUsers] = useState<CDOUser[]>(() =>
    loadCODStored(STORAGE_KEYS.users, INITIAL_CDO_USERS)
  );
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    try {
      return (
        localStorage.getItem(STORAGE_KEYS.sessionUserId) ||
        sessionStorage.getItem(STORAGE_KEYS.sessionUserId) ||
        null
      );
    } catch {
      return null;
    }
  });

  const [companies, setCompanies] = useState<CODCompany[]>(() =>
    loadCODStored(STORAGE_KEYS.companies, [])
  );
  const [clients, setClients] = useState<CODClient[]>(() =>
    loadCODStored(STORAGE_KEYS.clients, [])
  );
  const [contractors, setContractors] = useState<CODContractor[]>(() =>
    loadCODStored(STORAGE_KEYS.contractors, [])
  );
  const [rawProjectContracts, setRawProjectContracts] = useState<CODProjectContract[]>(() =>
    loadCODStored(STORAGE_KEYS.projectContracts, [])
  );
  const [rawProjectAdjustments, setRawProjectAdjustments] = useState<CODProjectAdjustment[]>(() =>
    loadCODStored(STORAGE_KEYS.projectAdjustments, [])
  );
  const [rawContractAdjustments, setRawContractAdjustments] = useState<CODContractAdjustment[]>(() =>
    loadCODStored(STORAGE_KEYS.contractAdjustments, [])
  );
  const [rawBankTransfers, setRawBankTransfers] = useState<CODBankTransfer[]>(() =>
    loadCODStored(STORAGE_KEYS.bankTransfers, [])
  );
  const [rawCostCenters, setRawCostCenters] = useState<CODCostCenter[]>(() =>
    loadCODStored(STORAGE_KEYS.costCenters, [])
  );
  const [baseAccounts, setBaseAccounts] = useState<CODAccount[]>(() =>
    loadCODStored(STORAGE_KEYS.accounts, [])
  );
  const [concepts, setConcepts] = useState<CODConceptItem[]>(() =>
    loadCODStored(STORAGE_KEYS.concepts, [])
  );
  const [rawIncomes, setRawIncomes] = useState<CODIncome[]>(() =>
    loadCODStored(STORAGE_KEYS.incomes, [])
  );
  const [rawExpenses, setRawExpenses] = useState<CODExpense[]>(() =>
    loadCODStored<CODExpense[]>(STORAGE_KEYS.expenses, []).map((exp) => ({
      ...exp,
      expenseKind: exp.expenseKind || 'gasto',
      approvalStatus: exp.approvalStatus || 'autorizado',
      isActive: exp.isActive !== false,
    }))
  );
  const [rawLoans, setRawLoans] = useState<CDOLoanCredit[]>(() =>
    loadCODStored(STORAGE_KEYS.loans, [])
  );
  const [notifications, setNotifications] = useState<CDONotification[]>(() =>
    loadCODStored(STORAGE_KEYS.notifications, [])
  );
  const [feeCutoffs, setFeeCutoffs] = useState<CDOFeeCutoff[]>(() =>
    loadCODStored(STORAGE_KEYS.feeCutoffs, [])
  );
  const [profilePresets, setProfilePresets] = useState<CDOProfilePreset[]>(() => {
    const stored = loadCODStored<CDOProfilePreset[]>(STORAGE_KEYS.profilePresets, []);
    return Array.isArray(stored) && stored.length > 0 ? stored : DEFAULT_PROFILE_PRESETS;
  });
  const [lastSync, setLastSync] = useState<CODSyncBanner | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastRemoteSyncAt, setLastRemoteSyncAt] = useState<number | null>(null);
  const isFetchingRef = useRef(false);
  const usersSyncedFromRemoteRef = useRef(false);
  const pendingMutationsRef = useRef(0);
  const queuedRefreshRef = useRef(false);

  const writeCacheSync = useCallback((key: string, value: unknown) => {
    try {
      localStorage.setItem(STORAGE_KEYS.version, '3');
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const applyRemoteData = useCallback((remote: NonNullable<Awaited<ReturnType<typeof fetchAllCDOFromSupabase>>>) => {
    if (remote.usersLoaded && remote.users.length > 0) {
      usersSyncedFromRemoteRef.current = true;
      setUsers(remote.users);
    }
    if (!remote.loaded) return;

    const normalizedExpenses = remote.expenses.map((exp) => ({
      ...exp,
      expenseKind: exp.expenseKind || 'gasto',
      approvalStatus: exp.approvalStatus || 'autorizado',
      isActive: exp.isActive !== false,
    }));

    setCompanies(remote.companies);
    setClients(remote.clients);
    setRawCostCenters(remote.costCenters);
    setBaseAccounts(remote.accounts);
    setConcepts(remote.concepts);
    setRawIncomes(remote.incomes);
    setRawExpenses(normalizedExpenses);
    if (remote.loansLoaded) {
      setRawLoans(remote.loansCredits);
    }
    if (remote.notificationsLoaded) {
      setNotifications(remote.notifications);
    }
    if (remote.contractorsLoaded) {
      setContractors(remote.contractors);
    }
    if (remote.contractsLoaded) {
      setRawProjectContracts(remote.projectContracts);
    }
    if (remote.projectAdjustmentsLoaded) {
      setRawProjectAdjustments(remote.projectAdjustments);
    }
    if (remote.contractAdjustmentsLoaded) {
      setRawContractAdjustments(remote.contractAdjustments);
    }
    if (remote.transfersLoaded) {
      setRawBankTransfers(remote.bankTransfers);
    }
    if (remote.feeCutoffsLoaded) {
      setFeeCutoffs(remote.feeCutoffs);
    }
    if (remote.profilePresetsLoaded && remote.profilePresets.length > 0) {
      setProfilePresets(remote.profilePresets);
    }
    setLastRemoteSyncAt(Date.now());
  }, []);

  const refreshFromSupabase = useCallback(
    async (silent = false): Promise<boolean> => {
      // Never let a background poll or Realtime event overwrite an in-flight delete/save
      if (silent && pendingMutationsRef.current > 0) {
        queuedRefreshRef.current = true;
        return false;
      }
      if (isFetchingRef.current) return false;
      isFetchingRef.current = true;
      if (!silent) setIsSyncing(true);
      try {
        const remote = await fetchAllCDOFromSupabase();
        if (!remote) {
          if (!silent) {
            const errDetail = getLastSupabaseSyncError();
            setLastSync({
              id: makeId('sync-err'),
              kind: 'catalogo',
              title: 'No se pudo sincronizar con Supabase',
              detail:
                errDetail || 'Verifica tu conexión a internet o los permisos GRANT en Supabase e intenta de nuevo.',
              isError: true,
              timestamp: Date.now(),
            });
          }
          return false;
        }
        // Re-check in case a mutation started while the fetch was in flight
        if (silent && pendingMutationsRef.current > 0) {
          queuedRefreshRef.current = true;
          return false;
        }
        applyRemoteData(remote);
        if (!silent) {
          setLastSync({
            id: makeId('sync'),
            kind: 'catalogo',
            title: 'Datos actualizados desde Supabase',
            detail: 'Todos los módulos y notificaciones están sincronizados al momento.',
            timestamp: Date.now(),
          });
        }
        return true;
      } finally {
        isFetchingRef.current = false;
        if (!silent) setIsSyncing(false);
      }
    },
    [applyRemoteData]
  );

  const persistToSupabase = useCallback(
    (promise: Promise<unknown>, errorTitle: string, onRollback?: () => void) => {
      pendingMutationsRef.current += 1;
      void promise
        .catch((err) => {
          const msg = err instanceof Error ? err.message : 'Error de conexión con Supabase';
          console.error(`${errorTitle}:`, err);
          if (onRollback) {
            onRollback();
          } else {
            queuedRefreshRef.current = true;
          }
          setLastSync({
            id: makeId('sync-err'),
            kind: 'catalogo',
            title: errorTitle,
            detail: `${msg} · Se restauró el último estado confirmado de Supabase.`,
            isError: true,
            timestamp: Date.now(),
          });
        })
        .finally(() => {
          pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
          if (pendingMutationsRef.current === 0 && queuedRefreshRef.current) {
            queuedRefreshRef.current = false;
            void refreshFromSupabase(true);
          }
        });
    },
    [refreshFromSupabase]
  );

  useEffect(() => {
    try {
      LEGACY_STORAGE_KEYS.forEach((k) => {
        localStorage.removeItem(k);
        sessionStorage.removeItem(k);
      });
      localStorage.setItem(STORAGE_KEYS.version, '3');
    } catch {
      // ignore
    }
  }, []);

  // Supabase hydration on mount + Realtime subscription + window focus & periodic background sync
  useEffect(() => {
    void refreshFromSupabase(true);

    const unsubscribeRealtime = subscribeToCDORealtime(() => {
      void refreshFromSupabase(true);
    });

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void refreshFromSupabase(true);
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshFromSupabase(true);
      }
    }, 20000);

    return () => {
      unsubscribeRealtime();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(intervalId);
    };
  }, [refreshFromSupabase]);

  const currentUser = useMemo<CDOUser | null>(() => {
    if (!currentUserId) return null;
    const found = users.find((u) => u.id === currentUserId) || null;
    if (found && found.isActive === false) return null;
    return found;
  }, [users, currentUserId]);

  // Granular permissions helpers
  const isReadOnlyUser = useMemo(() => {
    return Boolean(currentUser && currentUser.role !== 'admin' && currentUser.accessLevel === 'consulta');
  }, [currentUser]);

  const isExpensesOnlyUser = useMemo(() => {
    return Boolean(currentUser && currentUser.role !== 'admin' && currentUser.onlyExpensesView);
  }, [currentUser]);

  const hasRestrictedProjects = useMemo(() => {
    return Boolean(
      currentUser &&
        currentUser.role !== 'admin' &&
        currentUser.allowedProjectIds &&
        currentUser.allowedProjectIds.length > 0
    );
  }, [currentUser]);

  const canAccessModule = useCallback(
    (moduleId: string): boolean => {
      if (moduleId === 'cdo_perfil') return true;
      // Resumen Financiero Consolidado y Supabase son exclusivos del rol Admin
      if (moduleId === 'cdo_resumen' || moduleId === 'cdo_supabase') {
        return currentUser?.role === 'admin';
      }
      if (!currentUser || currentUser.role === 'admin') return true;
      if (currentUser.onlyExpensesView && moduleId === 'cdo_ingresos') return false;
      if (!currentUser.allowedModules || currentUser.allowedModules.length === 0) return true;
      return currentUser.allowedModules.includes(moduleId);
    },
    [currentUser]
  );

  const canAccessProject = useCallback(
    (projectId: string): boolean => {
      if (!currentUser || currentUser.role === 'admin') return true;
      if (!currentUser.allowedProjectIds || currentUser.allowedProjectIds.length === 0) return true;
      return currentUser.allowedProjectIds.includes(projectId);
    },
    [currentUser]
  );

  const visibleCompanies = useMemo<CODCompany[]>(() => {
    if (
      !currentUser ||
      currentUser.role === 'admin' ||
      !currentUser.allowedCompanyIds ||
      currentUser.allowedCompanyIds.length === 0
    ) {
      return companies;
    }
    const allowedSet = new Set(currentUser.allowedCompanyIds);
    const filtered = companies.filter((c) => allowedSet.has(c.id));
    return filtered.length > 0 ? filtered : companies;
  }, [companies, currentUser]);

  const canSeeConsolidated = useMemo(() => {
    if (!currentUser || currentUser.role === 'admin') return true;
    if (!currentUser.allowedCompanyIds || currentUser.allowedCompanyIds.length === 0) return true;
    const activeVisible = visibleCompanies.filter((c) => c.isActive !== false);
    return activeVisible.length > 1;
  }, [currentUser, visibleCompanies]);

  // Reset or enforce selected company filter based on user permissions and active status
  useEffect(() => {
    const activeVisible = visibleCompanies.filter((c) => c.isActive !== false);
    if (
      currentUser &&
      currentUser.role !== 'admin' &&
      currentUser.allowedCompanyIds &&
      currentUser.allowedCompanyIds.length > 0 &&
      activeVisible.length > 0
    ) {
      const allowedIds = new Set(activeVisible.map((c) => c.id));
      if (activeVisible.length === 1 && selectedCompanyFilter !== activeVisible[0].id) {
        setSelectedCompanyFilter(activeVisible[0].id);
        return;
      }
      if (selectedCompanyFilter !== 'ALL' && !allowedIds.has(selectedCompanyFilter)) {
        setSelectedCompanyFilter(activeVisible[0].id);
        return;
      }
    }
    if (selectedCompanyFilter === 'ALL') return;
    const match = companies.find((c) => c.id === selectedCompanyFilter);
    if (companies.length > 0 && (!match || match.isActive === false)) {
      setSelectedCompanyFilter('ALL');
    }
  }, [companies, visibleCompanies, currentUser, selectedCompanyFilter]);

  // Reset selected project dossier if the project was deleted remotely or via reset
  useEffect(() => {
    if (!selectedProjectId) return;
    if (lastRemoteSyncAt !== null && !rawCostCenters.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(null);
    }
  }, [rawCostCenters, selectedProjectId, lastRemoteSyncAt]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(users));
  }, [users]);

  useEffect(() => {
    try {
      localStorage.setItem('pc_cdo_company_filter', selectedCompanyFilter);
      sessionStorage.setItem('pc_cdo_company_filter', selectedCompanyFilter);
    } catch {
      // ignore
    }
  }, [selectedCompanyFilter]);

  useEffect(() => {
    try {
      if (currentUserId) {
        localStorage.setItem(STORAGE_KEYS.sessionUserId, currentUserId);
        sessionStorage.setItem(STORAGE_KEYS.sessionUserId, currentUserId);
      } else {
        localStorage.removeItem(STORAGE_KEYS.sessionUserId);
        sessionStorage.removeItem(STORAGE_KEYS.sessionUserId);
      }
    } catch {
      // ignore
    }
  }, [currentUserId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.companies, JSON.stringify(companies));
  }, [companies]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.clients, JSON.stringify(clients));
  }, [clients]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.contractors, JSON.stringify(contractors));
  }, [contractors]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.projectContracts, JSON.stringify(rawProjectContracts));
  }, [rawProjectContracts]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.projectAdjustments, JSON.stringify(rawProjectAdjustments));
  }, [rawProjectAdjustments]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.contractAdjustments, JSON.stringify(rawContractAdjustments));
  }, [rawContractAdjustments]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.bankTransfers, JSON.stringify(rawBankTransfers));
  }, [rawBankTransfers]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.costCenters, JSON.stringify(rawCostCenters));
  }, [rawCostCenters]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.accounts, JSON.stringify(baseAccounts));
  }, [baseAccounts]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.concepts, JSON.stringify(concepts));
  }, [concepts]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.incomes, JSON.stringify(rawIncomes));
  }, [rawIncomes]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.expenses, JSON.stringify(rawExpenses));
  }, [rawExpenses]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.loans, JSON.stringify(rawLoans));
  }, [rawLoans]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.notifications, JSON.stringify(notifications));
  }, [notifications]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.feeCutoffs, JSON.stringify(feeCutoffs));
  }, [feeCutoffs]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.profilePresets, JSON.stringify(profilePresets));
  }, [profilePresets]);

  const login = async (
    username: string,
    password: string
  ): Promise<{ ok: true; user: CDOUser } | { ok: false; error: string }> => {
    const normalized = username.trim().toLowerCase();
    if (!normalized || !password) {
      return { ok: false, error: 'Ingresa tu usuario y contraseña.' };
    }

    const pwdHash = sha256Hex(password);
    let pool = users;

    // Ensure brand-new devices or recently changed credentials always validate against live Supabase
    const localCandidate = pool.find((u) => u.username.toLowerCase() === normalized);
    if (
      !usersSyncedFromRemoteRef.current ||
      !localCandidate ||
      localCandidate.passwordHash !== pwdHash ||
      localCandidate.isActive === false
    ) {
      const remoteUsers = await fetchCDOUsersFromSupabase();
      if (remoteUsers && remoteUsers.length > 0) {
        usersSyncedFromRemoteRef.current = true;
        setUsers(remoteUsers);
        pool = remoteUsers;
      }
    }

    const matched = pool.find((u) => u.username.toLowerCase() === normalized);
    if (!matched) {
      return { ok: false, error: 'Usuario o contraseña incorrectos.' };
    }
    if (matched.isActive === false) {
      return { ok: false, error: 'Tu usuario está desactivado. Contacta al administrador.' };
    }
    if (matched.passwordHash !== pwdHash) {
      return { ok: false, error: 'Usuario o contraseña incorrectos.' };
    }
    setCurrentUserId(matched.id);
    setReturnToProjectId(null);
    setSelectedProjectId(null);
    setPendingAction(null);
    if (matched.role !== 'admin') {
      const firstAllowed =
        matched.allowedModules?.find(
          (m) => m !== 'cdo_resumen' && m !== 'cdo_supabase' && VALID_CDO_MODULES.has(m)
        ) || 'cdo_proyectos';
      setActiveModule(firstAllowed);
    }
    try {
      localStorage.setItem(STORAGE_KEYS.sessionUserId, matched.id);
      sessionStorage.setItem(STORAGE_KEYS.sessionUserId, matched.id);
    } catch {
      // ignore
    }
    return { ok: true, user: matched };
  };

  const logout = () => {
    setCurrentUserId(null);
    setPendingAction(null);
    setReturnToProjectId(null);
    setSelectedProjectId(null);
    setActiveModule('cdo_resumen');
    try {
      localStorage.removeItem(STORAGE_KEYS.sessionUserId);
      sessionStorage.removeItem(STORAGE_KEYS.sessionUserId);
    } catch {
      // ignore
    }
  };

  const updateCurrentUserProfile = async (data: {
    fullName: string;
    username: string;
    email?: string;
    phone?: string;
    position?: string;
  }): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (!currentUser) return { ok: false, error: 'No hay sesión activa.' };
    const cleanFullName = data.fullName.trim();
    const cleanUsername = data.username.trim().toLowerCase();
    if (!cleanFullName || !cleanUsername) {
      return { ok: false, error: 'El nombre completo y usuario son obligatorios.' };
    }
    const duplicate = users.find(
      (u) => u.id !== currentUser.id && u.username.toLowerCase() === cleanUsername
    );
    if (duplicate) {
      return { ok: false, error: 'Ese nombre de usuario ya está en uso.' };
    }

    const updated: CDOUser = {
      ...currentUser,
      fullName: cleanFullName,
      username: cleanUsername,
      email: data.email?.trim() || '',
      phone: data.phone?.trim() || '',
      position: data.position?.trim() || '',
    };

    try {
      const saved = await dbUpsertUser(updated);
      setUsers((prev) => prev.map((u) => (u.id === currentUser.id ? saved : u)));
      setLastSync({
        id: `sync-${Date.now()}`,
        kind: 'perfil',
        title: 'Perfil actualizado en Supabase',
        detail: `${saved.fullName} (@${saved.username}) guardado correctamente`,
        timestamp: Date.now(),
      });
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al guardar en Supabase.';
      console.error('Error guardando perfil en Supabase:', err);
      return { ok: false, error: `No se pudo guardar en Supabase: ${msg}` };
    }
  };

  const changeCurrentUserPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (!currentUser) return { ok: false, error: 'No hay sesión activa.' };
    if (sha256Hex(currentPassword) !== currentUser.passwordHash) {
      return { ok: false, error: 'La contraseña actual no es correcta.' };
    }
    if (newPassword.trim().length < 6) {
      return { ok: false, error: 'La nueva contraseña debe tener al menos 6 caracteres.' };
    }

    const updated: CDOUser = {
      ...currentUser,
      passwordHash: sha256Hex(newPassword),
    };

    try {
      const saved = await dbUpsertUser(updated);
      setUsers((prev) => prev.map((u) => (u.id === currentUser.id ? saved : u)));
      setLastSync({
        id: `sync-${Date.now()}`,
        kind: 'perfil',
        title: 'Contraseña actualizada en Supabase',
        detail: `Credencial segura guardada para @${saved.username}`,
        timestamp: Date.now(),
      });
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al guardar contraseña.';
      console.error('Error guardando contraseña en Supabase:', err);
      return { ok: false, error: `No se pudo actualizar en Supabase: ${msg}` };
    }
  };

  const upsertTeamUser = async (data: {
    id?: string;
    fullName: string;
    username: string;
    role: 'admin' | 'administracion';
    password?: string;
    email?: string;
    phone?: string;
    position?: string;
    profileLabel?: string;
    allowedModules?: string[];
    allowedCompanyIds?: string[];
    allowedProjectIds?: string[];
    onlyExpensesView?: boolean;
    autoApproveExpenses?: boolean;
    accessLevel?: 'captura' | 'consulta';
  }): Promise<{ ok: true; user: CDOUser } | { ok: false; error: string }> => {
    const cleanFullName = data.fullName.trim();
    const cleanUsername = data.username.trim().toLowerCase();
    if (!cleanFullName || !cleanUsername) {
      return { ok: false, error: 'Nombre y usuario son obligatorios.' };
    }
    const existing = data.id ? users.find((u) => u.id === data.id) : undefined;
    const duplicate = users.find(
      (u) => u.id !== data.id && u.username.toLowerCase() === cleanUsername
    );
    if (duplicate) {
      return { ok: false, error: 'Ese usuario ya existe.' };
    }
    if (!existing && (!data.password || data.password.length < 6)) {
      return { ok: false, error: 'Asigna una contraseña de al menos 6 caracteres.' };
    }

    const cleanAllowedModules =
      data.role === 'admin'
        ? undefined
        : data.allowedModules && data.allowedModules.length > 0
        ? Array.from(
            new Set([
              ...data.allowedModules.filter((m) => m !== 'cdo_resumen'),
              'cdo_perfil',
            ])
          )
        : undefined;
    const cleanAllowedCompanyIds =
      data.role === 'admin'
        ? undefined
        : data.allowedCompanyIds && data.allowedCompanyIds.length > 0
        ? Array.from(new Set(data.allowedCompanyIds))
        : undefined;
    const cleanAllowedProjectIds =
      data.role === 'admin'
        ? undefined
        : data.allowedProjectIds && data.allowedProjectIds.length > 0
        ? Array.from(new Set(data.allowedProjectIds))
        : undefined;

    const record: CDOUser = {
      id: existing ? existing.id : makeId('usr'),
      fullName: cleanFullName,
      username: cleanUsername,
      role: data.role,
      passwordHash:
        data.password && data.password.length > 0
          ? sha256Hex(data.password)
          : existing!.passwordHash,
      email: data.email?.trim() || '',
      phone: data.phone?.trim() || '',
      position: data.position?.trim() || '',
      profileLabel: data.profileLabel?.trim() || undefined,
      allowedModules: cleanAllowedModules,
      allowedCompanyIds: cleanAllowedCompanyIds,
      allowedProjectIds: cleanAllowedProjectIds,
      onlyExpensesView: data.role === 'admin' ? false : Boolean(data.onlyExpensesView),
      autoApproveExpenses: data.role === 'admin' ? true : Boolean(data.autoApproveExpenses),
      accessLevel: data.role === 'admin' ? 'captura' : data.accessLevel || 'captura',
      isActive: existing ? existing.isActive !== false : true,
    };

    try {
      const saved = await dbUpsertUser(record);
      setUsers((prev) =>
        existing ? prev.map((u) => (u.id === existing.id ? saved : u)) : [...prev, saved]
      );
      return { ok: true, user: saved };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al guardar usuario.';
      console.error('Error guardando usuario en Supabase:', err);
      return { ok: false, error: `No se pudo guardar en Supabase: ${msg}` };
    }
  };

  const deleteTeamUser = async (id: string): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (currentUser?.id === id) return { ok: false, error: 'No puedes eliminar tu propio usuario.' };
    const target = users.find((u) => u.id === id);
    if (!target) return { ok: false, error: 'Usuario no encontrado.' };
    if (target.role === 'admin' && users.filter((u) => u.role === 'admin' && u.isActive !== false).length <= 1 && target.isActive !== false) {
      return { ok: false, error: 'Debe permanecer al menos un administrador activo.' };
    }
    try {
      await dbDeleteUser(id);
      setUsers((prev) => prev.filter((u) => u.id !== id));
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al eliminar usuario.';
      console.error('Error eliminando usuario en Supabase:', err);
      return { ok: false, error: `No se pudo eliminar en Supabase: ${msg}` };
    }
  };

  const toggleTeamUserActive = async (
    id: string
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (currentUser?.id === id) {
      return { ok: false, error: 'No puedes desactivar tu propio usuario.' };
    }
    const target = users.find((u) => u.id === id);
    if (!target) return { ok: false, error: 'Usuario no encontrado.' };
    const nextActive = target.isActive === false;
    if (
      !nextActive &&
      target.role === 'admin' &&
      users.filter((u) => u.role === 'admin' && u.isActive !== false).length <= 1
    ) {
      return { ok: false, error: 'Debe permanecer al menos un administrador activo.' };
    }
    const updated: CDOUser = { ...target, isActive: nextActive };
    try {
      const saved = await dbUpsertUser(updated);
      setUsers((prev) => prev.map((u) => (u.id === id ? saved : u)));
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al actualizar estado.';
      return { ok: false, error: `No se pudo actualizar en Supabase: ${msg}` };
    }
  };

  // Resolve dynamic relational names so catalog edits reflect immediately everywhere
  const costCenters = useMemo<CODCostCenter[]>(() => {
    return rawCostCenters.map((obra) => {
      const cli = obra.clientId ? clients.find((c) => c.id === obra.clientId) : undefined;
      return {
        ...obra,
        clientName: cli?.name || obra.clientName,
      };
    });
  }, [rawCostCenters, clients]);

  const visibleCostCenters = useMemo<CODCostCenter[]>(() => {
    if (
      !currentUser ||
      currentUser.role === 'admin' ||
      !currentUser.allowedProjectIds ||
      currentUser.allowedProjectIds.length === 0
    ) {
      return costCenters;
    }
    const allowedSet = new Set(currentUser.allowedProjectIds);
    return costCenters.filter((p) => allowedSet.has(p.id));
  }, [costCenters, currentUser]);

  const incomes = useMemo<CODIncome[]>(() => {
    return rawIncomes.map((inc) => {
      const comp = companies.find((c) => c.id === inc.companyId);
      const acc = baseAccounts.find((a) => a.id === inc.accountId);
      const proj = inc.projectId ? costCenters.find((p) => p.id === inc.projectId) : undefined;
      const cli = inc.clientId ? clients.find((c) => c.id === inc.clientId) : undefined;
      return {
        ...inc,
        companyName: comp?.name || inc.companyName,
        accountName: acc?.name || inc.accountName,
        projectName: proj?.name || inc.projectName,
        clientName: cli?.name || inc.clientName,
      };
    });
  }, [rawIncomes, companies, baseAccounts, costCenters, clients]);

  const expenses = useMemo<CODExpense[]>(() => {
    return rawExpenses.map((exp) => {
      const comp = companies.find((c) => c.id === exp.companyId);
      const acc = exp.accountId ? baseAccounts.find((a) => a.id === exp.accountId) : undefined;
      const proj = costCenters.find((p) => p.id === exp.projectId);
      const cli = exp.clientId
        ? clients.find((c) => c.id === exp.clientId)
        : proj?.clientId
        ? clients.find((c) => c.id === proj.clientId)
        : undefined;
      const contractor = exp.contractorId
        ? contractors.find((ct) => ct.id === exp.contractorId)
        : undefined;
      const fundedLoan = exp.fundedByLoanId
        ? rawLoans.find((l) => l.id === exp.fundedByLoanId)
        : undefined;
      const resolvedAccountName = acc?.name
        ? acc.name
        : !exp.accountId && fundedLoan
        ? `Tarjeta: ${fundedLoan.title}${fundedLoan.cardLast4 ? ` •••• ${fundedLoan.cardLast4}` : ''}`
        : exp.accountName;
      return {
        ...exp,
        companyName: comp?.name || exp.companyName,
        accountName: resolvedAccountName,
        projectName: proj?.name || (exp.projectId ? exp.projectName : 'Operación General / Oficina'),
        clientId: cli?.id || exp.clientId,
        clientName: cli?.name || exp.clientName,
        contractorName: contractor?.name || exp.contractorName,
        fundedByLoanName: fundedLoan?.title || exp.fundedByLoanName,
        expenseKind: exp.expenseKind || 'gasto',
        approvalStatus: exp.approvalStatus || 'autorizado',
      };
    });
  }, [rawExpenses, companies, baseAccounts, costCenters, clients, contractors, rawLoans]);

  const projectContracts = useMemo<CODProjectContract[]>(() => {
    return rawProjectContracts.map((pc) => {
      const proj = costCenters.find((p) => p.id === pc.projectId);
      const contractor = contractors.find((ct) => ct.id === pc.contractorId);
      return {
        ...pc,
        projectName: proj?.name || pc.projectName,
        contractorName: contractor?.name || pc.contractorName,
      };
    });
  }, [rawProjectContracts, costCenters, contractors]);

  const projectAdjustments = useMemo<CODProjectAdjustment[]>(() => {
    return rawProjectAdjustments.map((adj) => {
      const proj = costCenters.find((p) => p.id === adj.projectId);
      return {
        ...adj,
        projectName: proj?.name || adj.projectName,
      };
    });
  }, [rawProjectAdjustments, costCenters]);

  const contractAdjustments = useMemo<CODContractAdjustment[]>(() => {
    return rawContractAdjustments;
  }, [rawContractAdjustments]);

  const loansCredits = useMemo<CDOLoanCredit[]>(() => {
    return rawLoans.map((loan) => {
      const comp = companies.find((c) => c.id === loan.companyId);
      const acc = loan.accountId ? baseAccounts.find((a) => a.id === loan.accountId) : undefined;
      const proj = loan.projectId ? costCenters.find((p) => p.id === loan.projectId) : undefined;
      const cli = loan.clientId
        ? clients.find((c) => c.id === loan.clientId)
        : proj?.clientId
        ? clients.find((c) => c.id === proj.clientId)
        : undefined;
      // Direct charges paid straight with this Credit Card (not through a bank/cash account)
      const directCardCharges = round2(
        expenses
          .filter(
            (e) =>
              e.isActive !== false &&
              e.approvalStatus === 'autorizado' &&
              e.expenseKind === 'gasto' &&
              (!e.accountId || e.accountId === '') &&
              e.fundedByLoanId === loan.id
          )
          .reduce((sum, e) => sum + e.total, 0)
      );
      const totalDebt = round2(loan.originalAmount + directCardCharges);
      const paid = round2(Math.max(0, loan.paidAmount));
      const remaining = round2(Math.max(0, totalDebt - paid));
      const computedStatus =
        loan.status === 'pendiente_autorizacion' || loan.status === 'rechazado'
          ? loan.status
          : totalDebt > 0 && remaining <= 0
          ? 'liquidado'
          : 'activo';
      return {
        ...loan,
        companyName: comp?.name || loan.companyName,
        accountName: acc?.name || loan.accountName,
        projectName: proj?.name || loan.projectName,
        clientId: cli?.id || loan.clientId,
        clientName: cli?.name || loan.clientName,
        directCardCharges,
        totalDebt,
        paidAmount: paid,
        remainingAmount: remaining,
        status: computedStatus,
      };
    });
  }, [rawLoans, expenses, companies, baseAccounts, costCenters, clients]);

  // Real-time breakdown of where each Loan / Credit Card went & how much each Project owes
  const { loanAnalyticsById, projectLoanExposuresByProjectId } = useMemo(() => {
    const analyticsMap: Record<string, CDOLoanUsageSummary> = {};
    const projectExposureMap: Record<string, CDOProjectLoanExposure[]> = {};

    const activeAuthorizedExpenses = expenses.filter(
      (e) => e.isActive !== false && e.approvalStatus === 'autorizado'
    );

    loansCredits.forEach((loan) => {
      if (loan.isActive === false || loan.status === 'rechazado') return;
      const effectiveTotalDebt = round2(loan.totalDebt ?? loan.originalAmount);
      const directCardCharges = round2(loan.directCardCharges ?? 0);

      const fundedExpenses = activeAuthorizedExpenses.filter(
        (e) => e.expenseKind === 'gasto' && e.fundedByLoanId === loan.id
      );

      // Group funded expenses by (companyId + projectId) so universal cards show breakdown per Empresa + Obra
      const shareMap = new Map<
        string,
        {
          projectId: string;
          projectName: string;
          companyId?: string;
          companyName?: string;
          spentAmount: number;
          directCardAmount: number;
          fromAccountAmount: number;
          expenseCount: number;
        }
      >();

      fundedExpenses.forEach((exp) => {
        const pid = exp.projectId || '';
        const cid = exp.companyId || '';
        const key = loan.isUniversal ? `${cid}__${pid}` : pid;
        const pname = pid ? exp.projectName : 'Operación General / Oficina';
        const cur = shareMap.get(key) || {
          projectId: pid,
          projectName: pname,
          companyId: cid || undefined,
          companyName: exp.companyName || undefined,
          spentAmount: 0,
          directCardAmount: 0,
          fromAccountAmount: 0,
          expenseCount: 0,
        };
        cur.spentAmount = round2(cur.spentAmount + exp.total);
        if (!exp.accountId || exp.accountId === '') {
          cur.directCardAmount = round2(cur.directCardAmount + exp.total);
        } else {
          cur.fromAccountAmount = round2(cur.fromAccountAmount + exp.total);
        }
        cur.expenseCount += 1;
        shareMap.set(key, cur);
      });

      const totalTrackedSpent = round2(
        Array.from(shareMap.values()).reduce((sum, s) => sum + s.spentAmount, 0)
      );
      const totalFromAccountSpent = round2(
        Array.from(shareMap.values()).reduce((sum, s) => sum + s.fromAccountAmount, 0)
      );
      const unallocatedCash = round2(Math.max(0, loan.originalAmount - totalFromAccountSpent));

      // If loan is assigned to a specific project AND has remaining unallocated initial balance,
      // include that unallocated portion under its assigned project so project exposure reflects full responsibility.
      if (loan.projectId && unallocatedCash > 0) {
        const key = loan.isUniversal ? `${loan.companyId || ''}__${loan.projectId}` : loan.projectId;
        const cur = shareMap.get(key) || {
          projectId: loan.projectId,
          projectName: loan.projectName || 'Proyecto',
          companyId: loan.companyId || undefined,
          companyName: loan.companyName || undefined,
          spentAmount: 0,
          directCardAmount: 0,
          fromAccountAmount: 0,
          expenseCount: 0,
        };
        cur.spentAmount = round2(cur.spentAmount + unallocatedCash);
        shareMap.set(key, cur);
      }

      // Compute abonos assigned specifically to a project vs general abonos
      const loanAbonos = activeAuthorizedExpenses.filter(
        (e) => e.expenseKind === 'abono_prestamo' && e.linkedLoanId === loan.id
      );
      const specificPaidByProj = new Map<string, number>();
      let totalSpecificPaid = 0;
      loanAbonos.forEach((ab) => {
        if (ab.projectId) {
          const prev = specificPaidByProj.get(ab.projectId) || 0;
          specificPaidByProj.set(ab.projectId, round2(prev + ab.total));
          totalSpecificPaid = round2(totalSpecificPaid + ab.total);
        }
      });

      const generalPaid = round2(Math.max(0, loan.paidAmount - totalSpecificPaid));
      const sharesRaw = Array.from(shareMap.values());
      const allocationBase = Math.max(
        effectiveTotalDebt,
        round2(sharesRaw.reduce((sum, s) => sum + s.spentAmount, 0))
      );

      const projectShares: CDOLoanProjectShare[] = sharesRaw
        .map((s) => {
          const specificPaid = specificPaidByProj.get(s.projectId) || 0;
          const proportionalGeneral =
            allocationBase > 0 ? round2(generalPaid * (s.spentAmount / allocationBase)) : 0;
          const allocatedPaid = round2(Math.min(s.spentAmount, specificPaid + proportionalGeneral));
          const remainingOwed = round2(Math.max(0, s.spentAmount - allocatedPaid));
          return {
            ...s,
            allocatedPaid,
            remainingOwed,
          };
        })
        .sort((a, b) => b.spentAmount - a.spentAmount);

      analyticsMap[loan.id] = {
        loanId: loan.id,
        effectiveTotalDebt,
        directCardCharges,
        totalTrackedSpent,
        unallocatedCash: loan.projectId ? 0 : unallocatedCash,
        projectShares,
      };

      // Populate per-project exposures
      if (loan.status === 'activo' || loan.status === 'liquidado' || loan.status === 'pendiente_autorizacion') {
        const coveredProjects = new Set<string>();
        projectShares.forEach((share) => {
          if (!share.projectId) return;
          coveredProjects.add(share.projectId);
          if (!projectExposureMap[share.projectId]) {
            projectExposureMap[share.projectId] = [];
          }
          projectExposureMap[share.projectId].push({
            loan,
            isDirectProjectLoan: loan.projectId === share.projectId,
            usedInProject: share.spentAmount,
            allocatedPaid: share.allocatedPaid,
            remainingForProject: share.remainingOwed,
            expenseCount: share.expenseCount,
          });
        });

        // Also include direct project loans even if originalAmount = 0 and no expenses yet
        if (loan.projectId && !coveredProjects.has(loan.projectId)) {
          if (!projectExposureMap[loan.projectId]) {
            projectExposureMap[loan.projectId] = [];
          }
          projectExposureMap[loan.projectId].push({
            loan,
            isDirectProjectLoan: true,
            usedInProject: effectiveTotalDebt,
            allocatedPaid: loan.paidAmount,
            remainingForProject: loan.remainingAmount,
            expenseCount: 0,
          });
        }
      }
    });

    return {
      loanAnalyticsById: analyticsMap,
      projectLoanExposuresByProjectId: projectExposureMap,
    };
  }, [loansCredits, expenses]);

  const bankTransfers = useMemo<CODBankTransfer[]>(() => {
    return rawBankTransfers.map((tr) => {
      const fromAcc = baseAccounts.find((a) => a.id === tr.fromAccountId);
      const toAcc = baseAccounts.find((a) => a.id === tr.toAccountId);
      const fromCo = companies.find((c) => c.id === (fromAcc?.companyId || tr.fromCompanyId));
      const toCo = companies.find((c) => c.id === (toAcc?.companyId || tr.toCompanyId));
      return {
        ...tr,
        transferKind: tr.transferKind || 'traspaso',
        fromAccountName: fromAcc?.name || tr.fromAccountName,
        fromCompanyId: fromCo?.id || tr.fromCompanyId,
        fromCompanyName: fromCo?.name || tr.fromCompanyName,
        toAccountName: toAcc?.name || tr.toAccountName,
        toCompanyId: toCo?.id || tr.toCompanyId,
        toCompanyName: toCo?.name || tr.toCompanyName,
      };
    });
  }, [rawBankTransfers, baseAccounts, companies]);

  const { interUnitLoans, interUnitNetPairs } = useMemo(() => {
    const activeTransfers = bankTransfers.filter((t) => t.isActive !== false);
    const loanTransfers = activeTransfers.filter(
      (t) =>
        t.transferKind === 'prestamo_interunidad' &&
        t.fromCompanyId &&
        t.toCompanyId &&
        t.fromCompanyId !== t.toCompanyId
    );
    const repaymentTransfers = activeTransfers.filter(
      (t) => t.transferKind === 'devolucion_interunidad'
    );

    const computedLoans: InterUnitLoanComputed[] = loanTransfers
      .map((loan) => {
        const linkedRepayments = repaymentTransfers.filter(
          (r) => r.linkedTransferId === loan.id
        );
        const repaidAmount = round2(
          linkedRepayments.reduce((sum, r) => sum + r.amount, 0)
        );
        const remainingAmount = Math.max(0, round2(loan.amount - repaidAmount));
        return {
          transfer: loan,
          lenderCompanyId: loan.fromCompanyId,
          lenderCompanyName: loan.fromCompanyName,
          borrowerCompanyId: loan.toCompanyId,
          borrowerCompanyName: loan.toCompanyName,
          originalAmount: loan.amount,
          repaidAmount,
          remainingAmount,
          status: remainingAmount <= 0.009 ? ('liquidado' as const) : ('pendiente' as const),
          repayments: linkedRepayments,
        };
      })
      .sort(
        (a, b) =>
          (a.status === 'pendiente' ? 0 : 1) - (b.status === 'pendiente' ? 0 : 1) ||
          b.transfer.date.localeCompare(a.transfer.date) ||
          b.transfer.timestamp - a.transfer.timestamp
      );

    // Aggregate net balance per unordered pair of Business Units
    const pairMap = new Map<
      string,
      {
        idA: string;
        nameA: string;
        idB: string;
        nameB: string;
        aLentToB: number;
        bRepaidToA: number;
        bLentToA: number;
        aRepaidToB: number;
        pendingCount: number;
      }
    >();

    const ensurePair = (
      co1Id: string,
      co1Name: string,
      co2Id: string,
      co2Name: string
    ) => {
      const [idA, nameA, idB, nameB] =
        co1Id < co2Id
          ? [co1Id, co1Name, co2Id, co2Name]
          : [co2Id, co2Name, co1Id, co1Name];
      const key = `${idA}__${idB}`;
      let entry = pairMap.get(key);
      if (!entry) {
        entry = {
          idA,
          nameA,
          idB,
          nameB,
          aLentToB: 0,
          bRepaidToA: 0,
          bLentToA: 0,
          aRepaidToB: 0,
          pendingCount: 0,
        };
        pairMap.set(key, entry);
      }
      return entry;
    };

    computedLoans.forEach((loan) => {
      const entry = ensurePair(
        loan.lenderCompanyId,
        loan.lenderCompanyName,
        loan.borrowerCompanyId,
        loan.borrowerCompanyName
      );
      if (loan.lenderCompanyId === entry.idA) {
        entry.aLentToB = round2(entry.aLentToB + loan.originalAmount);
        entry.bRepaidToA = round2(entry.bRepaidToA + loan.repaidAmount);
      } else {
        entry.bLentToA = round2(entry.bLentToA + loan.originalAmount);
        entry.aRepaidToB = round2(entry.aRepaidToB + loan.repaidAmount);
      }
      if (loan.status === 'pendiente') {
        entry.pendingCount += 1;
      }
    });

    // Also include unlinked repayments (if any) between two units
    repaymentTransfers
      .filter((r) => !r.linkedTransferId && r.fromCompanyId && r.toCompanyId && r.fromCompanyId !== r.toCompanyId)
      .forEach((r) => {
        const entry = ensurePair(
          r.toCompanyId,
          r.toCompanyName,
          r.fromCompanyId,
          r.fromCompanyName
        );
        if (r.toCompanyId === entry.idA) {
          entry.bRepaidToA = round2(entry.bRepaidToA + r.amount);
        } else {
          entry.aRepaidToB = round2(entry.aRepaidToB + r.amount);
        }
      });

    const netPairs: InterUnitNetPair[] = [];
    pairMap.forEach((p, key) => {
      const netAOwedByB = round2((p.aLentToB - p.bRepaidToA) - (p.bLentToA - p.aRepaidToB));
      if (netAOwedByB >= 0) {
        netPairs.push({
          key,
          lenderCompanyId: p.idA,
          lenderCompanyName: p.nameA,
          borrowerCompanyId: p.idB,
          borrowerCompanyName: p.nameB,
          totalLent: p.aLentToB,
          totalRepaid: p.bRepaidToA,
          netOwed: Math.max(0, netAOwedByB),
          pendingLoansCount: p.pendingCount,
        });
      } else {
        netPairs.push({
          key,
          lenderCompanyId: p.idB,
          lenderCompanyName: p.nameB,
          borrowerCompanyId: p.idA,
          borrowerCompanyName: p.nameA,
          totalLent: p.bLentToA,
          totalRepaid: p.aRepaidToB,
          netOwed: Math.abs(netAOwedByB),
          pendingLoansCount: p.pendingCount,
        });
      }
    });

    netPairs.sort((a, b) => b.netOwed - a.netOwed);

    return { interUnitLoans: computedLoans, interUnitNetPairs: netPairs };
  }, [bankTransfers]);

  // Real-time automatic bank & cash balance computation:
  // Saldo Inicial + Ingresos Activos + Préstamos Depositados - Egresos Autorizados Activos + Traspasos Entrantes - Traspasos Salientes
  const accounts = useMemo<CODAccountComputed[]>(() => {
    return baseAccounts.map((acc) => {
      const companyName = companies.find((c) => c.id === acc.companyId)?.name || acc.companyId;
      const totalIncomes = round2(
        incomes
          .filter((inc) => inc.isActive !== false && inc.accountId === acc.id)
          .reduce((sum, inc) => sum + inc.total, 0)
      );
      const totalLoanDeposits = round2(
        loansCredits
          .filter(
            (loan) =>
              loan.isActive !== false &&
              (loan.status === 'activo' || loan.status === 'liquidado') &&
              loan.depositToAccount === true &&
              !loan.sourceExpenseId &&
              loan.accountId === acc.id
          )
          .reduce((sum, loan) => sum + loan.originalAmount, 0)
      );
      const totalExpenses = round2(
        expenses
          .filter(
            (exp) =>
              exp.isActive !== false &&
              exp.accountId === acc.id &&
              exp.approvalStatus === 'autorizado'
          )
          .reduce((sum, exp) => sum + exp.total, 0)
      );
      const totalTransfersIn = round2(
        bankTransfers
          .filter((tr) => tr.isActive !== false && tr.toAccountId === acc.id)
          .reduce((sum, tr) => sum + tr.amount, 0)
      );
      const totalTransfersOut = round2(
        bankTransfers
          .filter((tr) => tr.isActive !== false && tr.fromAccountId === acc.id)
          .reduce((sum, tr) => sum + tr.amount, 0)
      );
      const currentBalance = round2(
        acc.initialBalance +
          totalIncomes +
          totalLoanDeposits -
          totalExpenses +
          totalTransfersIn -
          totalTransfersOut
      );

      return {
        ...acc,
        companyName,
        totalIncomes,
        totalLoanDeposits,
        totalExpenses,
        totalTransfersIn,
        totalTransfersOut,
        currentBalance,
      };
    });
  }, [baseAccounts, companies, incomes, loansCredits, expenses, bankTransfers]);

  const { overdueLoansCount, upcomingLoansCount } = useMemo(() => {
    const todayIso = new Date().toISOString().split('T')[0];
    const in7Days = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    let overdue = 0;
    let upcoming = 0;
    loansCredits.forEach((l) => {
      if (l.isActive === false || l.status !== 'activo' || l.remainingAmount <= 0 || !l.dueDate) return;
      if (l.dueDate < todayIso) {
        overdue += 1;
      } else if (l.dueDate <= in7Days) {
        upcoming += 1;
      }
    });
    return { overdueLoansCount: overdue, upcomingLoansCount: upcoming };
  }, [loansCredits]);

  const unreadNotificationsCount = useMemo(() => {
    if (!currentUser) return 0;
    const isRestrictedProj =
      currentUser.role !== 'admin' &&
      Array.isArray(currentUser.allowedProjectIds) &&
      currentUser.allowedProjectIds.length > 0;
    const allowedProjSet = new Set(currentUser.allowedProjectIds || []);
    return notifications.filter((n) => {
      if (n.readByUserIds.includes(currentUser.id)) return false;
      const isMine = n.targetRole === currentUser.role || n.createdByUserId === currentUser.id;
      if (!isMine) return false;
      if (isRestrictedProj) {
        if (n.createdByUserId === currentUser.id) return true;
        const linkedExp = n.expenseId ? expenses.find((e) => e.id === n.expenseId) : undefined;
        const linkedLoan = n.loanId ? loansCredits.find((l) => l.id === n.loanId) : undefined;
        const pid = linkedExp?.projectId || linkedLoan?.projectId || '';
        return Boolean(pid && allowedProjSet.has(pid));
      }
      return n.targetRole === currentUser.role;
    }).length;
  }, [notifications, currentUser, expenses, loansCredits]);

  const pendingApprovalsCount = useMemo(() => {
    return (
      expenses.filter((e) => e.isActive !== false && e.approvalStatus === 'pendiente').length +
      loansCredits.filter(
        (l) => l.isActive !== false && l.status === 'pendiente_autorizacion' && !l.sourceExpenseId
      ).length
    );
  }, [expenses, loansCredits]);

  // INCOMES CRUD
  const addIncome = (input: AddCODIncomeInput): CODIncome => {
    const company = companies.find((c) => c.id === input.companyId) || companies[0];
    const account = baseAccounts.find((a) => a.id === input.accountId) || baseAccounts[0];
    const project = input.projectId ? costCenters.find((p) => p.id === input.projectId) : undefined;
    const client = input.clientId
      ? clients.find((c) => c.id === input.clientId)
      : project?.clientId
      ? clients.find((c) => c.id === project.clientId)
      : undefined;

    const { subtotal, iva, total } = computeTaxBreakdown(
      input.subtotal,
      input.exactTotal,
      input.taxExempt
    );
    const nextMov =
      rawIncomes.length > 0 ? Math.max(...rawIncomes.map((i) => i.movNumber)) + 1 : 1;
    const trackingFolio = generateMonthlyTrackingFolio('I', input.date, rawIncomes);

    const record: CODIncome = {
      id: makeId('inc'),
      movNumber: nextMov,
      trackingFolio,
      concept: input.concept.trim(),
      date: input.date,
      companyId: company?.id || input.companyId,
      companyName: company?.name || input.companyId,
      clientId: client?.id,
      clientName: client?.name,
      subtotal,
      iva,
      total,
      accountId: account?.id || input.accountId,
      accountName: account?.name || input.accountId,
      projectId: project?.id,
      projectName: project?.name,
      invoiceFolio: input.invoiceFolio?.trim() || undefined,
      receiptUrl: input.receiptUrl?.trim() || undefined,
      receiptName: input.receiptName?.trim() || undefined,
      isActive: true,
      timestamp: Date.now(),
    };

    setRawIncomes((prev) => {
      const next = [...prev, record];
      writeCacheSync(STORAGE_KEYS.incomes, next);
      return next;
    });
    persistToSupabase(dbUpsertIncome(record), 'Error al guardar ingreso en Supabase', () => {
      setRawIncomes((prev) => {
        const next = prev.filter((item) => item.id !== record.id);
        writeCacheSync(STORAGE_KEYS.incomes, next);
        return next;
      });
    });
    setLastSync({
      id: makeId('sync'),
      kind: 'ingreso',
      title: `Ingreso ${trackingFolio} registrado y sincronizado`,
      detail: `+$${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${
        iva === 0 ? 'Sin IVA (0%)' : 'c/IVA'
      } en ${record.accountName} (${record.companyName}) · Folio banco: ${trackingFolio}`,
      timestamp: Date.now(),
    });

    return record;
  };

  const updateIncome = (id: string, input: AddCODIncomeInput) => {
    const existing = rawIncomes.find((item) => item.id === id);
    if (!existing) return;

    const company = companies.find((c) => c.id === input.companyId) || companies[0];
    const account = baseAccounts.find((a) => a.id === input.accountId) || baseAccounts[0];
    const project = input.projectId ? costCenters.find((p) => p.id === input.projectId) : undefined;
    const client = input.clientId
      ? clients.find((c) => c.id === input.clientId)
      : project?.clientId
      ? clients.find((c) => c.id === project.clientId)
      : undefined;

    const { subtotal, iva, total } = computeTaxBreakdown(
      input.subtotal,
      input.exactTotal,
      input.taxExempt
    );

    const updated: CODIncome = {
      ...existing,
      concept: input.concept.trim(),
      date: input.date,
      companyId: company?.id || input.companyId,
      companyName: company?.name || input.companyId,
      clientId: client?.id,
      clientName: client?.name,
      projectId: project?.id,
      projectName: project?.name,
      accountId: account?.id || input.accountId,
      accountName: account?.name || input.accountId,
      subtotal,
      iva,
      total,
      invoiceFolio:
        input.invoiceFolio !== undefined
          ? input.invoiceFolio.trim() || undefined
          : existing.invoiceFolio,
      receiptUrl:
        input.receiptUrl !== undefined ? input.receiptUrl.trim() || undefined : existing.receiptUrl,
      receiptName:
        input.receiptName !== undefined
          ? input.receiptName.trim() || undefined
          : existing.receiptName,
    };

    setRawIncomes((prev) => {
      const next = prev.map((item) => (item.id === id ? updated : item));
      writeCacheSync(STORAGE_KEYS.incomes, next);
      return next;
    });
    persistToSupabase(dbUpsertIncome(updated), 'Error al actualizar ingreso en Supabase');

    setLastSync({
      id: `sync-${Date.now()}`,
      kind: 'ingreso',
      title: 'Ingreso actualizado',
      detail: `Recálculo automático aplicado: $${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${
        iva === 0 ? 'Sin IVA (0%)' : 'c/IVA'
      } en ${account?.name || ''}`,
      timestamp: Date.now(),
    });
  };

  const toggleIncomeActive = (id: string) => {
    const existing = rawIncomes.find((item) => item.id === id);
    if (!existing) return;
    const nextActive = existing.isActive === false;
    const updated: CODIncome = { ...existing, isActive: nextActive };
    setRawIncomes((prev) => {
      const next = prev.map((item) => (item.id === id ? updated : item));
      writeCacheSync(STORAGE_KEYS.incomes, next);
      return next;
    });
    persistToSupabase(dbUpsertIncome(updated), 'Error al cambiar estado de ingreso en Supabase');
    setLastSync({
      id: `sync-${Date.now()}`,
      kind: 'ingreso',
      title: nextActive ? `Ingreso #${existing.movNumber} reactivado` : `Ingreso #${existing.movNumber} desactivado`,
      detail: nextActive
        ? 'Incluido nuevamente en saldos bancarios y resumen'
        : 'Excluido de saldos bancarios y totales sin perder historial',
      timestamp: Date.now(),
    });
  };

  const deleteIncome = (id: string) => {
    if (currentUser?.role !== 'admin') {
      setLastSync({
        id: makeId('sync-err'),
        kind: 'ingreso',
        title: 'Acción restringida al Admin',
        detail: 'Solo un usuario con rol Admin puede eliminar ingresos permanentemente.',
        isError: true,
        timestamp: Date.now(),
      });
      return;
    }
    const existing = rawIncomes.find((item) => item.id === id);
    setRawIncomes((prev) => {
      const next = prev.filter((item) => item.id !== id);
      writeCacheSync(STORAGE_KEYS.incomes, next);
      return next;
    });
    persistToSupabase(dbDeleteIncome(id), 'Error al eliminar ingreso en Supabase');
    if (existing) {
      setLastSync({
        id: makeId('sync'),
        kind: 'ingreso',
        title: `Ingreso #${existing.movNumber} eliminado de Supabase`,
        detail: `"${existing.concept}" borrado definitivamente y descontado de caché local`,
        timestamp: Date.now(),
      });
    }
  };

  // EXPENSES CRUD + LOAN SYNC + NOTIFICATION WORKFLOW
  const addExpense = (input: AddCODExpenseInput): CODExpense => {
    const company = companies.find((c) => c.id === input.companyId) || companies[0];
    const fundedLoan = input.fundedByLoanId
      ? loansCredits.find((l) => l.id === input.fundedByLoanId)
      : undefined;
    const isDirectCardCharge = !input.accountId && Boolean(fundedLoan);
    const account = isDirectCardCharge
      ? undefined
      : baseAccounts.find((a) => a.id === input.accountId) || baseAccounts[0];
    const project = input.projectId ? costCenters.find((p) => p.id === input.projectId) : undefined;
    const client = input.clientId
      ? clients.find((c) => c.id === input.clientId)
      : project?.clientId
      ? clients.find((c) => c.id === project.clientId)
      : undefined;
    const contractor = input.contractorId
      ? contractors.find((ct) => ct.id === input.contractorId)
      : undefined;

    const { subtotal, iva, total, retentionAmount } = computeExpenseNetAfterRetention(
      input.subtotal,
      input.exactTotal,
      input.taxExempt,
      input.retentionAmount
    );
    const cleanRetentionPct = round2(
      Math.min(100, Math.max(0, Number(input.retentionPct) || 0))
    );
    const nextMov =
      rawExpenses.length > 0 ? Math.max(...rawExpenses.map((e) => e.movNumber)) + 1 : 1;
    const trackingFolio = generateMonthlyTrackingFolio('E', input.date, rawExpenses);

    const now = Date.now();
    const isAdmin = currentUser?.role === 'admin';
    const isAutoApprovedUser = isAdmin || Boolean(currentUser?.autoApproveExpenses);
    const approvalStatus: ExpenseApprovalStatus = isAutoApprovedUser ? 'autorizado' : 'pendiente';
    const expenseKind: ExpenseKind = input.expenseKind || 'gasto';
    const expenseId = makeId('egr');

    let linkedLoanId = input.linkedLoanId;

    // Sync into Préstamos y Tarjetas Bancarias if creating a loan or bank credit from Egresos
    if (expenseKind === 'prestamo' || expenseKind === 'credito_bancario') {
      const loanId = makeId('loan');
      linkedLoanId = loanId;
      const newLoan: CDOLoanCredit = {
        id: loanId,
        kind: expenseKind,
        title: input.concept.trim(),
        institution: input.loanInstitution?.trim() || account?.name || 'Banco / Financiera',
        cardLast4: input.cardLast4?.trim() || undefined,
        date: input.date,
        dueDate: input.dueDate?.trim() || undefined,
        companyId: company?.id || input.companyId,
        companyName: company?.name || input.companyId,
        clientId: client?.id,
        clientName: client?.name,
        projectId: project?.id,
        projectName: project?.name,
        accountId: account?.id || input.accountId,
        accountName: account?.name || input.accountId,
        depositToAccount: false,
        originalAmount: total,
        paidAmount: 0,
        remainingAmount: total,
        sourceExpenseId: expenseId,
        status: isAutoApprovedUser ? 'activo' : 'pendiente_autorizacion',
        notes: `Sincronizado desde Egreso ${trackingFolio}`,
        requestedByUserId: currentUser?.id,
        requestedByName: currentUser?.fullName,
        isActive: true,
        timestamp: now,
      };
      setRawLoans((prev) => {
        const next = [newLoan, ...prev];
        writeCacheSync(STORAGE_KEYS.loans, next);
        return next;
      });
      persistToSupabase(dbUpsertLoanCredit(newLoan), 'Error al guardar préstamo en Supabase');
    } else if (expenseKind === 'abono_prestamo' && linkedLoanId && isAutoApprovedUser) {
      const targetLoan = rawLoans.find((l) => l.id === linkedLoanId);
      const computedTarget = loansCredits.find((l) => l.id === linkedLoanId);
      if (targetLoan) {
        const totalDebt = computedTarget?.totalDebt ?? targetLoan.originalAmount;
        const nextPaid = round2(targetLoan.paidAmount + total);
        const nextRemaining = round2(Math.max(0, totalDebt - nextPaid));
        const updatedLoan: CDOLoanCredit = {
          ...targetLoan,
          paidAmount: nextPaid,
          remainingAmount: nextRemaining,
          status: totalDebt > 0 && nextRemaining <= 0 ? 'liquidado' : 'activo',
        };
        setRawLoans((prev) => {
          const next = prev.map((loan) => (loan.id === linkedLoanId ? updatedLoan : loan));
          writeCacheSync(STORAGE_KEYS.loans, next);
          return next;
        });
        persistToSupabase(dbUpsertLoanCredit(updatedLoan), 'Error al actualizar abono en Supabase');
      }
    }

    const record: CODExpense = {
      id: expenseId,
      movNumber: nextMov,
      trackingFolio,
      concept: input.concept.trim(),
      date: input.date,
      projectId: project?.id || '',
      projectName: project?.name || 'Operación General / Oficina',
      clientId: client?.id,
      clientName: client?.name,
      companyId: company?.id || input.companyId,
      companyName: company?.name || input.companyId,
      subtotal,
      iva,
      total,
      accountId: isDirectCardCharge ? '' : account?.id || input.accountId,
      accountName: isDirectCardCharge
        ? `Tarjeta: ${fundedLoan!.title}${fundedLoan!.cardLast4 ? ` •••• ${fundedLoan!.cardLast4}` : ''}`
        : account?.name || input.accountId,
      capturedVia: input.capturedVia,
      expenseKind,
      category: input.category || undefined,
      contractorId: contractor?.id,
      contractorName: contractor?.name,
      linkedContractId: input.linkedContractId || undefined,
      retentionPct: cleanRetentionPct,
      retentionAmount,
      retentionOverridden: Boolean(input.retentionOverridden),
      linkedLoanId,
      fundedByLoanId: expenseKind === 'gasto' ? fundedLoan?.id : undefined,
      fundedByLoanName: expenseKind === 'gasto' ? fundedLoan?.title : undefined,
      approvalStatus,
      requestedByUserId: currentUser?.id,
      requestedByName: currentUser?.fullName || 'Usuario',
      reviewedByUserId: isAutoApprovedUser ? currentUser?.id : undefined,
      reviewedByName: isAutoApprovedUser
        ? isAdmin
          ? currentUser?.fullName
          : 'Auto-aplicado (Solo Notificar)'
        : undefined,
      reviewedAt: isAutoApprovedUser ? now : undefined,
      invoiceFolio: input.invoiceFolio?.trim() || undefined,
      receiptUrl: input.receiptUrl?.trim() || undefined,
      receiptName: input.receiptName?.trim() || undefined,
      isActive: true,
      timestamp: now,
    };

    setRawExpenses((prev) => {
      const next = [...prev, record];
      writeCacheSync(STORAGE_KEYS.expenses, next);
      return next;
    });
    persistToSupabase(dbUpsertExpense(record), 'Error al guardar egreso en Supabase', () => {
      setRawExpenses((prev) => {
        const next = prev.filter((item) => item.id !== record.id);
        writeCacheSync(STORAGE_KEYS.expenses, next);
        return next;
      });
    });

    if (!isAdmin) {
      const kindLabel =
        expenseKind === 'prestamo'
          ? 'Préstamo'
          : expenseKind === 'credito_bancario'
          ? 'Crédito / Tarjeta Bancaria'
          : expenseKind === 'abono_prestamo'
          ? 'Abono a Préstamo/Crédito'
          : expenseKind === 'retiro_honorarios'
          ? 'Retiro de Honorarios / Utilidad'
          : 'Egreso';

      const notif: CDONotification = {
        id: makeId('notif'),
        type: isAutoApprovedUser
          ? 'egreso_autorizado'
          : expenseKind === 'prestamo' || expenseKind === 'credito_bancario'
          ? 'solicitud_prestamo'
          : 'solicitud_egreso',
        targetRole: 'admin',
        title: isAutoApprovedUser
          ? `Aviso Informativo ${trackingFolio} · ${kindLabel} ($${total.toLocaleString('es-MX', {
              minimumFractionDigits: 2,
            })})`
          : `Solicitud ${trackingFolio} · ${kindLabel} ($${total.toLocaleString('es-MX', {
              minimumFractionDigits: 2,
            })})`,
        message: isAutoApprovedUser
          ? `${currentUser?.fullName || 'Usuario'} registró y aplicó automáticamente $${total.toLocaleString(
              'es-MX',
              { minimumFractionDigits: 2 }
            )} en ${record.accountName} (${record.companyName}) · Proyecto: ${
              record.projectName
            }${record.clientName ? ` · Cliente: ${record.clientName}` : ''}. Concepto: ${record.concept} · Folio: ${trackingFolio} (Modo Solo Notificar activo).`
          : `${currentUser?.fullName || 'Administración'} solicita retirar $${total.toLocaleString(
              'es-MX',
              { minimumFractionDigits: 2 }
            )} de la cuenta ${record.accountName} (${record.companyName}) · Proyecto: ${
              record.projectName
            }${record.clientName ? ` · Cliente: ${record.clientName}` : ''}. Concepto: ${record.concept} · Folio seguimiento banco: ${trackingFolio}`,
        expenseId: record.id,
        loanId: linkedLoanId,
        trackingFolio,
        amount: total,
        accountName: record.accountName,
        companyName: record.companyName,
        projectName: record.projectName,
        clientName: record.clientName,
        expenseKind,
        createdByUserId: currentUser?.id || 'usr-contadora',
        createdByName: currentUser?.fullName || 'Administración',
        readByUserIds: isAutoApprovedUser && currentUser?.id ? [currentUser.id] : [],
        actionStatus: isAutoApprovedUser ? 'autorizado' : 'pendiente',
        timestamp: now,
      };
      setNotifications((prev) => [notif, ...prev]);
      persistToSupabase(dbUpsertNotification(notif), 'Error al guardar notificación en Supabase');

      setLastSync({
        id: makeId('sync'),
        kind: 'notificacion',
        title: isAutoApprovedUser
          ? `Egreso ${trackingFolio} aplicado y notificado al Admin`
          : `Solicitud ${trackingFolio} enviada al Admin`,
        detail: isAutoApprovedUser
          ? `-$${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} aplicado al instante en ${record.accountName} · Aviso informativo enviado al Admin`
          : `Pendiente de autorizar salida de $${total.toLocaleString('es-MX', {
              minimumFractionDigits: 2,
            })} en ${record.accountName} · Folio banco: ${trackingFolio}`,
        timestamp: now,
      });
    } else {
      setLastSync({
        id: `sync-${now}`,
        kind: expenseKind === 'prestamo' || expenseKind === 'credito_bancario' ? 'prestamo' : 'egreso',
        title:
          expenseKind === 'prestamo'
            ? `Egreso ${trackingFolio} y Préstamo sincronizados`
            : expenseKind === 'credito_bancario'
            ? `Egreso ${trackingFolio} y Crédito Bancario sincronizados`
            : expenseKind === 'retiro_honorarios'
            ? `Retiro de Honorarios ${trackingFolio} sincronizado`
            : `Egreso ${trackingFolio} (${input.capturedVia}) sincronizado`,
        detail: `-$${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${
          iva === 0 ? 'Sin IVA (0%)' : 'c/IVA'
        } de ${record.accountName} · ${record.projectName} · Folio banco: ${trackingFolio}`,
        timestamp: now,
      });
    }

    return record;
  };

  const approveExpense = (expenseId: string) => {
    if (currentUser?.role !== 'admin') return;
    const rawTarget = rawExpenses.find((e) => e.id === expenseId);
    const target = expenses.find((e) => e.id === expenseId);
    if (!rawTarget || !target || rawTarget.approvalStatus === 'autorizado') return;
    const now = Date.now();

    const updatedExpense: CODExpense = {
      ...rawTarget,
      approvalStatus: 'autorizado',
      reviewedByUserId: currentUser.id,
      reviewedByName: currentUser.fullName,
      reviewedAt: now,
      rejectionReason: undefined,
    };
    setRawExpenses((prev) => prev.map((item) => (item.id === expenseId ? updatedExpense : item)));
    persistToSupabase(dbUpsertExpense(updatedExpense), 'Error al autorizar egreso en Supabase');

    if (target.linkedLoanId) {
      const targetLoan = rawLoans.find((l) => l.id === target.linkedLoanId);
      const computedTarget = loansCredits.find((l) => l.id === target.linkedLoanId);
      if (targetLoan) {
        const totalDebt = computedTarget?.totalDebt ?? targetLoan.originalAmount;
        const updatedLoan: CDOLoanCredit =
          target.expenseKind === 'abono_prestamo'
            ? (() => {
                const nextPaid = round2(targetLoan.paidAmount + target.total);
                const nextRem = round2(Math.max(0, totalDebt - nextPaid));
                return {
                  ...targetLoan,
                  paidAmount: nextPaid,
                  remainingAmount: nextRem,
                  status: totalDebt > 0 && nextRem <= 0 ? 'liquidado' : 'activo',
                };
              })()
            : {
                ...targetLoan,
                status: totalDebt > 0 && targetLoan.remainingAmount <= 0 ? 'liquidado' : 'activo',
              };
        setRawLoans((prev) => prev.map((l) => (l.id === targetLoan.id ? updatedLoan : l)));
        persistToSupabase(dbUpsertLoanCredit(updatedLoan), 'Error al actualizar préstamo en Supabase');
      }
    }

    const expFolio = getDisplayTrackingFolio('E', target);
    const updatedNotifs: CDONotification[] = [];
    const nextNotifList = notifications.map((n) => {
      if (n.expenseId === expenseId && n.actionStatus === 'pendiente') {
        const nextN: CDONotification = {
          ...n,
          type: 'egreso_autorizado',
          title: `Egreso ${expFolio} Autorizado ($${target.total.toLocaleString('es-MX', {
            minimumFractionDigits: 2,
          })})`,
          message: `${n.createdByName} solicitó · Autorizado por ${currentUser.fullName} ($${target.total.toLocaleString(
            'es-MX',
            { minimumFractionDigits: 2 }
          )} de ${target.accountName} · ${target.concept}) · Folio: ${expFolio}. Aplicado a bancos y módulos.`,
          actionStatus: 'autorizado',
          readByUserIds: [currentUser.id],
          timestamp: now,
        };
        updatedNotifs.push(nextN);
        return nextN;
      }
      return n;
    });

    if (updatedNotifs.length > 0) {
      setNotifications(nextNotifList);
      updatedNotifs.forEach((n) =>
        persistToSupabase(dbUpsertNotification(n), 'Error al actualizar notificación en Supabase')
      );
    } else {
      const replyNotif: CDONotification = {
        id: `notif-res-${now}`,
        type: 'egreso_autorizado',
        targetRole: 'administracion',
        title: `Egreso ${expFolio} Autorizado`,
        message: `${currentUser.fullName} autorizó la salida de $${target.total.toLocaleString(
          'es-MX',
          { minimumFractionDigits: 2 }
        )} de ${target.accountName} (${target.concept}) · Folio banco: ${expFolio}. Aplicado a bancos y módulos.`,
        expenseId: target.id,
        loanId: target.linkedLoanId,
        trackingFolio: expFolio,
        amount: target.total,
        accountName: target.accountName,
        companyName: target.companyName,
        projectName: target.projectName,
        clientName: target.clientName,
        expenseKind: target.expenseKind,
        createdByUserId: target.requestedByUserId || currentUser.id,
        createdByName: target.requestedByName || currentUser.fullName,
        readByUserIds: [currentUser.id],
        actionStatus: 'autorizado',
        timestamp: now,
      };
      setNotifications([replyNotif, ...nextNotifList]);
      persistToSupabase(dbUpsertNotification(replyNotif), 'Error al enviar notificación en Supabase');
    }

    setLastSync({
      id: `sync-${now}`,
      kind: 'egreso',
      title: `Egreso #${target.movNumber} autorizado`,
      detail: `-$${target.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} descontado de ${target.accountName}`,
      timestamp: now,
    });
  };

  const rejectExpense = (expenseId: string, reason?: string) => {
    if (currentUser?.role !== 'admin') return;
    const rawTarget = rawExpenses.find((e) => e.id === expenseId);
    const target = expenses.find((e) => e.id === expenseId);
    if (!rawTarget || !target || rawTarget.approvalStatus === 'rechazado') return;
    const now = Date.now();
    const cleanReason = reason?.trim() || 'Rechazado por dirección / administración';

    const updatedExpense: CODExpense = {
      ...rawTarget,
      approvalStatus: 'rechazado',
      reviewedByUserId: currentUser.id,
      reviewedByName: currentUser.fullName,
      reviewedAt: now,
      rejectionReason: cleanReason,
    };
    setRawExpenses((prev) => prev.map((item) => (item.id === expenseId ? updatedExpense : item)));
    persistToSupabase(dbUpsertExpense(updatedExpense), 'Error al rechazar egreso en Supabase');

    if (
      target.linkedLoanId &&
      (target.expenseKind === 'prestamo' || target.expenseKind === 'credito_bancario')
    ) {
      const targetLoan = rawLoans.find((l) => l.id === target.linkedLoanId);
      if (targetLoan) {
        const updatedLoan: CDOLoanCredit = {
          ...targetLoan,
          status: 'rechazado',
        };
        setRawLoans((prev) => prev.map((l) => (l.id === targetLoan.id ? updatedLoan : l)));
        persistToSupabase(dbUpsertLoanCredit(updatedLoan), 'Error al actualizar préstamo en Supabase');
      }
    }

    const expFolio = getDisplayTrackingFolio('E', target);
    const updatedNotifs: CDONotification[] = [];
    const nextNotifList = notifications.map((n) => {
      if (n.expenseId === expenseId && n.actionStatus === 'pendiente') {
        const nextN: CDONotification = {
          ...n,
          type: 'egreso_rechazado',
          title: `Egreso ${expFolio} Rechazado ($${target.total.toLocaleString('es-MX', {
            minimumFractionDigits: 2,
          })})`,
          message: `${n.createdByName} solicitó · Rechazado por ${currentUser.fullName} ($${target.total.toLocaleString(
            'es-MX',
            { minimumFractionDigits: 2 }
          )} en ${target.accountName}). Motivo: ${cleanReason}`,
          actionStatus: 'rechazado',
          rejectionReason: cleanReason,
          readByUserIds: [currentUser.id],
          timestamp: now,
        };
        updatedNotifs.push(nextN);
        return nextN;
      }
      return n;
    });

    if (updatedNotifs.length > 0) {
      setNotifications(nextNotifList);
      updatedNotifs.forEach((n) =>
        persistToSupabase(dbUpsertNotification(n), 'Error al actualizar notificación en Supabase')
      );
    } else {
      const replyNotif: CDONotification = {
        id: `notif-rej-${now}`,
        type: 'egreso_rechazado',
        targetRole: 'administracion',
        title: `Egreso ${expFolio} Rechazado`,
        message: `${currentUser.fullName} rechazó el movimiento ${expFolio} de $${target.total.toLocaleString(
          'es-MX',
          { minimumFractionDigits: 2 }
        )} en ${target.accountName}. Motivo: ${cleanReason}`,
        expenseId: target.id,
        loanId: target.linkedLoanId,
        trackingFolio: expFolio,
        amount: target.total,
        accountName: target.accountName,
        companyName: target.companyName,
        projectName: target.projectName,
        clientName: target.clientName,
        expenseKind: target.expenseKind,
        createdByUserId: target.requestedByUserId || currentUser.id,
        createdByName: target.requestedByName || currentUser.fullName,
        readByUserIds: [currentUser.id],
        actionStatus: 'rechazado',
        rejectionReason: cleanReason,
        timestamp: now,
      };
      setNotifications([replyNotif, ...nextNotifList]);
      persistToSupabase(dbUpsertNotification(replyNotif), 'Error al enviar notificación en Supabase');
    }
  };

  const updateExpense = (id: string, input: AddCODExpenseInput) => {
    const existing = rawExpenses.find((item) => item.id === id);
    if (!existing) return;

    const isAdmin = currentUser?.role === 'admin';
    if (!isAdmin && existing.approvalStatus === 'autorizado') {
      setLastSync({
        id: makeId('sync-err'),
        kind: 'egreso',
        title: 'Acción restringida al Admin',
        detail: 'Un egreso ya autorizado solo puede ser editado por un usuario con rol Admin.',
        isError: true,
        timestamp: Date.now(),
      });
      return;
    }

    const company = companies.find((c) => c.id === input.companyId) || companies[0];
    const nextKind: ExpenseKind = existing.expenseKind || 'gasto';
    const nextFundedLoanId =
      nextKind === 'gasto'
        ? input.fundedByLoanId !== undefined
          ? input.fundedByLoanId || undefined
          : existing.fundedByLoanId
        : undefined;
    const fundedLoan = nextFundedLoanId
      ? loansCredits.find((l) => l.id === nextFundedLoanId)
      : undefined;
    const isDirectCardCharge = nextKind === 'gasto' && !input.accountId && Boolean(fundedLoan);
    const account = isDirectCardCharge
      ? undefined
      : baseAccounts.find((a) => a.id === input.accountId) || baseAccounts[0];
    const project = input.projectId ? costCenters.find((p) => p.id === input.projectId) : undefined;
    const client = input.clientId
      ? clients.find((c) => c.id === input.clientId)
      : project?.clientId
      ? clients.find((c) => c.id === project.clientId)
      : undefined;
    const contractor = input.contractorId
      ? contractors.find((ct) => ct.id === input.contractorId)
      : undefined;

    const { subtotal, iva, total, retentionAmount } = computeExpenseNetAfterRetention(
      input.subtotal,
      input.exactTotal,
      input.taxExempt,
      input.retentionAmount !== undefined ? input.retentionAmount : existing.retentionAmount
    );
    const cleanRetentionPct =
      input.retentionPct !== undefined
        ? round2(Math.min(100, Math.max(0, Number(input.retentionPct) || 0)))
        : existing.retentionPct ?? 0;
    const nextLinkedLoanId =
      nextKind === 'abono_prestamo'
        ? input.linkedLoanId ?? existing.linkedLoanId
        : nextKind === 'prestamo' || nextKind === 'credito_bancario'
        ? existing.linkedLoanId
        : undefined;

    // If Administración edits a rejected expense, automatically re-submit it for Admin approval
    const isResubmitting = !isAdmin && existing.approvalStatus === 'rechazado';
    const now = Date.now();

    const updated: CODExpense = {
      ...existing,
      concept: input.concept.trim(),
      date: input.date,
      projectId: project?.id || '',
      projectName: project?.name || 'Operación General / Oficina',
      clientId: client?.id,
      clientName: client?.name,
      companyId: company?.id || input.companyId,
      companyName: company?.name || existing.companyName,
      accountId: isDirectCardCharge ? '' : account?.id || input.accountId,
      accountName: isDirectCardCharge
        ? `Tarjeta: ${fundedLoan!.title}${fundedLoan!.cardLast4 ? ` •••• ${fundedLoan!.cardLast4}` : ''}`
        : account?.name || existing.accountName,
      subtotal,
      iva,
      total,
      capturedVia: input.capturedVia,
      expenseKind: nextKind,
      category: input.category || undefined,
      contractorId: contractor?.id,
      contractorName: contractor?.name,
      linkedContractId:
        input.linkedContractId !== undefined
          ? input.linkedContractId || undefined
          : existing.linkedContractId,
      retentionPct: cleanRetentionPct,
      retentionAmount,
      retentionOverridden:
        input.retentionOverridden !== undefined
          ? Boolean(input.retentionOverridden)
          : existing.retentionOverridden,
      linkedLoanId: nextLinkedLoanId,
      fundedByLoanId: fundedLoan?.id,
      fundedByLoanName: fundedLoan?.title,
      invoiceFolio:
        input.invoiceFolio !== undefined
          ? input.invoiceFolio.trim() || undefined
          : existing.invoiceFolio,
      receiptUrl:
        input.receiptUrl !== undefined ? input.receiptUrl.trim() || undefined : existing.receiptUrl,
      receiptName:
        input.receiptName !== undefined
          ? input.receiptName.trim() || undefined
          : existing.receiptName,
      ...(isResubmitting
        ? {
            approvalStatus: 'pendiente' as ExpenseApprovalStatus,
            rejectionReason: undefined,
            reviewedByUserId: undefined,
            reviewedByName: undefined,
            reviewedAt: undefined,
            requestedByUserId: currentUser?.id,
            requestedByName: currentUser?.fullName || existing.requestedByName,
          }
        : {}),
    };

    setRawExpenses((prev) => {
      const next = prev.map((item) => (item.id === id ? updated : item));
      writeCacheSync(STORAGE_KEYS.expenses, next);
      return next;
    });
    persistToSupabase(dbUpsertExpense(updated), 'Error al actualizar egreso en Supabase');

    // Sync linked Préstamo / Crédito created from this Expense
    if (
      updated.linkedLoanId &&
      (updated.expenseKind === 'prestamo' || updated.expenseKind === 'credito_bancario')
    ) {
      const linkedLoan = rawLoans.find((l) => l.id === updated.linkedLoanId);
      if (linkedLoan) {
        const nextRem = round2(Math.max(0, total - linkedLoan.paidAmount));
        const syncedLoan: CDOLoanCredit = {
          ...linkedLoan,
          title: updated.concept,
          institution: input.loanInstitution?.trim() || linkedLoan.institution,
          cardLast4: input.cardLast4 !== undefined ? input.cardLast4.trim() || undefined : linkedLoan.cardLast4,
          dueDate: input.dueDate !== undefined ? input.dueDate.trim() || undefined : linkedLoan.dueDate,
          date: updated.date,
          companyId: updated.companyId,
          companyName: updated.companyName,
          clientId: updated.clientId,
          clientName: updated.clientName,
          projectId: updated.projectId,
          projectName: updated.projectName,
          accountId: updated.accountId,
          accountName: updated.accountName,
          originalAmount: total,
          remainingAmount: nextRem,
          status: isResubmitting
            ? 'pendiente_autorizacion'
            : linkedLoan.status === 'pendiente_autorizacion' || linkedLoan.status === 'rechazado'
            ? linkedLoan.status
            : nextRem <= 0
            ? 'liquidado'
            : 'activo',
        };
        setRawLoans((prev) => prev.map((l) => (l.id === syncedLoan.id ? syncedLoan : l)));
        persistToSupabase(dbUpsertLoanCredit(syncedLoan), 'Error al sincronizar préstamo en Supabase');
      }
    }

    // Sync linked Abono a Préstamo delta if already authorized & active
    const wasAuthorizedActiveAbono =
      existing.expenseKind === 'abono_prestamo' &&
      existing.approvalStatus === 'autorizado' &&
      existing.isActive !== false &&
      Boolean(existing.linkedLoanId);
    const isAuthorizedActiveAbono =
      updated.expenseKind === 'abono_prestamo' &&
      updated.approvalStatus === 'autorizado' &&
      updated.isActive !== false &&
      Boolean(updated.linkedLoanId);

    if (wasAuthorizedActiveAbono || isAuthorizedActiveAbono) {
      const loansToPersist: CDOLoanCredit[] = [];
      setRawLoans((prev) =>
        prev.map((loan) => {
          let paidDelta = 0;
          if (wasAuthorizedActiveAbono && loan.id === existing.linkedLoanId) {
            paidDelta -= existing.total;
          }
          if (isAuthorizedActiveAbono && loan.id === updated.linkedLoanId) {
            paidDelta += updated.total;
          }
          if (paidDelta === 0) return loan;
          const computedTarget = loansCredits.find((l) => l.id === loan.id);
          const totalDebt = computedTarget?.totalDebt ?? loan.originalAmount;
          const nextPaid = round2(Math.max(0, loan.paidAmount + paidDelta));
          const nextRem = round2(Math.max(0, totalDebt - nextPaid));
          const nextLoan: CDOLoanCredit = {
            ...loan,
            paidAmount: nextPaid,
            remainingAmount: nextRem,
            status:
              loan.status === 'pendiente_autorizacion' || loan.status === 'rechazado'
                ? loan.status
                : totalDebt > 0 && nextRem <= 0
                ? 'liquidado'
                : 'activo',
          };
          loansToPersist.push(nextLoan);
          return nextLoan;
        })
      );
      loansToPersist.forEach((l) =>
        persistToSupabase(dbUpsertLoanCredit(l), 'Error al recalcular abono en préstamo')
      );
    }

    if (isResubmitting) {
      const resFolio = getDisplayTrackingFolio('E', updated);
      const notif: CDONotification = {
        id: makeId('notif'),
        type:
          updated.expenseKind === 'prestamo' || updated.expenseKind === 'credito_bancario'
            ? 'solicitud_prestamo'
            : 'solicitud_egreso',
        targetRole: 'admin',
        title: `Solicitud Corregida ${resFolio} ($${total.toLocaleString('es-MX', {
          minimumFractionDigits: 2,
        })})`,
        message: `${currentUser?.fullName || 'Administración'} corrigió y reenvió la solicitud ${resFolio} de $${total.toLocaleString(
          'es-MX',
          { minimumFractionDigits: 2 }
        )} en ${updated.accountName} (${updated.companyName}) · Obra: ${updated.projectName}. Concepto: ${updated.concept}`,
        expenseId: updated.id,
        loanId: updated.linkedLoanId,
        trackingFolio: resFolio,
        amount: total,
        accountName: updated.accountName,
        companyName: updated.companyName,
        projectName: updated.projectName,
        clientName: updated.clientName,
        expenseKind: updated.expenseKind,
        createdByUserId: currentUser?.id || 'usr-contadora',
        createdByName: currentUser?.fullName || 'Administración',
        readByUserIds: [],
        actionStatus: 'pendiente',
        timestamp: now,
      };
      setNotifications((prev) => [notif, ...prev]);
      persistToSupabase(dbUpsertNotification(notif), 'Error al reenviar notificación en Supabase');

      setLastSync({
        id: makeId('sync'),
        kind: 'notificacion',
        title: `Egreso ${resFolio} corregido y reenviado al Admin`,
        detail: `Nueva solicitud enviada por $${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${
          iva === 0 ? 'Sin IVA (0%)' : 'c/IVA'
        } en ${updated.accountName}`,
        timestamp: now,
      });
    } else {
      setLastSync({
        id: makeId('sync'),
        kind: 'egreso',
        title: 'Egreso actualizado',
        detail: `-$${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${
          iva === 0 ? 'Sin IVA (0%)' : 'c/IVA'
        } ajustado en ${account?.name || ''}`,
        timestamp: now,
      });
    }
  };

  const toggleExpenseActive = (id: string) => {
    const existing = rawExpenses.find((item) => item.id === id);
    if (!existing) return;

    const isAdmin = currentUser?.role === 'admin';
    if (!isAdmin && existing.approvalStatus === 'autorizado') {
      setLastSync({
        id: makeId('sync-err'),
        kind: 'egreso',
        title: 'Acción restringida al Admin',
        detail: 'Solo el Admin puede desactivar o reactivar egresos ya autorizados.',
        isError: true,
        timestamp: Date.now(),
      });
      return;
    }

    const nextActive = existing.isActive === false;
    const updated: CODExpense = { ...existing, isActive: nextActive };
    setRawExpenses((prev) => prev.map((item) => (item.id === id ? updated : item)));
    persistToSupabase(dbUpsertExpense(updated), 'Error al cambiar estado de egreso en Supabase');

    // Bidirectional sync with Préstamos y Tarjetas
    if (existing.linkedLoanId) {
      const targetLoan = rawLoans.find((l) => l.id === existing.linkedLoanId);
      if (targetLoan) {
        if (existing.expenseKind === 'prestamo' || existing.expenseKind === 'credito_bancario') {
          const syncedLoan: CDOLoanCredit = { ...targetLoan, isActive: nextActive };
          setRawLoans((prev) => prev.map((l) => (l.id === targetLoan.id ? syncedLoan : l)));
          persistToSupabase(dbUpsertLoanCredit(syncedLoan), 'Error al sincronizar estado de préstamo');
        } else if (
          existing.expenseKind === 'abono_prestamo' &&
          existing.approvalStatus === 'autorizado'
        ) {
          const computedTarget = loansCredits.find((l) => l.id === targetLoan.id);
          const totalDebt = computedTarget?.totalDebt ?? targetLoan.originalAmount;
          const delta = nextActive ? existing.total : -existing.total;
          const nextPaid = round2(Math.max(0, targetLoan.paidAmount + delta));
          const nextRem = round2(Math.max(0, totalDebt - nextPaid));
          const syncedLoan: CDOLoanCredit = {
            ...targetLoan,
            paidAmount: nextPaid,
            remainingAmount: nextRem,
            status:
              targetLoan.status === 'pendiente_autorizacion' || targetLoan.status === 'rechazado'
                ? targetLoan.status
                : totalDebt > 0 && nextRem <= 0
                ? 'liquidado'
                : 'activo',
          };
          setRawLoans((prev) => prev.map((l) => (l.id === targetLoan.id ? syncedLoan : l)));
          persistToSupabase(dbUpsertLoanCredit(syncedLoan), 'Error al ajustar saldo del préstamo');
        }
      }
    }

    setLastSync({
      id: makeId('sync'),
      kind: 'egreso',
      title: nextActive ? `Egreso #${existing.movNumber} reactivado` : `Egreso #${existing.movNumber} desactivado`,
      detail: nextActive
        ? 'Incluido nuevamente en saldos bancarios, préstamos y resumen'
        : 'Excluido de saldos bancarios y totales sin perder historial',
      timestamp: Date.now(),
    });
  };

  const deleteExpense = (id: string) => {
    const existing = rawExpenses.find((item) => item.id === id);
    if (!existing) return;

    const isAdmin = currentUser?.role === 'admin';
    if (!isAdmin && existing.approvalStatus === 'autorizado') {
      setLastSync({
        id: makeId('sync-err'),
        kind: 'egreso',
        title: 'Acción restringida al Admin',
        detail: 'Solo el Admin puede eliminar egresos que ya fueron autorizados.',
        isError: true,
        timestamp: Date.now(),
      });
      return;
    }

    setRawExpenses((prev) => {
      const next = prev.filter((item) => item.id !== id);
      writeCacheSync(STORAGE_KEYS.expenses, next);
      return next;
    });
    persistToSupabase(dbDeleteExpense(id), 'Error al eliminar egreso en Supabase');

    // Clean up or revert linked loan
    if (existing.linkedLoanId) {
      const targetLoan = rawLoans.find((l) => l.id === existing.linkedLoanId);
      if (targetLoan) {
        if (existing.expenseKind === 'prestamo' || existing.expenseKind === 'credito_bancario') {
          setRawLoans((prev) => {
            const next = prev.filter((l) => l.id !== targetLoan.id);
            writeCacheSync(STORAGE_KEYS.loans, next);
            return next;
          });
          persistToSupabase(dbDeleteLoanCredit(targetLoan.id), 'Error al eliminar préstamo vinculado');
        } else if (
          existing.expenseKind === 'abono_prestamo' &&
          existing.approvalStatus === 'autorizado' &&
          existing.isActive !== false
        ) {
          const computedTarget = loansCredits.find((l) => l.id === targetLoan.id);
          const totalDebt = computedTarget?.totalDebt ?? targetLoan.originalAmount;
          const nextPaid = round2(Math.max(0, targetLoan.paidAmount - existing.total));
          const nextRem = round2(Math.max(0, totalDebt - nextPaid));
          const syncedLoan: CDOLoanCredit = {
            ...targetLoan,
            paidAmount: nextPaid,
            remainingAmount: nextRem,
            status:
              targetLoan.status === 'pendiente_autorizacion' || targetLoan.status === 'rechazado'
                ? targetLoan.status
                : totalDebt > 0 && nextRem <= 0
                ? 'liquidado'
                : 'activo',
          };
          setRawLoans((prev) => {
            const next = prev.map((l) => (l.id === targetLoan.id ? syncedLoan : l));
            writeCacheSync(STORAGE_KEYS.loans, next);
            return next;
          });
          persistToSupabase(dbUpsertLoanCredit(syncedLoan), 'Error al revertir abono en préstamo');
        }
      }
    }

    // Remove pending notifications referencing this deleted expense
    const orphanNotifs = notifications.filter(
      (n) => n.expenseId === id && n.actionStatus === 'pendiente'
    );
    if (orphanNotifs.length > 0) {
      const orphanIds = new Set(orphanNotifs.map((n) => n.id));
      setNotifications((prev) => {
        const next = prev.filter((n) => !orphanIds.has(n.id));
        writeCacheSync(STORAGE_KEYS.notifications, next);
        return next;
      });
      orphanNotifs.forEach((n) =>
        persistToSupabase(dbDeleteNotification(n.id), 'Error al limpiar notificación pendiente')
      );
    }

    setLastSync({
      id: makeId('sync'),
      kind: 'egreso',
      title: `Egreso #${existing.movNumber} eliminado de Supabase`,
      detail: `"${existing.concept}" borrado definitivamente y descontado de caché local`,
      timestamp: Date.now(),
    });
  };

  // LOANS & BANK CREDIT CARDS CRUD
  const addLoanCredit = (input: AddCDOLoanCreditInput): CDOLoanCredit => {
    const company = companies.find((c) => c.id === input.companyId) || companies[0];
    const account = input.accountId ? baseAccounts.find((a) => a.id === input.accountId) : undefined;
    const project = input.projectId ? costCenters.find((p) => p.id === input.projectId) : undefined;
    const client = input.clientId
      ? clients.find((c) => c.id === input.clientId)
      : project?.clientId
      ? clients.find((c) => c.id === project.clientId)
      : undefined;

    const now = Date.now();
    const isAdmin = currentUser?.role === 'admin';
    const isAutoApprovedUser = isAdmin || Boolean(currentUser?.autoApproveExpenses);
    const originalAmount = round2(Math.max(0, input.originalAmount));
    const paidAmount = round2(Math.max(0, input.paidAmount || 0));
    const remainingAmount = round2(Math.max(0, originalAmount - paidAmount));
    const shouldDepositToAccount =
      Boolean(account?.id) &&
      (input.depositToAccount !== undefined ? input.depositToAccount : input.kind === 'prestamo');
    const isUniversal = input.kind === 'credito_bancario' && Boolean(input.isUniversal);

    const record: CDOLoanCredit = {
      id: makeId('loan'),
      kind: input.kind,
      title: input.title.trim(),
      institution: input.institution.trim(),
      cardLast4: input.cardLast4?.trim() || undefined,
      date: input.date,
      dueDate: input.dueDate?.trim() || undefined,
      companyId: company?.id || input.companyId,
      companyName: isUniversal ? 'Universal (Todas las Empresas)' : company?.name || input.companyId,
      clientId: client?.id,
      clientName: client?.name,
      projectId: project?.id,
      projectName: project?.name,
      accountId: account?.id,
      accountName: account?.name,
      depositToAccount: shouldDepositToAccount,
      isUniversal,
      originalAmount,
      paidAmount,
      remainingAmount,
      status: isAutoApprovedUser
        ? originalAmount > 0 && remainingAmount <= 0
          ? 'liquidado'
          : 'activo'
        : 'pendiente_autorizacion',
      notes: input.notes?.trim() || undefined,
      requestedByUserId: currentUser?.id,
      requestedByName: currentUser?.fullName || 'Usuario',
      isActive: true,
      timestamp: now,
    };

    setRawLoans((prev) => [record, ...prev]);
    persistToSupabase(dbUpsertLoanCredit(record), 'Error al guardar préstamo en Supabase', () => {
      setRawLoans((prev) => prev.filter((l) => l.id !== record.id));
    });

    if (!isAdmin) {
      const label = input.kind === 'prestamo' ? 'Préstamo' : 'Crédito / Tarjeta Bancaria';
      const notif: CDONotification = {
        id: makeId('notif-loan'),
        type: isAutoApprovedUser ? 'egreso_autorizado' : 'solicitud_prestamo',
        targetRole: 'admin',
        title: isAutoApprovedUser
          ? `Aviso Informativo · ${label} ($${originalAmount.toLocaleString('es-MX', {
              minimumFractionDigits: 2,
            })})`
          : `Solicitud de ${label} ($${originalAmount.toLocaleString('es-MX', {
              minimumFractionDigits: 2,
            })})`,
        message: isAutoApprovedUser
          ? `${currentUser?.fullName || 'Usuario'} registró y aplicó automáticamente ${label} "${
              record.title
            }" (${record.institution}) por $${originalAmount.toLocaleString('es-MX', {
              minimumFractionDigits: 2,
            })} (Modo Solo Notificar activo).`
          : `${currentUser?.fullName || 'Administración'} registró solicitud de ${label} "${
              record.title
            }" (${record.institution}) por $${originalAmount.toLocaleString('es-MX', {
              minimumFractionDigits: 2,
            })}${record.accountName ? ` · Cuenta: ${record.accountName}` : ''}${
              record.projectName ? ` · Proyecto: ${record.projectName}` : ''
            }${record.clientName ? ` · Cliente: ${record.clientName}` : ''}.`,
        loanId: record.id,
        amount: originalAmount,
        accountName: record.accountName || record.institution,
        companyName: record.companyName,
        projectName: record.projectName,
        clientName: record.clientName,
        expenseKind: input.kind,
        createdByUserId: currentUser?.id || 'usr-contadora',
        createdByName: currentUser?.fullName || 'Administración',
        readByUserIds: isAutoApprovedUser && currentUser?.id ? [currentUser.id] : [],
        actionStatus: isAutoApprovedUser ? 'autorizado' : 'pendiente',
        timestamp: now,
      };
      setNotifications((prev) => [notif, ...prev]);
      persistToSupabase(dbUpsertNotification(notif), 'Error al guardar notificación en Supabase');
    }

    setLastSync({
      id: makeId('sync'),
      kind: 'prestamo',
      title: isAutoApprovedUser
        ? `${input.kind === 'prestamo' ? 'Préstamo' : 'Tarjeta / Crédito'} registrado`
        : 'Solicitud enviada al Admin para autorización',
      detail: `${record.title} · $${originalAmount.toLocaleString('es-MX', {
        minimumFractionDigits: 2,
      })}${
        shouldDepositToAccount && record.accountName
          ? ` · Sumado al saldo de ${record.accountName}`
          : ''
      }`,
      timestamp: now,
    });

    return record;
  };

  const updateLoanCredit = (id: string, data: Partial<Omit<CDOLoanCredit, 'id'>>) => {
    const existing = rawLoans.find((l) => l.id === id);
    if (!existing) return;

    const isAdmin = currentUser?.role === 'admin';
    if (!isAdmin && (existing.status === 'activo' || existing.status === 'liquidado')) {
      setLastSync({
        id: makeId('sync-err'),
        kind: 'prestamo',
        title: 'Acción restringida al Admin',
        detail: 'Solo el Admin puede editar préstamos o créditos ya autorizados.',
        isError: true,
        timestamp: Date.now(),
      });
      return;
    }

    const orig =
      data.originalAmount !== undefined ? round2(Math.max(0, data.originalAmount)) : existing.originalAmount;

    // Prevent manual paidAmount override if this loan already has authorized linked abono expenses in Egresos
    const hasLinkedAbonoExpenses = rawExpenses.some(
      (e) =>
        e.linkedLoanId === id &&
        e.expenseKind === 'abono_prestamo' &&
        e.approvalStatus === 'autorizado' &&
        e.isActive !== false
    );
    const computedExisting = loansCredits.find((l) => l.id === id);
    const directCharges = computedExisting?.directCardCharges ?? 0;
    const totalDebt = round2(orig + directCharges);
    const paid =
      data.paidAmount !== undefined && !hasLinkedAbonoExpenses
        ? round2(Math.max(0, data.paidAmount))
        : existing.paidAmount;
    const rem = round2(Math.max(0, totalDebt - paid));

    // If Administración edits a rejected loan, automatically re-submit it for Admin approval
    const isResubmitting = !isAdmin && existing.status === 'rechazado';
    const now = Date.now();

    // Role guard: Administración can NEVER self-approve a pending or rejected loan
    let nextStatus: CDOLoanCredit['status'];
    if (isResubmitting) {
      nextStatus = 'pendiente_autorizacion';
    } else if (existing.status === 'pendiente_autorizacion' || existing.status === 'rechazado') {
      nextStatus = isAdmin && data.status ? data.status : existing.status;
    } else {
      nextStatus = data.status || (totalDebt > 0 && rem <= 0 ? 'liquidado' : 'activo');
    }

    const nextAccountId = data.accountId !== undefined ? data.accountId || undefined : existing.accountId;
    const nextDepositToAccount =
      !nextAccountId
        ? false
        : data.depositToAccount !== undefined
        ? data.depositToAccount
        : existing.depositToAccount;

    const updated: CDOLoanCredit = {
      ...existing,
      ...data,
      accountId: nextAccountId,
      depositToAccount: nextDepositToAccount,
      originalAmount: orig,
      paidAmount: paid,
      remainingAmount: rem,
      status: nextStatus,
    };

    setRawLoans((prev) => prev.map((loan) => (loan.id === id ? updated : loan)));
    persistToSupabase(dbUpsertLoanCredit(updated), 'Error al actualizar préstamo en Supabase');

    // Sync back to linked source expense if originated from Egresos
    if (existing.sourceExpenseId) {
      const sourceExp = rawExpenses.find((e) => e.id === existing.sourceExpenseId);
      if (sourceExp) {
        const { subtotal, iva, total } = computeTaxBreakdown(0, orig, sourceExp.iva === 0);
        const syncedExp: CODExpense = {
          ...sourceExp,
          concept: updated.title,
          date: updated.date,
          companyId: updated.companyId,
          companyName: updated.companyName,
          clientId: updated.clientId,
          clientName: updated.clientName,
          projectId: updated.projectId || '',
          projectName: updated.projectName || 'Gasto General / Oficina',
          accountId: updated.accountId || sourceExp.accountId,
          accountName: updated.accountName || sourceExp.accountName,
          subtotal,
          iva,
          total,
          expenseKind: updated.kind,
          ...(isResubmitting
            ? {
                approvalStatus: 'pendiente' as ExpenseApprovalStatus,
                rejectionReason: undefined,
                reviewedByUserId: undefined,
                reviewedByName: undefined,
                reviewedAt: undefined,
              }
            : {}),
        };
        setRawExpenses((prev) => {
          const next = prev.map((e) => (e.id === syncedExp.id ? syncedExp : e));
          writeCacheSync(STORAGE_KEYS.expenses, next);
          return next;
        });
        persistToSupabase(dbUpsertExpense(syncedExp), 'Error al sincronizar egreso vinculado');
      }
    }

    if (isResubmitting) {
      const notif: CDONotification = {
        id: makeId('notif'),
        type: 'solicitud_prestamo',
        targetRole: 'admin',
        title: `Solicitud Corregida y Reenviada · ${
          updated.kind === 'prestamo' ? 'Préstamo' : 'Crédito Bancario'
        } ($${orig.toLocaleString('es-MX', { minimumFractionDigits: 2 })})`,
        message: `${currentUser?.fullName || 'Administración'} corrigió y reenvió "${updated.title}" (${updated.institution}) por $${orig.toLocaleString(
          'es-MX',
          { minimumFractionDigits: 2 }
        )} en ${updated.companyName}.`,
        expenseId: existing.sourceExpenseId,
        loanId: updated.id,
        amount: orig,
        accountName: updated.accountName || updated.institution,
        companyName: updated.companyName,
        projectName: updated.projectName,
        clientName: updated.clientName,
        expenseKind: updated.kind,
        createdByUserId: currentUser?.id || 'usr-contadora',
        createdByName: currentUser?.fullName || 'Administración',
        readByUserIds: [],
        actionStatus: 'pendiente',
        timestamp: now,
      };
      setNotifications((prev) => [notif, ...prev]);
      persistToSupabase(dbUpsertNotification(notif), 'Error al reenviar notificación en Supabase');
      setLastSync({
        id: makeId('sync'),
        kind: 'notificacion',
        title: 'Préstamo / Crédito corregido y reenviado al Admin',
        detail: `"${updated.title}" vuelve a estar pendiente de autorización`,
        timestamp: now,
      });
    }
  };

  const registerLoanPayment = (
    loanId: string,
    amount: number,
    options?: { deductFromAccountId?: string; date?: string; notes?: string; projectId?: string }
  ) => {
    const loan = loansCredits.find((l) => l.id === loanId);
    if (!loan || amount <= 0) return;

    const exactAmount = round2(amount);
    const isAdmin = currentUser?.role === 'admin';

    if (options?.deductFromAccountId) {
      addExpense({
        concept: `Abono a ${loan.kind === 'prestamo' ? 'Préstamo' : 'Tarjeta / Crédito'}: ${loan.title}`,
        date: options.date || new Date().toISOString().split('T')[0],
        projectId: options.projectId !== undefined ? options.projectId || undefined : loan.projectId || undefined,
        clientId: loan.clientId,
        companyId: loan.companyId,
        accountId: options.deductFromAccountId,
        subtotal: exactAmount,
        exactTotal: exactAmount,
        taxExempt: true,
        capturedVia: 'Manual',
        expenseKind: 'abono_prestamo',
        linkedLoanId: loan.id,
      });
      return;
    }

    if (!isAdmin) {
      setLastSync({
        id: makeId('sync-err'),
        kind: 'prestamo',
        title: 'Selecciona una cuenta (Banco o Efectivo)',
        detail:
          'Para registrar un abono como Administración debes seleccionar la cuenta de origen para enviar solicitud de autorización al Admin.',
        isError: true,
        timestamp: Date.now(),
      });
      return;
    }

    const rawTarget = rawLoans.find((l) => l.id === loanId);
    if (!rawTarget) return;
    const totalDebt = loan.totalDebt ?? rawTarget.originalAmount;
    const nextPaid = round2(rawTarget.paidAmount + exactAmount);
    const nextRem = round2(Math.max(0, totalDebt - nextPaid));
    const updatedLoan: CDOLoanCredit = {
      ...rawTarget,
      paidAmount: nextPaid,
      remainingAmount: nextRem,
      status: totalDebt > 0 && nextRem <= 0 ? 'liquidado' : 'activo',
      notes: options?.notes ? `${rawTarget.notes ? rawTarget.notes + ' · ' : ''}${options.notes}` : rawTarget.notes,
    };
    setRawLoans((prev) => prev.map((l) => (l.id === loanId ? updatedLoan : l)));
    persistToSupabase(dbUpsertLoanCredit(updatedLoan), 'Error al registrar abono en Supabase');
    setLastSync({
      id: makeId('sync'),
      kind: 'prestamo',
      title: 'Abono registrado sin cargo a cuenta',
      detail: `$${exactAmount.toLocaleString('es-MX', { minimumFractionDigits: 2 })} aplicado a "${rawTarget.title}"`,
      timestamp: Date.now(),
    });
  };

  const approveLoanDirect = (loanId: string) => {
    if (currentUser?.role !== 'admin') return;
    const loan = loansCredits.find((l) => l.id === loanId);
    if (!loan || loan.status === 'activo' || loan.status === 'liquidado') return;
    if (loan.sourceExpenseId) {
      approveExpense(loan.sourceExpenseId);
      return;
    }
    const now = Date.now();
    updateLoanCredit(loanId, {
      status: loan.remainingAmount <= 0 ? 'liquidado' : 'activo',
    });

    const updatedNotifs: CDONotification[] = [];
    const nextList = notifications.map((n) => {
      if (n.loanId === loanId && n.actionStatus === 'pendiente') {
        const nextN: CDONotification = {
          ...n,
          type: 'egreso_autorizado',
          title: `${loan.kind === 'prestamo' ? 'Préstamo' : 'Crédito / Tarjeta'} Autorizado`,
          message: `${n.createdByName} solicitó · Autorizado por ${currentUser.fullName}: "${loan.title}" por $${loan.originalAmount.toLocaleString(
            'es-MX',
            { minimumFractionDigits: 2 }
          )}.`,
          actionStatus: 'autorizado',
          readByUserIds: [currentUser.id],
          timestamp: now,
        };
        updatedNotifs.push(nextN);
        return nextN;
      }
      return n;
    });
    if (updatedNotifs.length > 0) {
      setNotifications(nextList);
      updatedNotifs.forEach((n) =>
        persistToSupabase(dbUpsertNotification(n), 'Error al actualizar notificación en Supabase')
      );
    } else {
      const replyNotif: CDONotification = {
        id: `notif-loan-ok-${now}`,
        type: 'egreso_autorizado',
        targetRole: 'administracion',
        title: `${loan.kind === 'prestamo' ? 'Préstamo' : 'Crédito Bancario'} Autorizado`,
        message: `${currentUser.fullName} autorizó "${loan.title}" por $${loan.originalAmount.toLocaleString(
          'es-MX',
          { minimumFractionDigits: 2 }
        )}.`,
        loanId: loan.id,
        amount: loan.originalAmount,
        accountName: loan.accountName || loan.institution,
        companyName: loan.companyName,
        projectName: loan.projectName,
        clientName: loan.clientName,
        expenseKind: loan.kind,
        createdByUserId: loan.requestedByUserId || currentUser.id,
        createdByName: loan.requestedByName || currentUser.fullName,
        readByUserIds: [currentUser.id],
        actionStatus: 'autorizado',
        timestamp: now,
      };
      setNotifications([replyNotif, ...nextList]);
      persistToSupabase(dbUpsertNotification(replyNotif), 'Error al enviar notificación en Supabase');
    }
  };

  const rejectLoanDirect = (loanId: string, reason?: string) => {
    if (currentUser?.role !== 'admin') return;
    const loan = loansCredits.find((l) => l.id === loanId);
    if (!loan || loan.status === 'rechazado') return;
    if (loan.sourceExpenseId) {
      rejectExpense(loan.sourceExpenseId, reason);
      return;
    }
    const now = Date.now();
    const cleanReason = reason?.trim() || 'Solicitud rechazada por Admin';
    updateLoanCredit(loanId, { status: 'rechazado' });

    const updatedNotifs: CDONotification[] = [];
    const nextList = notifications.map((n) => {
      if (n.loanId === loanId && n.actionStatus === 'pendiente') {
        const nextN: CDONotification = {
          ...n,
          type: 'egreso_rechazado',
          title: `${loan.kind === 'prestamo' ? 'Préstamo' : 'Crédito / Tarjeta'} Rechazado`,
          message: `${n.createdByName} solicitó · Rechazado por ${currentUser.fullName}: "${loan.title}". Motivo: ${cleanReason}`,
          actionStatus: 'rechazado',
          rejectionReason: cleanReason,
          readByUserIds: [currentUser.id],
          timestamp: now,
        };
        updatedNotifs.push(nextN);
        return nextN;
      }
      return n;
    });
    if (updatedNotifs.length > 0) {
      setNotifications(nextList);
      updatedNotifs.forEach((n) =>
        persistToSupabase(dbUpsertNotification(n), 'Error al actualizar notificación en Supabase')
      );
    } else {
      const replyNotif: CDONotification = {
        id: `notif-loan-rej-${now}`,
        type: 'egreso_rechazado',
        targetRole: 'administracion',
        title: `${loan.kind === 'prestamo' ? 'Préstamo' : 'Crédito Bancario'} Rechazado`,
        message: `${currentUser.fullName} rechazó "${loan.title}". Motivo: ${cleanReason}`,
        loanId: loan.id,
        amount: loan.originalAmount,
        accountName: loan.accountName || loan.institution,
        companyName: loan.companyName,
        projectName: loan.projectName,
        clientName: loan.clientName,
        expenseKind: loan.kind,
        createdByUserId: loan.requestedByUserId || currentUser.id,
        createdByName: loan.requestedByName || currentUser.fullName,
        readByUserIds: [currentUser.id],
        actionStatus: 'rechazado',
        rejectionReason: cleanReason,
        timestamp: now,
      };
      setNotifications([replyNotif, ...nextList]);
      persistToSupabase(dbUpsertNotification(replyNotif), 'Error al enviar notificación en Supabase');
    }
  };

  const toggleLoanCreditActive = (id: string) => {
    const existing = rawLoans.find((l) => l.id === id);
    if (!existing) return;

    const isAdmin = currentUser?.role === 'admin';
    if (!isAdmin && (existing.status === 'activo' || existing.status === 'liquidado')) {
      setLastSync({
        id: makeId('sync-err'),
        kind: 'prestamo',
        title: 'Acción restringida al Admin',
        detail: 'Solo el Admin puede desactivar o reactivar préstamos autorizados.',
        isError: true,
        timestamp: Date.now(),
      });
      return;
    }

    const nextActive = existing.isActive === false;
    const updated: CDOLoanCredit = { ...existing, isActive: nextActive };
    setRawLoans((prev) => prev.map((l) => (l.id === id ? updated : l)));
    persistToSupabase(dbUpsertLoanCredit(updated), 'Error al cambiar estado de préstamo en Supabase');

    if (existing.sourceExpenseId) {
      const sourceExp = rawExpenses.find((e) => e.id === existing.sourceExpenseId);
      if (sourceExp) {
        const syncedExp: CODExpense = { ...sourceExp, isActive: nextActive };
        setRawExpenses((prev) => prev.map((e) => (e.id === sourceExp.id ? syncedExp : e)));
        persistToSupabase(dbUpsertExpense(syncedExp), 'Error al sincronizar egreso vinculado');
      }
    }
  };

  const deleteLoanCredit = (id: string) => {
    const existing = rawLoans.find((l) => l.id === id);
    if (!existing) return;

    const isAdmin = currentUser?.role === 'admin';
    if (!isAdmin && (existing.status === 'activo' || existing.status === 'liquidado')) {
      setLastSync({
        id: makeId('sync-err'),
        kind: 'prestamo',
        title: 'Acción restringida al Admin',
        detail: 'Solo el Admin puede eliminar préstamos o créditos ya autorizados.',
        isError: true,
        timestamp: Date.now(),
      });
      return;
    }

    setRawLoans((prev) => {
      const next = prev.filter((l) => l.id !== id);
      writeCacheSync(STORAGE_KEYS.loans, next);
      return next;
    });
    persistToSupabase(dbDeleteLoanCredit(id), 'Error al eliminar préstamo en Supabase');

    if (existing.sourceExpenseId) {
      setRawExpenses((prev) => {
        const next = prev.filter((e) => e.id !== existing.sourceExpenseId);
        writeCacheSync(STORAGE_KEYS.expenses, next);
        return next;
      });
      persistToSupabase(
        dbDeleteExpense(existing.sourceExpenseId),
        'Error al eliminar egreso vinculado en Supabase'
      );
    }

    const orphanNotifs = notifications.filter(
      (n) => n.loanId === id && n.actionStatus === 'pendiente'
    );
    if (orphanNotifs.length > 0) {
      const orphanIds = new Set(orphanNotifs.map((n) => n.id));
      setNotifications((prev) => {
        const next = prev.filter((n) => !orphanIds.has(n.id));
        writeCacheSync(STORAGE_KEYS.notifications, next);
        return next;
      });
      orphanNotifs.forEach((n) =>
        persistToSupabase(dbDeleteNotification(n.id), 'Error al limpiar notificación pendiente')
      );
    }

    setLastSync({
      id: makeId('sync'),
      kind: 'prestamo',
      title: 'Préstamo / Crédito eliminado de Supabase',
      detail: `"${existing.title}" borrado definitivamente y descontado de caché local`,
      timestamp: Date.now(),
    });
  };

  const markNotificationRead = (id: string) => {
    if (!currentUser) return;
    const target = notifications.find((n) => n.id === id);
    if (!target || target.readByUserIds.includes(currentUser.id)) return;
    const updated: CDONotification = {
      ...target,
      readByUserIds: [...target.readByUserIds, currentUser.id],
    };
    setNotifications((prev) => prev.map((n) => (n.id === id ? updated : n)));
    persistToSupabase(dbUpsertNotification(updated), 'Error al marcar notificación en Supabase');
  };

  const markAllNotificationsRead = () => {
    if (!currentUser) return;
    const changed: CDONotification[] = [];
    const nextList = notifications.map((n) => {
      if (n.targetRole !== currentUser.role || n.readByUserIds.includes(currentUser.id)) return n;
      const updated: CDONotification = {
        ...n,
        readByUserIds: [...n.readByUserIds, currentUser.id],
      };
      changed.push(updated);
      return updated;
    });
    if (changed.length === 0) return;
    setNotifications(nextList);
    changed.forEach((n) =>
      persistToSupabase(dbUpsertNotification(n), 'Error al marcar notificaciones en Supabase')
    );
  };

  const deleteNotification = (id: string) => {
    const target = notifications.find((n) => n.id === id);
    if (!target) return;
    if (target.actionStatus === 'pendiente') {
      setLastSync({
        id: makeId('sync-err'),
        kind: 'notificacion',
        title: 'No se puede eliminar una solicitud pendiente',
        detail: 'Las solicitudes pendientes deben ser autorizadas o rechazadas por el Admin primero.',
        isError: true,
        timestamp: Date.now(),
      });
      return;
    }
    if (currentUser?.role !== 'admin' && target.targetRole !== currentUser?.role) {
      setLastSync({
        id: makeId('sync-err'),
        kind: 'notificacion',
        title: 'Acción restringida',
        detail: 'Solo puedes eliminar notificaciones resueltas dirigidas a tu bandeja.',
        isError: true,
        timestamp: Date.now(),
      });
      return;
    }
    setNotifications((prev) => {
      const next = prev.filter((n) => n.id !== id);
      writeCacheSync(STORAGE_KEYS.notifications, next);
      return next;
    });
    persistToSupabase(dbDeleteNotification(id), 'Error al eliminar notificación en Supabase');
  };

  // COMPANIES (EMPRESAS) CRUD
  const addCompany = (name: string, shortName?: string, rfc?: string, logoUrl?: string): CODCompany => {
    const trimmed = name.trim();
    const newCo: CODCompany = {
      id: makeId('sa'),
      name: trimmed,
      shortName: (shortName || trimmed).trim(),
      rfc: rfc?.trim() || undefined,
      logoUrl: logoUrl?.trim() || undefined,
      isActive: true,
    };
    setCompanies((prev) => [...prev, newCo]);
    persistToSupabase(dbUpsertCompany(newCo), 'Error al guardar Empresa en Supabase', () => {
      setCompanies((prev) => prev.filter((c) => c.id !== newCo.id));
    });
    setLastSync({
      id: makeId('sync'),
      kind: 'catalogo',
      title: `Empresa "${newCo.name}" agregada`,
      detail: 'Columna añadida automáticamente al Resumen Consolidado',
      timestamp: Date.now(),
    });
    return newCo;
  };

  const updateCompany = (id: string, data: Partial<Omit<CODCompany, 'id'>>) => {
    const existing = companies.find((c) => c.id === id);
    if (!existing) return;
    const updated: CODCompany = { ...existing, ...data };
    setCompanies((prev) => prev.map((c) => (c.id === id ? updated : c)));
    persistToSupabase(dbUpsertCompany(updated), 'Error al actualizar Empresa en Supabase');
    if (data.name && data.name.trim() && data.name.trim() !== existing.name) {
      persistToSupabase(
        dbPropagateCompanyName(id, data.name.trim()),
        'Error al propagar nombre de Empresa en Supabase'
      );
    }
  };

  const toggleCompanyActive = (id: string) => {
    const existing = companies.find((c) => c.id === id);
    if (!existing) return;
    const updated: CODCompany = { ...existing, isActive: existing.isActive === false };
    setCompanies((prev) => prev.map((c) => (c.id === id ? updated : c)));
    persistToSupabase(dbUpsertCompany(updated), 'Error al cambiar estado de Empresa en Supabase');
  };

  const deleteCompany = (id: string): boolean => {
    if (currentUser?.role !== 'admin') {
      setLastSync({
        id: makeId('sync-err'),
        kind: 'catalogo',
        title: 'Acción restringida al Admin',
        detail: 'Solo un usuario Admin puede eliminar Empresas.',
        isError: true,
        timestamp: Date.now(),
      });
      return false;
    }
    const existing = companies.find((c) => c.id === id);
    setCompanies((prev) => {
      const next = prev.filter((c) => c.id !== id);
      writeCacheSync(STORAGE_KEYS.companies, next);
      return next;
    });
    persistToSupabase(dbDeleteCompany(id), 'Error al eliminar Empresa en Supabase');
    if (selectedCompanyFilter === id) setSelectedCompanyFilter('ALL');
    if (existing) {
      setLastSync({
        id: makeId('sync'),
        kind: 'catalogo',
        title: `Empresa "${existing.name}" eliminada de Supabase`,
        detail: 'Borrado sincronizado con la base de datos y caché local',
        timestamp: Date.now(),
      });
    }
    return true;
  };

  // CLIENTS CRUD
  const addClient = (
    name: string,
    rfc?: string,
    contact?: string,
    companyId?: string
  ): CODClient => {
    const resolvedCompanyId =
      companyId?.trim() ||
      (selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : undefined);
    const newClient: CODClient = {
      id: makeId('cli'),
      name: name.trim(),
      companyId: resolvedCompanyId,
      rfc: rfc?.trim() || undefined,
      contact: contact?.trim() || undefined,
      isActive: true,
    };
    setClients((prev) => [...prev, newClient]);
    persistToSupabase(dbUpsertClient(newClient), 'Error al guardar cliente en Supabase', () => {
      setClients((prev) => prev.filter((c) => c.id !== newClient.id));
    });
    setLastSync({
      id: makeId('sync'),
      kind: 'catalogo',
      title: `Cliente "${newClient.name}" agregado`,
      detail: resolvedCompanyId
        ? `Asignado a ${companies.find((c) => c.id === resolvedCompanyId)?.name || 'la Empresa activa'}`
        : 'Disponible en Proyectos, Ingresos y Catálogos',
      timestamp: Date.now(),
    });
    return newClient;
  };

  const updateClient = (id: string, data: Partial<Omit<CODClient, 'id'>>) => {
    const existing = clients.find((c) => c.id === id);
    if (!existing) return;
    const updated: CODClient = { ...existing, ...data };
    setClients((prev) => prev.map((c) => (c.id === id ? updated : c)));
    persistToSupabase(dbUpsertClient(updated), 'Error al actualizar cliente en Supabase');
    if (data.name && data.name.trim() && data.name.trim() !== existing.name) {
      persistToSupabase(
        dbPropagateClientName(id, data.name.trim()),
        'Error al propagar nombre de cliente en Supabase'
      );
    }
  };

  const toggleClientActive = (id: string) => {
    const existing = clients.find((c) => c.id === id);
    if (!existing) return;
    const updated: CODClient = { ...existing, isActive: existing.isActive === false };
    setClients((prev) => prev.map((c) => (c.id === id ? updated : c)));
    persistToSupabase(dbUpsertClient(updated), 'Error al cambiar estado de cliente en Supabase');
  };

  const deleteClient = (id: string) => {
    const existing = clients.find((c) => c.id === id);
    setClients((prev) => {
      const next = prev.filter((c) => c.id !== id);
      writeCacheSync(STORAGE_KEYS.clients, next);
      return next;
    });
    persistToSupabase(dbDeleteClient(id), 'Error al eliminar cliente en Supabase');
    if (existing) {
      setLastSync({
        id: makeId('sync'),
        kind: 'catalogo',
        title: `Cliente "${existing.name}" eliminado de Supabase`,
        detail: 'Borrado sincronizado con la base de datos y caché local',
        timestamp: Date.now(),
      });
    }
  };

  // COST CENTERS (PROJECTS / OBRAS) CRUD
  const addCostCenter = (
    name: string,
    companyId?: string,
    clientId?: string,
    contractValue?: number,
    estimatedCostBudget?: number,
    categoryBudgets?: Partial<Record<ExpenseCategory, number>>,
    feeConfig?: { forecastFeeAmount?: number; forecastFeePct?: number }
  ): CODCostCenter => {
    const cli = clientId ? clients.find((c) => c.id === clientId) : undefined;
    const cleanCompanyId = companyId?.trim() || undefined;
    const safeContractVal =
      contractValue !== undefined && Number.isFinite(contractValue)
        ? round2(Math.max(0, contractValue))
        : 0;
    const cleanCatBudgets = sanitizeCategoryBudgets(categoryBudgets);
    const catSum = round2(Object.values(cleanCatBudgets).reduce((s, v) => s + (v || 0), 0));
    const safeCostBudget =
      estimatedCostBudget !== undefined && Number.isFinite(estimatedCostBudget) && estimatedCostBudget > 0
        ? round2(Math.max(0, estimatedCostBudget))
        : catSum;
    const safeFeeAmt =
      feeConfig?.forecastFeeAmount !== undefined && Number.isFinite(feeConfig.forecastFeeAmount)
        ? round2(Math.max(0, feeConfig.forecastFeeAmount))
        : 0;
    const safeFeePct =
      feeConfig?.forecastFeePct !== undefined && Number.isFinite(feeConfig.forecastFeePct)
        ? round2(Math.max(0, feeConfig.forecastFeePct))
        : 0;
    const newObra: CODCostCenter = {
      id: makeId('obra'),
      name: name.trim(),
      companyId: cleanCompanyId,
      clientId: cli?.id,
      clientName: cli?.name,
      contractValue: safeContractVal,
      estimatedCostBudget: safeCostBudget,
      categoryBudgets: cleanCatBudgets,
      forecastFeeAmount: safeFeeAmt,
      forecastFeePct: safeFeePct,
      feeWithdrawnAmount: 0,
      isActive: true,
    };
    setRawCostCenters((prev) => {
      const next = [...prev, newObra];
      writeCacheSync(STORAGE_KEYS.costCenters, next);
      return next;
    });
    persistToSupabase(dbUpsertProject(newObra), 'Error al guardar proyecto en Supabase', () => {
      setRawCostCenters((prev) => {
        const next = prev.filter((o) => o.id !== newObra.id);
        writeCacheSync(STORAGE_KEYS.costCenters, next);
        return next;
      });
    });
    setLastSync({
      id: makeId('sync'),
      kind: 'catalogo',
      title: `Proyecto "${newObra.name}" creado`,
      detail: cli ? `Ligado al cliente ${cli.name}` : 'Disponible en Ingresos y Egresos (Multi-empresa)',
      timestamp: Date.now(),
    });
    return newObra;
  };

  const updateCostCenter = (id: string, data: Partial<Omit<CODCostCenter, 'id'>>) => {
    const existing = rawCostCenters.find((o) => o.id === id);
    if (!existing) return;
    const cli =
      data.clientId !== undefined
        ? clients.find((c) => c.id === data.clientId)
        : undefined;
    const nextCategoryBudgets =
      data.categoryBudgets !== undefined
        ? sanitizeCategoryBudgets(data.categoryBudgets)
        : existing.categoryBudgets || {};
    const updated: CODCostCenter = {
      ...existing,
      ...data,
      companyId:
        data.companyId !== undefined ? data.companyId?.trim() || undefined : existing.companyId,
      clientName: data.clientId !== undefined ? cli?.name : existing.clientName,
      contractValue:
        data.contractValue !== undefined
          ? round2(Math.max(0, data.contractValue))
          : existing.contractValue,
      estimatedCostBudget:
        data.estimatedCostBudget !== undefined
          ? round2(Math.max(0, data.estimatedCostBudget))
          : existing.estimatedCostBudget,
      forecastFeeAmount:
        data.forecastFeeAmount !== undefined
          ? round2(Math.max(0, data.forecastFeeAmount))
          : existing.forecastFeeAmount,
      forecastFeePct:
        data.forecastFeePct !== undefined
          ? round2(Math.max(0, data.forecastFeePct))
          : existing.forecastFeePct,
      feeWithdrawnAmount:
        data.feeWithdrawnAmount !== undefined
          ? round2(Math.max(0, data.feeWithdrawnAmount))
          : existing.feeWithdrawnAmount,
      categoryBudgets: nextCategoryBudgets,
    };
    setRawCostCenters((prev) => {
      const next = prev.map((o) => (o.id === id ? updated : o));
      writeCacheSync(STORAGE_KEYS.costCenters, next);
      return next;
    });
    persistToSupabase(dbUpsertProject(updated), 'Error al actualizar proyecto en Supabase');
    if (data.name && data.name.trim() && data.name.trim() !== existing.name) {
      persistToSupabase(
        dbPropagateProjectName(id, data.name.trim()),
        'Error al propagar nombre de proyecto en Supabase'
      );
    }
  };

  const toggleCostCenterActive = (id: string) => {
    const existing = rawCostCenters.find((o) => o.id === id);
    if (!existing) return;
    const updated: CODCostCenter = { ...existing, isActive: existing.isActive === false };
    setRawCostCenters((prev) => {
      const next = prev.map((o) => (o.id === id ? updated : o));
      writeCacheSync(STORAGE_KEYS.costCenters, next);
      return next;
    });
    persistToSupabase(dbUpsertProject(updated), 'Error al cambiar estado de proyecto en Supabase');
  };

  const deleteCostCenter = (id: string) => {
    const existing = rawCostCenters.find((o) => o.id === id);
    setRawCostCenters((prev) => {
      const next = prev.filter((o) => o.id !== id);
      writeCacheSync(STORAGE_KEYS.costCenters, next);
      return next;
    });
    // Mirror Supabase ON DELETE CASCADE locally
    setRawProjectContracts((prev) => {
      const next = prev.filter((pc) => pc.projectId !== id);
      writeCacheSync(STORAGE_KEYS.projectContracts, next);
      return next;
    });
    setRawProjectAdjustments((prev) => {
      const next = prev.filter((a) => a.projectId !== id);
      writeCacheSync(STORAGE_KEYS.projectAdjustments, next);
      return next;
    });
    setRawContractAdjustments((prev) => {
      const next = prev.filter((a) => a.projectId !== id);
      writeCacheSync(STORAGE_KEYS.contractAdjustments, next);
      return next;
    });
    persistToSupabase(dbDeleteProject(id), 'Error al eliminar proyecto en Supabase');
    if (existing) {
      setLastSync({
        id: makeId('sync'),
        kind: 'catalogo',
        title: `Proyecto "${existing.name}" eliminado de Supabase`,
        detail: 'Borrado sincronizado con la base de datos y caché local',
        timestamp: Date.now(),
      });
    }
  };

  // PROJECT ADJUSTMENTS (ADICIONALES / DEDUCTIVAS DE OBRA) CRUD
  const addProjectAdjustment = (input: AddCODProjectAdjustmentInput): CODProjectAdjustment => {
    const proj = costCenters.find((p) => p.id === input.projectId);
    const now = Date.now();
    const record: CODProjectAdjustment = {
      id: makeId('padj'),
      projectId: input.projectId,
      projectName: proj?.name,
      scope: input.scope,
      category: input.scope === 'costo_obra' ? input.category || undefined : undefined,
      kind: input.kind,
      date: input.date,
      concept: input.concept.trim(),
      amount: round2(Math.max(0, input.amount)),
      notes: input.notes?.trim() || undefined,
      isActive: true,
      timestamp: now,
    };
    setRawProjectAdjustments((prev) => {
      const next = [record, ...prev];
      writeCacheSync(STORAGE_KEYS.projectAdjustments, next);
      return next;
    });
    persistToSupabase(
      dbUpsertProjectAdjustment(record),
      'Error al guardar adicional/deductiva de obra en Supabase',
      () => {
        setRawProjectAdjustments((prev) => {
          const next = prev.filter((a) => a.id !== record.id);
          writeCacheSync(STORAGE_KEYS.projectAdjustments, next);
          return next;
        });
      }
    );
    setLastSync({
      id: makeId('sync'),
      kind: 'catalogo',
      title: `${record.kind === 'adicional' ? 'Adicional (+)' : 'Deductiva (-)'} registrado en ${proj?.name || 'obra'}`,
      detail: `${record.concept} · ${record.kind === 'adicional' ? '+' : '-'}$${record.amount.toLocaleString('es-MX', {
        minimumFractionDigits: 2,
      })}`,
      timestamp: now,
    });
    return record;
  };

  const updateProjectAdjustment = (id: string, data: Partial<Omit<CODProjectAdjustment, 'id'>>) => {
    const existing = rawProjectAdjustments.find((a) => a.id === id);
    if (!existing) return;
    const nextScope = data.scope ?? existing.scope;
    const updated: CODProjectAdjustment = {
      ...existing,
      ...data,
      scope: nextScope,
      category:
        nextScope === 'costo_obra'
          ? data.category !== undefined
            ? data.category || undefined
            : existing.category
          : undefined,
      concept: data.concept !== undefined ? data.concept.trim() : existing.concept,
      amount:
        data.amount !== undefined ? round2(Math.max(0, data.amount)) : existing.amount,
      notes: data.notes !== undefined ? data.notes.trim() || undefined : existing.notes,
    };
    setRawProjectAdjustments((prev) => {
      const next = prev.map((a) => (a.id === id ? updated : a));
      writeCacheSync(STORAGE_KEYS.projectAdjustments, next);
      return next;
    });
    persistToSupabase(
      dbUpsertProjectAdjustment(updated),
      'Error al actualizar adicional/deductiva de obra en Supabase'
    );
  };

  const toggleProjectAdjustmentActive = (id: string) => {
    const existing = rawProjectAdjustments.find((a) => a.id === id);
    if (!existing) return;
    const updated: CODProjectAdjustment = { ...existing, isActive: existing.isActive === false };
    setRawProjectAdjustments((prev) => {
      const next = prev.map((a) => (a.id === id ? updated : a));
      writeCacheSync(STORAGE_KEYS.projectAdjustments, next);
      return next;
    });
    persistToSupabase(
      dbUpsertProjectAdjustment(updated),
      'Error al cambiar estado del ajuste de obra en Supabase'
    );
  };

  const deleteProjectAdjustment = (id: string) => {
    const existing = rawProjectAdjustments.find((a) => a.id === id);
    setRawProjectAdjustments((prev) => {
      const next = prev.filter((a) => a.id !== id);
      writeCacheSync(STORAGE_KEYS.projectAdjustments, next);
      return next;
    });
    persistToSupabase(
      dbDeleteProjectAdjustment(id),
      'Error al eliminar adicional/deductiva de obra en Supabase'
    );
    if (existing) {
      setLastSync({
        id: makeId('sync'),
        kind: 'catalogo',
        title: 'Ajuste de presupuesto eliminado',
        detail: `"${existing.concept}" borrado de Supabase`,
        timestamp: Date.now(),
      });
    }
  };

  // ACCOUNTS (BANKS & CASH) CRUD
  const addAccount = (input: AddCODAccountInput): CODAccount => {
    const isAdmin = currentUser?.role === 'admin';
    const safeInitialBalance = isAdmin ? round2(Math.max(0, input.initialBalance)) : 0;
    const newAcc: CODAccount = {
      id: makeId('acc'),
      name: input.name.trim(),
      accountNumber: input.accountNumber?.trim() || undefined,
      type: input.type,
      companyId: input.companyId,
      initialBalance: safeInitialBalance,
      isActive: true,
    };
    setBaseAccounts((prev) => [...prev, newAcc]);
    persistToSupabase(dbUpsertAccount(newAcc), 'Error al guardar cuenta bancaria en Supabase', () => {
      setBaseAccounts((prev) => prev.filter((a) => a.id !== newAcc.id));
    });
    const companyName = companies.find((c) => c.id === input.companyId)?.name || input.companyId;
    setLastSync({
      id: makeId('sync'),
      kind: 'cuenta',
      title: `Cuenta "${newAcc.name}" agregada`,
      detail: `Asociada a ${companyName} · Saldo Inicial $${newAcc.initialBalance.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`,
      timestamp: Date.now(),
    });
    return newAcc;
  };

  const updateAccount = (id: string, data: Partial<Omit<CODAccount, 'id'>>) => {
    const existing = baseAccounts.find((acc) => acc.id === id);
    if (!existing) return;
    const isAdmin = currentUser?.role === 'admin';
    const nextInitial =
      data.initialBalance !== undefined
        ? round2(Math.max(0, data.initialBalance))
        : existing.initialBalance;

    if (!isAdmin && nextInitial !== existing.initialBalance) {
      setLastSync({
        id: makeId('sync-err'),
        kind: 'cuenta',
        title: 'Saldo inicial restringido al Admin',
        detail: 'Solo un usuario Admin puede modificar el saldo inicial de una cuenta bancaria.',
        isError: true,
        timestamp: Date.now(),
      });
      return;
    }

    const updated: CODAccount = {
      ...existing,
      ...data,
      initialBalance: nextInitial,
    };
    setBaseAccounts((prev) => prev.map((acc) => (acc.id === id ? updated : acc)));
    persistToSupabase(dbUpsertAccount(updated), 'Error al actualizar cuenta bancaria en Supabase');
    if (data.name && data.name.trim() && data.name.trim() !== existing.name) {
      persistToSupabase(
        dbPropagateAccountName(id, data.name.trim()),
        'Error al propagar nombre de cuenta en Supabase'
      );
    }
  };

  const updateAccountInitialBalance = (accountId: string, newInitialBalance: number) => {
    updateAccount(accountId, { initialBalance: newInitialBalance });
  };

  const toggleAccountActive = (id: string) => {
    const existing = baseAccounts.find((acc) => acc.id === id);
    if (!existing) return;
    const updated: CODAccount = { ...existing, isActive: existing.isActive === false };
    setBaseAccounts((prev) => prev.map((acc) => (acc.id === id ? updated : acc)));
    persistToSupabase(dbUpsertAccount(updated), 'Error al cambiar estado de cuenta en Supabase');
  };

  const deleteAccount = (id: string): boolean => {
    if (currentUser?.role !== 'admin') {
      setLastSync({
        id: makeId('sync-err'),
        kind: 'cuenta',
        title: 'Acción restringida al Admin',
        detail: 'Solo un usuario Admin puede eliminar cuentas bancarias o de efectivo.',
        isError: true,
        timestamp: Date.now(),
      });
      return false;
    }
    const existing = baseAccounts.find((a) => a.id === id);
    setBaseAccounts((prev) => {
      const next = prev.filter((a) => a.id !== id);
      writeCacheSync(STORAGE_KEYS.accounts, next);
      return next;
    });
    persistToSupabase(dbDeleteAccount(id), 'Error al eliminar cuenta bancaria en Supabase');
    if (existing) {
      setLastSync({
        id: makeId('sync'),
        kind: 'cuenta',
        title: `Cuenta "${existing.name}" eliminada de Supabase`,
        detail: 'Borrado sincronizado con la base de datos y caché local',
        timestamp: Date.now(),
      });
    }
    return true;
  };

  // BANK TRANSFERS & INTER-UNIT LOANS (TRASPASOS Y CRUCES ENTRE UNIDADES DE NEGOCIO) CRUD
  const addBankTransfer = (input: AddCODBankTransferInput): CODBankTransfer | null => {
    const fromAcc = baseAccounts.find((a) => a.id === input.fromAccountId);
    const toAcc = baseAccounts.find((a) => a.id === input.toAccountId);
    const amount = round2(Math.max(0, input.amount));
    if (!fromAcc || !toAcc || fromAcc.id === toAcc.id || amount <= 0) return null;

    const fromCo = companies.find((c) => c.id === fromAcc.companyId);
    const toCo = companies.find((c) => c.id === toAcc.companyId);
    const fromCoName = fromCo?.name || fromAcc.companyId;
    const toCoName = toCo?.name || toAcc.companyId;
    const transferKind: BankTransferKind = input.transferKind || 'traspaso';
    const defaultConcept =
      transferKind === 'prestamo_interunidad'
        ? `Préstamo entre Empresas: ${fromCoName} → ${toCoName}`
        : transferKind === 'devolucion_interunidad'
        ? `Devolución entre Empresas: ${fromCoName} → ${toCoName}`
        : `Traspaso ${fromAcc.name} → ${toAcc.name}`;
    const now = Date.now();
    const record: CODBankTransfer = {
      id: makeId('trf'),
      date: input.date,
      fromAccountId: fromAcc.id,
      fromAccountName: fromAcc.name,
      fromCompanyId: fromAcc.companyId,
      fromCompanyName: fromCoName,
      toAccountId: toAcc.id,
      toAccountName: toAcc.name,
      toCompanyId: toAcc.companyId,
      toCompanyName: toCoName,
      amount,
      transferKind,
      linkedTransferId: input.linkedTransferId || undefined,
      concept: input.concept.trim() || defaultConcept,
      reference: input.reference?.trim() || undefined,
      createdByUserId: currentUser?.id,
      createdByName: currentUser?.fullName || 'Usuario',
      isActive: true,
      timestamp: now,
    };

    setRawBankTransfers((prev) => {
      const next = [record, ...prev];
      writeCacheSync(STORAGE_KEYS.bankTransfers, next);
      return next;
    });
    persistToSupabase(
      dbUpsertBankTransfer(record),
      'Error al guardar movimiento en Supabase',
      () => {
        setRawBankTransfers((prev) => {
          const next = prev.filter((t) => t.id !== record.id);
          writeCacheSync(STORAGE_KEYS.bankTransfers, next);
          return next;
        });
      }
    );
    const syncTitle =
      transferKind === 'prestamo_interunidad'
        ? 'Préstamo entre Empresas registrado'
        : transferKind === 'devolucion_interunidad'
        ? 'Devolución entre Empresas registrada'
        : 'Traspaso entre cuentas registrado';
    setLastSync({
      id: makeId('sync'),
      kind: 'cuenta',
      title: syncTitle,
      detail: `$${amount.toLocaleString('es-MX', { minimumFractionDigits: 2 })} de ${fromAcc.name} (${fromCoName}) → ${toAcc.name} (${toCoName})`,
      timestamp: now,
    });
    return record;
  };

  const toggleBankTransferActive = (id: string) => {
    const existing = rawBankTransfers.find((t) => t.id === id);
    if (!existing) return;
    const updated: CODBankTransfer = { ...existing, isActive: existing.isActive === false };
    setRawBankTransfers((prev) => {
      const next = prev.map((t) => (t.id === id ? updated : t));
      writeCacheSync(STORAGE_KEYS.bankTransfers, next);
      return next;
    });
    persistToSupabase(dbUpsertBankTransfer(updated), 'Error al actualizar estado de traspaso en Supabase');
  };

  const deleteBankTransfer = (id: string) => {
    if (currentUser?.role !== 'admin') {
      setLastSync({
        id: makeId('sync-err'),
        kind: 'cuenta',
        title: 'Acción restringida al Admin',
        detail: 'Solo un usuario Admin puede eliminar traspasos bancarios permanentemente.',
        isError: true,
        timestamp: Date.now(),
      });
      return;
    }
    const existing = rawBankTransfers.find((t) => t.id === id);
    setRawBankTransfers((prev) => {
      const next = prev.filter((t) => t.id !== id);
      writeCacheSync(STORAGE_KEYS.bankTransfers, next);
      return next;
    });
    persistToSupabase(dbDeleteBankTransfer(id), 'Error al eliminar traspaso en Supabase');
    if (existing) {
      setLastSync({
        id: makeId('sync'),
        kind: 'cuenta',
        title: 'Traspaso eliminado de Supabase',
        detail: `${existing.fromAccountName} → ${existing.toAccountName} borrado definitivamente`,
        timestamp: Date.now(),
      });
    }
  };

  // CONCEPTS CRUD
  const addConcept = (
    name: string,
    kind: 'ingreso' | 'egreso',
    companyId?: string
  ): CODConceptItem => {
    const newConcept: CODConceptItem = {
      id: makeId('con'),
      name: name.trim(),
      kind,
      companyId: companyId?.trim() || undefined,
      isActive: true,
    };
    setConcepts((prev) => {
      const next = [...prev, newConcept];
      writeCacheSync(STORAGE_KEYS.concepts, next);
      return next;
    });
    persistToSupabase(dbUpsertConcept(newConcept), 'Error al guardar concepto en Supabase', () => {
      setConcepts((prev) => {
        const next = prev.filter((c) => c.id !== newConcept.id);
        writeCacheSync(STORAGE_KEYS.concepts, next);
        return next;
      });
    });
    return newConcept;
  };

  const updateConcept = (id: string, data: Partial<Omit<CODConceptItem, 'id'>>) => {
    const existing = concepts.find((c) => c.id === id);
    if (!existing) return;
    const updated: CODConceptItem = {
      ...existing,
      ...data,
      name: data.name !== undefined ? data.name.trim() : existing.name,
      companyId:
        data.companyId !== undefined ? data.companyId?.trim() || undefined : existing.companyId,
    };
    setConcepts((prev) => {
      const next = prev.map((c) => (c.id === id ? updated : c));
      writeCacheSync(STORAGE_KEYS.concepts, next);
      return next;
    });
    persistToSupabase(dbUpsertConcept(updated), 'Error al actualizar concepto en Supabase');
  };

  const toggleConceptActive = (id: string) => {
    const existing = concepts.find((c) => c.id === id);
    if (!existing) return;
    const updated: CODConceptItem = { ...existing, isActive: existing.isActive === false };
    setConcepts((prev) => {
      const next = prev.map((c) => (c.id === id ? updated : c));
      writeCacheSync(STORAGE_KEYS.concepts, next);
      return next;
    });
    persistToSupabase(dbUpsertConcept(updated), 'Error al cambiar estado de concepto en Supabase');
  };

  const deleteConcept = (id: string) => {
    setConcepts((prev) => {
      const next = prev.filter((c) => c.id !== id);
      writeCacheSync(STORAGE_KEYS.concepts, next);
      return next;
    });
    persistToSupabase(dbDeleteConcept(id), 'Error al eliminar concepto en Supabase');
  };

  // CONTRACTORS & SUPPLIERS CRUD
  const addContractor = (
    name: string,
    specialty?: string,
    rfc?: string,
    contact?: string,
    entityType: 'contratista' | 'proveedor' = 'contratista'
  ): CODContractor => {
    const newItem: CODContractor = {
      id: makeId('ctr'),
      name: name.trim(),
      entityType,
      specialty: specialty?.trim() || undefined,
      rfc: rfc?.trim() || undefined,
      contact: contact?.trim() || undefined,
      isActive: true,
    };
    setContractors((prev) => {
      const next = [...prev, newItem];
      writeCacheSync(STORAGE_KEYS.contractors, next);
      return next;
    });
    persistToSupabase(
      dbUpsertContractor(newItem),
      `Error al guardar ${entityType === 'proveedor' ? 'proveedor' : 'contratista'} en Supabase`,
      () => {
        setContractors((prev) => {
          const next = prev.filter((c) => c.id !== newItem.id);
          writeCacheSync(STORAGE_KEYS.contractors, next);
          return next;
        });
      }
    );
    setLastSync({
      id: makeId('sync'),
      kind: 'catalogo',
      title: `${entityType === 'proveedor' ? 'Proveedor' : 'Contratista'} "${newItem.name}" agregado`,
      detail: 'Disponible en Egresos y en el Expediente de cada Proyecto',
      timestamp: Date.now(),
    });
    return newItem;
  };

  const updateContractor = (id: string, data: Partial<Omit<CODContractor, 'id'>>) => {
    const existing = contractors.find((c) => c.id === id);
    if (!existing) return;
    const updated: CODContractor = {
      ...existing,
      ...data,
      name: data.name !== undefined ? data.name.trim() : existing.name,
      specialty: data.specialty !== undefined ? data.specialty.trim() || undefined : existing.specialty,
      rfc: data.rfc !== undefined ? data.rfc.trim() || undefined : existing.rfc,
      contact: data.contact !== undefined ? data.contact.trim() || undefined : existing.contact,
    };
    setContractors((prev) => {
      const next = prev.map((c) => (c.id === id ? updated : c));
      writeCacheSync(STORAGE_KEYS.contractors, next);
      return next;
    });
    persistToSupabase(dbUpsertContractor(updated), 'Error al actualizar contratista en Supabase');
    if (data.name && data.name.trim() && data.name.trim() !== existing.name) {
      persistToSupabase(
        dbPropagateContractorName(id, data.name.trim()),
        'Error al propagar nombre de contratista en Supabase'
      );
    }
  };

  const toggleContractorActive = (id: string) => {
    const existing = contractors.find((c) => c.id === id);
    if (!existing) return;
    const updated: CODContractor = { ...existing, isActive: existing.isActive === false };
    setContractors((prev) => {
      const next = prev.map((c) => (c.id === id ? updated : c));
      writeCacheSync(STORAGE_KEYS.contractors, next);
      return next;
    });
    persistToSupabase(dbUpsertContractor(updated), 'Error al cambiar estado de contratista en Supabase');
  };

  const deleteContractor = (id: string) => {
    const existing = contractors.find((c) => c.id === id);
    setContractors((prev) => {
      const next = prev.filter((c) => c.id !== id);
      writeCacheSync(STORAGE_KEYS.contractors, next);
      return next;
    });
    // Mirror Supabase ON DELETE CASCADE locally so no orphan agreements remain
    setRawProjectContracts((prev) => {
      const next = prev.filter((pc) => pc.contractorId !== id);
      writeCacheSync(STORAGE_KEYS.projectContracts, next);
      return next;
    });
    setRawContractAdjustments((prev) => {
      const next = prev.filter((a) => a.contractorId !== id);
      writeCacheSync(STORAGE_KEYS.contractAdjustments, next);
      return next;
    });
    persistToSupabase(dbDeleteContractor(id), 'Error al eliminar contratista en Supabase');
    if (existing) {
      setLastSync({
        id: makeId('sync'),
        kind: 'catalogo',
        title: `Contratista "${existing.name}" eliminado de Supabase`,
        detail: 'Borrado sincronizado con la base de datos y caché local',
        timestamp: Date.now(),
      });
    }
  };

  // PROJECT CONTRACTS (CONTRACTOR AGREEMENTS / SALDOS POR PAGAR + RETENCIONES) CRUD
  const addProjectContract = (input: AddCODProjectContractInput): CODProjectContract => {
    const proj = costCenters.find((p) => p.id === input.projectId);
    const contractor = contractors.find((ct) => ct.id === input.contractorId);
    const now = Date.now();
    const record: CODProjectContract = {
      id: makeId('pctr'),
      projectId: input.projectId,
      projectName: proj?.name,
      contractorId: input.contractorId,
      contractorName: contractor?.name || 'Contratista',
      category: input.category || 'subcontratos',
      description: input.description.trim(),
      contractedAmount: round2(Math.max(0, input.contractedAmount)),
      includesIva: input.includesIva !== false,
      retentionPct: round2(Math.min(100, Math.max(0, input.retentionPct ?? 0))),
      retentionReleased: false,
      notes: input.notes?.trim() || undefined,
      isActive: true,
      timestamp: now,
    };
    setRawProjectContracts((prev) => {
      const next = [record, ...prev];
      writeCacheSync(STORAGE_KEYS.projectContracts, next);
      return next;
    });
    persistToSupabase(
      dbUpsertProjectContract(record),
      'Error al guardar contrato de obra en Supabase',
      () => {
        setRawProjectContracts((prev) => {
          const next = prev.filter((c) => c.id !== record.id);
          writeCacheSync(STORAGE_KEYS.projectContracts, next);
          return next;
        });
      }
    );
    setLastSync({
      id: makeId('sync'),
      kind: 'catalogo',
      title: `Contrato registrado para ${record.contractorName}`,
      detail: `$${record.contractedAmount.toLocaleString('es-MX', {
        minimumFractionDigits: 2,
      })} en ${record.projectName || 'obra'}`,
      timestamp: now,
    });
    return record;
  };

  const updateProjectContract = (id: string, data: Partial<Omit<CODProjectContract, 'id'>>) => {
    const existing = rawProjectContracts.find((c) => c.id === id);
    if (!existing) return;
    const contractor =
      data.contractorId !== undefined
        ? contractors.find((ct) => ct.id === data.contractorId)
        : undefined;
    const updated: CODProjectContract = {
      ...existing,
      ...data,
      contractorName: contractor?.name || data.contractorName || existing.contractorName,
      description: data.description !== undefined ? data.description.trim() : existing.description,
      contractedAmount:
        data.contractedAmount !== undefined
          ? round2(Math.max(0, data.contractedAmount))
          : existing.contractedAmount,
      includesIva:
        data.includesIva !== undefined ? data.includesIva : existing.includesIva !== false,
      retentionPct:
        data.retentionPct !== undefined
          ? round2(Math.min(100, Math.max(0, data.retentionPct)))
          : existing.retentionPct,
      notes: data.notes !== undefined ? data.notes.trim() || undefined : existing.notes,
    };
    setRawProjectContracts((prev) => {
      const next = prev.map((c) => (c.id === id ? updated : c));
      writeCacheSync(STORAGE_KEYS.projectContracts, next);
      return next;
    });
    persistToSupabase(
      dbUpsertProjectContract(updated),
      'Error al actualizar contrato de obra en Supabase'
    );
  };

  const toggleProjectContractActive = (id: string) => {
    const existing = rawProjectContracts.find((c) => c.id === id);
    if (!existing) return;
    const updated: CODProjectContract = { ...existing, isActive: existing.isActive === false };
    setRawProjectContracts((prev) => {
      const next = prev.map((c) => (c.id === id ? updated : c));
      writeCacheSync(STORAGE_KEYS.projectContracts, next);
      return next;
    });
    persistToSupabase(
      dbUpsertProjectContract(updated),
      'Error al cambiar estado del contrato en Supabase'
    );
  };

  const toggleProjectContractRetentionReleased = (id: string) => {
    const existing = rawProjectContracts.find((c) => c.id === id);
    if (!existing) return;
    const nextReleased = !existing.retentionReleased;
    const updated: CODProjectContract = {
      ...existing,
      retentionReleased: nextReleased,
      retentionReleasedAt: nextReleased ? Date.now() : undefined,
    };
    setRawProjectContracts((prev) => {
      const next = prev.map((c) => (c.id === id ? updated : c));
      writeCacheSync(STORAGE_KEYS.projectContracts, next);
      return next;
    });
    persistToSupabase(
      dbUpsertProjectContract(updated),
      'Error al actualizar liberación de fondo de garantía en Supabase'
    );
    setLastSync({
      id: makeId('sync'),
      kind: 'catalogo',
      title: nextReleased
        ? `Fondo de garantía liberado · ${existing.contractorName}`
        : `Retención reactivada · ${existing.contractorName}`,
      detail: nextReleased
        ? 'El saldo retenido ya forma parte del monto exigible para liquidar al contratista.'
        : 'El porcentaje de garantía vuelve a quedar retenido.',
      timestamp: Date.now(),
    });
  };

  const deleteProjectContract = (id: string) => {
    const existing = rawProjectContracts.find((c) => c.id === id);
    setRawProjectContracts((prev) => {
      const next = prev.filter((c) => c.id !== id);
      writeCacheSync(STORAGE_KEYS.projectContracts, next);
      return next;
    });
    setRawContractAdjustments((prev) => {
      const next = prev.filter((a) => a.contractId !== id);
      writeCacheSync(STORAGE_KEYS.contractAdjustments, next);
      return next;
    });
    persistToSupabase(
      dbDeleteProjectContract(id),
      'Error al eliminar contrato de obra en Supabase'
    );
    if (existing) {
      setLastSync({
        id: makeId('sync'),
        kind: 'catalogo',
        title: `Contrato con "${existing.contractorName}" eliminado`,
        detail: 'Borrado sincronizado con Supabase y caché local',
        timestamp: Date.now(),
      });
    }
  };

  // CONTRACT ADJUSTMENTS (ADICIONALES / DEDUCTIVAS A CONTRATOS DE CONTRATISTAS) CRUD
  const addContractAdjustment = (
    input: AddCODContractAdjustmentInput
  ): CODContractAdjustment | null => {
    const contract = rawProjectContracts.find((c) => c.id === input.contractId);
    if (!contract) return null;
    const now = Date.now();
    const record: CODContractAdjustment = {
      id: makeId('cadj'),
      contractId: contract.id,
      projectId: contract.projectId,
      contractorId: contract.contractorId,
      kind: input.kind,
      date: input.date,
      concept: input.concept.trim(),
      amount: round2(Math.max(0, input.amount)),
      notes: input.notes?.trim() || undefined,
      isActive: true,
      timestamp: now,
    };
    setRawContractAdjustments((prev) => {
      const next = [record, ...prev];
      writeCacheSync(STORAGE_KEYS.contractAdjustments, next);
      return next;
    });
    persistToSupabase(
      dbUpsertContractAdjustment(record),
      'Error al guardar adicional/deductiva de contrato en Supabase',
      () => {
        setRawContractAdjustments((prev) => {
          const next = prev.filter((a) => a.id !== record.id);
          writeCacheSync(STORAGE_KEYS.contractAdjustments, next);
          return next;
        });
      }
    );
    setLastSync({
      id: makeId('sync'),
      kind: 'catalogo',
      title: `${record.kind === 'adicional' ? 'Adicional (+)' : 'Deductiva (-)'} aplicado a ${contract.contractorName}`,
      detail: `${record.concept} · ${record.kind === 'adicional' ? '+' : '-'}$${record.amount.toLocaleString('es-MX', {
        minimumFractionDigits: 2,
      })}`,
      timestamp: now,
    });
    return record;
  };

  const updateContractAdjustment = (
    id: string,
    data: Partial<Omit<CODContractAdjustment, 'id'>>
  ) => {
    const existing = rawContractAdjustments.find((a) => a.id === id);
    if (!existing) return;
    const updated: CODContractAdjustment = {
      ...existing,
      ...data,
      concept: data.concept !== undefined ? data.concept.trim() : existing.concept,
      amount:
        data.amount !== undefined ? round2(Math.max(0, data.amount)) : existing.amount,
      notes: data.notes !== undefined ? data.notes.trim() || undefined : existing.notes,
    };
    setRawContractAdjustments((prev) => {
      const next = prev.map((a) => (a.id === id ? updated : a));
      writeCacheSync(STORAGE_KEYS.contractAdjustments, next);
      return next;
    });
    persistToSupabase(
      dbUpsertContractAdjustment(updated),
      'Error al actualizar adicional/deductiva de contrato en Supabase'
    );
  };

  const toggleContractAdjustmentActive = (id: string) => {
    const existing = rawContractAdjustments.find((a) => a.id === id);
    if (!existing) return;
    const updated: CODContractAdjustment = { ...existing, isActive: existing.isActive === false };
    setRawContractAdjustments((prev) => {
      const next = prev.map((a) => (a.id === id ? updated : a));
      writeCacheSync(STORAGE_KEYS.contractAdjustments, next);
      return next;
    });
    persistToSupabase(
      dbUpsertContractAdjustment(updated),
      'Error al cambiar estado del ajuste de contrato en Supabase'
    );
  };

  const deleteContractAdjustment = (id: string) => {
    const existing = rawContractAdjustments.find((a) => a.id === id);
    setRawContractAdjustments((prev) => {
      const next = prev.filter((a) => a.id !== id);
      writeCacheSync(STORAGE_KEYS.contractAdjustments, next);
      return next;
    });
    persistToSupabase(
      dbDeleteContractAdjustment(id),
      'Error al eliminar adicional/deductiva de contrato en Supabase'
    );
    if (existing) {
      setLastSync({
        id: makeId('sync'),
        kind: 'catalogo',
        title: 'Ajuste de contrato eliminado',
        detail: `"${existing.concept}" borrado de Supabase`,
        timestamp: Date.now(),
      });
    }
  };

  // PERIODIC FEE CUTOFFS (Cortes Mensuales / Periódicos de Honorarios en Resumen — Solo Admin)
  const addFeeCutoff = (input: AddCDOFeeCutoffInput): CDOFeeCutoff | null => {
    if (currentUser?.role !== 'admin') return null;
    const label = input.label.trim();
    if (!label || !input.cutoffDate) return null;

    const record: CDOFeeCutoff = {
      ...input,
      id: makeId('fcut'),
      label,
      companyName: input.companyName || 'Consolidado Global',
      totalForecastAtCutoff: round2(input.totalForecastAtCutoff),
      totalCumulativeRecognized: round2(input.totalCumulativeRecognized),
      totalPreviouslyCutoff: round2(input.totalPreviouslyCutoff),
      totalPeriodRecognized: round2(input.totalPeriodRecognized),
      totalPeriodOfficeExpenses: round2(input.totalPeriodOfficeExpenses),
      totalPeriodFeeWithdrawals: round2(input.totalPeriodFeeWithdrawals),
      netPeriodUtility: round2(input.netPeriodUtility),
      projectSnapshots: input.projectSnapshots.map((s) => ({
        ...s,
        effectiveCostBudget: round2(s.effectiveCostBudget),
        spentAtCutoff: round2(s.spentAtCutoff),
        progressPctAtCutoff: round2(s.progressPctAtCutoff),
        forecastFeeAtCutoff: round2(s.forecastFeeAtCutoff),
        cumulativeRecognizedAtCutoff: round2(s.cumulativeRecognizedAtCutoff),
        previouslyCutoffAmount: round2(s.previouslyCutoffAmount),
        periodRecognizedAmount: round2(s.periodRecognizedAmount),
        cumulativeWithdrawnAtCutoff: round2(s.cumulativeWithdrawnAtCutoff),
      })),
      notes: input.notes?.trim() || undefined,
      createdByUserId: currentUser?.id,
      createdByName: currentUser?.fullName || 'Admin',
      timestamp: Date.now(),
    };

    setFeeCutoffs((prev) => {
      const next = [record, ...prev].sort(
        (a, b) => b.cutoffDate.localeCompare(a.cutoffDate) || b.timestamp - a.timestamp
      );
      writeCacheSync(STORAGE_KEYS.feeCutoffs, next);
      return next;
    });

    persistToSupabase(
      dbUpsertFeeCutoff(record),
      'Error al guardar corte de honorarios en Supabase',
      () => {
        setFeeCutoffs((prev) => {
          const next = prev.filter((c) => c.id !== record.id);
          writeCacheSync(STORAGE_KEYS.feeCutoffs, next);
          return next;
        });
      }
    );

    setLastSync({
      id: makeId('sync'),
      kind: 'catalogo',
      title: `Corte "${record.label}" registrado`,
      detail: `${record.companyName} · Honorarios del periodo: $${record.totalPeriodRecognized.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      timestamp: Date.now(),
    });

    return record;
  };

  const deleteFeeCutoff = (id: string) => {
    if (currentUser?.role !== 'admin') return;
    const existing = feeCutoffs.find((c) => c.id === id);
    if (!existing) return;

    setFeeCutoffs((prev) => {
      const next = prev.filter((c) => c.id !== id);
      writeCacheSync(STORAGE_KEYS.feeCutoffs, next);
      return next;
    });

    persistToSupabase(
      dbDeleteFeeCutoff(id),
      'Error al eliminar corte de honorarios en Supabase',
      () => {
        setFeeCutoffs((prev) => {
          const next = [existing, ...prev].sort(
            (a, b) => b.cutoffDate.localeCompare(a.cutoffDate) || b.timestamp - a.timestamp
          );
          writeCacheSync(STORAGE_KEYS.feeCutoffs, next);
          return next;
        });
      }
    );

    setLastSync({
      id: makeId('sync'),
      kind: 'catalogo',
      title: `Corte "${existing.label}" eliminado`,
      detail: 'Los honorarios de ese corte volvieron a quedar disponibles en el periodo actual.',
      timestamp: Date.now(),
    });
  };

  // Editable Quick Profile Presets (Perfiles rápidos — Solo Admin)
  const upsertProfilePreset = (
    input: Omit<CDOProfilePreset, 'id' | 'sortOrder'> & { id?: string; sortOrder?: number }
  ): CDOProfilePreset | null => {
    if (currentUser?.role !== 'admin') return null;
    const cleanName = input.name.trim();
    if (!cleanName) return null;

    const existing = input.id ? profilePresets.find((p) => p.id === input.id) : undefined;
    const record: CDOProfilePreset = {
      id: existing ? existing.id : input.id || makeId('preset'),
      name: cleanName,
      profileLabel: (input.profileLabel || cleanName).trim(),
      defaultPosition: input.defaultPosition?.trim() || undefined,
      role: input.role === 'admin' ? 'admin' : 'administracion',
      accessLevel: input.role === 'admin' ? 'captura' : input.accessLevel === 'consulta' ? 'consulta' : 'captura',
      onlyExpensesView: input.role === 'admin' ? false : Boolean(input.onlyExpensesView),
      autoApproveExpenses: input.role === 'admin' ? true : Boolean(input.autoApproveExpenses),
      allowedModules:
        input.role === 'admin'
          ? []
          : Array.isArray(input.allowedModules)
            ? input.allowedModules.filter((m) => m !== 'cdo_resumen')
            : [],
      sortOrder:
        input.sortOrder !== undefined
          ? input.sortOrder
          : existing
            ? existing.sortOrder
            : profilePresets.length,
    };

    setProfilePresets((prev) => {
      const existsIdx = prev.findIndex((p) => p.id === record.id);
      const next =
        existsIdx >= 0
          ? prev.map((p) => (p.id === record.id ? record : p))
          : [...prev, record];
      const sorted = [...next].sort((a, b) => a.sortOrder - b.sortOrder);
      writeCacheSync(STORAGE_KEYS.profilePresets, sorted);
      return sorted;
    });

    persistToSupabase(
      dbUpsertProfilePreset(record),
      'Perfil rápido guardado localmente (ejecuta el SQL de actualización en Supabase para sincronizar entre dispositivos)'
    );

    setLastSync({
      id: makeId('sync'),
      kind: 'perfil',
      title: `Perfil rápido "${record.name}" guardado`,
      detail: 'Ya puedes aplicarlo al crear o editar cualquier usuario.',
      timestamp: Date.now(),
    });

    return record;
  };

  const deleteProfilePreset = (id: string): boolean => {
    if (currentUser?.role !== 'admin') return false;
    if (profilePresets.length <= 1) return false;
    const existing = profilePresets.find((p) => p.id === id);
    if (!existing) return false;

    setProfilePresets((prev) => {
      const next = prev.filter((p) => p.id !== id);
      writeCacheSync(STORAGE_KEYS.profilePresets, next);
      return next;
    });

    persistToSupabase(
      dbDeleteProfilePreset(id),
      'Error al eliminar perfil rápido en Supabase'
    );

    setLastSync({
      id: makeId('sync'),
      kind: 'perfil',
      title: `Perfil rápido "${existing.name}" eliminado`,
      detail: 'Los usuarios existentes conservan sus permisos actuales.',
      timestamp: Date.now(),
    });

    return true;
  };

  const resetProfilePresetsToDefault = () => {
    if (currentUser?.role !== 'admin') return;
    const currentIds = new Set(profilePresets.map((p) => p.id));
    const defaultIds = new Set(DEFAULT_PROFILE_PRESETS.map((p) => p.id));

    setProfilePresets(DEFAULT_PROFILE_PRESETS);
    writeCacheSync(STORAGE_KEYS.profilePresets, DEFAULT_PROFILE_PRESETS);

    const tasks: Promise<void>[] = DEFAULT_PROFILE_PRESETS.map((p) => dbUpsertProfilePreset(p));
    currentIds.forEach((id) => {
      if (!defaultIds.has(id)) {
        tasks.push(dbDeleteProfilePreset(id));
      }
    });

    persistToSupabase(
      Promise.all(tasks),
      'Perfiles rápidos restaurados localmente (ejecuta el SQL de actualización en Supabase para sincronizar)'
    );

    setLastSync({
      id: makeId('sync'),
      kind: 'perfil',
      title: 'Perfiles rápidos restaurados',
      detail: 'Se restablecieron los 4 perfiles rápidos predeterminados.',
      timestamp: Date.now(),
    });
  };

  // RESET / START FROM ZERO (Admin-only, awaits Supabase + purges localStorage data keys synchronously)
  const clearMovementsToZero = async (): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (currentUser?.role !== 'admin') {
      return { ok: false, error: 'Solo el usuario Admin puede reiniciar movimientos.' };
    }
    try {
      await dbClearMovementsToZero();
      setRawIncomes([]);
      setRawExpenses([]);
      setRawLoans([]);
      setRawProjectContracts([]);
      setRawProjectAdjustments([]);
      setRawContractAdjustments([]);
      setRawBankTransfers([]);
      setNotifications([]);
      setFeeCutoffs([]);
      setBaseAccounts((prev) => {
        const next = prev.map((a) => ({ ...a, initialBalance: 0 }));
        writeCacheSync(STORAGE_KEYS.accounts, next);
        return next;
      });
      writeCacheSync(STORAGE_KEYS.incomes, []);
      writeCacheSync(STORAGE_KEYS.expenses, []);
      writeCacheSync(STORAGE_KEYS.loans, []);
      writeCacheSync(STORAGE_KEYS.projectContracts, []);
      writeCacheSync(STORAGE_KEYS.projectAdjustments, []);
      writeCacheSync(STORAGE_KEYS.contractAdjustments, []);
      writeCacheSync(STORAGE_KEYS.bankTransfers, []);
      writeCacheSync(STORAGE_KEYS.notifications, []);
      writeCacheSync(STORAGE_KEYS.feeCutoffs, []);
      setLastSync({
        id: makeId('sync'),
        kind: 'catalogo',
        title: 'Movimientos y saldos en $0.00 en Supabase',
        detail: 'Catálogos conservados; caché local limpiada al instante',
        timestamp: Date.now(),
      });
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al limpiar movimientos en Supabase';
      setLastSync({
        id: makeId('sync-err'),
        kind: 'catalogo',
        title: 'Error al limpiar movimientos en Supabase',
        detail: msg,
        isError: true,
        timestamp: Date.now(),
      });
      return { ok: false, error: msg };
    }
  };

  const clearAllToZero = async (): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (currentUser?.role !== 'admin') {
      return { ok: false, error: 'Solo el usuario Admin puede borrar todos los datos.' };
    }
    try {
      await dbClearAllDataToZero();
      setCompanies([]);
      setClients([]);
      setContractors([]);
      setRawProjectContracts([]);
      setRawProjectAdjustments([]);
      setRawContractAdjustments([]);
      setRawBankTransfers([]);
      setRawCostCenters([]);
      setBaseAccounts([]);
      setConcepts([]);
      setRawIncomes([]);
      setRawExpenses([]);
      setRawLoans([]);
      setNotifications([]);
      setFeeCutoffs([]);
      setSelectedCompanyFilter('ALL');
      try {
        [
          STORAGE_KEYS.companies,
          STORAGE_KEYS.clients,
          STORAGE_KEYS.contractors,
          STORAGE_KEYS.projectContracts,
          STORAGE_KEYS.projectAdjustments,
          STORAGE_KEYS.contractAdjustments,
          STORAGE_KEYS.bankTransfers,
          STORAGE_KEYS.costCenters,
          STORAGE_KEYS.accounts,
          STORAGE_KEYS.concepts,
          STORAGE_KEYS.incomes,
          STORAGE_KEYS.expenses,
          STORAGE_KEYS.loans,
          STORAGE_KEYS.notifications,
          STORAGE_KEYS.feeCutoffs,
        ].forEach((k) => localStorage.removeItem(k));
      } catch {
        // ignore
      }
      setLastSync({
        id: `sync-${Date.now()}`,
        kind: 'catalogo',
        title: 'Base de datos limpiada completamente en Supabase',
        detail: 'Todos los datos de muestra fueron eliminados. Da de alta tus Empresas, Cuentas, Clientes y Proyectos reales.',
        timestamp: Date.now(),
      });
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al borrar datos en Supabase';
      setLastSync({
        id: `sync-err-${Date.now()}`,
        kind: 'catalogo',
        title: 'Error al borrar datos en Supabase',
        detail: msg,
        isError: true,
        timestamp: Date.now(),
      });
      return { ok: false, error: msg };
    }
  };

  return (
    <CODContext.Provider
      value={{
        users,
        currentUser,
        login,
        logout,
        updateCurrentUserProfile,
        changeCurrentUserPassword,
        upsertTeamUser,
        deleteTeamUser,
        toggleTeamUserActive,
        canAccessModule,
        canAccessProject,
        visibleCompanies,
        visibleCostCenters,
        canSeeConsolidated,
        isReadOnlyUser,
        isExpensesOnlyUser,
        hasRestrictedProjects,
        companies,
        clients,
        contractors,
        projectContracts,
        projectAdjustments,
        contractAdjustments,
        bankTransfers,
        interUnitLoans,
        interUnitNetPairs,
        costCenters,
        accounts,
        concepts,
        incomes,
        expenses,
        loansCredits,
        loanAnalyticsById,
        projectLoanExposuresByProjectId,
        notifications,
        feeCutoffs,
        profilePresets,
        unreadNotificationsCount,
        pendingApprovalsCount,
        overdueLoansCount,
        upcomingLoansCount,
        activeModule,
        setActiveModule,
        pendingAction,
        setPendingAction,
        clearPendingAction: () => setPendingAction(null),
        returnToProjectId,
        setReturnToProjectId,
        selectedCompanyFilter,
        setSelectedCompanyFilter,
        selectedProjectId,
        setSelectedProjectId,
        lastSync,
        clearLastSync: () => setLastSync(null),
        isSyncing,
        lastRemoteSyncAt,
        refreshFromSupabase,
        addIncome,
        updateIncome,
        toggleIncomeActive,
        deleteIncome,
        addExpense,
        updateExpense,
        toggleExpenseActive,
        deleteExpense,
        approveExpense,
        rejectExpense,
        addLoanCredit,
        updateLoanCredit,
        toggleLoanCreditActive,
        registerLoanPayment,
        approveLoanDirect,
        rejectLoanDirect,
        deleteLoanCredit,
        markNotificationRead,
        markAllNotificationsRead,
        deleteNotification,
        addCompany,
        updateCompany,
        toggleCompanyActive,
        deleteCompany,
        addClient,
        updateClient,
        toggleClientActive,
        deleteClient,
        addCostCenter,
        updateCostCenter,
        toggleCostCenterActive,
        deleteCostCenter,
        addProjectAdjustment,
        updateProjectAdjustment,
        toggleProjectAdjustmentActive,
        deleteProjectAdjustment,
        addAccount,
        updateAccount,
        updateAccountInitialBalance,
        toggleAccountActive,
        deleteAccount,
        addBankTransfer,
        toggleBankTransferActive,
        deleteBankTransfer,
        addConcept,
        updateConcept,
        toggleConceptActive,
        deleteConcept,
        addContractor,
        updateContractor,
        toggleContractorActive,
        deleteContractor,
        addProjectContract,
        updateProjectContract,
        toggleProjectContractActive,
        toggleProjectContractRetentionReleased,
        deleteProjectContract,
        addContractAdjustment,
        updateContractAdjustment,
        toggleContractAdjustmentActive,
        deleteContractAdjustment,
        addFeeCutoff,
        deleteFeeCutoff,
        upsertProfilePreset,
        deleteProfilePreset,
        resetProfilePresetsToDefault,
        clearMovementsToZero,
        clearAllToZero,
      }}
    >
      {children}
    </CODContext.Provider>
  );
};

export const useCOD = () => {
  const ctx = useContext(CODContext);
  if (!ctx) throw new Error('useCOD must be used inside CODProvider');
  return ctx;
};
