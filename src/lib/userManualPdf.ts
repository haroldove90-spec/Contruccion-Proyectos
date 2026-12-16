import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

type RGB = [number, number, number];

const COLORS = {
  navy: [8, 38, 74] as RGB,         // #08264A
  navyDeep: [0, 0, 0] as RGB,       // #000000
  navySoft: [15, 58, 108] as RGB,
  amber: [0, 171, 208] as RGB,      // #00ABD0 (brand cyan)
  amberBright: [0, 171, 208] as RGB,// #00ABD0
  amberLight: [236, 251, 255] as RGB,
  blue: [1, 102, 254] as RGB,       // #0166FE (brand blue)
  blueLight: [235, 243, 255] as RGB,
  emerald: [5, 150, 105] as RGB,
  emeraldLight: [236, 253, 245] as RGB,
  slate900: [0, 0, 0] as RGB,
  slate700: [51, 65, 85] as RGB,
  slate600: [71, 85, 105] as RGB,
  slate400: [148, 163, 184] as RGB,
  slate100: [241, 245, 249] as RGB,
  slate50: [248, 250, 252] as RGB,
  border: [226, 232, 240] as RGB,
  white: [255, 255, 255] as RGB,
};

/**
 * Dibuja el logotipo vectorial oficial de CDO LT - Control de proyectos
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

  // Interlocking geometric hexagon emblem matching cdoltlogo.png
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

function drawBrandLockup(
  doc: jsPDF,
  x: number,
  y: number,
  iconSize: number,
  variant: 'light-bg' | 'dark-bg' = 'light-bg'
) {
  drawBrandMark(doc, x, y, iconSize, variant);
  const textX = x + iconSize + iconSize * 0.22;
  const titleSize = Math.max(11, iconSize * 0.48);
  const subSize = Math.max(6.2, iconSize * 0.19);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(titleSize);
  doc.setTextColor(...(variant === 'dark-bg' ? COLORS.white : COLORS.navy));
  doc.text('CDO', textX, y + iconSize * 0.5);
  const cdoW = doc.getTextWidth('CDO ');
  doc.setTextColor(...COLORS.amberBright);
  doc.text('LT', textX + cdoW, y + iconSize * 0.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(subSize);
  doc.setTextColor(...(variant === 'dark-bg' ? [226, 232, 240] as RGB : COLORS.navy));
  doc.text('CONTROL DE PROYECTOS', textX, y + iconSize * 0.8);
}

export function buildUserManualPDFDocument(): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });

  // Metadatos corporativos del documento PDF
  doc.setProperties({
    title: 'Manual de Usuario y Especificaciones del Sistema - CDO LT - Control de proyectos',
    subject: 'CDO LT - Control de proyectos y Gestion Financiera Multiempresa',
    author: 'CDO LT - Control de proyectos',
    creator: 'CDO LT - Control de proyectos',
    keywords: 'Manual de Usuario, Especificaciones, CDO LT, Control de proyectos, Control Financiero',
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
    doc.text('CDO LT - CONTROL DE PROYECTOS', marginX + 31, 22.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...COLORS.amberBright);
    doc.text('PLATAFORMA MULTIEMPRESA · CONTROL DE PROYECTOS', marginX + 31, 33.5);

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
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    const titleLines = doc.splitTextToSize(title, contentWidth - 44);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    const subLines = doc.splitTextToSize(subtitle, contentWidth - 44);
    const titleH = titleLines.length * 15.5;
    const subH = subLines.length * 11;
    const headerH = Math.max(33, titleH + subH + 6);

    ensureSpace(headerH + 22, sectionLabel);

    doc.setFillColor(...COLORS.navy);
    doc.roundedRect(marginX, y, 30, 26, 5, 5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...COLORS.amberBright);
    doc.text(num, marginX + 15, y + 17, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(...COLORS.navy);
    doc.text(titleLines, marginX + 40, y + 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(...COLORS.slate600);
    doc.text(subLines, marginX + 40, y + 12.5 + titleH - 3.5);

    doc.setDrawColor(...COLORS.amberBright);
    doc.setLineWidth(1.6);
    doc.line(marginX, y + headerH, marginX + 90, y + headerH);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.7);
    doc.line(marginX + 90, y + headerH, pageWidth - marginX, y + headerH);

    y += headerH + 12;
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
    const innerW = contentWidth - 28;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.1);
    const titleLines = doc.splitTextToSize(title, innerW);
    const titleH = titleLines.length * 12.2;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const lines = doc.splitTextToSize(body, innerW);
    const boxH = 14 + titleH + 4 + lines.length * 12.2 + 10;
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
    doc.text(titleLines, marginX + 14, y + 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.slate700);
    doc.text(lines, marginX + 14, y + 16 + titleH + 2);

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
      const measured = pair.map((c) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        const titleLines = doc.splitTextToSize(c.title, cardW - 22);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        const bodyLines = doc.splitTextToSize(c.body, cardW - 22);
        const h = 24 + titleLines.length * 12 + 4 + bodyLines.length * 11.6 + 10;
        return { card: c, titleLines, bodyLines, h };
      });
      const rowH = Math.max(...measured.map((m) => m.h), 68);
      ensureSpace(rowH + 10, sectionLabel);

      measured.forEach(({ card, titleLines, bodyLines }, idx) => {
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
        doc.text(titleLines, cx + 11, y + 29);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(...COLORS.slate600);
        doc.text(bodyLines, cx + 11, y + 29 + titleLines.length * 12 + 2);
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
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    const titleLines = doc.splitTextToSize(title, contentWidth - 56);
    const titleH = Math.max(15, titleLines.length * 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    const sumLines = doc.splitTextToSize(summary, contentWidth - 26);
    doc.setFontSize(8.2);
    const bulletLinesArr = bullets.map((b) => doc.splitTextToSize(b, contentWidth - 40));
    const bulletsH = bulletLinesArr.reduce((acc, ls) => acc + ls.length * 11.5 + 4, 0);
    const boxH = 18 + titleH + 4 + sumLines.length * 11.8 + 7 + bulletsH + 8;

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
    doc.text(titleLines, marginX + 43, y + 19.5);

    let cy = y + 20 + titleH + 2;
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

  // Logotipo vectorial oficial directo sin encapsular sobre portada
  drawBrandLockup(doc, marginX, 38, 48, 'dark-bg');

  // Etiqueta superior derecha
  doc.setFillColor(...COLORS.amberBright);
  doc.roundedRect(pageWidth - marginX - 168, 44, 168, 21, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...COLORS.navyDeep);
  doc.text('DOCUMENTO OFICIAL DEL CLIENTE', pageWidth - marginX - 84, 57.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text('CDO LT - Control de proyectos · Edición Corporativa', pageWidth - marginX, 80, { align: 'right' });

  // Titulos principales
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(29);
  doc.setTextColor(...COLORS.white);
  doc.text('MANUAL DE USUARIO', marginX, 146);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(...COLORS.amberBright);
  doc.text('Y ESPECIFICACIONES DEL SISTEMA', marginX, 170);

  doc.setDrawColor(...COLORS.amberBright);
  doc.setLineWidth(2);
  doc.line(marginX, 184, marginX + 76, 184);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.2);
  doc.setTextColor(226, 232, 240);
  const coverDesc = doc.splitTextToSize(
    'Documentación técnica y guía operativa completa de CDO LT - Control de proyectos: plataforma integral para Control Financiero por Proyecto, Tesorería Multibancos y Efectivo por Empresa, Préstamos y Tarjetas trazables, Cruces entre Empresas, Permisos Granulares y Flujo de Autorizaciones en Tiempo Real.',
    contentWidth - 10
  );
  doc.text(coverDesc, marginX, 206);

  // Banda de metadatos (4 columnas)
  const metaY = 276;
  doc.setFillColor(...COLORS.navyDeep);
  doc.roundedRect(marginX, metaY, contentWidth, 50, 6, 6, 'F');

  const metaCols = [
    { label: 'SISTEMA', value: 'CDO LT - Control de proyectos' },
    { label: 'PLATAFORMA', value: 'Web & PWA Multidispositivo' },
    { label: 'VERSIÓN VIGENTE', value: 'v3.9 · Producción Cloud' },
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
    doc.setTextColor(...COLORS.amberBright);
    doc.text(m.label, mx, metaY + 19);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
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
    { num: '01', title: 'Especificaciones del Sistema', desc: 'Arquitectura cloud, motor fiscal (s/IVA, c/IVA, 0%), permisos granulares, PWA y exportaciones.' },
    { num: '02', title: 'Acceso, Sesión y Sincronización', desc: 'Inicio de sesión seguro, persistencia al recargar (F5), Empresa activa fija y sincronización en vivo.' },
    { num: '03', title: 'Roles, Permisos y Autorización', desc: 'Admin vs Administración, permisos por módulo/Empresa, modo Solo Consulta y candados.' },
    { num: '04', title: 'Arranque desde Cero', desc: 'Zona Avanzada protegida con confirmación BORRAR y secuencia correcta de captura real.' },
    { num: '05', title: 'Guía de los 10 Módulos', desc: 'Resumen (Admin), Proyectos, Ingresos, Egresos, Bancos, Préstamos, Catálogos, Perfil y Supabase.' },
    { num: '06', title: 'Folios, Presupuestos y WhatsApp', desc: 'Folio alfanumérico mensual para banco, alertas por rubro, sincronización y WhatsApp OCR.' },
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
    doc.setTextColor(...COLORS.amberBright);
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
    { title: 'Multi-Empresa', desc: 'Control independiente y consolidado', accent: COLORS.navy },
    { title: 'Nube en Tiempo Real', desc: 'Respaldo continuo y sincronizado', accent: COLORS.blue },
    { title: 'Permisos por Usuario', desc: 'Módulos, Empresas y Solo Consulta', accent: COLORS.amber },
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
  doc.text('CDO LT - CONTROL DE PROYECTOS · MANUAL OFICIAL DEL SISTEMA', marginX, pageHeight - 28);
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
    'CDO LT - Control de proyectos es un sistema web empresarial multiempresa diseñado para centralizar la operación financiera, bancaria y administrativa de empresas y grupos que gestionan proyectos. Elimina hojas de cálculo dispersas, garantiza trazabilidad por proyecto y permite conocer la liquidez y utilidad real en cualquier momento desde computadora, tablet o teléfono móvil.',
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
      ['Tipo de Plataforma', 'Aplicación Web Empresarial Progresiva (PWA) multiplataforma, 100% responsiva (PC, tablet y móvil). La instalación como acceso directo es opcional.'],
      ['Estructura Organizacional', 'Soporte ilimitado para Empresas (ej. Empresa A, Empresa B) con logotipo propio por Empresa para reportes PDF, Clientes, Proyectos/Obras, Contratistas/Proveedores, Cuentas y Conceptos.'],
      ['Motor de Persistencia', 'Base de datos PostgreSQL en la nube (Supabase) con 17 tablas normalizadas (incluyendo Cortes de Honorarios y Perfiles Rápidos), respaldo continuo y vistas analíticas de saldos.'],
      ['Sincronización Multiusuario', 'Suscripción en vivo (Realtime), actualización automática al retomar pestaña, respaldo periódico cada 20 s y botón manual "Sincronizar".'],
      ['Seguridad, Perfiles Editables y Solo Admin', 'Cifrado SHA-256, sesión persistente (F5), Resumen y Supabase exclusivos para Admin, Perfiles Rápidos editables, modo Solo Notificar, Supervisor Solo Egresos y Proyectos asignados.'],
      ['Flujo de Autorizaciones y Clientes por Empresa', 'Notificaciones en doble vía antes de afectar cuentas (u opción Solo Notificar por usuario) y catálogo de Clientes estrictamente independiente por Empresa en todos los módulos.'],
      ['Control de Obra, Honorarios y Cortes Periódicos', 'Disponible Fuera de Honorarios, Indirectos Reales de Oficina separados de Retiros de Honorarios, Cortes Mensuales/Periódicos en Resumen e Importación Masiva desde Excel.'],
      ['Préstamos, Tarjetas Universales y Trazabilidad', 'Préstamos con saldo disponible y depósito a cuenta, Tarjetas de Crédito Universales (multi-empresa) desde $0, filtro de pagos con tarjeta y desglose exacto por Proyecto.'],
      ['Folios Bancarios y WhatsApp', 'Folio de Seguimiento Mensual (I/E+AAMM-NNN) con copiado en 1 clic para SPEI, Folio de Factura/Nota, WhatsApp OCR y comprobantes digitales.'],
      ['Exportaciones y Reportes con Logotipo', 'Exportación Excel (.xlsx) y PDF (.pdf) membretada con el logotipo de cada Empresa: Dossier completo, reportes específicos por pestaña y Estado de Cuenta individual por Contratista/Proveedor.'],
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
        body: 'Al recargar la página o volver a abrir el navegador en el mismo equipo, la plataforma recuerda tu sesión, la pestaña activa, la Empresa filtrada y el proyecto abierto.',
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
    'Acceso Web Inmediato e Instalación Opcional como App (PWA)',
    'No es obligatorio instalar nada: la plataforma funciona directo desde cualquier navegador (Chrome, Edge o Safari) en computadora o celular. Si deseas un acceso directo tipo app en tu escritorio o pantalla de inicio, abre el menú "Manuales / PDF" arriba a la derecha y selecciona "Instalar App".',
    sec2,
    'emerald'
  );

  // Tabla guia rapida de la barra superior
  autoTable(doc, {
    startY: y,
    head: [['Elemento de la Barra Superior', 'Función Principal en la Operación Diaria']],
    body: [
      ['Selector de Empresa', 'Filtra todos los módulos por una sola Empresa (ej. Constructora A o Comercializadora B) o muestra "Consolidado Grupo". Al elegir una Empresa fija, los formularios se bloquean a esa Empresa para evitar errores.'],
      ['Campana de Notificaciones', 'Indica con un contador rojo cuántas solicitudes pendientes o respuestas nuevas tienes por revisar.'],
      ['Perfil y Etiqueta de Rol', 'Muestra tu nombre y perfil personalizado (ej. Director / Admin, Contabilidad o Supervisor de Obra); al hacer clic abre directamente "Mi Perfil".'],
      ['Botón "Sincronizar"', 'Consulta de inmediato los registros más recientes en la nube sin necesidad de recargar la página.'],
      ['Menú "Manuales / PDF"', 'Menú desplegable compacto con Manual PDF v3.9, Reporte de Actualización v3.9 PDF, Ficha Ejecutiva e Instalación opcional de la App.'],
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
      ['Resumen Consolidado y Cortes de Honorarios', 'Exclusivo Admin (Montos Reales, Indirectos vs Honorarios y Cortes)', 'Oculto y restringido (no visible para contadora ni otros perfiles)'],
      ['Módulo Supabase (Nube, Credenciales y Plan Pro)', 'Exclusivo Admin (acceso directo, credenciales y guía de pago/correo)', 'Oculto y restringido (solo disponible para usuarios Admin)'],
      ['Proyectos y Exportaciones Excel/PDF', 'Acceso total a todas las Empresas y expedientes', 'Acceso según módulos, Empresas y Proyectos asignados'],
      ['Registrar Ingresos (Cobros)', 'Sí - abona directo a la cuenta y al proyecto (u operación general)', 'Sí (si tiene nivel Captura; bloqueado en modo Solo Consulta)'],
      ['Registrar Egresos, Préstamos y Tarjetas', 'Se autorizan al instante y descuentan saldo (o cargan tarjeta)', 'Se envían como "Pendiente" (o auto-aprueban si tiene "Solo Notificar")'],
      ['Autorizar o Rechazar Solicitudes', 'Sí (desde Notificaciones, Egresos, Préstamos o Proyectos)', 'No - recibe notificación del resultado o motivo de rechazo'],
      ['Editar / Desactivar / Borrar Egresos Autorizados', 'Sí - control total', 'Bloqueado (solo modifica solicitudes Pendientes o Rechazadas)'],
      ['Registrar Abonos a Préstamos / Tarjetas', 'Con cargo a cuenta (banco/efectivo) o ajuste directo', 'Selecciona cuenta origen y pasa a autorización del Admin'],
      ['Catálogos (Clientes por Empresa, Proyectos, Cuentas)', 'Alta, edición, desactivación y eliminación', 'Según módulos asignados y nivel de acceso (Captura / Consulta)'],
      ['Zona Avanzada (Vaciar / Borrar Datos de Muestra)', 'Sí - oculto en sección colapsable + confirmación BORRAR', 'Oculto (no disponible para Administración)'],
      ['Gestión de Usuarios y Perfiles Rápidos Editables', 'Crea usuarios, edita Perfiles Rápidos y asigna permisos granulares', 'Solo actualiza su propio perfil y contraseña'],
    ],
    margin: { top: 68, left: marginX, right: marginX, bottom: 52 },
    styles: { fontSize: 7.7, cellPadding: 4.4, textColor: COLORS.slate900, lineColor: COLORS.border, lineWidth: 0.5 },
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
    'Perfiles Rápidos Editables, Modo "Solo Notificar" y Proyectos Asignados',
    'Desde Mi Perfil > Gestión de Usuarios, el Admin cuenta con botones de Perfiles Rápidos totalmente personalizables (pulsa "Editar perfiles rápidos" para renombrar, crear, eliminar o restaurar plantillas). Además puedes activar "Solo Notificar" en usuarios de confianza para que sus egresos se aprueben automáticamente enviando solo un aviso al Admin, o restringir un Supervisor a "Solo Egresos" de sus Proyectos Asignados.',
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
    'Limpieza definitiva de datos de muestra desde Zona Avanzada y secuencia de configuración inicial',
    sec4
  );

  drawParagraph(
    'Antes de capturar tu operación real, el usuario con rol Admin puede limpiar permanentemente todos los registros de ejemplo desde la Zona Avanzada protegida para que nunca vuelvan a cargarse desde el navegador ni desde la nube. Sigue estos 5 pasos en orden:',
    sec4,
    12
  );

  const setupSteps = [
    {
      step: 'PASO 1',
      title: 'Limpiar Datos de Muestra (Zona Avanzada - Solo Admin)',
      body: 'Entra al módulo "Catálogos y Clientes" y desplázate hasta el final a la sección cerrada "Zona Avanzada · Mantenimiento y Reinicio (Solo Admin)". Al desplegarla encontrarás "Vaciar Movimientos ($0.00)" y "Borrar Datos de Muestra (Todo en Cero)", ambos protegidos escribiendo la palabra BORRAR.',
    },
    {
      step: 'PASO 2',
      title: 'Dar de Alta tus Empresas y Subir su Logotipo',
      body: 'En "Catálogos y Clientes > Empresas", registra cada empresa de tu grupo (ej. Constructora A, Comercializadora B) con su nombre, RFC opcional y logotipo (PNG/JPG). Cada reporte PDF que generes para esa Empresa saldrá membretado con su imagen.',
    },
    {
      step: 'PASO 3',
      title: 'Registrar Cuentas (Bancos y Efectivo)',
      body: 'Desde "Control Bancario y Efectivo" o "Catálogos > Cuentas (Bancos y Efectivo)", agrega todas tus cuentas (bancos, cuentas personales o cajas de efectivo), vincúlalas a su Empresa y captura el Saldo Inicial real de arranque.',
    },
    {
      step: 'PASO 4',
      title: 'Crear Clientes, Contratistas/Proveedores y Proyectos (o Importar Excel)',
      body: 'Da de alta tus Clientes y Contratistas/Proveedores. Después crea cada Proyecto y, si ya llevas el historial en Excel, usa el botón "Importar Excel" dentro del Proyecto para descargar la plantilla oficial y subir Presupuesto, Ingresos, Egresos y Contratistas en un solo paso.',
    },
    {
      step: 'PASO 5',
      title: 'Personalizar Conceptos Rápidos (por Empresa o Universales)',
      body: 'En "Catálogos > Conceptos" (o directo en Ingresos/Egresos con "+" y el botón "x" para quitar), configura tus conceptos frecuentes indicando si aplican a todas las Empresas (Universal) o solo a una Empresa específica.',
    },
  ];

  setupSteps.forEach((st) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.6);
    const titleLines = doc.splitTextToSize(st.title, contentWidth - 84);
    const titleH = titleLines.length * 12.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.3);
    const lines = doc.splitTextToSize(st.body, contentWidth - 84);
    const h = Math.max(48, 12 + titleH + 4 + lines.length * 12 + 10);
    ensureSpace(h + 10, sec4);

    doc.setFillColor(...COLORS.white);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.7);
    doc.roundedRect(marginX, y, contentWidth, h, 6, 6, 'FD');

    doc.setFillColor(...COLORS.navy);
    doc.roundedRect(marginX + 10, y + 12, 54, 22, 4, 4, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...COLORS.amberBright);
    doc.text(st.step, marginX + 37, y + 26, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.6);
    doc.setTextColor(...COLORS.navy);
    doc.text(titleLines, marginX + 74, y + 19);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.3);
    doc.setTextColor(...COLORS.slate600);
    doc.text(lines, marginX + 74, y + 19 + titleH + 1);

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
  // PAGINAS 6 Y 7 · SECCION 05: GUIA OPERATIVA DE LOS 10 MODULOS
  // =========================================================================
  const sec5 = '05. Guía de los 10 Módulos';
  doc.addPage();
  drawPageHeader(sec5);
  drawSectionTitle(
    '05',
    'Guía Operativa de los 10 Módulos del Sistema',
    'Funcionalidad detallada y relación en tiempo real entre cada pantalla de la plataforma',
    sec5
  );

  drawModuleCard(
    'M1',
    'Resumen Financiero Consolidado (Solo Admin · Cortes Periódicos de Honorarios)',
    'Tablero directivo exclusivo del rol Admin en Montos Reales con desglose de Indirectos Reales de Oficina vs. Honorarios y Cortes Mensuales/Periódicos.',
    [
      'Exclusivo Admin + Indirectos Reales vs. Honorarios: Separa el gasto fijo real de oficina ("Indirectos fuera de honorarios") de los Retiros de Honorarios/Utilidad para ver con exactitud tu utilidad neta.',
      'Cortes Periódicos / Mensuales de Honorarios: Alterna entre "Periodo Actual (desde último corte)" e "Histórico Global". Al pulsar "Realizar Corte" (ej. cierre de mes o diciembre), marcas lo ya tomado para que en el mes siguiente solo se acumule lo nuevo por reconocer.',
      'Accesos rápidos: Consulta saldos reales en cuentas, cruces pendientes entre Empresas, alertas de préstamos y el historial completo de cortes cerrados.',
    ],
    COLORS.navy,
    sec5
  );

  drawModuleCard(
    'M2',
    'Proyectos (Disponible Fuera de Honorarios, Importador Excel y Reportes)',
    'Control integral de cobros, presupuesto por rubro, adicionales/deductivas, honorarios separados del egreso bancario, contratistas y deuda por obra.',
    [
      'Disponible Fuera de Honorarios y Retiros sin duplicar costo: Muestra claramente el saldo real disponible del proyecto descontando los honorarios ya reconocidos/retirados, sin inflar el gasto directo ni los indirectos de oficina.',
      'Presupuesto por Rubro, Adicionales/Deductivas e Importador Excel: Carga masivamente proyectos desde Excel con plantilla oficial, gestiona Adicionales/Deductivas y controla Honorario Pronosticado, Reconocible y Retirado.',
      'Reportes específicos y Modo Supervisor: Cada pestaña y cada Contratista/Proveedor tiene exportación Excel/PDF propia; los usuarios Solo Egresos ven únicamente presupuesto de costo, egresos y contratistas de sus obras asignadas.',
    ],
    COLORS.amber,
    sec5
  );

  drawModuleCard(
    'M3',
    'Módulo de Ingresos (Clientes por Empresa, Operación General y Folio Mensual)',
    'Captura cobros de obra o generales con aislamiento estricto de Clientes por Empresa, modos fiscales exactos y folio mensual para banco.',
    [
      'Clientes y Proyectos estrictamente por Empresa: Al trabajar dentro de una Empresa, tanto el formulario como la barra de búsqueda muestran únicamente los clientes y proyectos pertenecientes a esa Empresa.',
      '3 modos fiscales exactos ("s/IVA", "c/IVA" y "0%") y Proyecto opcional: Captura cobros de obra o ingresos generales ("-- Sin obra / Operación General --") viendo cifras completas sin recorte.',
      'Folio Mensual (I{AA}{MM}-001) y Comprobantes: Generación automática con copiado en 1 clic para SPEI, Folio de Factura y adjunto de foto o PDF.',
    ],
    COLORS.emerald,
    sec5
  );

  drawModuleCard(
    'M4',
    'Módulo de Egresos (Banco, Tarjeta Directa, Retiro de Honorarios y Filtro Tarjeta)',
    'Centraliza salidas de dinero con Clientes aislados por Empresa, pagos con tarjeta, filtro específico de pagos con tarjeta y retiros de honorarios.',
    [
      'Cuenta (Banco/Efectivo), Tarjeta de Crédito o Retiro de Honorarios: Elige entre gasto operativo, cargo directo a Tarjeta (incluyendo Tarjetas Universales) o "Retiro de Honorarios / Utilidad" (descuenta banco sin inflar indirectos de oficina).',
      'Filtro "Pagos con Tarjeta de Crédito" y Clientes por Empresa: Filtra al instante todos los consumos pagados con tarjeta y consulta únicamente clientes de la Empresa activa.',
      'Retención Editable, Alerta de Presupuesto y WhatsApp OCR: Sugiere retención de contrato ajustable hasta 0%, alerta antes de exceder presupuesto y permite pegar mensajes de WhatsApp.',
    ],
    COLORS.blue,
    sec5
  );

  // Pagina 7: M5 a M10
  doc.addPage();
  drawPageHeader(sec5);

  drawModuleCard(
    'M5',
    'Control Bancario, Efectivo y Cruces entre Empresas',
    'Conciliación automática de cuentas bancarias y cajas de efectivo independientes por Empresa, préstamos depositados y cruces entre Empresas.',
    [
      'Aislamiento por Empresa y Préstamos Depositados (+): Cada cuenta pertenece a una sola Empresa. Si un préstamo se marca como depositado en efectivo o banco, suma al saldo real en "Préstamos (+)" sin inflar Ingresos operativos.',
      'Préstamos / Cruces entre Empresas y Devoluciones: Mueve dinero entre Empresas eligiendo origen/destino y liquida saldos pendientes con el botón "Devolver".',
      'Fórmula en vivo: Saldo Actual = Saldo Inicial + Ingresos (+) + Préstamos Depositados (+) - Egresos Autorizados (-) ± Traspasos/Cruces.',
    ],
    COLORS.navy,
    sec5
  );

  drawModuleCard(
    'M6',
    'Préstamos y Tarjetas de Crédito Universales (Saldo Disponible y Trazabilidad)',
    'Control total de préstamos recibidos (mostrando el saldo disponible sin asignar de cada préstamo) y tarjetas de crédito individuales o universales.',
    [
      'Tarjetas de Crédito Universales (Multi-Empresa): Activa "Tarjeta Universal" para usar una misma tarjeta en todas tus Empresas sin vincularla obligatoriamente a una cuenta bancaria.',
      'Saldo Disponible por Préstamo y Desglose "¿Hacia dónde se fue?": Visualiza en cada tarjeta de préstamo cuánto dinero queda disponible por ejercer y cuánto se asignó a cada Obra u Oficina.',
      'Abonos con atribución a Proyecto (+ Abonar): Al abonar a un préstamo o tarjeta puedes indicar a qué obra corresponde ese pago para actualizar su deuda en tiempo real.',
    ],
    COLORS.amber,
    sec5
  );

  drawModuleCard(
    'M7',
    'Centro de Notificaciones y Autorizaciones',
    'Bandeja interactiva enlazada a la campana superior, filtrada por proyectos asignados y sin registros duplicados en el historial.',
    [
      'Regla clara y modo "Solo Notificar": Los gastos de Administración pasan como "Pendiente" para aprobación del Admin; si activas "Solo Notificar" en el usuario, el gasto se aprueba al instante y solo genera aviso informativo.',
      'Privacidad por Proyecto: Los supervisores con proyectos asignados únicamente reciben notificaciones relacionadas con sus propias obras.',
    ],
    COLORS.emerald,
    sec5
  );

  drawModuleCard(
    'M8',
    'Catálogos, Clientes por Empresa, Logotipos y Zona Avanzada',
    'Administración de Clientes (aislados por Empresa), Proyectos, Contratistas/Proveedores, Cuentas, Empresas (con logo) y Conceptos.',
    [
      'Clientes independientes por Empresa: Al crear un cliente dentro de una Empresa queda fijo a ella. Si existen clientes antiguos sin Empresa, cambia arriba a "Todas (Consolidado)" para asignarles su Empresa en 1 clic.',
      'Logotipo por Empresa y Conceptos Rápidos: Sube el logo (PNG/JPG) para membretar PDFs y configura conceptos rápidos como "Universal" o por Empresa.',
      'Zona Avanzada protegida (Solo Admin): Panel colapsable al final para vaciar movimientos o borrar datos de muestra escribiendo BORRAR.',
    ],
    COLORS.blue,
    sec5
  );

  drawModuleCard(
    'M9',
    'Mi Perfil, Perfiles Rápidos Editables y Permisos Granulares',
    'Configuración personal, contraseñas y gestión avanzada del equipo con plantillas rápidas personalizables por el Admin.',
    [
      'Perfiles Rápidos Editables (Solo Admin): Pulsa "Editar perfiles rápidos" junto a la barra de plantillas para cambiar nombres, etiquetas, permisos o módulos de cualquier botón, crear nuevos perfiles rápidos o restaurar los predeterminados.',
      'Control fino y claves: Configura "Solo Notificar", "Supervisor Solo Egresos", Empresas, Proyectos Asignados y restablece contraseñas en 1 clic.',
    ],
    COLORS.navy,
    sec5
  );

  drawModuleCard(
    'M10',
    'Supabase · Base de Datos en la Nube (Exclusivo Admin)',
    'Módulo exclusivo para el Administrador con acceso directo a la plataforma en la nube, credenciales iniciales y guías prácticas.',
    [
      'Acceso directo y credenciales seguras: Botón para abrir https://supabase.com/, copiar correo/clave inicial en 1 clic (con visibilidad oculta/visible) y botón para probar la sincronización.',
      'Guías integradas para el dueño: Instrucciones paso a paso para iniciar sesión, transferir o actualizar el correo inicial a tu correo propio y activar el Plan Pro (de pago) para respaldos diarios y operación 24/7 sin pausas.',
    ],
    COLORS.emerald,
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
    'Esta herramienta funciona dentro del módulo de Egresos copiando y pegando el texto del mensaje de WhatsApp que envían desde obra (no requiere conectar un número telefónico ni bots externos). Sigue estos 5 pasos:\n1) Entra a Egresos y pulsa el botón verde "Pegar Texto WhatsApp" (arriba a la derecha del formulario).\n2) Pega el mensaje recibido (Ej.: "Factura A-1042 40 bultos cemento Obra Norte Eléctrica del Norte total $18,560.00").\n3) Haz clic en "Extraer Datos del Mensaje" para que el sistema llene automáticamente los campos reconocidos.\n4) Verifica el monto (cambia a "0%" si fue pago sin IVA), elige la Cuenta Bancaria/Caja y adjunta la foto del ticket con "Subir Foto / PDF".\n5) Guarda el egreso: quedará marcado con la etiqueta "WhatsApp OCR" y su Folio Mensual listo para copiar al banco.',
    sec6,
    'emerald'
  );

  autoTable(doc, {
    startY: y,
    head: [['Dato Detectado por WhatsApp OCR', 'Qué reconoce automáticamente del texto pegado']],
    body: [
      ['Importe / Monto', 'Cantidades con signo "$" o palabras como "total:", "monto:", "pago:", "MXN" (por defecto en modo c/IVA; ajustable a 0% Efectivo).'],
      ['Folio / Factura / Nota', 'Patrones como "Factura A-1042", "Fact. 4521", "Folio 9832", "Nota 25", "Ticket 504", "Remisión 33" o "SPEI-8821".'],
      ['Obra / Proyecto o Empresa', 'Si el mensaje incluye el nombre de una Obra o Empresa dada de alta en tus catálogos, la selecciona automáticamente.'],
      ['Contratista / Proveedor', 'Coincidencias con nombres registrados en tu catálogo de Contratistas y Proveedores.'],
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
    'Protección Contable: ¿Qué pasa si borro un Cliente, Proyecto, Contratista/Proveedor, Empresa o Cuenta con movimientos?',
    'Si intentas eliminar un registro de catálogo que ya tiene ingresos, egresos, contratos, traspasos o préstamos registrados, el sistema despliega una advertencia indicando el número exacto de movimientos ligados y ofrece el botón "Desactivar en su lugar (Recomendado)". Si decides eliminarlo de todas formas, los movimientos históricos y los saldos NO se borran ni se descuadran: conservan el nombre histórico en texto.',
    sec7,
    'warning'
  );

  drawTwoColCards(
    [
      {
        tag: 'Búsqueda Avanzada',
        title: 'Filtros Multicriterio en Tablas',
        body: 'Filtra en segundos por texto libre (concepto, No. Mov, folio de factura, contratista/proveedor, rubro, cuenta), mes calendario, día exacto, proyecto u Operación General, cliente, rango de importes (con o sin IVA) y estado.',
        accent: COLORS.blue,
      },
      {
        tag: 'Reportes Listos para Junta',
        title: 'Exportación Fiel a tus Filtros',
        body: 'Todo archivo Excel (.xlsx) o PDF (.pdf) descargado incluye exactamente los registros filtrados en pantalla, con la Empresa activa, tarjetas de resumen (KPIs), columna de Folio/Factura, subtotales y totales al pie.',
        accent: COLORS.emerald,
      },
    ],
    sec7
  );

  drawCallout(
    'Borrado Seguro de Movimientos Vinculados (Egresos, Préstamos y Traspasos)',
    'Cuando eliminas un egreso que originó un préstamo o tarjeta (o viceversa), la ventana de confirmación avisa antes de proceder para mantener ambos módulos conciliados. Si eliminas un abono o un traspaso, los saldos de préstamo o de ambas cuentas se revierten automáticamente.',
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
        body: '1. Elige la Empresa arriba y captura cobros en Ingresos (de obra u Operación General).\n2. Registra egresos desde Cuenta (Banco/Efectivo) o Cargo Directo a Tarjeta de Crédito.\n3. Si el dinero vino de un préstamo, vincúlalo en "¿Financiado con Préstamo?".\n4. Revisa Notificaciones para validar aprobaciones o corregir rechazos.\n5. Exporta reportes Excel/PDF por obra, contratista/proveedor o cuenta.',
        accent: COLORS.blue,
      },
      {
        tag: 'Checklist Diario · Dirección',
        title: 'Rol Admin (Socio / Director)',
        body: '1. Revisa la campana de Notificaciones y alertas de vencimiento de Préstamos/Tarjetas.\n2. Autoriza o rechaza egresos pendientes verificando obra, folio y cuenta.\n3. Consulta Resumen Consolidado y Bancos para ver liquidez real por Empresa y saldos entre Empresas.\n4. Entra a Proyectos para revisar Presupuesto, Retenciones y Deuda de Préstamos/Tarjetas por obra.\n5. Ajusta accesos granulares de tu equipo desde Mi Perfil > Gestión de Usuarios.',
        accent: COLORS.amber,
      },
    ],
    sec8
  );

  autoTable(doc, {
    startY: y,
    head: [['Pregunta Frecuente', 'Respuesta Oficial']],
    body: [
      ['¿Cómo hago un corte mensual o periódico de honorarios en Resumen?', 'Como Admin, entra a Resumen > bloque "Honorarios Reconocibles vs. Indirectos Reales de Oficina". Haz clic en "Realizar Corte", ponle nombre (ej. "Cierre Diciembre 2026") y guarda. Desde ese momento en modo "Periodo Actual" solo se sumará lo nuevo por reconocer, mientras "Histórico Global" conserva todo el acumulado.'],
      ['¿Cómo modifico los nombres o permisos de los Perfiles Rápidos?', 'Como Admin, entra a Mi Perfil > Gestión de Usuarios y haz clic en el botón "Editar perfiles rápidos" a la derecha de las plantillas. Ahí puedes renombrar cualquier botón, ajustar sus permisos/módulos, crear nuevos perfiles rápidos o restaurar los originales.'],
      ['¿Por qué los Clientes ya no se comparten entre Empresas?', 'Cada cliente pertenece estrictamente a su Empresa en Ingresos, Egresos, Proyectos, Préstamos y Catálogos. Si tienes clientes antiguos sin Empresa asignada, cambia el filtro superior a "Todas (Consolidado)", entra a Catálogos > Clientes y asígnales su Empresa en 1 clic.'],
      ['¿Dónde encuentro el acceso a Supabase y cómo paso al Plan Pro (de pago)?', 'Como Admin, abre el módulo "Supabase" en el menú lateral. Ahí tienes el enlace directo a https://supabase.com/, tus credenciales iniciales con botón Copiar, los pasos para cambiar el correo inicial a tu correo propio y la guía para activar el Plan Pro sin perder datos.'],
      ['¿Cómo subo proyectos que ya tengo avanzados en Excel?', 'Abre el Proyecto y haz clic en el botón verde "Importar Excel". Descarga la Plantilla Oficial (.xlsx), llena las pestañas (Presupuesto, Ingresos, Egresos, Contratistas) y súbela para cargar todo de una sola vez.'],
      ['¿Puedo descargar solo los Ingresos o solo el Estado de Cuenta de un Contratista/Proveedor?', 'Sí. Cada pestaña dentro de un Proyecto tiene sus propios botones Excel y PDF, y cada Contratista/Proveedor tiene botones individuales para exportar únicamente su estado de cuenta.'],
      ['¿Cómo creo un Supervisor de Obra que solo vea egresos de sus proyectos?', 'En Mi Perfil > Gestión de Usuarios (Solo Admin), pulsa la plantilla "Supervisor de Obra (Solo Egresos)", marca los Proyectos Asignados y guarda. Ese usuario nunca verá Ingresos, Cobros del Cliente, Utilidad, Honorarios, Resumen ni Supabase.'],
      ['¿Cómo funciona la opción "Solo Notificar" para evitar autorizar cada gasto?', 'Al editar un usuario en Mi Perfil (Solo Admin), marca "Solo Notificar (Autorización automática)". Sus egresos se aplicarán al instante en bancos y a ti solo te llegará una notificación informativa.'],
    ],
    margin: { top: 68, left: marginX, right: marginX, bottom: 52 },
    styles: { fontSize: 7.7, cellPadding: 4.8, textColor: COLORS.slate900, lineColor: COLORS.border, lineWidth: 0.5 },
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
  doc.setTextColor(...COLORS.amberBright);
  doc.text('DOCUMENTACIÓN OFICIAL DE OPERACIÓN', pageWidth - marginX - 16, y + 23, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(226, 232, 240);
  doc.text(`CDO LT - Control de proyectos · Versión 3.9 · Emitido el ${today}`, pageWidth - marginX - 16, y + 37, {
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
    const brandFooter = 'CDO LT - CONTROL DE PROYECTOS';
    doc.text(brandFooter, marginX, pageHeight - 21);
    const brandFooterW = doc.getTextWidth(brandFooter);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...COLORS.slate400);
    doc.text(' · Manual de Usuario y Especificaciones', marginX + brandFooterW + 3, pageHeight - 21);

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
  doc.save('Manual_de_Usuario_CDO_LT.pdf');
}
