import { request } from './apiClient.js';

export const listPermissions = () => request('/permissions');

export const getUserPermissions = (userId) => request(`/users/${userId}/permissions`);

export const updateUserPermissions = (userId, body) =>
  request(`/users/${userId}/permissions`, { method: 'PUT', body });
