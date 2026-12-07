import { useEffect, useState } from 'react';
import { useParams, Link, useLocation } from 'react-router-dom';
import { getUser } from '../api/users.js';
import { useAuth } from '../context/AuthContext.jsx';
import DashboardView from '../components/DashboardView.jsx';
import Icon from '../components/Icon.jsx';
import { PageBand, PageBody } from '../components/layout/Page.jsx';
import PersonTimeOff from '../components/timeOff/PersonTimeOff.jsx';
import Alert from '../components/ui/Alert.jsx';
import { TabList, useTab, useTabIds } from '../components/ui/Tabs.jsx';

const TABS = [{ id: 'dashboard', label: 'Dashboard' }, { id: 'time-off', label: 'Time off' }];

// Time off is kept for active administrators and employees.
const keepsTimeOff = (person) => Number(person.is_active) === 1 && ['admin', 'employee'].includes(person.role);

// Admins and assigned viewers read a person's dashboard and, for someone with time off, their time
// off, on two tabs. Both are read-only, except that administrators can edit entries and cancel
// time off and overtime.
export default function UserDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const [target, setTarget] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useTab(TABS);
  const tabIds = useTabIds();
  const admin = user.role === 'admin';
  // Where the person was opened from, kept as the tabs and filters change the address.
  const [cameFrom] = useState(location.state?.back);

  useEffect(() => {
    setTarget(null);
    setError('');
    getUser(id).then(setTarget).catch((e) => setError(e.message));
  }, [id]);

  // Back to the page the person was chosen from, at the top of the band: Administration's Time off
  // tab when they came from it.
  const backTo = admin ? (cameFrom === 'time-off' ? '/admin?tab=time-off' : '/admin') : '/viewer';
  const back = (
    <Link to={backTo} className="-ml-1 mb-2 inline-flex min-h-10 items-center gap-1 rounded-control pr-2 text-sm font-semibold text-band-ink hover:underline">
      <Icon name="chevronLeft" className="h-4 w-4" />{admin ? 'Administration' : 'People'}
    </Link>
  );

  if (error || !target) {
    return (
      <>
        <PageBand>{back}</PageBand>
        <PageBody>
          {error ? <Alert>{error}</Alert> : <p role="status" className="panel py-16 text-center text-sm font-medium text-ink-3">Loading…</p>}
        </PageBody>
      </>
    );
  }

  const tabbed = keepsTimeOff(target);
  const tabs = tabbed && <TabList ids={tabIds} label={target.name} tabs={TABS} current={tab} onSelect={setTab} />;
  const bodyProps = tabbed ? { role: 'tabpanel', id: tabIds.panel, 'aria-labelledby': tabIds.tab(tab) } : undefined;

  if (tabbed && tab === 'time-off') {
    return <PersonTimeOff person={target} admin={admin} back={back} tabs={tabs} bodyProps={bodyProps} />;
  }
  return (
    <DashboardView
      userId={Number(id)}
      canEdit={admin}
      title={target.name}
      subtitle={target.email}
      back={back}
      tabs={tabs}
      bodyProps={bodyProps}
    />
  );
}
