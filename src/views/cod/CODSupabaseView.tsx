import React, { useState } from 'react';
import { useCOD } from '../../context/CODContext';
import {
  Database,
  ExternalLink,
  Copy,
  Check,
  Eye,
  EyeOff,
  ShieldCheck,
  KeyRound,
  Mail,
  CreditCard,
  Info,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Lock,
  HardDrive,
  Clock,
  Sparkles,
} from 'lucide-react';

const SUPABASE_URL = 'https://supabase.com/';
const SUPABASE_SIGNIN_URL = 'https://supabase.com/dashboard/sign-in';
const SUPABASE_EMAIL = 'eproyectos@appdesignsoftware.com';
const SUPABASE_INITIAL_PASS = 'Chevropar#1970';

export const CODSupabaseView: React.FC = () => {
  const { currentUser, isSyncing, lastRemoteSyncAt, refreshFromSupabase } = useCOD();
  const [showPassword, setShowPassword] = useState(false);
  const [copiedField, setCopiedField] = useState<'url' | 'email' | 'password' | null>(null);

  if (!currentUser || currentUser.role !== 'admin') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2 shadow-2xs">
        <Lock className="w-8 h-8 text-slate-400 mx-auto" />
        <h2 className="text-base font-black text-[#08264A]">Acceso exclusivo para Admin</h2>
        <p className="text-xs text-slate-600">
          El módulo de Supabase y administración de la base de datos en la nube solo está disponible para usuarios con rol Administrador.
        </p>
      </div>
    );
  }

  const copyText = async (value: string, field: 'url' | 'email' | 'password') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2200);
    } catch {
      // Fallback for restricted iframe clipboard permissions
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedField(field);
        setTimeout(() => {
          setCopiedField((prev) => (prev === field ? null : prev));
        }, 2200);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  return (
    <div className="space-y-5">
      {/* Hero Banner — Acceso Directo a Supabase */}
      <div className="bg-[#08264A] text-white rounded-2xl p-5 sm:p-6 shadow-sm border border-[#00ABD0]/30">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#00ABD0]/15 border border-[#00ABD0]/40 text-[#00ABD0] text-[11px] font-black uppercase tracking-wider">
              <Database className="w-3.5 h-3.5" />
              <span>Solo Admin · Base de Datos en la Nube</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              Panel de Acceso y Gestión de Supabase
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Toda la información de <strong>CDO LT - Control de proyectos</strong> (empresas, clientes, proyectos, ingresos, egresos, bancos, comprobantes y usuarios) se guarda en tiempo real en tu cuenta privada de <strong>Supabase</strong>. Desde aquí tienes el acceso directo, tus credenciales iniciales y guías sencillas para administrar tu cuenta o activar el plan de pago.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
            <a
              href={SUPABASE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#0166FE] hover:bg-blue-500 text-white text-xs sm:text-sm font-black rounded-xl shadow-sm transition-colors"
            >
              <Database className="w-4 h-4 text-[#00ABD0]" />
              <span>Abrir Supabase</span>
              <ExternalLink className="w-4 h-4" />
            </a>
            <a
              href={SUPABASE_SIGNIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold rounded-xl transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#00ABD0]" />
              <span>Ir directo a Iniciar Sesión</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Quick Sync Strip */}
        <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#00ABD0] shrink-0" />
            <span>
              Conexión activa con tu nube PostgreSQL
              {lastRemoteSyncAt
                ? ` · Última sincronización: ${new Date(lastRemoteSyncAt).toLocaleTimeString('es-MX', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`
                : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void refreshFromSupabase(false)}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white font-bold rounded-lg cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Sincronizando...' : 'Probar / Sincronizar ahora'}</span>
          </button>
        </div>
      </div>

      {/* Row 1: Credentials + How to Login */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Credentials Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#08264A] text-[#00ABD0] flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-black text-[#08264A] uppercase tracking-wide">
                  Credenciales de Acceso Iniciales
                </h2>
                <p className="text-[11px] text-slate-500">
                  Usa estos datos para entrar por primera vez a tu panel de Supabase
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {/* Link */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                  Enlace Oficial de Supabase
                </div>
                <a
                  href={SUPABASE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs sm:text-sm font-bold text-[#0166FE] hover:underline truncate block mt-0.5"
                >
                  {SUPABASE_URL}
                </a>
              </div>
              <button
                type="button"
                onClick={() => void copyText(SUPABASE_URL, 'url')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-bold rounded-lg cursor-pointer shrink-0"
              >
                {copiedField === 'url' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>

            {/* Email / Usuario */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                  Usuario / Correo Registrado
                </div>
                <div className="text-xs sm:text-sm font-mono font-bold text-[#08264A] break-all mt-0.5">
                  {SUPABASE_EMAIL}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void copyText(SUPABASE_EMAIL, 'email')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-bold rounded-lg cursor-pointer shrink-0"
              >
                {copiedField === 'email' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>

            {/* Password */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                  Contraseña Inicial
                </div>
                <div className="text-xs sm:text-sm font-mono font-bold text-[#08264A] mt-0.5">
                  {showPassword ? SUPABASE_INITIAL_PASS : '••••••••••••••'}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-bold rounded-lg cursor-pointer"
                  title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPassword ? 'Ocultar' : 'Ver'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void copyText(SUPABASE_INITIAL_PASS, 'password')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-bold rounded-lg cursor-pointer"
                >
                  {copiedField === 'password' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Copiada</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5 text-[11px] text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Recomendación de seguridad:</strong> Estas credenciales son solo para el administrador principal. Una vez dentro de Supabase, te sugerimos actualizar el correo a tu cuenta personal/empresarial y establecer tu propia contraseña.
            </span>
          </div>
        </div>

        {/* Step-by-Step Login Guide */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <div className="w-8 h-8 rounded-xl bg-[#0166FE]/10 text-[#0166FE] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-black text-[#08264A] uppercase tracking-wide">
                Cómo Entrar a Supabase (Paso a Paso)
              </h2>
              <p className="text-[11px] text-slate-500">
                En menos de 1 minuto puedes consultar o administrar tu base de datos
              </p>
            </div>
          </div>

          <ol className="space-y-3 text-xs text-slate-700">
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#08264A] text-white text-[11px] font-black flex items-center justify-center shrink-0">
                1
              </span>
              <div>
                <p className="font-bold text-[#08264A]">Abre el sitio oficial de Supabase</p>
                <p className="text-slate-600 mt-0.5">
                  Haz clic en el botón azul <strong>Abrir Supabase</strong> de arriba (o entra a{' '}
                  <span className="font-mono font-semibold text-[#0166FE]">https://supabase.com/</span>).
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#08264A] text-white text-[11px] font-black flex items-center justify-center shrink-0">
                2
              </span>
              <div>
                <p className="font-bold text-[#08264A]">Haz clic en &quot;Sign in&quot; (Iniciar sesión)</p>
                <p className="text-slate-600 mt-0.5">
                  Lo encontrarás en la esquina superior derecha de la página de Supabase (o usa el botón <strong>Ir directo a Iniciar Sesión</strong>).
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#08264A] text-white text-[11px] font-black flex items-center justify-center shrink-0">
                3
              </span>
              <div>
                <p className="font-bold text-[#08264A]">Ingresa tu correo y contraseña</p>
                <p className="text-slate-600 mt-0.5">
                  Copia y pega el correo <span className="font-mono font-semibold">{SUPABASE_EMAIL}</span> y la contraseña inicial desde la tarjeta de la izquierda, y presiona <strong>Sign In</strong>.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#08264A] text-white text-[11px] font-black flex items-center justify-center shrink-0">
                4
              </span>
              <div>
                <p className="font-bold text-[#08264A]">Selecciona tu proyecto de CDO LT</p>
                <p className="text-slate-600 mt-0.5">
                  Al entrar verás tu proyecto activo. Desde el menú izquierdo podrás ver tus tablas en <strong>Table Editor</strong>, tus comprobantes/logos en <strong>Storage</strong> y la facturación en <strong>Billing</strong>.
                </p>
              </div>
            </li>
          </ol>
        </div>
      </div>

      {/* Row 2: How to Change Email + How to Upgrade to Paid Plan */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Update / Change Email Guide */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <div className="w-8 h-8 rounded-xl bg-[#00ABD0]/15 text-[#08264A] flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4 text-[#00ABD0]" />
            </div>
            <div>
              <h2 className="text-sm font-black text-[#08264A] uppercase tracking-wide">
                Cómo Actualizar el Correo de tu Cuenta
              </h2>
              <p className="text-[11px] text-slate-500">
                Para cambiar <span className="font-mono">{SUPABASE_EMAIL}</span> por tu correo propio
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs text-slate-700 leading-relaxed">
            <div className="bg-sky-50/70 border border-[#00ABD0]/30 rounded-xl p-3.5 space-y-2">
              <p className="font-black text-[#08264A] text-xs">
                Opción A · Recomendada (Transferir propiedad a tu correo personal o empresarial)
              </p>
              <p className="text-slate-600 text-[11px]">
                Es la forma más rápida y segura en Supabase porque no dependes de correos de confirmación en la cuenta anterior y nunca pierdes el acceso:
              </p>
              <ol className="list-decimal pl-4 space-y-1.5 text-[11px] text-slate-700">
                <li>
                  Inicia sesión en Supabase con <span className="font-mono font-semibold">{SUPABASE_EMAIL}</span>.
                </li>
                <li>
                  En el menú izquierdo, haz clic en el nombre de tu <strong>Organización</strong> y entra a <strong>Team</strong> (Equipo).
                </li>
                <li>
                  Haz clic en <strong>Invite member</strong> (Invitar miembro), escribe <strong>tu correo personal o empresarial</strong> y asígnale el rol <strong>Owner</strong> (Propietario).
                </li>
                <li>
                  Abre tu correo propio, acepta la invitación y crea tu contraseña en Supabase.
                </li>
                <li>
                  Entra ahora con tu correo nuevo (ya eres <strong>Owner</strong> total). Desde <strong>Team</strong> puedes quitar el correo anterior si lo deseas.
                </li>
              </ol>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
              <p className="font-black text-[#08264A] text-xs">
                Opción B · Cambiar correo y contraseña directo en la misma cuenta
              </p>
              <ol className="list-decimal pl-4 space-y-1.5 text-[11px] text-slate-700">
                <li>
                  Dentro de Supabase, haz clic en tu <strong>ícono de perfil</strong> (esquina inferior izquierda o superior derecha) y selecciona <strong>Account Preferences</strong>.
                </li>
                <li>
                  En <strong>Account Information</strong> podrás actualizar tu correo electrónico (si el proveedor de login pide confirmación, te enviará un enlace de verificación a ambos correos).
                </li>
                <li>
                  En esa misma pantalla puedes actualizar tu contraseña y activar <strong>Two-Factor Authentication (2FA)</strong> para mayor seguridad.
                </li>
              </ol>
            </div>
          </div>
        </div>

        {/* Upgrade from Free to Paid Plan (Pro) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <CreditCard className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-black text-[#08264A] uppercase tracking-wide">
                  Cómo Activar Supabase de Pago (Plan Pro)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Actualmente estás en versión gratuita (Free) · Actualiza cuando gustes sin perder datos
                </p>
              </div>
            </div>
          </div>

          {/* Why upgrade highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-2.5">
              <div className="flex items-center gap-1 font-black text-emerald-900">
                <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Activo 24/7</span>
              </div>
              <p className="text-emerald-800 mt-1">
                Elimina la pausa automática tras 7 días sin uso de la versión gratuita.
              </p>
            </div>
            <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-2.5">
              <div className="flex items-center gap-1 font-black text-[#08264A]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0166FE] shrink-0" />
                <span>Respaldos Diarios</span>
              </div>
              <p className="text-slate-700 mt-1">
                Copias de seguridad automáticas todos los días para recuperar datos ante cualquier error.
              </p>
            </div>
            <div className="bg-sky-50/70 border border-[#00ABD0]/30 rounded-xl p-2.5">
              <div className="flex items-center gap-1 font-black text-[#08264A]">
                <HardDrive className="w-3.5 h-3.5 text-[#00ABD0] shrink-0" />
                <span>16x Más Espacio</span>
              </div>
              <p className="text-slate-700 mt-1">
                Sube de 500 MB a <strong>8 GB</strong> en base de datos y <strong>100 GB</strong> en comprobantes/PDFs.
              </p>
            </div>
          </div>

          <ol className="space-y-2 text-xs text-slate-700">
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <span>
                Inicia sesión en <strong>Supabase</strong> y entra al menú de tu <strong>Organización</strong> (parte superior izquierda).
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <span>
                En el menú lateral izquierdo haz clic en <strong>Billing</strong> (Facturación).
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <span>
                Presiona <strong>Change subscription plan</strong> (Cambiar plan) y elige el plan <strong>Pro</strong> (~$25 USD/mes).
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                4
              </span>
              <span>
                Agrega tu tarjeta de crédito o débito (y tu correo/datos de facturación en <strong>Billing Address</strong>) y confirma.
              </span>
            </li>
          </ol>

          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-start gap-2 text-[11px] text-emerald-900">
            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              <strong>Sin interrupciones:</strong> Cambiar al Plan Pro toma menos de 1 minuto, <strong>no borra ningún dato</strong> y no necesitas reconfigurar nada en CDO LT.
            </span>
          </div>
        </div>
      </div>

      {/* Row 3: Useful Admin Tips */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-3">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
          <Info className="w-4 h-4 text-[#0166FE]" />
          <h3 className="text-xs sm:text-sm font-black text-[#08264A] uppercase tracking-wide">
            Información Útil para el Administrador
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-700">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1">
            <p className="font-black text-[#08264A]">¿Tu proyecto se pausó en Plan Gratuito?</p>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Si dejas de entrar al sistema por más de 7 días en la versión gratuita, Supabase lo pone en pausa para ahorrar recursos. Solo entra a tu proyecto en Supabase y haz clic en el botón verde <strong>Restore project</strong>; en 2 minutos todo vuelve a operar exactamente como lo dejaste.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1">
            <p className="font-black text-[#08264A]">Ver y descargar tus tablas en crudo</p>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Dentro de tu proyecto en Supabase, entra a <strong>Table Editor</strong> para ver tus registros como hoja de cálculo (<span className="font-mono">cdo_projects</span>, <span className="font-mono">cdo_incomes</span>, <span className="font-mono">cdo_expenses</span>, <span className="font-mono">cdo_clients</span>, etc.) y exportarlos en formato CSV cuando gustes.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1">
            <p className="font-black text-[#08264A]">Comprobantes, Facturas y Logotipos</p>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              En la sección <strong>Storage</strong> de tu proyecto en Supabase se almacenan los logotipos de tus empresas y archivos cargados. Recuerda no borrar las tablas ni los permisos para que CDO LT siga sincronizando correctamente.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CODSupabaseView;
