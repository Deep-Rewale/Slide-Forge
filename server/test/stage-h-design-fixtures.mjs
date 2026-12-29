import ExcelJS from 'exceljs';

export async function designFinanceInput() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Operating budget');
  sheet.addRows([
    ['Office', 'Actual (USD)', 'Budget (USD)'],
    ['North', 128, 130], ['West', 95.75, 100], ['East', 0, 14], ['South', 85, 81.50],
  ]);
  return ['operating-budget.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', await workbook.xlsx.writeBuffer()];
}
