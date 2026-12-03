import { request } from './apiClient.js';

/**
 * GET /subscriptions/me (sesión).
 *
 * @typedef {Object} SubscriptionStatusOut
 * @property {number} clinic_id
 * @property {string} clinic_name
 * @property {string} plan_code
 * @property {string} plan_name
 * @property {boolean} is_trial
 * @property {string|null} current_period_start
 * @property {string|null} current_period_end
 * @property {'activa'|'por_vencer'|'en_gracia'|'solo_lectura'} status
 * @property {number} days_left
 * @property {number} grace_days_left
 * @property {boolean} read_only
 * @property {string} message
 */
export const getSubscriptionStatus = () => request('/subscriptions/me');
