import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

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

export function exportTableToExcel(config: TableExportConfig): void {
  const wb = XLSX.utils.book_new();
  const aoa: (string | number)[][] = [];

  aoa.push([`PROYECTOS CONSTRUCCIONES · CDO — ${config.title}`]);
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

  // Header band
  doc.setFillColor(11, 37, 69); // #0B2545
  doc.rect(0, 0, pageWidth, 64, 'F');
  doc.setFillColor(245, 158, 11); // amber-500
  doc.rect(0, 64, pageWidth, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('PROYECTOS CONSTRUCCIONES · CDO', 32, 28);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(config.title, 32, 46);

  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(`Fecha: ${new Date().toLocaleString('es-MX')}`, pageWidth - 32, 28, {
    align: 'right',
  });
  if (config.subtitle) {
    doc.text(config.subtitle.slice(0, 90), pageWidth - 32, 46, { align: 'right' });
  }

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
      fillColor: [11, 37, 69],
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
        `Página ${data.pageNumber} de ${pageCount} · CDO Control Financiero`,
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

  doc.setFillColor(11, 37, 69);
  doc.rect(0, 0, pageWidth, 68, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 68, pageWidth, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('PROYECTOS CONSTRUCCIONES · CDO', 36, 28);

  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'normal');
  doc.text(config.title, 36, 48);

  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(`Emitido: ${new Date().toLocaleString('es-MX')}`, pageWidth - 36, 28, {
    align: 'right',
  });
  if (config.statusLabel) {
    doc.text(`Estado: ${config.statusLabel}`, pageWidth - 36, 48, { align: 'right' });
  }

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
      fillColor: [11, 37, 69],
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
  const aoa: string[][] = [
    [`PROYECTOS CONSTRUCCIONES · CDO — ${config.title}`],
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
  infoFields: RecordDetailField[];
  kpis: { label: string; value: string }[];
  sections: ProjectReportSection[];
}

export function exportProjectReportToExcel(config: ProjectFullReportConfig): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Resumen Ejecutivo del Proyecto
  const resumenAoa: (string | number)[][] = [
    [`PROYECTOS CONSTRUCCIONES · CDO — EXPEDIENTE DE PROYECTO`],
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

  // Detail sheets (Ingresos, Egresos, Préstamos)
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

  // Header band
  doc.setFillColor(11, 37, 69);
  doc.rect(0, 0, pageWidth, 66, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 66, pageWidth, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`EXPEDIENTE DE PROYECTO · ${config.projectName}`, 32, 28);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(config.subtitle.slice(0, 110), 32, 47);

  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(`Generado: ${new Date().toLocaleString('es-MX')}`, pageWidth - 32, 28, {
    align: 'right',
  });
  doc.text(`Estado: ${config.statusLabel}`, pageWidth - 32, 47, { align: 'right' });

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
    doc.setTextColor(11, 37, 69);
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
        fillColor: [11, 37, 69],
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
      `Página ${i} de ${totalPages} · CDO Expediente de Proyecto`,
      pageWidth - 32,
      pageHeight - 14,
      { align: 'right' }
    );
  }

  doc.save(`${config.filename}_${todayStamp()}.pdf`);
}
