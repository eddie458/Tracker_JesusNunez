import { useState } from 'react';
import AppearanceSettings from '../components/account/AppearanceSettings.jsx';
import IntegrationTokens, { TOKEN_ROLES } from '../components/account/IntegrationTokens.jsx';
import ProfileSettings from '../components/account/ProfileSettings.jsx';
import Icon from '../components/Icon.jsx';
import { PageBand, PageBody } from '../components/layout/Page.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { TabList, TabPanel, useTab, useTabIds } from '../components/ui/Tabs.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { roleName } from '../utils/people.js';

const PROFILE = { id: 'profile', label: 'Profile' };
const APPEARANCE = { id: 'appearance', label: 'Appearance' };
const INTEGRATIONS = { id: 'integrations', label: 'Integrations' };

// Your details and password, how the app looks, and the tokens AI clients use, each in a tab.
// Viewers don't own work, so they have no Integrations tab.
export default function AccountPage() {
  const { user } = useAuth();
  const tabs = TOKEN_ROLES.includes(user.role) ? [PROFILE, APPEARANCE, INTEGRATIONS] : [PROFILE, APPEARANCE];
  const [tab, setTab] = useTab(tabs);
  const tabIds = useTabIds();
  const [creating, setCreating] = useState(false);

  const action = tab === INTEGRATIONS.id && (
    <button type="button" className="btn-band-primary" onClick={() => setCreating(true)}><Icon name="plus" className="h-4 w-4" />New token</button>
  );

  return (
    <>
      <PageBand className="space-y-5">
        <PageHeader title="Account" meta={`${user.name}, ${roleName(user.role)}`} actions={action} />
        <TabList ids={tabIds} label="Account" tabs={tabs} current={tab} onSelect={setTab} />
      </PageBand>
      <PageBody>
        <TabPanel ids={tabIds} current={tab}>
          {tab === PROFILE.id && <ProfileSettings />}
          {tab === APPEARANCE.id && <AppearanceSettings />}
          {tab === INTEGRATIONS.id && <IntegrationTokens creating={creating} onCreatingChange={setCreating} />}
        </TabPanel>
      </PageBody>
    </>
  );
}
