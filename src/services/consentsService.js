import { request } from './apiClient.js';

/** GET /consents/policies/current (patients.view). Política vigente. */
export const getCurrentPolicy = () => request('/consents/policies/current');

/** GET /consents/policies (clinic.settings). Todas las versiones. */
export const listPolicies = () => request('/consents/policies');

/** POST /consents/policies (clinic.settings). Publica una versión nueva. */
export const createPolicy = ({ version, text }) =>
  request('/consents/policies', {
    method: 'POST',
    body: { version: String(version ?? '').trim(), text: String(text ?? '').trim() },
  });
