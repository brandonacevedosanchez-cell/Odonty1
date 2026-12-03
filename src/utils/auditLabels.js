export function auditCategoryLabel(category) {
  const value = String(category ?? '');
  const normalized = value
    .toLocaleLowerCase('es-CO')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s_-]+/g, '');
  if ([
    'consent',
    'consents',
    'dataconsent',
    'dataconsents',
    'consentimiento',
    'consentimientos',
    'autorizacion',
    'autorizaciones',
    'authorization',
    'authorizations',
    'paciente',
    'pacientes',
    'patient',
    'patients',
  ].includes(normalized)) {
    return 'Pacientes';
  }
  return value;
}

export function auditActionLabel(action, label = '') {
  const code = String(action ?? '').toLocaleUpperCase('en-US');
  if (/POLICY|POLITICA|POLÍTICA/.test(code) && /PUBLISH|PUBLISHED|CREATE|CREATED|PUBLIC|PUBLICAR|VERSION|UPDATE/.test(code)) {
    return 'Política de datos publicada';
  }
  if (/CONSENT|AUTORIZ|AUTHORIZ/.test(code) && /REVOK|WITHDRAW|RETIR|CANCEL/.test(code)) {
    return 'Autorización retirada';
  }
  if (/CONSENT|AUTORIZ|AUTHORIZ/.test(code) && /CREATE|CREATED|REGISTER|ACCEPT|GRANT|AUTHOR|RECORD|SAVE|ADD|REGISTR/.test(code)) {
    return 'Autorización registrada';
  }
  return String(label || action || '—');
}
