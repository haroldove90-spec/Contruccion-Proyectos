import { supabase } from './supabase';
import type {
  CODCompany,
  CODClient,
  CODContractor,
  CODProjectContract,
  CODBankTransfer,
  BankTransferKind,
  CODProjectAdjustment,
  CODContractAdjustment,
  CODCostCenter,
  CODAccount,
  CODConceptItem,
  CODIncome,
  CODExpense,
  CDOLoanCredit,
  CDONotification,
  CDOFeeCutoff,
  CDOFeeCutoffProjectSnapshot,
  CDOProfilePreset,
  CDOUser,
  ExpenseKind,
  ExpenseCategory,
  ExpenseApprovalStatus,
} from '../context/CODContext';

export interface CDOHydratedData {
  users: CDOUser[];
  usersLoaded: boolean;
  loaded: boolean;
  loansLoaded: boolean;
  notificationsLoaded: boolean;
  contractorsLoaded: boolean;
  contractsLoaded: boolean;
  transfersLoaded: boolean;
  projectAdjustmentsLoaded: boolean;
  contractAdjustmentsLoaded: boolean;
  feeCutoffsLoaded: boolean;
  profilePresetsLoaded: boolean;
  companies: CODCompany[];
  clients: CODClient[];
  contractors: CODContractor[];
  projectContracts: CODProjectContract[];
  bankTransfers: CODBankTransfer[];
  projectAdjustments: CODProjectAdjustment[];
  contractAdjustments: CODContractAdjustment[];
  costCenters: CODCostCenter[];
  accounts: CODAccount[];
  concepts: CODConceptItem[];
  incomes: CODIncome[];
  expenses: CODExpense[];
  loansCredits: CDOLoanCredit[];
  notifications: CDONotification[];
  feeCutoffs: CDOFeeCutoff[];
  profilePresets: CDOProfilePreset[];
}

let lastSupabaseSyncError: string | null = null;

export function getLastSupabaseSyncError(): string | null {
  return lastSupabaseSyncError;
}

function assertOk(
  res: { error: { message: string; details?: string; hint?: string } | null },
  operation: string
) {
  if (res.error) {
    throw new Error(`${operation}: ${res.error.message}`);
  }
}

function isMissingIsActiveError(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  return msg.includes('is_active') && (msg.includes('column') || error.code === 'PGRST204');
}

const OPTIONAL_NEW_COLUMNS: Record<string, string[]> = {
  cdo_users: [
    'profile_label',
    'allowed_modules',
    'allowed_company_ids',
    'allowed_project_ids',
    'only_expenses_view',
    'access_level',
    'auto_approve_expenses',
  ],
  cdo_companies: ['logo_url'],
  cdo_clients: ['company_id'],
  cdo_projects: [
    'contract_value',
    'estimated_cost_budget',
    'category_budgets',
    'forecast_fee_amount',
    'forecast_fee_pct',
    'fee_withdrawn_amount',
  ],
  cdo_concepts: ['company_id'],
  cdo_contractors: ['entity_type'],
  cdo_incomes: ['tracking_folio', 'invoice_folio', 'receipt_url', 'receipt_name'],
  cdo_expenses: [
    'tracking_folio',
    'category',
    'contractor_id',
    'contractor_name',
    'linked_contract_id',
    'funded_by_loan_id',
    'funded_by_loan_name',
    'retention_pct',
    'retention_amount',
    'retention_overridden',
    'invoice_folio',
    'receipt_url',
    'receipt_name',
  ],
  cdo_project_contracts: ['includes_iva', 'retention_released', 'retention_released_at_ms'],
  cdo_bank_transfers: ['transfer_kind', 'linked_transfer_id'],
  cdo_loans_credits: ['deposit_to_account', 'is_universal'],
  cdo_notifications: ['tracking_folio'],
};

function isMissingOptionalColumnError(
  table: string,
  error: { message?: string; code?: string } | null
): boolean {
  if (!error) return false;
  const cols = OPTIONAL_NEW_COLUMNS[table];
  if (!cols) return false;
  const msg = (error.message || '').toLowerCase();
  const isColErr = msg.includes('column') || error.code === 'PGRST204';
  return isColErr && cols.some((col) => msg.includes(col));
}

async function upsertRow(
  table: string,
  payload: Record<string, unknown>,
  operation: string
): Promise<void> {
  const res = await supabase.from(table).upsert(payload, { onConflict: 'id' });
  if (res.error && isMissingIsActiveError(res.error)) {
    if (payload.is_active === false) {
      throw new Error(
        `${operation}: Ejecuta el SQL de actualización en Supabase para activar la columna is_active.`
      );
    }
    const { is_active: _omit, ...legacyPayload } = payload;
    const retry = await supabase.from(table).upsert(legacyPayload, { onConflict: 'id' });
    assertOk(retry, operation);
    return;
  }
  if (res.error && isMissingOptionalColumnError(table, res.error)) {
    const legacyPayload = { ...payload };
    (OPTIONAL_NEW_COLUMNS[table] || []).forEach((col) => {
      delete legacyPayload[col];
    });
    const retry = await supabase.from(table).upsert(legacyPayload, { onConflict: 'id' });
    assertOk(retry, operation);
    return;
  }
  assertOk(res, operation);
}

function parseCategoryBudgets(raw: unknown): Partial<Record<ExpenseCategory, number>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Partial<Record<ExpenseCategory, number>> = {};
  Object.entries(raw as Record<string, unknown>).forEach(([k, v]) => {
    const num = Number(v);
    if (Number.isFinite(num) && num > 0) {
      result[k as ExpenseCategory] = num;
    }
  });
  return result;
}

export async function fetchAllCDOFromSupabase(): Promise<CDOHydratedData | null> {
  lastSupabaseSyncError = null;
  try {
    const [
      usrRes,
      coRes,
      cliRes,
      projRes,
      accRes,
      conRes,
      incRes,
      expRes,
      loanRes,
      notifRes,
      contractorRes,
      contractRes,
      transferRes,
      projAdjRes,
      contractAdjRes,
      feeCutoffRes,
      profilePresetRes,
    ] = await Promise.all([
      supabase.from('cdo_users').select('*').order('created_at', { ascending: true }),
      supabase.from('cdo_companies').select('*').order('created_at', { ascending: true }),
      supabase.from('cdo_clients').select('*').order('created_at', { ascending: true }),
      supabase.from('cdo_projects').select('*').order('created_at', { ascending: true }),
      supabase.from('cdo_accounts').select('*').order('created_at', { ascending: true }),
      supabase.from('cdo_concepts').select('*').order('created_at', { ascending: true }),
      supabase.from('cdo_incomes').select('*').order('mov_number', { ascending: true }),
      supabase.from('cdo_expenses').select('*').order('mov_number', { ascending: true }),
      supabase.from('cdo_loans_credits').select('*').order('timestamp_ms', { ascending: false }),
      supabase.from('cdo_notifications').select('*').order('timestamp_ms', { ascending: false }),
      supabase.from('cdo_contractors').select('*').order('created_at', { ascending: true }),
      supabase.from('cdo_project_contracts').select('*').order('timestamp_ms', { ascending: false }),
      supabase.from('cdo_bank_transfers').select('*').order('timestamp_ms', { ascending: false }),
      supabase.from('cdo_project_adjustments').select('*').order('timestamp_ms', { ascending: false }),
      supabase.from('cdo_contract_adjustments').select('*').order('timestamp_ms', { ascending: false }),
      supabase.from('cdo_fee_cutoffs').select('*').order('cutoff_date', { ascending: false }),
      supabase.from('cdo_profile_presets').select('*').order('sort_order', { ascending: true }),
    ]);

    const coreErrors = [
      coRes.error ? `cdo_companies: ${coRes.error.message}` : null,
      cliRes.error ? `cdo_clients: ${cliRes.error.message}` : null,
      projRes.error ? `cdo_projects: ${projRes.error.message}` : null,
      accRes.error ? `cdo_accounts: ${accRes.error.message}` : null,
      conRes.error ? `cdo_concepts: ${conRes.error.message}` : null,
      incRes.error ? `cdo_incomes: ${incRes.error.message}` : null,
      expRes.error ? `cdo_expenses: ${expRes.error.message}` : null,
    ].filter(Boolean) as string[];

    if (coreErrors.length > 0) {
      const firstErr = coreErrors[0];
      lastSupabaseSyncError = firstErr.toLowerCase().includes('permission denied')
        ? `${firstErr} — Ejecuta el SQL v3.1 (bloque GRANT) en Supabase SQL Editor.`
        : firstErr;
      return null;
    }

    return {
      users:
        usrRes.error || !usrRes.data
          ? []
          : usrRes.data.map((r) => ({
              id: r.id,
              fullName: r.full_name,
              username: r.username,
              passwordHash: r.password_hash,
              role: r.role as 'admin' | 'administracion',
              email: r.email || '',
              phone: r.phone || '',
              position: r.position || '',
              profileLabel: r.profile_label || undefined,
              allowedModules: Array.isArray(r.allowed_modules) ? r.allowed_modules : undefined,
              allowedCompanyIds: Array.isArray(r.allowed_company_ids) ? r.allowed_company_ids : undefined,
              allowedProjectIds: Array.isArray(r.allowed_project_ids) ? r.allowed_project_ids : undefined,
              onlyExpensesView: Boolean(r.only_expenses_view),
              autoApproveExpenses: Boolean(r.auto_approve_expenses),
              accessLevel: r.access_level === 'consulta' ? 'consulta' : 'captura',
              isActive: r.is_active !== false,
            })),
      usersLoaded: !usrRes.error && Array.isArray(usrRes.data),
      loaded: true,
      loansLoaded: !loanRes.error,
      notificationsLoaded: !notifRes.error,
      contractorsLoaded: !contractorRes.error,
      contractsLoaded: !contractRes.error,
      transfersLoaded: !transferRes.error,
      projectAdjustmentsLoaded: !projAdjRes.error,
      contractAdjustmentsLoaded: !contractAdjRes.error,
      feeCutoffsLoaded: !feeCutoffRes.error,
      profilePresetsLoaded: !profilePresetRes.error,
      companies: (coRes.data || []).map((r) => ({
        id: r.id,
        name: r.name,
        shortName: r.short_name,
        rfc: r.rfc || undefined,
        logoUrl: r.logo_url || undefined,
        isActive: r.is_active !== false,
      })),
      clients: (cliRes.data || []).map((r) => ({
        id: r.id,
        name: r.name,
        companyId: r.company_id || undefined,
        rfc: r.rfc || undefined,
        contact: r.contact || undefined,
        isActive: r.is_active !== false,
      })),
      contractors:
        contractorRes.error || !contractorRes.data
          ? []
          : contractorRes.data.map((r) => ({
              id: r.id,
              name: r.name,
              entityType: r.entity_type === 'proveedor' ? 'proveedor' : 'contratista',
              specialty: r.specialty || undefined,
              rfc: r.rfc || undefined,
              contact: r.contact || undefined,
              isActive: r.is_active !== false,
            })),
      projectContracts:
        contractRes.error || !contractRes.data
          ? []
          : contractRes.data.map((r) => ({
              id: r.id,
              projectId: r.project_id,
              projectName: r.project_name || undefined,
              contractorId: r.contractor_id,
              contractorName: r.contractor_name,
              category: (r.category || 'subcontratos') as ExpenseCategory,
              description: r.description,
              contractedAmount: Number(r.contracted_amount) || 0,
              includesIva: r.includes_iva !== false,
              retentionPct: Number(r.retention_pct) || 0,
              retentionReleased: Boolean(r.retention_released),
              retentionReleasedAt: r.retention_released_at_ms
                ? Number(r.retention_released_at_ms)
                : undefined,
              notes: r.notes || undefined,
              isActive: r.is_active !== false,
              timestamp: Number(r.timestamp_ms) || Date.now(),
            })),
      bankTransfers:
        transferRes.error || !transferRes.data
          ? []
          : transferRes.data.map((r) => ({
              id: r.id,
              date: r.date,
              fromAccountId: r.from_account_id || '',
              fromAccountName: r.from_account_name,
              fromCompanyId: r.from_company_id || '',
              fromCompanyName: r.from_company_name,
              toAccountId: r.to_account_id || '',
              toAccountName: r.to_account_name,
              toCompanyId: r.to_company_id || '',
              toCompanyName: r.to_company_name,
              amount: Number(r.amount) || 0,
              transferKind: (
                r.transfer_kind === 'prestamo_interunidad' ||
                r.transfer_kind === 'devolucion_interunidad'
                  ? r.transfer_kind
                  : 'traspaso'
              ) as BankTransferKind,
              linkedTransferId: r.linked_transfer_id || undefined,
              reference: r.reference || undefined,
              concept: r.concept,
              createdByUserId: r.created_by_user_id || undefined,
              createdByName: r.created_by_name || undefined,
              isActive: r.is_active !== false,
              timestamp: Number(r.timestamp_ms) || Date.now(),
            })),
      projectAdjustments:
        projAdjRes.error || !projAdjRes.data
          ? []
          : projAdjRes.data.map((r) => ({
              id: r.id,
              projectId: r.project_id,
              projectName: r.project_name || undefined,
              scope: (r.scope === 'venta_cliente' ? 'venta_cliente' : 'costo_obra') as
                | 'venta_cliente'
                | 'costo_obra',
              category: (r.category || undefined) as ExpenseCategory | undefined,
              kind: (r.kind === 'deductiva' ? 'deductiva' : 'adicional') as
                | 'adicional'
                | 'deductiva',
              date: r.date,
              concept: r.concept,
              amount: Number(r.amount) || 0,
              notes: r.notes || undefined,
              isActive: r.is_active !== false,
              timestamp: Number(r.timestamp_ms) || Date.now(),
            })),
      contractAdjustments:
        contractAdjRes.error || !contractAdjRes.data
          ? []
          : contractAdjRes.data.map((r) => ({
              id: r.id,
              contractId: r.contract_id,
              projectId: r.project_id,
              contractorId: r.contractor_id,
              kind: (r.kind === 'deductiva' ? 'deductiva' : 'adicional') as
                | 'adicional'
                | 'deductiva',
              date: r.date,
              concept: r.concept,
              amount: Number(r.amount) || 0,
              notes: r.notes || undefined,
              isActive: r.is_active !== false,
              timestamp: Number(r.timestamp_ms) || Date.now(),
            })),
      costCenters: (projRes.data || []).map((r) => ({
        id: r.id,
        name: r.name,
        clientId: r.client_id || undefined,
        clientName: r.client_name || undefined,
        companyId: r.company_id || '',
        contractValue: Number(r.contract_value) || 0,
        estimatedCostBudget: Number(r.estimated_cost_budget) || 0,
        categoryBudgets: parseCategoryBudgets(r.category_budgets),
        forecastFeeAmount: Number(r.forecast_fee_amount) || 0,
        forecastFeePct: Number(r.forecast_fee_pct) || 0,
        feeWithdrawnAmount: Number(r.fee_withdrawn_amount) || 0,
        isActive: r.is_active !== false,
      })),
      accounts: (accRes.data || []).map((r) => ({
        id: r.id,
        name: r.name,
        accountNumber: r.account_number || undefined,
        type: r.type as 'banco' | 'efectivo',
        companyId: r.company_id || '',
        initialBalance: Number(r.initial_balance) || 0,
        isActive: r.is_active !== false,
      })),
      concepts: (conRes.data || []).map((r) => ({
        id: r.id,
        name: r.name,
        kind: r.kind as 'ingreso' | 'egreso',
        companyId: r.company_id || undefined,
        isActive: r.is_active !== false,
      })),
      incomes: (incRes.data || []).map((r) => ({
        id: r.id,
        movNumber: Number(r.mov_number) || 1,
        trackingFolio: r.tracking_folio || undefined,
        concept: r.concept,
        date: r.date,
        companyId: r.company_id || '',
        companyName: r.company_name,
        clientId: r.client_id || undefined,
        clientName: r.client_name || undefined,
        projectId: r.project_id || undefined,
        projectName: r.project_name || undefined,
        subtotal: Number(r.subtotal) || 0,
        iva: Number(r.iva) || 0,
        total: Number(r.total) || 0,
        accountId: r.account_id || '',
        accountName: r.account_name,
        invoiceFolio: r.invoice_folio || undefined,
        receiptUrl: r.receipt_url || undefined,
        receiptName: r.receipt_name || undefined,
        isActive: r.is_active !== false,
        timestamp: Number(r.timestamp_ms) || Date.now(),
      })),
      expenses: (expRes.data || []).map((r) => ({
        id: r.id,
        movNumber: Number(r.mov_number) || 1,
        trackingFolio: r.tracking_folio || undefined,
        concept: r.concept,
        date: r.date,
        projectId: r.project_id || '',
        projectName: r.project_name,
        clientId: r.client_id || undefined,
        clientName: r.client_name || undefined,
        companyId: r.company_id || '',
        companyName: r.company_name,
        subtotal: Number(r.subtotal) || 0,
        iva: Number(r.iva) || 0,
        total: Number(r.total) || 0,
        accountId: r.account_id || '',
        accountName: r.account_name,
        capturedVia: r.captured_via as 'Manual' | 'WhatsApp OCR',
        expenseKind: (r.expense_kind || 'gasto') as ExpenseKind,
        linkedLoanId: r.linked_loan_id || undefined,
        fundedByLoanId: r.funded_by_loan_id || undefined,
        fundedByLoanName: r.funded_by_loan_name || undefined,
        approvalStatus: (r.approval_status || 'autorizado') as ExpenseApprovalStatus,
        requestedByUserId: r.requested_by_user_id || undefined,
        requestedByName: r.requested_by_name || undefined,
        reviewedByUserId: r.reviewed_by_user_id || undefined,
        reviewedByName: r.reviewed_by_name || undefined,
        reviewedAt: r.reviewed_at_ms ? Number(r.reviewed_at_ms) : undefined,
        rejectionReason: r.rejection_reason || undefined,
        category: (r.category || undefined) as ExpenseCategory | undefined,
        contractorId: r.contractor_id || undefined,
        contractorName: r.contractor_name || undefined,
        linkedContractId: r.linked_contract_id || undefined,
        retentionPct: r.retention_pct != null ? Number(r.retention_pct) || 0 : undefined,
        retentionAmount: r.retention_amount != null ? Number(r.retention_amount) || 0 : undefined,
        retentionOverridden: r.retention_overridden != null ? Boolean(r.retention_overridden) : undefined,
        invoiceFolio: r.invoice_folio || undefined,
        receiptUrl: r.receipt_url || undefined,
        receiptName: r.receipt_name || undefined,
        isActive: r.is_active !== false,
        timestamp: Number(r.timestamp_ms) || Date.now(),
      })),
      loansCredits:
        loanRes.error || !loanRes.data
          ? []
          : loanRes.data.map((r) => ({
              id: r.id,
              kind: r.kind as 'prestamo' | 'credito_bancario',
              title: r.title,
              institution: r.institution,
              cardLast4: r.card_last4 || undefined,
              date: r.date,
              dueDate: r.due_date || undefined,
              companyId: r.company_id || '',
              companyName: r.company_name,
              clientId: r.client_id || undefined,
              clientName: r.client_name || undefined,
              projectId: r.project_id || undefined,
              projectName: r.project_name || undefined,
              accountId: r.account_id || undefined,
              accountName: r.account_name || undefined,
              depositToAccount: Boolean(r.deposit_to_account),
              isUniversal: Boolean(r.is_universal),
              originalAmount: Number(r.original_amount) || 0,
              paidAmount: Number(r.paid_amount) || 0,
              remainingAmount: Number(r.remaining_amount) || 0,
              sourceExpenseId: r.source_expense_id || undefined,
              status: r.status as CDOLoanCredit['status'],
              notes: r.notes || undefined,
              requestedByUserId: r.requested_by_user_id || undefined,
              requestedByName: r.requested_by_name || undefined,
              isActive: r.is_active !== false,
              timestamp: Number(r.timestamp_ms) || Date.now(),
            })),
      notifications:
        notifRes.error || !notifRes.data
          ? []
          : notifRes.data.map((r) => ({
              id: r.id,
              type: r.type as CDONotification['type'],
              targetRole: r.target_role as 'admin' | 'administracion',
              title: r.title,
              message: r.message,
              expenseId: r.expense_id || undefined,
              loanId: r.loan_id || undefined,
              trackingFolio: r.tracking_folio || undefined,
              amount: r.amount !== null && r.amount !== undefined ? Number(r.amount) : undefined,
              accountName: r.account_name || undefined,
              companyName: r.company_name || undefined,
              projectName: r.project_name || undefined,
              clientName: r.client_name || undefined,
              expenseKind: (r.expense_kind || undefined) as ExpenseKind | undefined,
              createdByUserId: r.created_by_user_id,
              createdByName: r.created_by_name,
              readByUserIds: Array.isArray(r.read_by_user_ids) ? r.read_by_user_ids : [],
              actionStatus: (r.action_status || undefined) as CDONotification['actionStatus'],
              rejectionReason: r.rejection_reason || undefined,
              timestamp: Number(r.timestamp_ms) || Date.now(),
            })),
      feeCutoffs:
        feeCutoffRes.error || !feeCutoffRes.data
          ? []
          : feeCutoffRes.data.map((r) => ({
              id: r.id,
              label: r.label,
              cutoffDate: r.cutoff_date,
              periodStartDate: r.period_start_date || undefined,
              companyId: r.company_id || undefined,
              companyName: r.company_name || 'Consolidado Global',
              totalForecastAtCutoff: Number(r.total_forecast_at_cutoff) || 0,
              totalCumulativeRecognized: Number(r.total_cumulative_recognized) || 0,
              totalPreviouslyCutoff: Number(r.total_previously_cutoff) || 0,
              totalPeriodRecognized: Number(r.total_period_recognized) || 0,
              totalPeriodOfficeExpenses: Number(r.total_period_office_expenses) || 0,
              totalPeriodFeeWithdrawals: Number(r.total_period_fee_withdrawals) || 0,
              netPeriodUtility: Number(r.net_period_utility) || 0,
              projectSnapshots: Array.isArray(r.project_snapshots)
                ? (r.project_snapshots as CDOFeeCutoffProjectSnapshot[])
                : [],
              notes: r.notes || undefined,
              createdByUserId: r.created_by_user_id || undefined,
              createdByName: r.created_by_name || undefined,
              timestamp: Number(r.timestamp_ms) || Date.now(),
            })),
      profilePresets:
        profilePresetRes.error || !profilePresetRes.data
          ? []
          : profilePresetRes.data.map((r, idx) => ({
              id: r.id,
              name: r.name,
              profileLabel: r.profile_label || r.name,
              defaultPosition: r.default_position || undefined,
              role: r.role === 'admin' ? 'admin' : 'administracion',
              accessLevel: r.access_level === 'consulta' ? 'consulta' : 'captura',
              onlyExpensesView: Boolean(r.only_expenses_view),
              autoApproveExpenses: Boolean(r.auto_approve_expenses),
              allowedModules: Array.isArray(r.allowed_modules)
                ? r.allowed_modules.filter((m: unknown) => typeof m === 'string' && m !== 'cdo_resumen')
                : [],
              sortOrder: Number.isFinite(Number(r.sort_order)) ? Number(r.sort_order) : idx,
            })),
    };
  } catch (err) {
    console.error('Supabase fetch error:', err);
    lastSupabaseSyncError =
      err instanceof Error ? err.message : 'Error de red al conectar con Supabase.';
    return null;
  }
}

export async function dbUpsertCompany(c: CODCompany) {
  await upsertRow(
    'cdo_companies',
    {
      id: c.id,
      name: c.name,
      short_name: c.shortName,
      rfc: c.rfc || null,
      logo_url: c.logoUrl || null,
      is_active: c.isActive !== false,
    },
    'Guardar Empresa'
  );
}

export async function dbDeleteCompany(id: string) {
  const res = await supabase.from('cdo_companies').delete().eq('id', id);
  assertOk(res, 'Eliminar Empresa');
}

export async function dbUpsertClient(c: CODClient) {
  await upsertRow(
    'cdo_clients',
    {
      id: c.id,
      name: c.name,
      company_id: c.companyId || null,
      rfc: c.rfc || null,
      contact: c.contact || null,
      is_active: c.isActive !== false,
    },
    'Guardar Cliente'
  );
}

export async function dbDeleteClient(id: string) {
  const res = await supabase.from('cdo_clients').delete().eq('id', id);
  assertOk(res, 'Eliminar Cliente');
}

export async function dbUpsertProject(p: CODCostCenter) {
  await upsertRow(
    'cdo_projects',
    {
      id: p.id,
      name: p.name,
      client_id: p.clientId || null,
      client_name: p.clientName || null,
      company_id: p.companyId || null,
      contract_value: p.contractValue ?? 0,
      estimated_cost_budget: p.estimatedCostBudget ?? 0,
      category_budgets: p.categoryBudgets || {},
      forecast_fee_amount: p.forecastFeeAmount ?? 0,
      forecast_fee_pct: p.forecastFeePct ?? 0,
      fee_withdrawn_amount: p.feeWithdrawnAmount ?? 0,
      is_active: p.isActive !== false,
    },
    'Guardar Proyecto'
  );
}

export async function dbDeleteProject(id: string) {
  const res = await supabase.from('cdo_projects').delete().eq('id', id);
  assertOk(res, 'Eliminar Proyecto');
}

export async function dbUpsertAccount(a: CODAccount) {
  await upsertRow(
    'cdo_accounts',
    {
      id: a.id,
      name: a.name,
      account_number: a.accountNumber || null,
      type: a.type,
      company_id: a.companyId || null,
      initial_balance: a.initialBalance,
      is_active: a.isActive !== false,
    },
    'Guardar Cuenta Bancaria'
  );
}

export async function dbDeleteAccount(id: string) {
  const res = await supabase.from('cdo_accounts').delete().eq('id', id);
  assertOk(res, 'Eliminar Cuenta Bancaria');
}

export async function dbUpsertConcept(c: CODConceptItem) {
  await upsertRow(
    'cdo_concepts',
    {
      id: c.id,
      name: c.name,
      kind: c.kind,
      company_id: c.companyId || null,
      is_active: c.isActive !== false,
    },
    'Guardar Concepto'
  );
}

export async function dbDeleteConcept(id: string) {
  const res = await supabase.from('cdo_concepts').delete().eq('id', id);
  assertOk(res, 'Eliminar Concepto');
}

export async function dbUpsertIncome(i: CODIncome) {
  await upsertRow(
    'cdo_incomes',
    {
      id: i.id,
      mov_number: i.movNumber,
      tracking_folio: i.trackingFolio || null,
      concept: i.concept,
      date: i.date,
      company_id: i.companyId || null,
      company_name: i.companyName,
      client_id: i.clientId || null,
      client_name: i.clientName || null,
      project_id: i.projectId || null,
      project_name: i.projectName || null,
      subtotal: i.subtotal,
      iva: i.iva,
      total: i.total,
      account_id: i.accountId || null,
      account_name: i.accountName,
      invoice_folio: i.invoiceFolio || null,
      receipt_url: i.receiptUrl || null,
      receipt_name: i.receiptName || null,
      is_active: i.isActive !== false,
      timestamp_ms: i.timestamp,
    },
    'Guardar Ingreso'
  );
}

export async function dbDeleteIncome(id: string) {
  const res = await supabase.from('cdo_incomes').delete().eq('id', id);
  assertOk(res, 'Eliminar Ingreso');
}

export async function dbUpsertExpense(e: CODExpense) {
  await upsertRow(
    'cdo_expenses',
    {
      id: e.id,
      mov_number: e.movNumber,
      tracking_folio: e.trackingFolio || null,
      concept: e.concept,
      date: e.date,
      project_id: e.projectId || null,
      project_name: e.projectName,
      client_id: e.clientId || null,
      client_name: e.clientName || null,
      company_id: e.companyId || null,
      company_name: e.companyName,
      subtotal: e.subtotal,
      iva: e.iva,
      total: e.total,
      account_id: e.accountId || null,
      account_name: e.accountName,
      captured_via: e.capturedVia,
      expense_kind: e.expenseKind || 'gasto',
      linked_loan_id: e.linkedLoanId || null,
      funded_by_loan_id: e.fundedByLoanId || null,
      funded_by_loan_name: e.fundedByLoanName || null,
      approval_status: e.approvalStatus || 'autorizado',
      requested_by_user_id: e.requestedByUserId || null,
      requested_by_name: e.requestedByName || null,
      reviewed_by_user_id: e.reviewedByUserId || null,
      reviewed_by_name: e.reviewedByName || null,
      reviewed_at_ms: e.reviewedAt || null,
      rejection_reason: e.rejectionReason || null,
      category: e.category || null,
      contractor_id: e.contractorId || null,
      contractor_name: e.contractorName || null,
      linked_contract_id: e.linkedContractId || null,
      retention_pct: e.retentionPct ?? 0,
      retention_amount: e.retentionAmount ?? 0,
      retention_overridden: Boolean(e.retentionOverridden),
      invoice_folio: e.invoiceFolio || null,
      receipt_url: e.receiptUrl || null,
      receipt_name: e.receiptName || null,
      is_active: e.isActive !== false,
      timestamp_ms: e.timestamp,
    },
    'Guardar Egreso'
  );
}

export async function dbDeleteExpense(id: string) {
  const res = await supabase.from('cdo_expenses').delete().eq('id', id);
  assertOk(res, 'Eliminar Egreso');
}

export async function dbUpsertContractor(c: CODContractor) {
  await upsertRow(
    'cdo_contractors',
    {
      id: c.id,
      name: c.name,
      entity_type: c.entityType || 'contratista',
      specialty: c.specialty || null,
      rfc: c.rfc || null,
      contact: c.contact || null,
      is_active: c.isActive !== false,
    },
    'Guardar Contratista / Proveedor'
  );
}

export async function dbDeleteContractor(id: string) {
  const res = await supabase.from('cdo_contractors').delete().eq('id', id);
  assertOk(res, 'Eliminar Contratista');
}

export async function dbUpsertProjectContract(pc: CODProjectContract) {
  await upsertRow(
    'cdo_project_contracts',
    {
      id: pc.id,
      project_id: pc.projectId,
      project_name: pc.projectName || null,
      contractor_id: pc.contractorId,
      contractor_name: pc.contractorName,
      category: pc.category || 'subcontratos',
      description: pc.description,
      contracted_amount: pc.contractedAmount,
      includes_iva: pc.includesIva !== false,
      retention_pct: pc.retentionPct ?? 0,
      retention_released: Boolean(pc.retentionReleased),
      retention_released_at_ms: pc.retentionReleasedAt || null,
      notes: pc.notes || null,
      is_active: pc.isActive !== false,
      timestamp_ms: pc.timestamp,
    },
    'Guardar Contrato de Obra'
  );
}

export async function dbDeleteProjectContract(id: string) {
  const res = await supabase.from('cdo_project_contracts').delete().eq('id', id);
  assertOk(res, 'Eliminar Contrato de Obra');
}

export async function dbUpsertProjectAdjustment(adj: CODProjectAdjustment) {
  await upsertRow(
    'cdo_project_adjustments',
    {
      id: adj.id,
      project_id: adj.projectId,
      project_name: adj.projectName || null,
      scope: adj.scope,
      category: adj.category || null,
      kind: adj.kind,
      date: adj.date,
      concept: adj.concept,
      amount: adj.amount,
      notes: adj.notes || null,
      is_active: adj.isActive !== false,
      timestamp_ms: adj.timestamp,
    },
    'Guardar Adicional / Deductiva de Obra'
  );
}

export async function dbDeleteProjectAdjustment(id: string) {
  const res = await supabase.from('cdo_project_adjustments').delete().eq('id', id);
  assertOk(res, 'Eliminar Adicional / Deductiva de Obra');
}

export async function dbUpsertContractAdjustment(adj: CODContractAdjustment) {
  await upsertRow(
    'cdo_contract_adjustments',
    {
      id: adj.id,
      contract_id: adj.contractId,
      project_id: adj.projectId,
      contractor_id: adj.contractorId,
      kind: adj.kind,
      date: adj.date,
      concept: adj.concept,
      amount: adj.amount,
      notes: adj.notes || null,
      is_active: adj.isActive !== false,
      timestamp_ms: adj.timestamp,
    },
    'Guardar Adicional / Deductiva de Contrato'
  );
}

export async function dbDeleteContractAdjustment(id: string) {
  const res = await supabase.from('cdo_contract_adjustments').delete().eq('id', id);
  assertOk(res, 'Eliminar Adicional / Deductiva de Contrato');
}

export async function dbUpsertBankTransfer(t: CODBankTransfer) {
  await upsertRow(
    'cdo_bank_transfers',
    {
      id: t.id,
      date: t.date,
      from_account_id: t.fromAccountId || null,
      from_account_name: t.fromAccountName,
      from_company_id: t.fromCompanyId || null,
      from_company_name: t.fromCompanyName,
      to_account_id: t.toAccountId || null,
      to_account_name: t.toAccountName,
      to_company_id: t.toCompanyId || null,
      to_company_name: t.toCompanyName,
      amount: t.amount,
      transfer_kind: t.transferKind || 'traspaso',
      linked_transfer_id: t.linkedTransferId || null,
      reference: t.reference || null,
      concept: t.concept,
      created_by_user_id: t.createdByUserId || null,
      created_by_name: t.createdByName || null,
      is_active: t.isActive !== false,
      timestamp_ms: t.timestamp,
    },
    'Guardar Traspaso Bancario'
  );
}

export async function dbDeleteBankTransfer(id: string) {
  const res = await supabase.from('cdo_bank_transfers').delete().eq('id', id);
  assertOk(res, 'Eliminar Traspaso Bancario');
}

export async function dbUpsertLoanCredit(l: CDOLoanCredit) {
  await upsertRow(
    'cdo_loans_credits',
    {
      id: l.id,
      kind: l.kind,
      title: l.title,
      institution: l.institution,
      card_last4: l.cardLast4 || null,
      date: l.date,
      due_date: l.dueDate || null,
      company_id: l.companyId || null,
      company_name: l.companyName,
      client_id: l.clientId || null,
      client_name: l.clientName || null,
      project_id: l.projectId || null,
      project_name: l.projectName || null,
      account_id: l.accountId || null,
      account_name: l.accountName || null,
      deposit_to_account: Boolean(l.depositToAccount),
      is_universal: Boolean(l.isUniversal),
      original_amount: l.originalAmount,
      paid_amount: l.paidAmount,
      remaining_amount: l.remainingAmount,
      source_expense_id: l.sourceExpenseId || null,
      status: l.status,
      notes: l.notes || null,
      requested_by_user_id: l.requestedByUserId || null,
      requested_by_name: l.requestedByName || null,
      is_active: l.isActive !== false,
      timestamp_ms: l.timestamp,
    },
    'Guardar Préstamo / Crédito'
  );
}

export async function dbDeleteLoanCredit(id: string) {
  const res = await supabase.from('cdo_loans_credits').delete().eq('id', id);
  assertOk(res, 'Eliminar Préstamo / Crédito');
}

export async function dbUpsertNotification(n: CDONotification) {
  await upsertRow(
    'cdo_notifications',
    {
      id: n.id,
      type: n.type,
      target_role: n.targetRole,
      title: n.title,
      message: n.message,
      expense_id: n.expenseId || null,
      loan_id: n.loanId || null,
      tracking_folio: n.trackingFolio || null,
      amount: n.amount ?? null,
      account_name: n.accountName || null,
      company_name: n.companyName || null,
      project_name: n.projectName || null,
      client_name: n.clientName || null,
      expense_kind: n.expenseKind || null,
      created_by_user_id: n.createdByUserId,
      created_by_name: n.createdByName,
      read_by_user_ids: n.readByUserIds,
      action_status: n.actionStatus || null,
      rejection_reason: n.rejectionReason || null,
      timestamp_ms: n.timestamp,
    },
    'Guardar Notificación'
  );
}

export async function dbDeleteNotification(id: string) {
  const res = await supabase.from('cdo_notifications').delete().eq('id', id);
  assertOk(res, 'Eliminar Notificación');
}

export async function dbUpsertUser(u: CDOUser): Promise<CDOUser> {
  const payload: Record<string, unknown> = {
    id: u.id,
    full_name: u.fullName,
    username: u.username,
    password_hash: u.passwordHash,
    role: u.role,
    email: u.email || null,
    phone: u.phone || null,
    position: u.position || null,
    profile_label: u.profileLabel || null,
    allowed_modules: u.allowedModules && u.allowedModules.length > 0 ? u.allowedModules : null,
    allowed_company_ids:
      u.allowedCompanyIds && u.allowedCompanyIds.length > 0 ? u.allowedCompanyIds : null,
    allowed_project_ids:
      u.allowedProjectIds && u.allowedProjectIds.length > 0 ? u.allowedProjectIds : null,
    only_expenses_view: Boolean(u.onlyExpensesView),
    auto_approve_expenses: Boolean(u.autoApproveExpenses),
    access_level: u.accessLevel || 'captura',
    is_active: u.isActive !== false,
  };

  let res = await supabase
    .from('cdo_users')
    .upsert(payload, { onConflict: 'id' })
    .select()
    .single();

  if (res.error && isMissingOptionalColumnError('cdo_users', res.error)) {
    const legacyPayload = { ...payload };
    (OPTIONAL_NEW_COLUMNS.cdo_users || []).forEach((col) => {
      delete legacyPayload[col];
    });
    res = await supabase
      .from('cdo_users')
      .upsert(legacyPayload, { onConflict: 'id' })
      .select()
      .single();
  }

  if (res.error && isMissingIsActiveError(res.error)) {
    if (payload.is_active === false) {
      throw new Error(
        'Guardar Usuario: Ejecuta el SQL de actualización en Supabase para activar la columna is_active.'
      );
    }
    const { is_active: _omit, ...legacyPayload } = payload;
    (OPTIONAL_NEW_COLUMNS.cdo_users || []).forEach((col) => {
      delete legacyPayload[col];
    });
    res = await supabase
      .from('cdo_users')
      .upsert(legacyPayload, { onConflict: 'id' })
      .select()
      .single();
  }

  assertOk(res, 'Guardar Usuario');
  const row = res.data;
  return {
    id: row.id,
    fullName: row.full_name,
    username: row.username,
    passwordHash: row.password_hash,
    role: row.role as 'admin' | 'administracion',
    email: row.email || '',
    phone: row.phone || '',
    position: row.position || '',
    profileLabel: row.profile_label || u.profileLabel,
    allowedModules: Array.isArray(row.allowed_modules) ? row.allowed_modules : u.allowedModules,
    allowedCompanyIds: Array.isArray(row.allowed_company_ids)
      ? row.allowed_company_ids
      : u.allowedCompanyIds,
    allowedProjectIds: Array.isArray(row.allowed_project_ids)
      ? row.allowed_project_ids
      : u.allowedProjectIds,
    onlyExpensesView:
      row.only_expenses_view !== undefined ? Boolean(row.only_expenses_view) : Boolean(u.onlyExpensesView),
    autoApproveExpenses:
      row.auto_approve_expenses !== undefined
        ? Boolean(row.auto_approve_expenses)
        : Boolean(u.autoApproveExpenses),
    accessLevel: row.access_level === 'consulta' ? 'consulta' : u.accessLevel || 'captura',
    isActive: row.is_active !== false,
  };
}

export async function dbDeleteUser(id: string) {
  const res = await supabase.from('cdo_users').delete().eq('id', id);
  assertOk(res, 'Eliminar Usuario');
}

export async function dbUpsertFeeCutoff(c: CDOFeeCutoff) {
  await upsertRow(
    'cdo_fee_cutoffs',
    {
      id: c.id,
      label: c.label,
      cutoff_date: c.cutoffDate,
      period_start_date: c.periodStartDate || null,
      company_id: c.companyId || null,
      company_name: c.companyName,
      total_forecast_at_cutoff: c.totalForecastAtCutoff,
      total_cumulative_recognized: c.totalCumulativeRecognized,
      total_previously_cutoff: c.totalPreviouslyCutoff,
      total_period_recognized: c.totalPeriodRecognized,
      total_period_office_expenses: c.totalPeriodOfficeExpenses,
      total_period_fee_withdrawals: c.totalPeriodFeeWithdrawals,
      net_period_utility: c.netPeriodUtility,
      project_snapshots: c.projectSnapshots,
      notes: c.notes || null,
      created_by_user_id: c.createdByUserId || null,
      created_by_name: c.createdByName || null,
      timestamp_ms: c.timestamp,
    },
    'Guardar Corte de Honorarios'
  );
}

export async function dbDeleteFeeCutoff(id: string) {
  const res = await supabase.from('cdo_fee_cutoffs').delete().eq('id', id);
  assertOk(res, 'Eliminar Corte de Honorarios');
}

export async function dbUpsertProfilePreset(p: CDOProfilePreset) {
  await upsertRow(
    'cdo_profile_presets',
    {
      id: p.id,
      name: p.name,
      profile_label: p.profileLabel,
      default_position: p.defaultPosition || null,
      role: p.role,
      access_level: p.accessLevel,
      only_expenses_view: Boolean(p.onlyExpensesView),
      auto_approve_expenses: Boolean(p.autoApproveExpenses),
      allowed_modules: Array.isArray(p.allowedModules)
        ? p.allowedModules.filter((m) => m !== 'cdo_resumen')
        : [],
      sort_order: p.sortOrder ?? 0,
    },
    'Guardar Perfil Rápido'
  );
}

export async function dbDeleteProfilePreset(id: string) {
  const res = await supabase.from('cdo_profile_presets').delete().eq('id', id);
  assertOk(res, 'Eliminar Perfil Rápido');
}

export async function dbClearMovementsToZero() {
  const results = await Promise.all([
    supabase.from('cdo_notifications').delete().neq('id', ''),
    supabase.from('cdo_loans_credits').delete().neq('id', ''),
    supabase.from('cdo_incomes').delete().neq('id', ''),
    supabase.from('cdo_expenses').delete().neq('id', ''),
    supabase.from('cdo_accounts').update({ initial_balance: 0 }).neq('id', ''),
  ]);
  results.forEach((r, idx) => assertOk(r, `Limpiar movimientos (${idx})`));
  await Promise.all([
    supabase.from('cdo_contract_adjustments').delete().neq('id', ''),
    supabase.from('cdo_project_adjustments').delete().neq('id', ''),
    supabase.from('cdo_project_contracts').delete().neq('id', ''),
    supabase.from('cdo_bank_transfers').delete().neq('id', ''),
    supabase.from('cdo_fee_cutoffs').delete().neq('id', ''),
  ]);
}

export async function dbClearAllDataToZero() {
  const delMovs = await Promise.all([
    supabase.from('cdo_notifications').delete().neq('id', ''),
    supabase.from('cdo_loans_credits').delete().neq('id', ''),
    supabase.from('cdo_incomes').delete().neq('id', ''),
    supabase.from('cdo_expenses').delete().neq('id', ''),
  ]);
  delMovs.forEach((r, idx) => assertOk(r, `Eliminar movimientos (${idx})`));

  await Promise.all([
    supabase.from('cdo_contract_adjustments').delete().neq('id', ''),
    supabase.from('cdo_project_adjustments').delete().neq('id', ''),
    supabase.from('cdo_project_contracts').delete().neq('id', ''),
    supabase.from('cdo_bank_transfers').delete().neq('id', ''),
    supabase.from('cdo_fee_cutoffs').delete().neq('id', ''),
  ]);

  const delRefs = await Promise.all([
    supabase.from('cdo_projects').delete().neq('id', ''),
    supabase.from('cdo_accounts').delete().neq('id', ''),
  ]);
  delRefs.forEach((r, idx) => assertOk(r, `Eliminar proyectos y cuentas (${idx})`));

  await supabase.from('cdo_contractors').delete().neq('id', '');

  const delCats = await Promise.all([
    supabase.from('cdo_clients').delete().neq('id', ''),
    supabase.from('cdo_concepts').delete().neq('id', ''),
  ]);
  delCats.forEach((r, idx) => assertOk(r, `Eliminar clientes y conceptos (${idx})`));

  const delCo = await supabase.from('cdo_companies').delete().neq('id', '');
  assertOk(delCo, 'Eliminar empresas');
}

export async function fetchCDOUsersFromSupabase(): Promise<CDOUser[] | null> {
  try {
    const res = await supabase
      .from('cdo_users')
      .select('*')
      .order('created_at', { ascending: true });
    if (res.error || !res.data) return null;
    return res.data.map((r) => ({
      id: r.id,
      fullName: r.full_name,
      username: r.username,
      passwordHash: r.password_hash,
      role: r.role as 'admin' | 'administracion',
      email: r.email || '',
      phone: r.phone || '',
      position: r.position || '',
      profileLabel: r.profile_label || undefined,
      allowedModules: Array.isArray(r.allowed_modules) ? r.allowed_modules : undefined,
      allowedCompanyIds: Array.isArray(r.allowed_company_ids) ? r.allowed_company_ids : undefined,
      allowedProjectIds: Array.isArray(r.allowed_project_ids) ? r.allowed_project_ids : undefined,
      onlyExpensesView: Boolean(r.only_expenses_view),
      autoApproveExpenses: Boolean(r.auto_approve_expenses),
      accessLevel: r.access_level === 'consulta' ? 'consulta' : 'captura',
      isActive: r.is_active !== false,
    }));
  } catch {
    return null;
  }
}

export async function dbPropagateCompanyName(companyId: string, newName: string) {
  const results = await Promise.all([
    supabase.from('cdo_incomes').update({ company_name: newName }).eq('company_id', companyId),
    supabase.from('cdo_expenses').update({ company_name: newName }).eq('company_id', companyId),
    supabase.from('cdo_loans_credits').update({ company_name: newName }).eq('company_id', companyId),
  ]);
  results.forEach((r, idx) => assertOk(r, `Propagar nombre de Empresa (${idx})`));
  await Promise.all([
    supabase.from('cdo_bank_transfers').update({ from_company_name: newName }).eq('from_company_id', companyId),
    supabase.from('cdo_bank_transfers').update({ to_company_name: newName }).eq('to_company_id', companyId),
  ]);
}

export async function dbPropagateClientName(clientId: string, newName: string) {
  const results = await Promise.all([
    supabase.from('cdo_projects').update({ client_name: newName }).eq('client_id', clientId),
    supabase.from('cdo_incomes').update({ client_name: newName }).eq('client_id', clientId),
    supabase.from('cdo_expenses').update({ client_name: newName }).eq('client_id', clientId),
    supabase.from('cdo_loans_credits').update({ client_name: newName }).eq('client_id', clientId),
  ]);
  results.forEach((r, idx) => assertOk(r, `Propagar nombre de cliente (${idx})`));
}

export async function dbPropagateProjectName(projectId: string, newName: string) {
  const results = await Promise.all([
    supabase.from('cdo_incomes').update({ project_name: newName }).eq('project_id', projectId),
    supabase.from('cdo_expenses').update({ project_name: newName }).eq('project_id', projectId),
    supabase.from('cdo_loans_credits').update({ project_name: newName }).eq('project_id', projectId),
  ]);
  results.forEach((r, idx) => assertOk(r, `Propagar nombre de proyecto (${idx})`));
  await Promise.all([
    supabase.from('cdo_project_contracts').update({ project_name: newName }).eq('project_id', projectId),
    supabase.from('cdo_project_adjustments').update({ project_name: newName }).eq('project_id', projectId),
  ]);
}

export async function dbPropagateContractorName(contractorId: string, newName: string) {
  await Promise.all([
    supabase.from('cdo_expenses').update({ contractor_name: newName }).eq('contractor_id', contractorId),
    supabase
      .from('cdo_project_contracts')
      .update({ contractor_name: newName })
      .eq('contractor_id', contractorId),
  ]);
}

export async function dbPropagateAccountName(accountId: string, newName: string) {
  const results = await Promise.all([
    supabase.from('cdo_incomes').update({ account_name: newName }).eq('account_id', accountId),
    supabase.from('cdo_expenses').update({ account_name: newName }).eq('account_id', accountId),
    supabase.from('cdo_loans_credits').update({ account_name: newName }).eq('account_id', accountId),
  ]);
  results.forEach((r, idx) => assertOk(r, `Propagar nombre de cuenta (${idx})`));
  await Promise.all([
    supabase.from('cdo_bank_transfers').update({ from_account_name: newName }).eq('from_account_id', accountId),
    supabase.from('cdo_bank_transfers').update({ to_account_name: newName }).eq('to_account_id', accountId),
  ]);
}

const REALTIME_TABLES = [
  'cdo_users',
  'cdo_companies',
  'cdo_clients',
  'cdo_contractors',
  'cdo_project_contracts',
  'cdo_bank_transfers',
  'cdo_project_adjustments',
  'cdo_contract_adjustments',
  'cdo_projects',
  'cdo_accounts',
  'cdo_concepts',
  'cdo_incomes',
  'cdo_expenses',
  'cdo_loans_credits',
  'cdo_notifications',
  'cdo_fee_cutoffs',
  'cdo_profile_presets',
] as const;

export function subscribeToCDORealtime(onRemoteChange: () => void): () => void {
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const trigger = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      onRemoteChange();
    }, 450);
  };

  let channel = supabase.channel(`cdo-realtime-${Date.now()}`);
  REALTIME_TABLES.forEach((table) => {
    channel = channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table },
      () => trigger()
    );
  });

  channel.subscribe();

  return () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    void supabase.removeChannel(channel);
  };
}
