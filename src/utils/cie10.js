// Utilidades del catálogo CIE-10 (contrato 19-nov-2026).
// El backend acepta el código con o sin punto (K021 o K02.1); internamente se
// normaliza a cuatro caracteres alfanuméricos para validarlo y enviarlo.

import { CIE10_QUERY_MAX_LENGTH, CIE10_QUERY_MIN_LENGTH } from '../constants/apiValues.js';

export function normalizeCie10Query(value) {
  return String(value ?? '').trim().slice(0, CIE10_QUERY_MAX_LENGTH);
}

/** Normaliza códigos CIE-10 con o sin separador sin aceptar caracteres extra. */
export function normalizeCie10Code(value) {
  const code = String(value ?? '').trim().toUpperCase();
  const dottedCode = /^([A-Z]\d{2})[.-](\d)$/.exec(code);
  return dottedCode ? `${dottedCode[1]}${dottedCode[2]}` : code;
}

/** Código CIE-10 válido: una letra y tres dígitos (con o sin punto en el origen). */
export function isValidCie10Code(value) {
  return /^[A-Z][0-9]{3}$/.test(normalizeCie10Code(value));
}

/** Texto de cada opción: `K021 · CARIES DE LA DENTINA`. */
export function cie10Label(item) {
  if (!item?.code) return '';
  return item.name ? `${item.code} · ${item.name}` : item.code;
}

/**
 * Índice activo del autocompletado al mover con flechas.
 * -1 significa "ninguna opción"; abajo empieza en 0 y arriba empieza en la última.
 */
export function moveOptionIndex(current, length, delta) {
  if (!length || length < 1) return -1;
  if (!Number.isInteger(current) || current < 0) return delta > 0 ? 0 : length - 1;
  return Math.max(0, Math.min(length - 1, current + delta));
}

export const isCie10QueryReady = (query) => normalizeCie10Query(query).length >= CIE10_QUERY_MIN_LENGTH;
