import React, { useEffect, useMemo, useState } from 'react';
import {
  useCOD,
  CODClient,
  CODContractor,
  CODCostCenter,
  CODAccountComputed,
  CODCompany,
  CODConceptItem,
  EXPENSE_CATEGORY_LABELS,
  computeProjectEffectiveSummary,
  computeContractorRetentionLedger,
} from '../../context/CODContext';
import { RecordDetailModal } from '../../components/RecordDetailModal';
import { ConfirmActionModal } from '../../components/ConfirmActionModal';
import { CurrencyInput } from '../../components/CurrencyInput';
import { AutoFitMoney } from '../../components/AutoFitMoney';
import {
  exportTableToExcel,
  exportTableToPDF,
  getCompanyReportBranding,
  RecordDetailField,
} from '../../lib/exportUtils';
import {
  Users,
  FolderKanban,
  Landmark,
  Building2,
  Tags,
  PlusCircle,
  Edit3,
  Trash2,
  Check,
  X,
  Eraser,
  Banknote,
  Eye,
  Power,
  FileSpreadsheet,
  FileText,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  FolderOpen,
  Briefcase,
  Wallet,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  ShieldAlert,
  Lock,
  Upload,
  Image as ImageIcon,
} from 'lucide-react';

const fmt = (n: number) =>
  n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function compressLogoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen inválido.'));
      img.onload = () => {
        const maxDim = 240;
        let w = img.width || maxDim;
        let h = img.height || maxDim;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/png');
        if (dataUrl.length > 90000) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

type CatalogTab = 'clientes' | 'contratistas' | 'proyectos' | 'bancos' | 'empresas' | 'conceptos';

interface DetailPayload {
  title: string;
  subtitle: string;
  filename: string;
  isActive: boolean;
  extraBadge?: string;
  fields: RecordDetailField[];
  onEdit: () => void;
  onToggleActive: () => void;
  onDelete?: () => void;
}

interface DeletePayload {
  title: string;
  description: string;
  warningNotice?: string;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  onConfirm: () => void;
}

export const CODCatalogosView: React.FC = () => {
  const {
    currentUser,
    companies,
    visibleCompanies,
    selectedCompanyFilter,
    isReadOnlyUser,
    clients,
    contractors,
    projectContracts,
    projectAdjustments,
    contractAdjustments,
    costCenters,
    accounts,
    concepts,
    incomes,
    expenses,
    loansCredits,
    setSelectedProjectId,
    setActiveModule,
    pendingAction,
    clearPendingAction,
    addClient,
    updateClient,
    toggleClientActive,
    deleteClient,
    addContractor,
    updateContractor,
    toggleContractorActive,
    deleteContractor,
    addCostCenter,
    updateCostCenter,
    toggleCostCenterActive,
    deleteCostCenter,
    addAccount,
    updateAccount,
    toggleAccountActive,
    deleteAccount,
    addCompany,
    updateCompany,
    toggleCompanyActive,
    deleteCompany,
    addConcept,
    updateConcept,
    toggleConceptActive,
    deleteConcept,
    clearMovementsToZero,
    clearAllToZero,
  } = useCOD();

  const isAdmin = currentUser?.role === 'admin' && !isReadOnlyUser;
  const activeCompanyObj = useMemo(
    () =>
      selectedCompanyFilter !== 'ALL'
        ? visibleCompanies.find((c) => c.id === selectedCompanyFilter) || null
        : null,
    [selectedCompanyFilter, visibleCompanies]
  );

  const activeCompanies = useMemo(
    () => visibleCompanies.filter((c) => c.isActive !== false),
    [visibleCompanies]
  );
  const activeClients = useMemo(
    () =>
      clients.filter(
        (c) =>
          c.isActive !== false &&
          (selectedCompanyFilter === 'ALL' || c.companyId === selectedCompanyFilter)
      ),
    [clients, selectedCompanyFilter]
  );

  const unassignedClients = useMemo(
    () => clients.filter((c) => !c.companyId),
    [clients]
  );

  const [activeTab, setActiveTabState] = useState<CatalogTab>(() => {
    try {
      const saved =
        localStorage.getItem('pc_cdo_catalog_tab') ||
        sessionStorage.getItem('pc_cdo_catalog_tab');
      if (
        saved === 'clientes' ||
        saved === 'contratistas' ||
        saved === 'proyectos' ||
        saved === 'bancos' ||
        saved === 'empresas' ||
        saved === 'conceptos'
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'clientes';
  });

  const setActiveTab = (tab: CatalogTab) => {
    setActiveTabState(tab);
    try {
      localStorage.setItem('pc_cdo_catalog_tab', tab);
      sessionStorage.setItem('pc_cdo_catalog_tab', tab);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (pendingAction?.type === 'open_catalog_tab') {
      setActiveTab(pendingAction.tab);
      clearPendingAction();
    }
  }, [pendingAction, clearPendingAction]);

  const [activeFilter, setActiveFilter] = useState<'ALL' | 'active' | 'inactive'>('ALL');
  const [contractorTypeFilter, setContractorTypeFilter] = useState<'ALL' | 'contratista' | 'proveedor'>('ALL');
  const [showAdvancedZone, setShowAdvancedZone] = useState(false);
  const [confirmReset, setConfirmReset] = useState<'movements' | 'all' | null>(null);
  const [resetLoading, setResetLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  // Modals
  const [detailModal, setDetailModal] = useState<DetailPayload | null>(null);
  const [deleteModal, setDeleteModal] = useState<DeletePayload | null>(null);
  const [statementContractorId, setStatementContractorId] = useState<string | null>(null);

  // Client form state
  const [clientName, setClientName] = useState('');
  const [clientRfc, setClientRfc] = useState('');
  const [clientContact, setClientContact] = useState('');
  const [clientCompanyId, setClientCompanyId] = useState(
    selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : ''
  );
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [editClientData, setEditClientData] = useState({
    name: '',
    rfc: '',
    contact: '',
    companyId: '',
  });

  // Contractor / Supplier form state
  const [contractorName, setContractorName] = useState('');
  const [contractorEntityType, setContractorEntityType] = useState<'contratista' | 'proveedor'>('contratista');
  const [contractorSpecialty, setContractorSpecialty] = useState('');
  const [contractorRfc, setContractorRfc] = useState('');
  const [contractorContact, setContractorContact] = useState('');
  const [editingContractorId, setEditingContractorId] = useState<string | null>(null);
  const [editContractorData, setEditContractorData] = useState<{
    name: string;
    entityType: 'contratista' | 'proveedor';
    specialty: string;
    rfc: string;
    contact: string;
  }>({
    name: '',
    entityType: 'contratista',
    specialty: '',
    rfc: '',
    contact: '',
  });

  // Project form state
  const [projName, setProjName] = useState('');
  const [projClientId, setProjClientId] = useState(activeClients[0]?.id || '');
  const [projCompanyId, setProjCompanyId] = useState(
    selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : ''
  );
  const [editingProjId, setEditingProjId] = useState<string | null>(null);
  const [editProjData, setEditProjData] = useState({ name: '', clientId: '', companyId: '' });

  // Bank / Cash account form state
  const [accName, setAccName] = useState('');
  const [accNumber, setAccNumber] = useState('');
  const [accType, setAccType] = useState<'banco' | 'efectivo'>('banco');
  const [accCompanyId, setAccCompanyId] = useState(
    selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : activeCompanies[0]?.id || ''
  );
  const [accInitial, setAccInitial] = useState('0');
  const [editingAccId, setEditingAccId] = useState<string | null>(null);
  const [editAccData, setEditAccData] = useState({
    name: '',
    accountNumber: '',
    type: 'banco' as 'banco' | 'efectivo',
    companyId: '',
    initialBalance: '0',
  });

  // Company form state
  const [compName, setCompName] = useState('');
  const [compRfc, setCompRfc] = useState('');
  const [compLogoUrl, setCompLogoUrl] = useState('');
  const [editingCompId, setEditingCompId] = useState<string | null>(null);
  const [editCompData, setEditCompData] = useState({ name: '', rfc: '', logoUrl: '' });

  // Concept form state
  const [conceptName, setConceptName] = useState('');
  const [conceptKind, setConceptKind] = useState<'ingreso' | 'egreso'>('ingreso');
  const [conceptCompanyId, setConceptCompanyId] = useState(
    selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : ''
  );
  const [conceptScopeFilter, setConceptScopeFilter] = useState<string>('ALL');
  const [editingConceptId, setEditingConceptId] = useState<string | null>(null);
  const [editConceptData, setEditConceptData] = useState<{
    name: string;
    kind: 'ingreso' | 'egreso';
    companyId: string;
  }>({ name: '', kind: 'ingreso', companyId: '' });

  // Sync defaults and lock active Empresa when selectedCompanyFilter is active
  useEffect(() => {
    if (selectedCompanyFilter !== 'ALL') {
      setClientCompanyId(selectedCompanyFilter);
      setProjCompanyId(selectedCompanyFilter);
      setAccCompanyId(selectedCompanyFilter);
      setConceptCompanyId(selectedCompanyFilter);
      return;
    }
    if (projCompanyId && !activeCompanies.some((c) => c.id === projCompanyId)) {
      setProjCompanyId('');
    }
    if (!accCompanyId || !activeCompanies.some((c) => c.id === accCompanyId)) {
      setAccCompanyId(activeCompanies[0]?.id || '');
    }
  }, [activeCompanies, projCompanyId, accCompanyId, selectedCompanyFilter]);

  useEffect(() => {
    if (projClientId && !activeClients.some((c) => c.id === projClientId)) {
      setProjClientId('');
    }
  }, [activeClients, projClientId]);

  const matchesStatus = (isActive?: boolean) => {
    const act = isActive !== false;
    if (activeFilter === 'active') return act;
    if (activeFilter === 'inactive') return !act;
    return true;
  };

  const visibleCompanyIds = useMemo(
    () => new Set(visibleCompanies.map((c) => c.id)),
    [visibleCompanies]
  );

  const filteredClients = useMemo(
    () =>
      clients.filter((c) => {
        if (!matchesStatus(c.isActive)) return false;
        if (selectedCompanyFilter !== 'ALL') {
          return c.companyId === selectedCompanyFilter;
        }
        return true;
      }),
    [clients, activeFilter, selectedCompanyFilter]
  );
  const filteredContractors = useMemo(
    () =>
      contractors.filter((c) => {
        if (!matchesStatus(c.isActive)) return false;
        if (contractorTypeFilter !== 'ALL') {
          const et = c.entityType || 'contratista';
          if (et !== contractorTypeFilter) return false;
        }
        return true;
      }),
    [contractors, activeFilter, contractorTypeFilter]
  );
  const filteredProjects = useMemo(
    () =>
      costCenters.filter((p) => {
        if (!matchesStatus(p.isActive)) return false;
        if (selectedCompanyFilter !== 'ALL' && p.companyId && p.companyId !== selectedCompanyFilter) {
          return false;
        }
        return true;
      }),
    [costCenters, activeFilter, selectedCompanyFilter]
  );
  const visibleAccounts = useMemo(
    () =>
      accounts.filter((a) => {
        if (visibleCompanyIds.size > 0 && !visibleCompanyIds.has(a.companyId)) return false;
        if (selectedCompanyFilter !== 'ALL' && a.companyId !== selectedCompanyFilter) return false;
        return true;
      }),
    [accounts, visibleCompanyIds, selectedCompanyFilter]
  );
  const filteredAccounts = useMemo(
    () => visibleAccounts.filter((a) => matchesStatus(a.isActive)),
    [visibleAccounts, activeFilter]
  );
  const filteredCompanies = useMemo(
    () => visibleCompanies.filter((co) => matchesStatus(co.isActive)),
    [visibleCompanies, activeFilter]
  );
  const filteredConcepts = useMemo(
    () =>
      concepts.filter((c) => {
        if (!matchesStatus(c.isActive)) return false;
        if (selectedCompanyFilter !== 'ALL' && c.companyId && c.companyId !== selectedCompanyFilter) {
          return false;
        }
        if (conceptScopeFilter === 'UNIVERSAL') return !c.companyId;
        if (conceptScopeFilter !== 'ALL') return c.companyId === conceptScopeFilter;
        return true;
      }),
    [concepts, activeFilter, selectedCompanyFilter, conceptScopeFilter]
  );

  // Global Multi-Obra summary per contractor (respects active Empresa filter vs Consolidado - Point 2)
  const contractorGlobalStats = useMemo(() => {
    const map = new Map<
      string,
      {
        projectsCount: number;
        totalContracted: number;
        totalRetained: number; // Real held (not yet released)
        totalRetainedReal: number; // Total real retained across all authorized payments
        totalRetainedTheoretical: number; // Theoretical retention on advanced work
        totalRetentionVariance: number;
        hasRetentionVariance: boolean;
        exemptPaymentsCount: number;
        manualOverrideCount: number;
        totalPaid: number;
        totalPendingExigible: number;
        byProject: {
          projectId: string;
          projectName: string;
          companyName?: string;
          contractsCount: number;
          contracted: number;
          retained: number; // Held real
          retainedReal: number;
          retainedTheoretical: number;
          retentionVariance: number;
          hasRetentionVariance: boolean;
          weightedBaseRetentionPct: number;
          exemptPaymentsCount: number;
          manualOverrideCount: number;
          paid: number;
          pendingExigible: number;
          paymentsCount: number;
        }[];
        payments: typeof expenses;
      }
    >();

    contractors.forEach((ctr) => {
      const ctrContracts = projectContracts.filter((pc) => {
        if (pc.contractorId !== ctr.id || pc.isActive === false) return false;
        if (selectedCompanyFilter !== 'ALL') {
          const p = costCenters.find((cc) => cc.id === pc.projectId);
          if (p?.companyId && p.companyId !== selectedCompanyFilter) return false;
        }
        return true;
      });
      const ctrExpenses = expenses
        .filter((e) => {
          if (e.contractorId !== ctr.id || e.isActive === false) return false;
          if (selectedCompanyFilter !== 'ALL') {
            const p = e.projectId ? costCenters.find((cc) => cc.id === e.projectId) : undefined;
            const expCoId = e.companyId || p?.companyId;
            if (expCoId && expCoId !== selectedCompanyFilter) return false;
          }
          return true;
        })
        .sort((a, b) => (a.date < b.date ? 1 : -1));

      const projectIds = new Set<string>();
      ctrContracts.forEach((c) => projectIds.add(c.projectId));
      ctrExpenses.forEach((e) => projectIds.add(e.projectId || 'NONE'));

      const byProject: {
        projectId: string;
        projectName: string;
        companyName?: string;
        contractsCount: number;
        contracted: number;
        retained: number;
        retainedReal: number;
        retainedTheoretical: number;
        retentionVariance: number;
        hasRetentionVariance: boolean;
        weightedBaseRetentionPct: number;
        exemptPaymentsCount: number;
        manualOverrideCount: number;
        paid: number;
        pendingExigible: number;
        paymentsCount: number;
      }[] = [];

      let totalContracted = 0;
      let totalRetained = 0;
      let totalRetainedReal = 0;
      let totalRetainedTheoretical = 0;
      let exemptPaymentsCount = 0;
      let manualOverrideCount = 0;
      let totalPaid = 0;
      let totalPendingExigible = 0;

      projectIds.forEach((pid) => {
        const proj = pid !== 'NONE' ? costCenters.find((p) => p.id === pid) : undefined;
        const pContracts = ctrContracts.filter((c) => c.projectId === pid);
        const pExps = ctrExpenses.filter(
          (e) => (e.projectId || 'NONE') === pid && e.approvalStatus === 'autorizado'
        );

        const ledger = computeContractorRetentionLedger(pContracts, pExps, contractAdjustments);

        totalContracted += ledger.totalContracted;
        totalRetained += ledger.actualRetainedHeld;
        totalRetainedReal += ledger.actualRetainedTotal;
        totalRetainedTheoretical += ledger.theoreticalRetentionOnAdvanced;
        exemptPaymentsCount += ledger.exemptPaymentsCount;
        manualOverrideCount += ledger.manualOverrideCount;
        totalPaid += ledger.totalPaidNet;
        totalPendingExigible += ledger.pendingBalance;

        const projCompanyName = proj?.companyId
          ? companies.find((co) => co.id === proj.companyId)?.name
          : pExps[0]?.companyName;

        byProject.push({
          projectId: pid,
          projectName:
            pid === 'NONE'
              ? 'Gastos Generales / Oficina (Sin Proyecto)'
              : proj?.name || pExps[0]?.projectName || 'Proyecto',
          companyName: projCompanyName,
          contractsCount: pContracts.length,
          contracted: ledger.totalContracted,
          retained: ledger.actualRetainedHeld,
          retainedReal: ledger.actualRetainedTotal,
          retainedTheoretical: ledger.theoreticalRetentionOnAdvanced,
          retentionVariance: ledger.retentionVariance,
          hasRetentionVariance: ledger.hasRetentionVariance,
          weightedBaseRetentionPct: ledger.weightedBaseRetentionPct,
          exemptPaymentsCount: ledger.exemptPaymentsCount,
          manualOverrideCount: ledger.manualOverrideCount,
          paid: ledger.totalPaidNet,
          pendingExigible: ledger.pendingBalance,
          paymentsCount: pExps.length,
        });
      });

      byProject.sort((a, b) => b.pendingExigible - a.pendingExigible || b.paid - a.paid);

      const totalRetentionVariance = Math.round((totalRetainedReal - totalRetainedTheoretical) * 100) / 100;
      const hasRetentionVariance =
        byProject.some((r) => r.hasRetentionVariance) || Math.abs(totalRetentionVariance) >= 1;

      map.set(ctr.id, {
        projectsCount: byProject.length,
        totalContracted,
        totalRetained,
        totalRetainedReal,
        totalRetainedTheoretical,
        totalRetentionVariance,
        hasRetentionVariance,
        exemptPaymentsCount,
        manualOverrideCount,
        totalPaid,
        totalPendingExigible,
        byProject,
        payments: ctrExpenses,
      });
    });

    return map;
  }, [contractors, projectContracts, contractAdjustments, expenses, costCenters, companies, selectedCompanyFilter]);

  const statementContractor = useMemo(
    () => (statementContractorId ? contractors.find((c) => c.id === statementContractorId) || null : null),
    [statementContractorId, contractors]
  );

  const statementStats = statementContractor
    ? contractorGlobalStats.get(statementContractor.id) || null
    : null;

  const handleExportContractorStatement = (format: 'excel' | 'pdf') => {
    if (!statementContractor || !statementStats) return;
    const fn = format === 'excel' ? exportTableToExcel : exportTableToPDF;
    const scopeLabel = activeCompanyObj
      ? `Empresa: ${activeCompanyObj.name}`
      : 'Consolidado (Todas las Empresas)';
    fn({
      ...getCompanyReportBranding(activeCompanyObj),
      filename: `CDO_EstadoCuenta_Contratista_${statementContractor.name.replace(/\s+/g, '_')}`,
      sheetName: 'Estado Contratista',
      title: `Estado de Cuenta · ${statementContractor.name} (${scopeLabel})`,
      subtitle: `${statementStats.projectsCount} obra(s) · Contratado $${fmt(statementStats.totalContracted)} · Retenido Real $${fmt(statementStats.totalRetainedReal)} (Teórica $${fmt(statementStats.totalRetainedTheoretical)}) · Pagado $${fmt(statementStats.totalPaid)} · Por Pagar $${fmt(statementStats.totalPendingExigible)}`,
      orientation: 'landscape',
      columns: [
        { header: 'Proyecto / Obra', key: 'projectName', width: 28 },
        { header: 'Empresa', key: 'companyName', width: 18 },
        { header: 'Contratos', key: 'contractsCount', width: 10 },
        { header: 'Contratado', key: 'contracted', format: 'currency', width: 15 },
        { header: 'Retenido Real', key: 'retainedReal', format: 'currency', width: 15 },
        { header: 'Ret. Teórica', key: 'retainedTheoretical', format: 'currency', width: 15 },
        { header: 'Dif. Retención', key: 'retentionVariance', format: 'currency', width: 15 },
        { header: 'Total Pagado', key: 'paid', format: 'currency', width: 15 },
        { header: 'Por Pagar Exigible', key: 'pendingExigible', format: 'currency', width: 16 },
      ],
      rows: statementStats.byProject.map((row) => ({
        projectName: row.projectName,
        companyName: row.companyName || activeCompanyObj?.name || 'General',
        contractsCount: row.contractsCount,
        contracted: row.contracted,
        retainedReal: row.retainedReal,
        retainedTheoretical: row.retainedTheoretical,
        retentionVariance: row.retentionVariance,
        paid: row.paid,
        pendingExigible: row.pendingExigible,
      })),
      summaryRow: {
        projectName: activeCompanyObj ? `TOTAL (${activeCompanyObj.name})` : 'TOTAL CONSOLIDADO',
        contractsCount: statementStats.byProject.reduce((s, r) => s + r.contractsCount, 0),
        contracted: statementStats.totalContracted,
        retainedReal: statementStats.totalRetainedReal,
        retainedTheoretical: statementStats.totalRetainedTheoretical,
        retentionVariance: statementStats.totalRetentionVariance,
        paid: statementStats.totalPaid,
        pendingExigible: statementStats.totalPendingExigible,
      },
    });
  };

  const handleConfirmReset = async () => {
    if (!confirmReset) return;
    setResetLoading(true);
    setBanner(null);
    const res =
      confirmReset === 'movements' ? await clearMovementsToZero() : await clearAllToZero();
    setResetLoading(false);
    setConfirmReset(null);
    if (res.ok) {
      setBanner({
        type: 'ok',
        text:
          confirmReset === 'movements'
            ? 'Todos los ingresos, egresos, préstamos, notificaciones y saldos iniciales fueron vaciados a $0.00 en Supabase y caché local.'
            : 'Todos los datos de muestra fueron eliminados definitivamente de Supabase y del navegador. Ya puedes capturar tus registros reales desde cero.',
      });
    } else {
      setBanner({
        type: 'error',
        text: `No se pudo completar el borrado en Supabase: ${res.error}`,
      });
    }
  };

  const handleAddClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyUser || !clientName.trim()) return;
    const targetCompanyId =
      selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : clientCompanyId || undefined;
    addClient(clientName, clientRfc, clientContact, targetCompanyId);
    setClientName('');
    setClientRfc('');
    setClientContact('');
  };

  const handleAddContractor = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyUser || !contractorName.trim()) return;
    addContractor(
      contractorName,
      contractorSpecialty,
      contractorRfc,
      contractorContact,
      contractorEntityType
    );
    setContractorName('');
    setContractorSpecialty('');
    setContractorRfc('');
    setContractorContact('');
  };

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyUser || !projName.trim()) return;
    const resolvedCompanyId =
      selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : projCompanyId || undefined;
    addCostCenter(projName, resolvedCompanyId, projClientId || undefined);
    setProjName('');
    setProjCompanyId(selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : '');
  };

  const handleAddAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyUser) return;
    const resolvedCompanyId =
      selectedCompanyFilter !== 'ALL'
        ? selectedCompanyFilter
        : accCompanyId || activeCompanies[0]?.id || '';
    if (!accName.trim() || !resolvedCompanyId) {
      setBanner({
        type: 'error',
        text: 'Primero da de alta al menos una Empresa activa antes de crear una cuenta.',
      });
      return;
    }
    const initVal = parseFloat(accInitial);
    addAccount({
      name: accName,
      accountNumber: accNumber,
      type: accType,
      companyId: resolvedCompanyId,
      initialBalance: isAdmin && Number.isFinite(initVal) ? initVal : 0,
    });
    setAccName('');
    setAccNumber('');
    setAccInitial('0');
  };

  const handleLogoFileSelected = async (
    file: File | undefined,
    onDone: (dataUrl: string) => void
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setBanner({ type: 'error', text: 'Selecciona un archivo de imagen válido (PNG, JPG o WEBP).' });
      return;
    }
    try {
      const dataUrl = await compressLogoFile(file);
      onDone(dataUrl);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo cargar el logotipo.',
      });
    }
  };

  const handleAddCompany = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyUser || !compName.trim()) return;
    addCompany(compName, compName, compRfc, compLogoUrl || undefined);
    setCompName('');
    setCompRfc('');
    setCompLogoUrl('');
  };

  const handleAddConcept = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyUser || !conceptName.trim()) return;
    addConcept(conceptName, conceptKind, conceptCompanyId || undefined);
    setConceptName('');
  };

  const openProjectDossier = (projectId: string) => {
    setSelectedProjectId(projectId);
    setActiveModule('cdo_proyectos');
  };

  const requestDeleteClient = (cli: CODClient) => {
    const projCount = costCenters.filter((p) => p.clientId === cli.id).length;
    const incCount = incomes.filter((i) => i.clientId === cli.id).length;
    const expCount = expenses.filter((e) => e.clientId === cli.id).length;
    const loanCount = loansCredits.filter((l) => l.clientId === cli.id).length;
    const totalLinked = projCount + incCount + expCount + loanCount;

    const parts = [
      projCount > 0 ? `${projCount} proyecto(s)` : null,
      incCount > 0 ? `${incCount} ingreso(s)` : null,
      expCount > 0 ? `${expCount} egreso(s)` : null,
      loanCount > 0 ? `${loanCount} préstamo(s)/crédito(s)` : null,
    ].filter(Boolean);

    const isAct = cli.isActive !== false;

    setDeleteModal({
      title: `¿Eliminar cliente "${cli.name}"?`,
      description: `Se eliminará permanentemente este cliente del catálogo en Supabase.`,
      warningNotice:
        totalLinked > 0
          ? `ATENCIÓN: Este cliente tiene ${parts.join(', ')} ligados. Si lo borras, tus movimientos y saldos bancarios NO se eliminarán ni se descuadrarán y conservarán el nombre histórico del cliente, pero se perderá su vínculo al catálogo. Te recomendamos DESACTIVARLO en su lugar.`
          : undefined,
      secondaryActionLabel:
        totalLinked > 0 && isAct ? 'Desactivar en su lugar (Recomendado)' : undefined,
      onSecondaryAction:
        totalLinked > 0 && isAct
          ? () => {
              toggleClientActive(cli.id);
              setDeleteModal(null);
            }
          : undefined,
      onConfirm: () => deleteClient(cli.id),
    });
  };

  const requestDeleteContractor = (ctr: CODContractor) => {
    const expCount = expenses.filter((e) => e.contractorId === ctr.id).length;
    const contractCount = projectContracts.filter((pc) => pc.contractorId === ctr.id).length;
    const totalLinked = expCount + contractCount;
    const parts = [
      contractCount > 0 ? `${contractCount} contrato(s) de obra` : null,
      expCount > 0 ? `${expCount} pago(s) en egresos` : null,
    ].filter(Boolean);
    const isAct = ctr.isActive !== false;

    setDeleteModal({
      title: `¿Eliminar contratista "${ctr.name}"?`,
      description: `Se eliminará permanentemente este contratista/beneficiario del catálogo en Supabase.`,
      warningNotice:
        totalLinked > 0
          ? `ATENCIÓN: Este contratista tiene ${parts.join(' y ')} ligados. Si lo borras, los pagos existentes conservarán su nombre histórico pero se perderá su vínculo al catálogo. Te recomendamos DESACTIVARLO en su lugar.`
          : undefined,
      secondaryActionLabel:
        totalLinked > 0 && isAct ? 'Desactivar en su lugar (Recomendado)' : undefined,
      onSecondaryAction:
        totalLinked > 0 && isAct
          ? () => {
              toggleContractorActive(ctr.id);
              setDeleteModal(null);
            }
          : undefined,
      onConfirm: () => deleteContractor(ctr.id),
    });
  };

  const requestDeleteProject = (obra: CODCostCenter) => {
    const incCount = incomes.filter((i) => i.projectId === obra.id).length;
    const expCount = expenses.filter((e) => e.projectId === obra.id).length;
    const loanCount = loansCredits.filter((l) => l.projectId === obra.id).length;
    const contractCount = projectContracts.filter((pc) => pc.projectId === obra.id).length;
    const totalLinked = incCount + expCount + loanCount + contractCount;

    const parts = [
      incCount > 0 ? `${incCount} ingreso(s)` : null,
      expCount > 0 ? `${expCount} egreso(s)` : null,
      loanCount > 0 ? `${loanCount} préstamo(s)/crédito(s)` : null,
      contractCount > 0 ? `${contractCount} contrato(s) de contratista` : null,
    ].filter(Boolean);

    const isAct = obra.isActive !== false;

    setDeleteModal({
      title: `¿Eliminar proyecto "${obra.name}"?`,
      description: `Se eliminará permanentemente este proyecto del catálogo en Supabase.`,
      warningNotice:
        totalLinked > 0
          ? `ATENCIÓN: Este proyecto tiene ${parts.join(', ')} registrados. Si lo borras, los movimientos y saldos bancarios NO se eliminarán ni se descuadrarán y conservarán el nombre histórico de la obra, pero ya no podrás abrir su expediente. Te recomendamos DESACTIVARLO en su lugar.`
          : undefined,
      secondaryActionLabel:
        totalLinked > 0 && isAct ? 'Desactivar en su lugar (Recomendado)' : undefined,
      onSecondaryAction:
        totalLinked > 0 && isAct
          ? () => {
              toggleCostCenterActive(obra.id);
              setDeleteModal(null);
            }
          : undefined,
      onConfirm: () => deleteCostCenter(obra.id),
    });
  };

  const requestDeleteAccount = (acc: CODAccountComputed) => {
    if (!isAdmin) return;
    const incCount = incomes.filter((i) => i.accountId === acc.id).length;
    const expCount = expenses.filter((e) => e.accountId === acc.id).length;
    const loanCount = loansCredits.filter((l) => l.accountId === acc.id).length;
    const totalLinked = incCount + expCount + loanCount;

    const parts = [
      incCount > 0 ? `${incCount} ingreso(s)` : null,
      expCount > 0 ? `${expCount} egreso(s)` : null,
      loanCount > 0 ? `${loanCount} préstamo(s)/crédito(s)` : null,
    ].filter(Boolean);

    const isAct = acc.isActive !== false;

    setDeleteModal({
      title: `¿Eliminar cuenta "${acc.name}"?`,
      description: `Se eliminará permanentemente esta cuenta bancaria/efectivo de Supabase.`,
      warningNotice:
        totalLinked > 0
          ? `ATENCIÓN CONTABLE: Esta cuenta tiene ${parts.join(', ')} ligados. Si la eliminas permanentemente, esos movimientos históricos perderán su vínculo de cuenta y dejarán de sumarse en los saldos bancarios. Te recomendamos DESACTIVARLA en su lugar.`
          : undefined,
      secondaryActionLabel:
        totalLinked > 0 && isAct ? 'Desactivar en su lugar (Recomendado)' : undefined,
      onSecondaryAction:
        totalLinked > 0 && isAct
          ? () => {
              toggleAccountActive(acc.id);
              setDeleteModal(null);
            }
          : undefined,
      onConfirm: () => deleteAccount(acc.id),
    });
  };

  const requestDeleteCompany = (co: CODCompany) => {
    if (!isAdmin) return;
    const projCount = costCenters.filter((p) => p.companyId === co.id).length;
    const accCount = accounts.filter((a) => a.companyId === co.id).length;
    const incCount = incomes.filter((i) => i.companyId === co.id).length;
    const expCount = expenses.filter((e) => e.companyId === co.id).length;
    const loanCount = loansCredits.filter((l) => l.companyId === co.id).length;
    const totalLinked = projCount + accCount + incCount + expCount + loanCount;

    const parts = [
      projCount > 0 ? `${projCount} proyecto(s)` : null,
      accCount > 0 ? `${accCount} cuenta(s) bancaria(s)` : null,
      incCount > 0 ? `${incCount} ingreso(s)` : null,
      expCount > 0 ? `${expCount} egreso(s)` : null,
      loanCount > 0 ? `${loanCount} préstamo(s)` : null,
    ].filter(Boolean);

    const isAct = co.isActive !== false;

    setDeleteModal({
      title: `¿Eliminar Empresa "${co.name}"?`,
      description: `Se eliminará permanentemente esta Empresa de Supabase y desaparecerá del Resumen Consolidado.`,
      warningNotice:
        totalLinked > 0
          ? `ATENCIÓN CONTABLE: Esta Empresa tiene ${parts.join(', ')} ligados. Si la borras, esos registros quedarán sin empresa asignada y dejarán de reflejarse en la matriz de Resumen Consolidado. Te recomendamos DESACTIVARLA en su lugar.`
          : undefined,
      secondaryActionLabel:
        totalLinked > 0 && isAct ? 'Desactivar en su lugar (Recomendado)' : undefined,
      onSecondaryAction:
        totalLinked > 0 && isAct
          ? () => {
              toggleCompanyActive(co.id);
              setDeleteModal(null);
            }
          : undefined,
      onConfirm: () => deleteCompany(co.id),
    });
  };

  // Detail modal helpers
  const openClientDetail = (cli: CODClient) => {
    const cliCompanyName = cli.companyId
      ? companies.find((co) => co.id === cli.companyId)?.name || 'Empresa asignada'
      : 'Sin empresa fija (Compartido)';
    setDetailModal({
      title: 'Ficha de Cliente',
      subtitle: cli.name,
      filename: `CDO_Cliente_${cli.id}`,
      isActive: cli.isActive !== false,
      fields: [
        { label: 'Nombre / Razón Social', value: cli.name, highlight: true },
        { label: 'Empresa', value: cliCompanyName },
        { label: 'RFC', value: cli.rfc || '—' },
        { label: 'Contacto', value: cli.contact || '—' },
        { label: 'Estado', value: cli.isActive !== false ? 'Activo' : 'Inactivo' },
      ],
      onEdit: () => {
        if (isReadOnlyUser) return;
        setEditingClientId(cli.id);
        setEditClientData({
          name: cli.name,
          rfc: cli.rfc || '',
          contact: cli.contact || '',
          companyId: cli.companyId || '',
        });
      },
      onToggleActive: () => {
        if (!isReadOnlyUser) toggleClientActive(cli.id);
      },
      onDelete: !isReadOnlyUser ? () => requestDeleteClient(cli) : undefined,
    });
  };

  const openContractorDetail = (ctr: CODContractor) => {
    const expCount = expenses.filter((e) => e.contractorId === ctr.id && e.isActive !== false).length;
    const totalPaid = expenses
      .filter(
        (e) =>
          e.contractorId === ctr.id && e.isActive !== false && e.approvalStatus === 'autorizado'
      )
      .reduce((s, e) => s + e.total, 0);
    const entityLabel = ctr.entityType === 'proveedor' ? 'Proveedor' : 'Contratista';
    setDetailModal({
      title: `Ficha de ${entityLabel}`,
      subtitle: ctr.name,
      filename: `CDO_Contratista_${ctr.id}`,
      isActive: ctr.isActive !== false,
      extraBadge: entityLabel,
      fields: [
        { label: 'Nombre / Razón Social', value: ctr.name, highlight: true },
        { label: 'Tipo', value: entityLabel },
        { label: 'Especialidad / Giro', value: ctr.specialty || '—' },
        { label: 'RFC', value: ctr.rfc || '—' },
        { label: 'Contacto', value: ctr.contact || '—' },
        { label: 'Pagos Registrados', value: `${expCount} movimiento(s)` },
        { label: 'Total Pagado Autorizado', value: `$${fmt(totalPaid)}`, highlight: true },
        { label: 'Estado', value: ctr.isActive !== false ? 'Activo' : 'Inactivo' },
      ],
      onEdit: () => {
        if (isReadOnlyUser) return;
        setEditingContractorId(ctr.id);
        setEditContractorData({
          name: ctr.name,
          entityType: ctr.entityType || 'contratista',
          specialty: ctr.specialty || '',
          rfc: ctr.rfc || '',
          contact: ctr.contact || '',
        });
      },
      onToggleActive: () => {
        if (!isReadOnlyUser) toggleContractorActive(ctr.id);
      },
      onDelete: !isReadOnlyUser ? () => requestDeleteContractor(ctr) : undefined,
    });
  };

  const openProjectDetail = (obra: CODCostCenter) => {
    const coName = obra.companyId
      ? companies.find((c) => c.id === obra.companyId)?.name || 'Sin Empresa fija'
      : 'Sin Empresa fija (Multi-empresa)';
    const eff = computeProjectEffectiveSummary(obra, projectAdjustments);
    setDetailModal({
      title: 'Ficha de Proyecto / Obra',
      subtitle: obra.name,
      filename: `CDO_Proyecto_${obra.id}`,
      isActive: obra.isActive !== false,
      fields: [
        { label: 'Proyecto / Obra', value: obra.name, highlight: true },
        { label: 'Cliente Asignado', value: obra.clientName || 'Sin cliente' },
        { label: 'Empresa', value: coName },
        {
          label: 'Valor Obra Vigente (Cliente)',
          value: eff.effectiveContractValue > 0 ? `$${fmt(eff.effectiveContractValue)}` : '—',
        },
        {
          label: 'Presupuesto Costo Vigente',
          value: eff.effectiveCostBudget > 0 ? `$${fmt(eff.effectiveCostBudget)}` : '—',
        },
        { label: 'Estado', value: obra.isActive !== false ? 'Activo' : 'Inactivo' },
      ],
      onEdit: () => {
        if (isReadOnlyUser) return;
        setEditingProjId(obra.id);
        setEditProjData({
          name: obra.name,
          clientId: obra.clientId || '',
          companyId: obra.companyId || '',
        });
      },
      onToggleActive: () => {
        if (!isReadOnlyUser) toggleCostCenterActive(obra.id);
      },
      onDelete: !isReadOnlyUser ? () => requestDeleteProject(obra) : undefined,
    });
  };

  const openAccountDetail = (acc: CODAccountComputed) => {
    setDetailModal({
      title: 'Ficha de Cuenta (Banco o Efectivo)',
      subtitle: acc.name,
      filename: `CDO_Cuenta_${acc.id}`,
      isActive: acc.isActive !== false,
      extraBadge: acc.type === 'banco' ? 'Banco' : 'Efectivo / Caja',
      fields: [
        { label: 'Nombre de Cuenta', value: acc.name, highlight: true },
        { label: 'No. Cuenta / CLABE', value: acc.accountNumber || '—' },
        { label: 'Tipo', value: acc.type === 'banco' ? 'Banco' : 'Efectivo / Caja' },
        { label: 'Empresa', value: acc.companyName },
        { label: 'Saldo Inicial', value: `$${fmt(acc.initialBalance)}` },
        { label: 'Total Ingresos', value: `$${fmt(acc.totalIncomes)}` },
        { label: 'Préstamos Depositados', value: `$${fmt(acc.totalLoanDeposits || 0)}` },
        { label: 'Total Egresos', value: `$${fmt(acc.totalExpenses)}` },
        { label: 'Saldo Actual', value: `$${fmt(acc.currentBalance)}`, highlight: true },
      ],
      onEdit: () => {
        if (isReadOnlyUser) return;
        setEditingAccId(acc.id);
        setEditAccData({
          name: acc.name,
          accountNumber: acc.accountNumber || '',
          type: acc.type,
          companyId: acc.companyId,
          initialBalance: String(acc.initialBalance),
        });
      },
      onToggleActive: () => {
        if (!isReadOnlyUser) toggleAccountActive(acc.id);
      },
      onDelete: isAdmin ? () => requestDeleteAccount(acc) : undefined,
    });
  };

  const openCompanyDetail = (co: CODCompany) => {
    setDetailModal({
      title: 'Ficha de Empresa',
      subtitle: co.name,
      filename: `CDO_Empresa_${co.id}`,
      isActive: co.isActive !== false,
      fields: [
        { label: 'Empresa', value: co.name, highlight: true },
        { label: 'Nombre Corto', value: co.shortName || co.name },
        { label: 'RFC', value: co.rfc || '—' },
        {
          label: 'Logotipo en Reportes PDF',
          value: co.logoUrl ? 'Configurado (se muestra en PDFs de esta Empresa)' : 'Sin logotipo',
        },
        { label: 'Estado', value: co.isActive !== false ? 'Activa' : 'Inactiva' },
      ],
      onEdit: () => {
        if (isReadOnlyUser) return;
        setEditingCompId(co.id);
        setEditCompData({ name: co.name, rfc: co.rfc || '', logoUrl: co.logoUrl || '' });
      },
      onToggleActive: () => {
        if (!isReadOnlyUser) toggleCompanyActive(co.id);
      },
      onDelete: isAdmin ? () => requestDeleteCompany(co) : undefined,
    });
  };

  const openConceptDetail = (c: CODConceptItem) => {
    const scopeName = c.companyId
      ? companies.find((co) => co.id === c.companyId)?.name || 'Empresa específica'
      : 'Universal (Todas las Empresas)';
    setDetailModal({
      title: 'Ficha de Concepto',
      subtitle: c.name,
      filename: `CDO_Concepto_${c.id}`,
      isActive: c.isActive !== false,
      extraBadge: c.kind === 'ingreso' ? 'Ingreso' : 'Egreso',
      fields: [
        { label: 'Nombre del Concepto', value: c.name, highlight: true },
        { label: 'Tipo', value: c.kind === 'ingreso' ? 'Concepto de Ingreso' : 'Concepto de Egreso' },
        { label: 'Alcance / Empresa', value: scopeName },
        { label: 'Estado', value: c.isActive !== false ? 'Activo' : 'Inactivo' },
      ],
      onEdit: () => {
        if (isReadOnlyUser) return;
        setEditingConceptId(c.id);
        setEditConceptData({ name: c.name, kind: c.kind, companyId: c.companyId || '' });
      },
      onToggleActive: () => {
        if (!isReadOnlyUser) toggleConceptActive(c.id);
      },
      onDelete: !isReadOnlyUser
        ? () =>
            setDeleteModal({
              title: '¿Eliminar concepto?',
              description: `Se eliminará permanentemente el concepto "${c.name}" de Supabase.`,
              onConfirm: () => deleteConcept(c.id),
            })
        : undefined,
    });
  };

  // Export active tab
  const handleExportCurrentTab = (format: 'excel' | 'pdf') => {
    const fn = format === 'excel' ? exportTableToExcel : exportTableToPDF;
    const brand = getCompanyReportBranding(activeCompanyObj);
    if (activeTab === 'clientes') {
      fn({
        ...brand,
        filename: 'CDO_Catalogo_Clientes',
        sheetName: 'Clientes',
        title: activeCompanyObj ? `Catálogo de Clientes · ${activeCompanyObj.name}` : 'Catálogo de Clientes',
        subtitle: `${filteredClients.length} registro(s)`,
        columns: [
          { header: 'Cliente', key: 'name', width: 30 },
          { header: 'Empresa', key: 'company', width: 22 },
          { header: 'RFC', key: 'rfc', width: 18 },
          { header: 'Contacto', key: 'contact', width: 24 },
          { header: 'Estado', key: 'status', width: 12 },
        ],
        rows: filteredClients.map((c) => ({
          name: c.name,
          company: c.companyId
            ? companies.find((co) => co.id === c.companyId)?.name || 'Empresa asignada'
            : 'Sin empresa fija',
          rfc: c.rfc || '—',
          contact: c.contact || '—',
          status: c.isActive !== false ? 'Activo' : 'Inactivo',
        })),
      });
    } else if (activeTab === 'contratistas') {
      fn({
        ...brand,
        filename: 'CDO_Catalogo_Contratistas_Proveedores',
        sheetName: 'Contratistas y Proveedores',
        title: 'Catálogo de Contratistas y Proveedores',
        subtitle: `${filteredContractors.length} registro(s)`,
        columns: [
          { header: 'Nombre / Razón Social', key: 'name', width: 28 },
          { header: 'Tipo', key: 'entityType', width: 14 },
          { header: 'Especialidad / Giro', key: 'specialty', width: 22 },
          { header: 'RFC', key: 'rfc', width: 18 },
          { header: 'Contacto', key: 'contact', width: 22 },
          { header: 'Estado', key: 'status', width: 12 },
        ],
        rows: filteredContractors.map((c) => ({
          name: c.name,
          entityType: c.entityType === 'proveedor' ? 'Proveedor' : 'Contratista',
          specialty: c.specialty || '—',
          rfc: c.rfc || '—',
          contact: c.contact || '—',
          status: c.isActive !== false ? 'Activo' : 'Inactivo',
        })),
      });
    } else if (activeTab === 'proyectos') {
      fn({
        ...brand,
        filename: 'CDO_Catalogo_Proyectos',
        sheetName: 'Proyectos',
        title: activeCompanyObj
          ? `Catálogo de Proyectos · ${activeCompanyObj.name}`
          : 'Catálogo de Proyectos y Obras',
        subtitle: `${filteredProjects.length} registro(s)`,
        columns: [
          { header: 'Proyecto / Obra', key: 'name', width: 32 },
          { header: 'Cliente', key: 'client', width: 24 },
          { header: 'Empresa', key: 'company', width: 24 },
          { header: 'Estado', key: 'status', width: 12 },
        ],
        rows: filteredProjects.map((p) => ({
          name: p.name,
          client: p.clientName || '—',
          company: p.companyId
            ? companies.find((c) => c.id === p.companyId)?.name || 'Sin Empresa fija'
            : 'Sin Empresa fija (Multi-empresa)',
          status: p.isActive !== false ? 'Activo' : 'Inactivo',
        })),
      });
    } else if (activeTab === 'bancos') {
      const activeAccs = filteredAccounts.filter((a) => a.isActive !== false);
      fn({
        ...brand,
        filename: 'CDO_Catalogo_Cuentas',
        sheetName: 'Cuentas Bancos y Efectivo',
        title: activeCompanyObj
          ? `Catálogo de Cuentas (Bancos y Efectivo) · ${activeCompanyObj.name}`
          : 'Catálogo de Cuentas (Bancos y Efectivo)',
        subtitle: `${filteredAccounts.length} cuenta(s)`,
        orientation: 'landscape',
        columns: [
          { header: 'Cuenta (Banco o Efectivo)', key: 'name', width: 26 },
          { header: 'No. Cuenta', key: 'accountNumber', width: 16 },
          { header: 'Tipo', key: 'type', width: 12 },
          { header: 'Empresa', key: 'company', width: 22 },
          { header: 'Saldo Inicial', key: 'initialBalance', format: 'currency', width: 16 },
          { header: 'Saldo Actual', key: 'currentBalance', format: 'currency', width: 16 },
          { header: 'Estado', key: 'status', width: 12 },
        ],
        rows: filteredAccounts.map((a) => ({
          name: a.name,
          accountNumber: a.accountNumber || '—',
          type: a.type === 'banco' ? 'Banco' : 'Efectivo',
          company: a.companyName,
          initialBalance: a.initialBalance,
          currentBalance: a.currentBalance,
          status: a.isActive !== false ? 'Activa' : 'Inactiva',
        })),
        summaryRow: {
          name: 'TOTALES (ACTIVAS)',
          initialBalance: activeAccs.reduce((s, a) => s + a.initialBalance, 0),
          currentBalance: activeAccs.reduce((s, a) => s + a.currentBalance, 0),
        },
      });
    } else if (activeTab === 'empresas') {
      fn({
        ...brand,
        filename: 'CDO_Catalogo_Empresas',
        sheetName: 'Empresas',
        title: 'Catálogo de Empresas',
        subtitle: `${filteredCompanies.length} empresa(s)`,
        columns: [
          { header: 'Empresa', key: 'name', width: 32 },
          { header: 'RFC', key: 'rfc', width: 18 },
          { header: 'Logotipo', key: 'logo', width: 14 },
          { header: 'Estado', key: 'status', width: 12 },
        ],
        rows: filteredCompanies.map((co) => ({
          name: co.name,
          rfc: co.rfc || '—',
          logo: co.logoUrl ? 'Configurado' : 'Sin logo',
          status: co.isActive !== false ? 'Activa' : 'Inactiva',
        })),
      });
    } else {
      fn({
        ...brand,
        filename: 'CDO_Catalogo_Conceptos',
        sheetName: 'Conceptos',
        title: 'Catálogo de Conceptos (Ingresos y Egresos)',
        subtitle: `${filteredConcepts.length} concepto(s)`,
        columns: [
          { header: 'Concepto', key: 'name', width: 32 },
          { header: 'Tipo', key: 'kind', width: 12 },
          { header: 'Empresa / Alcance', key: 'scope', width: 22 },
          { header: 'Estado', key: 'status', width: 12 },
        ],
        rows: filteredConcepts.map((c) => ({
          name: c.name,
          kind: c.kind === 'ingreso' ? 'Ingreso' : 'Egreso',
          scope: c.companyId
            ? companies.find((co) => co.id === c.companyId)?.name || 'Empresa específica'
            : 'Universal (Todas)',
          status: c.isActive !== false ? 'Activo' : 'Inactivo',
        })),
      });
    }
  };

  const tabs: {
    id: CatalogTab;
    label: string;
    count: number;
    icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'clientes', label: 'Clientes', count: filteredClients.length, icon: Users },
    {
      id: 'contratistas',
      label: 'Contratistas y Proveedores',
      count: contractors.length,
      icon: Briefcase,
    },
    { id: 'proyectos', label: 'Proyectos / Obras', count: filteredProjects.length, icon: FolderKanban },
    { id: 'bancos', label: 'Cuentas (Bancos y Efectivo)', count: visibleAccounts.length, icon: Landmark },
    { id: 'empresas', label: 'Empresas', count: visibleCompanies.length, icon: Building2 },
    { id: 'conceptos', label: 'Conceptos', count: filteredConcepts.length, icon: Tags },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
            Catálogos y Control Total
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Administra tus Clientes, Contratistas y Proveedores, Proyectos, Cuentas (Bancos y Efectivo), Empresas y Conceptos · Sincronizado con Supabase
          </p>
        </div>
        {activeCompanyObj && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-amber-300 rounded-xl text-xs font-bold self-start">
            <Lock className="w-3.5 h-3.5" />
            <span>Empresa activa: {activeCompanyObj.name}</span>
          </div>
        )}
      </div>

      {/* Operation Feedback Banner */}
      {banner && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs font-semibold ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs + Status Filter + Export */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => {
            const Icon = t.icon;
            const isTabActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  isTabActive
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Icon className={`w-4 h-4 ${isTabActive ? 'text-amber-400' : 'text-slate-500'}`} />
                <span>{t.label}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-md ${
                    isTabActive ? 'bg-amber-400/20 text-amber-300' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1 text-[11px]">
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
                className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                  activeFilter === st.id
                    ? 'bg-[#08264A] text-[#00ABD0]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => handleExportCurrentTab('excel')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportCurrentTab('pdf')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* TAB 1: CLIENTES (Independiente por Empresa - Point 2) */}
      {activeTab === 'clientes' && (
        <div className="space-y-4">
          {!isReadOnlyUser && (
          <form
            onSubmit={handleAddClient}
            className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div className="lg:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nombre o Razón Social del Cliente *
              </label>
              <input
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Ej. Constructora del Valle S.A. de C.V."
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Empresa *</label>
              {selectedCompanyFilter !== 'ALL' && activeCompanyObj ? (
                <div className="w-full px-3 py-2 text-xs font-bold bg-slate-100 border border-slate-300 text-slate-800 rounded-xl flex items-center justify-between gap-1.5">
                  <span className="truncate">{activeCompanyObj.name}</span>
                  <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                </div>
              ) : (
                <select
                  value={clientCompanyId}
                  onChange={(e) => setClientCompanyId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] cursor-pointer"
                >
                  <option value="">-- Sin empresa fija (Compartido) --</option>
                  {activeCompanies.map((co) => (
                    <option key={co.id} value={co.id}>
                      {co.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">RFC (Opcional)</label>
              <input
                type="text"
                value={clientRfc}
                onChange={(e) => setClientRfc(e.target.value)}
                placeholder="Ej. CVA200101ABC"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white font-mono uppercase"
              />
            </div>
            <div className="flex gap-2">
              <div className="flex-1 min-w-0">
                <label className="block text-xs font-bold text-slate-700 mb-1">Contacto</label>
                <input
                  type="text"
                  value={clientContact}
                  onChange={(e) => setClientContact(e.target.value)}
                  placeholder="Nombre o Tel."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl cursor-pointer shrink-0 flex items-center gap-1.5 h-[34px] self-end"
              >
                <PlusCircle className="w-3.5 h-3.5 text-amber-400" />
                <span>Agregar</span>
              </button>
            </div>
          </form>
          )}

          {/* Legacy unassigned clients helper banner */}
          {unassignedClients.length > 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-950">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">
                    {unassignedClients.length} cliente(s) sin Empresa asignada.
                  </span>{' '}
                  {selectedCompanyFilter === 'ALL'
                    ? 'Para que aparezcan en Ingresos, Egresos y Proyectos de su empresa correspondiente (sin compartirse), asígnales su Empresa directamente en la tabla de abajo.'
                    : 'Por seguridad e independencia por Empresa, los clientes sin Empresa fija no se muestran aquí. Cambia el filtro superior a "Todas (Consolidado)" para asignarles su Empresa en 1 clic.'}
                </div>
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#08264A] text-white">
                    <th className="py-3 px-4 text-left font-bold">Cliente</th>
                    <th className="py-3 px-4 text-left font-bold">Empresa</th>
                    <th className="py-3 px-4 text-left font-bold">RFC</th>
                    <th className="py-3 px-4 text-left font-bold">Contacto</th>
                    <th className="py-3 px-4 text-center font-bold">Estado</th>
                    <th className="py-3 px-4 text-center font-bold w-36">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredClients.map((cli) => {
                    const isEditing = editingClientId === cli.id;
                    const isAct = cli.isActive !== false;
                    const cliCoName = cli.companyId
                      ? companies.find((co) => co.id === cli.companyId)?.name || 'Empresa asignada'
                      : 'Sin empresa fija';
                    return (
                      <tr
                        key={cli.id}
                        className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50/90 opacity-60'}
                      >
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editClientData.name}
                              onChange={(e) =>
                                setEditClientData({ ...editClientData, name: e.target.value })
                              }
                              className="w-full px-2 py-1 border border-amber-400 rounded-lg text-xs"
                            />
                          ) : (
                            <span className={!isAct ? 'line-through' : ''}>{cli.name}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {isEditing ? (
                            <select
                              value={editClientData.companyId}
                              onChange={(e) =>
                                setEditClientData({ ...editClientData, companyId: e.target.value })
                              }
                              className="w-full px-2 py-1 border border-amber-400 rounded-lg text-xs bg-white cursor-pointer"
                            >
                              <option value="">-- Sin empresa fija --</option>
                              {companies.map((co) => (
                                <option key={co.id} value={co.id}>
                                  {co.name}
                                </option>
                              ))}
                            </select>
                          ) : cli.companyId ? (
                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-sky-50 text-[#08264A] border border-sky-200">
                              {cliCoName}
                            </span>
                          ) : !isReadOnlyUser ? (
                            <select
                              value=""
                              onChange={(e) => {
                                if (!e.target.value) return;
                                updateClient(cli.id, { companyId: e.target.value });
                              }}
                              className="px-2 py-1 text-[11px] font-bold bg-amber-50 border border-amber-400 text-amber-950 rounded-lg cursor-pointer"
                              title="Asignar Empresa a este cliente"
                            >
                              <option value="">⚠ Asignar Empresa...</option>
                              {activeCompanies.map((co) => (
                                <option key={co.id} value={co.id}>
                                  {co.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900">
                              Sin empresa fija
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editClientData.rfc}
                              onChange={(e) =>
                                setEditClientData({ ...editClientData, rfc: e.target.value })
                              }
                              className="w-full px-2 py-1 border border-amber-400 rounded-lg text-xs font-mono"
                            />
                          ) : (
                            cli.rfc || '—'
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editClientData.contact}
                              onChange={(e) =>
                                setEditClientData({ ...editClientData, contact: e.target.value })
                              }
                              className="w-full px-2 py-1 border border-amber-400 rounded-lg text-xs"
                            />
                          ) : (
                            cli.contact || '—'
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isAct
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {isAct ? 'Activo' : 'Inactivo'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-1">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editClientData.name.trim()) {
                                      updateClient(cli.id, {
                                        name: editClientData.name,
                                        rfc: editClientData.rfc,
                                        contact: editClientData.contact,
                                        companyId: editClientData.companyId || undefined,
                                      });
                                    }
                                    setEditingClientId(null);
                                  }}
                                  className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                                  title="Guardar"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingClientId(null)}
                                  className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                                  title="Cancelar"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openClientDetail(cli)}
                                  title="Ver ficha y exportar"
                                  className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                {!isReadOnlyUser && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingClientId(cli.id);
                                        setEditClientData({
                                          name: cli.name,
                                          rfc: cli.rfc || '',
                                          contact: cli.contact || '',
                                          companyId: cli.companyId || '',
                                        });
                                      }}
                                      title="Editar"
                                      className="p-1.5 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleClientActive(cli.id)}
                                      title={isAct ? 'Desactivar cliente' : 'Reactivar cliente'}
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
                                      onClick={() => requestDeleteClient(cli)}
                                      title="Eliminar cliente"
                                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredClients.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        No hay clientes registrados para {activeCompanyObj ? activeCompanyObj.name : 'este filtro'}. Agrega el primero arriba.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1B: CONTRATISTAS Y PROVEEDORES */}
      {activeTab === 'contratistas' && (
        <div className="space-y-4">
          {!isReadOnlyUser && (
            <form
              onSubmit={handleAddContractor}
              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
            >
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre del Contratista o Proveedor *
                </label>
                <input
                  type="text"
                  required
                  value={contractorName}
                  onChange={(e) => setContractorName(e.target.value)}
                  placeholder="Ej. Eléctrica del Norte / Aceros del Norte"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tipo *</label>
                <select
                  value={contractorEntityType}
                  onChange={(e) =>
                    setContractorEntityType(e.target.value as 'contratista' | 'proveedor')
                  }
                  className="w-full px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] cursor-pointer"
                >
                  <option value="contratista">Contratista</option>
                  <option value="proveedor">Proveedor (Materiales)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Especialidad / Giro
                </label>
                <input
                  type="text"
                  value={contractorSpecialty}
                  onChange={(e) => setContractorSpecialty(e.target.value)}
                  placeholder="Ej. Albañilería, Concreto..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">RFC (Opcional)</label>
                <input
                  type="text"
                  value={contractorRfc}
                  onChange={(e) => setContractorRfc(e.target.value)}
                  placeholder="RFC"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white font-mono uppercase"
                />
              </div>
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Contacto</label>
                  <input
                    type="text"
                    value={contractorContact}
                    onChange={(e) => setContractorContact(e.target.value)}
                    placeholder="Tel. o correo"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl cursor-pointer shrink-0 flex items-center gap-1.5 h-[34px] self-end"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-amber-400" />
                  <span>Agregar</span>
                </button>
              </div>
            </form>
          )}

          {/* Filter by Contratista vs Proveedor */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1 text-[11px]">
              {(
                [
                  { id: 'ALL', label: `Todos (${contractors.length})` },
                  {
                    id: 'contratista',
                    label: `Contratistas (${contractors.filter((c) => (c.entityType || 'contratista') === 'contratista').length})`,
                  },
                  {
                    id: 'proveedor',
                    label: `Proveedores (${contractors.filter((c) => c.entityType === 'proveedor').length})`,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setContractorTypeFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    contractorTypeFilter === opt.id
                      ? 'bg-[#08264A] text-[#00ABD0]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-slate-500">
              Tanto Contratistas como Proveedores pueden llevar contratos/pedidos, pagos y saldo por pagar por obra.
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#08264A] text-white">
                    <th className="py-3 px-4 text-left font-bold">Contratista / Proveedor</th>
                    <th className="py-3 px-4 text-left font-bold">Especialidad / Giro</th>
                    <th className="py-3 px-4 text-right font-bold whitespace-nowrap">Contratado</th>
                    <th className="py-3 px-4 text-right font-bold whitespace-nowrap">Pagado</th>
                    <th className="py-3 px-4 text-right font-bold whitespace-nowrap bg-[#061830] text-amber-300">
                      Por Pagar
                    </th>
                    <th className="py-3 px-4 text-center font-bold">Estado</th>
                    <th className="py-3 px-4 text-center font-bold w-48">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredContractors.map((ctr) => {
                    const isEditing = editingContractorId === ctr.id;
                    const isAct = ctr.isActive !== false;
                    const stats = contractorGlobalStats.get(ctr.id);
                    const isProveedor = ctr.entityType === 'proveedor';
                    return (
                      <tr
                        key={ctr.id}
                        className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50/90 opacity-60'}
                      >
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {isEditing ? (
                            <div className="space-y-1">
                              <input
                                type="text"
                                value={editContractorData.name}
                                onChange={(e) =>
                                  setEditContractorData({
                                    ...editContractorData,
                                    name: e.target.value,
                                  })
                                }
                                className="w-full px-2 py-1 border border-amber-400 rounded-lg text-xs"
                              />
                              <select
                                value={editContractorData.entityType}
                                onChange={(e) =>
                                  setEditContractorData({
                                    ...editContractorData,
                                    entityType: e.target.value as 'contratista' | 'proveedor',
                                  })
                                }
                                className="w-full px-2 py-1 border border-slate-300 rounded-lg text-[11px] font-bold"
                              >
                                <option value="contratista">Contratista</option>
                                <option value="proveedor">Proveedor</option>
                              </select>
                            </div>
                          ) : (
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={!isAct ? 'line-through' : ''}>{ctr.name}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                    isProveedor
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {isProveedor ? 'Proveedor' : 'Contratista'}
                                </span>
                              </div>
                              {(ctr.rfc || ctr.contact) && (
                                <div className="text-[10px] text-slate-500 font-normal mt-0.5">
                                  {ctr.rfc ? <span className="font-mono">{ctr.rfc}</span> : null}
                                  {ctr.rfc && ctr.contact ? ' · ' : ''}
                                  {ctr.contact || ''}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {isEditing ? (
                            <div className="space-y-1">
                              <input
                                type="text"
                                value={editContractorData.specialty}
                                onChange={(e) =>
                                  setEditContractorData({
                                    ...editContractorData,
                                    specialty: e.target.value,
                                  })
                                }
                                placeholder="Especialidad"
                                className="w-full px-2 py-1 border border-amber-400 rounded-lg text-xs"
                              />
                              <div className="grid grid-cols-2 gap-1">
                                <input
                                  type="text"
                                  value={editContractorData.rfc}
                                  onChange={(e) =>
                                    setEditContractorData({
                                      ...editContractorData,
                                      rfc: e.target.value,
                                    })
                                  }
                                  placeholder="RFC"
                                  className="w-full px-2 py-1 border border-slate-300 rounded-lg text-[11px] font-mono"
                                />
                                <input
                                  type="text"
                                  value={editContractorData.contact}
                                  onChange={(e) =>
                                    setEditContractorData({
                                      ...editContractorData,
                                      contact: e.target.value,
                                    })
                                  }
                                  placeholder="Contacto"
                                  className="w-full px-2 py-1 border border-slate-300 rounded-lg text-[11px]"
                                />
                              </div>
                            </div>
                          ) : (
                            <div>
                              <div>{ctr.specialty || '—'}</div>
                              {stats && stats.projectsCount > 0 && (
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  En {stats.projectsCount} obra(s)
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 font-semibold">
                          ${fmt(stats?.totalContracted || 0)}
                          {((stats?.totalRetainedReal || 0) > 0 || stats?.hasRetentionVariance) && (
                            <div className="text-[10px] text-amber-700 font-semibold flex items-center justify-end gap-1 flex-wrap">
                              <span>Ret. real ${fmt(stats!.totalRetainedReal)}</span>
                              {stats?.hasRetentionVariance && (
                                <span
                                  className="px-1 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-300 font-sans font-bold text-[9px]"
                                  title={`Retención real ($${fmt(stats.totalRetainedReal)}) difiere de la teórica ($${fmt(stats.totalRetainedTheoretical)}) por pagos exentos en 0% o editados manualmente.`}
                                >
                                  Dif.
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-bold">
                          ${fmt(stats?.totalPaid || 0)}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums font-black bg-slate-50/70 ${
                            (stats?.totalPendingExigible || 0) > 0
                              ? 'text-amber-700'
                              : 'text-slate-500'
                          }`}
                        >
                          ${fmt(stats?.totalPendingExigible || 0)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isAct
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {isAct ? 'Activo' : 'Inactivo'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editContractorData.name.trim()) {
                                      updateContractor(ctr.id, editContractorData);
                                    }
                                    setEditingContractorId(null);
                                  }}
                                  className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                                  title="Guardar"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingContractorId(null)}
                                  className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                                  title="Cancelar"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setStatementContractorId(ctr.id)}
                                  title="Ver Estado de Cuenta Global (todas las obras)"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-[#08264A] bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
                                >
                                  <Wallet className="w-3 h-3 text-amber-600" />
                                  <span>Edo. Cta.</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openContractorDetail(ctr)}
                                  title="Ver ficha y exportar"
                                  className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                {!isReadOnlyUser && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingContractorId(ctr.id);
                                        setEditContractorData({
                                          name: ctr.name,
                                          entityType: ctr.entityType || 'contratista',
                                          specialty: ctr.specialty || '',
                                          rfc: ctr.rfc || '',
                                          contact: ctr.contact || '',
                                        });
                                      }}
                                      title="Editar"
                                      className="p-1.5 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleContractorActive(ctr.id)}
                                      title={isAct ? 'Desactivar' : 'Reactivar'}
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
                                      onClick={() => requestDeleteContractor(ctr)}
                                      title="Eliminar"
                                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredContractors.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No hay contratistas o beneficiarios registrados con este filtro. Agrega el primero arriba.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PROYECTOS / OBRAS */}
      {activeTab === 'proyectos' && (
        <div className="space-y-4">
          {!isReadOnlyUser && (
            <form
              onSubmit={handleAddProject}
              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre del Proyecto / Obra *
                </label>
                <input
                  type="text"
                  required
                  value={projName}
                  onChange={(e) => setProjName(e.target.value)}
                  placeholder="Ej. Torre Residencial Norte"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Cliente Asignado</label>
                <select
                  value={projClientId}
                  onChange={(e) => setProjClientId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] cursor-pointer"
                >
                  <option value="">-- Sin cliente específico --</option>
                  {activeClients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <div className="flex-1">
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
                      value={projCompanyId}
                      onChange={(e) => setProjCompanyId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] cursor-pointer"
                    >
                      <option value="">-- Sin Empresa fija (Multi-empresa) --</option>
                      {activeCompanies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl cursor-pointer shrink-0 flex items-center gap-1.5 h-[34px] self-end"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-amber-400" />
                  <span>Agregar</span>
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#08264A] text-white">
                    <th className="py-3 px-4 text-left font-bold">Proyecto / Obra</th>
                    <th className="py-3 px-4 text-left font-bold">Cliente</th>
                    <th className="py-3 px-4 text-left font-bold">Empresa</th>
                    <th className="py-3 px-4 text-center font-bold">Estado</th>
                    <th className="py-3 px-4 text-center font-bold w-36">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredProjects.map((obra) => {
                    const isEditing = editingProjId === obra.id;
                    const isAct = obra.isActive !== false;
                    const coName = obra.companyId
                      ? companies.find((c) => c.id === obra.companyId)?.name || 'Sin Empresa fija'
                      : 'Sin Empresa fija (Multi-empresa)';
                    return (
                      <tr
                        key={obra.id}
                        className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50/90 opacity-60'}
                      >
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editProjData.name}
                              onChange={(e) =>
                                setEditProjData({ ...editProjData, name: e.target.value })
                              }
                              className="w-full px-2 py-1 border border-amber-400 rounded-lg text-xs"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => openProjectDossier(obra.id)}
                              className={`text-left hover:text-amber-700 cursor-pointer ${
                                !isAct ? 'line-through' : ''
                              }`}
                              title="Abrir expediente individual del proyecto"
                            >
                              {obra.name}
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {isEditing ? (
                            <select
                              value={editProjData.clientId}
                              onChange={(e) =>
                                setEditProjData({ ...editProjData, clientId: e.target.value })
                              }
                              className="w-full px-2 py-1 border border-amber-400 rounded-lg text-xs"
                            >
                              <option value="">-- Sin cliente --</option>
                              {clients.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            obra.clientName || '—'
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {isEditing ? (
                            activeCompanyObj ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 text-slate-700 font-bold text-[11px]">
                                <Lock className="w-3 h-3" />
                                {activeCompanyObj.name}
                              </span>
                            ) : (
                              <select
                                value={editProjData.companyId}
                                onChange={(e) =>
                                  setEditProjData({ ...editProjData, companyId: e.target.value })
                                }
                                className="w-full px-2 py-1 border border-amber-400 rounded-lg text-xs"
                              >
                                <option value="">-- Sin Empresa fija (Multi-empresa) --</option>
                                {visibleCompanies.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            )
                          ) : (
                            coName
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isAct
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {isAct ? 'Activo' : 'Inactivo'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-1">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editProjData.name.trim()) {
                                      updateCostCenter(obra.id, {
                                        name: editProjData.name.trim(),
                                        clientId: editProjData.clientId || undefined,
                                        companyId: editProjData.companyId || undefined,
                                      });
                                    }
                                    setEditingProjId(null);
                                  }}
                                  className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                                  title="Guardar"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingProjId(null)}
                                  className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                                  title="Cancelar"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openProjectDossier(obra.id)}
                                  title="Abrir expediente completo del proyecto"
                                  className="inline-flex items-center gap-1 px-2 py-1 bg-[#08264A] hover:bg-black text-[#00ABD0] text-[10px] font-bold rounded-lg cursor-pointer mr-1"
                                >
                                  <FolderOpen className="w-3 h-3" />
                                  <span>Expediente</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openProjectDetail(obra)}
                                  title="Ver ficha rápida y exportar"
                                  className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                {!isReadOnlyUser && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingProjId(obra.id);
                                        setEditProjData({
                                          name: obra.name,
                                          clientId: obra.clientId || '',
                                          companyId: obra.companyId || '',
                                        });
                                      }}
                                      title="Editar"
                                      className="p-1.5 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleCostCenterActive(obra.id)}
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
                                      onClick={() => requestDeleteProject(obra)}
                                      title="Eliminar proyecto"
                                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredProjects.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No hay proyectos registrados con este filtro. Agrega el primero arriba.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CUENTAS (BANCOS Y EFECTIVO) */}
      {activeTab === 'bancos' && (
        <div className="space-y-4">
          {!isReadOnlyUser && (
            <form
              onSubmit={handleAddAccount}
              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
            >
              <div className="lg:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cuenta (Banco o Efectivo / Caja) *
                </label>
                <input
                  type="text"
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="Ej. BBVA Cuenta 2 / Caja Chica Efectivo"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">No. Cuenta / CLABE</label>
                <input
                  type="text"
                  value={accNumber}
                  onChange={(e) => setAccNumber(e.target.value)}
                  placeholder="Ej. *4821"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tipo *</label>
                <select
                  value={accType}
                  onChange={(e) => setAccType(e.target.value as 'banco' | 'efectivo')}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] cursor-pointer"
                >
                  <option value="banco">Banco</option>
                  <option value="efectivo">Efectivo / Caja</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Empresa {activeCompanyObj ? '(Fija)' : '*'}
                </label>
                {activeCompanyObj ? (
                  <div className="w-full px-3 py-2 text-xs font-bold bg-slate-100 border border-slate-300 text-slate-800 rounded-xl flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                    <span className="truncate">{activeCompanyObj.name}</span>
                  </div>
                ) : (
                  <select
                    required
                    value={accCompanyId}
                    onChange={(e) => setAccCompanyId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] cursor-pointer"
                  >
                    {activeCompanies.length === 0 && (
                      <option value="">-- Crea una Empresa primero --</option>
                    )}
                    {activeCompanies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="flex gap-2">
                <div className="flex-1 min-w-0">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Saldo Inicial {isAdmin ? '*' : '· Solo Admin'}
                  </label>
                  <CurrencyInput
                    min={0}
                    required
                    disabled={!isAdmin}
                    value={isAdmin ? accInitial : '0'}
                    onChange={(v) => setAccInitial(v)}
                    maxTextSize="sm"
                    className={`w-full px-3 py-2 font-bold border rounded-xl focus:outline-hidden ${
                      isAdmin
                        ? 'bg-slate-50 border-slate-300 focus:border-[#0166FE] focus:bg-white'
                        : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                  />
                </div>
                <button
                  type="submit"
                  disabled={activeCompanies.length === 0}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-black disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer shrink-0 flex items-center gap-1 h-[34px] self-end"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-amber-400" />
                  <span>Alta</span>
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#08264A] text-white">
                    <th className="py-3 px-4 text-left font-bold">Cuenta (Banco o Efectivo)</th>
                    <th className="py-3 px-3 text-left font-bold">No. Cuenta</th>
                    <th className="py-3 px-3 text-center font-bold">Tipo</th>
                    <th className="py-3 px-4 text-left font-bold">Empresa</th>
                    <th className="py-3 px-4 text-right font-bold">Saldo Inicial</th>
                    <th className="py-3 px-4 text-right font-bold">Saldo Actual</th>
                    <th className="py-3 px-3 text-center font-bold">Estado</th>
                    <th className="py-3 px-4 text-center font-bold w-36">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredAccounts.map((acc) => {
                    const isEditing = editingAccId === acc.id;
                    const isAct = acc.isActive !== false;
                    return (
                      <tr
                        key={acc.id}
                        className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50/90 opacity-60'}
                      >
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editAccData.name}
                              onChange={(e) =>
                                setEditAccData({ ...editAccData, name: e.target.value })
                              }
                              className="w-full px-2 py-1 border border-amber-400 rounded-lg text-xs"
                            />
                          ) : (
                            <div className="flex items-center gap-2">
                              {acc.type === 'banco' ? (
                                <Landmark className="w-3.5 h-3.5 text-[#08264A]" />
                              ) : (
                                <Banknote className="w-3.5 h-3.5 text-emerald-700" />
                              )}
                              <span className={!isAct ? 'line-through' : ''}>{acc.name}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-600">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editAccData.accountNumber}
                              onChange={(e) =>
                                setEditAccData({ ...editAccData, accountNumber: e.target.value })
                              }
                              className="w-24 px-2 py-1 border border-amber-400 rounded-lg text-xs font-mono"
                            />
                          ) : (
                            acc.accountNumber || '—'
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {isEditing ? (
                            <select
                              value={editAccData.type}
                              onChange={(e) =>
                                setEditAccData({
                                  ...editAccData,
                                  type: e.target.value as 'banco' | 'efectivo',
                                })
                              }
                              className="px-2 py-1 border border-amber-400 rounded-lg text-xs"
                            >
                              <option value="banco">Banco</option>
                              <option value="efectivo">Efectivo</option>
                            </select>
                          ) : (
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              {acc.type === 'banco' ? 'Banco' : 'Efectivo'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {isEditing ? (
                            <select
                              value={editAccData.companyId}
                              onChange={(e) =>
                                setEditAccData({ ...editAccData, companyId: e.target.value })
                              }
                              className="w-full px-2 py-1 border border-amber-400 rounded-lg text-xs"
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
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {isEditing && isAdmin ? (
                            <CurrencyInput
                              min={0}
                              value={editAccData.initialBalance}
                              onChange={(v) =>
                                setEditAccData({ ...editAccData, initialBalance: v })
                              }
                              maxTextSize="xs"
                              className="w-36 min-w-[135px] px-2 py-1 border border-amber-400 rounded-lg text-right"
                            />
                          ) : (
                            `$${fmt(acc.initialBalance)}`
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-black text-[#08264A]">
                          ${fmt(acc.currentBalance)}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isAct
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {isAct ? 'Activa' : 'Inactiva'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-1">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const num = parseFloat(editAccData.initialBalance);
                                    updateAccount(acc.id, {
                                      name: editAccData.name.trim() || acc.name,
                                      accountNumber: editAccData.accountNumber.trim() || undefined,
                                      type: editAccData.type,
                                      companyId: editAccData.companyId,
                                      initialBalance:
                                        isAdmin && Number.isFinite(num)
                                          ? num
                                          : acc.initialBalance,
                                    });
                                    setEditingAccId(null);
                                  }}
                                  className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                                  title="Guardar"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingAccId(null)}
                                  className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                                  title="Cancelar"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openAccountDetail(acc)}
                                  title="Ver ficha y exportar"
                                  className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                {!isReadOnlyUser && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingAccId(acc.id);
                                        setEditAccData({
                                          name: acc.name,
                                          accountNumber: acc.accountNumber || '',
                                          type: acc.type,
                                          companyId: acc.companyId,
                                          initialBalance: String(acc.initialBalance),
                                        });
                                      }}
                                      title="Editar"
                                      className="p-1.5 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleAccountActive(acc.id)}
                                      title={isAct ? 'Desactivar cuenta' : 'Reactivar cuenta'}
                                      className={`p-1.5 rounded-lg cursor-pointer ${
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
                                        onClick={() => requestDeleteAccount(acc)}
                                        title="Eliminar cuenta"
                                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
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
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No hay cuentas registradas con este filtro. Da de alta la primera arriba.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EMPRESAS */}
      {activeTab === 'empresas' && (
        <div className="space-y-4">
          {!isReadOnlyUser && (
            <form
              onSubmit={handleAddCompany}
              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-3"
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-5">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nombre de la Empresa *
                  </label>
                  <input
                    type="text"
                    required
                    value={compName}
                    onChange={(e) => setCompName(e.target.value)}
                    placeholder="Ej. Constructora A / Comercializadora B"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-bold text-slate-700 mb-1">RFC (Opcional)</label>
                  <input
                    type="text"
                    value={compRfc}
                    onChange={(e) => setCompRfc(e.target.value)}
                    placeholder="RFC"
                    className="w-full px-3 py-2 text-xs font-mono uppercase bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
                  />
                </div>
                <div className="md:col-span-4 flex items-center gap-2">
                  <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 rounded-xl text-xs font-bold text-slate-700 cursor-pointer h-[34px]">
                    <Upload className="w-3.5 h-3.5 text-amber-600" />
                    <span className="truncate">{compLogoUrl ? 'Cambiar Logo' : 'Subir Logo (PDF)'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        void handleLogoFileSelected(e.target.files?.[0], (url) => setCompLogoUrl(url));
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {compLogoUrl && (
                    <div className="relative shrink-0">
                      <img
                        src={compLogoUrl}
                        alt="Vista previa logo"
                        className="w-9 h-9 rounded-lg object-contain border border-slate-200 bg-white p-0.5"
                      />
                      <button
                        type="button"
                        onClick={() => setCompLogoUrl('')}
                        title="Quitar logo"
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  )}
                  <button
                    type="submit"
                    className="px-4 py-2 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl cursor-pointer shrink-0 flex items-center gap-1.5 h-[34px]"
                  >
                    <PlusCircle className="w-3.5 h-3.5 text-amber-400" />
                    <span>Agregar</span>
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                El logotipo opcional de cada Empresa se imprime automáticamente en los encabezados de sus reportes PDF (Expedientes de Proyecto, Estados de Cuenta, Ingresos, Egresos y Resumen).
              </p>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#08264A] text-white">
                    <th className="py-3 px-4 text-left font-bold">
                      Empresa (Columna en Resumen)
                    </th>
                    <th className="py-3 px-4 text-left font-bold">Logotipo (PDF)</th>
                    <th className="py-3 px-4 text-left font-bold">RFC</th>
                    <th className="py-3 px-4 text-center font-bold">Estado</th>
                    <th className="py-3 px-4 text-center font-bold w-36">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredCompanies.map((co) => {
                    const isEditing = editingCompId === co.id;
                    const isAct = co.isActive !== false;
                    return (
                      <tr
                        key={co.id}
                        className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50/90 opacity-60'}
                      >
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editCompData.name}
                              onChange={(e) =>
                                setEditCompData({ ...editCompData, name: e.target.value })
                              }
                              className="w-full px-2 py-1 border border-amber-400 rounded-lg text-xs"
                            />
                          ) : (
                            <span className={!isAct ? 'line-through' : ''}>{co.name}</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {isEditing ? (
                            <div className="flex items-center gap-2">
                              {editCompData.logoUrl ? (
                                <img
                                  src={editCompData.logoUrl}
                                  alt={co.name}
                                  className="w-8 h-8 rounded-lg object-contain border border-slate-200 bg-white p-0.5"
                                />
                              ) : (
                                <span className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
                                  <ImageIcon className="w-4 h-4" />
                                </span>
                              )}
                              <label className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold cursor-pointer">
                                Subir
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  className="hidden"
                                  onChange={(e) => {
                                    void handleLogoFileSelected(e.target.files?.[0], (url) =>
                                      setEditCompData((prev) => ({ ...prev, logoUrl: url }))
                                    );
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              {editCompData.logoUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditCompData((prev) => ({ ...prev, logoUrl: '' }))
                                  }
                                  className="px-2 py-1 text-rose-600 hover:bg-rose-50 rounded-lg text-[11px] font-bold cursor-pointer"
                                >
                                  Quitar
                                </button>
                              )}
                            </div>
                          ) : co.logoUrl ? (
                            <div className="flex items-center gap-2">
                              <img
                                src={co.logoUrl}
                                alt={co.name}
                                className="w-8 h-8 rounded-lg object-contain border border-slate-200 bg-white p-0.5"
                              />
                              <span className="text-[11px] font-semibold text-emerald-700">
                                Activo en PDF
                              </span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">Sin logo</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editCompData.rfc}
                              onChange={(e) =>
                                setEditCompData({ ...editCompData, rfc: e.target.value })
                              }
                              className="w-full px-2 py-1 border border-amber-400 rounded-lg text-xs font-mono"
                            />
                          ) : (
                            co.rfc || '—'
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isAct
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {isAct ? 'Activa' : 'Inactiva'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-1">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editCompData.name.trim()) {
                                      updateCompany(co.id, {
                                        name: editCompData.name.trim(),
                                        shortName: editCompData.name.trim(),
                                        rfc: editCompData.rfc.trim() || undefined,
                                        logoUrl: editCompData.logoUrl || undefined,
                                      });
                                    }
                                    setEditingCompId(null);
                                  }}
                                  className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                                  title="Guardar"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCompId(null)}
                                  className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                                  title="Cancelar"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openCompanyDetail(co)}
                                  title="Ver ficha y exportar"
                                  className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                {!isReadOnlyUser && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingCompId(co.id);
                                        setEditCompData({
                                          name: co.name,
                                          rfc: co.rfc || '',
                                          logoUrl: co.logoUrl || '',
                                        });
                                      }}
                                      title="Editar nombre, RFC o logotipo"
                                      className="p-1.5 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleCompanyActive(co.id)}
                                      title={isAct ? 'Desactivar Empresa' : 'Reactivar Empresa'}
                                      className={`p-1.5 rounded-lg cursor-pointer ${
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
                                        onClick={() => requestDeleteCompany(co)}
                                        title="Eliminar Empresa"
                                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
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
                  {filteredCompanies.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No hay Empresas registradas con este filtro. Agrega la primera arriba.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: CONCEPTOS DE INGRESOS Y EGRESOS */}
      {activeTab === 'conceptos' && (
        <div className="space-y-4">
          {!isReadOnlyUser && (
            <form
              onSubmit={handleAddConcept}
              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-3"
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-3">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tipo de Concepto *</label>
                  <select
                    value={conceptKind}
                    onChange={(e) => setConceptKind(e.target.value as 'ingreso' | 'egreso')}
                    className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] cursor-pointer"
                  >
                    <option value="ingreso">Concepto de Ingreso</option>
                    <option value="egreso">Concepto de Egreso</option>
                  </select>
                </div>
                <div className="md:col-span-4">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nombre del Concepto *</label>
                  <input
                    type="text"
                    required
                    value={conceptName}
                    onChange={(e) => setConceptName(e.target.value)}
                    placeholder="Ej. Pago de Permisos / Anticipo Proyecto"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Empresa / Alcance</label>
                  <select
                    value={conceptCompanyId}
                    onChange={(e) => setConceptCompanyId(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] cursor-pointer"
                  >
                    <option value="">Universal (Todas las Empresas)</option>
                    {activeCompanies.map((co) => (
                      <option key={co.id} value={co.id}>
                        Solo {co.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <button
                    type="submit"
                    className="w-full px-4 py-2 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl cursor-pointer flex items-center justify-center gap-1.5 h-[34px]"
                  >
                    <PlusCircle className="w-3.5 h-3.5 text-amber-400" />
                    <span>Agregar</span>
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                <p className="text-[11px] text-slate-500">
                  Puedes dejar un concepto como <strong>Universal</strong> o asignarlo solo a una <strong>Empresa</strong>. También puedes editarlo, desactivarlo o eliminarlo aquí o directo desde los formularios de Ingresos/Egresos.
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-500">Filtrar alcance:</span>
                  <select
                    value={conceptScopeFilter}
                    onChange={(e) => setConceptScopeFilter(e.target.value)}
                    className="px-2.5 py-1 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
                  >
                    <option value="ALL">Todos</option>
                    <option value="UNIVERSAL">Solo Universales</option>
                    {activeCompanies.map((co) => (
                      <option key={co.id} value={co.id}>
                        Solo {co.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(['ingreso', 'egreso'] as const).map((kind) => {
              const list = filteredConcepts.filter((c) => c.kind === kind);
              return (
                <div
                  key={kind}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs"
                >
                  <div className="px-4 py-3 bg-[#08264A] text-white text-xs font-bold uppercase tracking-wide">
                    {kind === 'ingreso' ? 'Conceptos de Ingresos' : 'Conceptos de Egresos'} ({list.length})
                  </div>
                  <div className="divide-y divide-slate-100">
                    {list.map((c) => {
                      const isEditing = editingConceptId === c.id;
                      const isAct = c.isActive !== false;
                      const compScopeName = c.companyId
                        ? companies.find((co) => co.id === c.companyId)?.name
                        : null;
                      return (
                        <div
                          key={c.id}
                          className={`px-4 py-2.5 flex items-center justify-between gap-2 text-xs ${
                            !isAct ? 'bg-slate-50/90 opacity-60' : ''
                          }`}
                        >
                          {isEditing ? (
                            <div className="flex-1 flex flex-wrap items-center gap-1.5">
                              <input
                                type="text"
                                value={editConceptData.name}
                                onChange={(e) =>
                                  setEditConceptData({ ...editConceptData, name: e.target.value })
                                }
                                className="flex-1 min-w-[120px] px-2 py-1 border border-amber-400 rounded-lg text-xs"
                              />
                              <select
                                value={editConceptData.kind}
                                onChange={(e) =>
                                  setEditConceptData({
                                    ...editConceptData,
                                    kind: e.target.value as 'ingreso' | 'egreso',
                                  })
                                }
                                className="px-2 py-1 border border-amber-400 rounded-lg text-xs"
                              >
                                <option value="ingreso">Ingreso</option>
                                <option value="egreso">Egreso</option>
                              </select>
                              <select
                                value={editConceptData.companyId}
                                onChange={(e) =>
                                  setEditConceptData({
                                    ...editConceptData,
                                    companyId: e.target.value,
                                  })
                                }
                                className="px-2 py-1 border border-amber-400 rounded-lg text-xs"
                              >
                                <option value="">Universal</option>
                                {activeCompanies.map((co) => (
                                  <option key={co.id} value={co.id}>
                                    {co.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`font-semibold text-slate-800 truncate ${
                                  !isAct ? 'line-through' : ''
                                }`}
                              >
                                {c.name}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                  compScopeName
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {compScopeName || 'Universal'}
                              </span>
                              {!isAct && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700 shrink-0">
                                  Inactivo
                                </span>
                              )}
                            </div>
                          )}

                          <div className="inline-flex items-center gap-1 shrink-0">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editConceptData.name.trim()) {
                                      updateConcept(c.id, {
                                        name: editConceptData.name.trim(),
                                        kind: editConceptData.kind,
                                        companyId: editConceptData.companyId || undefined,
                                      });
                                    }
                                    setEditingConceptId(null);
                                  }}
                                  className="p-1 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                                  title="Guardar"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingConceptId(null)}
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
                                  onClick={() => openConceptDetail(c)}
                                  title="Ver ficha y exportar"
                                  className="p-1 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                {!isReadOnlyUser && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingConceptId(c.id);
                                        setEditConceptData({
                                          name: c.name,
                                          kind: c.kind,
                                          companyId: c.companyId || '',
                                        });
                                      }}
                                      title="Editar concepto"
                                      className="p-1 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleConceptActive(c.id)}
                                      title={isAct ? 'Desactivar concepto' : 'Reactivar concepto'}
                                      className={`p-1 rounded cursor-pointer ${
                                        isAct
                                          ? 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                                          : 'text-emerald-600 hover:bg-emerald-50'
                                      }`}
                                    >
                                      <Power className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDeleteModal({
                                          title: '¿Eliminar concepto?',
                                          description: `Se eliminará permanentemente el concepto "${c.name}" de Supabase.`,
                                          onConfirm: () => deleteConcept(c.id),
                                        })
                                      }
                                      title="Eliminar concepto"
                                      className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {list.length === 0 && (
                      <div className="py-6 text-center text-xs text-slate-400">
                        Sin conceptos guardados con este filtro.
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ZONA AVANZADA · MANTENIMIENTO Y REINICIO (SOLO ADMIN, COLAPSADA POR DEFECTO) */}
      {isAdmin && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs mt-6">
          <button
            type="button"
            onClick={() => setShowAdvancedZone((prev) => !prev)}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 bg-slate-50 hover:bg-slate-100/80 transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
              <div>
                <div className="text-xs font-black text-slate-900 uppercase tracking-wide">
                  Zona Avanzada · Mantenimiento y Reinicio (Solo Admin)
                </div>
                <div className="text-[11px] text-slate-500">
                  Herramientas protegidas con doble confirmación (escribir BORRAR) para reiniciar movimientos o limpiar datos de muestra.
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 shrink-0">
              <span>{showAdvancedZone ? 'Ocultar' : 'Desplegar'}</span>
              {showAdvancedZone ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </span>
          </button>

          {showAdvancedZone && (
            <div className="p-5 border-t border-rose-200 bg-rose-50/40 space-y-4">
              <div className="flex items-start gap-2.5 text-xs text-rose-950 bg-white border border-rose-200 rounded-xl p-3.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Uso exclusivo del Administrador General</div>
                  <p className="text-[11px] text-rose-900/90 mt-0.5">
                    Estas acciones eliminan registros de forma irreversible en Supabase y afectan a todos los usuarios. Para ejecutar cualquiera de ellas deberás confirmar escribiendo la palabra <strong>BORRAR</strong>.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmReset('movements')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-amber-50 text-amber-900 border border-amber-300 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5 text-amber-700" />
                  <span>Vaciar Movimientos ($0.00)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmReset('all')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-2xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Borrar Datos de Muestra (Todo en Cero)</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Global Multi-Project Contractor Statement Modal (Feature C) */}
      {statementContractor && statementStats && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
          onClick={() => setStatementContractorId(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#08264A] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  {activeCompanyObj
                    ? `Estado de Cuenta · Solo Empresa: ${activeCompanyObj.name}`
                    : 'Estado de Cuenta Consolidado (Todas las Empresas)'}
                </div>
                <h2 className="text-base md:text-lg font-black">{statementContractor.name}</h2>
                <p className="text-[11px] text-slate-300">
                  {statementContractor.specialty || 'Contratista / Proveedor'}
                  {statementContractor.rfc ? ` · RFC: ${statementContractor.rfc}` : ''}
                  {statementContractor.contact ? ` · ${statementContractor.contact}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportContractorStatement('excel')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportContractorStatement('pdf')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatementContractorId(null)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                  title="Cerrar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              {/* 4 Global KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="min-w-0 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate">
                    Total Contratado
                  </div>
                  <AutoFitMoney
                    text={`$${fmt(statementStats.totalContracted)}`}
                    maxSize="lg"
                    className="font-black text-slate-900 mt-0.5"
                  />
                  <div className="text-[10px] text-slate-500">
                    En {statementStats.projectsCount} obra(s)
                  </div>
                </div>
                <div className="min-w-0 bg-amber-50/70 border border-amber-200 rounded-xl p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 truncate">
                    Fondo Retenido (Real)
                  </div>
                  <AutoFitMoney
                    text={`$${fmt(statementStats.totalRetained)}`}
                    maxSize="lg"
                    className="font-black text-amber-800 mt-0.5"
                  />
                  <div className="text-[10px] text-amber-700">
                    Acum. real ${fmt(statementStats.totalRetainedReal)} · Teórica ${fmt(statementStats.totalRetainedTheoretical)}
                  </div>
                </div>
                <div className="min-w-0 bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 truncate">
                    Total Pagado (Neto)
                  </div>
                  <AutoFitMoney
                    text={`$${fmt(statementStats.totalPaid)}`}
                    maxSize="lg"
                    className="font-black text-emerald-800 mt-0.5"
                  />
                  <div className="text-[10px] text-emerald-700">
                    {statementStats.payments.filter((e) => e.approvalStatus === 'autorizado').length}{' '}
                    pago(s) autorizado(s)
                  </div>
                </div>
                <div className="min-w-0 bg-[#08264A] text-white rounded-xl p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 truncate">
                    Por Pagar Exigible
                  </div>
                  <AutoFitMoney
                    text={`$${fmt(statementStats.totalPendingExigible)}`}
                    maxSize="lg"
                    className="font-black text-white mt-0.5"
                  />
                  <div className="text-[10px] text-slate-300">Saldo neto pendiente</div>
                </div>
              </div>

              {statementStats.hasRetentionVariance && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">
                      Diferencia de retención al cierre:{' '}
                      <span className="font-mono">
                        {statementStats.totalRetentionVariance >= 0 ? '+' : '-'}$
                        {fmt(Math.abs(statementStats.totalRetentionVariance))}
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-900 mt-0.5">
                      Lo efectivamente retenido (${fmt(statementStats.totalRetainedReal)}) no coincide con el cálculo teórico al % base del contrato (${fmt(statementStats.totalRetainedTheoretical)}) porque existen{' '}
                      {statementStats.exemptPaymentsCount > 0
                        ? `${statementStats.exemptPaymentsCount} pago(s) exento(s) en 0%`
                        : ''}
                      {statementStats.exemptPaymentsCount > 0 && statementStats.manualOverrideCount > 0
                        ? ' y '
                        : ''}
                      {statementStats.manualOverrideCount > 0
                        ? `${statementStats.manualOverrideCount} pago(s) con retención editada manualmente`
                        : ''}
                      {statementStats.exemptPaymentsCount === 0 && statementStats.manualOverrideCount === 0
                        ? 'movimientos con retención distinta al % base'
                        : ''}
                      . Al cerrar el contrato solo se devuelve lo realmente retenido.
                    </p>
                  </div>
                </div>
              )}

              {/* Table 1: Breakdown by Project */}
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 mb-2">
                  Saldos por Obra / Proyecto
                </h3>
                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                        <th className="py-2.5 px-3 text-left font-bold">Proyecto / Obra</th>
                        <th className="py-2.5 px-3 text-center font-bold">Contratos</th>
                        <th className="py-2.5 px-3 text-right font-bold">Contratado</th>
                        <th className="py-2.5 px-3 text-right font-bold">Retenido (Real vs. Teórico)</th>
                        <th className="py-2.5 px-3 text-right font-bold">Pagado</th>
                        <th className="py-2.5 px-3 text-right font-black text-[#08264A]">Por Pagar</th>
                        <th className="py-2.5 px-3 text-center font-bold">Expediente</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {statementStats.byProject.map((row) => (
                        <tr key={row.projectId} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-bold text-slate-900">
                            <div>{row.projectName}</div>
                            {selectedCompanyFilter === 'ALL' && row.companyName && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-sky-50 border border-sky-200 text-[9px] font-bold text-[#08264A]">
                                {row.companyName}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-slate-600">
                            {row.contractsCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">${fmt(row.contracted)}</td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            <div className="font-bold text-amber-800">${fmt(row.retainedReal)}</div>
                            {row.weightedBaseRetentionPct > 0 && (
                              <div className="text-[10px] text-slate-500">
                                Teór. ({row.weightedBaseRetentionPct.toFixed(1)}%): ${fmt(row.retainedTheoretical)}
                              </div>
                            )}
                            {row.hasRetentionVariance && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[9px] font-sans font-bold">
                                Dif. {row.retentionVariance >= 0 ? '+' : '-'}$
                                {fmt(Math.abs(row.retentionVariance))}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-emerald-700 font-bold">
                            ${fmt(row.paid)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono font-black ${
                              row.pendingExigible > 0 ? 'text-amber-700' : 'text-slate-500'
                            }`}
                          >
                            ${fmt(row.pendingExigible)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {row.projectId !== 'NONE' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setStatementContractorId(null);
                                  openProjectDossier(row.projectId);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#08264A] hover:bg-black text-white text-[11px] font-bold rounded-lg cursor-pointer"
                              >
                                <span>Abrir Obra</span>
                                <ExternalLink className="w-3 h-3 text-amber-300" />
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-400">Oficina</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {statementStats.byProject.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-400">
                            Este contratista aún no tiene contratos ni pagos registrados en ninguna obra.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Table 2: Chronological payments across all works */}
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 mb-2">
                  Historial Cronológico de Pagos ({statementStats.payments.length})
                </h3>
                <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-64 overflow-y-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead className="sticky top-0 bg-slate-100 text-slate-700 border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3 text-left font-bold">Fecha</th>
                        <th className="py-2 px-3 text-left font-bold">Obra</th>
                        <th className="py-2 px-3 text-left font-bold">Concepto</th>
                        <th className="py-2 px-3 text-left font-bold">Rubro</th>
                        <th className="py-2 px-3 text-left font-bold">Cuenta</th>
                        <th className="py-2 px-3 text-right font-bold">Neto Banco / Ret.</th>
                        <th className="py-2 px-3 text-center font-bold">Estatus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {statementStats.payments.map((exp) => (
                        <tr key={exp.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                            {exp.date}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-800">
                            {exp.projectName || 'Gastos Generales / Oficina'}
                          </td>
                          <td className="py-2 px-3 text-slate-700">{exp.concept}</td>
                          <td className="py-2 px-3 text-slate-500">
                            {exp.category ? EXPENSE_CATEGORY_LABELS[exp.category] : '—'}
                          </td>
                          <td className="py-2 px-3 text-slate-600">{exp.accountName}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                            <div>${fmt(exp.total)}</div>
                            {(exp.retentionAmount || 0) > 0 ? (
                              <div className="text-[10px] font-semibold text-amber-700">
                                Ret. {(exp.retentionPct || 0).toFixed(1)}%: -${fmt(exp.retentionAmount || 0)}
                                {exp.retentionOverridden ? ' · Manual' : ''}
                              </div>
                            ) : exp.retentionOverridden ? (
                              <div className="text-[10px] font-semibold text-slate-500">
                                Ret. exenta 0%
                              </div>
                            ) : null}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                exp.approvalStatus === 'autorizado'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : exp.approvalStatus === 'pendiente'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              {exp.approvalStatus}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {statementStats.payments.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-400">
                            Sin pagos registrados para este contratista.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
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
          onEdit={detailModal.onEdit}
          onToggleActive={detailModal.onToggleActive}
          onDelete={detailModal.onDelete}
        />
      )}

      {/* Individual Delete Confirmation Modal */}
      <ConfirmActionModal
        isOpen={Boolean(deleteModal)}
        title={deleteModal?.title || ''}
        description={deleteModal?.description || ''}
        warningNotice={deleteModal?.warningNotice}
        secondaryActionLabel={deleteModal?.secondaryActionLabel}
        onSecondaryAction={deleteModal?.onSecondaryAction}
        confirmLabel="Sí, eliminar"
        onConfirm={() => {
          deleteModal?.onConfirm();
          setDeleteModal(null);
        }}
        onCancel={() => setDeleteModal(null)}
      />

      {/* Global Reset Confirmation Modal (Protected with BORRAR word) */}
      <ConfirmActionModal
        isOpen={Boolean(confirmReset)}
        title={
          confirmReset === 'movements'
            ? '¿Vaciar todos los movimientos a $0.00?'
            : '¿Borrar TODOS los datos de muestra desde Supabase?'
        }
        description={
          confirmReset === 'movements'
            ? 'Se eliminarán todos los ingresos, egresos, préstamos, notificaciones y se reiniciarán los saldos iniciales de cuentas a $0.00 en Supabase. Tus catálogos (Empresas, Cuentas, Clientes, Contratistas y Proveedores, Proyectos, Conceptos) y usuarios permanecerán intactos.'
            : 'Se borrarán permanentemente de Supabase y del navegador TODOS los registros de empresas, clientes, contratistas, proveedores, proyectos, cuentas, conceptos, ingresos, egresos, préstamos y notificaciones. Nunca volverán a cargarse datos de muestra. Tus usuarios y sesión actual se mantendrán intactos.'
        }
        confirmLabel={
          confirmReset === 'movements'
            ? 'Sí, vaciar movimientos'
            : 'Sí, borrar todo en Supabase'
        }
        requireConfirmText="BORRAR"
        danger={true}
        loading={resetLoading}
        onConfirm={() => void handleConfirmReset()}
        onCancel={() => setConfirmReset(null)}
      />
    </div>
  );
};
