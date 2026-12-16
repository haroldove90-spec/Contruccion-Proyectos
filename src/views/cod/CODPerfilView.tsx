import React, { useState, useEffect, useMemo } from 'react';
import { useCOD, CDOUser, CDOProfilePreset } from '../../context/CODContext';
import { RecordDetailModal } from '../../components/RecordDetailModal';
import { ConfirmActionModal } from '../../components/ConfirmActionModal';
import { exportTableToExcel, exportTableToPDF } from '../../lib/exportUtils';
import {
  User,
  Lock,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Save,
  KeyRound,
  UserPlus,
  Trash2,
  Edit3,
  X,
  Mail,
  Phone,
  Briefcase,
  Eye,
  Power,
  FileSpreadsheet,
  FileText,
  SlidersHorizontal,
  Plus,
  RotateCcw,
} from 'lucide-react';

const PERMISSION_MODULES = [
  { id: 'cdo_proyectos', label: 'Proyectos' },
  { id: 'cdo_ingresos', label: 'Ingresos' },
  { id: 'cdo_egresos', label: 'Egresos' },
  { id: 'cdo_bancos', label: 'Bancos y Efectivo' },
  { id: 'cdo_prestamos', label: 'Préstamos y Tarjetas' },
  { id: 'cdo_notificaciones', label: 'Notificaciones' },
  { id: 'cdo_catalogos', label: 'Catálogos' },
] as const;

export const CODPerfilView: React.FC = () => {
  const {
    currentUser,
    users,
    companies,
    costCenters,
    profilePresets,
    updateCurrentUserProfile,
    changeCurrentUserPassword,
    upsertTeamUser,
    toggleTeamUserActive,
    deleteTeamUser,
    upsertProfilePreset,
    deleteProfilePreset,
    resetProfilePresetsToDefault,
  } = useCOD();

  const [fullName, setFullName] = useState(currentUser?.fullName || '');
  const [username, setUsername] = useState(currentUser?.username || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [position, setPosition] = useState(currentUser?.position || '');
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  // Admin-only team member state
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [teamFullName, setTeamFullName] = useState('');
  const [teamUsername, setTeamUsername] = useState('');
  const [teamRole, setTeamRole] = useState<'admin' | 'administracion'>('administracion');
  const [teamPassword, setTeamPassword] = useState('');
  const [teamPosition, setTeamPosition] = useState('');
  const [teamProfileLabel, setTeamProfileLabel] = useState('');
  const [teamAccessLevel, setTeamAccessLevel] = useState<'captura' | 'consulta'>('captura');
  const [teamOnlyExpensesView, setTeamOnlyExpensesView] = useState(false);
  const [teamAutoApproveExpenses, setTeamAutoApproveExpenses] = useState(false);
  const [teamAllowedModules, setTeamAllowedModules] = useState<string[]>([]);
  const [teamAllowedCompanyIds, setTeamAllowedCompanyIds] = useState<string[]>([]);
  const [teamAllowedProjectIds, setTeamAllowedProjectIds] = useState<string[]>([]);
  const [teamFeedback, setTeamFeedback] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'active' | 'inactive'>('ALL');

  const activeCompanies = useMemo(
    () => companies.filter((c) => c.isActive !== false),
    [companies]
  );
  const activeProjects = useMemo(
    () => costCenters.filter((p) => p.isActive !== false),
    [costCenters]
  );

  // Modals
  const [viewingUser, setViewingUser] = useState<CDOUser | null>(null);
  const [deletingUser, setDeletingUser] = useState<CDOUser | null>(null);

  // Quick Profile Presets editor state (Admin-only)
  const [showPresetManager, setShowPresetManager] = useState(false);
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [isCreatingPreset, setIsCreatingPreset] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [presetLabel, setPresetLabel] = useState('');
  const [presetDefaultPosition, setPresetDefaultPosition] = useState('');
  const [presetRole, setPresetRole] = useState<'admin' | 'administracion'>('administracion');
  const [presetAccessLevel, setPresetAccessLevel] = useState<'captura' | 'consulta'>('captura');
  const [presetOnlyExpenses, setPresetOnlyExpenses] = useState(false);
  const [presetAutoApprove, setPresetAutoApprove] = useState(false);
  const [presetAllowedModules, setPresetAllowedModules] = useState<string[]>([]);
  const [presetFeedback, setPresetFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null
  );

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [savingTeam, setSavingTeam] = useState(false);

  const applyQuickPreset = (preset: CDOProfilePreset) => {
    setTeamRole(preset.role);
    setTeamProfileLabel(preset.profileLabel || preset.name);
    if (preset.defaultPosition) {
      setTeamPosition((prev) => prev || preset.defaultPosition || '');
    }
    setTeamAccessLevel(preset.role === 'admin' ? 'captura' : preset.accessLevel);
    setTeamOnlyExpensesView(preset.role === 'admin' ? false : preset.onlyExpensesView);
    setTeamAutoApproveExpenses(preset.role === 'admin' ? true : preset.autoApproveExpenses);
    setTeamAllowedModules(
      preset.role === 'admin'
        ? []
        : preset.allowedModules.filter((m) => m !== 'cdo_resumen')
    );
    if (preset.role === 'admin') {
      setTeamAllowedProjectIds([]);
    }
  };

  const openEditPreset = (preset: CDOProfilePreset) => {
    setIsCreatingPreset(false);
    setEditingPresetId(preset.id);
    setPresetName(preset.name);
    setPresetLabel(preset.profileLabel);
    setPresetDefaultPosition(preset.defaultPosition || '');
    setPresetRole(preset.role);
    setPresetAccessLevel(preset.accessLevel);
    setPresetOnlyExpenses(preset.onlyExpensesView);
    setPresetAutoApprove(preset.autoApproveExpenses);
    setPresetAllowedModules(preset.allowedModules || []);
    setPresetFeedback(null);
  };

  const openNewPreset = () => {
    setIsCreatingPreset(true);
    setEditingPresetId(null);
    setPresetName('');
    setPresetLabel('');
    setPresetDefaultPosition('');
    setPresetRole('administracion');
    setPresetAccessLevel('captura');
    setPresetOnlyExpenses(false);
    setPresetAutoApprove(false);
    setPresetAllowedModules([]);
    setPresetFeedback(null);
  };

  const cancelPresetEdit = () => {
    setIsCreatingPreset(false);
    setEditingPresetId(null);
    setPresetFeedback(null);
  };

  const handleSavePreset = () => {
    if (!presetName.trim()) {
      setPresetFeedback({ type: 'error', text: 'Escribe un nombre para el perfil rápido.' });
      return;
    }
    const saved = upsertProfilePreset({
      id: editingPresetId || undefined,
      name: presetName.trim(),
      profileLabel: (presetLabel.trim() || presetName.trim()),
      defaultPosition: presetDefaultPosition.trim() || undefined,
      role: presetRole,
      accessLevel: presetRole === 'admin' ? 'captura' : presetAccessLevel,
      onlyExpensesView: presetRole === 'admin' ? false : presetOnlyExpenses,
      autoApproveExpenses: presetRole === 'admin' ? true : presetAutoApprove,
      allowedModules: presetRole === 'admin' ? [] : presetAllowedModules,
    });
    if (saved) {
      setPresetFeedback({
        type: 'ok',
        text: `Perfil rápido "${saved.name}" guardado correctamente.`,
      });
      setIsCreatingPreset(false);
      setEditingPresetId(null);
    }
  };

  const togglePresetModule = (modId: string) => {
    setPresetAllowedModules((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId]
    );
  };

  useEffect(() => {
    if (currentUser) {
      setFullName(currentUser.fullName);
      setUsername(currentUser.username);
      setEmail(currentUser.email || '');
      setPhone(currentUser.phone || '');
      setPosition(currentUser.position || '');
    }
  }, [currentUser]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const isAct = u.isActive !== false;
      if (activeFilter === 'active') return isAct;
      if (activeFilter === 'inactive') return !isAct;
      return true;
    });
  }, [users, activeFilter]);

  if (!currentUser) return null;

  const isAdmin = currentUser.role === 'admin';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileFeedback(null);
    const res = await updateCurrentUserProfile({
      fullName,
      username,
      email,
      phone,
      position,
    });
    setSavingProfile(false);
    if (res.ok) {
      setProfileFeedback({
        type: 'ok',
        text: 'Datos personales guardados y confirmados en Supabase.',
      });
    } else {
      setProfileFeedback({ type: 'error', text: res.error });
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: 'error',
        text: 'La nueva contraseña y su confirmación no coinciden.',
      });
      return;
    }
    setSavingPassword(true);
    setPasswordFeedback(null);
    const res = await changeCurrentUserPassword(currentPassword, newPassword);
    setSavingPassword(false);
    if (res.ok) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordFeedback({
        type: 'ok',
        text: 'Contraseña actualizada y guardada en Supabase.',
      });
    } else {
      setPasswordFeedback({ type: 'error', text: res.error });
    }
  };

  const handleSaveTeamUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTeam(true);
    setTeamFeedback(null);
    const isAdminTarget = teamRole === 'admin';
    const res = await upsertTeamUser({
      id: editingUserId || undefined,
      fullName: teamFullName,
      username: teamUsername,
      role: teamRole,
      password: teamPassword || undefined,
      position: teamPosition,
      profileLabel: teamProfileLabel.trim() || undefined,
      accessLevel: isAdminTarget ? 'captura' : teamAccessLevel,
      onlyExpensesView: isAdminTarget ? false : teamOnlyExpensesView,
      autoApproveExpenses: isAdminTarget ? true : teamAutoApproveExpenses,
      allowedModules:
        isAdminTarget || teamAllowedModules.length === 0 ? undefined : teamAllowedModules,
      allowedCompanyIds:
        isAdminTarget || teamAllowedCompanyIds.length === 0 ? undefined : teamAllowedCompanyIds,
      allowedProjectIds:
        isAdminTarget || teamAllowedProjectIds.length === 0 ? undefined : teamAllowedProjectIds,
    });
    setSavingTeam(false);
    if (res.ok) {
      setTeamFeedback({
        type: 'ok',
        text: editingUserId
          ? `Usuario @${res.user.username} actualizado con sus permisos en Supabase.`
          : `Usuario @${res.user.username} creado con sus permisos en Supabase.`,
      });
      setEditingUserId(null);
      setTeamFullName('');
      setTeamUsername('');
      setTeamRole('administracion');
      setTeamPassword('');
      setTeamPosition('');
      setTeamProfileLabel('');
      setTeamAccessLevel('captura');
      setTeamOnlyExpensesView(false);
      setTeamAutoApproveExpenses(false);
      setTeamAllowedModules([]);
      setTeamAllowedCompanyIds([]);
      setTeamAllowedProjectIds([]);
    } else {
      setTeamFeedback({ type: 'error', text: res.error });
    }
  };

  const handleQuickToggleAutoApprove = async (u: CDOUser) => {
    if (u.role === 'admin') return;
    setTeamFeedback(null);
    const nextVal = !Boolean(u.autoApproveExpenses);
    const res = await upsertTeamUser({
      id: u.id,
      fullName: u.fullName,
      username: u.username,
      role: u.role,
      position: u.position,
      profileLabel: u.profileLabel,
      accessLevel: u.accessLevel,
      onlyExpensesView: u.onlyExpensesView,
      autoApproveExpenses: nextVal,
      allowedModules: u.allowedModules,
      allowedCompanyIds: u.allowedCompanyIds,
      allowedProjectIds: u.allowedProjectIds,
    });
    if (res.ok) {
      setTeamFeedback({
        type: 'ok',
        text: nextVal
          ? `@${u.username} ahora opera en Modo Solo Notificar (sus movimientos se aplican directo y solo te avisan).`
          : `@${u.username} ahora requiere tu Autorización previa antes de aplicar egresos o préstamos.`,
      });
    } else {
      setTeamFeedback({ type: 'error', text: res.error });
    }
  };

  const handleToggleUserActive = async (u: CDOUser) => {
    setTeamFeedback(null);
    const res = await toggleTeamUserActive(u.id);
    if (res.ok) {
      setTeamFeedback({
        type: 'ok',
        text:
          u.isActive !== false
            ? `Usuario @${u.username} desactivado. Ya no podrá iniciar sesión.`
            : `Usuario @${u.username} reactivado correctamente.`,
      });
    } else {
      setTeamFeedback({ type: 'error', text: res.error });
    }
  };

  const handleDeleteTeamUser = async (id: string) => {
    const res = await deleteTeamUser(id);
    if (res.ok) {
      setTeamFeedback({
        type: 'ok',
        text: 'Usuario eliminado permanentemente de Supabase.',
      });
    } else {
      setTeamFeedback({ type: 'error', text: res.error });
    }
  };

  const startEditUser = (u: CDOUser) => {
    setEditingUserId(u.id);
    setTeamFullName(u.fullName);
    setTeamUsername(u.username);
    setTeamRole(u.role);
    setTeamPassword('');
    setTeamPosition(u.position || '');
    setTeamProfileLabel(u.profileLabel || '');
    setTeamAccessLevel(u.accessLevel === 'consulta' ? 'consulta' : 'captura');
    setTeamOnlyExpensesView(Boolean(u.onlyExpensesView));
    setTeamAutoApproveExpenses(Boolean(u.autoApproveExpenses));
    setTeamAllowedModules(Array.isArray(u.allowedModules) ? [...u.allowedModules] : []);
    setTeamAllowedCompanyIds(Array.isArray(u.allowedCompanyIds) ? [...u.allowedCompanyIds] : []);
    setTeamAllowedProjectIds(Array.isArray(u.allowedProjectIds) ? [...u.allowedProjectIds] : []);
    setTeamFeedback(null);
  };

  const cancelEditUser = () => {
    setEditingUserId(null);
    setTeamFullName('');
    setTeamUsername('');
    setTeamRole('administracion');
    setTeamPassword('');
    setTeamPosition('');
    setTeamProfileLabel('');
    setTeamAccessLevel('captura');
    setTeamOnlyExpensesView(false);
    setTeamAutoApproveExpenses(false);
    setTeamAllowedModules([]);
    setTeamAllowedCompanyIds([]);
    setTeamAllowedProjectIds([]);
  };

  const toggleAllowedModule = (modId: string) => {
    setTeamAllowedModules((prev) =>
      prev.includes(modId) ? prev.filter((m) => m !== modId) : [...prev, modId]
    );
  };

  const toggleAllowedCompany = (coId: string) => {
    setTeamAllowedCompanyIds((prev) =>
      prev.includes(coId) ? prev.filter((id) => id !== coId) : [...prev, coId]
    );
  };

  const toggleAllowedProject = (projId: string) => {
    setTeamAllowedProjectIds((prev) =>
      prev.includes(projId) ? prev.filter((id) => id !== projId) : [...prev, projId]
    );
  };

  const formatUserPermissionsSummary = (u: CDOUser): string => {
    if (u.role === 'admin') return 'Acceso total (Admin)';
    const parts: string[] = [];
    if (u.onlyExpensesView) parts.push('Solo Egresos de Obra');
    parts.push(
      u.accessLevel === 'consulta'
        ? 'Solo Consulta'
        : u.autoApproveExpenses
        ? 'Auto-aplica (Solo notifica)'
        : 'Requiere autorización'
    );
    if (u.allowedModules && u.allowedModules.length > 0) {
      parts.push(`${u.allowedModules.length} módulo(s)`);
    } else {
      parts.push('Todos los módulos');
    }
    if (u.allowedCompanyIds && u.allowedCompanyIds.length > 0) {
      const names = u.allowedCompanyIds
        .map((id) => companies.find((c) => c.id === id)?.shortName || companies.find((c) => c.id === id)?.name)
        .filter(Boolean);
      parts.push(names.length > 0 ? names.join(', ') : `${u.allowedCompanyIds.length} Empresa(s)`);
    } else {
      parts.push('Todas las Empresas');
    }
    if (u.allowedProjectIds && u.allowedProjectIds.length > 0) {
      parts.push(`${u.allowedProjectIds.length} proyecto(s) asignado(s)`);
    }
    return parts.join(' · ');
  };

  const buildUsersExportConfig = () => ({
    filename: 'CDO_Usuarios_Equipo',
    sheetName: 'Usuarios',
    title: 'Directorio de Usuarios y Roles',
    subtitle: `${filteredUsers.length} usuario(s)`,
    columns: [
      { header: 'Nombre Completo', key: 'fullName', width: 26 },
      { header: 'Usuario', key: 'username', width: 18 },
      { header: 'Rol', key: 'role', width: 16 },
      { header: 'Puesto', key: 'position', width: 24 },
      { header: 'Correo', key: 'email', width: 26 },
      { header: 'Teléfono', key: 'phone', width: 16 },
      { header: 'Estado', key: 'status', width: 12 },
    ],
    rows: filteredUsers.map((u) => ({
      fullName: u.fullName,
      username: `@${u.username}`,
      role: u.role === 'admin' ? 'Admin' : 'Administración',
      position: u.position || '—',
      email: u.email || '—',
      phone: u.phone || '—',
      status: u.isActive !== false ? 'Activo' : 'Inactivo',
    })),
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#08264A] text-[#00ABD0] flex items-center justify-center font-black text-xl shrink-0">
            {currentUser.fullName.charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-black text-slate-900 tracking-tight">
                {currentUser.fullName}
              </h1>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                  isAdmin
                    ? 'bg-[#08264A] text-[#00ABD0]'
                    : 'bg-blue-50 text-blue-800 border border-blue-200'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {currentUser.profileLabel?.trim() || (isAdmin ? 'Admin' : 'Administración')}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Usuario: <span className="font-mono font-bold text-slate-700">@{currentUser.username}</span>
              {currentUser.position ? ` · ${currentUser.position}` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setViewingUser(currentUser)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl cursor-pointer self-start sm:self-auto"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Ver / Exportar Mi Ficha</span>
        </button>
      </div>

      {/* Personal Data & Password Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form 1: Datos Personales */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <User className="w-4 h-4 text-[#08264A]" />
            <h2 className="text-sm font-black text-slate-900 uppercase tracking-wide">
              Datos Personales
            </h2>
          </div>

          {profileFeedback && (
            <div
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold border ${
                profileFeedback.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {profileFeedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{profileFeedback.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nombre Completo *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Usuario de Acceso *
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="w-3 h-3 text-slate-400" />
                  Puesto / Cargo
                </span>
              </label>
              <input
                type="text"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="Ej. Director General / Contadora"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3 h-3 text-slate-400" />
                  Correo Electrónico
                </span>
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="correo@empresa.com"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3 text-slate-400" />
                  Teléfono
                </span>
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ej. 81 1234 5678"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-black disabled:opacity-60 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <Save className="w-3.5 h-3.5 text-amber-400" />
              <span>{savingProfile ? 'Guardando...' : 'Guardar Datos Personales'}</span>
            </button>
          </div>
        </form>

        {/* Form 2: Cambiar Contraseña */}
        <form
          onSubmit={handleSavePassword}
          className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4 flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <KeyRound className="w-4 h-4 text-amber-600" />
              <h2 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                Seguridad y Contraseña
              </h2>
            </div>

            {passwordFeedback && (
              <div
                className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold border ${
                  passwordFeedback.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {passwordFeedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{passwordFeedback.text}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Contraseña Actual *
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Ingresa tu contraseña actual"
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nueva Contraseña *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Confirmar Contraseña *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite la nueva contraseña"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] focus:bg-white"
                />
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingPassword}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#08264A] hover:bg-black disabled:opacity-60 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>{savingPassword ? 'Actualizando...' : 'Actualizar Contraseña'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Admin-only Team & Role Management */}
      {isAdmin && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="px-5 py-4 bg-[#08264A] text-white flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black uppercase tracking-wide flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                Gestión de Usuarios y Roles ({filteredUsers.length})
              </h2>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Exclusivo rol Admin: administra accesos, desactiva/reactiva usuarios, asigna roles y exporta el directorio
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex bg-white/10 border border-white/15 rounded-lg p-0.5 text-[11px]">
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
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => exportTableToExcel(buildUsersExportConfig())}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => exportTableToPDF(buildUsersExportConfig())}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
            </div>
          </div>

          <div className="p-5 space-y-5">
            {teamFeedback && (
              <div
                className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold border ${
                  teamFeedback.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {teamFeedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{teamFeedback.text}</span>
              </div>
            )}

            {/* Helper note for Contadora / password resets */}
            <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-3.5 py-2.5 text-[11px] text-blue-950 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Tip de Accesos y Contraseñas:</strong> Puedes crear cualquier perfil personalizado (<strong>Supervisor de Obra</strong>, Residente, Contadora, Socio) y también renombrar o crear tus propios botones en <strong>Editar perfiles rápidos</strong>. Si un usuario olvida su contraseña o no puede entrar (ej. cuenta inicial <span className="font-mono font-bold">@contadora</span> / clave inicial <span className="font-mono font-bold">Contadora_123</span>), haz clic en el ícono de lápiz <strong>Editar</strong> en la tabla de abajo y escribe una <em>Nueva Clave</em> para restablecerla al instante.
              </span>
            </div>

            {/* Admin-only Quick Profile Presets Manager Panel */}
            {showPresetManager && (
              <div className="bg-white border-2 border-[#0166FE]/40 rounded-xl p-4 space-y-3 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-[#0166FE]" />
                    <div>
                      <h4 className="text-xs font-black text-[#08264A] uppercase tracking-wide">
                        Personalizar Perfiles Rápidos ({profilePresets.length})
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Cambia el nombre, la etiqueta o los permisos predeterminados de cualquier botón rápido, o agrega nuevos perfiles para tu equipo.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={openNewPreset}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0166FE] hover:bg-blue-700 text-white text-[11px] font-bold rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Nuevo Perfil</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        resetProfilePresetsToDefault();
                        cancelPresetEdit();
                        setPresetFeedback({
                          type: 'ok',
                          text: 'Se restauraron los 4 perfiles rápidos predeterminados.',
                        });
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-[11px] font-bold rounded-lg cursor-pointer"
                      title="Restaurar los 4 perfiles rápidos originales"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Restaurar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPresetManager(false);
                        cancelPresetEdit();
                      }}
                      className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg cursor-pointer"
                      title="Cerrar editor de perfiles rápidos"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {presetFeedback && (
                  <div
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold ${
                      presetFeedback.type === 'ok'
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border border-rose-200 text-rose-800'
                    }`}
                  >
                    {presetFeedback.type === 'ok' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{presetFeedback.text}</span>
                  </div>
                )}

                {/* Existing presets list */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {profilePresets.map((preset) => {
                    const isBeingEdited = editingPresetId === preset.id;
                    return (
                      <div
                        key={preset.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs ${
                          isBeingEdited
                            ? 'bg-blue-50 border-[#0166FE]'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#08264A] truncate">{preset.name}</p>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5 text-[10px] text-slate-500">
                            <span className="font-semibold text-slate-700">
                              Etiqueta: {preset.profileLabel}
                            </span>
                            <span>·</span>
                            <span>
                              {preset.role === 'admin'
                                ? 'Admin Total'
                                : preset.accessLevel === 'consulta'
                                  ? 'Solo Consulta'
                                  : preset.onlyExpensesView
                                    ? 'Solo Egresos'
                                    : 'Captura'}
                            </span>
                            {preset.role !== 'admin' && preset.autoApproveExpenses && (
                              <>
                                <span>·</span>
                                <span className="text-emerald-700 font-bold">Solo Notificar</span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditPreset(preset)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-[#0166FE] bg-white hover:bg-blue-50 border border-blue-200 rounded-lg cursor-pointer"
                            title="Cambiar nombre o permisos de este perfil rápido"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Editar</span>
                          </button>
                          <button
                            type="button"
                            disabled={profilePresets.length <= 1}
                            onClick={() => {
                              const ok = deleteProfilePreset(preset.id);
                              if (ok) {
                                if (editingPresetId === preset.id) cancelPresetEdit();
                                setPresetFeedback({
                                  type: 'ok',
                                  text: `Perfil rápido "${preset.name}" eliminado.`,
                                });
                              }
                            }}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-30 rounded-lg cursor-pointer"
                            title="Eliminar este perfil rápido"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Inline form to edit or create a preset */}
                {(isCreatingPreset || editingPresetId) && (
                  <div className="bg-sky-50/60 border border-[#00ABD0]/40 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-[#08264A] uppercase tracking-wide">
                        {editingPresetId
                          ? 'Editando Perfil Rápido'
                          : 'Nuevo Perfil Rápido Personalizado'}
                      </span>
                      <button
                        type="button"
                        onClick={cancelPresetEdit}
                        className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Nombre del Botón (Perfil rápido) *
                        </label>
                        <input
                          type="text"
                          value={presetName}
                          onChange={(e) => setPresetName(e.target.value)}
                          placeholder="Ej. Residente de Obra"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:border-[#0166FE]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Etiqueta / Puesto que asigna
                        </label>
                        <input
                          type="text"
                          value={presetLabel}
                          onChange={(e) => setPresetLabel(e.target.value)}
                          placeholder="Ej. Residente de Obra"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:border-[#0166FE]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Rol Base
                        </label>
                        <select
                          value={presetRole}
                          onChange={(e) =>
                            setPresetRole(e.target.value as 'admin' | 'administracion')
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg cursor-pointer"
                        >
                          <option value="administracion">Perfil con Permisos</option>
                          <option value="admin">Admin (Control Total)</option>
                        </select>
                      </div>

                      {presetRole !== 'admin' && (
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Nivel de Acceso
                          </label>
                          <select
                            value={presetAccessLevel}
                            onChange={(e) =>
                              setPresetAccessLevel(e.target.value as 'captura' | 'consulta')
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg cursor-pointer"
                          >
                            <option value="captura">Captura y Edición</option>
                            <option value="consulta">Solo Consulta (Lectura)</option>
                          </select>
                        </div>
                      )}
                    </div>

                    {presetRole !== 'admin' && (
                      <div className="space-y-2 pt-1">
                        <div className="flex flex-wrap items-center gap-4 text-xs">
                          <label className="inline-flex items-center gap-1.5 font-bold text-amber-950 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={presetOnlyExpenses}
                              onChange={(e) => setPresetOnlyExpenses(e.target.checked)}
                              className="rounded border-amber-400 text-amber-600"
                            />
                            <span>Solo Egresos en Obras (Modo Supervisor)</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 font-bold text-emerald-900 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={presetAutoApprove}
                              onChange={(e) => setPresetAutoApprove(e.target.checked)}
                              className="rounded border-emerald-400 text-emerald-600"
                            />
                            <span>Solo Notificar (Autorización automática de gastos)</span>
                          </label>
                        </div>

                        <div>
                          <span className="block text-[10px] font-black text-slate-600 uppercase tracking-wide mb-1">
                            Módulos incluidos (sin marcar ninguno = todos excepto Resumen):
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {PERMISSION_MODULES.map((m) => {
                              const checked = presetAllowedModules.includes(m.id);
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => togglePresetModule(m.id)}
                                  className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                                    checked
                                      ? 'bg-[#08264A] text-white border-[#08264A]'
                                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                                  }`}
                                >
                                  {checked ? '✓ ' : ''}
                                  {m.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={cancelPresetEdit}
                        className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={handleSavePreset}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#08264A] hover:bg-black rounded-lg cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5 text-[#00ABD0]" />
                        <span>Guardar Perfil Rápido</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <form
              onSubmit={handleSaveTeamUser}
              className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4"
            >
              {/* Dynamic Quick Profile Presets */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-black text-slate-600 uppercase tracking-wide text-[10px] mr-1">
                    Perfiles rápidos:
                  </span>
                  {profilePresets.map((preset) => {
                    const btnStyle =
                      preset.role === 'admin'
                        ? 'bg-[#08264A] text-amber-300 font-bold hover:bg-black'
                        : preset.onlyExpensesView
                          ? 'bg-amber-100 hover:bg-amber-200 border border-amber-400 text-amber-950 font-black'
                          : preset.accessLevel === 'consulta'
                            ? 'bg-white hover:bg-indigo-50 border border-indigo-300 text-indigo-800 font-bold'
                            : 'bg-white hover:bg-blue-50 border border-blue-300 text-[#08264A] font-bold';
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyQuickPreset(preset)}
                        className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${btnStyle}`}
                        title={`Aplicar plantilla "${preset.name}"`}
                      >
                        {preset.name}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowPresetManager((prev) => !prev);
                    setPresetFeedback(null);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                    showPresetManager
                      ? 'bg-[#0166FE] text-white border-[#0166FE]'
                      : 'bg-white hover:bg-sky-50 text-[#0166FE] border-[#0166FE]/40'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>{showPresetManager ? 'Ocultar editor' : 'Editar perfiles rápidos'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Nombre Completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={teamFullName}
                    onChange={(e) => setTeamFullName(e.target.value)}
                    placeholder="Ej. Arq. Carlos Ruiz"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Usuario *
                  </label>
                  <input
                    type="text"
                    required
                    value={teamUsername}
                    onChange={(e) => setTeamUsername(e.target.value)}
                    placeholder="Ej. supervisor_norte"
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Rol Base *
                  </label>
                  <select
                    value={teamRole}
                    onChange={(e) => setTeamRole(e.target.value as 'admin' | 'administracion')}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE] cursor-pointer"
                  >
                    <option value="admin">Admin (Autoriza y Control Total)</option>
                    <option value="administracion">Perfil con Permisos (Solicita Autorización)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Nombre del Perfil / Puesto
                  </label>
                  <input
                    type="text"
                    value={teamProfileLabel}
                    onChange={(e) => {
                      setTeamProfileLabel(e.target.value);
                      if (!teamPosition) setTeamPosition(e.target.value);
                    }}
                    placeholder="Ej. Supervisor de Obra, Residente..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    {editingUserId ? 'Nueva Clave (Opcional)' : 'Contraseña *'}
                  </label>
                  <input
                    type="password"
                    required={!editingUserId}
                    value={teamPassword}
                    onChange={(e) => setTeamPassword(e.target.value)}
                    placeholder={editingUserId ? 'Escribe para cambiar' : 'Mín. 6 caracteres'}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-hidden focus:border-[#0166FE]"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={savingTeam}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-black disabled:opacity-60 text-white text-xs font-bold rounded-xl cursor-pointer disabled:cursor-not-allowed h-[34px]"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-amber-400" />
                    <span>{savingTeam ? 'Guardando...' : editingUserId ? 'Guardar' : 'Alta'}</span>
                  </button>
                  {editingUserId && (
                    <button
                      type="button"
                      onClick={cancelEditUser}
                      className="px-2.5 py-2 bg-white border border-slate-300 text-slate-600 rounded-xl cursor-pointer h-[34px]"
                      title="Cancelar edición"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Granular Permissions Section (Non-Admin role) */}
              {teamRole === 'administracion' && (
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-black text-[#08264A] uppercase tracking-wide flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                      <span>Permisos Finos por Módulo, Vista de Obra, Empresa y Proyectos</span>
                    </div>
                  </div>

                  {/* Highlighted Supervisor Mode toggle */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <label className="flex items-start gap-2.5 bg-amber-50 border border-amber-300 rounded-xl p-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={teamOnlyExpensesView}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setTeamOnlyExpensesView(checked);
                          if (checked) {
                            setTeamAllowedModules((prev) =>
                              prev.length === 0
                                ? ['cdo_proyectos', 'cdo_egresos']
                                : prev.filter((m) => m !== 'cdo_ingresos' && m !== 'cdo_resumen')
                            );
                          }
                        }}
                        className="mt-0.5 rounded border-amber-500 text-slate-900 focus:ring-amber-500"
                      />
                      <div className="text-xs text-amber-950 leading-snug">
                        <span className="font-black">
                          Modo Solo Egresos de Obra (Ideal para Supervisor / Residente)
                        </span>
                        <div className="text-[11px] text-amber-900/90 mt-0.5">
                          Oculta Ingresos, Cobros del Cliente, Utilidad, Honorarios y saldos bancarios. El usuario solo captura y consulta egresos en formato simplificado de sus proyectos asignados.
                        </div>
                      </div>
                    </label>

                    {/* Point 13: Notify-Only / Auto-Approve toggle */}
                    <label className="flex items-start gap-2.5 bg-sky-50 border border-sky-300 rounded-xl p-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={teamAutoApproveExpenses}
                        onChange={(e) => setTeamAutoApproveExpenses(e.target.checked)}
                        className="mt-0.5 rounded border-sky-500 text-[#0166FE] focus:ring-[#0166FE]"
                      />
                      <div className="text-xs text-[#08264A] leading-snug">
                        <span className="font-black">
                          Solo Notificar al Admin (Auto-aplicar sin exigir autorización)
                        </span>
                        <div className="text-[11px] text-slate-700 mt-0.5">
                          Desactívalo para exigir tu autorización previa en cada egreso/préstamo. Actívalo si en el futuro deseas que los movimientos de este usuario se apliquen al instante y solo te llegue un aviso informativo.
                        </div>
                      </div>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-3">
                    {/* Nivel de Acceso */}
                    <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                      <div className="text-[11px] font-bold text-slate-700">1. Nivel de Operación</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setTeamAccessLevel('captura')}
                          className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border text-left cursor-pointer ${
                            teamAccessLevel === 'captura'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <div>Captura</div>
                          <div className="text-[9px] font-normal opacity-80">Puede registrar y solicitar</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTeamAccessLevel('consulta')}
                          className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border text-left cursor-pointer ${
                            teamAccessLevel === 'consulta'
                              ? 'bg-indigo-700 text-white border-indigo-700'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <div>Solo Consulta</div>
                          <div className="text-[9px] font-normal opacity-80">Solo ver y exportar</div>
                        </button>
                      </div>
                    </div>

                    {/* Módulos permitidos */}
                    <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-700">2. Módulos Permitidos</span>
                        <span className="text-[10px] text-slate-400">
                          {teamAllowedModules.length === 0
                            ? 'Todos activos'
                            : `${teamAllowedModules.length} sel.`}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {PERMISSION_MODULES.map((m) => {
                          const disabledByExpOnly = teamOnlyExpensesView && m.id === 'cdo_ingresos';
                          const selected = !disabledByExpOnly && teamAllowedModules.includes(m.id);
                          return (
                            <button
                              key={m.id}
                              type="button"
                              disabled={disabledByExpOnly}
                              onClick={() => toggleAllowedModule(m.id)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                                disabledByExpOnly
                                  ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed line-through'
                                  : selected
                                  ? 'bg-[#08264A] text-[#00ABD0] border-[#08264A] cursor-pointer'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 cursor-pointer'
                              }`}
                            >
                              {selected ? '✓ ' : ''}
                              {m.label}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[10px] text-slate-400">
                        Sin selección = todos los módulos operativos. El módulo <strong>Resumen</strong> es exclusivo del rol Admin.
                      </p>
                    </div>

                    {/* Empresas permitidas */}
                    <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-700">3. Empresas Permitidas</span>
                        <span className="text-[10px] text-slate-400">
                          {teamAllowedCompanyIds.length === 0
                            ? 'Todas'
                            : `${teamAllowedCompanyIds.length} sel.`}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeCompanies.map((co) => {
                          const selected = teamAllowedCompanyIds.includes(co.id);
                          return (
                            <button
                              key={co.id}
                              type="button"
                              onClick={() => toggleAllowedCompany(co.id)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {selected ? '✓ ' : ''}
                              {co.name}
                            </button>
                          );
                        })}
                        {activeCompanies.length === 0 && (
                          <span className="text-[10px] text-slate-400">Sin Empresas dadas de alta aún.</span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400">
                        Sin selección = ve todas las Empresas del grupo.
                      </p>
                    </div>

                    {/* Proyectos Asignados (v3.6) */}
                    <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-700">4. Proyectos Asignados</span>
                        <span className="text-[10px] text-slate-400">
                          {teamAllowedProjectIds.length === 0
                            ? 'Todos'
                            : `${teamAllowedProjectIds.length} sel.`}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                        {activeProjects.map((proj) => {
                          const selected = teamAllowedProjectIds.includes(proj.id);
                          return (
                            <button
                              key={proj.id}
                              type="button"
                              onClick={() => toggleAllowedProject(proj.id)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-amber-600 text-white border-amber-600'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {selected ? '✓ ' : ''}
                              {proj.name}
                            </button>
                          );
                        })}
                        {activeProjects.length === 0 && (
                          <span className="text-[10px] text-slate-400">Sin Proyectos activos aún.</span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400">
                        Si marcas proyectos, solo verá gastos y expediente de esas obras (nunca gastos de oficina ni otras obras).
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </form>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <th className="py-2.5 px-4 text-left font-bold">Nombre</th>
                    <th className="py-2.5 px-4 text-left font-bold">Usuario</th>
                    <th className="py-2.5 px-4 text-left font-bold">Rol</th>
                    <th className="py-2.5 px-4 text-left font-bold">Puesto / Contacto</th>
                    <th className="py-2.5 px-4 text-center font-bold">Estado</th>
                    <th className="py-2.5 px-4 text-center font-bold w-36">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredUsers.map((u) => {
                    const isSelf = u.id === currentUser.id;
                    const isAct = u.isActive !== false;
                    return (
                      <tr
                        key={u.id}
                        className={isAct ? 'hover:bg-slate-50/70' : 'bg-slate-50/90 opacity-60'}
                      >
                        <td className="py-2.5 px-4 font-bold text-slate-900">
                          <span className={!isAct ? 'line-through' : ''}>{u.fullName}</span>{' '}
                          {isSelf && (
                            <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded ml-1">
                              Tú
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-600">@{u.username}</td>
                        <td className="py-2.5 px-4">
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold ${
                                u.role === 'admin'
                                  ? 'bg-[#08264A] text-[#00ABD0]'
                                  : 'bg-blue-50 text-blue-700 border border-blue-200'
                              }`}
                            >
                              {u.profileLabel?.trim() || (u.role === 'admin' ? 'Admin' : 'Administración')}
                            </span>
                            {u.role !== 'admin' && u.onlyExpensesView && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                Solo Egresos
                              </span>
                            )}
                            {u.role !== 'admin' && u.accessLevel === 'consulta' && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                Solo Consulta
                              </span>
                            )}
                            {u.role !== 'admin' && u.allowedProjectIds && u.allowedProjectIds.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
                                {u.allowedProjectIds.length} Obra(s)
                              </span>
                            )}
                            {u.role !== 'admin' && u.accessLevel !== 'consulta' && (
                              <button
                                type="button"
                                onClick={() => void handleQuickToggleAutoApprove(u)}
                                title="Haz clic para alternar entre exigir autorización previa o solo notificar"
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition-colors ${
                                  u.autoApproveExpenses
                                    ? 'bg-sky-50 hover:bg-sky-100 text-[#08264A] border-sky-300'
                                    : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                                }`}
                              >
                                {u.autoApproveExpenses ? 'Solo Notificar (Auto)' : 'Exige Autorización'}
                              </button>
                            )}
                          </div>
                          {u.role !== 'admin' && (
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {formatUserPermissionsSummary(u)}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">
                          {[u.position, u.email, u.phone].filter(Boolean).join(' · ') || '—'}
                        </td>
                        <td className="py-2.5 px-4 text-center">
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
                        <td className="py-2.5 px-4 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setViewingUser(u)}
                              title="Ver ficha y exportar"
                              className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditUser(u)}
                              title="Editar usuario / rol / contraseña"
                              className="p-1.5 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => void handleToggleUserActive(u)}
                              title={
                                isSelf
                                  ? 'No puedes desactivar tu propio usuario'
                                  : isAct
                                  ? 'Desactivar usuario'
                                  : 'Reactivar usuario'
                              }
                              className={`p-1.5 rounded-lg cursor-pointer disabled:opacity-30 ${
                                isAct
                                  ? 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                                  : 'text-emerald-600 hover:bg-emerald-50'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => setDeletingUser(u)}
                              title={
                                isSelf
                                  ? 'No puedes eliminar tu propio usuario'
                                  : 'Eliminar usuario'
                              }
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer disabled:opacity-30"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        No hay usuarios con este filtro.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* User Detail Modal */}
      {viewingUser && (
        <RecordDetailModal
          isOpen={true}
          onClose={() => setViewingUser(null)}
          title="Ficha de Usuario"
          subtitle={`${viewingUser.fullName} (@${viewingUser.username})`}
          filename={`CDO_Usuario_${viewingUser.username}`}
          isActive={viewingUser.isActive !== false}
          extraBadge={viewingUser.role === 'admin' ? 'Admin' : 'Administración'}
          fields={[
            { label: 'Nombre Completo', value: viewingUser.fullName, highlight: true },
            { label: 'Usuario de Acceso', value: `@${viewingUser.username}` },
            {
              label: 'Rol',
              value: viewingUser.role === 'admin' ? 'Admin' : 'Administración',
            },
            { label: 'Puesto / Cargo', value: viewingUser.position || '—' },
            { label: 'Correo Electrónico', value: viewingUser.email || '—' },
            { label: 'Teléfono', value: viewingUser.phone || '—' },
            {
              label: 'Permisos de Acceso',
              value: formatUserPermissionsSummary(viewingUser),
            },
            {
              label: 'Estado de Acceso',
              value: viewingUser.isActive !== false ? 'Activo' : 'Inactivo (bloqueado)',
            },
          ]}
          onEdit={
            isAdmin && viewingUser.id !== currentUser.id
              ? () => startEditUser(viewingUser)
              : undefined
          }
          onToggleActive={
            isAdmin && viewingUser.id !== currentUser.id
              ? () => void handleToggleUserActive(viewingUser)
              : undefined
          }
          onDelete={
            isAdmin && viewingUser.id !== currentUser.id
              ? () => setDeletingUser(viewingUser)
              : undefined
          }
        />
      )}

      {/* Delete User Confirmation Modal */}
      <ConfirmActionModal
        isOpen={Boolean(deletingUser)}
        title="¿Eliminar usuario permanentemente?"
        description={
          deletingUser
            ? `Se eliminará la cuenta de "${deletingUser.fullName}" (@${deletingUser.username}) de Supabase.`
            : ''
        }
        confirmLabel="Sí, eliminar usuario"
        onConfirm={() => {
          if (deletingUser) void handleDeleteTeamUser(deletingUser.id);
          setDeletingUser(null);
        }}
        onCancel={() => setDeletingUser(null)}
      />
    </div>
  );
};
