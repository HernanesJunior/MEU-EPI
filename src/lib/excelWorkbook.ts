import ExcelJS from 'exceljs';
import type { SpreadsheetPayload } from './spreadsheetData';

function addFormattedWorksheet(
  workbook: ExcelJS.Workbook,
  sheetName: string,
  rows: (string | number)[][],
  isDashboard: boolean
) {
  const ws = workbook.addWorksheet(sheetName);

  rows.forEach((row, rowIndex) => {
    const excelRow = ws.addRow(
      row.map((cell) => {
        if (typeof cell === 'string' && cell.startsWith('=')) {
          return { formula: cell.slice(1) };
        }
        return cell;
      })
    );

    if (isDashboard) {
      const firstCell = String(row[0] ?? '');
      if (rowIndex === 0) {
        excelRow.font = { bold: true, size: 14, color: { argb: 'FF0F2438' } };
      } else if (
        firstCell === 'INDICADORES GERAIS' ||
        firstCell === 'RESUMO POR STATUS' ||
        firstCell === 'RESUMO POR POSTO' ||
        firstCell === 'CONSUMO POR EQUIPAMENTO (EPI)'
      ) {
        excelRow.eachCell((c) => {
          c.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
          c.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF066294' },
          };
        });
      }
    } else if (rowIndex === 0) {
      excelRow.eachCell((c) => {
        c.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
        c.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF066294' },
        };
      });
    }
  });

  // Auto-size columns reasonably
  const colCount = rows.reduce((max, r) => Math.max(max, r.length), 1);
  for (let colIdx = 1; colIdx <= colCount; colIdx++) {
    let maxLen = 14;
    for (const row of rows) {
      const val = row[colIdx - 1];
      if (val !== undefined && val !== null) {
        const str = String(val);
        if (!str.startsWith('=')) {
          maxLen = Math.min(54, Math.max(maxLen, str.length + 4));
        }
      }
    }
    ws.getColumn(colIdx).width = maxLen;
  }
}

export async function buildExcelBuffer(payload: SpreadsheetPayload): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'MEU EPI';
  workbook.created = new Date();
  workbook.calcProperties.fullCalcOnLoad = true;

  addFormattedWorksheet(workbook, 'Dashboard', payload.sheets.Dashboard, true);
  addFormattedWorksheet(workbook, 'Movimentacoes', payload.sheets.Movimentacoes, false);
  addFormattedWorksheet(workbook, 'Catalogo_EPIs', payload.sheets.Catalogo_EPIs, false);
  addFormattedWorksheet(workbook, 'Colaboradores', payload.sheets.Colaboradores, false);

  const buffer = await workbook.xlsx.writeBuffer();
  return buffer as ArrayBuffer;
}

export async function downloadLocalExcelWorkbook(
  payload: SpreadsheetPayload,
  fileNameSlug: string
): Promise<void> {
  const buffer = await buildExcelBuffer(payload);
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `meu-epi-dashboard-${fileNameSlug}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}
