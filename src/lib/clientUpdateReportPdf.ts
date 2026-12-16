import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

type RGB = [number, number, number];

const COLORS = {
  navy: [8, 38, 74] as RGB,         // #08264A
  navyDeep: [0, 0, 0] as RGB,       // #000000
  navySoft: [15, 58, 108] as RGB,
  amber: [0, 171, 208] as RGB,      // #00ABD0 (brand cyan accent)
  amberBright: [0, 171, 208] as RGB,// #00ABD0
  amberLight: [236, 251, 255] as RGB,
  blue: [1, 102, 254] as RGB,       // #0166FE (brand royal blue)
  blueLight: [235, 243, 255] as RGB,
  emerald: [5, 150, 105] as RGB,
  emeraldLight: [236, 253, 245] as RGB,
  rose: [225, 29, 72] as RGB,
  roseLight: [255, 241, 242] as RGB,
  slate900: [0, 0, 0] as RGB,
  slate700: [51, 65, 85] as RGB,
  slate600: [71, 85, 105] as RGB,
  slate400: [148, 163, 184] as RGB,
  slate100: [241, 245, 249] as RGB,
  slate50: [248, 250, 252] as RGB,
  border: [226, 232, 240] as RGB,
  white: [255, 255, 255] as RGB,
};

function drawBrandMark(
  doc: jsPDF,
  x: number,
  y: number,
  size: number,
  variant: 'light-bg' | 'dark-bg' = 'light-bg'
) {
  const s = size / 120;

  const drawPoly = (pts: [number, number][], fill: RGB) => {
    const startX = x + pts[0][0] * s;
    const startY = y + pts[0][1] * s;
    const deltas: [number, number][] = [];
    for (let i = 1; i < pts.length; i++) {
      deltas.push([(pts[i][0] - pts[i - 1][0]) * s, (pts[i][1] - pts[i - 1][1]) * s]);
    }
    doc.setFillColor(...fill);
    doc.lines(deltas, startX, startY, [1, 1], 'F', true);
  };

  // Interlocking hexagonal ribbon CDO LT emblem
  drawPoly(
    [
      [56, 12],
      [94, 34],
      [94, 62],
      [78, 52],
      [78, 42],
      [56, 29],
      [34, 42],
      [34, 60],
      [18, 50],
      [18, 34],
    ],
    COLORS.amberBright
  );
  drawPoly(
    [
      [98, 40],
      [106, 45],
      [106, 78],
      [68, 100],
      [52, 91],
      [88, 70],
      [88, 50],
    ],
    COLORS.blue
  );
  drawPoly(
    [
      [22, 46],
      [56, 26],
      [72, 35],
      [36, 56],
      [36, 78],
      [60, 92],
      [74, 84],
      [88, 92],
      [60, 108],
      [22, 86],
    ],
    variant === 'dark-bg' ? COLORS.white : COLORS.navy
  );
}

export function buildClientUpdateReportPDFDocument(): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });

  doc.setProperties({
    title: 'Reporte de Actualizacion v3.9 y Guia Rapida - CDO LT - Control de proyectos',
    subject: 'Resumen de mejoras implementadas v3.9 y guia sencilla paso a paso',
    author: 'CDO LT - Control de proyectos',
    creator: 'CDO LT - Control de proyectos v3.9',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 40;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 54;

  const today = new Date().toLocaleDateString('es-MX', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const getFinalY = (fallback: number) =>
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? fallback;

  let y = 0;

  const drawTopBar = (label: string) => {
    doc.setFillColor(...COLORS.navy);
    doc.rect(0, 0, pageWidth, 44, 'F');
    doc.setFillColor(...COLORS.amberBright);
    doc.rect(0, 44, pageWidth, 2.5, 'F');

    drawBrandMark(doc, marginX, 10, 22, 'dark-bg');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.white);
    doc.text('CDO LT - CONTROL DE PROYECTOS', marginX + 29, 21.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...COLORS.amberBright);
    doc.text('REPORTE DE ACTUALIZACION · VERSION 3.6', marginX + 29, 32.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(226, 232, 240);
    doc.text(label.toUpperCase(), pageWidth - marginX, 26, { align: 'right' });

    y = 66;
  };

  const ensureSpace = (needed: number, headerLabel: string) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      drawTopBar(headerLabel);
    }
  };

  const drawFeatureBlock = (
    badge: string,
    title: string,
    whatChanged: string,
    steps: string[],
    accent: RGB,
    headerLabel: string
  ) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const introLines = doc.splitTextToSize(whatChanged, contentWidth - 28);
    doc.setFontSize(8.2);
    const stepLinesArr = steps.map((s) => doc.splitTextToSize(s, contentWidth - 46));
    const stepsHeight = stepLinesArr.reduce((sum, ls) => sum + ls.length * 11.6 + 5, 0);
    const boxH = 38 + introLines.length * 11.8 + 16 + stepsHeight + 10;

    ensureSpace(boxH + 12, headerLabel);

    doc.setFillColor(...COLORS.white);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.75);
    doc.roundedRect(marginX, y, contentWidth, boxH, 7, 7, 'FD');

    doc.setFillColor(...accent);
    doc.roundedRect(marginX, y, 5, boxH, 2.5, 2.5, 'F');

    doc.setFillColor(...accent);
    doc.roundedRect(marginX + 14, y + 10, 62, 16, 4, 4, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(...COLORS.white);
    doc.text(badge, marginX + 45, y + 20.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.3);
    doc.setTextColor(...COLORS.navy);
    doc.text(title, marginX + 84, y + 21.5);

    let cy = y + 38;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.slate700);
    doc.text(introLines, marginX + 15, cy);
    cy += introLines.length * 11.8 + 6;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...accent);
    doc.text('COMO USARLO EN PASOS SENCILLOS:', marginX + 15, cy);
    cy += 13;

    stepLinesArr.forEach((lines, idx) => {
      doc.setFillColor(...accent);
      doc.circle(marginX + 22, cy - 2.6, 6, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...COLORS.white);
      doc.text(String(idx + 1), marginX + 22, cy, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(...COLORS.slate900);
      doc.text(lines, marginX + 34, cy);
      cy += lines.length * 11.6 + 5;
    });

    y += boxH + 12;
  };

  // =========================================================================
  // PAGINA 1: ENCABEZADO EJECUTIVO + RESUMEN DE CAMBIOS v3.6
  // =========================================================================
  doc.setFillColor(...COLORS.navy);
  doc.rect(0, 0, pageWidth, 175, 'F');
  doc.setFillColor(...COLORS.navySoft);
  doc.lines(
    [
      [180, 0],
      [0, 175],
      [-230, 0],
    ],
    pageWidth - 180,
    0,
    [1, 1],
    'F',
    true
  );
  doc.setFillColor(...COLORS.amberBright);
  doc.rect(0, 175, pageWidth, 4.5, 'F');

  // Unencapsulated clean brand mark + wordmark on dark cover
  drawBrandMark(doc, marginX, 24, 38, 'dark-bg');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...COLORS.white);
  doc.text('CDO', marginX + 46, 44);
  doc.setTextColor(...COLORS.amberBright);
  doc.text('LT', marginX + 87, 44);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(226, 232, 240);
  doc.text('CONTROL DE PROYECTOS', marginX + 46, 56);

  doc.setFillColor(...COLORS.amberBright);
  doc.roundedRect(pageWidth - marginX - 150, 31, 150, 20, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.navyDeep);
  doc.text('ACTUALIZACION OFICIAL v3.9', pageWidth - marginX - 75, 44, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(...COLORS.white);
  doc.text('REPORTE DE MEJORAS v3.9 Y GUIA RAPIDA', marginX, 102);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.4);
  doc.setTextColor(226, 232, 240);
  const subtitleLines = doc.splitTextToSize(
    'Actualizacion integral v3.9: Resumen exclusivo para Admin con Cortes Periodicos de Honorarios, Disponible Fuera de Honorarios e Indirectos Reales, Clientes estrictamente independientes por Empresa, Perfiles Rapidos Editables, Tarjetas Universales, opcion Solo Notificar y modulo Supabase (Solo Admin).',
    contentWidth
  );
  doc.text(subtitleLines, marginX, 122);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.amberBright);
  doc.text(`Emitido el ${today}   |   CDO LT - Control de proyectos v3.9   |   Manual PDF Incluido`, marginX, 160);

  y = 196;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.3);
  doc.setTextColor(...COLORS.navy);
  doc.text('RESUMEN DE CAMBIOS IMPLEMENTADOS EN VERSION 3.9', marginX, y);
  y += 10;

  autoTable(doc, {
    startY: y,
    head: [['Area', 'Mejora Implementada en v3.9', 'Donde lo encuentras en la App']],
    body: [
      ['Resumen', 'Vista exclusiva para Admin + Cortes Mensuales/Periodicos de Honorarios', 'Modulo Resumen (oculto para contadora y demas perfiles).'],
      ['Honorarios', 'Indirectos Reales de Oficina vs. Honorarios y Disponible Fuera de Honorarios', 'Resumen y tarjeta de cada Proyecto (sin duplicar costos).'],
      ['Clientes', 'Clientes estrictamente independientes por Empresa (formularios y filtros)', 'Ingresos, Egresos, Proyectos, Prestamos y Catalogos > Clientes.'],
      ['Perfiles', 'Perfiles Rapidos 100% Editables (renombrar, crear, borrar o restaurar)', 'Mi Perfil > Gestion de Usuarios > "Editar perfiles rapidos".'],
      ['Supabase', 'Nuevo modulo Supabase (Solo Admin) con enlace, credenciales y guia Plan Pro', 'Menu lateral / pestana superior "Supabase" (Solo Admin).'],
      ['Tarjetas', 'Tarjetas de Credito Universales (multi-empresa) y filtro "Pagos con Tarjeta"', 'Prestamos y Tarjetas + barra de busqueda en Egresos.'],
      ['Permisos', 'Modo "Solo Notificar" (auto-autorizacion) y notificaciones aisladas por obra', 'Mi Perfil > Gestion de Usuarios y Centro de Notificaciones.'],
      ['Fiscal', 'Etiqueta fiscal limpia "0%" y saldo disponible visible en cada Prestamo', 'Ingresos, Egresos y tarjetas de Prestamos y Tarjetas.'],
      ['Manuales', 'Manual de Usuario PDF v3.9 y Reporte de Mejoras v3.9 actualizados', 'Menu "Manuales / PDF" arriba a la derecha.'],
    ],
    margin: { top: 64, left: marginX, right: marginX, bottom: 52 },
    styles: {
      fontSize: 8.0,
      cellPadding: 4.8,
      textColor: COLORS.slate900,
      lineColor: COLORS.border,
      lineWidth: 0.5,
    },
    headStyles: { fillColor: COLORS.navy, textColor: COLORS.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: COLORS.slate50 },
    columnStyles: {
      0: { cellWidth: 64, halign: 'center', fontStyle: 'bold', textColor: COLORS.amber },
      1: { cellWidth: 235, fontStyle: 'bold', textColor: COLORS.navy },
      2: { cellWidth: 'auto' },
    },
  });
  y = getFinalY(y + 220) + 16;

  // Bloque 1: Resumen Solo Admin + Cortes Periodicos de Honorarios
  drawFeatureBlock(
    'MEJORA 1',
    'Resumen Solo Admin + Cortes Periodicos de Honorarios',
    'El modulo Resumen es ahora exclusivo del rol Admin y permite realizar cortes mensuales o periodicos para no arrastrar honorarios ya tomados.',
    [
      'Visibilidad exclusiva: La contadora y perfiles administrativos ya no ven el modulo Resumen ni las utilidades globales.',
      'Indirectos Reales vs. Honorarios: Separa el gasto fijo real de oficina de los Retiros de Honorarios/Utilidad para ver tu utilidad neta real.',
      'Realizar Corte: En Resumen pulsa "Realizar Corte" (ej. cierre mensual o diciembre) para cerrar el periodo; en modo "Periodo Actual" solo se sumara lo nuevo por reconocer.',
      'Panorama Historico: Cambia en 1 clic a "Historico Global" cuando quieras consultar el acumulado total de todas las obras.',
    ],
    COLORS.navy,
    'Guia Rapida v3.9 · Cambios Clave'
  );

  // Bloque 2: Clientes estrictamente independientes por Empresa
  drawFeatureBlock(
    'MEJORA 2',
    'Clientes Estrictamente Independientes por Empresa',
    'Al elegir una Empresa en la barra superior, solo veras los clientes de esa Empresa tanto al capturar como al buscar movimientos.',
    [
      'Aislamiento total: Aplicado en Ingresos, Egresos (captura y barra de busqueda), Proyectos, Prestamos y Catalogos > Clientes.',
      'Limpieza automatica: Al cambiar de Empresa arriba, el cliente y proyecto seleccionados previamente se limpian solos para evitar mezclas.',
      'Clientes antiguos sin Empresa: Si alguno no tenia Empresa fija, cambia arriba a "Todas (Consolidado)", entra a Catalogos > Clientes y asignale su Empresa en 1 clic.',
    ],
    COLORS.emerald,
    'Guia Rapida v3.9 · Cambios Clave'
  );

  // Bloque 3: Perfiles Rapidos Editables en Mi Perfil (Solo Admin)
  drawFeatureBlock(
    'MEJORA 3',
    'Perfiles Rapidos Editables y Modo "Solo Notificar"',
    'Ahora el Admin puede renombrar, personalizar o crear nuevos botones de Perfiles Rapidos para dar de alta usuarios en segundos.',
    [
      'Como editarlos: Entra como Admin a "Mi Perfil > Gestion de Usuarios" y haz clic en "Editar perfiles rapidos" a la derecha de los botones.',
      'Personalizacion total: Cambia el nombre del boton, la etiqueta/puesto, el rol base, si es Solo Egresos, Solo Notificar y los modulos permitidos.',
      'Nuevos o Restaurar: Usa "+ Nuevo Perfil" para crear tus propias plantillas (ej. Residente de Obra) o "Restaurar" para volver a las 4 originales.',
    ],
    COLORS.amber,
    'Guia Rapida v3.9 · Cambios Clave'
  );

  // Bloque 4: Nuevo Modulo Supabase (Solo Admin) + Tarjetas Universales
  drawFeatureBlock(
    'MEJORA 4',
    'Modulo Supabase (Solo Admin) y Tarjetas de Credito Universales',
    'Tienes acceso directo a tu nube Supabase desde la app, junto con guias para actualizar tu correo y activar el Plan Pro cuando lo desees.',
    [
      'Acceso directo Supabase: Entra al nuevo modulo "Supabase" (solo visible para Admin) para abrir https://supabase.com/ y copiar tus credenciales iniciales en 1 clic.',
      'Guias integradas: Incluye pasos sencillos para iniciar sesion, cambiar el correo inicial por tu correo propio y pasar de plan gratuito a Plan Pro sin perder datos.',
      'Tarjetas Universales y Filtro Tarjeta: Activa "Tarjeta Universal" para usar una tarjeta en todas tus Empresas y filtrala directo en Egresos ("Pagos con Tarjeta de Credito").',
    ],
    COLORS.blue,
    'Guia Rapida v3.9 · Cambios Clave'
  );

  // =========================================================================
  // CIERRE: RUTINA RAPIDA v3.9
  // =========================================================================
  ensureSpace(155, 'Resumen Rapido para el Dia a Dia');

  doc.setFillColor(...COLORS.slate50);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.8);
  doc.roundedRect(marginX, y, contentWidth, 126, 7, 7, 'FD');

  doc.setFillColor(...COLORS.navy);
  doc.roundedRect(marginX, y, contentWidth, 26, 7, 7, 'F');
  doc.rect(marginX, y + 18, contentWidth, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.4);
  doc.setTextColor(...COLORS.amberBright);
  doc.text('TU RUTINA DIARIA v3.9 EN 5 PASOS SIMPLES', marginX + 14, y + 16.5);

  const quickTips = [
    '1. Usa Resumen (Solo Admin) para comparar Indirectos Reales vs. Honorarios y cierra cada mes con "Realizar Corte".',
    '2. Selecciona tu Empresa arriba para trabajar con Clientes, Proyectos y Cuentas 100% independientes.',
    '3. Personaliza tus botones de "Perfiles rapidos" desde Mi Perfil > Gestion de Usuarios > "Editar perfiles rapidos".',
    '4. Consulta el nuevo modulo "Supabase" (Solo Admin) cuando necesites entrar a tu nube, cambiar correo o activar Plan Pro.',
    '5. Descarga en cualquier momento este Reporte v3.9 y el Manual Completo v3.9 desde "Manuales / PDF" arriba a la derecha.',
  ];

  let ty = y + 42;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.1);
  doc.setTextColor(...COLORS.slate900);
  quickTips.forEach((tip) => {
    doc.text(tip, marginX + 14, ty);
    ty += 16.5;
  });

  // Pie de pagina en todas las paginas
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.7);
    doc.line(marginX, pageHeight - 34, pageWidth - marginX, pageHeight - 34);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...COLORS.navy);
    doc.text('CDO LT - CONTROL DE PROYECTOS · REPORTE DE ACTUALIZACION v3.9', marginX, pageHeight - 20);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.slate600);
    doc.text(`Pag. ${i} de ${totalPages}`, pageWidth - marginX, pageHeight - 20, {
      align: 'right',
    });
  }

  return doc;
}

export function exportClientUpdateReportPDF(): void {
  const doc = buildClientUpdateReportPDFDocument();
  doc.save('Reporte_Actualizacion_v3.9_CDO_LT.pdf');
}
