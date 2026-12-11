import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

type RGB = [number, number, number];

const COLORS = {
  navy: [11, 37, 69] as RGB,
  navyDeep: [7, 25, 48] as RGB,
  navySoft: [22, 56, 99] as RGB,
  amber: [217, 119, 6] as RGB,
  amberBright: [245, 158, 11] as RGB,
  amberLight: [255, 251, 235] as RGB,
  blue: [37, 99, 235] as RGB,
  blueLight: [239, 246, 255] as RGB,
  emerald: [5, 150, 105] as RGB,
  emeraldLight: [236, 253, 245] as RGB,
  slate900: [15, 23, 42] as RGB,
  slate700: [51, 65, 85] as RGB,
  slate600: [71, 85, 105] as RGB,
  slate400: [148, 163, 184] as RGB,
  slate100: [241, 245, 249] as RGB,
  slate50: [248, 250, 252] as RGB,
  border: [226, 232, 240] as RGB,
  white: [255, 255, 255] as RGB,
};

/**
 * Dibuja el logotipo vectorial oficial de PROYECTOS CONSTRUCCIONES
 * directamente en PDF (nitidez vectorial en cualquier zoom o impresion).
 */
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

  // Columna estructural principal
  drawPoly(
    [
      [22, 102],
      [48, 18],
      [68, 18],
      [42, 102],
    ],
    variant === 'dark-bg' ? COLORS.white : COLORS.slate900
  );

  // Brazo superior de grua (ambar construccion)
  drawPoly(
    [
      [48, 18],
      [104, 18],
      [94, 36],
      [56, 36],
    ],
    variant === 'dark-bg' ? COLORS.amberBright : COLORS.amber
  );

  // Viga estructural media (azul acero)
  drawPoly(
    [
      [51, 48],
      [104, 48],
      [94, 66],
      [58, 66],
    ],
    COLORS.blue
  );

  // Base de cimentacion
  drawPoly(
    [
      [40, 78],
      [106, 78],
      [96, 96],
      [33, 96],
    ],
    variant === 'dark-bg' ? COLORS.slate400 : COLORS.slate700
  );

  // Pivote y cable tensor discontinuo
  const accent = variant === 'dark-bg' ? COLORS.amberBright : COLORS.amber;
  doc.setFillColor(...accent);
  doc.circle(x + 106 * s, y + 18 * s, 6 * s, 'F');

  doc.setDrawColor(...accent);
  doc.setLineWidth(Math.max(0.8, 3 * s));
  const dashes: [number, number][] = [
    [24, 29],
    [32, 37],
    [40, 45],
    [47, 50],
  ];
  dashes.forEach(([y1, y2]) => {
    doc.line(x + 106 * s, y + y1 * s, x + 106 * s, y + y2 * s);
  });
}

function drawBrandLockup(
  doc: jsPDF,
  x: number,
  y: number,
  iconSize: number,
  variant: 'light-bg' | 'dark-bg' = 'light-bg'
) {
  drawBrandMark(doc, x, y, iconSize, variant);
  const textX = x + iconSize + iconSize * 0.26;
  const titleSize = Math.max(9.5, iconSize * 0.42);
  const subSize = Math.max(6.2, iconSize * 0.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(titleSize);
  doc.setTextColor(...(variant === 'dark-bg' ? COLORS.white : COLORS.slate900));
  doc.text('PROYECTOS', textX, y + iconSize * 0.47);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(subSize);
  doc.setTextColor(...(variant === 'dark-bg' ? COLORS.amberBright : COLORS.amber));
  doc.text('CONSTRUCCIONES', textX, y + iconSize * 0.77);
}

export function buildUserManualPDFDocument(): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });

  // Metadatos corporativos del documento PDF
  doc.setProperties({
    title: 'Manual de Usuario y Especificaciones del Sistema - Proyectos Construcciones',
    subject: 'Plataforma CDO - Control Financiero Inmobiliario y Gestion de Obra',
    author: 'Proyectos Construcciones',
    creator: 'Plataforma CDO - Control Financiero y de Obra',
    keywords: 'Manual de Usuario, Especificaciones, CDO, Control Financiero, Proyectos Construcciones',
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

  // Registro de etiqueta de seccion por numero de pagina para encabezado consistente
  const pageHeaders = new Map<number, string>();

  const drawPageHeader = (sectionLabel: string) => {
    const pageNum = doc.getCurrentPageInfo().pageNumber;
    pageHeaders.set(pageNum, sectionLabel);

    doc.setFillColor(...COLORS.navy);
    doc.rect(0, 0, pageWidth, 46, 'F');
    doc.setFillColor(...COLORS.amberBright);
    doc.rect(0, 46, pageWidth, 2.5, 'F');

    drawBrandMark(doc, marginX, 11, 24, 'dark-bg');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.white);
    doc.text('PROYECTOS CONSTRUCCIONES', marginX + 31, 22.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(251, 191, 36);
    doc.text('PLATAFORMA CDO · CONTROL FINANCIERO Y DE OBRA', marginX + 31, 33.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(226, 232, 240);
    doc.text(sectionLabel.toUpperCase(), pageWidth - marginX, 27, { align: 'right' });

    y = 68;
  };

  const ensureSpace = (needed: number, sectionLabel: string) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      drawPageHeader(sectionLabel);
    }
  };

  const drawSectionTitle = (num: string, title: string, subtitle: string, sectionLabel: string) => {
    ensureSpace(56, sectionLabel);

    doc.setFillColor(...COLORS.navy);
    doc.roundedRect(marginX, y, 30, 26, 5, 5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(251, 191, 36);
    doc.text(num, marginX + 15, y + 17, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(...COLORS.navy);
    doc.text(title, marginX + 40, y + 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(...COLORS.slate600);
    doc.text(subtitle, marginX + 40, y + 24.5);

    doc.setDrawColor(...COLORS.amberBright);
    doc.setLineWidth(1.6);
    doc.line(marginX, y + 33, marginX + 90, y + 33);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.7);
    doc.line(marginX + 90, y + 33, pageWidth - marginX, y + 33);

    y += 45;
  };

  const drawParagraph = (text: string, sectionLabel: string, spaceAfter = 10) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.1);
    doc.setTextColor(...COLORS.slate700);
    const lines = doc.splitTextToSize(text, contentWidth);
    ensureSpace(lines.length * 13 + spaceAfter, sectionLabel);
    doc.text(lines, marginX, y);
    y += lines.length * 13 + spaceAfter;
  };

  const drawCallout = (
    title: string,
    body: string,
    sectionLabel: string,
    tone: 'navy' | 'warning' | 'emerald' = 'navy'
  ) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const lines = doc.splitTextToSize(body, contentWidth - 28);
    const boxH = 26 + lines.length * 12.2 + 10;
    ensureSpace(boxH + 10, sectionLabel);

    const palette = {
      navy: { bg: COLORS.slate50, border: COLORS.border, stripe: COLORS.navy, title: COLORS.navy },
      warning: { bg: COLORS.amberLight, border: [252, 211, 77] as RGB, stripe: COLORS.amber, title: [146, 64, 14] as RGB },
      emerald: { bg: COLORS.emeraldLight, border: [167, 243, 208] as RGB, stripe: COLORS.emerald, title: [6, 95, 70] as RGB },
    }[tone];

    doc.setFillColor(...palette.bg);
    doc.setDrawColor(...palette.border);
    doc.setLineWidth(0.75);
    doc.roundedRect(marginX, y, contentWidth, boxH, 6, 6, 'FD');

    doc.setFillColor(...palette.stripe);
    doc.roundedRect(marginX, y, 4.5, boxH, 2, 2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.1);
    doc.setTextColor(...palette.title);
    doc.text(title, marginX + 14, y + 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.slate700);
    doc.text(lines, marginX + 14, y + 30);

    y += boxH + 12;
  };

  const drawTwoColCards = (
    cards: { tag: string; title: string; body: string; accent: RGB }[],
    sectionLabel: string
  ) => {
    const gap = 12;
    const cardW = (contentWidth - gap) / 2;

    for (let i = 0; i < cards.length; i += 2) {
      const pair = cards.slice(i, i + 2);
      const heights = pair.map((c) => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        const lines = doc.splitTextToSize(c.body, cardW - 22);
        return 36 + lines.length * 11.6 + 10;
      });
      const rowH = Math.max(...heights, 68);
      ensureSpace(rowH + 10, sectionLabel);

      pair.forEach((card, idx) => {
        const cx = marginX + idx * (cardW + gap);
        doc.setFillColor(...COLORS.white);
        doc.setDrawColor(...COLORS.border);
        doc.setLineWidth(0.7);
        doc.roundedRect(cx, y, cardW, rowH, 6, 6, 'FD');

        doc.setFillColor(...card.accent);
        doc.rect(cx + 0.5, y + 0.5, cardW - 1, 3.2, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.1);
        doc.setTextColor(...card.accent);
        doc.text(card.tag.toUpperCase(), cx + 11, y + 16);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(...COLORS.navy);
        doc.text(card.title, cx + 11, y + 29);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(...COLORS.slate600);
        const lines = doc.splitTextToSize(card.body, cardW - 22);
        doc.text(lines, cx + 11, y + 42);
      });

      y += rowH + 10;
    }
  };

  const drawModuleCard = (
    code: string,
    title: string,
    summary: string,
    bullets: string[],
    accent: RGB,
    sectionLabel: string
  ) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    const sumLines = doc.splitTextToSize(summary, contentWidth - 26);
    doc.setFontSize(8.2);
    const bulletLinesArr = bullets.map((b) => doc.splitTextToSize(b, contentWidth - 40));
    const bulletsH = bulletLinesArr.reduce((acc, ls) => acc + ls.length * 11.5 + 4, 0);
    const boxH = 32 + sumLines.length * 11.8 + 7 + bulletsH + 8;

    ensureSpace(boxH + 10, sectionLabel);

    doc.setFillColor(...COLORS.white);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.7);
    doc.roundedRect(marginX, y, contentWidth, boxH, 6, 6, 'FD');

    doc.setFillColor(...accent);
    doc.roundedRect(marginX, y, 4.5, boxH, 2, 2, 'F');

    doc.setFillColor(...accent);
    doc.roundedRect(marginX + 12, y + 9, 24, 15, 3, 3, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...COLORS.white);
    doc.text(code, marginX + 24, y + 19.2, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.navy);
    doc.text(title, marginX + 43, y + 19.5);

    let cy = y + 34;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(...COLORS.slate600);
    doc.text(sumLines, marginX + 14, cy);
    cy += sumLines.length * 11.8 + 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...COLORS.slate900);
    bulletLinesArr.forEach((lines) => {
      doc.setFillColor(...accent);
      doc.circle(marginX + 19, cy - 2.8, 2, 'F');
      doc.text(lines, marginX + 27, cy);
      cy += lines.length * 11.5 + 4;
    });

    y += boxH + 10;
  };

  // =========================================================================
  // PAGINA 1 · PORTADA EJECUTIVA CORPORATIVA
  // =========================================================================
  doc.setFillColor(...COLORS.navy);
  doc.rect(0, 0, pageWidth, 345, 'F');

  doc.setFillColor(...COLORS.navySoft);
  doc.lines(
    [
      [195, 0],
      [0, 345],
      [-265, 0],
    ],
    pageWidth - 195,
    0,
    [1, 1],
    'F',
    true
  );
  doc.setFillColor(...COLORS.amberBright);
  doc.rect(0, 345, pageWidth, 5, 'F');
  doc.setFillColor(...COLORS.blue);
  doc.rect(pageWidth - 180, 345, 180, 5, 'F');

  // Tarjeta blanca elevada con logotipo vectorial oficial
  doc.setFillColor(...COLORS.white);
  doc.roundedRect(marginX, 34, 245, 62, 8, 8, 'F');
  drawBrandLockup(doc, marginX + 14, 43, 44, 'light-bg');

  // Etiqueta superior derecha
  doc.setFillColor(245, 158, 11);
  doc.roundedRect(pageWidth - marginX - 168, 44, 168, 21, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...COLORS.navyDeep);
  doc.text('DOCUMENTO OFICIAL DEL CLIENTE', pageWidth - marginX - 84, 57.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text('Plataforma CDO · Edición Corporativa', pageWidth - marginX, 80, { align: 'right' });

  // Titulos principales
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(29);
  doc.setTextColor(...COLORS.white);
  doc.text('MANUAL DE USUARIO', marginX, 146);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(251, 191, 36);
  doc.text('Y ESPECIFICACIONES DEL SISTEMA', marginX, 170);

  doc.setDrawColor(251, 191, 36);
  doc.setLineWidth(2);
  doc.line(marginX, 184, marginX + 76, 184);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.2);
  doc.setTextColor(226, 232, 240);
  const coverDesc = doc.splitTextToSize(
    'Documentación técnica y guía operativa completa de la plataforma integral de Control Financiero Inmobiliario, Gestión de Obras por Proyecto, Tesorería Multibancos por Unidad de Negocio, Cruces y Préstamos entre Unidades, y Flujo de Autorizaciones en Tiempo Real.',
    contentWidth - 10
  );
  doc.text(coverDesc, marginX, 206);

  // Banda de metadatos (4 columnas)
  const metaY = 276;
  doc.setFillColor(...COLORS.navyDeep);
  doc.roundedRect(marginX, metaY, contentWidth, 50, 6, 6, 'F');

  const metaCols = [
    { label: 'ORGANIZACIÓN', value: 'Proyectos Construcciones' },
    { label: 'PLATAFORMA', value: 'Sistema CDO Web & PWA' },
    { label: 'VERSIÓN VIGENTE', value: 'v3.4 · Producción Cloud' },
    { label: 'FECHA DE EMISIÓN', value: today },
  ];
  const metaW = contentWidth / 4;
  metaCols.forEach((m, idx) => {
    const mx = marginX + idx * metaW + 12;
    if (idx > 0) {
      doc.setDrawColor(30, 58, 95);
      doc.setLineWidth(0.7);
      doc.line(marginX + idx * metaW, metaY + 10, marginX + idx * metaW, metaY + 40);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(251, 191, 36);
    doc.text(m.label, mx, metaY + 19);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(...COLORS.white);
    doc.text(m.value, mx, metaY + 35);
  });

  // Indice Ejecutivo
  y = 374;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...COLORS.navy);
  doc.text('CONTENIDO DEL MANUAL Y ESPECIFICACIONES', marginX, y);
  doc.setDrawColor(...COLORS.amberBright);
  doc.setLineWidth(1.4);
  doc.line(marginX, y + 6, marginX + 64, y + 6);
  y += 20;

  const tocItems = [
    { num: '01', title: 'Especificaciones del Sistema', desc: 'Arquitectura cloud, motor fiscal (s/IVA, c/IVA, 0%), seguridad, PWA y exportaciones.' },
    { num: '02', title: 'Acceso, Sesión y Sincronización', desc: 'Inicio de sesión seguro, persistencia al recargar (F5), interfaz y sincronización en vivo.' },
    { num: '03', title: 'Roles y Flujo de Autorización', desc: 'Permisos exactos de Admin vs Administración y candados de control interno.' },
    { num: '04', title: 'Arranque desde Cero', desc: 'Borrado permanente de datos de muestra y secuencia correcta de captura real.' },
    { num: '05', title: 'Guía de los 9 Módulos', desc: 'Resumen, Proyectos (Presupuesto/Adicionales), Contratistas, Ingresos, Egresos, Bancos y Préstamos.' },
    { num: '06', title: 'Folios Mensuales, Presupuestos y WhatsApp', desc: 'Folio alfanumérico para cruce bancario, alertas por rubro, adicionales/deductivas y WhatsApp OCR.' },
    { num: '07', title: 'Acciones Estándar e Historial', desc: 'Ver, Editar, Desactivar vs Borrar, protección de catálogos y reportes Excel/PDF.' },
    { num: '08', title: 'Rutina Diaria y FAQ', desc: 'Checklists diarios recomendados para Administración y Dirección + preguntas frecuentes.' },
  ];

  const tocGap = 10;
  const tocColW = (contentWidth - tocGap) / 2;
  tocItems.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const isLastOdd = idx === tocItems.length - 1 && tocItems.length % 2 === 1;
    const cardW = isLastOdd ? contentWidth : tocColW;
    const cx = marginX + (isLastOdd ? 0 : col * (tocColW + tocGap));
    const cy = y + row * 56;

    doc.setFillColor(...COLORS.slate50);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.6);
    doc.roundedRect(cx, cy, cardW, 48, 5, 5, 'FD');

    doc.setFillColor(...COLORS.navy);
    doc.roundedRect(cx + 8, cy + 10, 24, 24, 4, 4, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(251, 191, 36);
    doc.text(item.num, cx + 20, cy + 25.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.navy);
    doc.text(item.title, cx + 40, cy + 18.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...COLORS.slate600);
    const dLines = doc.splitTextToSize(item.desc, cardW - 48);
    doc.text(dLines, cx + 40, cy + 30);
  });

  // Banda inferior de 4 pilares clave
  const pillarY = 640;
  const pillars = [
    { title: 'Multi-Unidad', desc: 'Control independiente y consolidado', accent: COLORS.navy },
    { title: 'Nube en Tiempo Real', desc: 'Respaldo continuo y sincronizado', accent: COLORS.blue },
    { title: 'Control por Roles', desc: 'Autorización previa de egresos', accent: COLORS.amber },
    { title: 'Web & App Móvil', desc: 'Instalable en PC, Android e iOS', accent: COLORS.emerald },
  ];
  const pGap = 8;
  const pW = (contentWidth - pGap * 3) / 4;
  pillars.forEach((p, idx) => {
    const px = marginX + idx * (pW + pGap);
    doc.setFillColor(...COLORS.white);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.7);
    doc.roundedRect(px, pillarY, pW, 50, 5, 5, 'FD');
    doc.setFillColor(...p.accent);
    doc.rect(px + 0.5, pillarY + 0.5, pW - 1, 3, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...COLORS.navy);
    doc.text(p.title, px + pW / 2, pillarY + 21, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...COLORS.slate600);
    const pLines = doc.splitTextToSize(p.desc, pW - 12);
    doc.text(pLines, px + pW / 2, pillarY + 33, { align: 'center' });
  });

  // Pie institucional de portada
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.7);
  doc.line(marginX, pageHeight - 46, pageWidth - marginX, pageHeight - 46);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.navy);
  doc.text('PROYECTOS CONSTRUCCIONES · MANUAL OFICIAL DEL SISTEMA CDO', marginX, pageHeight - 28);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...COLORS.slate400);
  doc.text('Uso Interno y Ejecutivo · Confidencial', pageWidth - marginX, pageHeight - 28, {
    align: 'right',
  });

  // =========================================================================
  // PAGINA 2 · SECCION 01: ESPECIFICACIONES TECNICAS Y ARQUITECTURA
  // =========================================================================
  const sec1 = '01. Especificaciones del Sistema';
  doc.addPage();
  drawPageHeader(sec1);
  drawSectionTitle(
    '01',
    'Especificaciones Técnicas y Arquitectura del Sistema',
    'Alcance funcional, infraestructura en la nube, seguridad y estándares de operación',
    sec1
  );

  drawParagraph(
    'La Plataforma CDO de Proyectos Construcciones es un sistema web empresarial multiempresa diseñado para centralizar la operación financiera, bancaria y administrativa de grupos constructores e inmobiliarios. Elimina hojas de cálculo dispersas, garantiza trazabilidad por proyecto y permite conocer la liquidez y utilidad real en cualquier momento desde computadora, tablet o teléfono móvil.',
    sec1
  );

  drawTwoColCards(
    [
      {
        tag: 'Arquitectura Cloud',
        title: 'Base de Datos Relacional en Vivo',
        body: 'Toda la información (catálogos, ingresos, egresos, cuentas bancarias, préstamos, notificaciones y usuarios) reside en base de datos PostgreSQL en la nube con sincronización automática multiusuario en tiempo real.',
        accent: COLORS.navy,
      },
      {
        tag: 'Precisión Financiera',
        title: 'Cálculo Fiscal Exacto al Centavo',
        body: 'Motor de cálculo automático de Subtotal s/IVA, IVA (16%) y Total c/IVA en ambas direcciones (captura con IVA o sin IVA), asegurando cuadratura matemática exacta entre Resumen, Bancos, Egresos y Proyectos.',
        accent: COLORS.emerald,
      },
      {
        tag: 'Control Interno',
        title: 'Seguridad por Roles y Auditoría',
        body: 'Separación estricta entre captura operativa (Administración) y autorización financiera (Admin). Contraseñas cifradas con algoritmo SHA-256, registro de solicitante/revisor y bloqueo de movimientos aprobados.',
        accent: COLORS.amber,
      },
      {
        tag: 'Movilidad Total',
        title: 'Aplicación Web Instalable (PWA)',
        body: 'Compatible con Windows, macOS, Android e iOS sin pasar por tiendas de aplicaciones. Diseño responsivo con barra lateral de escritorio y navegación táctil inferior para consulta y autorización en campo.',
        accent: COLORS.blue,
      },
    ],
    sec1
  );

  autoTable(doc, {
    startY: y,
    head: [['Componente / Rubro', 'Especificación Oficial Implementada']],
    body: [
      ['Tipo de Plataforma', 'Aplicación Web Empresarial Progresiva (PWA) multiplataforma, 100% responsiva (PC, tablet y móvil).'],
      ['Estructura Organizacional', 'Soporte ilimitado para Unidades de Negocio (ej. Exar, Zapino), Clientes, Proyectos/Obras, Contratistas, Cuentas Bancarias/Efectivo y Conceptos.'],
      ['Motor de Persistencia', 'Base de datos PostgreSQL en la nube (Supabase) con 15 tablas normalizadas y vistas analíticas de saldos en tiempo real.'],
      ['Sincronización Multiusuario', 'Suscripción en vivo (Realtime), actualización automática al retomar pestaña, respaldo periódico cada 20 s y botón manual "Sincronizar".'],
      ['Seguridad de Acceso', 'Autenticación por usuario/contraseña con cifrado criptográfico SHA-256, sesión persistente al recargar (F5) y gestión de usuarios por Admin.'],
      ['Flujo de Autorizaciones', 'Notificaciones automáticas en doble vía para egresos, préstamos, créditos bancarios y abonos solicitados por Administración.'],
      ['Control de Obra y Presupuestos', 'Presupuesto por Rubro con alertas preventivas, Adicionales (+) y Deductivas (-) de Proyecto y Contratos con Retención editable por pago (Real vs. Teórica).'],
      ['Folios Bancarios y WhatsApp', 'Folio de Seguimiento Mensual (I/E+AAMM-NNN) con copiado en 1 clic para SPEI, Folio de Factura/Nota, WhatsApp OCR y comprobantes digitales.'],
      ['Exportaciones y Reportes', 'Generación nativa de reportes en Microsoft Excel (.xlsx) y documentos ejecutivos PDF (.pdf), incluyendo Dossier por Proyecto y Estado de Cuenta Multi-Obra.'],
      ['Navegadores Compatibles', 'Google Chrome, Microsoft Edge, Apple Safari (iOS/macOS) y Mozilla Firefox en sus versiones actuales.'],
    ],
    margin: { top: 68, left: marginX, right: marginX, bottom: 52 },
    styles: { fontSize: 8, cellPadding: 5.2, textColor: COLORS.slate900, lineColor: COLORS.border, lineWidth: 0.5 },
    headStyles: { fillColor: COLORS.navy, textColor: COLORS.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: COLORS.slate50 },
    columnStyles: {
      0: { cellWidth: 152, fontStyle: 'bold', textColor: COLORS.navy },
      1: { cellWidth: 'auto' },
    },
  });

  // =========================================================================
  // PAGINA 3 · SECCION 02: ACCESO, SESION, INTERFAZ Y SINCRONIZACION
  // =========================================================================
  const sec2 = '02. Acceso, Sesión y Sincronización';
  doc.addPage();
  drawPageHeader(sec2);
  drawSectionTitle(
    '02',
    'Acceso al Sistema, Sesión y Sincronización en Vivo',
    'Cómo ingresar, recorrer la barra de herramientas, instalar la app y trabajar en equipo',
    sec2
  );

  drawParagraph(
    'Cada colaborador cuenta con credenciales personales creadas por el Administrador. El sistema conserva automáticamente tu punto de trabajo al actualizar el navegador y sincroniza todos los cambios en la nube para que Dirección y Administración visualicen siempre los mismos saldos al instante.',
    sec2
  );

  drawTwoColCards(
    [
      {
        tag: 'Acceso Seguro',
        title: 'Inicio de Sesión Personal',
        body: 'Ingresa tu usuario y contraseña en la pantalla de bienvenida. Puedes editar tus datos personales y actualizar tu clave de acceso en cualquier momento desde "Mi Perfil".',
        accent: COLORS.navy,
      },
      {
        tag: 'Continuidad',
        title: 'Sesión Persistente (F5)',
        body: 'Al recargar la página o volver a abrir el navegador en el mismo equipo, la plataforma recuerda tu sesión, la pestaña activa, la Unidad de Negocio filtrada y el proyecto abierto.',
        accent: COLORS.blue,
      },
      {
        tag: 'Tiempo Real',
        title: 'Sincronización Automática y Manual',
        body: 'Los registros creados por otro usuario aparecen automáticamente sin cerrar sesión. Además, cuentas con el botón "Sincronizar" en la barra superior para consultar la nube al instante.',
        accent: COLORS.emerald,
      },
      {
        tag: 'Respaldo y Alertas',
        title: 'Verificación de Conexión',
        body: 'Si ocurre un corte temporal de internet al guardar un registro, aparece un aviso rojo visible en la parte superior con el botón "Reintentar / Sincronizar" para proteger tu captura.',
        accent: COLORS.amber,
      },
    ],
    sec2
  );

  drawCallout(
    'Cómo instalar la App en tu Celular o Computadora (PWA)',
    'En computadora (Chrome/Edge) o Android, haz clic en el botón de instalación ubicado en la barra superior derecha del sistema para agregar el ícono de Proyectos Construcciones a tu escritorio o pantalla de inicio. En iPhone o iPad (Safari), pulsa el botón Compartir y selecciona "Agregar a pantalla de inicio".',
    sec2,
    'emerald'
  );

  // Tabla guia rapida de la barra superior
  autoTable(doc, {
    startY: y,
    head: [['Elemento de la Barra Superior', 'Función Principal en la Operación Diaria']],
    body: [
      ['Selector de Unidad de Negocio', 'Filtra todos los módulos por una sola Unidad de Negocio (ej. Exar o Zapino) o muestra el "Consolidado Grupo" con todas las Unidades activas.'],
      ['Campana de Notificaciones', 'Indica con un contador rojo cuántas solicitudes pendientes o respuestas nuevas tienes por revisar.'],
      ['Perfil y Etiqueta de Rol', 'Muestra tu nombre y rol activo (Admin o Administración); al hacer clic abre directamente "Mi Perfil".'],
      ['Botón "Sincronizar"', 'Consulta de inmediato los registros más recientes en la nube sin necesidad de recargar la página.'],
      ['Botón "Manual PDF" / "PDF Cliente"', 'Descarga este Manual de Usuario y Especificaciones en PDF o abre la ficha ejecutiva imprimible.'],
      ['Botón "Cerrar sesión"', 'Cierra tu sesión de manera segura al terminar de trabajar en una computadora o dispositivo compartido.'],
    ],
    margin: { top: 68, left: marginX, right: marginX, bottom: 52 },
    styles: { fontSize: 8.1, cellPadding: 5.5, textColor: COLORS.slate900, lineColor: COLORS.border, lineWidth: 0.5 },
    headStyles: { fillColor: COLORS.navy, textColor: COLORS.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: COLORS.slate50 },
    columnStyles: {
      0: { cellWidth: 168, fontStyle: 'bold', textColor: COLORS.navy },
      1: { cellWidth: 'auto' },
    },
  });

  // =========================================================================
  // PAGINA 4 · SECCION 03: ROLES DE USUARIO Y FLUJO DE AUTORIZACION (COMPLETA)
  // =========================================================================
  const sec3 = '03. Roles y Control Interno';
  doc.addPage();
  drawPageHeader(sec3);
  drawSectionTitle(
    '03',
    'Roles de Usuario, Permisos y Flujo de Autorización',
    'Separación estricta entre la operación administrativa diaria y la aprobación de salidas de dinero',
    sec3
  );

  drawParagraph(
    'La plataforma implementa dos roles complementarios para garantizar control interno sin frenar la operación contable: Administración captura la actividad diaria y solicita autorizaciones, mientras que Admin (Dirección / Socio) autoriza salidas bancarias, supervisa márgenes y administra los usuarios del equipo.',
    sec3,
    10
  );

  // Diagrama visual de 4 pasos del flujo de autorizacion
  const flowH = 68;
  doc.setFillColor(...COLORS.slate50);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.7);
  doc.roundedRect(marginX, y, contentWidth, flowH, 6, 6, 'FD');

  const steps = [
    { n: '1', title: 'Administración Captura', sub: 'Registra gasto, préstamo o abono indicando cuenta origen', color: COLORS.blue },
    { n: '2', title: 'Alerta al Admin', sub: 'Llega notificación inmediata con importe, obra y banco', color: COLORS.amber },
    { n: '3', title: 'Revisión y Decisión', sub: 'Admin autoriza salida o rechaza indicando motivo', color: COLORS.navy },
    { n: '4', title: 'Conciliación en Vivo', sub: 'Se descuenta banco y actualiza Resumen y Proyecto', color: COLORS.emerald },
  ];
  const stepGap = 14;
  const stepW = (contentWidth - 20 - stepGap * 3) / 4;
  steps.forEach((st, idx) => {
    const sx = marginX + 10 + idx * (stepW + stepGap);
    const sy = y + 9;
    doc.setFillColor(...COLORS.white);
    doc.setDrawColor(...st.color);
    doc.setLineWidth(0.9);
    doc.roundedRect(sx, sy, stepW, 50, 5, 5, 'FD');

    doc.setFillColor(...st.color);
    doc.circle(sx + 13, sy + 13, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.white);
    doc.text(st.n, sx + 13, sy + 15.8, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.navy);
    doc.text(st.title, sx + 23.5, sy + 15.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(...COLORS.slate600);
    const subLines = doc.splitTextToSize(st.sub, stepW - 14);
    doc.text(subLines, sx + 8, sy + 28.5);

    if (idx < steps.length - 1) {
      const ax1 = sx + stepW + 2;
      const ax2 = sx + stepW + stepGap - 2;
      const ay = sy + 25;
      doc.setDrawColor(...COLORS.amber);
      doc.setLineWidth(1.4);
      doc.line(ax1, ay, ax2 - 3, ay);
      doc.setFillColor(...COLORS.amber);
      doc.lines(
        [
          [-4.5, -3],
          [0, 6],
        ],
        ax2,
        ay,
        [1, 1],
        'F',
        true
      );
    }
  });
  y += flowH + 14;

  autoTable(doc, {
    startY: y,
    head: [['Módulo / Acción', 'Admin (Dirección / Socio)', 'Administración (Contabilidad)']],
    body: [
      ['Resumen, Proyectos y Exportaciones Excel/PDF', 'Acceso total a todas las Unidades de Negocio y expedientes', 'Acceso total a consultas y exportaciones'],
      ['Registrar Ingresos (Cobros)', 'Sí - abona directo al banco y al proyecto', 'Sí - abona directo al banco y al proyecto'],
      ['Registrar Egresos, Préstamos y Créditos', 'Se autorizan al instante y descuentan saldo', 'Se envían como "Pendiente" (no descuentan banco hasta aprobación)'],
      ['Autorizar o Rechazar Solicitudes', 'Sí (desde Notificaciones, Egresos, Préstamos o Proyectos)', 'No - recibe notificación del resultado o motivo de rechazo'],
      ['Editar / Desactivar / Borrar Egresos Autorizados', 'Sí - control total', 'Bloqueado (solo modifica solicitudes Pendientes o Rechazadas)'],
      ['Editar / Desactivar / Borrar Préstamos Aprobados', 'Sí - control total', 'Bloqueado (no puede auto-aprobar ni alterar préstamos vigentes)'],
      ['Registrar Abonos a Préstamos / Tarjetas', 'Con cargo a cuenta bancaria o ajuste directo', 'Siempre selecciona cuenta bancaria y pasa a autorización del Admin'],
      ['Catálogos (Clientes, Proyectos, Unidades, Bancos)', 'Alta, edición, desactivación y eliminación', 'Alta, edición, desactivación y eliminación'],
      ['Reiniciar Datos / Borrar Datos de Muestra', 'Sí - función exclusiva de Admin', 'No disponible'],
      ['Gestión de Usuarios del Equipo', 'Alta, edición, contraseñas y baja de usuarios', 'Solo actualiza su propio perfil y contraseña'],
    ],
    margin: { top: 68, left: marginX, right: marginX, bottom: 52 },
    styles: { fontSize: 7.9, cellPadding: 4.8, textColor: COLORS.slate900, lineColor: COLORS.border, lineWidth: 0.5 },
    headStyles: { fillColor: COLORS.navy, textColor: COLORS.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: COLORS.slate50 },
    columnStyles: {
      0: { cellWidth: 162, fontStyle: 'bold', textColor: COLORS.navy },
      1: { cellWidth: 176 },
      2: { cellWidth: 'auto' },
    },
  });
  y = getFinalY(y + 240) + 14;

  drawCallout(
    'Candado Automático de Movimientos Aprobados',
    'Una vez que el Admin autoriza un egreso, préstamo o abono, el sistema bloquea automáticamente los botones de edición, desactivación y borrado para el rol Administración (mostrando un ícono de candado). Esto evita alteraciones posteriores a la conciliación bancaria.',
    sec3,
    'navy'
  );

  // =========================================================================
  // PAGINA 5 · SECCION 04: ARRANQUE DESDE CERO
  // =========================================================================
  const sec4 = '04. Arranque desde Cero';
  doc.addPage();
  drawPageHeader(sec4);
  drawSectionTitle(
    '04',
    'Puesta en Marcha desde Cero (Operación Real)',
    'Limpieza definitiva de datos de muestra y secuencia recomendada de configuración inicial',
    sec4
  );

  drawParagraph(
    'Antes de capturar tu operación real, el usuario con rol Admin puede limpiar permanentemente todos los registros de ejemplo desde la propia plataforma para que nunca vuelvan a cargarse desde el navegador ni desde la nube. Sigue estos 5 pasos en orden:',
    sec4,
    12
  );

  const setupSteps = [
    {
      step: 'PASO 1',
      title: 'Limpiar Datos de Muestra (Exclusivo Admin)',
      body: 'Entra al módulo "Catálogos y Clientes". Al final de la pantalla encontrarás dos opciones seguras: "Poner Movimientos y Saldos en $0" (conserva tus catálogos) o "Borrar Todo (Catálogos y Datos de Muestra)" (vacía permanentemente todas las tablas operativas en la nube y limpia caché local, manteniendo intactos tus usuarios).',
    },
    {
      step: 'PASO 2',
      title: 'Dar de Alta tus Unidades de Negocio',
      body: 'En "Catálogos y Clientes > Unidades de Negocio", registra cada unidad operativa de tu grupo (ej. Exar Construcción, Zapino Muebles) con su nombre y RFC opcional. Estas alimentarán automáticamente el selector superior de todo el sistema.',
    },
    {
      step: 'PASO 3',
      title: 'Registrar Cuentas Bancarias y Cajas de Efectivo',
      body: 'Desde "Control Bancario y Efectivo" o "Catálogos > Cuentas Bancarias", agrega todas tus cuentas (bancos, cuentas personales o cajas de efectivo), vincúlalas a su Unidad de Negocio y captura el Saldo Inicial real de arranque.',
    },
    {
      step: 'PASO 4',
      title: 'Crear Clientes y Proyectos / Obras',
      body: 'Da de alta tus Clientes (con RFC y datos de contacto) y después registra cada Obra o Proyecto seleccionando su Cliente y Unidad de Negocio sugerida para habilitar su expediente individual desde el primer día.',
    },
    {
      step: 'PASO 5',
      title: 'Personalizar Conceptos Rápidos (Opcional)',
      body: 'En "Catálogos > Conceptos" configura los botones rápidos de Ingreso (Anticipo, Estimación, Finiquito) y Egreso (Concreto, Acero, Nómina, Maquinaria) para acelerar la captura diaria con un solo clic.',
    },
  ];

  setupSteps.forEach((st) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.3);
    const lines = doc.splitTextToSize(st.body, contentWidth - 84);
    const h = Math.max(48, 22 + lines.length * 12 + 10);
    ensureSpace(h + 10, sec4);

    doc.setFillColor(...COLORS.white);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.7);
    doc.roundedRect(marginX, y, contentWidth, h, 6, 6, 'FD');

    doc.setFillColor(...COLORS.navy);
    doc.roundedRect(marginX + 10, y + 12, 54, 22, 4, 4, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(251, 191, 36);
    doc.text(st.step, marginX + 37, y + 26, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.6);
    doc.setTextColor(...COLORS.navy);
    doc.text(st.title, marginX + 74, y + 19);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.3);
    doc.setTextColor(...COLORS.slate600);
    doc.text(lines, marginX + 74, y + 32);

    y += h + 10;
  });

  y += 6;
  drawCallout(
    'Seguridad al Reiniciar Datos de Muestra',
    'El reinicio a cero elimina exclusivamente movimientos, saldos y catálogos de ejemplo en la base de datos en la nube y limpia cualquier memoria temporal del navegador. Tus cuentas de usuario, contraseñas y perfiles del equipo permanecen siempre protegidos y activos.',
    sec4,
    'emerald'
  );

  // =========================================================================
  // PAGINAS 6 Y 7 · SECCION 05: GUIA OPERATIVA DE LOS 9 MODULOS
  // =========================================================================
  const sec5 = '05. Guía de los 9 Módulos';
  doc.addPage();
  drawPageHeader(sec5);
  drawSectionTitle(
    '05',
    'Guía Operativa de los 9 Módulos del Sistema',
    'Funcionalidad detallada y relación en tiempo real entre cada pantalla de la plataforma',
    sec5
  );

  drawModuleCard(
    'M1',
    'Resumen Financiero Consolidado',
    'Tablero directivo en tiempo real con la fotografía exacta del grupo por Unidad de Negocio y en Consolidado Global.',
    [
      'KPIs vivos: Total de Ingresos, Egresos Autorizados, Flujo de Caja Neto (Ingresos menos Egresos), Saldo en Bancos/Efectivo y Saldos Pendientes entre Unidades de Negocio.',
      'Selector "Total c/IVA" vs "Base s/IVA" + Alertas: Cambia la base de lectura y muestra avisos directos de Préstamos vencidos o próximos a vencer.',
      'Accesos rápidos: Abre cualquier obra, consulta "Gastos Generales / Oficina" o pulsa "Cruce Unidades" para registrar al instante un préstamo entre Unidades de Negocio.',
    ],
    COLORS.navy,
    sec5
  );

  drawModuleCard(
    'M2',
    'Proyectos (Expediente Individual, Presupuesto por Rubro y Adicionales)',
    'Control integral de rentabilidad, cobros, presupuesto por categoría, adicionales/deductivas y contratos de contratistas por obra.',
    [
      'Presupuesto por Rubro y Semáforo: Define montos base por categoría (Materiales, Mano de Obra, Subcontratos, Maquinaria, Fletes, Indirectos) y compara Presupuesto Vigente vs. Gasto Real.',
      'Adicionales (+) y Deductivas (-) de Obra: En la pestaña "Presupuesto y Adicionales" suma o descuenta importes al Valor Venta Cliente o al Presupuesto Costo sin borrar los montos originales.',
      'Contratos y Retenciones Reales vs. Teóricas: Registra contratos con % base de Retención y usa "+ Adic./Ded." para trabajos extras o deductivas sin alterar jamás lo retenido en pagos previos. Al cierre compara el Retenido Real contra el Teórico y alerta en ámbar cualquier diferencia por pagos exentos en 0% o editados.',
      'Dossier de Proyecto: Exporta un Excel multi-hoja o un Dossier PDF exclusivo con presupuesto por rubro, adicionales/deductivas, folios mensuales y saldos/retenciones reales de contratistas.',
    ],
    COLORS.amber,
    sec5
  );

  drawModuleCard(
    'M3',
    'Módulo de Ingresos (Cobros y Folio Mensual)',
    'Captura anticipos, estimaciones, finiquitos y cobros en efectivo o factura con abono bancario inmediato.',
    [
      '3 modos fiscales exactos: Captura en "s/IVA" (+16%), "c/IVA" (desglose inverso) o "0% Efec." (pagos en efectivo sin IVA).',
      'Folio de Seguimiento Mensual (I{AA}{MM}-001): Se genera automáticamente por mes con botón de 1 clic para copiarlo y usarlo como referencia de cruce bancario.',
      'Folio de Factura y Comprobante Digital: Captura el Folio/No. Factura/Nota/Ref. y adjunta la foto, PDF o enlace de respaldo visible en todas las vistas.',
    ],
    COLORS.emerald,
    sec5
  );

  drawModuleCard(
    'M4',
    'Módulo de Egresos (Retenciones por Pago, Presupuesto, Folio y WhatsApp)',
    'Centraliza salidas de dinero para obras o gastos indirectos de oficina, ligadas a Unidad de Negocio Pagadora y Cuenta Bancaria.',
    [
      'Retención Editable por Pago a Contratistas (Opción 1): Al elegir Obra y Contratista, sugiere el % de retención del contrato (ej. 5%) pero puedes cambiarlo a otro %, monto fijo ($) o pulsar "Dejar en 0% ($0)". El sistema resta la retención a la estimación bruta para descontar del banco solo el neto pagado.',
      'Alerta Preventiva de Presupuesto por Rubro: Al elegir Obra y Rubro, un aviso en vivo indica cuánto queda disponible y alerta en amarillo (>=80%) o rojo (excede presupuesto) antes de guardar.',
      'Folio de Seguimiento Mensual (E{AA}{MM}-001): Botón "Copiar Folio Banco" inmediato al guardar y en tabla para pegar el folio exacto en el concepto de tu transferencia SPEI.',
      'Obra opcional (Gastos de Oficina) y WhatsApp OCR: Deja sin proyecto para gastos indirectos o usa "Pegar Texto WhatsApp" para extraer monto, folio, obra, contratista y rubro.',
    ],
    COLORS.blue,
    sec5
  );

  // Pagina 7: M5 a M9
  doc.addPage();
  drawPageHeader(sec5);

  drawModuleCard(
    'M5',
    'Control Bancario, Efectivo y Cruces entre Unidades de Negocio',
    'Conciliación automática de cuentas bancarias y cajas independientes por Unidad de Negocio, traspasos internos y préstamos entre Unidades.',
    [
      'Aislamiento de Cuentas por Unidad de Negocio: Cada cuenta (banco, cuenta personal o efectivo) pertenece a una sola Unidad. En Ingresos, Egresos y Préstamos solo aparecen las cuentas de la Unidad elegida.',
      'Préstamos / Cruces entre Unidades de Negocio: Permite mover dinero de una Unidad a otra (ej. Efectivo Zapino -> Efectivo o Cuenta de Exar) eligiendo explícitamente Unidad Origen + Cuenta Origen y Unidad Destino + Cuenta Destino, sin inflar ingresos ni gastos operativos.',
      'Saldos y Devoluciones entre Unidades: El panel "Préstamos y Saldos entre Unidades de Negocio" lleva la cuenta exacta de cuánto debe cada Unidad a otra e incluye el botón "Devolver" para registrar reembolsos parciales o totales.',
      'Cruce Bancario y Fórmula en vivo: Cada movimiento muestra su Folio (I/E{AA}{MM}-NNN). Saldo Actual = Saldo Inicial + Ingresos (+) - Egresos Autorizados (-) ± Traspasos/Cruces.',
    ],
    COLORS.navy,
    sec5
  );

  drawModuleCard(
    'M6',
    'Préstamos y Tarjetas Bancarias (con Alertas de Vencimiento)',
    'Seguimiento de deuda vigente, parcialidades abonadas y alertas automáticas de fechas de pago por Obra o Unidad de Negocio.',
    [
      'Alertas automáticas: Detecta préstamos/tarjetas vencidos o por vencer en los próximos 7 días, mostrando contador en el menú y botón de filtro rápido.',
      'Sincronización bidireccional y Abonos (+ Abonar): Descuenta saldo pendiente y genera su egreso bancario con autorización previa cuando captura Administración.',
    ],
    COLORS.amber,
    sec5
  );

  drawModuleCard(
    'M7',
    'Centro de Notificaciones y Autorizaciones',
    'Bandeja interactiva enlazada a la campana superior para aprobar o rechazar movimientos con trazabilidad completa.',
    [
      'Alertas claras con Folio Bancario: Cada solicitud muestra el Folio Mensual (copiable en 1 clic), importe exacto, cuenta de origen, obra, cliente y solicitante.',
      'Autorización en un clic: Al aprobar se aplica el retiro bancario y Administración recibe confirmación; al rechazar se puede especificar el motivo para corrección.',
    ],
    COLORS.emerald,
    sec5
  );

  drawModuleCard(
    'M8',
    'Catálogos, Clientes y Estado de Cuenta Multi-Obra',
    'Administración de los 6 catálogos maestros: Clientes, Proyectos, Contratistas, Cuentas Bancarias, Unidades de Negocio y Conceptos.',
    [
      'Estado de Cuenta Global por Contratista: Desde la pestaña Contratistas consulta Contratado, Retenido Real vs. Teórico, Pagado Neto y Por Pagar sumando todas sus obras y exporta a Excel/PDF.',
      'Propagación automática y protección: Renombrar una Unidad de Negocio, Cliente, Obra o Cuenta actualiza los registros ligados y protege contra borrados accidentales.',
    ],
    COLORS.blue,
    sec5
  );

  drawModuleCard(
    'M9',
    'Mi Perfil y Gestión de Usuarios',
    'Configuración de datos personales, contraseña y administración del equipo de trabajo.',
    [
      'Autoservicio personal: Cada usuario actualiza nombre completo, correo, teléfono, puesto y contraseña personal cifrada.',
      'Administración de accesos (Admin): Permite crear nuevos usuarios, cambiar roles (Admin / Administración), restablecer claves o desactivar cuentas.',
    ],
    COLORS.navy,
    sec5
  );

  // =========================================================================
  // PAGINA 8 · SECCION 06: GUIA DETALLADA DE FOLIOS, WHATSAPP OCR Y COMPROBANTES
  // =========================================================================
  const sec6 = '06. Folios Mensuales, Presupuestos y WhatsApp';
  doc.addPage();
  drawPageHeader(sec6);
  drawSectionTitle(
    '06',
    'Guía Práctica: Folios Bancarios, Presupuestos y WhatsApp',
    'Cómo usar el folio alfanumérico mensual, presupuestos por rubro, adicionales/deductivas y WhatsApp OCR',
    sec6
  );

  drawTwoColCards(
    [
      {
        tag: 'Folio de Seguimiento · Cruce Bancario',
        title: 'Folio Mensual (I2612-001 / E2612-001)',
        body: 'Cada Ingreso (I) y Egreso (E) recibe automáticamente un código corto con Año, Mes y consecutivo de 3 dígitos que se reinicia a 001 cada mes calendario. Incluye botón "Copiar Folio" para pegarlo en el concepto de tu transferencia SPEI y conciliar al instante con tu estado de cuenta.',
        accent: COLORS.navy,
      },
      {
        tag: 'Folio Externo · Factura / Nota',
        title: 'Folio / No. Factura / Nota / Ref.',
        body: 'Además del Folio Mensual y el No. Mov consecutivo (#1, #2...), cuentas con el campo dedicado para capturar el número de factura, nota de remisión, ticket o referencia bancaria (ej. FAC-1042, Nota 25). Ambos folios son buscables y se incluyen en tablas, detalles, Excel y PDF.',
        accent: COLORS.blue,
      },
      {
        tag: 'Control de Obra · Semáforo',
        title: 'Presupuesto por Rubro y Alertas',
        body: 'En cada Proyecto puedes asignar presupuesto por categoría (Materiales, Mano de Obra, Subcontratos, etc.) y agregar Adicionales (+) o Deductivas (-). Al capturar un Egreso, el sistema avisa automáticamente si el rubro está en rango verde, arriba del 80% (amarillo) o excedido (rojo).',
        accent: COLORS.amber,
      },
      {
        tag: 'Contratistas · Retenciones Reales',
        title: 'Contratos Modificables y Retención por Pago',
        body: 'Cada contrato admite Adicionales (+) y Deductivas (-) sin tocar pagos anteriores. Al pagar en Egresos, la retención se sugiere automáticamente según el contrato pero puedes cambiarla o dejarla en 0%; al cierre se muestra Retenido Real vs. Teórico con alerta visual si hubo diferencia.',
        accent: COLORS.emerald,
      },
    ],
    sec6
  );

  drawCallout(
    '¿Cómo cargar una compra enviada por WhatsApp? (Extractor WhatsApp OCR)',
    'Esta herramienta funciona dentro del módulo de Egresos copiando y pegando el texto del mensaje de WhatsApp que envían desde obra (no requiere conectar un número telefónico ni bots externos). Sigue estos 5 pasos:\n1) Entra a Egresos y pulsa el botón verde "Pegar Texto WhatsApp" (arriba a la derecha del formulario).\n2) Pega el mensaje recibido (Ej.: "Factura A-1042 40 bultos cemento Obra Norte Eléctrica del Norte total $18,560.00").\n3) Haz clic en "Extraer Datos del Mensaje" para que el sistema llene automáticamente los campos reconocidos.\n4) Verifica el monto (cambia a "0% Efec." si fue pago en efectivo sin IVA), elige la Cuenta Bancaria/Caja y adjunta la foto del ticket con "Subir Foto / PDF".\n5) Guarda el egreso: quedará marcado con la etiqueta "WhatsApp OCR" y su Folio Mensual listo para copiar al banco.',
    sec6,
    'emerald'
  );

  autoTable(doc, {
    startY: y,
    head: [['Dato Detectado por WhatsApp OCR', 'Qué reconoce automáticamente del texto pegado']],
    body: [
      ['Importe / Monto', 'Cantidades con signo "$" o palabras como "total:", "monto:", "pago:", "MXN" (por defecto en modo c/IVA; ajustable a 0% Efectivo).'],
      ['Folio / Factura / Nota', 'Patrones como "Factura A-1042", "Fact. 4521", "Folio 9832", "Nota 25", "Ticket 504", "Remisión 33" o "SPEI-8821".'],
      ['Obra / Proyecto o Unidad', 'Si el mensaje incluye el nombre de una Obra o Unidad de Negocio dada de alta en tus catálogos, la selecciona automáticamente.'],
      ['Contratista / Beneficiario', 'Coincidencias con nombres registrados en tu catálogo de Contratistas / Proveedores.'],
      ['Rubro / Categoría', 'Palabras clave: cemento/varilla/block (Materiales), raya/nómina/albañil (Mano de Obra), plomería/eléctrico/estimación (Subcontratos), renta/retroexcavadora (Maquinaria), flete/volteo (Fletes), luz/oficina/gasolina (Indirectos).'],
      ['Concepto', 'Limpia el importe del texto y deja lista la descripción de la compra para que solo revises y guardes.'],
    ],
    margin: { top: 68, left: marginX, right: marginX, bottom: 52 },
    styles: { fontSize: 7.9, cellPadding: 4.8, textColor: COLORS.slate900, lineColor: COLORS.border, lineWidth: 0.5 },
    headStyles: { fillColor: COLORS.navy, textColor: COLORS.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: COLORS.slate50 },
    columnStyles: {
      0: { cellWidth: 158, fontStyle: 'bold', textColor: COLORS.navy },
      1: { cellWidth: 'auto' },
    },
  });
  y = getFinalY(y + 170) + 14;

  drawCallout(
    'Respaldo con Comprobantes Digitales (Foto, PDF o Enlace)',
    'En Ingresos y Egresos puedes adjuntar una fotografía del ticket/transferencia (se comprime automáticamente), un archivo PDF de factura (hasta 1.5 MB) o pegar un enlace de Google Drive. Todo movimiento con respaldo muestra un ícono de clip en Ingresos, Egresos, Proyectos y Control Bancario para abrir el visor integrado en 1 clic.',
    sec6,
    'navy'
  );

  // =========================================================================
  // PAGINA 9 · SECCION 07: LAS 6 ACCIONES ESTANDAR, FILTROS E HISTORIAL
  // =========================================================================
  const sec7 = '07. Acciones Estándar e Historial';
  doc.addPage();
  drawPageHeader(sec7);
  drawSectionTitle(
    '07',
    'Las 6 Acciones Estándar, Filtros y Protección de Historial',
    'Herramientas uniformes disponibles en cada módulo para consultar, editar y exportar con seguridad',
    sec7
  );

  autoTable(doc, {
    startY: y,
    head: [['Acción', 'Botón / Ícono', 'Comportamiento en el Sistema']],
    body: [
      ['1. Ver Detalle / Comprobante', 'Ícono de Ojo / Clip', 'Abre la ficha completa del registro (incluyendo folio y comprobante adjunto) y permite exportar esa ficha en Excel o PDF.'],
      ['2. Editar', 'Ícono de Lápiz', 'Carga los datos para corregir importes, folios, fechas, conceptos o catálogos y recalcula saldos al instante.'],
      ['3. Desactivar / Reactivar', 'Ícono Power', 'Excluye el registro de los saldos y totales activos conservando íntegro su historial contable; reversible en cualquier momento.'],
      ['4. Borrar', 'Ícono Papelera', 'Elimina permanentemente el registro de la base de datos en la nube previa confirmación explícita.'],
      ['5. Exportar Excel', 'Botón Excel (.xlsx)', 'Descarga la tabla con los filtros activos (o el expediente multi-hoja) listo para análisis en Microsoft Excel.'],
      ['6. Exportar PDF', 'Botón PDF (.pdf)', 'Genera un documento corporativo listo para imprimir o compartir por correo/WhatsApp con KPIs y totales.'],
    ],
    margin: { top: 68, left: marginX, right: marginX, bottom: 52 },
    styles: { fontSize: 8.2, cellPadding: 5.5, textColor: COLORS.slate900, lineColor: COLORS.border, lineWidth: 0.5 },
    headStyles: { fillColor: COLORS.navy, textColor: COLORS.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: COLORS.slate50 },
    columnStyles: {
      0: { cellWidth: 118, fontStyle: 'bold', textColor: COLORS.navy },
      1: { cellWidth: 106, fontStyle: 'bold' },
      2: { cellWidth: 'auto' },
    },
  });
  y = getFinalY(y + 165) + 16;

  drawCallout(
    'Protección Contable: ¿Qué pasa si borro un Cliente, Proyecto, Contratista, Unidad de Negocio o Cuenta con movimientos?',
    'Si intentas eliminar un registro de catálogo que ya tiene ingresos, egresos, contratos, traspasos o préstamos registrados, el sistema despliega una advertencia indicando el número exacto de movimientos ligados y ofrece el botón "Desactivar en su lugar (Recomendado)". Si decides eliminarlo de todas formas, los movimientos históricos y los saldos bancarios NO se borran ni se descuadran: conservan el nombre histórico en texto.',
    sec7,
    'warning'
  );

  drawTwoColCards(
    [
      {
        tag: 'Búsqueda Avanzada',
        title: 'Filtros Multicriterio en Tablas',
        body: 'Filtra en segundos por texto libre (concepto, No. Mov, folio de factura, contratista, rubro, banco), mes calendario, día exacto, proyecto o Gastos de Oficina, cliente, rango de importes (con o sin IVA) y estado.',
        accent: COLORS.blue,
      },
      {
        tag: 'Reportes Listos para Junta',
        title: 'Exportación Fiel a tus Filtros',
        body: 'Todo archivo Excel (.xlsx) o PDF (.pdf) descargado incluye exactamente los registros filtrados en pantalla, con tarjetas de resumen (KPIs), columna de Folio/Factura, subtotales y totales al pie.',
        accent: COLORS.emerald,
      },
    ],
    sec7
  );

  drawCallout(
    'Borrado Seguro de Movimientos Vinculados (Egresos, Préstamos y Traspasos)',
    'Cuando eliminas un egreso que originó un préstamo o tarjeta (o viceversa), la ventana de confirmación avisa antes de proceder para mantener ambos módulos conciliados. Si eliminas un abono o un traspaso bancario, los saldos de préstamo o de ambas cuentas bancarias se revierten automáticamente.',
    sec7,
    'navy'
  );

  // =========================================================================
  // PAGINA 10 · SECCION 08: FLUJO DIARIO RECOMENDADO Y PREGUNTAS FRECUENTES
  // =========================================================================
  const sec8 = '08. Rutina Diaria y Preguntas Frecuentes';
  doc.addPage();
  drawPageHeader(sec8);
  drawSectionTitle(
    '08',
    'Flujo de Trabajo Diario y Preguntas Frecuentes',
    'Rutina recomendada para el equipo operativo y respuestas rápidas de consulta',
    sec8
  );

  drawTwoColCards(
    [
      {
        tag: 'Checklist Diario · Contabilidad',
        title: 'Rol Administración',
        body: '1. Captura cobros en Ingresos (s/IVA, c/IVA o 0% Efectivo) con Folio y comprobante.\n2. Registra egresos de obra o de oficina (manual o pegando texto de WhatsApp).\n3. Registra traspasos entre cuentas propias desde Control Bancario.\n4. Revisa Notificaciones para validar aprobaciones o corregir rechazos.\n5. Exporta reportes Excel/PDF por obra, contratista o cuenta bancaria.',
        accent: COLORS.blue,
      },
      {
        tag: 'Checklist Diario · Dirección',
        title: 'Rol Admin (Socio / Director)',
        body: '1. Revisa la campana de Notificaciones y alertas de vencimiento de Préstamos.\n2. Autoriza o rechaza egresos pendientes verificando obra, folio y cuenta.\n3. Consulta Resumen Consolidado y Bancos para ver liquidez real por Unidad de Negocio y saldos entre Unidades.\n4. Entra a Proyectos para revisar Por Cobrar Cliente, Por Pagar Contratistas y Retenciones.\n5. Consulta Catálogos > Contratistas para el Estado de Cuenta Multi-Obra.',
        accent: COLORS.amber,
      },
    ],
    sec8
  );

  autoTable(doc, {
    startY: y,
    head: [['Pregunta Frecuente', 'Respuesta Oficial']],
    body: [
      ['¿Para qué sirve el Folio Mensual (ej. E2612-001 / I2612-001)?', 'Es un folio corto que se genera automáticamente cada mes (I = Ingreso, E = Egreso, AA = Año, MM = Mes, 001 = consecutivo mensual). Haz clic en él para copiarlo y pegarlo en el concepto de tu transferencia bancaria (SPEI) y así cruzar tu banco con el sistema en segundos.'],
      ['¿Cómo defino el presupuesto por rubro y registro adicionales o deductivas?', 'Abre un Proyecto, pulsa "Editar / Presupuesto" para asignar montos base por categoría, y usa la pestaña "Presupuesto y Adicionales" (o "+ Adicional / Deductiva") para sumar o restar importes al Valor Cliente o al Costo sin borrar el presupuesto original.'],
      ['¿Cómo modifico un contrato de contratista y qué pasa con lo que ya le retuve?', 'En Proyectos > Contratistas y Saldos presiona "+ Adic./Ded." para sumar extras o restar deductivas. Eso actualiza el Contrato Vigente y el saldo por pagar, pero NUNCA modifica ni recalcula las retenciones que ya le aplicaste (o dejaste en 0%) en pagos anteriores.'],
      ['¿Puedo dejar un pago a contratista sin retención (0%) o con otro monto?', 'Sí. Al capturar el pago en Egresos, el sistema sugiere el % del contrato (ej. 5%), pero puedes pulsar "Dejar en 0% ($0)" o escribir otro % o monto fijo. Al descontar del banco sale el monto neto (Bruto menos Retención) y al cierre del contrato verás un aviso indicando la diferencia entre lo retenido real y el % teórico del contrato.'],
      ['¿Cómo cargo una compra que me mandaron por WhatsApp?', 'En Egresos pulsa "Pegar Texto WhatsApp", pega el mensaje y haz clic en "Extraer Datos del Mensaje". El sistema detecta monto, folio, obra, contratista y rubro; luego eliges la cuenta bancaria, adjuntas la foto del ticket si deseas y guardas.'],
      ['¿Cada Unidad de Negocio maneja sus cuentas de forma independiente?', 'Sí. Al elegir una Unidad de Negocio (ej. Exar o Zapino) en el selector superior o en Ingresos, Egresos y Préstamos, el sistema muestra únicamente las cuentas bancarias y cajas de esa Unidad. Así mantienes separados tus giros sin mezclar saldos.'],
      ['¿Cómo registro un préstamo o cruce de una Unidad de Negocio a otra (ej. Zapino -> Exar)?', 'En Control Bancario pulsa "Préstamo / Cruce entre Unidades" (o "Cruce Unidades" desde Resumen). Selecciona la Unidad y Cuenta de Origen (ej. Zapino > Efectivo) y la Unidad y Cuenta de Destino (ej. Exar > Efectivo o cuenta bancaria). Se actualizan ambos saldos sin inflar ingresos ni gastos y queda registrado el saldo pendiente con botón "Devolver".'],
      ['¿Por qué un egreso capturado por Administración aún no descuenta el saldo del banco?', 'Porque entra en estatus "Pendiente" para autorización del Admin. Solo los egresos autorizados y activos afectan los saldos bancarios y el Resumen.'],
    ],
    margin: { top: 68, left: marginX, right: marginX, bottom: 52 },
    styles: { fontSize: 7.9, cellPadding: 5, textColor: COLORS.slate900, lineColor: COLORS.border, lineWidth: 0.5 },
    headStyles: { fillColor: COLORS.navy, textColor: COLORS.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: COLORS.slate50 },
    columnStyles: {
      0: { cellWidth: 195, fontStyle: 'bold', textColor: COLORS.navy },
      1: { cellWidth: 'auto' },
    },
  });
  y = getFinalY(y + 180) + 20;

  // Bloque de cierre institucional con logotipo vectorial
  ensureSpace(64, sec8);
  doc.setFillColor(...COLORS.navy);
  doc.roundedRect(marginX, y, contentWidth, 58, 7, 7, 'F');
  doc.setFillColor(...COLORS.amberBright);
  doc.rect(marginX, y + 54, contentWidth, 4, 'F');

  drawBrandLockup(doc, marginX + 16, y + 12, 32, 'dark-bg');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(251, 191, 36);
  doc.text('DOCUMENTACIÓN OFICIAL DE OPERACIÓN', pageWidth - marginX - 16, y + 23, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(226, 232, 240);
  doc.text(`Plataforma CDO · Versión 3.4 · Emitido el ${today}`, pageWidth - marginX - 16, y + 37, {
    align: 'right',
  });

  // =========================================================================
  // NUMERACION Y PIE DE PAGINA EN TODAS LAS PAGINAS INTERIORES
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let i = 2; i <= totalPages; i++) {
    doc.setPage(i);

    // Garantia de encabezado si alguna tabla hubiera saltado de pagina
    if (!pageHeaders.has(i)) {
      drawPageHeader(pageHeaders.get(i - 1) || 'Manual de Usuario');
    }

    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.7);
    doc.line(marginX, pageHeight - 36, pageWidth - marginX, pageHeight - 36);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...COLORS.navy);
    const brandFooter = 'PROYECTOS CONSTRUCCIONES';
    doc.text(brandFooter, marginX, pageHeight - 21);
    const brandFooterW = doc.getTextWidth(brandFooter);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...COLORS.slate400);
    doc.text(' · Manual de Usuario y Especificaciones del Sistema CDO', marginX + brandFooterW + 3, pageHeight - 21);

    doc.setFillColor(...COLORS.slate100);
    doc.roundedRect(pageWidth - marginX - 66, pageHeight - 30, 66, 14, 3, 3, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.navy);
    doc.text(`Pág. ${i} de ${totalPages}`, pageWidth - marginX - 33, pageHeight - 20.5, {
      align: 'center',
    });
  }

  return doc;
}

export function exportUserManualToPDF(): void {
  const doc = buildUserManualPDFDocument();
  doc.save('Manual_de_Usuario_Proyectos_Construcciones.pdf');
}
