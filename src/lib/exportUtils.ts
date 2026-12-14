import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface CompanyReportBranding {
  brandName?: string;
  brandLogoUrl?: string;
}

export function getCompanyReportBranding(
  company?: { name: string; logoUrl?: string } | null
): CompanyReportBranding {
  if (!company) return {};
  return {
    brandName: company.name?.trim() || undefined,
    brandLogoUrl: company.logoUrl?.trim() || undefined,
  };
}

export interface ExportColumn {
  header: string;
  key: string;
  align?: 'left' | 'right' | 'center';
  format?: 'currency' | 'number' | 'text';
  width?: number;
}

export interface TableExportConfig {
  filename: string;
  sheetName: string;
  title: string;
  subtitle?: string;
  brandName?: string;
  brandLogoUrl?: string;
  kpis?: { label: string; value: string }[];
  columns: ExportColumn[];
  rows: Record<string, string | number | boolean | null | undefined>[];
  summaryRow?: Record<string, string | number | null | undefined>;
  orientation?: 'portrait' | 'landscape';
}

export interface RecordDetailField {
  label: string;
  value: string;
  highlight?: boolean;
}

export interface RecordDetailExportConfig {
  filename: string;
  title: string;
  subtitle?: string;
  brandName?: string;
  brandLogoUrl?: string;
  statusLabel?: string;
  fields: RecordDetailField[];
  notes?: string;
}

function formatCellForPDF(
  val: string | number | boolean | null | undefined,
  format?: 'currency' | 'number' | 'text'
): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Activo' : 'Inactivo';
  if (format === 'currency' && typeof val === 'number') {
    return `$${val.toLocaleString('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (format === 'number' && typeof val === 'number') {
    return val.toLocaleString('es-MX');
  }
  return String(val);
}

function todayStamp(): string {
  return new Date().toISOString().split('T')[0];
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  const lower = dataUrl.slice(0, 40).toLowerCase();
  if (lower.includes('image/jpeg') || lower.includes('image/jpg')) return 'JPEG';
  if (lower.includes('image/webp')) return 'WEBP';
  return 'PNG';
}

function drawBrandedPdfHeader(
  doc: jsPDF,
  pageWidth: number,
  options: {
    marginX: number;
    headerHeight: number;
    brandName?: string;
    brandLogoUrl?: string;
    headline: string;
    subline?: string;
    rightLine1: string;
    rightLine2?: string;
  }
): void {
  const { marginX, headerHeight, brandName, brandLogoUrl, headline, subline, rightLine1, rightLine2 } = options;

  doc.setFillColor(8, 38, 74); // #08264A
  doc.rect(0, 0, pageWidth, headerHeight, 'F');
  doc.setFillColor(0, 171, 208); // #00ABD0
  doc.rect(0, headerHeight, pageWidth, 4, 'F');

  let textX = marginX;
  if (brandLogoUrl && brandLogoUrl.startsWith('data:image/')) {
    try {
      const boxSize = Math.min(46, headerHeight - 18);
      const boxY = (headerHeight - boxSize) / 2;
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(marginX, boxY, boxSize, boxSize, 4, 4, 'F');
      const fmt = detectImageFormat(brandLogoUrl);
      doc.addImage(brandLogoUrl, fmt, marginX + 3, boxY + 3, boxSize - 6, boxSize - 6, undefined, 'FAST');
      textX = marginX + boxSize + 12;
    } catch {
      // Fallback cleanly to text-only header if logo cannot be decoded
      textX = marginX;
    }
  }

  const maxLeftWidth = Math.max(220, pageWidth - textX - 210);
  const topLabel = brandName ? brandName.toUpperCase() : headline;
  const secondLabel = brandName ? headline : subline || '';

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  const topLines = doc.splitTextToSize(topLabel, maxLeftWidth);
  doc.text(topLines[0] || topLabel, textX, 27);

  if (secondLabel) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(226, 232, 240);
    const subLines = doc.splitTextToSize(secondLabel, maxLeftWidth);
    doc.text(subLines[0] || secondLabel, textX, 46);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(rightLine1, pageWidth - marginX, 27, { align: 'right' });
  if (rightLine2) {
    doc.text(rightLine2.slice(0, 88), pageWidth - marginX, 46, { align: 'right' });
  }
}

export function exportTableToExcel(config: TableExportConfig): void {
  const wb = XLSX.utils.book_new();
  const aoa: (string | number)[][] = [];
  const headerBrand = config.brandName
    ? `${config.brandName.toUpperCase()} · CDO LT`
    : 'CDO LT - CONTROL DE PROYECTOS';

  aoa.push([`${headerBrand} — ${config.title}`]);
  if (config.subtitle) {
    aoa.push([config.subtitle]);
  }
  aoa.push([`Generado: ${new Date().toLocaleString('es-MX')}`]);
  aoa.push([]);

  if (config.kpis && config.kpis.length > 0) {
    aoa.push(config.kpis.map((k) => k.label));
    aoa.push(config.kpis.map((k) => k.value));
    aoa.push([]);
  }

  aoa.push(config.columns.map((c) => c.header));

  config.rows.forEach((row) => {
    aoa.push(
      config.columns.map((col) => {
        const v = row[col.key];
        if (v === null || v === undefined) return '';
        if (typeof v === 'boolean') return v ? 'Activo' : 'Inactivo';
        if (typeof v === 'number') return Number(v.toFixed(2));
        return String(v);
      })
    );
  });

  if (config.summaryRow) {
    aoa.push(
      config.columns.map((col) => {
        const v = config.summaryRow?.[col.key];
        if (v === null || v === undefined) return '';
        if (typeof v === 'number') return Number(v.toFixed(2));
        return String(v);
      })
    );
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = config.columns.map((c) => ({
    wch: c.width || Math.max(c.header.length + 4, 16),
  }));

  const safeSheet = config.sheetName.replace(/[\\/?*[\]]/g, '').slice(0, 31) || 'Datos';
  XLSX.utils.book_append_sheet(wb, ws, safeSheet);
  XLSX.writeFile(wb, `${config.filename}_${todayStamp()}.xlsx`);
}

export function exportTableToPDF(config: TableExportConfig): void {
  const orientation = config.orientation || (config.columns.length > 6 ? 'landscape' : 'portrait');
  const doc = new jsPDF({ orientation, unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const footerBrand = config.brandName
    ? `${config.brandName} · CDO LT`
    : 'CDO LT - Control de proyectos';

  drawBrandedPdfHeader(doc, pageWidth, {
    marginX: 32,
    headerHeight: 64,
    brandName: config.brandName,
    brandLogoUrl: config.brandLogoUrl,
    headline: config.brandName ? config.title : 'CDO LT - CONTROL DE PROYECTOS',
    subline: config.brandName ? undefined : config.title,
    rightLine1: `Fecha: ${new Date().toLocaleString('es-MX')}`,
    rightLine2: config.subtitle,
  });

  let startY = 86;

  // Optional KPIs strip
  if (config.kpis && config.kpis.length > 0) {
    const gap = 8;
    const count = config.kpis.length;
    const cardW = (pageWidth - 64 - gap * (count - 1)) / count;
    config.kpis.forEach((kpi, idx) => {
      const x = 32 + idx * (cardW + gap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, startY, cardW, 42, 4, 4, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(kpi.label.toUpperCase(), x + 8, startY + 14);

      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(kpi.value, x + 8, startY + 32);
    });
    startY += 56;
  }

  const head = [config.columns.map((c) => c.header)];
  const body = config.rows.map((row) =>
    config.columns.map((col) => formatCellForPDF(row[col.key], col.format))
  );

  const foot = config.summaryRow
    ? [
        config.columns.map((col) =>
          formatCellForPDF(config.summaryRow?.[col.key], col.format)
        ),
      ]
    : undefined;

  const columnStyles: Record<number, { halign: 'left' | 'right' | 'center' }> = {};
  config.columns.forEach((col, i) => {
    columnStyles[i] = {
      halign: col.align || (col.format === 'currency' || col.format === 'number' ? 'right' : 'left'),
    };
  });

  autoTable(doc, {
    startY,
    head,
    body,
    foot,
    margin: { left: 32, right: 32, bottom: 36 },
    styles: {
      fontSize: 8,
      cellPadding: 5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [8, 38, 74],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `Página ${data.pageNumber} de ${pageCount} · ${footerBrand}`,
        pageWidth - 32,
        doc.internal.pageSize.getHeight() - 16,
        { align: 'right' }
      );
    },
  });

  doc.save(`${config.filename}_${todayStamp()}.pdf`);
}

export function exportRecordDetailToPDF(config: RecordDetailExportConfig): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();

  drawBrandedPdfHeader(doc, pageWidth, {
    marginX: 36,
    headerHeight: 68,
    brandName: config.brandName,
    brandLogoUrl: config.brandLogoUrl,
    headline: config.brandName ? config.title : 'CDO LT - CONTROL DE PROYECTOS',
    subline: config.brandName ? undefined : config.title,
    rightLine1: `Emitido: ${new Date().toLocaleString('es-MX')}`,
    rightLine2: config.statusLabel ? `Estado: ${config.statusLabel}` : undefined,
  });

  let y = 92;
  if (config.subtitle) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(config.subtitle, 36, y);
    y += 18;
  }

  autoTable(doc, {
    startY: y,
    head: [['Campo', 'Detalle del Registro']],
    body: config.fields.map((f) => [f.label, f.value || '—']),
    margin: { left: 36, right: 36 },
    styles: {
      fontSize: 9.5,
      cellPadding: 8,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [8, 38, 74],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 180, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: 'auto' },
    },
  });

  if (config.notes) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || y + 200;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text('Observaciones / Notas:', 36, finalY + 24);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text(doc.splitTextToSize(config.notes, pageWidth - 72), 36, finalY + 40);
  }

  doc.save(`${config.filename}_${todayStamp()}.pdf`);
}

export function exportRecordDetailToExcel(config: RecordDetailExportConfig): void {
  const wb = XLSX.utils.book_new();
  const headerBrand = config.brandName
    ? `${config.brandName.toUpperCase()} · CDO LT`
    : 'CDO LT - CONTROL DE PROYECTOS';
  const aoa: string[][] = [
    [`${headerBrand} — ${config.title}`],
    [config.subtitle || ''],
    [`Generado: ${new Date().toLocaleString('es-MX')}`],
    config.statusLabel ? [`Estado: ${config.statusLabel}`] : [],
    [],
    ['Campo', 'Valor'],
    ...config.fields.map((f) => [f.label, f.value || '—']),
  ];
  if (config.notes) {
    aoa.push(['Notas', config.notes]);
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 28 }, { wch: 48 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Ficha');
  XLSX.writeFile(wb, `${config.filename}_${todayStamp()}.xlsx`);
}

export interface ProjectReportSection {
  sheetName: string;
  title: string;
  columns: ExportColumn[];
  rows: Record<string, string | number | boolean | null | undefined>[];
  summaryRow?: Record<string, string | number | null | undefined>;
}

export interface ProjectFullReportConfig {
  filename: string;
  projectName: string;
  subtitle: string;
  statusLabel: string;
  brandName?: string;
  brandLogoUrl?: string;
  infoFields: RecordDetailField[];
  kpis: { label: string; value: string }[];
  sections: ProjectReportSection[];
}

export function exportProjectReportToExcel(config: ProjectFullReportConfig): void {
  const wb = XLSX.utils.book_new();
  const headerBrand = config.brandName
    ? `${config.brandName.toUpperCase()} · CDO LT`
    : 'CDO LT - CONTROL DE PROYECTOS';

  // Sheet 1: Resumen Ejecutivo del Proyecto
  const resumenAoa: (string | number)[][] = [
    [`${headerBrand} — EXPEDIENTE DE PROYECTO`],
    [config.projectName],
    [config.subtitle],
    [`Estado: ${config.statusLabel} · Generado: ${new Date().toLocaleString('es-MX')}`],
    [],
    ['INDICADORES FINANCIEROS DEL PROYECTO'],
    config.kpis.map((k) => k.label),
    config.kpis.map((k) => k.value),
    [],
    ['DATOS GENERALES'],
    ['Campo', 'Detalle'],
    ...config.infoFields.map((f) => [f.label, f.value || '—']),
  ];
  const wsResumen = XLSX.utils.aoa_to_sheet(resumenAoa);
  wsResumen['!cols'] = [{ wch: 28 }, { wch: 36 }, { wch: 24 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen Proyecto');

  // Detail sheets (Presupuesto, Ingresos, Egresos, Contratistas, Préstamos)
  config.sections.forEach((sec) => {
    const aoa: (string | number)[][] = [
      [`${config.projectName} — ${sec.title}`],
      [`Generado: ${new Date().toLocaleString('es-MX')}`],
      [],
      sec.columns.map((c) => c.header),
    ];

    sec.rows.forEach((row) => {
      aoa.push(
        sec.columns.map((col) => {
          const v = row[col.key];
          if (v === null || v === undefined) return '';
          if (typeof v === 'boolean') return v ? 'Activo' : 'Inactivo';
          if (typeof v === 'number') return Number(v.toFixed(2));
          return String(v);
        })
      );
    });

    if (sec.summaryRow) {
      aoa.push(
        sec.columns.map((col) => {
          const v = sec.summaryRow?.[col.key];
          if (v === null || v === undefined) return '';
          if (typeof v === 'number') return Number(v.toFixed(2));
          return String(v);
        })
      );
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = sec.columns.map((c) => ({
      wch: c.width || Math.max(c.header.length + 4, 15),
    }));
    const safeName = sec.sheetName.replace(/[\\/?*[\]]/g, '').slice(0, 31) || 'Detalle';
    XLSX.utils.book_append_sheet(wb, ws, safeName);
  });

  XLSX.writeFile(wb, `${config.filename}_${todayStamp()}.xlsx`);
}

export function exportProjectReportToPDF(config: ProjectFullReportConfig): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const footerBrand = config.brandName
    ? `${config.brandName} · Expediente de Proyecto`
    : 'CDO LT - Control de proyectos';

  drawBrandedPdfHeader(doc, pageWidth, {
    marginX: 32,
    headerHeight: 66,
    brandName: config.brandName,
    brandLogoUrl: config.brandLogoUrl,
    headline: `EXPEDIENTE DE PROYECTO · ${config.projectName}`,
    subline: config.subtitle.slice(0, 110),
    rightLine1: `Generado: ${new Date().toLocaleString('es-MX')}`,
    rightLine2: `Estado: ${config.statusLabel}`,
  });

  let cursorY = 86;

  // KPI strip
  if (config.kpis.length > 0) {
    const gap = 8;
    const count = config.kpis.length;
    const cardW = (pageWidth - 64 - gap * (count - 1)) / count;
    config.kpis.forEach((kpi, idx) => {
      const x = 32 + idx * (cardW + gap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, cursorY, cardW, 44, 4, 4, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(kpi.label.toUpperCase(), x + 8, cursorY + 14);

      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(kpi.value, x + 8, cursorY + 33);
    });
    cursorY += 58;
  }

  // General Info compact table
  const infoPairs: string[][] = [];
  for (let i = 0; i < config.infoFields.length; i += 2) {
    const a = config.infoFields[i];
    const b = config.infoFields[i + 1];
    infoPairs.push([
      a ? a.label : '',
      a ? a.value || '—' : '',
      b ? b.label : '',
      b ? b.value || '—' : '',
    ]);
  }

  autoTable(doc, {
    startY: cursorY,
    body: infoPairs,
    margin: { left: 32, right: 32 },
    styles: {
      fontSize: 8,
      cellPadding: 4.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 120 },
      1: { cellWidth: 'auto' },
      2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 120 },
      3: { cellWidth: 'auto' },
    },
  });

  cursorY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || cursorY + 60) + 18;

  // Sections
  config.sections.forEach((sec) => {
    if (cursorY > pageHeight - 100) {
      doc.addPage();
      cursorY = 40;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(8, 38, 74);
    doc.text(`${sec.title} (${sec.rows.length})`, 32, cursorY);
    cursorY += 8;

    const columnStyles: Record<number, { halign: 'left' | 'right' | 'center' }> = {};
    sec.columns.forEach((col, i) => {
      columnStyles[i] = {
        halign: col.align || (col.format === 'currency' || col.format === 'number' ? 'right' : 'left'),
      };
    });

    const body =
      sec.rows.length > 0
        ? sec.rows.map((row) =>
            sec.columns.map((col) => formatCellForPDF(row[col.key], col.format))
          )
        : [sec.columns.map((_, idx) => (idx === 0 ? 'Sin registros en esta sección' : ''))];

    const foot =
      sec.summaryRow && sec.rows.length > 0
        ? [
            sec.columns.map((col) =>
              formatCellForPDF(sec.summaryRow?.[col.key], col.format)
            ),
          ]
        : undefined;

    autoTable(doc, {
      startY: cursorY,
      head: [sec.columns.map((c) => c.header)],
      body,
      foot,
      margin: { left: 32, right: 32, bottom: 32 },
      styles: {
        fontSize: 7.5,
        cellPadding: 4.5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.5,
      },
      headStyles: {
        fillColor: [8, 38, 74],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.5,
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles,
    });

    cursorY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || cursorY + 80) + 20;
  });

  // Footer page numbers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Página ${i} de ${totalPages} · ${footerBrand}`,
      pageWidth - 32,
      pageHeight - 14,
      { align: 'right' }
    );
  }

  doc.save(`${config.filename}_${todayStamp()}.pdf`);
}
