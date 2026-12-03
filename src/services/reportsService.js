import { buildQuery, request } from './apiClient.js';

/** Reportes del contrato 25-nov-2026. Todos aceptan from_date/to_date. */

const range = (fromDate, toDate) => buildQuery({ from_date: fromDate, to_date: toDate });

export const getAppointmentsReport = ({ from_date: fromDate, to_date: toDate, signal } = {}) =>
  request(`/reports/appointments${range(fromDate, toDate)}`, { signal });

export const getFinanceSummary = ({ from_date: fromDate, to_date: toDate, signal } = {}) =>
  request(`/reports/finance/summary${range(fromDate, toDate)}`, { signal });

export const getFinanceSeries = ({ group_by: groupBy, from_date: fromDate, to_date: toDate, signal } = {}) =>
  request(
    `/reports/finance/series${buildQuery({ group_by: groupBy, from_date: fromDate, to_date: toDate })}`,
    { signal },
  );

export const getPaymentMethods = ({ from_date: fromDate, to_date: toDate, signal } = {}) =>
  request(`/reports/finance/payment-methods${range(fromDate, toDate)}`, { signal });

export const getExpensesByCategory = ({ from_date: fromDate, to_date: toDate, signal } = {}) =>
  request(`/reports/finance/expenses-by-category${range(fromDate, toDate)}`, { signal });

export const getDentistPerformance = ({ from_date: fromDate, to_date: toDate, signal } = {}) =>
  request(`/reports/dentists${range(fromDate, toDate)}`, { signal });
