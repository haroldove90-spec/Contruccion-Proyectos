import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  useCOD,
  CODCostCenter,
  ExpenseCategory,
  EXPENSE_CATEGORY_LABELS,
  sanitizeCategoryBudgets,
} from '../context/CODContext';
import {
  X,
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';

interface ProjectExcelImportModalProps {
  project: CODCostCenter;
  onClose: () => void;
}

interface ParsedBudgetRow {
  category: ExpenseCategory;
  amount: number;
}

interface ParsedIncomeRow {
  date: string;
  concept: string;
  total: number;
  taxExempt: boolean;
  invoiceFolio?: string;
  accountHint?: string;
}

interface ParsedExpenseRow {
  date: string;
  category: ExpenseCategory;
  concept: string;
  contractorName?: string;
  total: number;
  taxExempt: boolean;
  invoiceFolio?: string;
  accountHint?: string;
}

interface ParsedContractRow {
  contractorName: string;
  entityType: 'contratista' | 'proveedor';
  category: ExpenseCategory;
  description: string;
  amount: number;
  retentionPct: number;
  notes?: string;
}

interface ParsedWorkbook {
  filename: string;
  budgets: ParsedBudgetRow[];
  forecastFeeAmount?: number;
  incomes: ParsedIncomeRow[];
  expenses: ParsedExpenseRow[];
  contracts: ParsedContractRow[];
  warnings: string[];
}

const fmt = (n: number) =>
  n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function normalizeText(v: unknown): string {
  return String(v ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function parseNumber(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const cleaned = String(v ?? '')
    .replace(/[$,\s]/g, '')
    .trim();
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseDateISO(v: unknown, fallbackISO: string): string {
  if (typeof v === 'number' && v > 25000 && v < 80000) {
    // Excel serial date
    const utcDays = Math.floor(v - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  const s = String(v ?? '').trim();
  if (!s) return fallbackISO;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const mon = dmy[2].padStart(2, '0');
    const yr = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${yr}-${mon}-${day}`;
  }
  return fallbackISO;
}

function parseYesNo(v: unknown, defaultVal = true): boolean {
  const s = normalizeText(v);
  if (!s) return defaultVal;
  if (['no', 'n', '0', 'false', 'exento', 'sin iva', 'sin'].includes(s)) return false;
  if (['si', 's', '1', 'true', 'con iva', 'iva'].includes(s)) return true;
  return defaultVal;
}

function matchExpenseCategory(v: unknown): ExpenseCategory | null {
  const s = normalizeText(v);
  if (!s) return null;
  if (s.includes('mano') || s.includes('nomina') || s.includes('destajo')) return 'mano_obra';
  if (s.includes('material') || s.includes('insumo') || s.includes('acero') || s.includes('concreto')) return 'material';
  if (s.includes('subcontrat')) return 'subcontratos';
  if (s.includes('maquin') || s.includes('equipo') || s.includes('renta')) return 'maquinaria';
  if (s.includes('flete') || s.includes('acarreo') || s.includes('transporte')) return 'fletes';
  if (s.includes('indirect') || s.includes('permiso') || s.includes('tramite') || s.includes('licencia')) return 'indirectos';
  if (s.includes('otro') || s.includes('vario')) return 'otros';
  return null;
}

function getRowField(row: Record<string, unknown>, candidates: string[]): unknown {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const normCand = normalizeText(cand);
    const found = keys.find((k) => normalizeText(k).includes(normCand));
    if (found !== undefined && row[found] !== '' && row[found] !== undefined && row[found] !== null) {
      return row[found];
    }
  }
  return undefined;
}

function findSheet(wb: XLSX.WorkBook, keywords: string[]): XLSX.WorkSheet | null {
  for (const name of wb.SheetNames) {
    const norm = normalizeText(name);
    if (keywords.some((kw) => norm.includes(kw))) {
      return wb.Sheets[name];
    }
  }
  return null;
}

export function downloadProjectImportTemplate(projectName: string): void {
  const wb = XLSX.utils.book_new();
  const today = new Date().toISOString().slice(0, 10);

  const wsGuide = XLSX.utils.aoa_to_sheet([
    ['PLANTILLA OFICIAL DE IMPORTACION DE PROYECTO · CDO v3.6'],
    [`Proyecto destino sugerido: ${projectName}`],
    [],
    ['INSTRUCCIONES RAPIDAS:'],
    ['1. Llena unicamente las hojas que necesites importar (puedes dejar vacias las que no uses).'],
    ['2. Respeta los encabezados de la fila 1 de cada hoja y elimina o reemplaza las filas de ejemplo.'],
    ['3. Formato de fecha recomendado: AAAA-MM-DD (ejemplo: 2026-04-15) o DD/MM/AAAA.'],
    ['4. Rubros validos: Mano de Obra, Materiales e Insumos, Subcontratos, Maquinaria y Equipo, Indirectos de Obra, Permisos y Tramites, Otros Gastos de Obra.'],
    ['5. En la columna Lleva_IVA escribe SI (desglosa IVA 16%) o NO (monto real exento sin IVA).'],
    ['6. Guarda el archivo en formato .xlsx y subelo desde Proyectos > Importar Excel.'],
  ]);
  wsGuide['!cols'] = [{ wch: 105 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Instrucciones');

  const wsBudget = XLSX.utils.aoa_to_sheet([
    ['Rubro', 'Presupuesto_Base'],
    ['Mano de Obra', 0],
    ['Materiales e Insumos', 0],
    ['Subcontratos', 0],
    ['Maquinaria y Equipo', 0],
    ['Indirectos de Obra', 0],
    ['Permisos y Tramites', 0],
    ['Otros Gastos de Obra', 0],
    ['Honorario Pronosticado (Opcional)', 0],
  ]);
  wsBudget['!cols'] = [{ wch: 34 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsBudget, 'Presupuesto_Rubros');

  const wsIncomes = XLSX.utils.aoa_to_sheet([
    ['Fecha', 'Concepto', 'Monto_Total', 'Lleva_IVA', 'Factura_Ref', 'Cuenta_Banco_o_Efectivo'],
    [today, 'Anticipo de obra (Ejemplo - reemplazar)', 0, 'SI', 'FAC-001', ''],
  ]);
  wsIncomes['!cols'] = [
    { wch: 14 },
    { wch: 36 },
    { wch: 16 },
    { wch: 12 },
    { wch: 16 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, wsIncomes, 'Ingresos');

  const wsExpenses = XLSX.utils.aoa_to_sheet([
    [
      'Fecha',
      'Rubro',
      'Concepto',
      'Contratista_o_Proveedor',
      'Monto_Total',
      'Lleva_IVA',
      'Factura_Ref',
      'Cuenta_Banco_o_Efectivo',
    ],
    [
      today,
      'Materiales e Insumos',
      'Compra de cemento y varilla (Ejemplo - reemplazar)',
      'Proveedor Materiales A',
      0,
      'SI',
      'REM-101',
      '',
    ],
  ]);
  wsExpenses['!cols'] = [
    { wch: 14 },
    { wch: 24 },
    { wch: 36 },
    { wch: 26 },
    { wch: 16 },
    { wch: 12 },
    { wch: 16 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, wsExpenses, 'Egresos');

  const wsContracts = XLSX.utils.aoa_to_sheet([
    [
      'Nombre',
      'Tipo',
      'Rubro',
      'Concepto_Contrato',
      'Monto_Contratado',
      'Porcentaje_Retencion',
      'Notas',
    ],
    [
      'Contratista Electrico A',
      'Contratista',
      'Subcontratos',
      'Instalacion electrica general (Ejemplo - reemplazar)',
      0,
      5,
      'Fondo garantia 5%',
    ],
  ]);
  wsContracts['!cols'] = [
    { wch: 26 },
    { wch: 14 },
    { wch: 22 },
    { wch: 36 },
    { wch: 18 },
    { wch: 20 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsContracts, 'Contratistas_Proveedores');

  const safeName = projectName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 28) || 'Proyecto';
  XLSX.writeFile(wb, `Plantilla_Importacion_${safeName}.xlsx`);
}

export const ProjectExcelImportModal: React.FC<ProjectExcelImportModalProps> = ({
  project,
  onClose,
}) => {
  const {
    visibleCompanies,
    accounts,
    contractors,
    selectedCompanyFilter,
    isExpensesOnlyUser,
    updateCostCenter,
    addContractor,
    addProjectContract,
    addIncome,
    addExpense,
  } = useCOD();

  const resolvedCompanyId = useMemo(() => {
    if (project.companyId) return project.companyId;
    if (selectedCompanyFilter !== 'ALL') return selectedCompanyFilter;
    return visibleCompanies.find((c) => c.isActive !== false)?.id || '';
  }, [project.companyId, selectedCompanyFilter, visibleCompanies]);

  const companyAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.isActive !== false &&
          (!resolvedCompanyId || a.companyId === resolvedCompanyId)
      ),
    [accounts, resolvedCompanyId]
  );

  const [defaultAccountId, setDefaultAccountId] = useState(companyAccounts[0]?.id || '');
  const [parsed, setParsed] = useState<ParsedWorkbook | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importFlags, setImportFlags] = useState({
    budgets: true,
    incomes: !isExpensesOnlyUser,
    expenses: true,
    contracts: true,
  });
  const [importDoneSummary, setImportDoneSummary] = useState<string | null>(null);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setParseError(null);
    setImportDoneSummary(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const today = new Date().toISOString().slice(0, 10);
      const warnings: string[] = [];

      // 1. Budgets sheet
      const budgets: ParsedBudgetRow[] = [];
      let forecastFeeAmount: number | undefined;
      const budgetSheet = findSheet(wb, ['presupuesto', 'rubro']);
      if (budgetSheet) {
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(budgetSheet, { defval: '' });
        rows.forEach((r) => {
          const label = String(getRowField(r, ['rubro', 'categoria', 'concepto']) || '').trim();
          const amount = parseNumber(getRowField(r, ['presupuesto', 'monto', 'importe']));
          if (!label || amount <= 0) return;
          if (normalizeText(label).includes('honorario')) {
            forecastFeeAmount = amount;
            return;
          }
          const cat = matchExpenseCategory(label);
          if (cat) {
            budgets.push({ category: cat, amount });
          } else {
            warnings.push(`Presupuesto: no se reconoció el rubro "${label}".`);
          }
        });
      }

      // 2. Incomes sheet
      const incomes: ParsedIncomeRow[] = [];
      const incSheet = findSheet(wb, ['ingreso', 'cobro']);
      if (incSheet && !isExpensesOnlyUser) {
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(incSheet, { defval: '' });
        rows.forEach((r) => {
          const concept = String(getRowField(r, ['concepto', 'descripcion']) || '').trim();
          const total = parseNumber(getRowField(r, ['monto', 'total', 'importe']));
          if (!concept || total <= 0) return;
          incomes.push({
            date: parseDateISO(getRowField(r, ['fecha']), today),
            concept,
            total,
            taxExempt: !parseYesNo(getRowField(r, ['iva']), true),
            invoiceFolio: String(getRowField(r, ['factura', 'folio', 'ref']) || '').trim() || undefined,
            accountHint: String(getRowField(r, ['cuenta', 'banco', 'efectivo']) || '').trim() || undefined,
          });
        });
      }

      // 3. Expenses sheet
      const expenses: ParsedExpenseRow[] = [];
      const expSheet = findSheet(wb, ['egreso', 'gasto']);
      if (expSheet) {
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(expSheet, { defval: '' });
        rows.forEach((r) => {
          const concept = String(getRowField(r, ['concepto', 'descripcion']) || '').trim();
          const total = parseNumber(getRowField(r, ['monto', 'total', 'importe']));
          if (!concept || total <= 0) return;
          const cat = matchExpenseCategory(getRowField(r, ['rubro', 'categoria'])) || 'otros';
          expenses.push({
            date: parseDateISO(getRowField(r, ['fecha']), today),
            category: cat,
            concept,
            contractorName:
              String(getRowField(r, ['contratista', 'proveedor', 'beneficiario']) || '').trim() ||
              undefined,
            total,
            taxExempt: !parseYesNo(getRowField(r, ['iva']), true),
            invoiceFolio: String(getRowField(r, ['factura', 'folio', 'ref']) || '').trim() || undefined,
            accountHint: String(getRowField(r, ['cuenta', 'banco', 'efectivo']) || '').trim() || undefined,
          });
        });
      }

      // 4. Contracts sheet
      const contracts: ParsedContractRow[] = [];
      const ctrSheet = findSheet(wb, ['contratista', 'proveedor', 'contrato']);
      if (ctrSheet) {
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ctrSheet, { defval: '' });
        rows.forEach((r) => {
          const contractorName = String(getRowField(r, ['nombre', 'contratista', 'proveedor']) || '').trim();
          const amount = parseNumber(getRowField(r, ['monto', 'contratado', 'importe']));
          if (!contractorName || amount <= 0) return;
          const rawType = normalizeText(getRowField(r, ['tipo']));
          const entityType: 'contratista' | 'proveedor' = rawType.includes('prov')
            ? 'proveedor'
            : 'contratista';
          const cat = matchExpenseCategory(getRowField(r, ['rubro', 'categoria'])) || 'subcontratos';
          const description =
            String(getRowField(r, ['concepto', 'alcance', 'descripcion']) || '').trim() ||
            `Contrato ${contractorName}`;
          const retentionPct = Math.max(
            0,
            Math.min(100, parseNumber(getRowField(r, ['retencion', 'porcentaje'])))
          );
          const notes = String(getRowField(r, ['nota', 'observacion']) || '').trim() || undefined;
          contracts.push({
            contractorName,
            entityType,
            category: cat,
            description,
            amount,
            retentionPct,
            notes,
          });
        });
      }

      const totalFound =
        budgets.length +
        (forecastFeeAmount ? 1 : 0) +
        incomes.length +
        expenses.length +
        contracts.length;
      if (totalFound === 0) {
        setParseError(
          'El archivo no contiene filas con montos mayores a $0 en las hojas esperadas (Presupuesto_Rubros, Ingresos, Egresos, Contratistas_Proveedores).'
        );
        setParsed(null);
        return;
      }

      setParsed({
        filename: file.name,
        budgets,
        forecastFeeAmount,
        incomes,
        expenses,
        contracts,
        warnings,
      });
    } catch {
      setParseError('No se pudo leer el archivo Excel. Asegúrate de subir un archivo .xlsx o .xls válido.');
      setParsed(null);
    }
  };

  const resolveAccountId = (hint?: string): string => {
    if (hint) {
      const norm = normalizeText(hint);
      const found = companyAccounts.find((a) => normalizeText(a.name).includes(norm));
      if (found) return found.id;
    }
    return defaultAccountId || companyAccounts[0]?.id || '';
  };

  const handleRunImport = () => {
    if (!parsed) return;
    if (!resolvedCompanyId) {
      setParseError('Primero asegúrate de tener al menos una Empresa activa antes de importar.');
      return;
    }

    const needsAccount =
      (importFlags.incomes && parsed.incomes.length > 0) ||
      (importFlags.expenses && parsed.expenses.length > 0);
    if (needsAccount && !resolveAccountId()) {
      setParseError('Selecciona una cuenta bancaria o de efectivo por defecto para importar movimientos.');
      return;
    }

    const summaryParts: string[] = [];

    // Helper to find or create contractor by name
    const contractorCache = new Map<string, string>();
    contractors.forEach((c) => contractorCache.set(normalizeText(c.name), c.id));
    const ensureContractorId = (
      name: string,
      entityType: 'contratista' | 'proveedor' = 'contratista'
    ): string => {
      const key = normalizeText(name);
      const existing = contractorCache.get(key);
      if (existing) return existing;
      const created = addContractor(name, '', '', '', entityType);
      contractorCache.set(key, created.id);
      return created.id;
    };

    // 1. Budgets + Honorario Pronosticado
    if (importFlags.budgets && (parsed.budgets.length > 0 || parsed.forecastFeeAmount)) {
      const mergedCats: Partial<Record<ExpenseCategory, number>> = {
        ...(project.categoryBudgets || {}),
      };
      parsed.budgets.forEach((b) => {
        mergedCats[b.category] = b.amount;
      });
      const cleanCats = sanitizeCategoryBudgets(mergedCats);
      const sumCats = Object.values(cleanCats).reduce((s, v) => s + (v || 0), 0);
      updateCostCenter(project.id, {
        categoryBudgets: cleanCats,
        estimatedCostBudget: sumCats > 0 ? sumCats : project.estimatedCostBudget,
        ...(parsed.forecastFeeAmount && !isExpensesOnlyUser
          ? { forecastFeeAmount: parsed.forecastFeeAmount }
          : {}),
      });
      summaryParts.push(
        `${parsed.budgets.length} rubro(s) de presupuesto${
          parsed.forecastFeeAmount && !isExpensesOnlyUser ? ' + honorario pronosticado' : ''
        }`
      );
    }

    // 2. Contractors / Contracts
    if (importFlags.contracts && parsed.contracts.length > 0) {
      parsed.contracts.forEach((row) => {
        const ctrId = ensureContractorId(row.contractorName, row.entityType);
        addProjectContract({
          projectId: project.id,
          contractorId: ctrId,
          category: row.category,
          description: row.description,
          contractedAmount: row.amount,
          includesIva: true,
          retentionPct: row.retentionPct,
          notes: row.notes,
        });
      });
      summaryParts.push(`${parsed.contracts.length} contrato(s)/pedido(s)`);
    }

    // 3. Incomes
    if (importFlags.incomes && !isExpensesOnlyUser && parsed.incomes.length > 0) {
      parsed.incomes.forEach((row) => {
        const accId = resolveAccountId(row.accountHint);
        const subtotal = row.taxExempt ? row.total : Math.round((row.total / 1.16) * 100) / 100;
        addIncome({
          concept: row.concept,
          date: row.date,
          companyId: resolvedCompanyId,
          accountId: accId,
          projectId: project.id,
          clientId: project.clientId,
          subtotal,
          exactTotal: row.total,
          taxExempt: row.taxExempt,
          invoiceFolio: row.invoiceFolio,
        });
      });
      summaryParts.push(`${parsed.incomes.length} ingreso(s)`);
    }

    // 4. Expenses
    if (importFlags.expenses && parsed.expenses.length > 0) {
      parsed.expenses.forEach((row) => {
        const accId = resolveAccountId(row.accountHint);
        const subtotal = row.taxExempt ? row.total : Math.round((row.total / 1.16) * 100) / 100;
        const ctrId = row.contractorName ? ensureContractorId(row.contractorName) : undefined;
        addExpense({
          concept: row.concept,
          date: row.date,
          companyId: resolvedCompanyId,
          accountId: accId,
          projectId: project.id,
          clientId: project.clientId,
          category: row.category,
          contractorId: ctrId,
          subtotal,
          exactTotal: row.total,
          taxExempt: row.taxExempt,
          capturedVia: 'Manual',
          expenseKind: 'gasto',
          invoiceFolio: row.invoiceFolio,
        });
      });
      summaryParts.push(`${parsed.expenses.length} egreso(s)`);
    }

    setImportDoneSummary(`Importación completada: ${summaryParts.join(', ')}.`);
    setParsed(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0B2545] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Carga Masiva desde Excel
              </div>
              <h2 className="text-sm sm:text-base font-black truncate">
                Importar Datos a Proyecto · {project.name}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Step 1: Download Template */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-black text-slate-900">
                Paso 1: Descarga la plantilla oficial (.xlsx)
              </div>
              <p className="text-[11px] text-slate-600">
                Incluye hojas listas para llenar: <strong>Presupuesto por Rubro</strong>,{' '}
                {!isExpensesOnlyUser && (
                  <>
                    <strong>Ingresos</strong>,{' '}
                  </>
                )}
                <strong>Egresos</strong> y <strong>Contratistas / Proveedores</strong>. Solo llena las hojas que necesites.
              </p>
            </div>
            <button
              type="button"
              onClick={() => downloadProjectImportTemplate(project.name)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Descargar Plantilla</span>
            </button>
          </div>

          {/* Step 2: Default account + File upload */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Cuenta por defecto (si el Excel no indica cuenta)
              </label>
              <select
                value={defaultAccountId}
                onChange={(e) => setDefaultAccountId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl cursor-pointer"
              >
                {companyAccounts.length === 0 ? (
                  <option value="">Sin cuentas activas en esta Empresa</option>
                ) : (
                  companyAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.type === 'banco' ? 'Banco' : 'Efectivo'})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Paso 2: Sube tu archivo Excel lleno (.xlsx)
              </label>
              <label className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 bg-amber-50 hover:bg-amber-100 border border-dashed border-amber-400 rounded-xl text-xs font-bold text-amber-950 cursor-pointer h-[34px]">
                <Upload className="w-3.5 h-3.5 text-amber-700" />
                <span>Seleccionar archivo Excel</span>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  className="hidden"
                  onChange={(e) => {
                    void handleFileChange(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {parseError && (
            <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {importDoneSummary && (
            <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{importDoneSummary}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1 bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
              >
                Listo
              </button>
            </div>
          )}

          {/* Step 3: Preview & Confirm */}
          {parsed && (
            <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-white">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  <span>Vista previa detectada: {parsed.filename}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <label className="flex items-start gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={importFlags.budgets}
                    disabled={parsed.budgets.length === 0 && !parsed.forecastFeeAmount}
                    onChange={(e) =>
                      setImportFlags((prev) => ({ ...prev, budgets: e.target.checked }))
                    }
                    className="mt-0.5"
                  />
                  <div>
                    <div className="font-bold text-slate-900">
                      Presupuesto por Rubro ({parsed.budgets.length})
                    </div>
                    <div className="text-[11px] text-slate-600 font-mono">
                      Total: ${fmt(parsed.budgets.reduce((s, r) => s + r.amount, 0))}
                      {parsed.forecastFeeAmount && !isExpensesOnlyUser
                        ? ` · Hon: $${fmt(parsed.forecastFeeAmount)}`
                        : ''}
                    </div>
                  </div>
                </label>

                {!isExpensesOnlyUser && (
                  <label className="flex items-start gap-2 p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={importFlags.incomes}
                      disabled={parsed.incomes.length === 0}
                      onChange={(e) =>
                        setImportFlags((prev) => ({ ...prev, incomes: e.target.checked }))
                      }
                      className="mt-0.5"
                    />
                    <div>
                      <div className="font-bold text-emerald-950">
                        Ingresos del Proyecto ({parsed.incomes.length})
                      </div>
                      <div className="text-[11px] text-emerald-800 font-mono">
                        Total: ${fmt(parsed.incomes.reduce((s, r) => s + r.total, 0))}
                      </div>
                    </div>
                  </label>
                )}

                <label className="flex items-start gap-2 p-3 rounded-xl border border-rose-200 bg-rose-50/50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={importFlags.expenses}
                    disabled={parsed.expenses.length === 0}
                    onChange={(e) =>
                      setImportFlags((prev) => ({ ...prev, expenses: e.target.checked }))
                    }
                    className="mt-0.5"
                  />
                  <div>
                    <div className="font-bold text-rose-950">
                      Egresos del Proyecto ({parsed.expenses.length})
                    </div>
                    <div className="text-[11px] text-rose-800 font-mono">
                      Total: ${fmt(parsed.expenses.reduce((s, r) => s + r.total, 0))}
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2 p-3 rounded-xl border border-amber-200 bg-amber-50/50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={importFlags.contracts}
                    disabled={parsed.contracts.length === 0}
                    onChange={(e) =>
                      setImportFlags((prev) => ({ ...prev, contracts: e.target.checked }))
                    }
                    className="mt-0.5"
                  />
                  <div>
                    <div className="font-bold text-amber-950">
                      Contratistas / Proveedores ({parsed.contracts.length})
                    </div>
                    <div className="text-[11px] text-amber-800 font-mono">
                      Total: ${fmt(parsed.contracts.reduce((s, r) => s + r.amount, 0))}
                    </div>
                  </div>
                </label>
              </div>

              {parsed.warnings.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 space-y-1">
                  <div className="font-bold">Avisos al leer el archivo:</div>
                  {parsed.warnings.slice(0, 5).map((w, i) => (
                    <div key={i}>• {w}</div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setParsed(null)}
                  className="px-3.5 py-2 bg-white border border-slate-300 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
                >
                  Cancelar archivo
                </button>
                <button
                  type="button"
                  onClick={handleRunImport}
                  className="px-4 py-2 bg-[#0B2545] hover:bg-slate-800 text-amber-300 text-xs font-bold rounded-xl cursor-pointer flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Importar al Proyecto</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
