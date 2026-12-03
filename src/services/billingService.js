import { request } from './apiClient.js';

/**
 * GET /billing/settings (billing.view).
 * @typedef {Object} BillingSettingsOut
 * @property {string} invoice_prefix
 * @property {number} next_number
 * @property {number} payment_terms_days
 * @property {string} footer_text
 */
export const getBillingSettings = () => request('/billing/settings');

/** PATCH /billing/settings (billing.settings). */
export const updateBillingSettings = (payload) =>
  request('/billing/settings', {
    method: 'PATCH',
    body: Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== undefined && value !== null),
    ),
  });
