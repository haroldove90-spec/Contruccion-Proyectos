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
  rose: [225, 29, 72] as RGB,
  roseLight: [255, 241, 242] as RGB,
  slate900: [15, 23, 42] as RGB,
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

  drawPoly(
    [
      [22, 102],
      [48, 18],
      [68, 18],
      [42, 102],
    ],
    variant === 'dark-bg' ? COLORS.white : COLORS.slate900
  );
  drawPoly(
    [
      [48, 18],
      [104, 18],
      [94, 36],
      [56, 36],
    ],
    variant === 'dark-bg' ? COLORS.amberBright : COLORS.amber
  );
  drawPoly(
    [
      [51, 48],
      [104, 48],
      [94, 66],
      [58, 66],
    ],
    COLORS.blue
  );
  drawPoly(
    [
      [40, 78],
      [106, 78],
      [96, 96],
      [33, 96],
    ],
    variant === 'dark-bg' ? COLORS.slate400 : COLORS.slate700
  );

  const accent = variant === 'dark-bg' ? COLORS.amberBright : COLORS.amber;
  doc.setFillColor(...accent);
  doc.circle(x + 106 * s, y + 18 * s, 6 * s, 'F');
}

export function buildClientUpdateReportPDFDocument(): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });

  doc.setProperties({
    title: 'Reporte de Actualizacion v3.4 y Guia Rapida - Proyectos Construcciones',
    subject: 'Resumen de mejoras implementadas y guia sencilla paso a paso para el cliente',
    author: 'Proyectos Construcciones',
    creator: 'Plataforma CDO v3.4',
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
    doc.setFontSize(9.2);
    doc.setTextColor(...COLORS.white);
    doc.text('PROYECTOS CONSTRUCCIONES', marginX + 29, 21.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(251, 191, 36);
    doc.text('REPORTE DE ACTUALIZACION · VERSION 3.4', marginX + 29, 32.5);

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
    doc.setFontSize(8.6);
    const introLines = doc.splitTextToSize(whatChanged, contentWidth - 28);
    doc.setFontSize(8.3);
    const stepLinesArr = steps.map((s) => doc.splitTextToSize(s, contentWidth - 46));
    const stepsHeight = stepLinesArr.reduce((sum, ls) => sum + ls.length * 11.8 + 5, 0);
    const boxH = 38 + introLines.length * 12 + 16 + stepsHeight + 10;

    ensureSpace(boxH + 12, headerLabel);

    doc.setFillColor(...COLORS.white);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.75);
    doc.roundedRect(marginX, y, contentWidth, boxH, 7, 7, 'FD');

    doc.setFillColor(...accent);
    doc.roundedRect(marginX, y, 5, boxH, 2.5, 2.5, 'F');

    doc.setFillColor(...accent);
    doc.roundedRect(marginX + 14, y + 10, 56, 16, 4, 4, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.white);
    doc.text(badge, marginX + 42, y + 20.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.8);
    doc.setTextColor(...COLORS.navy);
    doc.text(title, marginX + 78, y + 21.5);

    let cy = y + 38;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(...COLORS.slate700);
    doc.text(introLines, marginX + 15, cy);
    cy += introLines.length * 12 + 6;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.1);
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
      doc.setFontSize(8.3);
      doc.setTextColor(...COLORS.slate900);
      doc.text(lines, marginX + 34, cy);
      cy += lines.length * 11.8 + 5;
    });

    y += boxH + 12;
  };

  // =========================================================================
  // PAGINA 1: ENCABEZADO EJECUTIVO + RESUMEN DE CAMBIOS Y CORRECCIONES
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

  // Logo + etiqueta
  doc.setFillColor(...COLORS.white);
  doc.roundedRect(marginX, 24, 198, 44, 7, 7, 'F');
  drawBrandMark(doc, marginX + 10, 31, 30, 'light-bg');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.slate900);
  doc.text('PROYECTOS', marginX + 48, 45);
  doc.setFontSize(7.2);
  doc.setTextColor(...COLORS.amber);
  doc.text('CONSTRUCCIONES', marginX + 48, 56);

  doc.setFillColor(245, 158, 11);
  doc.roundedRect(pageWidth - marginX - 150, 31, 150, 20, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.navyDeep);
  doc.text('ACTUALIZACION OFICIAL v3.4', pageWidth - marginX - 75, 44, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19.5);
  doc.setTextColor(...COLORS.white);
  doc.text('REPORTE DE MEJORAS Y GUIA RAPIDA', marginX, 102);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(226, 232, 240);
  const subtitleLines = doc.splitTextToSize(
    'Resumen claro de todas las mejoras solicitadas (incluyendo Unidades de Negocio, Prestamos y Cruces entre Unidades con cuenta origen/destino, retenciones editables y control presupuestal) con guia sencilla.',
    contentWidth
  );
  doc.text(subtitleLines, marginX, 122);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(251, 191, 36);
  doc.text(`Emitido el ${today}   |   Sistema CDO v3.4   |   Manual PDF actualizado incluido`, marginX, 160);

  y = 200;

  // Caja de Correccion Tecnica en lenguaje sencillo
  doc.setFillColor(...COLORS.emeraldLight);
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.8);
  doc.roundedRect(marginX, y, contentWidth, 62, 6, 6, 'FD');
  doc.setFillColor(...COLORS.emerald);
  doc.roundedRect(marginX, y, 5, 62, 2.5, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(6, 95, 70);
  doc.text('CORRECCION RESUELTA: ERROR AL GUARDAR Y SINCRONIZAR EN LA NUBE', marginX + 15, y + 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(...COLORS.slate700);
  const fixText = doc.splitTextToSize(
    'Se corrigio el permiso en la base de datos que impedia guardar egresos y mostraba "No se pudo sincronizar con Supabase". A partir de esta version, todos tus ingresos, egresos, presupuestos, adicionales y contratos se guardan y sincronizan al instante en todos tus dispositivos.',
    contentWidth - 28
  );
  doc.text(fixText, marginX + 15, y + 32);
  y += 76;

  // Tabla Resumen de las 4 Mejoras
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...COLORS.navy);
  doc.text('QUE SE IMPLEMENTO EN ESTA ACTUALIZACION (RESUMEN RAPIDO)', marginX, y);
  y += 10;

  autoTable(doc, {
    startY: y,
    head: [['No.', 'Solicitud del Cliente', 'Donde lo encuentras en la App']],
    body: [
      [
        '1',
        'Presupuesto desglosado por rubro y alertas antes de gastar de mas',
        'Proyectos > Editar / Presupuesto y pestana "Presupuesto y Adicionales" + Alerta en vivo al capturar Egresos.',
      ],
      [
        '2',
        'Agregar Adicionales (+) y Deductivas (-) al presupuesto del proyecto sin borrar el original',
        'Proyectos > boton "+ Adicional / Deductiva" o pestana "Presupuesto y Adicionales".',
      ],
      [
        '3',
        'Modificar contratos de contratistas cuando haya trabajos extras o descuentos',
        'Proyectos > pestana "Contratistas y Saldos" > boton "+ Adic./Ded." en cada contrato.',
      ],
      [
        '4',
        'Folio alfanumerico mensual para cruzar facil contra el estado de cuenta bancario',
        'Se genera solo al guardar Ingresos (I2612-001) y Egresos (E2612-001). Visible y copiable en 1 clic en toda la App.',
      ],
      [
        '5',
        'Retencion editable en cada pago a contratista (incluye dejar en 0%) + Real vs. Teorica al cierre',
        'Egresos (bloque Retencion de este pago) + Proyectos > Contratistas y Saldos + Catalogos > Edo. de Cuenta Global.',
      ],
      [
        '6',
        'Cuentas independientes y concepto unificado de "Unidad de Negocio" en toda la App',
        'Selector superior (una Unidad o Consolidado Grupo), Catalogos > Unidades de Negocio, Ingresos, Egresos y Prestamos.',
      ],
      [
        '7',
        'Prestamos y Cruces entre Unidades de Negocio (eligiendo cuenta origen y destino + control de saldo y devolucion)',
        'Control Bancario > boton "Prestamo / Cruce entre Unidades" y acceso directo "Cruce Unidades" en Resumen.',
      ],
    ],
    margin: { top: 64, left: marginX, right: marginX, bottom: 52 },
    styles: {
      fontSize: 8.2,
      cellPadding: 5.5,
      textColor: COLORS.slate900,
      lineColor: COLORS.border,
      lineWidth: 0.5,
    },
    headStyles: { fillColor: COLORS.navy, textColor: COLORS.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: COLORS.slate50 },
    columnStyles: {
      0: { cellWidth: 28, halign: 'center', fontStyle: 'bold', textColor: COLORS.amber },
      1: { cellWidth: 225, fontStyle: 'bold', textColor: COLORS.navy },
      2: { cellWidth: 'auto' },
    },
  });
  y = getFinalY(y + 200) + 18;

  // Bloque 1
  drawFeatureBlock(
    'MEJORA 1',
    'Presupuesto por Rubro y Alertas Antes de Gastar de Mas',
    'Ahora puedes dividir el presupuesto de cada obra por categoria (Materiales, Mano de Obra, Subcontratos, Maquinaria, Fletes e Indirectos) y el sistema te avisa con semaforo de colores antes de pasarte.',
    [
      'Entra a Proyectos, abre la obra y haz clic en "Editar / Presupuesto".',
      'Llena el monto que planeas gastar en cada rubro (puedes presionar "Sumar rubros" para que calcule el total automatico) y guarda.',
      'Cuando entres a la pestana "Presupuesto y Adicionales" veras una barra de color por cada rubro: Verde (bien), Amarillo (llevas mas del 80%) y Rojo (te pasaste).',
      'Al capturar un Egreso nuevo, apenas elijas la Obra y el Rubro, el sistema te mostrara un aviso inmediato con cuanto te queda disponible antes de guardar.',
    ],
    COLORS.amber,
    'Guia Rapida v3.4 · Mejoras 1 a 7'
  );

  // Bloque 2
  drawFeatureBlock(
    'MEJORA 2',
    'Adicionales (+) y Deductivas (-) al Proyecto',
    'Ya no tienes que sobrescribir el precio original de la obra ni tu presupuesto base. Ahora queda el historial limpio de lo que se sumo o se resto con fecha y motivo.',
    [
      'Abre tu obra en Proyectos y pulsa el boton "+ Adicional / Deductiva" (o entra a la pestana "Presupuesto y Adicionales").',
      'Elige si el ajuste afecta al "Valor Venta Cliente" (lo que cobras) o al "Presupuesto Costo Obra" (lo que gastas, eligiendo opcionalmente el rubro).',
      'Selecciona Adicional (+) si suma dinero o Deductiva (-) si resta, escribe el concepto y el monto, y guarda.',
      'El sistema conserva tu Monto Base intacto y te muestra en vivo el Monto Vigente actualizado.',
    ],
    COLORS.blue,
    'Guia Rapida v3.4 · Mejoras 1 a 7'
  );

  // Bloque 3
  drawFeatureBlock(
    'MEJORA 3',
    'Contratos de Contratistas Modificables (Sin Alterar Pagos Pasados)',
    'Si un contratista realiza un trabajo extra o se le aplica un descuento, puedes ajustar su contrato en segundos sin borrar el contrato inicial y SIN que se cambie lo que ya le retuviste en pagos anteriores.',
    [
      'Abre la obra en Proyectos y entra a la pestana "Contratistas y Saldos".',
      'Ubica al contratista y haz clic en el boton "+ Adic./Ded." de su contrato.',
      'Elige si es Adicional (+) o Deductiva (-), escribe la descripcion del trabajo extra o descuento, captura el monto y guarda.',
      'Se actualiza el Contrato Vigente y el Saldo Por Pagar respetando al centavo las retenciones reales que ya aplicaste antes.',
    ],
    COLORS.emerald,
    'Guia Rapida v3.4 · Mejoras 1 a 7'
  );

  // Bloque 4
  drawFeatureBlock(
    'MEJORA 4',
    'Folio Mensual para Cruzar Movimientos con tu Banco',
    'Cada Ingreso y cada Egreso recibe un codigo corto automatico con letra, anio, mes y consecutivo mensual que se reinicia a 001 al iniciar cada mes. Ejemplo: E2612-001 (primer egreso de diciembre 2026) o I2612-001 (primer ingreso de diciembre 2026).',
    [
      'Registra normalmente tu Ingreso o Egreso. Al guardar, aparecera un cuadro con el Folio Mensual y un boton "Copiar Folio Banco".',
      'Haz clic en ese boton para copiar el codigo (por ejemplo E2612-004).',
      'Cuando hagas tu transferencia bancaria (SPEI), pega ese folio en el campo "Concepto" o "Referencia" de tu banco.',
      'Al revisar tu estado de cuenta bancario, solo busca ese codigo en el buscador de Control Bancario, Ingresos, Egresos o Proyectos para ubicar el movimiento al instante.',
    ],
    COLORS.navy,
    'Guia Rapida v3.4 · Mejoras 1 a 7'
  );

  // Bloque 5 (v3.2)
  drawFeatureBlock(
    'MEJORA 5',
    'Retencion Editable en Cada Pago a Contratista (Real vs. Teorica)',
    'Igual que en tu Excel, ahora cada pago a un contratista sugiere automaticamente el % de retencion del contrato (ej. 5%), pero puedes cambiarlo a otro porcentaje, monto fijo en pesos o dejarlo en 0% ($0) cuando no quieras retenerle ese pago. Del banco sale solo el monto neto y tus pagos pasados nunca se sobrescriben.',
    [
      'Entra a Egresos, selecciona la Obra y el Contratista, y escribe el importe bruto de la estimacion (ej. $20,000).',
      'Aparecera el recuadro "Retencion / Fondo de Garantia de este Pago" prellenado con el % del contrato (ej. 5% = -$1,000, y veras: Sale del Banco = $19,000).',
      'Si en ese pago NO le quieres retener, haz clic en "Dejar en 0% ($0)" (o escribe otro % / monto manual). Si despues editas el pago o agregas Adicionales/Deductivas al contrato, lo que ya retuviste NO se borra ni se recalcula.',
      'En Proyectos > Contratistas y Saldos veras siempre "Retenido Real" (suma exacta de lo que realmente le retuviste) comparado contra la "Retencion Teorica" del contrato. Si no coinciden, aparece una alerta amarilla indicando la diferencia exacta y cuantos pagos quedaron en 0% o manuales.',
    ],
    COLORS.rose,
    'Guia Rapida v3.4 · Mejoras 1 a 7'
  );

  // Bloque 6 (v3.3 -> v3.4)
  drawFeatureBlock(
    'MEJORA 6',
    'Unidades de Negocio Independientes y Filtros de Analisis',
    'Toda la plataforma utiliza ahora el concepto "Unidad de Negocio" (ej. Exar para construccion y Zapino para muebles). Cada Unidad opera con sus propias cuentas bancarias, personales o cajas de efectivo totalmente independientes.',
    [
      'En Catalogos > Unidades de Negocio da de alta cada linea o giro que manejes (ej. Exar, Zapino), y en Control Bancario crea sus cuentas (bancos, efectivo o cuentas a tu nombre) asignandolas a su Unidad.',
      'En el selector superior elige una Unidad especifica (para ver solo esa Unidad) o "Consolidado Grupo" (para ver todas juntas).',
      'Al capturar un Ingreso, Egreso o Prestamo en una Unidad de Negocio, el menu de cuentas muestra UNICAMENTE las cuentas que pertenecen a esa Unidad.',
      'En Resumen, Proyectos, Control Bancario y reportes Excel/PDF puedes analizar una sola Unidad o el Consolidado completo en 1 clic.',
    ],
    COLORS.blue,
    'Guia Rapida v3.4 · Mejoras 1 a 7'
  );

  // Bloque 7 (NUEVO v3.4)
  drawFeatureBlock(
    'MEJORA 7',
    'Prestamos y Cruces entre Unidades de Negocio (Ej. Zapino -> Exar)',
    'Ahora puedes registrar prestamos o cruces de dinero entre distintas Unidades de Negocio eligiendo exactamente de que cuenta sale y a que cuenta entra, sin distorsionar tus Ingresos ni tus Gastos operativos, y llevando el saldo exacto de quien le debe a quien.',
    [
      'Entra a "Control Bancario y Efectivo" y pulsa el boton "Prestamo / Cruce entre Unidades" (o usa el acceso rapido "Cruce Unidades" desde Resumen).',
      'En "1. Origen" elige la Unidad de Negocio que presta (ej. Zapino) y la cuenta exacta de donde sale (ej. Efectivo Zapino).',
      'En "2. Destino" elige la Unidad que recibe (ej. Exar) y la cuenta exacta a donde entra (ej. Efectivo Exar, cuenta a tu nombre o cuenta de la constructora), captura el monto (ej. $30,000) y guarda.',
      'Al instante se descuenta de la cuenta origen, se suma en la cuenta destino y aparece en "Prestamos y Saldos entre Unidades" (ej. Exar debe $30,000 a Zapino). Cuando se pague de regreso, pulsa "Devolver" para liquidarlo parcial o totalmente.',
    ],
    COLORS.emerald,
    'Guia Rapida v3.4 · Mejoras 1 a 7'
  );

  // =========================================================================
  // CIERRE: GUIA RAPIDA DEL DIA A DIA (RESUMEN DE 5 REGLAS SIMPLES)
  // =========================================================================
  ensureSpace(165, 'Resumen Rapido para el Dia a Dia');

  doc.setFillColor(...COLORS.slate50);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.8);
  doc.roundedRect(marginX, y, contentWidth, 124, 7, 7, 'FD');

  doc.setFillColor(...COLORS.navy);
  doc.roundedRect(marginX, y, contentWidth, 26, 7, 7, 'F');
  doc.rect(marginX, y + 18, contentWidth, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.4);
  doc.setTextColor(251, 191, 36);
  doc.text('TU RUTINA DIARIA EN 5 PASOS SIMPLES', marginX + 14, y + 16.5);

  const quickTips = [
    '1. Elige arriba tu Unidad de Negocio (ej. Exar o Zapino) o Consolidado Grupo: cada Unidad muestra solo sus propias cuentas.',
    '2. Si una Unidad le presta a otra (ej. Zapino -> Exar): usa "Prestamo / Cruce entre Unidades" en Control Bancario y lleva el saldo.',
    '3. Al iniciar una obra: llena su Presupuesto por Rubro una sola vez en Proyectos > Editar / Presupuesto.',
    '4. Al pagar a un contratista: revisa o ajusta la retencion (o pon 0%) y guarda; copia el Folio Mensual para tu SPEI.',
    '5. Si hay cambios en obra o contratistas: usa "+ Adicional / Deductiva" sin miedo, tus retenciones pasadas quedan intactas.',
  ];

  let ty = y + 42;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(...COLORS.slate900);
  quickTips.forEach((tip) => {
    doc.text(tip, marginX + 14, ty);
    ty += 16;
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
    doc.text('PROYECTOS CONSTRUCCIONES · REPORTE DE ACTUALIZACION v3.4', marginX, pageHeight - 20);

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
  doc.save('Reporte_Actualizacion_v3.4_Guia_Cliente.pdf');
}
