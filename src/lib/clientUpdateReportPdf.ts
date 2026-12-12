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
    title: 'Reporte de Actualizacion v3.5 y Guia Rapida - Proyectos Construcciones',
    subject: 'Resumen de mejoras implementadas v3.5 y guia sencilla paso a paso para el cliente',
    author: 'Proyectos Construcciones',
    creator: 'Plataforma CDO v3.5',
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
    doc.text('REPORTE DE ACTUALIZACION · VERSION 3.5', marginX + 29, 32.5);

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
    doc.setFontSize(10.5);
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
  // PAGINA 1: ENCABEZADO EJECUTIVO + RESUMEN DE CAMBIOS v3.5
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
  doc.text('ACTUALIZACION OFICIAL v3.5', pageWidth - marginX - 75, 44, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(...COLORS.white);
  doc.text('REPORTE DE MEJORAS v3.5 Y GUIA RAPIDA', marginX, 102);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.4);
  doc.setTextColor(226, 232, 240);
  const subtitleLines = doc.splitTextToSize(
    'Resumen completo de los 15 puntos revisados: Empresa fija en formularios, Zona Avanzada protegida, Prestamos depositados a cuenta y Tarjetas trazables por obra, Contratistas/Proveedores con sincronizacion de presupuesto y Permisos Granulares por usuario.',
    contentWidth
  );
  doc.text(subtitleLines, marginX, 122);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(251, 191, 36);
  doc.text(`Emitido el ${today}   |   Sistema CDO v3.5   |   Manual PDF actualizado incluido`, marginX, 160);

  y = 196;

  // Nota importante sobre publicacion en produccion y logo pendiente
  doc.setFillColor(...COLORS.amberLight);
  doc.setDrawColor(252, 211, 77);
  doc.setLineWidth(0.8);
  doc.roundedRect(marginX, y, contentWidth, 64, 6, 6, 'FD');
  doc.setFillColor(...COLORS.amber);
  doc.roundedRect(marginX, y, 5, 64, 2.5, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(146, 64, 14);
  doc.text('NOTAS IMPORTANTES: FOLIOS MENSUALES (PUBLICACION v3.5) Y LOGOTIPO', marginX + 15, y + 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...COLORS.slate700);
  const noteText = doc.splitTextToSize(
    '1) Folios 1, 2, 3 vs I2603-001: En tus capturas aparecia v2.7 porque tu enlace web aun no se habia republicado. Al publicar esta version v3.5 y ejecutar el SQL, veras automaticamente los folios mensuales (I2603-001 / E2603-001) y todas estas mejoras.\n2) Logotipo y Nombre Comercial (Punto 7): Se mantiene en pausa hasta que nos envies tu logo y nombre definitivo.',
    contentWidth - 28
  );
  doc.text(noteText, marginX + 15, y + 30);
  y += 78;

  // Tabla Resumen de los puntos implementados en v3.5
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.3);
  doc.setTextColor(...COLORS.navy);
  doc.text('RESUMEN DE CAMBIOS IMPLEMENTADOS EN VERSION 3.5', marginX, y);
  y += 10;

  autoTable(doc, {
    startY: y,
    head: [['Punto', 'Mejora / Solicitud Implementada', 'Donde lo encuentras en la App']],
    body: [
      ['1', 'Boton Borrar Datos de Muestra oculto en Zona Avanzada (Solo Admin + escribir BORRAR)', 'Catalogos y Clientes > al final: "Zona Avanzada · Mantenimiento y Reinicio".'],
      ['2, 3 y 4', 'Terminologia unificada "Empresa" + Empresa activa bloqueada en formularios', 'Selector superior, Proyectos, Ingresos, Egresos, Prestamos, Bancos y Catalogos.'],
      ['5 y 11', 'Ingresos y Egresos sin obra (Operacion General) + campos Monto e IVA mas amplios', 'Ingresos y Egresos > "-- Sin obra / Operacion General --" y fila amplia Monto + IVA.'],
      ['6', 'Etiqueta clara "Cuenta (Banco o Efectivo)" en lugar de solo cuenta bancaria', 'Catalogos, Ingresos, Egresos, Prestamos y Control Bancario.'],
      ['9', 'Prestamos depositan saldo a Cuenta (Banco/Efectivo) + Tarjetas $0 + Trazabilidad por Obra', 'Prestamos y Tarjetas ("Depositar en cuenta" + "¿Hacia donde se fue?"), Egresos y Proyectos.'],
      ['10 y 12', 'Contratistas y Proveedores ([Contratista]/[Proveedor]) + Sincronizar a Presupuesto por Rubro', 'Catalogos > Contratistas y Proveedores + Proyectos > boton "Sincronizar compromisos".'],
      ['13 y 14', 'Clic en PROYECTOS regresa al Dashboard + Banner explicativo en Notificaciones', 'Menu lateral / superior PROYECTOS y modulo Notificaciones.'],
      ['15', 'Permisos Granulares por usuario (modulos visibles, Empresas asignadas y Solo Consulta)', 'Mi Perfil > Gestion de Usuarios (Solo Admin).'],
    ],
    margin: { top: 64, left: marginX, right: marginX, bottom: 52 },
    styles: {
      fontSize: 8.1,
      cellPadding: 5,
      textColor: COLORS.slate900,
      lineColor: COLORS.border,
      lineWidth: 0.5,
    },
    headStyles: { fillColor: COLORS.navy, textColor: COLORS.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: COLORS.slate50 },
    columnStyles: {
      0: { cellWidth: 44, halign: 'center', fontStyle: 'bold', textColor: COLORS.amber },
      1: { cellWidth: 235, fontStyle: 'bold', textColor: COLORS.navy },
      2: { cellWidth: 'auto' },
    },
  });
  y = getFinalY(y + 210) + 16;

  // Bloque 1: Empresa fija y Zona Avanzada
  drawFeatureBlock(
    'MEJORA 1',
    'Empresa Activa Bloqueada, Terminologia "Empresa" y Zona Avanzada',
    'Todo el sistema usa ahora la palabra "Empresa" (sin "S.A." ni "Empresa Facturadora") y "Cuenta (Banco o Efectivo)". Al elegir Exar o Zapino arriba, los formularios se fijan a esa Empresa para evitar cruces por error. Los botones de reinicio pasaron a una Zona Avanzada oculta Solo Admin.',
    [
      'Selecciona arriba tu Empresa (ej. Exar o Zapino). Al crear un Proyecto, Ingreso, Egreso, Prestamo o Cuenta veras la Empresa fijada automaticamente sin desplegable para no equivocarte.',
      'Si quieres trabajar con ambas al mismo tiempo, selecciona "Consolidado Grupo" en el selector superior.',
      'Cuando necesites limpiar datos de prueba como Admin, baja al final de "Catalogos y Clientes", abre "Zona Avanzada · Mantenimiento y Reinicio" y escribe BORRAR para confirmar.',
    ],
    COLORS.navy,
    'Guia Rapida v3.5 · Cambios Clave'
  );

  // Bloque 2: Prestamos a Cuenta, Tarjetas de Credito y Trazabilidad por Obra
  drawFeatureBlock(
    'MEJORA 2',
    'Prestamos con Saldo en Cuenta, Tarjetas en $0 y Trazabilidad por Obra',
    'Ahora cuando alguien te presta dinero, el monto si suma a tu saldo de Efectivo o Banco. Y cuando gastas ese dinero o pagas con Tarjeta de Credito, puedes ligarlo al prestamo o tarjeta para saber exactamente cuanto se fue a cada obra y cuanto a oficina.',
    [
      'Prestamo recibido en Efectivo/Banco: Entra a "Prestamos y Tarjetas", registra el prestamo, elige la Cuenta (Banco o Efectivo) y deja marcada la casilla "Depositar monto en la cuenta seleccionada". Al instante sube tu saldo en Control Bancario (columna "Prestamos (+)").',
      'Tarjeta de Credito: Registrala con saldo inicial en $0.00. Cuando hagas una compra con esa tarjeta, ve a Egresos, cambia el medio de pago a "Tarjeta de Credito" y eligela: el gasto entra a la obra o gastos de oficina, sube la deuda de la tarjeta y NO descuenta de tus bancos ni efectivo.',
      'Gastar dinero de un Prestamo: En Egresos paga desde tu cuenta de Efectivo/Banco y elige el prestamo en el campo opcional "¿Financiado con Prestamo / Tarjeta?".',
      'Ver a donde se fue y cuanto debe cada Proyecto: En Prestamos pulsa "¿Hacia donde se fue?" para ver el desglose por obra y oficina. Y dentro de cada Proyecto entra a "Prestamos y Tarjetas" para ver exactamente cuanto debe esa obra de cada prestamo o tarjeta (y abonar desde ahi).',
    ],
    COLORS.amber,
    'Guia Rapida v3.5 · Cambios Clave'
  );

  // Bloque 3: Contratistas y Proveedores + Sincronizacion a Presupuesto
  drawFeatureBlock(
    'MEJORA 3',
    'Contratistas y Proveedores + Sincronizacion al Presupuesto por Rubro',
    'El catalogo ahora distingue entre [Contratista] y [Proveedor] para llevar tus materiales y subcontratos en un mismo lugar, y con 1 clic sincronizas sus compromisos al Presupuesto por Rubro del proyecto.',
    [
      'En "Catalogos > Contratistas y Proveedores" (o desde dentro de un Proyecto) elige si el registro es "Contratista" o "Proveedor".',
      'En Proyectos > "Contratistas, Proveedores y Saldos", registra el contrato o pedido del proveedor (ej. Materiales) o del contratista (ej. Subcontratos).',
      'Pulsa el boton "Sincronizar compromisos al Presupuesto por Rubro": el sistema suma automaticamente los montos vigentes por rubro al presupuesto del proyecto para evitar capturar dos veces.',
      'Recuerda: tus retenciones por pago en Egresos siguen siendo 100% editables (puedes dejar cualquier pago en 0% o cambiar el %) sin alterar pagos anteriores.',
    ],
    COLORS.emerald,
    'Guia Rapida v3.5 · Cambios Clave'
  );

  // Bloque 4: Operacion General, Monto/IVA amplios, Navegacion y Notificaciones
  drawFeatureBlock(
    'MEJORA 4',
    'Ingresos/Egresos Generales, Monto e IVA Amplios, Navegacion y Notificaciones',
    'Se afinaron detalles de uso diario para capturar mas comodo, regresar rapido al tablero de proyectos y entender al instante cuando llegan alertas a Notificaciones.',
    [
      'Ingresos y Egresos sin obra: En ambos modulos elige "-- Sin obra / Operacion General --" cuando el movimiento sea de oficina, gastos generales o devoluciones que no corresponden a una obra.',
      'Campos Monto e IVA amplios: Los recuadros de importe y selector s/IVA, c/IVA o 0% Efectivo ahora ocupan una fila completa para leer cantidades grandes sin recorte.',
      'Regreso rapido a Proyectos: Al hacer clic en "PROYECTOS" en el menu siempre regresas al Dashboard de todos tus proyectos.',
      'Notificaciones claras: Incluye un aviso explicando que cuando captura el Admin se auto-aprueba al instante (no genera pendiente), mientras que lo que captura Administracion aparece ahi para autorizar o rechazar.',
    ],
    COLORS.blue,
    'Guia Rapida v3.5 · Cambios Clave'
  );

  // Bloque 5: Permisos Granulares por Usuario
  drawFeatureBlock(
    'MEJORA 5',
    'Permisos Granulares por Usuario (Modulos, Empresas y Solo Consulta)',
    'Ahora puedes dar acceso a nuevos empleados o socios definiendo exactamente que modulos pueden ver, en que Empresa trabajan y si pueden capturar o unicamente consultar.',
    [
      'Entra a "Mi Perfil" como Admin y baja a "Gestion de Usuarios".',
      'Al crear o editar un usuario elige su Nivel de Acceso: "Captura / Operacion" o "Solo Consulta" (ve reportes y exporta pero no puede guardar ni borrar).',
      'Marca las casillas de las Empresas autorizadas (ej. solo Exar o solo Zapino) y los modulos permitidos (puedes usar las plantillas rapidas: "Acceso Completo", "Operativo de Obra" o "Solo Consulta").',
      'Cuando ese colaborador inicie sesion, solo vera las pestanas y Empresas que tu le asignaste.',
    ],
    COLORS.rose,
    'Guia Rapida v3.5 · Cambios Clave'
  );

  // =========================================================================
  // CIERRE: GUIA RAPIDA DEL DIA A DIA (RESUMEN DE 5 REGLAS SIMPLES)
  // =========================================================================
  ensureSpace(165, 'Resumen Rapido para el Dia a Dia');

  doc.setFillColor(...COLORS.slate50);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.8);
  doc.roundedRect(marginX, y, contentWidth, 128, 7, 7, 'FD');

  doc.setFillColor(...COLORS.navy);
  doc.roundedRect(marginX, y, contentWidth, 26, 7, 7, 'F');
  doc.rect(marginX, y + 18, contentWidth, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.4);
  doc.setTextColor(251, 191, 36);
  doc.text('TU RUTINA DIARIA v3.5 EN 5 PASOS SIMPLES', marginX + 14, y + 16.5);

  const quickTips = [
    '1. Elige arriba tu Empresa (Exar o Zapino): todos los formularios se fijan a esa Empresa para evitar errores.',
    '2. Si recibes un prestamo: registralo con "Depositar en cuenta" para que sume a tu Efectivo o Banco de inmediato.',
    '3. Al capturar Egresos: elige Cuenta (Banco/Efectivo) o Tarjeta de Credito, y vincula el Prestamo si aplica.',
    '4. En Proyectos: registra tus Contratistas y Proveedores y pulsa "Sincronizar compromisos" al Presupuesto por Rubro.',
    '5. Crea usuarios en Mi Perfil definiendo exactamente sus modulos, Empresas permitidas y si son Captura o Solo Consulta.',
  ];

  let ty = y + 42;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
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
    doc.text('PROYECTOS CONSTRUCCIONES · REPORTE DE ACTUALIZACION v3.5', marginX, pageHeight - 20);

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
  doc.save('Reporte_Actualizacion_v3.5_Guia_Cliente.pdf');
}
