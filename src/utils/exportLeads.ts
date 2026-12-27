import * as XLSX from 'xlsx';
import { formatDateTime, getProductTypeLabel, type Lead, type LeadAdminStatus, type ProductRate } from '../types';

function translateStatus(status: LeadAdminStatus): string {
  switch (status) {
    case 'paid':
      return 'Оплачено полностью';
    case 'in_progress':
      return 'В процессе (не оплачено)';
    case 'refused':
      return 'Клиент отказался';
    default:
      return 'Новая заявка';
  }
}

function getDateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const sanitized = /^[=+\-@]/.test(str) ? `'${str}` : str;
  return `"${sanitized.replace(/"/g, '""')}"`;
}

export function exportLeadsToCSV(leads: Lead[], products?: ProductRate[]): void {
  const headers = [
    'Дата',
    'Сотрудник',
    'Организация',
    'Адрес',
    'Телефон клиента',
    'Email клиента',
    'Что желает приобрести',
    'Как связаться',
    'Вопросы клиента',
    'Статус',
    'Сумма чека (AMD)',
    'Процент (%)',
    'Начислено сотруднику (AMD)',
    'Комментарий администратора',
  ];

  const paidLeads = leads.filter((l) => l.adminStatus === 'paid');
  const totalCheck = paidLeads.reduce((sum, l) => sum + (l.checkAmount || 0), 0);
  const totalEarning = paidLeads.reduce((sum, l) => sum + (l.workerEarning || 0), 0);

  const rows = leads.map((lead) => [
    formatDateTime(lead.createdAt),
    lead.workerName,
    lead.organization || '',
    lead.address || '',
    lead.clientPhone || '',
    lead.clientEmail || '',
    getProductTypeLabel(lead.productType, products),
    lead.contactPreference || '',
    lead.clientQuestions || '',
    translateStatus(lead.adminStatus),
    lead.adminStatus === 'paid' ? lead.checkAmount : 0,
    lead.commissionPercent ?? 0,
    lead.adminStatus === 'paid' ? lead.workerEarning : 0,
    lead.adminNote || '',
  ]);

  const totalRow = [
    'ИТОГО (оплаченные)',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    `Оплачено сделок: ${paidLeads.length}`,
    totalCheck,
    '',
    totalEarning,
    '',
  ];

  const csvLines = [headers, ...rows, totalRow].map((row) =>
    row.map((cell) => escapeCsvCell(cell)).join(';')
  );

  const csvContent = `\uFEFF${csvLines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `FLASHBAK_заявки_${getDateStamp()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportLeadsToExcel(leads: Lead[], products?: ProductRate[]): void {
  const paidLeads = leads.filter((l) => l.adminStatus === 'paid');
  const totalCheck = paidLeads.reduce((sum, l) => sum + (l.checkAmount || 0), 0);
  const totalEarning = paidLeads.reduce((sum, l) => sum + (l.workerEarning || 0), 0);

  const leadRows = leads.map((lead) => ({
    'Дата': formatDateTime(lead.createdAt),
    'Сотрудник': lead.workerName,
    'Организация': lead.organization || '',
    'Адрес': lead.address || '',
    'Телефон клиента': lead.clientPhone || '',
    'Email клиента': lead.clientEmail || '',
    'Что желает приобрести': getProductTypeLabel(lead.productType, products),
    'Как связаться': lead.contactPreference || '',
    'Вопросы клиента': lead.clientQuestions || '',
    'Статус': translateStatus(lead.adminStatus),
    'Сумма чека (AMD)': lead.adminStatus === 'paid' ? lead.checkAmount : 0,
    'Процент (%)': lead.commissionPercent ?? 0,
    'Начислено сотруднику (AMD)': lead.adminStatus === 'paid' ? lead.workerEarning : 0,
    'Комментарий администратора': lead.adminNote || '',
  }));

  leadRows.push({
    'Дата': 'ИТОГО (оплаченные)',
    'Сотрудник': '',
    'Организация': '',
    'Адрес': '',
    'Телефон клиента': '',
    'Email клиента': '',
    'Что желает приобрести': '',
    'Как связаться': '',
    'Вопросы клиента': '',
    'Статус': `Оплачено: ${paidLeads.length}`,
    'Сумма чека (AMD)': totalCheck,
    'Процент (%)': 0,
    'Начислено сотруднику (AMD)': totalEarning,
    'Комментарий администратора': '',
  });

  const leadsSheet = XLSX.utils.json_to_sheet(leadRows);
  leadsSheet['!cols'] = [
    { wch: 18 },
    { wch: 18 },
    { wch: 24 },
    { wch: 26 },
    { wch: 18 },
    { wch: 22 },
    { wch: 24 },
    { wch: 24 },
    { wch: 32 },
    { wch: 24 },
    { wch: 18 },
    { wch: 14 },
    { wch: 24 },
    { wch: 26 },
  ];

  // Financial summary sheet by worker
  const byWorker = new Map<
    string,
    {
      name: string;
      total: number;
      paid: number;
      inProgress: number;
      refused: number;
      checkSum: number;
      earningSum: number;
    }
  >();

  for (const lead of leads) {
    const entry = byWorker.get(lead.workerId) ?? {
      name: lead.workerName,
      total: 0,
      paid: 0,
      inProgress: 0,
      refused: 0,
      checkSum: 0,
      earningSum: 0,
    };
    entry.total += 1;
    if (lead.adminStatus === 'paid') {
      entry.paid += 1;
      entry.checkSum += lead.checkAmount || 0;
      entry.earningSum += lead.workerEarning || 0;
    } else if (lead.adminStatus === 'in_progress') {
      entry.inProgress += 1;
    } else if (lead.adminStatus === 'refused') {
      entry.refused += 1;
    }
    byWorker.set(lead.workerId, entry);
  }

  const summaryRows = Array.from(byWorker.values()).map((w) => ({
    'Сотрудник': w.name,
    'Всего заявок': w.total,
    'Оплачено сделок': w.paid,
    'В процессе': w.inProgress,
    'Отказы': w.refused,
    'Сумма чеков (AMD)': w.checkSum,
    'Начислено сотруднику (AMD)': w.earningSum,
  }));

  summaryRows.push({
    'Сотрудник': 'ИТОГО ПО КОМПАНИИ',
    'Всего заявок': leads.length,
    'Оплачено сделок': paidLeads.length,
    'В процессе': leads.filter((l) => l.adminStatus === 'in_progress').length,
    'Отказы': leads.filter((l) => l.adminStatus === 'refused').length,
    'Сумма чеков (AMD)': totalCheck,
    'Начислено сотруднику (AMD)': totalEarning,
  });

  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = [
    { wch: 24 },
    { wch: 15 },
    { wch: 17 },
    { wch: 14 },
    { wch: 12 },
    { wch: 20 },
    { wch: 26 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, leadsSheet, 'Заявки и чеки');
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Финансовая сводка');

  XLSX.writeFile(workbook, `FLASHBAK_финансы_${getDateStamp()}.xlsx`);
}
