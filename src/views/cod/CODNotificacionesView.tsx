import React, { useMemo, useState } from 'react';
import { useCOD, CDONotification, getDisplayTrackingFolio } from '../../context/CODContext';
import { RecordDetailModal } from '../../components/RecordDetailModal';
import { ConfirmActionModal } from '../../components/ConfirmActionModal';
import { AutoFitMoney } from '../../components/AutoFitMoney';
import { exportTableToExcel, exportTableToPDF } from '../../lib/exportUtils';
import {
  Bell,
  CheckCircle2,
  XCircle,
  Clock,
  Landmark,
  Building2,
  FolderKanban,
  CheckCheck,
  ShieldCheck,
  AlertCircle,
  Eye,
  Trash2,
  FileSpreadsheet,
  FileText,
  Copy,
  Check,
} from 'lucide-react';

const fmt = (n: number) =>
  n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDate = (ts: number) =>
  new Date(ts).toLocaleString('es-MX', {
    dateStyle: 'short',
    timeStyle: 'short',
  });

const notifStatusLabel = (status?: CDONotification['actionStatus']) => {
  if (status === 'pendiente') return 'Pendiente';
  if (status === 'autorizado') return 'Autorizado';
  if (status === 'rechazado') return 'Rechazado';
  return 'Informativa';
};

export const CODNotificacionesView: React.FC = () => {
  const {
    currentUser,
    notifications,
    expenses,
    loansCredits,
    visibleCostCenters,
    hasRestrictedProjects,
    canAccessProject,
    unreadNotificationsCount,
    approveExpense,
    rejectExpense,
    approveLoanDirect,
    rejectLoanDirect,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
  } = useCOD();

  const [tab, setTabState] = useState<'all' | 'unread' | 'pending' | 'sent'>(() => {
    try {
      const saved =
        localStorage.getItem('pc_cdo_notif_tab') ||
        sessionStorage.getItem('pc_cdo_notif_tab');
      if (saved === 'all' || saved === 'unread' || saved === 'pending' || saved === 'sent') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'all';
  });

  const setTab = (next: 'all' | 'unread' | 'pending' | 'sent') => {
    setTabState(next);
    try {
      localStorage.setItem('pc_cdo_notif_tab', next);
      sessionStorage.setItem('pc_cdo_notif_tab', next);
    } catch {
      // ignore
    }
  };

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [viewingNotif, setViewingNotif] = useState<CDONotification | null>(null);
  const [deletingNotif, setDeletingNotif] = useState<CDONotification | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const resolveNotifTrackingFolio = (n: CDONotification): string | undefined => {
    if (n.trackingFolio && n.trackingFolio.trim()) return n.trackingFolio.trim().toUpperCase();
    if (n.expenseId) {
      const exp = expenses.find((e) => e.id === n.expenseId);
      if (exp) return getDisplayTrackingFolio('E', exp);
    }
    return undefined;
  };

  const handleCopyFolio = (folio: string, id: string) => {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(folio).catch(() => {});
    }
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 1800);
  };

  const isAdmin = currentUser?.role === 'admin';

  const allowedProjectNames = useMemo(
    () => new Set(visibleCostCenters.map((p) => p.name.trim().toLowerCase())),
    [visibleCostCenters]
  );

  const visibleNotifications = useMemo(() => {
    if (!currentUser) return [];

    // 1) Filter by role & assigned projects (Point 14: s01 only sees their assigned project(s))
    const scoped = notifications.filter((n) => {
      const isForMyRole = n.targetRole === currentUser.role;
      const isSentByMe = n.createdByUserId === currentUser.id;

      if (hasRestrictedProjects && !isAdmin) {
        let matchesProject = false;
        if (n.expenseId) {
          const exp = expenses.find((e) => e.id === n.expenseId);
          if (exp) {
            matchesProject = Boolean(exp.projectId && canAccessProject(exp.projectId));
          }
        } else if (n.loanId) {
          const loan = loansCredits.find((l) => l.id === n.loanId);
          if (loan) {
            matchesProject = Boolean(loan.projectId && canAccessProject(loan.projectId));
          }
        }
        if (!matchesProject && n.projectName) {
          matchesProject = allowedProjectNames.has(n.projectName.trim().toLowerCase());
        }
        if (!matchesProject && !isSentByMe) {
          return false;
        }
      }

      if (tab === 'sent') return isSentByMe;
      if (tab === 'unread') {
        return isForMyRole && !n.readByUserIds.includes(currentUser.id);
      }
      if (tab === 'pending') {
        return (isForMyRole || isSentByMe) && n.actionStatus === 'pendiente';
      }
      return isForMyRole || isSentByMe;
    });

    // 2) Point 12: Deduplicate paired request/response notifications sharing the same expenseId or loanId
    // so authorization reports NEVER look duplicated (even for legacy historical pairs).
    const sortedDesc = [...scoped].sort((a, b) => b.timestamp - a.timestamp);
    const dedupMap = new Map<string, CDONotification>();
    sortedDesc.forEach((n) => {
      const key = n.expenseId
        ? `exp::${n.expenseId}`
        : n.loanId
        ? `loan::${n.loanId}`
        : `id::${n.id}`;
      const existing = dedupMap.get(key);
      if (!existing) {
        dedupMap.set(key, n);
      } else {
        // Prefer resolved status over pending, or keep the most recent one
        const existingScore =
          existing.actionStatus === 'autorizado' || existing.actionStatus === 'rechazado' ? 2 : 1;
        const candidateScore =
          n.actionStatus === 'autorizado' || n.actionStatus === 'rechazado' ? 2 : 1;
        if (candidateScore > existingScore) {
          dedupMap.set(key, {
            ...n,
            trackingFolio: n.trackingFolio || existing.trackingFolio,
            accountName: n.accountName || existing.accountName,
            companyName: n.companyName || existing.companyName,
            projectName: n.projectName || existing.projectName,
          });
        } else {
          dedupMap.set(key, {
            ...existing,
            trackingFolio: existing.trackingFolio || n.trackingFolio,
            accountName: existing.accountName || n.accountName,
            companyName: existing.companyName || n.companyName,
            projectName: existing.projectName || n.projectName,
          });
        }
      }
    });

    return Array.from(dedupMap.values()).sort((a, b) => b.timestamp - a.timestamp);
  }, [
    notifications,
    currentUser,
    tab,
    hasRestrictedProjects,
    isAdmin,
    expenses,
    loansCredits,
    canAccessProject,
    allowedProjectNames,
  ]);

  if (!currentUser) return null;

  const handleApprove = (notif: CDONotification) => {
    if (notif.expenseId) {
      approveExpense(notif.expenseId);
    } else if (notif.loanId) {
      approveLoanDirect(notif.loanId);
    }
  };

  const handleRejectConfirm = (notif: CDONotification) => {
    if (notif.expenseId) {
      rejectExpense(notif.expenseId, rejectionReason);
    } else if (notif.loanId) {
      rejectLoanDirect(notif.loanId, rejectionReason);
    }
    setRejectingId(null);
    setRejectionReason('');
  };

  const buildExportConfig = () => ({
    filename: 'CDO_Notificaciones',
    sheetName: 'Notificaciones',
    title: 'Centro de Notificaciones y Autorizaciones',
    subtitle: `${visibleNotifications.length} notificación(es) en bandeja`,
    orientation: 'landscape' as const,
    columns: [
      { header: 'Folio Seg.', key: 'trackingFolio', width: 13 },
      { header: 'Fecha / Hora', key: 'date', width: 18 },
      { header: 'Estatus', key: 'status', width: 14 },
      { header: 'Título', key: 'title', width: 28 },
      { header: 'Mensaje', key: 'message', width: 40 },
      { header: 'Importe', key: 'amount', format: 'currency' as const, width: 15 },
      { header: 'Cuenta Origen', key: 'account', width: 20 },
      { header: 'Empresa', key: 'company', width: 20 },
      { header: 'Proyecto', key: 'project', width: 20 },
      { header: 'Enviado Por', key: 'createdBy', width: 18 },
      { header: 'Motivo Rechazo', key: 'reason', width: 24 },
    ],
    rows: visibleNotifications.map((n) => ({
      trackingFolio: resolveNotifTrackingFolio(n) || '—',
      date: fmtDate(n.timestamp),
      status: notifStatusLabel(n.actionStatus),
      title: n.title,
      message: n.message,
      amount: n.amount ?? '',
      account: n.accountName || '—',
      company: n.companyName || '—',
      project: n.projectName || '—',
      createdBy: n.createdByName,
      reason: n.rejectionReason || '—',
    })),
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Bell className="w-6 h-6 text-amber-500" />
            <span>Centro de Notificaciones y Autorizaciones</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAdmin
              ? 'Recibe solicitudes de Administración para autorizar egresos, retiros bancarios, préstamos y créditos'
              : 'Envía solicitudes al Admin al registrar egresos/préstamos y recibe aquí las confirmaciones o rechazos'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => exportTableToExcel(buildExportConfig())}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => exportTableToPDF(buildExportConfig())}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>

          {unreadNotificationsCount > 0 && (
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
            >
              <CheckCheck className="w-4 h-4 text-emerald-600" />
              <span>Marcar todas leídas ({unreadNotificationsCount})</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: 'Todas' },
            { id: 'pending', label: 'Pendientes de Autorizar' },
            { id: 'unread', label: `Sin leer (${unreadNotificationsCount})` },
            { id: 'sent', label: 'Enviadas por mí' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Contextual Role Explanation Banner */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-[11px] text-slate-600 flex items-start gap-2">
        <ShieldCheck className="w-4 h-4 text-[#08264A] shrink-0 mt-0.5" />
        <div>
          {isAdmin ? (
            <span>
              <strong className="text-slate-800">¿Cómo funciona tu bandeja de Admin?</strong> Los egresos y préstamos que registras tú como Admin se{' '}
              <strong>autorizan al instante</strong> sin generar solicitudes pendientes. Aquí únicamente aparecen las solicitudes que envía el equipo de{' '}
              <strong>Administración</strong> para que tú las apruebes o rechaces (y en <em>"Enviadas por mí"</em> aparecen las respuestas que has enviado).
            </span>
          ) : (
            <span>
              <strong className="text-slate-800">¿Cómo funciona tu bandeja de Administración?</strong> Cuando registras un egreso o préstamo, queda en estatus{' '}
              <strong>Por Autorizar</strong> y se envía al Admin. En <em>"Enviadas por mí"</em> ves el seguimiento de tus solicitudes y aquí recibes la confirmación o motivo de rechazo.
            </span>
          )}
        </div>
      </div>

      {/* Notification Cards */}
      <div className="space-y-3">
        {visibleNotifications.map((n) => {
          const isTarget = n.targetRole === currentUser.role;
          const isUnread = isTarget && !n.readByUserIds.includes(currentUser.id);
          const isPending = n.actionStatus === 'pendiente';
          const canApproveReject = isAdmin && isTarget && isPending;
          const notifFolio = resolveNotifTrackingFolio(n);

          return (
            <div
              key={n.id}
              onClick={() => isUnread && markNotificationRead(n.id)}
              className={`bg-white border rounded-2xl p-4 sm:p-5 shadow-2xs transition-all ${
                isPending
                  ? 'border-amber-300 ring-1 ring-amber-100'
                  : n.type === 'egreso_autorizado'
                  ? 'border-emerald-200'
                  : n.type === 'egreso_rechazado'
                  ? 'border-rose-200'
                  : 'border-slate-200'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {isUnread && (
                      <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="Sin leer" />
                    )}

                    {n.actionStatus === 'pendiente' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold uppercase">
                        <Clock className="w-3 h-3" />
                        Pendiente de Autorización
                      </span>
                    )}
                    {n.actionStatus === 'autorizado' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold uppercase">
                        <CheckCircle2 className="w-3 h-3" />
                        Autorizado
                      </span>
                    )}
                    {n.actionStatus === 'rechazado' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold uppercase">
                        <XCircle className="w-3 h-3" />
                        Rechazado
                      </span>
                    )}

                    {notifFolio && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopyFolio(notifFolio, n.id);
                        }}
                        title="Copiar Folio de Seguimiento para referencia SPEI del banco"
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold cursor-pointer ${
                          copiedId === n.id
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-[#08264A] hover:bg-black text-[#00ABD0] border-[#08264A]'
                        }`}
                      >
                        <span>Folio: {notifFolio}</span>
                        {copiedId === n.id ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    )}

                    <span className="text-[11px] font-mono text-slate-400">
                      {fmtDate(n.timestamp)}
                    </span>
                  </div>

                  <h3 className="text-sm font-black text-slate-900">{n.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>

                  {/* Quick Metadata Chips */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                    {n.accountName && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-semibold">
                        <Landmark className="w-3 h-3 text-[#08264A]" />
                        Cuenta Origen: {n.accountName}
                      </span>
                    )}
                    {n.companyName && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
                        <Building2 className="w-3 h-3 text-slate-500" />
                        {n.companyName}
                      </span>
                    )}
                    {n.projectName && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 font-medium">
                        <FolderKanban className="w-3 h-3 text-[#0166FE]" />
                        {n.projectName}
                      </span>
                    )}
                    <span className="text-slate-500">
                      Solicitó/Envió: <strong className="text-slate-800">{n.createdByName}</strong>
                    </span>
                  </div>

                  {n.rejectionReason && (
                    <div className="flex items-center gap-1.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5 mt-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Motivo del rechazo: {n.rejectionReason}</span>
                    </div>
                  )}
                </div>

                {/* Amount + Action Buttons */}
                <div className="flex flex-col sm:items-end justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-2">
                    {n.amount !== undefined && (
                      <div className="min-w-0 max-w-[210px] text-left lg:text-right mr-2">
                        <div className="text-[10px] font-bold uppercase text-slate-400">Importe</div>
                        <AutoFitMoney
                          text={`$${fmt(n.amount)}`}
                          maxSize="lg"
                          className="font-black text-[#08264A]"
                        />
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setViewingNotif(n);
                      }}
                      title="Ver detalle y exportar ficha"
                      className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-xl cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                    </button>

                    {n.actionStatus !== 'pendiente' &&
                      (isAdmin || n.targetRole === currentUser?.role) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeletingNotif(n);
                          }}
                          title="Eliminar notificación resuelta"
                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                  </div>

                  {canApproveReject && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleApprove(n);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer shadow-2xs"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>Autorizar Salida</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRejectingId(rejectingId === n.id ? null : n.id);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs font-bold rounded-xl cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Rechazar</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Rejection reason inline prompt */}
              {rejectingId === n.id && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mt-3 pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-end gap-2"
                >
                  <div className="flex-1 w-full">
                    <label className="block text-[11px] font-bold text-rose-800 mb-1">
                      Motivo del rechazo (se notificará a Administración):
                    </label>
                    <input
                      type="text"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Ej. Cambiar cuenta de origen / falta comprobante..."
                      className="w-full px-3 py-1.5 text-xs bg-white border border-rose-300 rounded-lg focus:outline-hidden"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleRejectConfirm(n)}
                      className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                    >
                      Confirmar Rechazo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectingId(null);
                        setRejectionReason('');
                      }}
                      className="px-3.5 py-1.5 bg-white border border-slate-300 text-slate-700 text-xs font-bold rounded-lg cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {visibleNotifications.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
            <Bell className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-slate-700">
              {tab === 'sent'
                ? 'Aún no hay solicitudes ni respuestas enviadas por ti'
                : tab === 'pending'
                ? 'No hay autorizaciones pendientes en este momento'
                : tab === 'unread'
                ? 'Estás al día — no tienes notificaciones sin leer'
                : 'No hay notificaciones en esta bandeja'}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {isAdmin
                ? 'Recuerda que tus propios registros como Admin se autorizan automáticamente. Esta bandeja se llenará en cuanto un usuario de Administración capture un egreso, abono o préstamo que requiera tu visto bueno.'
                : 'En cuanto registres un egreso o préstamo para autorización del Admin, podrás seguir aquí su estatus y ver la respuesta en tiempo real.'}
            </p>
          </div>
        )}
      </div>

      {/* Notification Detail Modal */}
      {viewingNotif && (
        <RecordDetailModal
          isOpen={true}
          onClose={() => setViewingNotif(null)}
          title="Detalle de Notificación"
          subtitle={viewingNotif.title}
          filename={`CDO_Notificacion_${viewingNotif.id}`}
          isActive={true}
          extraBadge={notifStatusLabel(viewingNotif.actionStatus)}
          fields={[
            ...(resolveNotifTrackingFolio(viewingNotif)
              ? [
                  {
                    label: 'Folio Seguimiento (Banco)',
                    value: resolveNotifTrackingFolio(viewingNotif)!,
                    highlight: true,
                  },
                ]
              : []),
            { label: 'Fecha y Hora', value: fmtDate(viewingNotif.timestamp) },
            { label: 'Estatus', value: notifStatusLabel(viewingNotif.actionStatus) },
            {
              label: 'Importe',
              value: viewingNotif.amount !== undefined ? `$${fmt(viewingNotif.amount)}` : '—',
              highlight: viewingNotif.amount !== undefined,
            },
            { label: 'Cuenta Origen', value: viewingNotif.accountName || '—' },
            { label: 'Empresa', value: viewingNotif.companyName || '—' },
            { label: 'Proyecto / Obra', value: viewingNotif.projectName || '—' },
            { label: 'Cliente', value: viewingNotif.clientName || '—' },
            { label: 'Solicitó / Envió', value: viewingNotif.createdByName },
            {
              label: 'Destinatario',
              value: viewingNotif.targetRole === 'admin' ? 'Admin' : 'Administración',
            },
            { label: 'Motivo de Rechazo', value: viewingNotif.rejectionReason || '—' },
          ]}
          notes={viewingNotif.message}
          onDelete={
            viewingNotif.actionStatus !== 'pendiente' &&
            (isAdmin || viewingNotif.targetRole === currentUser?.role)
              ? () => setDeletingNotif(viewingNotif)
              : undefined
          }
        />
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmActionModal
        isOpen={Boolean(deletingNotif)}
        title="¿Eliminar notificación?"
        description={
          deletingNotif
            ? `Se eliminará permanentemente la notificación "${deletingNotif.title}" de Supabase.`
            : ''
        }
        confirmLabel="Sí, eliminar"
        onConfirm={() => {
          if (deletingNotif) deleteNotification(deletingNotif.id);
          setDeletingNotif(null);
        }}
        onCancel={() => setDeletingNotif(null)}
      />
    </div>
  );
};
