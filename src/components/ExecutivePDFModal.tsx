import React from 'react';
import { BrandLogo } from './BrandLogo';
import { useCOD } from '../context/CODContext';
import { exportUserManualToPDF } from '../lib/userManualPdf';
import { exportClientUpdateReportPDF } from '../lib/clientUpdateReportPdf';
import {
  Printer,
  X,
  CheckCircle2,
  ShieldCheck,
  Building2,
  HardHat,
  TrendingUp,
  Receipt,
  Landmark,
  CreditCard,
  Bell,
  FolderCog,
  UserCircle2,
  BookOpen,
  FileText,
  Database,
  Smartphone,
} from 'lucide-react';

interface ExecutivePDFModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ExecutivePDFModal: React.FC<ExecutivePDFModalProps> = ({ isOpen, onClose }) => {
  const { companies, accounts, costCenters, users } = useCOD();

  if (!isOpen) return null;

  const activeCompanies = companies.filter((c) => c.isActive !== false);
  const activeAccounts = accounts.filter((a) => a.isActive !== false);
  const activeProjects = costCenters.filter((p) => p.isActive !== false);
  const activeUsers = users.filter((u) => u.isActive !== false);

  const todayFormatted = new Date().toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-2 sm:p-6 overflow-y-auto">
      {/* Floating Action Controls (Hidden when printing) */}
      <div className="fixed top-4 right-4 z-50 flex items-center gap-2 no-print">
        <button
          type="button"
          onClick={() => exportClientUpdateReportPDF()}
          className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-lg transition-transform active:scale-95 cursor-pointer"
        >
          <FileText className="w-4 h-4" />
          <span>Reporte Cambios v3.5 PDF</span>
        </button>

        <button
          type="button"
          onClick={() => exportUserManualToPDF()}
          className="flex items-center gap-2 px-4 py-2.5 bg-[#0B2545] hover:bg-slate-800 text-white font-bold text-sm rounded-xl shadow-lg transition-transform active:scale-95 cursor-pointer"
        >
          <BookOpen className="w-4 h-4 text-amber-400" />
          <span>Descargar Manual + Especificaciones PDF</span>
        </button>

        <button
          type="button"
          onClick={handlePrint}
          className="flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm rounded-xl shadow-lg transition-transform active:scale-95 cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>Imprimir Ficha</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="p-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl shadow-lg transition-colors cursor-pointer"
          title="Cerrar vista"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Document Content formatted as Corporate Dossier */}
      <div className="printable-dossier w-full max-w-4xl bg-white text-slate-900 rounded-2xl shadow-2xl p-6 sm:p-12 my-8 border border-slate-200">
        {/* ==================== PORTADA EJECUTIVA ==================== */}
        <div className="border-b-2 border-[#0B2545] pb-8 mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <BrandLogo size="lg" showText={true} />
            <div className="text-right">
              <span className="text-xs font-mono font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md uppercase tracking-wider block sm:inline-block">
                Ficha Oficial del Sistema CDO
              </span>
              <div className="text-xs text-slate-500 mt-1 font-mono">
                CDO · Control Financiero Inmobiliario
              </div>
            </div>
          </div>

          <div className="mt-8">
            <h1 className="text-2xl sm:text-3xl font-black text-[#0B2545] tracking-tight leading-tight">
              ESPECIFICACIONES GENERALES Y ARQUITECTURA OPERATIVA
            </h1>
            <p className="text-sm sm:text-base font-medium text-slate-600 mt-2">
              Plataforma corporativa multiempresa en la nube para control consolidado de ingresos, egresos con autorización entre roles, bancos, préstamos y expedientes individuales por obra.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-200 text-xs">
            <div>
              <span className="text-slate-400 block font-medium">EMPRESA:</span>
              <span className="font-bold text-slate-800">Proyectos Construcciones</span>
            </div>
            <div>
              <span className="text-slate-400 block font-medium">ESTRUCTURA ACTUAL:</span>
              <span className="font-bold text-slate-800">
                {activeCompanies.length} Empresas · {activeAccounts.length} Cuentas · {activeProjects.length} Proyectos
              </span>
            </div>
            <div>
              <span className="text-slate-400 block font-medium">ROLES ACTIVOS:</span>
              <span className="font-bold text-slate-800">
                Admin y Administración ({activeUsers.length} usuarios)
              </span>
            </div>
            <div>
              <span className="text-slate-400 block font-medium">FECHA DE EMISIÓN:</span>
              <span className="font-bold text-slate-800 capitalize">{todayFormatted}</span>
            </div>
          </div>
        </div>

        {/* ==================== 1. FLUJO OPERATIVO Y AUTORIZACIONES ==================== */}
        <section className="mb-8 avoid-break-inside">
          <h2 className="text-base font-black text-[#0B2545] uppercase tracking-wider pb-2 border-b border-slate-200 flex items-center gap-2">
            <span className="text-amber-600">01.</span>
            <span>Flujo de Trabajo y Control entre Roles</span>
          </h2>

          <div className="mt-3 text-xs sm:text-sm text-slate-700 leading-relaxed space-y-3">
            <p>
              El sistema CDO centraliza toda la operación financiera de sus Empresas bajo una sola base de datos en tiempo real, garantizando trazabilidad completa desde el registro hasta la conciliación bancaria.
            </p>

            <div className="p-4 bg-[#0B2545] text-white rounded-xl my-4 text-xs">
              <div className="font-bold text-amber-400 mb-2.5 uppercase tracking-wider">
                Ciclo de Autorización Admin ↔ Administración:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="bg-slate-800/80 p-2.5 rounded-lg border border-slate-700">
                  <span className="text-amber-400 font-bold block">1. CAPTURA</span>
                  <span>Administración registra egreso, préstamo o crédito ligado a Empresa, Cuenta o Tarjeta y Proyecto opcional.</span>
                </div>
                <div className="bg-slate-800/80 p-2.5 rounded-lg border border-slate-700">
                  <span className="text-amber-400 font-bold block">2. NOTIFICACIÓN</span>
                  <span>El registro queda como Pendiente (sin afectar cuenta) y notifica en vivo al Admin.</span>
                </div>
                <div className="bg-slate-800/80 p-2.5 rounded-lg border border-slate-700">
                  <span className="text-amber-400 font-bold block">3. AUTORIZACIÓN</span>
                  <span>El Admin autoriza o rechaza con motivo desde Notificaciones, Egresos o Préstamos.</span>
                </div>
                <div className="bg-emerald-900/60 p-2.5 rounded-lg border border-emerald-500">
                  <span className="text-emerald-300 font-bold block">4. SINCRONIZACIÓN</span>
                  <span>Al autorizar, se descuenta la cuenta o se carga a la tarjeta, se actualiza el Proyecto, el Resumen y se avisa de regreso.</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="font-bold text-[#0B2545] flex items-center gap-1.5 mb-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-600" />
                  Rol Admin (Dirección / Socios)
                </span>
                <ul className="space-y-1 text-slate-600">
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>Autoriza o rechaza salidas de dinero, préstamos y tarjetas bancarias.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>Control exclusivo de usuarios, permisos por módulo/empresa, saldos iniciales y Zona Avanzada.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>Aplica egresos y abonos directos con reflejo inmediato en bancos.</span>
                  </li>
                </ul>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="font-bold text-[#0B2545] flex items-center gap-1.5 mb-1.5">
                  <UserCircle2 className="w-4 h-4 text-blue-600" />
                  Rol Administración (Contabilidad / Tesorería)
                </span>
                <ul className="space-y-1 text-slate-600">
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>Registra ingresos (cálculo exacto de IVA 16%) y gestiona catálogos operativos.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>Captura solicitudes de egresos, préstamos y abonos para autorización del Admin.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>Consulta reportes, expedientes de obra y exporta cualquier vista a Excel y PDF.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 2. LOS 9 MÓDULOS INTEGRADOS ==================== */}
        <section className="mb-8 avoid-break-inside page-break-before">
          <h2 className="text-base font-black text-[#0B2545] uppercase tracking-wider pb-2 border-b border-slate-200 flex items-center gap-2">
            <span className="text-amber-600">02.</span>
            <span>Los 9 Módulos Sincronizados del Sistema</span>
          </h2>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 border border-slate-200 rounded-xl bg-white">
              <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-amber-600" />
                <span>1. Resumen Consolidado</span>
              </h3>
              <p className="text-slate-600 mt-1">
                Matriz en vivo por cada Empresa y Consolidado Global con alternador c/IVA y s/IVA.
              </p>
            </div>

            <div className="p-3 border border-slate-200 rounded-xl bg-white">
              <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                <HardHat className="w-4 h-4 text-amber-600" />
                <span>2. Proyectos / Obras</span>
              </h3>
              <p className="text-slate-600 mt-1">
                Expediente individual por proyecto: ingresos cobrados, egresos, contratistas/proveedores, deuda en préstamos y exportación Excel/PDF.
              </p>
            </div>

            <div className="p-3 border border-slate-200 rounded-xl bg-white">
              <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                <span>3. Ingresos</span>
              </h3>
              <p className="text-slate-600 mt-1">
                Registro de cobros con IVA 16% automático, cliente, proyecto opcional, Empresa y abono inmediato a cuenta (banco o efectivo).
              </p>
            </div>

            <div className="p-3 border border-slate-200 rounded-xl bg-white">
              <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-rose-600" />
                <span>4. Egresos</span>
              </h3>
              <p className="text-slate-600 mt-1">
                Captura manual o pegando mensaje de WhatsApp, cálculo exacto s/IVA o c/IVA y vínculo a obra y banco.
              </p>
            </div>

            <div className="p-3 border border-slate-200 rounded-xl bg-white">
              <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                <Landmark className="w-4 h-4 text-[#0B2545]" />
                <span>5. Control Bancario</span>
              </h3>
              <p className="text-slate-600 mt-1">
                Conciliación automática de cuentas bancarias ilimitadas y cajas de efectivo con auxiliar de movimientos.
              </p>
            </div>

            <div className="p-3 border border-slate-200 rounded-xl bg-white">
              <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-indigo-600" />
                <span>6. Préstamos y Tarjetas</span>
              </h3>
              <p className="text-slate-600 mt-1">
                Sincronización bidireccional con Egresos, control de abonos, saldos pendientes y vencimientos.
              </p>
            </div>

            <div className="p-3 border border-slate-200 rounded-xl bg-white">
              <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-amber-600" />
                <span>7. Notificaciones</span>
              </h3>
              <p className="text-slate-600 mt-1">
                Bandeja de autorizaciones pendientes, aprobaciones, rechazos con motivo y alertas en tiempo real.
              </p>
            </div>

            <div className="p-3 border border-slate-200 rounded-xl bg-white">
              <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                <FolderCog className="w-4 h-4 text-slate-700" />
                <span>8. Catálogos y Clientes</span>
              </h3>
              <p className="text-slate-600 mt-1">
                Alta, edición, desactivación segura (sin perder historial) y borrado de Clientes, Proyectos, Cuentas, Empresas, Contratistas/Proveedores y Conceptos.
              </p>
            </div>

            <div className="p-3 border border-slate-200 rounded-xl bg-white">
              <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                <UserCircle2 className="w-4 h-4 text-blue-700" />
                <span>9. Mi Perfil y Equipo</span>
              </h3>
              <p className="text-slate-600 mt-1">
                Datos personales, cambio de contraseña segura (SHA-256) y administración de cuentas del equipo.
              </p>
            </div>
          </div>
        </section>

        {/* ==================== 3. ESPECIFICACIONES TÉCNICAS Y SEGURIDAD ==================== */}
        <section className="mb-4 avoid-break-inside">
          <h2 className="text-base font-black text-[#0B2545] uppercase tracking-wider pb-2 border-b border-slate-200 flex items-center gap-2">
            <span className="text-amber-600">03.</span>
            <span>Especificaciones Técnicas, Base de Datos y PWA</span>
          </h2>

          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700">
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <span className="font-bold text-[#0B2545] flex items-center gap-1.5">
                <Database className="w-4 h-4 text-emerald-600" />
                Nube y Persistencia (PostgreSQL / Supabase)
              </span>
              <p className="text-slate-600">
                • 15 tablas relacionales + 2 vistas SQL en tiempo real con integridad referencial (`ON DELETE SET NULL`).
              </p>
              <p className="text-slate-600">
                • Sincronización automática multidispositivo con verificación de guardado y restauración ante fallos de red.
              </p>
              <p className="text-slate-600">
                • Exportación nativa en Excel (.xlsx) y PDF corporativo en todos los módulos y fichas individuales.
              </p>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <span className="font-bold text-[#0B2545] flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-blue-600" />
                Aplicación Web Progresiva (PWA) y Seguridad
              </span>
              <p className="text-slate-600">
                • Instalable directamente en celulares Android, iPhone/iPad y computadoras sin tiendas externas.
              </p>
              <p className="text-slate-600">
                • Contraseñas protegidas con hash SHA-256, validación en vivo contra Supabase y sesión persistente.
              </p>
              <p className="text-slate-600">
                • Protección contra eliminación accidental de clientes, proyectos, cuentas y Empresas con opción de desactivación segura y Zona Avanzada.
              </p>
            </div>
          </div>
        </section>

        {/* Footer Documento */}
        <div className="mt-8 pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-400 font-mono">
          <span>Proyectos Construcciones · Sistema CDO</span>
          <span>Ficha Técnica Oficial · Uso Corporativo</span>
        </div>
      </div>
    </div>
  );
};
