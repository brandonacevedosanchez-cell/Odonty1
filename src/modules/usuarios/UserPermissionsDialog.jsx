import { useEffect, useState } from 'react';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { getErrorMessage } from '../../utils/errors.js';
import {
  getUserPermissions,
  listPermissions,
} from '../../services/userPermissionsService.js';
import { buildPermissionChanges } from './userPermissions.js';

export default function UserPermissionsDialog({
  target,
  loading = false,
  error = '',
  readOnly = false,
  onConfirm,
  onCancel,
}) {
  const [permissionData, setPermissionData] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [checked, setChecked] = useState([]);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (!target) return undefined;
    let active = true;
    setPermissionData(null);
    setCatalog([]);
    setChecked([]);
    setLoadError('');
    setLoadingData(true);

    Promise.all([listPermissions(), getUserPermissions(target.id)])
      .then(([availablePermissions, userPermissions]) => {
        if (!active) return;
        setCatalog(availablePermissions);
        setPermissionData(userPermissions);
        setChecked(userPermissions.editable.filter((code) => userPermissions.effective.includes(code)));
      })
      .catch((requestError) => {
        if (active) setLoadError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });

    return () => {
      active = false;
    };
  }, [target?.id]);

  const rows = (permissionData?.editable ?? []).map((code) => ({
    code,
    description: catalog.find((permission) => permission.code === code)?.description ?? code,
  }));
  const dialogError = error || loadError;

  return (
    <ConfirmDialog
      open={Boolean(target)}
      title={`Permisos de ${target?.full_name ?? 'usuario'}`}
      confirmLabel="Guardar permisos"
      loading={loading || loadingData}
      confirmDisabled={!permissionData || loadingData || readOnly}
      error={dialogError}
      onCancel={onCancel}
      onConfirm={() => permissionData && onConfirm(buildPermissionChanges(permissionData, checked))}
    >
      {readOnly && (
        <p className="module-muted" role="status">
          La suscripción está en modo solo lectura; no puedes modificar permisos.
        </p>
      )}
      {loadingData && <p role="status">Cargando permisos…</p>}
      {!loadingData && permissionData && rows.length === 0 && (
        <p className="module-muted">No tienes permisos delegables para este usuario.</p>
      )}
      {!loadingData && permissionData && rows.length > 0 && (
        <fieldset className="form form--spaced">
          <legend className="field__label">Permisos delegables</legend>
          {rows.map(({ code, description }) => (
            <label key={code} className="field user-permissions__option">
              <input
                type="checkbox"
                checked={checked.includes(code)}
                disabled={loading || readOnly}
                onChange={() => {
                  setChecked((current) => current.includes(code)
                    ? current.filter((value) => value !== code)
                    : [...current, code]);
                }}
              />
              <span>
                <strong>{description}</strong>
                <small className="module-muted">{code}</small>
              </span>
            </label>
          ))}
        </fieldset>
      )}
    </ConfirmDialog>
  );
}
