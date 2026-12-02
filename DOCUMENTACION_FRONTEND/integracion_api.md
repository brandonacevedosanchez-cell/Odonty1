# Integración con la API

Este documento describe la integración del frontend con el contrato **Odonty API del 25 de noviembre de 2026**
(auditoría completa, sesiones, códigos de respaldo MFA y panel de configuración por pestañas). El archivo
`docs/openapi.json` se conserva únicamente como referencia histórica: no es la fuente de verdad del contrato
actual y la aplicación **no** consulta `/docs`, `/redoc` ni `/openapi.json` en ejecución.

Las rutas de esta ronda están en la rama `develop` del backend; `main` (producción en Render) puede no tenerlas
todavía. Por eso cada pantalla nueva trata un **404/405** como «Esta función aún no está disponible en este
servidor»: no cierra la sesión, no rompe la página y conserva lo que ya estaba en pantalla
(`src/utils/apiAvailability.js` y `src/components/UnavailableNotice.jsx`).

## Configuración y transporte

- `src/config/env.js` lee `VITE_API_URL` y elimina las barras finales. Es obligatorio definirla: localmente se usa
  `http://localhost:8000` en `.env` y en producción `https://odontyoriginal-1.onrender.com` en el entorno de
  despliegue; ninguna URL base está embebida como fallback de la aplicación.
- `.env.example` ofrece la configuración local. La variable se incrusta en el bundle **al compilar**, no al ejecutar.
  Si falta, las solicitudes muestran un error explícito de configuración.
- `src/services/apiClient.js` usa `fetch`, envía `Accept: application/json` y serializa objetos como JSON.
  Para multipart usa `FormData` directamente, sin fijar `Content-Type`, para que el navegador genere el boundary.
- Las rutas protegidas agregan `Authorization: Bearer <access_token>` desde `tokenStorage.js`.
- El timeout de solicitud es de 90 segundos (el plan gratuito del backend puede tardar en despertar).
- HTTP 204 devuelve `null`. Los listados usan `requestPaginated`, que devuelve `{ data, total }` y lee
  `X-Total-Count`; si el encabezado no llega, `total` es `null`.
- Ante 401 se intenta `POST /auth/refresh` una sola vez y se reintenta la solicitud una sola vez. Las renovaciones
  simultáneas comparten la misma promesa porque el refresh token rota en cada uso.
- Un error de red, CORS o timeout se representa con estado interno `0` y **no** cierra la sesión. Solo un rechazo
  explícito del refresh (400, 401, 403 o 422) la cierra.
- Un `403` con `detail` objeto `{ code: "PASSWORD_CHANGE_REQUIRED" }` activa la pantalla de cambio obligatorio.
- Los errores `422` (`detail` como lista con `loc`, `msg`, `type`) se convierten en mensajes por campo. El resto
  de errores usa `detail` como texto.

## Roles y autorización

Roles del contrato: `super_admin` (plataforma, sin clínica), `admin`, `odontologo` y `recepcionista`.
Los pacientes **no son usuarios**: no tienen cuenta, contraseña ni login. El frontend ya no ofrece el rol
`usuario`, aunque el contrato todavía lo acepte en `UserCreateIn` por compatibilidad.

El aislamiento por clínica lo aplica el backend: un usuario que no es `super_admin` solo ve datos de su clínica y
un recurso de otra clínica responde 404. Ocultar rutas o botones en el frontend es solo ayuda visual.

## Endpoints usados por el frontend

### Autenticación (`/auth`)

| Método y ruta | Uso | Cuerpo / parámetros | Respuesta usada |
| --- | --- | --- | --- |
| `POST /auth/login` | Iniciar sesión. | `{ email, password }`. | `TokenOut` o `MFALoginRequiredOut`. |
| `POST /auth/mfa/verify` | Completar MFA. | `{ mfa_token, code }`; acepta 6 dígitos o un código de respaldo `XXXXX-XXXXX`. | Par de tokens. |
| `POST /auth/refresh` | Renovar y rotar la sesión. | Sin body: usa la cookie `odonty_refresh`. Se conserva el reintento con `{ refresh_token }` durante la migración. | `access_token` y `refresh_token` si el backend aún los devuelve. |
| `POST /auth/logout` | Cerrar sesión. | Sin body. | 204; el cliente limpia tokens aunque falle. |
| `GET /auth/me` | Restaurar sesión y leer `permissions[]`. | — | `UserOut`. Funciona con `must_change_password=true`. |
| `PATCH /auth/me` | Editar la propia cuenta. | `{ full_name?, phone_number? }`. | `UserOut`. Correo, documento y rol los cambia el administrador. |
| `POST /auth/change-password` | Cambiar contraseña. | `{ current_password, new_password }`. | 204; el backend revoca todas las sesiones. |
| `POST /auth/forgot-password` | Solicitar código OTP. | `{ email }`. | `{ detail }`. |
| `POST /auth/reset-password` | Restablecer con OTP. | `{ email, code, new_password }`. | `{ detail }`. |
| `POST /auth/mfa/setup` | Generar secreto y URI. | — | `MFASetupOut { secret, otpauth_uri }`. |
| `POST /auth/mfa/enable` | Activar MFA. | `{ code }` de 6 dígitos. | `{ detail, backup_codes[8], aviso }`. |
| `POST /auth/mfa/disable` | Desactivar MFA. | `{ code }` de 6 dígitos o de respaldo. | `{ detail }`; borra los códigos. |
| `GET /auth/mfa/backup-codes` | Consultar códigos restantes. | — | `{ mfa_enabled, remaining, total, generated_at }`. |
| `POST /auth/mfa/backup-codes` | Generar 8 códigos nuevos. | `{ code }` de 6 dígitos. | `{ detail, backup_codes[8], aviso }`; invalida los anteriores. |
| `GET /auth/sessions` | Sesiones abiertas. | — | `SessionOut[]`, la más reciente primero. |
| `DELETE /auth/sessions/{id}` | Cerrar una sesión. | `id` en la ruta. | 204; 404 si ya estaba cerrada o es de otro usuario. |
| `POST /auth/sessions/revoke-others` | Cerrar las demás sesiones. | — | `{ detail, closed }`. |

Los códigos de respaldo se muestran **una sola vez** al activar el MFA o al generar unos nuevos. La interfaz
exige la casilla «Ya los guardé» antes de cerrar el panel, permite copiarlos o descargarlos como `.txt` y avisa
cuando quedan dos o menos. En el segundo paso del login, el enlace «Usar un código de respaldo» cambia el campo
a texto libre con formato `XXXXX-XXXXX` (también se acepta sin guion y en minúsculas).

Contraseña temporal: mientras `must_change_password` sea `true`, el usuario solo puede usar `/auth/me` y
`/auth/change-password`; cualquier otro endpoint protegido responde
`403 {"detail": {"code": "PASSWORD_CHANGE_REQUIRED", ...}}`. La aplicación redirige a `/cambiar-contrasena`.

### Usuarios y permisos (`/users`)

| Método y ruta | Permiso | Uso | Parámetros / cuerpo |
| --- | --- | --- | --- |
| `GET /users` | `users.view` | Listado paginado. | `search`, `role`, `is_active`, `limit`, `offset`. |
| `POST /users` | `users.create` | Crear trabajador. | `{ email, document_number, full_name, phone_number, role }`; sin contraseña. |
| `PATCH /users/{user_id}` | `users.edit` | Editar nombre, correo o teléfono. | Solo los campos enviados; `null` limpia. |
| `PATCH /users/{user_id}/role` | `users.manage_role` | Cambiar rol. | `{ role }`; nunca `super_admin`. |
| `PATCH /users/{user_id}/active` | `users.manage_active` | Activar o desactivar. | `{ is_active }`. |
La auditoría antigua `GET /users/audit-log` quedó reemplazada por `GET /audit/events` (ver abajo). El
frontend ya no la consume.

Roles asignables desde la interfaz: `admin` solo para `super_admin`; `admin` asigna `odontologo` y
`recepcionista`. Nunca se ofrece `usuario`. El menú y las acciones se muestran según `permissions[]` de
`GET /auth/me`; la matriz de `src/utils/permissions.js` es solo un respaldo cuando el backend no envía la lista.

### Auditoría (`/audit`)

| Método y ruta | Permiso | Uso | Parámetros |
| --- | --- | --- | --- |
| `GET /audit/events` | `audit.view` | Bitácora paginada, lo más reciente primero. | `user_id`, `category`, `action`, `entity_type`, `entity_id`, `from_date`, `to_date`, `q`, `clinic_id`; `limit` 1–200 (default 50), `offset`; total en `X-Total-Count`. |
| `GET /audit/events/export` | `audit.view` | Descarga CSV (máx. 5000 filas) con los mismos filtros. | Sin `limit`/`offset`; se descarga como blob. |
| `GET /audit/actions` | `audit.view` | Catálogo de acciones. | Devuelve `{ code, label, category }[]`. |
| `GET /audit/categories` | `audit.view` | Categorías para el filtro. | `Sesion`, `Seguridad`, `Usuarios`, `Clinica`, `Pacientes`, `Citas`, `Historia clinica`, `Facturacion`. |

`AuditEventOut` incluye `created_at` (UTC), `local_datetime` (Bogotá), datos del usuario y su rol, clínica,
`action_label`, `category`, `entity_type`, `entity_id`, `detail`, `ip_address` y `user_agent`. La pantalla
`src/modules/auditoria/AuditPage.jsx` muestra fecha y hora en `es-CO` con hora de Bogotá, permite filtrar,
paginar, abrir un panel de detalle al hacer clic en la fila y descargar el CSV. El admin ve solo su clínica; el
`super_admin` puede filtrar por `clinic_id`. Desde la ficha de un paciente, «Ver historial de cambios» abre
`/auditoria?entity_type=patient&entity_id=…`.

El menú Auditoría se muestra a quien tenga `audit.view` en `permissions[]` (admin y super_admin). Si el servidor
no tiene estas rutas (404/405), la pantalla muestra el aviso de función no disponible y deshabilita la descarga.

### Clínicas (`/clinics`)

| Método y ruta | Autorización | Uso | Cuerpo / respuesta |
| --- | --- | --- | --- |
| `POST /clinics/register` | Pública | Registro de clínica y su admin. | `multipart/form-data` con los datos y **tres PDF**. |
| `GET /clinics/me` | Sesión | Perfil de la clínica del usuario. | `ClinicProfileOut` (incluye `logo_url`). |
| `PATCH /clinics/me` | `clinic.settings` | Datos de contacto, REPS y agenda. | Campos opcionales; solo se envían los modificados. |
| `POST /clinics/me/logo` | `clinic.settings` | Subir logo. | `multipart/form-data` con `logo` (PNG/JPG, máx. 2 MB). |
| `GET /clinics/pending` | `clinics.review` | Solicitudes en `pending_review`. | `ClinicOut[]` con `cedula_url`, `rut_url` y `camara_comercio_url`. |
| `PATCH /clinics/{clinic_id}/review` | `clinics.review` | Aprobar o rechazar. | `{ approve: boolean }`; respuesta `ClinicOut`. |

`PATCH /clinics/me` acepta `phone`, `email`, `address`, `city`, `reps_code` (10–12 dígitos),
`reps_site_number` (2 dígitos), `opening_time`/`closing_time` (`HH:MM:SS`), `working_days` (`"1,2,3,4,5"`,
1 = lunes), `default_appointment_minutes` (10–240) y los cuatro recordatorios:
`appointment_reminder_first_hours` (0–168), `appointment_reminder_second_hours` (0–72),
`control_reminder_first_days` (0–60) y `control_reminder_second_days` (0–30). El segundo aviso debe ser menor o
igual que el primero; `0` apaga el aviso. El nombre y el NIT no se editan.

`POST /clinics/register` exige `clinic_name`, `nit`, `nit_dv`, `email`, `document_number`, `full_name`,
`phone_number`, `password`, `cedula_file`, `rut_file` y `camara_comercio_file`. Los tres archivos deben ser
`application/pdf`, no vacíos y de máximo 5 MB; el backend además valida la firma real del PDF. La respuesta 201 es
`{ detail, clinic_id, clinic_status: "pending_review" }`.

Errores propios que la interfaz muestra tal como llegan:

- `400`: NIT no numérico, dígito de verificación incorrecto, nombre de clínica de menos de 3 caracteres, archivo
  que no es PDF, archivo vacío, PDF inválido o archivo de más de 5 MB.
- `409`: correo o documento ya existente, o NIT ya registrado.
- `500`: rol `admin` ausente en el seed o registro no completado.
- `502`: no se pudieron subir los documentos.

El administrador de una clínica en `pending_review` no puede iniciar sesión: el login responde 403 con
«Tu clinica aun no ha sido aprobada…». La revisión solo está disponible para `super_admin`.

### Panel de configuración (`/configuracion`)

`src/pages/SettingsPage.jsx` organiza la configuración en pestañas y solo muestra las que autoriza
`permissions[]`:

| Pestaña | Permiso | Contenido |
| --- | --- | --- |
| Mi cuenta | Todos | Datos de la cuenta y edición de nombre y teléfono con `PATCH /auth/me`. |
| Seguridad | Todos | Contraseña, MFA, códigos de respaldo y sesiones abiertas. |
| Mi clínica | `clinic.settings` | Contacto, logo, REPS y sede con `GET/PATCH /clinics/me` y `POST /clinics/me/logo`. |
| Agenda | `clinic.settings` | Horario, días de atención y duración por defecto con `PATCH /clinics/me`. |
| Recordatorios | `clinic.settings` | Avisos de cita y control con `PATCH /clinics/me`. |
| Facturación | `billing.settings` | Prefijo, numeración, plazo y pie con `GET/PATCH /billing/settings`. |
| Política de datos | `clinic.settings` | Política vigente e historial con `/consents/policies`. |

Cada pestaña con endpoint nuevo muestra el aviso de 404/405 de forma independiente: el resto de la página sigue
funcionando aunque el servidor de producción aún no tenga esa ruta.

### Facturación (`/billing`)

| Método y ruta | Permiso | Uso | Cuerpo / respuesta |
| --- | --- | --- | --- |
| `GET /billing/settings` | `billing.view` | Configuración de facturación. | `{ invoice_prefix, next_number, payment_terms_days, footer_text }`. |
| `PATCH /billing/settings` | `billing.settings` | Guardar configuración. | `invoice_prefix` (1–10 mayúsculas/dígitos), `next_number` (> último usado), `payment_terms_days` (0–365), `footer_text`. |

La pantalla `src/modules/facturacion/BillingPage.jsx` sigue siendo un marcador: la API de facturas, pagos,
gastos y reportes está documentada, pero su interfaz completa no forma parte de esta ronda.

### Consentimientos (`/consents`)

| Método y ruta | Permiso | Uso | Cuerpo / respuesta |
| --- | --- | --- | --- |
| `GET /consents/policies/current` | `patients.view` | Política vigente. | `{ id, version, text, is_current, created_at }`. |
| `GET /consents/policies` | `clinic.settings` | Todas las versiones. | `PolicyOut[]`. |
| `POST /consents/policies` | `clinic.settings` | Publicar una versión nueva. | `version` (máx. 20), `text` (100–20.000). |

Solo se implementó la pestaña de publicación y consulta de la política. El registro de la autorización firmada
de cada paciente (`POST /consents`) y la lista de pendientes quedan pendientes para otra ronda.

### Pacientes (`/patients`)

| Método y ruta | Permiso | Uso | Parámetros / cuerpo |
| --- | --- | --- | --- |
| `POST /patients` | `patients.create` | Registrar paciente en la clínica del usuario. | `PatientCreateIn`. |
| `GET /patients` | `patients.view` | Listado y búsqueda paginada. | `search`, `limit`, `offset`; total en `X-Total-Count`. |
| `GET /patients/check` | `patients.create` | Verificar documento antes del alta. | `document_number` y `document_type` (`TI`, `CC`, `CE`, `PA`; por defecto `CC`). |
| `GET /patients/{patient_id}` | `patients.view` | Detalle con alertas médicas. | `patient_id` en la ruta. |
| `PATCH /patients/{patient_id}` | `patients.edit` | Edición parcial. | Solo los campos que cambian; `null` limpia opcionales. |
| `GET /patients/{patient_id}/alerts` | `patients.view` | Alertas para historia clínica y odontograma. | `patient_id` en la ruta. |

`PatientCreateIn` exige `full_name` (3–150), `document_number` (`^[0-9]{6,10}$`), `email` (máx. 255),
`phone_number`, `birth_date` y `gender` (`Masculino` o `Femenino`). `document_type` es opcional con default `CC`.
Los campos clínicos opcionales son `blood_type`, `address` (máx. 255), `eps` (máx. 100), los cuatro datos del
responsable, el contacto de emergencia, `allergies`, `current_medications`, `medical_conditions` (máx. 1000 cada
uno) y `notes`.

`PatientOut` incluye `clinic_id` (ya no `user_id`), `is_minor`, el teléfono y las tres alertas médicas.
`PatientCheckOut` es exactamente `{ exists, patient_id, full_name }`.

`PatientUpdateIn` permite editar también nombre, correo, documento y teléfono, además de los campos clínicos.
El frontend envía únicamente los campos modificados. El backend revalida duplicados y la regla del responsable
para menores; al limpiar un campo obligatorio responde 400 «El campo … no puede quedar vacio», que se muestra
junto al campo. El 409 por documento duplicado también se asocia a `document_number`.

Flujo de alta en `src/modules/pacientes/PatientsPage.jsx`:

1. El formulario rápido captura nombres y apellidos por separado y los une en `full_name`.
2. «Verificar paciente» llama a `GET /patients/check`. Si `exists=true` muestra
   «Este paciente ya está registrado en tu clínica» y un enlace a su ficha.
3. Si la verificación falla por red, no bloquea el alta: se intenta crear y se maneja el 409.
4. Un 409 con «Ya existe un paciente con ese documento en esta clinica (id=…)» muestra el mensaje y el enlace
   «Ir a su ficha» usando el id extraído.
5. Si `birth_date` corresponde a un menor de 18 años se exigen `guardian_full_name`,
   `guardian_document_number`, `guardian_phone` y `guardian_relationship` (máx. 50).
6. Las alertas médicas son opcionales y se agrupan en una sección colapsable.

Un mismo paciente puede existir en varias clínicas. El frontend no enlaza cuentas ni reutiliza registros de otra
clínica: cada clínica lo registra de nuevo y `check` nunca revela pacientes de otras clínicas.

### Citas (`/appointments`)

| Método y ruta | Permiso | Uso | Cuerpo |
| --- | --- | --- | --- |
| `POST /appointments` | `appointments.create` | Crear cita. | `patient_id`, `dentist_id`, `scheduled_date`, `start_time`, `end_time`, `reason`; `origin` opcional. |
| `GET /appointments` | `appointments.view` | Agenda y citas por paciente. | Query opcional `scheduled_date`, `dentist_id`, `patient_id`; devuelve un arreglo, sin `X-Total-Count`. |
| `PATCH /appointments/{id}/reschedule` | `appointments.edit` | Reprogramar. | `scheduled_date`, `start_time`, `end_time`. |
| `PATCH /appointments/{id}/cancel` | `appointments.edit` | Cancelar. | `{ cancellation_reason }` (5–500 caracteres). |
| `PATCH /appointments/{id}/status` | `appointments.edit` | Cambiar estado. | `{ status }`: `confirmada`, `atendida` o `no_asistio`. |

### Historia clínica (`/clinical-history`)

| Método y ruta | Permiso | Uso | Parámetros / cuerpo |
| --- | --- | --- | --- |
| `GET /clinical-history` | `clinical_history.view` | Historia paginada por paciente. | `patient_id` obligatorio, `limit`, `offset`. |
| `GET /clinical-history/{entry_id}` | `clinical_history.view` | Detalle de una entrada. | `entry_id` en la ruta. |
| `POST /clinical-history` | `clinical_history.create` | Registrar consulta asociada a una cita. | `appointment_id`, `motivo_consulta`, `examen`, `diagnostico`, `tratamiento`; `antecedentes` opcional. |

La historia clínica y el odontograma consultan `GET /patients/{id}/alerts` antes de atender. Si el servicio no
está disponible, la interfaz avisa y permite reintentar sin mostrar datos de otro paciente.

### Odontograma (`/odontogram`)

| Método y ruta | Permiso | Uso | Parámetros / cuerpo |
| --- | --- | --- | --- |
| `GET /odontogram/catalogs` | `odontogram.view` | Catálogo de hallazgos y procedimientos dentales. | Devuelve `{ conditions: [{ code, name }], procedures: [{ code, name }] }`, ordenados por nombre. |
| `GET /odontogram/{patient_id}` | `odontogram.view` | Estado actual por diente y superficie. | `patient_id` en la ruta. |
| `GET /odontogram/{patient_id}/history` | `odontogram.view` | Historial paginado. | `tooth_fdi`, `limit`, `offset`. |
| `POST /odontogram` | `odontogram.create` | Registrar hallazgo y/o procedimiento. | `appointment_id`, `tooth_fdi`; `surface` opcional; `condition_code`, `procedure_code`, `cups_code` (máx. 6), `notes`. |

`GET /odontogram/catalogs` requiere `odontogram.view` y devuelve los códigos internos de hallazgos y
procedimientos para poblar los select. El frontend conserva listas de respaldo del contrato si la ruta no
está disponible.

Debe enviarse al menos `condition_code` o `procedure_code`. `procedure_code` es el código interno elegido
del catálogo de procedimientos (por ejemplo, `resina`); nunca contiene un código CUPS. Si hay
`procedure_code`, `cups_code` es obligatorio y debe ser un código CUPS odontológico vigente de máximo seis
caracteres, elegido en el buscador con `dental_only=true`. Sin procedimiento no se envía `cups_code`; al
cambiar o quitar el procedimiento se limpia la selección CUPS. Para el diente completo se omite `surface`.
`OdontogramEntryOut` incluye `cups_code` y `cups_name`, que pueden venir en `null` en registros anteriores o
sin procedimiento. Los errores 400 y 422 del par procedimiento/CUPS se muestran junto al campo que
corresponde.

`cups_code` es obligatorio cuando se envía `procedure_code` y debe ser un código CUPS vigente (cualquiera,
también fuera de los marcados como odontológicos). Sin procedimiento no se muestra ni se envía, y al cambiar
o quitar el procedimiento se limpia. `OdontogramEntryOut` incluye `cups_code` y `cups_name`, que pueden venir
en `null` en registros anteriores o sin procedimiento. Los errores 400 (`cups_code invalido o no vigente`) y
422 (`cups_code es obligatorio…`, `cups_code solo aplica…`) se muestran junto al campo CUPS.

### Notificaciones (`/notifications`)

| Método y ruta | Autorización | Uso | Parámetros / cuerpo |
| --- | --- | --- | --- |
| `GET /notifications` | Sesión activa | Notificaciones del usuario. | `unread_only`, `limit`, `offset`. |
| `GET /notifications/unreadcount` | Sesión activa | Contador de no leídas de la campana. | `{ unread }`; se consulta cada 60 s y se pausa con la pestaña oculta. |
| `POST /notifications` | `notifications.create` | Crear notificación. | `user_id`, `type` (2–40), `title` (3–150), `message`; `appointment_id`, `patient_id` opcionales. |
| `PATCH /notifications/{id}/read` | Sesión activa | Marcar como leída. | `id` en la ruta. |
| `PATCH /notifications/read-all` | Sesión activa | Marcar todas como leídas. | `{ updated }`. |

### Catálogos CUPS (`/catalogs`)

| Método y ruta | Autorización | Uso | Parámetros |
| --- | --- | --- | --- |
| `GET /catalogs/cups` | Sesión activa | Buscar en el catálogo CUPS 2026. | `q` (mínimo 2; el frontend aplica 100 como tope `ui`), `dental_only` (default `true`), `limit` (máx. 50, default 20). |
| `GET /catalogs/cups/{code}` | Sesión activa | Consultar un código exacto. | `code` en la ruta. |
| `GET /catalogs/cie10` | Sesión activa | Buscar en el catálogo CIE-10. | `q` (mínimo 2; el frontend aplica 100 como tope `ui`), `dental_only` (default `true`), `limit` (1–50, default 20). |
| `GET /catalogs/cie10/{code}` | Sesión activa | Consultar un código exacto. | `code` en la ruta; acepta código con o sin punto. |

`CupsOut` es `{ code, name, section, is_dental, is_active }`. Si `q` parece un código (mayúsculas o dígitos,
hasta 6, con al menos un dígito) se buscan códigos que empiezan por él; si son palabras se buscan procedimientos
cuyo nombre contiene todas las palabras. No distingue tildes ni mayúsculas.

`src/services/catalogsService.js` normaliza espacios, limita `q` a 100 en el frontend, no llama al backend con menos de 2 y limita `limit` a 50.
`src/modules/odontograma/CupsSearch.jsx` aplica debounce de 350 ms; en el formulario del odontograma busca
solo códigos odontológicos (`dental_only=true`).
`CupsCodeLabel` consulta el nombre oficial de códigos ya guardados cuando la respuesta no lo trae.

## Endpoints retirados

Estas rutas ya no existen en el contrato y fueron eliminadas del frontend (servicios, pantallas, rutas y enlaces):

- `POST /auth/register`
- `GET /users/audit-log` (reemplazado por `GET /audit/events`)
- `GET /patients/me`, `POST /patients/me`, `PATCH /patients/me`
- `GET /clinical-history/me`
- Toda la lógica de vinculación de pacientes (`linkPatient`, `user_exists`, `has_patient_profile`, `same_clinic`)

## Paginación, fechas y errores

- Paginación general: `limit` entre 1 y 200 (default 50) y `offset` desde 0. El total viaja en `X-Total-Count`,
  expuesto por CORS. Excepción: `GET /appointments` devuelve un arreglo sin paginación declarada.
- Fechas `YYYY-MM-DD`, horas `HH:MM:SS` y fecha-hora ISO 8601 en hora de Colombia (`America/Bogota`) para la agenda.
- Formato de error general: `{"detail": "mensaje"}`. Códigos: 400 regla de negocio, 401 token inválido o vencido,
  403 sin permiso o clínica/cuenta no habilitada, 404 no existe o es de otra clínica, 409 duplicado o cruce,
  422 validación por campos, 423 cuenta bloqueada temporalmente, 500 error interno y 502 fallo de subida de
  documentos.
- El frontend muestra el mensaje del backend para 400, 403, 404, 409, 423 y 502; para 5xx genéricos usa un mensaje
  seguro. Los 422 se asocian al campo indicado por `loc`.
- En las pantallas nuevas, un **404** o **405** se interpreta como «Esta función aún no está disponible en este
  servidor» (`src/utils/apiAvailability.js`). No se trata como sesión vencida: el cliente API solo invalida la
  sesión ante un 401 confirmado. La pantalla sigue mostrando el resto de sus datos y el botón de reintentar cuando
  aplica.

## Endpoints que el frontend no debe usar

- `POST /internal/run-reminders`: es exclusivo del cron del backend.
- `/docs`, `/redoc` y `/openapi.json`: solo están disponibles fuera de producción.
- No se usa `GET /` (estado del servicio) en la interfaz.

## Modo de vista previa

`PREVIEW_MODE` solo se activa con `VITE_PREVIEW_MODE=true`; `.env.example` lo deja en `false`. En ese modo
`AuthContext` arranca con un usuario de demostración y `usersService` devuelve datos fijos y rechaza escrituras.
La auditoría usa datos de ejemplo y las pestañas de configuración con endpoints nuevos muestran un aviso en lugar
de llamar a la API. Las páginas clínicas y el registro de clínicas siguen llamando a la API real: para probarlas
se necesita `VITE_PREVIEW_MODE=false`, iniciar sesión y tener los permisos correspondientes.

## CORS y despliegue

El backend debe permitir el origen exacto del frontend (con protocolo y sin barra final) y exponer
`X-Total-Count`. Para desarrollo local se usan `http://localhost:5173` y `http://localhost:8080`. La lista real de
orígenes la configura el backend y queda **pendiente de confirmar con el equipo de backend**.
