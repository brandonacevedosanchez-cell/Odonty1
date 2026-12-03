export function buildPermissionChanges(userPermissions, checkedCodes) {
  const checked = new Set(checkedCodes);
  const editable = new Set(userPermissions.editable ?? []);
  const rolePermissions = new Set(userPermissions.role_permissions ?? []);

  return {
    granted: [...checked].filter((code) => editable.has(code) && !rolePermissions.has(code)),
    revoked: [...editable].filter((code) => rolePermissions.has(code) && !checked.has(code)),
  };
}
