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
    title: 'Reporte de Actualizacion v3.6 y Guia Rapida - CDO LT - Control de proyectos',
    subject: 'Resumen de mejoras implementadas v3.6 y guia sencilla paso a paso',
    author: 'CDO LT - Control de proyectos',
    creator: 'CDO LT - Control de proyectos v3.6',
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
  doc.text('ACTUALIZACION OFICIAL v3.6', pageWidth - marginX - 75, 44, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(...COLORS.white);
  doc.text('REPORTE DE MEJORAS v3.6 Y GUIA RAPIDA', marginX, 102);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.4);
  doc.setTextColor(226, 232, 240);
  const subtitleLines = doc.splitTextToSize(
    'Actualizacion integral v3.6: Menu superior y encabezado de Proyectos sin empalmes, Resumen en Montos Reales, Honorarios Reconocibles vs. Gastos de Oficina, Importador Masivo desde Excel, Reportes PDF/Excel por pestana y por Contratista, Logotipo por Empresa, Perfiles Personalizados (Supervisor Solo Egresos) y Conceptos Rapidos por Empresa.',
    contentWidth
  );
  doc.text(subtitleLines, marginX, 122);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.amberBright);
  doc.text(`Emitido el ${today}   |   CDO LT - Control de proyectos v3.6   |   Manual PDF Incluido`, marginX, 160);

  y = 196;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.3);
  doc.setTextColor(...COLORS.navy);
  doc.text('RESUMEN DE CAMBIOS IMPLEMENTADOS EN VERSION 3.6', marginX, y);
  y += 10;

  autoTable(doc, {
    startY: y,
    head: [['Area', 'Mejora Implementada en v3.6', 'Donde lo encuentras en la App']],
    body: [
      ['Diseño', 'Menu superior compacto (sin empalmes) y nombre de Proyecto arriba de los botones', 'Barra superior ("Manuales / PDF") y encabezado de cada Proyecto.'],
      ['Resumen', 'Resumen siempre en Montos Reales (sin frases c/IVA) + Honorarios vs. Gastos de Oficina', 'Modulo Resumen > seccion "Honorarios Reconocibles vs. Gastos de Oficina".'],
      ['Obra', 'Rubro renombrado a "Indirectos de Obra" + Pronostico y Retiro de Honorarios por obra', 'Proyectos > Presupuesto y Adicionales (separado de Operacion General).'],
      ['Importacion', 'Importador masivo desde Excel con Plantilla Oficial descargable de 5 hojas', 'Proyectos > abrir un proyecto > boton verde "Importar Excel".'],
      ['Reportes', 'Reportes Excel/PDF especificos por pestana + Estado de Cuenta individual por Contratista', 'Proyectos > cada pestana y cada fila de Contratistas / Proveedores.'],
      ['Imagen', 'Logotipo propio por Empresa para membretar automaticamente sus reportes PDF', 'Catalogos > Empresas > subir logotipo (PNG/JPG).'],
      ['Perfiles', 'Perfiles personalizados (ej. Supervisor de Obra Solo Egresos + Proyectos Asignados)', 'Mi Perfil > Gestion de Usuarios (Solo Admin).'],
      ['Conceptos', 'Quitar conceptos rapidos con "x" en 1 clic y asignarlos por Empresa o Universales', 'Ingresos, Egresos (botones rapidos) y Catalogos > Conceptos.'],
      ['Manuales', 'Manuales 100% genericos (sin nombres particulares) y boton Instalar opcional', 'Menu "Manuales / PDF" arriba a la derecha.'],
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

  // Bloque 1: Honorarios Reconocibles vs Oficina + Montos Reales
  drawFeatureBlock(
    'MEJORA 1',
    'Resumen en Montos Reales + Honorarios Reconocibles vs. Oficina',
    'El Resumen muestra siempre Montos Reales sin etiquetas de IVA, e incorpora el analisis automatico de Honorarios Reconocibles de Obra frente a tus Gastos de Oficina.',
    [
      'Abre cualquier Proyecto > "Presupuesto y Adicionales" y captura tu "Pronostico de Honorarios / Utilidad" (monto total proyectado de la obra).',
      'Conforme registras egresos autorizados en ese proyecto, el sistema calcula automaticamente el avance real (Erogado / Presupuesto de Costo) y te indica exactamente cuanto honorario ya puedes reconocer.',
      'Cuando retires honorarios de la obra hacia tu oficina, pulsa "+ Retirar" en la tarjeta del proyecto para llevar el control exacto de cuanto falta por retirar.',
      'En el modulo "Resumen", el bloque "Honorarios Reconocibles vs. Gastos de Oficina" suma el honorario reconocible de todos tus proyectos y lo compara contra tus Gastos Generales de Oficina (Sin obra).',
    ],
    COLORS.navy,
    'Guia Rapida v3.6 · Cambios Clave'
  );

  // Bloque 2: Importacion Masiva desde Excel + Reportes Especificos
  drawFeatureBlock(
    'MEJORA 2',
    'Importador Masivo desde Excel y Reportes Especificos por Seccion',
    'Ya no necesitas capturar uno por uno proyectos que traes en Excel, y ahora puedes descargar solo la seccion o el contratista que necesites en lugar de todo el expediente.',
    [
      'Para subir un proyecto desde Excel: abre el Proyecto y haz clic en el boton verde "Importar Excel".',
      'Descarga la "Plantilla Oficial (.xlsx)", llena las pestanas que ocupes (Presupuesto_Rubros, Ingresos, Egresos, Contratistas_Proveedores) y sube el archivo para previsualizar e importar todo en un clic.',
      'Para reportes especificos: entra a cualquier pestana del Proyecto (Presupuesto, Ingresos, Egresos, Contratistas o Prestamos) y usa los botones Excel/PDF propios de esa pestana.',
      'Para un solo Contratista o Proveedor: en la tabla de "Contratistas, Proveedores y Saldos", usa los botones Excel/PDF en la fila de ese contratista para bajar unicamente su estado de cuenta.',
    ],
    COLORS.emerald,
    'Guia Rapida v3.6 · Cambios Clave'
  );

  // Bloque 3: Perfiles Personalizados (Supervisor Solo Egresos) y Proyectos Asignados
  drawFeatureBlock(
    'MEJORA 3',
    'Perfiles Personalizados (Supervisor Solo Egresos) y Claves',
    'Ahora puedes crear perfiles a la medida como "Supervisor de Obra" con acceso limitado exclusivamente a los egresos de las obras que le asignes, ocultando cobros del cliente y utilidades.',
    [
      'Entra como Admin a "Mi Perfil > Gestion de Usuarios" y haz clic en el boton rapido "Supervisor de Obra (Solo Egresos)".',
      'Escribe nombre, usuario y contrasena, y marca en "4. Proyectos Asignados" las obras exactas que podra ver ese supervisor.',
      'Ese colaborador solo vera Presupuesto de Costo, Egresos y Contratistas de sus obras asignadas; nunca vera Ingresos, Cobros del Cliente, Honorarios, Utilidad ni Gastos de Oficina.',
      'Para restablecer la clave de cualquier usuario (por ejemplo la cuenta de Contabilidad), haz clic en Editar (lapiz) en la tabla, escribe una Nueva Clave y guarda.',
    ],
    COLORS.amber,
    'Guia Rapida v3.6 · Cambios Clave'
  );

  // Bloque 4: Logotipo por Empresa + Conceptos Rapidos + Menu Limpio
  drawFeatureBlock(
    'MEJORA 4',
    'Logotipo por Empresa en PDFs, Conceptos Rapidos y Menu Limpio',
    'Cada Empresa puede llevar su propio logotipo en reportes PDF, los conceptos rapidos se quitan con un clic o se separan por Empresa, y el menu superior quedo libre de empalmes.',
    [
      'Logotipo por Empresa: Entra a "Catalogos > Empresas", edita tu Empresa y sube su logotipo (PNG o JPG). Cada PDF que generes para esa Empresa saldra membretado automaticamente.',
      'Quitar o separar Conceptos Rapidos: En Ingresos o Egresos haz clic en la "x" de cualquier boton rapido para quitarlo, o al pulsar "+ Concepto" elige si sera "Solo esta Empresa" o "Universal".',
      'Menu superior e instalacion opcional: Manual PDF, Reporte v3.6 PDF, Ficha Ejecutiva y el boton opcional "Instalar App" ahora viven ordenados dentro del boton "Manuales / PDF" arriba a la derecha.',
    ],
    COLORS.blue,
    'Guia Rapida v3.6 · Cambios Clave'
  );

  // =========================================================================
  // CIERRE: RUTINA RAPIDA v3.6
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
  doc.text('TU RUTINA DIARIA v3.6 EN 5 PASOS SIMPLES', marginX + 14, y + 16.5);

  const quickTips = [
    '1. Sube el logotipo de cada Empresa en Catalogos > Empresas para que sus reportes PDF salgan con su marca.',
    '2. Carga proyectos ya iniciados en minutos usando "Importar Excel" dentro del Proyecto con la plantilla oficial.',
    '3. Define el Pronostico de Honorarios en cada obra y revisa en Resumen tu cobertura frente a Gastos de Oficina.',
    '4. Crea perfiles de Supervisor de Obra (Solo Egresos + Proyectos Asignados) desde Mi Perfil > Gestion de Usuarios.',
    '5. Descarga reportes PDF/Excel exactos por pestana o por Contratista/Proveedor y limpia tus Conceptos Rapidos con "x".',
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
    doc.text('CDO LT - CONTROL DE PROYECTOS · REPORTE DE ACTUALIZACION v3.6', marginX, pageHeight - 20);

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
  doc.save('Reporte_Actualizacion_v3.6_CDO_LT.pdf');
}
