function asArray(value) {
  return Array.isArray(value) ? value.filter((item) => item !== null && item !== undefined) : [];
}

export function normalizeAppointmentOrigins(origins) {
  return asArray(origins).flatMap((origin) => {
    const value = typeof origin === 'string' ? origin : origin?.value;
    if (typeof value !== 'string' || value.length === 0) return [];

    const label = typeof origin === 'object' && typeof origin?.label === 'string'
      ? origin.label
      : value === 'whatsapp'
        ? 'WhatsApp'
        : `${value.charAt(0).toUpperCase()}${value.slice(1)}`;

    return [{ value, label }];
  });
}

export function normalizeAppointmentFormLists({ appointments, patients, dentists, origins } = {}) {
  return {
    appointments: asArray(appointments),
    patients: asArray(patients),
    dentists: asArray(dentists),
    origins: normalizeAppointmentOrigins(origins),
  };
}

