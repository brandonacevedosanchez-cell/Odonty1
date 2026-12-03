import { useEffect, useMemo, useState } from 'react';
import PageHeader from '../components/PageHeader.jsx';
import ClinicSettings from '../modules/clinicas/ClinicSettings.jsx';
import { usePermissions } from '../hooks/usePermissions.js';
import AccountSection from './settings/AccountSection.jsx';
import BillingSettingsSection from './settings/BillingSettingsSection.jsx';
import ClinicConfigPanel from './settings/ClinicConfigPanel.jsx';
import PrivacyPolicySection from './settings/PrivacyPolicySection.jsx';
import SecuritySection from './settings/SecuritySection.jsx';
import SubscriptionSection from './settings/SubscriptionSection.jsx';
import {
  AGENDA_FIELDS,
  REMINDER_FIELDS,
  availableSettingsTabs,
} from './settings/clinicConfig.js';

export default function SettingsPage() {
  const { can, role } = usePermissions();
  const tabs = useMemo(() => availableSettingsTabs(can, role), [can, role]);
  const [active, setActive] = useState(tabs[0]?.id ?? 'account');

  useEffect(() => {
    if (!tabs.some((tab) => tab.id === active)) setActive(tabs[0]?.id ?? 'account');
  }, [active, tabs]);

  return (
    <>
      <PageHeader
        title="Configuración"
        description="Administra tu cuenta, la seguridad y la configuración de tu clínica."
      />

      <div className="module-tabs settings-tabs" role="tablist" aria-label="Secciones de configuración">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`settings-tab-${tab.id}`}
            aria-selected={active === tab.id}
            aria-controls={`settings-panel-${tab.id}`}
            className={active === tab.id ? 'module-tabs__active' : ''}
            onClick={() => setActive(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        className="settings-panel"
        role="tabpanel"
        id={`settings-panel-${active}`}
        aria-labelledby={`settings-tab-${active}`}
      >
        {active === 'account' && <AccountSection />}
        {active === 'security' && <SecuritySection />}
        {active === 'clinic' && <ClinicSettings />}
        {active === 'schedule' && (
          <ClinicConfigPanel
            kind="agenda"
            title="Agenda"
            description="Horario de atención, días hábiles y duración predeterminada de las citas."
            fields={AGENDA_FIELDS}
          />
        )}
        {active === 'reminders' && (
          <ClinicConfigPanel
            kind="reminders"
            title="Recordatorios"
            description="Avisos de cita y de control. Usa 0 para apagar un aviso; el segundo debe ser menor o igual que el primero."
            fields={REMINDER_FIELDS}
          />
        )}
        {active === 'billing' && <BillingSettingsSection />}
        {active === 'privacy' && <PrivacyPolicySection />}
        {active === 'subscription' && <SubscriptionSection />}
      </div>
    </>
  );
}
