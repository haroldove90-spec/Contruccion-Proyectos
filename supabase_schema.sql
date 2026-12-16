-- ============================================================================
-- SUPABASE SQL SCHEMA v3.6 — PROYECTO: eproyectos@appdesignsoftware.com's Project (bxuzrkpfpnuutyvwonmb)
-- Módulos CDO: Resumen (Montos Reales + Honorarios vs. Oficina),
--              Proyectos (Presupuesto por Rubro + Adicionales/Deductivas + Honorarios + Importar Excel),
--              Contratistas y Proveedores (Contratos + Retención Real Editable + Edo. Cta. Individual),
--              Ingresos y Egresos (Folio Mensual + Financiamiento por Préstamo/Tarjeta),
--              Control Bancario y Efectivo (Traspasos y Cruces entre Empresas),
--              Préstamos y Tarjetas (Depósito a Cuenta + Trazabilidad por Obra),
--              Notificaciones, Catálogos (Empresas con Logotipo + Conceptos por Empresa)
--              y Perfil (Perfiles personalizados, Supervisor Solo Egresos y Proyectos asignados)
-- Incluye: Permisos GRANT completos para anon/authenticated (corrige "permission denied").
-- Ejecutar completo en: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Es 100% idempotente: puedes ejecutarlo aunque ya hayas corrido versiones anteriores.
-- ============================================================================

-- 0. USUARIOS, ROLES Y PERMISOS GRANULARES (Admin, Administración, Supervisor, Solo Consulta)
CREATE TABLE IF NOT EXISTS public.cdo_users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'administracion')),
  email TEXT,
  phone TEXT,
  position TEXT,
  profile_label TEXT,
  allowed_modules JSONB,
  allowed_company_ids JSONB,
  allowed_project_ids JSONB,
  only_expenses_view BOOLEAN NOT NULL DEFAULT false,
  auto_approve_expenses BOOLEAN NOT NULL DEFAULT false,
  access_level TEXT NOT NULL DEFAULT 'captura' CHECK (access_level IN ('captura', 'consulta')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. EMPRESAS (Con Logotipo Corporativo opcional para Reportes PDF)
CREATE TABLE IF NOT EXISTS public.cdo_companies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  rfc TEXT,
  logo_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. CLIENTES (Independientes por Empresa)
CREATE TABLE IF NOT EXISTS public.cdo_clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  rfc TEXT,
  contact TEXT,
  company_id TEXT REFERENCES public.cdo_companies(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. PROYECTOS / OBRAS (CENTROS DE COSTOS + PRESUPUESTO POR RUBRO + HONORARIOS)
CREATE TABLE IF NOT EXISTS public.cdo_projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  client_id TEXT REFERENCES public.cdo_clients(id) ON DELETE SET NULL,
  client_name TEXT,
  company_id TEXT REFERENCES public.cdo_companies(id) ON DELETE SET NULL,
  contract_value NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (contract_value >= 0),
  estimated_cost_budget NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (estimated_cost_budget >= 0),
  category_budgets JSONB NOT NULL DEFAULT '{}'::jsonb,
  forecast_fee_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (forecast_fee_amount >= 0),
  forecast_fee_pct NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (forecast_fee_pct >= 0),
  fee_withdrawn_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (fee_withdrawn_amount >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. CUENTAS BANCARIAS Y EFECTIVO (Soporte ilimitado: 8+ cuentas y cajas)
CREATE TABLE IF NOT EXISTS public.cdo_accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  account_number TEXT,
  type TEXT NOT NULL CHECK (type IN ('banco', 'efectivo')),
  company_id TEXT REFERENCES public.cdo_companies(id) ON DELETE SET NULL,
  initial_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. CATÁLOGO DE CONCEPTOS (INGRESOS Y EGRESOS · UNIVERSAL O POR EMPRESA)
CREATE TABLE IF NOT EXISTS public.cdo_concepts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('ingreso', 'egreso')),
  company_id TEXT REFERENCES public.cdo_companies(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. REGISTRO CENTRALIZADO DE INGRESOS (CON FOLIO DE SEGUIMIENTO MENSUAL)
CREATE TABLE IF NOT EXISTS public.cdo_incomes (
  id TEXT PRIMARY KEY,
  mov_number INTEGER NOT NULL,
  tracking_folio TEXT,
  concept TEXT NOT NULL,
  date TEXT NOT NULL,
  company_id TEXT REFERENCES public.cdo_companies(id) ON DELETE SET NULL,
  company_name TEXT NOT NULL,
  client_id TEXT REFERENCES public.cdo_clients(id) ON DELETE SET NULL,
  client_name TEXT,
  project_id TEXT REFERENCES public.cdo_projects(id) ON DELETE SET NULL,
  project_name TEXT,
  subtotal NUMERIC(14, 2) NOT NULL CHECK (subtotal >= 0),
  iva NUMERIC(14, 2) NOT NULL CHECK (iva >= 0),
  total NUMERIC(14, 2) NOT NULL CHECK (total >= 0),
  account_id TEXT REFERENCES public.cdo_accounts(id) ON DELETE SET NULL,
  account_name TEXT NOT NULL,
  invoice_folio TEXT,
  receipt_url TEXT,
  receipt_name TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  timestamp_ms BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. REGISTRO CENTRALIZADO DE EGRESOS (CON FOLIO MENSUAL, AUTORIZACIÓN Y PRÉSTAMOS)
CREATE TABLE IF NOT EXISTS public.cdo_expenses (
  id TEXT PRIMARY KEY,
  mov_number INTEGER NOT NULL,
  tracking_folio TEXT,
  concept TEXT NOT NULL,
  date TEXT NOT NULL,
  project_id TEXT REFERENCES public.cdo_projects(id) ON DELETE SET NULL,
  project_name TEXT NOT NULL,
  client_id TEXT REFERENCES public.cdo_clients(id) ON DELETE SET NULL,
  client_name TEXT,
  company_id TEXT REFERENCES public.cdo_companies(id) ON DELETE SET NULL,
  company_name TEXT NOT NULL,
  subtotal NUMERIC(14, 2) NOT NULL CHECK (subtotal >= 0),
  iva NUMERIC(14, 2) NOT NULL CHECK (iva >= 0),
  total NUMERIC(14, 2) NOT NULL CHECK (total >= 0),
  account_id TEXT REFERENCES public.cdo_accounts(id) ON DELETE SET NULL,
  account_name TEXT NOT NULL,
  captured_via TEXT NOT NULL CHECK (captured_via IN ('Manual', 'WhatsApp OCR')),
  expense_kind TEXT NOT NULL DEFAULT 'gasto' CHECK (expense_kind IN ('gasto', 'prestamo', 'credito_bancario', 'abono_prestamo', 'retiro_honorarios')),
  linked_loan_id TEXT,
  funded_by_loan_id TEXT,
  funded_by_loan_name TEXT,
  approval_status TEXT NOT NULL DEFAULT 'autorizado' CHECK (approval_status IN ('pendiente', 'autorizado', 'rechazado')),
  requested_by_user_id TEXT,
  requested_by_name TEXT,
  reviewed_by_user_id TEXT,
  reviewed_by_name TEXT,
  reviewed_at_ms BIGINT,
  rejection_reason TEXT,
  category TEXT,
  contractor_id TEXT,
  contractor_name TEXT,
  linked_contract_id TEXT,
  retention_pct NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (retention_pct >= 0 AND retention_pct <= 100),
  retention_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (retention_amount >= 0),
  retention_overridden BOOLEAN NOT NULL DEFAULT false,
  invoice_folio TEXT,
  receipt_url TEXT,
  receipt_name TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  timestamp_ms BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7B. CATÁLOGO DE CONTRATISTAS Y PROVEEDORES
CREATE TABLE IF NOT EXISTS public.cdo_contractors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT 'contratista' CHECK (entity_type IN ('contratista', 'proveedor')),
  specialty TEXT,
  rfc TEXT,
  contact TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7C. CONTRATOS Y PRESUPUESTOS POR CONTRATISTA EN CADA OBRA
CREATE TABLE IF NOT EXISTS public.cdo_project_contracts (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES public.cdo_projects(id) ON DELETE CASCADE,
  project_name TEXT,
  contractor_id TEXT NOT NULL REFERENCES public.cdo_contractors(id) ON DELETE CASCADE,
  contractor_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'subcontratos',
  description TEXT NOT NULL,
  contracted_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (contracted_amount >= 0),
  includes_iva BOOLEAN NOT NULL DEFAULT true,
  retention_pct NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (retention_pct >= 0 AND retention_pct <= 100),
  retention_released BOOLEAN NOT NULL DEFAULT false,
  retention_released_at_ms BIGINT,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  timestamp_ms BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7D. TRASPASOS Y PRÉSTAMOS / CRUCES ENTRE UNIDADES DE NEGOCIO (Banco <-> Banco / Efectivo)
CREATE TABLE IF NOT EXISTS public.cdo_bank_transfers (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  from_account_id TEXT REFERENCES public.cdo_accounts(id) ON DELETE SET NULL,
  from_account_name TEXT NOT NULL,
  from_company_id TEXT REFERENCES public.cdo_companies(id) ON DELETE SET NULL,
  from_company_name TEXT NOT NULL,
  to_account_id TEXT REFERENCES public.cdo_accounts(id) ON DELETE SET NULL,
  to_account_name TEXT NOT NULL,
  to_company_id TEXT REFERENCES public.cdo_companies(id) ON DELETE SET NULL,
  to_company_name TEXT NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  transfer_kind TEXT NOT NULL DEFAULT 'traspaso' CHECK (transfer_kind IN ('traspaso', 'prestamo_interunidad', 'devolucion_interunidad')),
  linked_transfer_id TEXT,
  reference TEXT,
  concept TEXT NOT NULL,
  created_by_user_id TEXT,
  created_by_name TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  timestamp_ms BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7E. ADICIONALES Y DEDUCTIVAS AL PRESUPUESTO DE PROYECTO (OBRA)
CREATE TABLE IF NOT EXISTS public.cdo_project_adjustments (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES public.cdo_projects(id) ON DELETE CASCADE,
  project_name TEXT,
  scope TEXT NOT NULL CHECK (scope IN ('venta_cliente', 'costo_obra')),
  category TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('adicional', 'deductiva')),
  date TEXT NOT NULL,
  concept TEXT NOT NULL,
  amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  timestamp_ms BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7F. ADICIONALES Y DEDUCTIVAS A CONTRATOS DE CONTRATISTAS
CREATE TABLE IF NOT EXISTS public.cdo_contract_adjustments (
  id TEXT PRIMARY KEY,
  contract_id TEXT NOT NULL REFERENCES public.cdo_project_contracts(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.cdo_projects(id) ON DELETE CASCADE,
  contractor_id TEXT NOT NULL REFERENCES public.cdo_contractors(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('adicional', 'deductiva')),
  date TEXT NOT NULL,
  concept TEXT NOT NULL,
  amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  timestamp_ms BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. PRÉSTAMOS Y TARJETAS / CRÉDITOS BANCARIOS (Ligados a Proyecto/Cliente y Egresos)
CREATE TABLE IF NOT EXISTS public.cdo_loans_credits (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('prestamo', 'credito_bancario')),
  title TEXT NOT NULL,
  institution TEXT NOT NULL,
  card_last4 TEXT,
  date TEXT NOT NULL,
  due_date TEXT,
  company_id TEXT REFERENCES public.cdo_companies(id) ON DELETE SET NULL,
  company_name TEXT NOT NULL,
  client_id TEXT REFERENCES public.cdo_clients(id) ON DELETE SET NULL,
  client_name TEXT,
  project_id TEXT REFERENCES public.cdo_projects(id) ON DELETE SET NULL,
  project_name TEXT,
  account_id TEXT REFERENCES public.cdo_accounts(id) ON DELETE SET NULL,
  account_name TEXT,
  deposit_to_account BOOLEAN NOT NULL DEFAULT false,
  is_universal BOOLEAN NOT NULL DEFAULT false,
  original_amount NUMERIC(14, 2) NOT NULL CHECK (original_amount >= 0),
  paid_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  remaining_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (remaining_amount >= 0),
  source_expense_id TEXT,
  status TEXT NOT NULL DEFAULT 'activo' CHECK (status IN ('activo', 'liquidado', 'pendiente_autorizacion', 'rechazado')),
  notes TEXT,
  requested_by_user_id TEXT,
  requested_by_name TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  timestamp_ms BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. NOTIFICACIONES Y FLUJO DE AUTORIZACIÓN ENTRE ROLES
CREATE TABLE IF NOT EXISTS public.cdo_notifications (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('solicitud_egreso', 'solicitud_prestamo', 'egreso_autorizado', 'egreso_rechazado')),
  target_role TEXT NOT NULL CHECK (target_role IN ('admin', 'administracion')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  expense_id TEXT,
  loan_id TEXT,
  tracking_folio TEXT,
  amount NUMERIC(14, 2),
  account_name TEXT,
  company_name TEXT,
  project_name TEXT,
  client_name TEXT,
  expense_kind TEXT,
  created_by_user_id TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  read_by_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  action_status TEXT CHECK (action_status IN ('pendiente', 'autorizado', 'rechazado')),
  rejection_reason TEXT,
  timestamp_ms BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. CORTES PERIÓDICOS / MENSUALES DE HONORARIOS EN RESUMEN (Solo Admin)
CREATE TABLE IF NOT EXISTS public.cdo_fee_cutoffs (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  cutoff_date TEXT NOT NULL,
  period_start_date TEXT,
  company_id TEXT REFERENCES public.cdo_companies(id) ON DELETE SET NULL,
  company_name TEXT NOT NULL DEFAULT 'Consolidado Global',
  total_forecast_at_cutoff NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_cumulative_recognized NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_previously_cutoff NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_period_recognized NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_period_office_expenses NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_period_fee_withdrawals NUMERIC(14, 2) NOT NULL DEFAULT 0,
  net_period_utility NUMERIC(14, 2) NOT NULL DEFAULT 0,
  project_snapshots JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  created_by_user_id TEXT,
  created_by_name TEXT,
  timestamp_ms BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. PERFILES RÁPIDOS EDITABLES (Personalizables desde Mi Perfil — Solo Admin)
CREATE TABLE IF NOT EXISTS public.cdo_profile_presets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  profile_label TEXT NOT NULL,
  default_position TEXT,
  role TEXT NOT NULL DEFAULT 'administracion' CHECK (role IN ('admin', 'administracion')),
  access_level TEXT NOT NULL DEFAULT 'captura' CHECK (access_level IN ('captura', 'consulta')),
  only_expenses_view BOOLEAN NOT NULL DEFAULT false,
  auto_approve_expenses BOOLEAN NOT NULL DEFAULT false,
  allowed_modules JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- MIGRACIÓN IDEMPOTENTE (Agrega columnas nuevas a tablas existentes sin borrar datos)
-- ============================================================================
ALTER TABLE public.cdo_users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cdo_companies ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cdo_clients ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cdo_projects ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cdo_accounts ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cdo_concepts ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cdo_incomes ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cdo_loans_credits ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS client_id TEXT REFERENCES public.cdo_clients(id) ON DELETE SET NULL;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS client_name TEXT;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS expense_kind TEXT NOT NULL DEFAULT 'gasto';
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS linked_loan_id TEXT;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'autorizado';
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS requested_by_user_id TEXT;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS requested_by_name TEXT;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS reviewed_by_user_id TEXT;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS reviewed_by_name TEXT;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS reviewed_at_ms BIGINT;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS contractor_id TEXT REFERENCES public.cdo_contractors(id) ON DELETE SET NULL;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS contractor_name TEXT;
ALTER TABLE public.cdo_contractors ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cdo_projects ADD COLUMN IF NOT EXISTS contract_value NUMERIC(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.cdo_projects ADD COLUMN IF NOT EXISTS estimated_cost_budget NUMERIC(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.cdo_projects ADD COLUMN IF NOT EXISTS category_budgets JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.cdo_incomes ADD COLUMN IF NOT EXISTS tracking_folio TEXT;
ALTER TABLE public.cdo_incomes ADD COLUMN IF NOT EXISTS invoice_folio TEXT;
ALTER TABLE public.cdo_incomes ADD COLUMN IF NOT EXISTS receipt_url TEXT;
ALTER TABLE public.cdo_incomes ADD COLUMN IF NOT EXISTS receipt_name TEXT;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS tracking_folio TEXT;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS linked_contract_id TEXT;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS retention_pct NUMERIC(5, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS retention_amount NUMERIC(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS retention_overridden BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS invoice_folio TEXT;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS receipt_url TEXT;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS receipt_name TEXT;
ALTER TABLE public.cdo_notifications ADD COLUMN IF NOT EXISTS tracking_folio TEXT;
ALTER TABLE public.cdo_project_contracts ADD COLUMN IF NOT EXISTS includes_iva BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cdo_project_contracts ADD COLUMN IF NOT EXISTS retention_pct NUMERIC(5, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.cdo_project_contracts ADD COLUMN IF NOT EXISTS retention_released BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.cdo_project_contracts ADD COLUMN IF NOT EXISTS retention_released_at_ms BIGINT;
ALTER TABLE public.cdo_project_contracts ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cdo_bank_transfers ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cdo_bank_transfers ADD COLUMN IF NOT EXISTS transfer_kind TEXT NOT NULL DEFAULT 'traspaso';
ALTER TABLE public.cdo_bank_transfers ADD COLUMN IF NOT EXISTS linked_transfer_id TEXT;
ALTER TABLE public.cdo_project_adjustments ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cdo_contract_adjustments ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- Migraciones v3.5 (Permisos granulares, Proveedores, Préstamos a Cuenta y Gastos financiados)
ALTER TABLE public.cdo_users ADD COLUMN IF NOT EXISTS allowed_modules JSONB;
ALTER TABLE public.cdo_users ADD COLUMN IF NOT EXISTS allowed_company_ids JSONB;
ALTER TABLE public.cdo_users ADD COLUMN IF NOT EXISTS access_level TEXT NOT NULL DEFAULT 'captura';
ALTER TABLE public.cdo_contractors ADD COLUMN IF NOT EXISTS entity_type TEXT NOT NULL DEFAULT 'contratista';
ALTER TABLE public.cdo_loans_credits ADD COLUMN IF NOT EXISTS deposit_to_account BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS funded_by_loan_id TEXT;
ALTER TABLE public.cdo_expenses ADD COLUMN IF NOT EXISTS funded_by_loan_name TEXT;

-- Migraciones v3.6 (Logotipo por Empresa, Honorarios en Proyectos, Perfil Supervisor / Proyectos asignados y Conceptos por Empresa)
ALTER TABLE public.cdo_companies ADD COLUMN IF NOT EXISTS logo_url TEXT;
ALTER TABLE public.cdo_projects ADD COLUMN IF NOT EXISTS forecast_fee_amount NUMERIC(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.cdo_projects ADD COLUMN IF NOT EXISTS forecast_fee_pct NUMERIC(6, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.cdo_projects ADD COLUMN IF NOT EXISTS fee_withdrawn_amount NUMERIC(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.cdo_users ADD COLUMN IF NOT EXISTS profile_label TEXT;
ALTER TABLE public.cdo_users ADD COLUMN IF NOT EXISTS only_expenses_view BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.cdo_users ADD COLUMN IF NOT EXISTS allowed_project_ids JSONB;
ALTER TABLE public.cdo_concepts ADD COLUMN IF NOT EXISTS company_id TEXT REFERENCES public.cdo_companies(id) ON DELETE SET NULL;

-- Migraciones v3.7 (Clientes por Empresa, Tarjetas Universales, Solo Notificar y Retiro de Honorarios)
ALTER TABLE public.cdo_clients ADD COLUMN IF NOT EXISTS company_id TEXT REFERENCES public.cdo_companies(id) ON DELETE SET NULL;
ALTER TABLE public.cdo_loans_credits ADD COLUMN IF NOT EXISTS is_universal BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.cdo_users ADD COLUMN IF NOT EXISTS auto_approve_expenses BOOLEAN NOT NULL DEFAULT false;

-- Actualizar restricción CHECK de expense_kind para permitir 'retiro_honorarios'
ALTER TABLE public.cdo_expenses DROP CONSTRAINT IF EXISTS cdo_expenses_expense_kind_check;
ALTER TABLE public.cdo_expenses ADD CONSTRAINT cdo_expenses_expense_kind_check
  CHECK (expense_kind IN ('gasto', 'prestamo', 'credito_bancario', 'abono_prestamo', 'retiro_honorarios'));

CREATE INDEX IF NOT EXISTS idx_cdo_clients_company ON public.cdo_clients(company_id);

-- Migraciones v3.9 (Auto-asignación inteligente de company_id a clientes antiguos sin Empresa fija)
UPDATE public.cdo_clients cli
SET company_id = inferred.company_id
FROM (
  SELECT DISTINCT ON (client_id) client_id, company_id
  FROM (
    SELECT client_id, company_id, 1 AS priority
    FROM public.cdo_projects
    WHERE client_id IS NOT NULL AND company_id IS NOT NULL
    UNION ALL
    SELECT client_id, company_id, 2 AS priority
    FROM public.cdo_incomes
    WHERE client_id IS NOT NULL AND company_id IS NOT NULL
    UNION ALL
    SELECT client_id, company_id, 3 AS priority
    FROM public.cdo_expenses
    WHERE client_id IS NOT NULL AND company_id IS NOT NULL
  ) src
  ORDER BY client_id, priority
) inferred
WHERE cli.id = inferred.client_id
  AND cli.company_id IS NULL;

-- ============================================================================
-- ÍNDICES PARA CONSULTAS Y BÚSQUEDA AVANZADA RÁPIDA
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_cdo_users_username ON public.cdo_users(username);
CREATE INDEX IF NOT EXISTS idx_cdo_incomes_company ON public.cdo_incomes(company_id);
CREATE INDEX IF NOT EXISTS idx_cdo_incomes_account ON public.cdo_incomes(account_id);
CREATE INDEX IF NOT EXISTS idx_cdo_incomes_date ON public.cdo_incomes(date);
CREATE INDEX IF NOT EXISTS idx_cdo_incomes_folio ON public.cdo_incomes(invoice_folio);
CREATE INDEX IF NOT EXISTS idx_cdo_incomes_tracking_folio ON public.cdo_incomes(tracking_folio);
CREATE INDEX IF NOT EXISTS idx_cdo_expenses_company ON public.cdo_expenses(company_id);
CREATE INDEX IF NOT EXISTS idx_cdo_expenses_account ON public.cdo_expenses(account_id);
CREATE INDEX IF NOT EXISTS idx_cdo_expenses_project ON public.cdo_expenses(project_id);
CREATE INDEX IF NOT EXISTS idx_cdo_expenses_date ON public.cdo_expenses(date);
CREATE INDEX IF NOT EXISTS idx_cdo_expenses_folio ON public.cdo_expenses(invoice_folio);
CREATE INDEX IF NOT EXISTS idx_cdo_expenses_tracking_folio ON public.cdo_expenses(tracking_folio);
CREATE INDEX IF NOT EXISTS idx_cdo_expenses_status ON public.cdo_expenses(approval_status);
CREATE INDEX IF NOT EXISTS idx_cdo_expenses_category ON public.cdo_expenses(category);
CREATE INDEX IF NOT EXISTS idx_cdo_expenses_contractor ON public.cdo_expenses(contractor_id);
CREATE INDEX IF NOT EXISTS idx_cdo_expenses_linked_contract ON public.cdo_expenses(linked_contract_id);
CREATE INDEX IF NOT EXISTS idx_cdo_expenses_funded_loan ON public.cdo_expenses(funded_by_loan_id);
CREATE INDEX IF NOT EXISTS idx_cdo_contracts_project ON public.cdo_project_contracts(project_id);
CREATE INDEX IF NOT EXISTS idx_cdo_contracts_contractor ON public.cdo_project_contracts(contractor_id);
CREATE INDEX IF NOT EXISTS idx_cdo_proj_adj_project ON public.cdo_project_adjustments(project_id);
CREATE INDEX IF NOT EXISTS idx_cdo_proj_adj_scope ON public.cdo_project_adjustments(scope);
CREATE INDEX IF NOT EXISTS idx_cdo_contract_adj_contract ON public.cdo_contract_adjustments(contract_id);
CREATE INDEX IF NOT EXISTS idx_cdo_contract_adj_project ON public.cdo_contract_adjustments(project_id);
CREATE INDEX IF NOT EXISTS idx_cdo_loans_project ON public.cdo_loans_credits(project_id);
CREATE INDEX IF NOT EXISTS idx_cdo_loans_client ON public.cdo_loans_credits(client_id);
CREATE INDEX IF NOT EXISTS idx_cdo_notifications_role ON public.cdo_notifications(target_role);
CREATE INDEX IF NOT EXISTS idx_cdo_transfers_from ON public.cdo_bank_transfers(from_account_id);
CREATE INDEX IF NOT EXISTS idx_cdo_transfers_to ON public.cdo_bank_transfers(to_account_id);
CREATE INDEX IF NOT EXISTS idx_cdo_transfers_date ON public.cdo_bank_transfers(date);
CREATE INDEX IF NOT EXISTS idx_cdo_transfers_kind ON public.cdo_bank_transfers(transfer_kind);
CREATE INDEX IF NOT EXISTS idx_cdo_transfers_linked ON public.cdo_bank_transfers(linked_transfer_id);
CREATE INDEX IF NOT EXISTS idx_cdo_fee_cutoffs_date ON public.cdo_fee_cutoffs(cutoff_date);
CREATE INDEX IF NOT EXISTS idx_cdo_fee_cutoffs_company ON public.cdo_fee_cutoffs(company_id);

-- ============================================================================
-- VISTAS EN TIEMPO REAL (SOLO REGISTROS ACTIVOS Y EGRESOS AUTORIZADOS)
-- ============================================================================
DROP VIEW IF EXISTS public.cdo_resumen_sa_view;
DROP VIEW IF EXISTS public.cdo_bank_balances_view;

CREATE OR REPLACE VIEW public.cdo_bank_balances_view AS
SELECT
  a.id,
  a.name AS cuenta_banco,
  a.account_number,
  a.type AS tipo,
  c.name AS empresa,
  a.initial_balance AS saldo_inicial,
  COALESCE(inc.total_ingresos, 0) AS total_ingresos,
  COALESCE(lnd.total_prestamos_recibidos, 0) AS total_prestamos_recibidos,
  COALESCE(egr.total_egresos, 0) AS total_egresos,
  COALESCE(tin.total_traspasos_entrada, 0) AS total_traspasos_entrada,
  COALESCE(tout.total_traspasos_salida, 0) AS total_traspasos_salida,
  (
    a.initial_balance
    + COALESCE(inc.total_ingresos, 0)
    + COALESCE(lnd.total_prestamos_recibidos, 0)
    - COALESCE(egr.total_egresos, 0)
    + COALESCE(tin.total_traspasos_entrada, 0)
    - COALESCE(tout.total_traspasos_salida, 0)
  ) AS saldo_actual
FROM public.cdo_accounts a
LEFT JOIN public.cdo_companies c ON c.id = a.company_id
LEFT JOIN (
  SELECT account_id, SUM(total) AS total_ingresos
  FROM public.cdo_incomes
  WHERE is_active = true
  GROUP BY account_id
) inc ON inc.account_id = a.id
LEFT JOIN (
  SELECT account_id, SUM(original_amount) AS total_prestamos_recibidos
  FROM public.cdo_loans_credits
  WHERE is_active = true
    AND deposit_to_account = true
    AND source_expense_id IS NULL
    AND status IN ('activo', 'liquidado')
  GROUP BY account_id
) lnd ON lnd.account_id = a.id
LEFT JOIN (
  SELECT account_id, SUM(total) AS total_egresos
  FROM public.cdo_expenses
  WHERE approval_status = 'autorizado' AND is_active = true AND account_id IS NOT NULL
  GROUP BY account_id
) egr ON egr.account_id = a.id
LEFT JOIN (
  SELECT to_account_id AS account_id, SUM(amount) AS total_traspasos_entrada
  FROM public.cdo_bank_transfers
  WHERE is_active = true
  GROUP BY to_account_id
) tin ON tin.account_id = a.id
LEFT JOIN (
  SELECT from_account_id AS account_id, SUM(amount) AS total_traspasos_salida
  FROM public.cdo_bank_transfers
  WHERE is_active = true
  GROUP BY from_account_id
) tout ON tout.account_id = a.id
WHERE a.is_active = true;

CREATE OR REPLACE VIEW public.cdo_resumen_sa_view AS
SELECT
  c.id AS company_id,
  c.name AS sociedad_anonima,
  COALESCE(inc.total_ingresos, 0) AS total_ingresos,
  COALESCE(egr.total_egresos, 0) AS total_egresos,
  (COALESCE(inc.total_ingresos, 0) - COALESCE(egr.total_egresos, 0)) AS flujo_caja_neto,
  COALESCE(b.saldo_bancos, 0) AS saldo_bancos_y_efectivo
FROM public.cdo_companies c
LEFT JOIN (
  SELECT company_id, SUM(total) AS total_ingresos
  FROM public.cdo_incomes
  WHERE is_active = true
  GROUP BY company_id
) inc ON inc.company_id = c.id
LEFT JOIN (
  SELECT company_id, SUM(total) AS total_egresos
  FROM public.cdo_expenses
  WHERE approval_status = 'autorizado' AND is_active = true
  GROUP BY company_id
) egr ON egr.company_id = c.id
LEFT JOIN (
  SELECT a.company_id, SUM(v.saldo_actual) AS saldo_bancos
  FROM public.cdo_accounts a
  JOIN public.cdo_bank_balances_view v ON v.id = a.id
  WHERE a.is_active = true
  GROUP BY a.company_id
) b ON b.company_id = c.id
WHERE c.is_active = true;

-- ============================================================================
-- PERMISOS GRANT EXPLÍCITOS PARA ROLES anon Y authenticated
-- (CORRIGE DEFINITIVAMENTE EL ERROR "permission denied for table cdo_expenses")
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO anon, authenticated;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) Y POLÍTICAS EN LAS 15 TABLAS
-- ============================================================================
ALTER TABLE public.cdo_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_concepts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_incomes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_contractors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_project_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_bank_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_project_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_contract_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_loans_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_fee_cutoffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdo_profile_presets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cdo_users_all" ON public.cdo_users;
CREATE POLICY "cdo_users_all" ON public.cdo_users FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_companies_all" ON public.cdo_companies;
CREATE POLICY "cdo_companies_all" ON public.cdo_companies FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_clients_all" ON public.cdo_clients;
CREATE POLICY "cdo_clients_all" ON public.cdo_clients FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_projects_all" ON public.cdo_projects;
CREATE POLICY "cdo_projects_all" ON public.cdo_projects FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_accounts_all" ON public.cdo_accounts;
CREATE POLICY "cdo_accounts_all" ON public.cdo_accounts FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_concepts_all" ON public.cdo_concepts;
CREATE POLICY "cdo_concepts_all" ON public.cdo_concepts FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_incomes_all" ON public.cdo_incomes;
CREATE POLICY "cdo_incomes_all" ON public.cdo_incomes FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_expenses_all" ON public.cdo_expenses;
CREATE POLICY "cdo_expenses_all" ON public.cdo_expenses FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_contractors_all" ON public.cdo_contractors;
CREATE POLICY "cdo_contractors_all" ON public.cdo_contractors FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_project_contracts_all" ON public.cdo_project_contracts;
CREATE POLICY "cdo_project_contracts_all" ON public.cdo_project_contracts FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_bank_transfers_all" ON public.cdo_bank_transfers;
CREATE POLICY "cdo_bank_transfers_all" ON public.cdo_bank_transfers FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_project_adjustments_all" ON public.cdo_project_adjustments;
CREATE POLICY "cdo_project_adjustments_all" ON public.cdo_project_adjustments FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_contract_adjustments_all" ON public.cdo_contract_adjustments;
CREATE POLICY "cdo_contract_adjustments_all" ON public.cdo_contract_adjustments FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_loans_credits_all" ON public.cdo_loans_credits;
CREATE POLICY "cdo_loans_credits_all" ON public.cdo_loans_credits FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_notifications_all" ON public.cdo_notifications;
CREATE POLICY "cdo_notifications_all" ON public.cdo_notifications FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_fee_cutoffs_all" ON public.cdo_fee_cutoffs;
CREATE POLICY "cdo_fee_cutoffs_all" ON public.cdo_fee_cutoffs FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cdo_profile_presets_all" ON public.cdo_profile_presets;
CREATE POLICY "cdo_profile_presets_all" ON public.cdo_profile_presets FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- ============================================================================
-- USUARIOS BASE (Mantiene tus credenciales sin sobrescribir datos actualizados)
-- ============================================================================
INSERT INTO public.cdo_users (id, full_name, username, password_hash, role, position, is_active) VALUES
  ('usr-luis', 'Luis Treviño', 'luis_trevi', encode(sha256(convert_to('Chevropar#1970', 'UTF8')), 'hex'), 'admin', 'Director / Admin', true),
  ('usr-contadora', 'Contadora General', 'contadora', encode(sha256(convert_to('Contadora_123', 'UTF8')), 'hex'), 'administracion', 'Administración y Contabilidad', true),
  ('usr-harold', 'Harold Anguiano', 'haroldo90', encode(sha256(convert_to('Chevropar#1970', 'UTF8')), 'hex'), 'admin', 'Socio / Admin', true)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- ACTIVACIÓN DE SUPABASE REALTIME EN LAS 15 TABLAS (IDEMPOTENTE)
-- Permite sincronización instantánea entre múltiples usuarios y dispositivos
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'cdo_users',
    'cdo_companies',
    'cdo_clients',
    'cdo_projects',
    'cdo_accounts',
    'cdo_concepts',
    'cdo_incomes',
    'cdo_expenses',
    'cdo_contractors',
    'cdo_project_contracts',
    'cdo_bank_transfers',
    'cdo_project_adjustments',
    'cdo_contract_adjustments',
    'cdo_loans_credits',
    'cdo_notifications',
    'cdo_fee_cutoffs',
    'cdo_profile_presets'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;

-- ============================================================================
-- LIMPIEZA TOTAL DE DATOS DE MUESTRA (OPCIONAL - También disponible desde la app)
-- Descomenta las siguientes líneas si deseas vaciar todo de inmediato desde SQL:
-- ============================================================================
-- DELETE FROM public.cdo_notifications;
-- DELETE FROM public.cdo_contract_adjustments;
-- DELETE FROM public.cdo_project_adjustments;
-- DELETE FROM public.cdo_bank_transfers;
-- DELETE FROM public.cdo_project_contracts;
-- DELETE FROM public.cdo_loans_credits;
-- DELETE FROM public.cdo_expenses;
-- DELETE FROM public.cdo_incomes;
-- DELETE FROM public.cdo_contractors;
-- DELETE FROM public.cdo_projects;
-- DELETE FROM public.cdo_accounts;
-- DELETE FROM public.cdo_clients;
-- DELETE FROM public.cdo_concepts;
-- DELETE FROM public.cdo_companies;
