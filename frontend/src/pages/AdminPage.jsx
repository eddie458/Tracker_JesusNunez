import { useCallback, useEffect, useState } from 'react';
import { decideOvertime, decideTimeOffRequest, listWaitingRequests, removeDayOff } from '../api/timeOff.js';
import { deactivateUser, deleteProject, listProjects, listUsers } from '../api/users.js';
import AccessTab, { AccessPanel } from '../components/admin/AccessTab.jsx';
import AddPersonPanel from '../components/admin/AddPersonPanel.jsx';
import { DayOffPanel } from '../components/admin/DaysOff.jsx';
import EditUserDialog from '../components/admin/EditUserDialog.jsx';
import { LimitsPanel, SavingPanel } from '../components/admin/Overtime.jsx';
import { EmployerPanel, PremiumPanel } from '../components/admin/Payroll.jsx';
import PeopleTab from '../components/admin/PeopleTab.jsx';
import { KindPanel } from '../components/admin/PermissionKinds.jsx';
import ProjectsTab, { ProjectPanel } from '../components/admin/ProjectsTab.jsx';
import TimeOffTab, { AdjustPanel, EmploymentPanel, PolicyPanel } from '../components/admin/TimeOffTab.jsx';
import Icon from '../components/Icon.jsx';
import { PageBand, PageBody } from '../components/layout/Page.jsx';
import Alert from '../components/ui/Alert.jsx';
import { useConfirm } from '../components/ui/ConfirmDialog.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { TabList, TabPanel, useTab, useTabIds } from '../components/ui/Tabs.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { fmtDuration } from '../utils/format.js';
import { dateText, requestKindText, requestWhen } from '../utils/timeOff.js';

const TABS = [
  { id: 'people', label: 'People' },
  { id: 'projects', label: 'Projects' },
  { id: 'access', label: 'Viewer access' },
  { id: 'time-off', label: 'Time off' },
];
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// People, projects, viewer access and time off, each a plain table. Details sit beside the
// people, and adding or changing anything happens in the side panel.
export default function AdminPage() {
  const { user } = useAuth();
  const [tab, setTab] = useTab(TABS);
  const tabIds = useTabIds();
  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // Requests for time off and overtime waiting for approval, { requests, overtime }: null until
  // they load.
  const [waiting, setWaiting] = useState(null);
  // The request or overtime being approved or declined while it saves, as 'request-3' or
  // 'overtime-5'.
  const [deciding, setDeciding] = useState(null);
  // The side panel open, if any: { kind: 'person' | 'edit' | 'project' | 'access' | 'employment'
  // | 'adjust' | 'policy' | 'saving' | 'premium' | 'employer' | 'limits' | 'day-off' | 'permission-kind', ... }.
  const [panel, setPanel] = useState(null);
  // Bumped after a change that Viewer access or Time off shows, so they reload.
  const [revision, setRevision] = useState(0);
  const confirm = useConfirm();
  const { show } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [people, list, pending] = await Promise.all([listUsers(), listProjects(), listWaitingRequests()]);
      setUsers(people);
      setProjects(list);
      setWaiting({ requests: pending.requests, overtime: pending.overtime ?? [] });
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  // After a panel saves: close it, say what happened and show the change.
  const done = async (message) => {
    setPanel(null);
    show(message);
    setRevision(value => value + 1);
    await load();
  };

  const deactivate = async (person) => {
    if (!(await confirm({
      title: `Deactivate ${person.name}?`,
      message: `${person.name.split(' ')[0]} can no longer sign in. Logged hours stay in reports.`,
      confirmLabel: 'Deactivate',
    }))) return;
    try { await deactivateUser(person.id); await done(`${person.name} was deactivated.`); }
    catch (err) { show(err.message, { tone: 'error' }); }
  };

  const removeProject = async (project) => {
    if (!(await confirm({
      title: `Delete ${project.name}?`,
      message: 'Its entries keep their hours but lose this project. This can’t be undone.',
      confirmLabel: 'Delete project',
    }))) return;
    try { await deleteProject(project.id); await done(`${project.name} was deleted.`); }
    catch (err) { show(err.message, { tone: 'error' }); }
  };

  // Approving keeps the request's days; declining, which asks first, gives them back. Either way
  // the list reloads, so a request someone has just cancelled goes from it.
  const decide = async (request, decision) => {
    const first = request.person.split(' ')[0];
    const when = requestWhen(request);
    if (decision === 'decline' && !(await confirm({
      title: `Decline ${first}’s request?`,
      message: `${requestKindText(request)}, ${when}. ${first} sees it as declined and can ask again.`,
      confirmLabel: 'Decline request',
      cancelLabel: 'Keep it waiting',
    }))) return;
    setDeciding(`request-${request.id}`);
    try {
      await decideTimeOffRequest(request.id, decision);
      await done(`${decision === 'approve' ? 'Approved' : 'Declined'} ${first}’s request for ${when}.`);
    } catch (err) {
      show(err.message, { tone: 'error' });
      await load();
    } finally {
      setDeciding(null);
    }
  };

  // Approving overtime makes it count for pay or banked time; declining, which asks first, leaves
  // it out.
  const decideEntry = async (entry, decision) => {
    const first = entry.person.split(' ')[0];
    const when = `${dateText(entry.date, { month: 'short', year: false })}, ${entry.start_time}–${entry.end_time}`;
    if (decision === 'decline' && !(await confirm({
      title: `Decline ${first}’s overtime?`,
      message: `${fmtDuration(entry.minutes)} on ${when}. ${first} sees it as declined and can log it again.`,
      confirmLabel: 'Decline overtime',
      cancelLabel: 'Keep it waiting',
    }))) return;
    setDeciding(`overtime-${entry.id}`);
    try {
      await decideOvertime(entry.id, decision);
      await done(`${decision === 'approve' ? 'Approved' : 'Declined'} ${first}’s overtime on ${when}.`);
    } catch (err) {
      show(err.message, { tone: 'error' });
      await load();
    } finally {
      setDeciding(null);
    }
  };

  const removeDay = async (day) => {
    const date = dateText(day.date, { weekday: 'long' });
    if (!(await confirm({
      title: `Remove ${day.name}?`,
      message: `${date} stops being a day off, so vacation on it uses a day again.`,
      confirmLabel: 'Remove day off',
    }))) return;
    try { await removeDayOff(day.id); await done(`Removed ${day.name}, ${date}.`); }
    catch (err) { show(err.message, { tone: 'error' }); }
  };

  // The Time off tab shows how many requests and entries of overtime wait for approval.
  const waitingCount = waiting ? waiting.requests.length + waiting.overtime.length : 0;
  const tabs = TABS.map(item => (item.id === 'time-off' && waitingCount
    ? { ...item, count: waitingCount, countLabel: `${waitingCount} waiting for approval` } : item));

  const action = {
    people: <button type="button" className="btn-band-primary" onClick={() => setPanel({ kind: 'person', role: 'employee' })}><Icon name="plus" className="h-4 w-4" />Add person</button>,
    projects: <button type="button" className="btn-band-primary" onClick={() => setPanel({ kind: 'project', project: null })}><Icon name="plus" className="h-4 w-4" />Add project</button>,
    access: <button type="button" className="btn-band-primary" onClick={() => setPanel({ kind: 'person', role: 'viewer' })}><Icon name="plus" className="h-4 w-4" />Add viewer</button>,
  }[tab];

  return (
    <>
      <PageBand className="space-y-5">
        <PageHeader title="Administration" meta={loading && !users.length ? 'Loading…' : `${count(users.length, 'person', 'people')}, ${count(projects.length, 'project', 'projects')}`} actions={action} />
        <TabList ids={tabIds} label="Administration" tabs={tabs} current={tab} onSelect={setTab} />
      </PageBand>
      <PageBody>
        {error && <Alert action={<button type="button" className="btn-outline min-h-9 px-3 py-1.5 text-xs" onClick={load}>Try again</button>}>{error}</Alert>}
        <TabPanel ids={tabIds} current={tab}>
          {tab === 'people' && (
            <PeopleTab users={users} currentUserId={user.id} onEdit={person => setPanel({ kind: 'edit', person })} onDeactivate={deactivate} />
          )}
          {tab === 'projects' && (
            <ProjectsTab projects={projects} onEdit={project => setPanel({ kind: 'project', project })} onDelete={removeProject} />
          )}
          {tab === 'access' && (
            <AccessTab users={users} revision={revision} onChange={(viewer, current) => setPanel({ kind: 'access', viewer, current })} />
          )}
          {tab === 'time-off' && (
            <TimeOffTab revision={revision} waiting={waiting} deciding={deciding} onDecide={decide} onDecideOvertime={decideEntry}
              onEdit={(person, context) => setPanel({ kind: 'employment', person, ...context })}
              onAdjust={(person, context) => setPanel({ kind: 'adjust', person, ...context })} onPolicy={context => setPanel({ kind: 'policy', ...context })}
              onSaving={saving => setPanel({ kind: 'saving', saving })} onPremium={premium => setPanel({ kind: 'premium', premium })}
              onEmployer={employer => setPanel({ kind: 'employer', employer })} onLimits={set => setPanel({ kind: 'limits', set })}
              onAddDayOff={() => setPanel({ kind: 'day-off' })} onRemoveDayOff={removeDay}
              onEditKind={permissionKind => setPanel({ kind: 'permission-kind', permissionKind })} />
          )}
        </TabPanel>
      </PageBody>

      {panel?.kind === 'person' && (
        <AddPersonPanel role={panel.role} onClose={() => setPanel(null)} onCreated={person => done(`${person.name} was added.`)} />
      )}
      {panel?.kind === 'edit' && (
        <EditUserDialog account={panel.person} users={users} onClose={() => setPanel(null)} onSaved={person => done(`Saved changes to ${person.name}.`)} />
      )}
      {panel?.kind === 'project' && (
        <ProjectPanel project={panel.project} projects={projects} onClose={() => setPanel(null)}
          onSaved={project => done(panel.project ? `Saved ${project.name}.` : `${project.name} was added.`)} />
      )}
      {panel?.kind === 'access' && (
        <AccessPanel viewer={panel.viewer} users={users} current={panel.current} onClose={() => setPanel(null)}
          onSaved={viewer => done(`Saved what ${viewer.name} can view.`)} />
      )}
      {panel?.kind === 'employment' && (
        <EmploymentPanel person={panel.person} companyRule={panel.companyRule} today={panel.today} onClose={() => setPanel(null)}
          onSaved={person => done(`Saved the time off details for ${person.name}.`)} />
      )}
      {panel?.kind === 'adjust' && (
        <AdjustPanel person={panel.person} today={panel.today} onClose={() => setPanel(null)}
          onSaved={(person, balance) => done(`Adjusted the ${balance === 'bank' ? 'banked time' : 'vacation days'} for ${person.name}.`)} />
      )}
      {panel?.kind === 'policy' && (
        <PolicyPanel companyRule={panel.companyRule} onClose={() => setPanel(null)} onSaved={() => done('Saved when vacation days start.')} />
      )}
      {panel?.kind === 'saving' && (
        <SavingPanel saving={panel.saving} onClose={() => setPanel(null)} onSaved={() => done('Saved how overtime is saved as time off.')} />
      )}
      {panel?.kind === 'premium' && (
        <PremiumPanel premium={panel.premium} onClose={() => setPanel(null)} onSaved={() => done('Saved when the vacation premium is paid.')} />
      )}
      {panel?.kind === 'employer' && (
        <EmployerPanel employer={panel.employer} onClose={() => setPanel(null)}
          onSaved={name => done(name ? 'Saved the employer’s name for the yearly statements.' : 'The yearly statements now leave the employer’s name blank.')} />
      )}
      {panel?.kind === 'limits' && (
        <LimitsPanel set={panel.set} onClose={() => setPanel(null)}
          onSaved={limits => done(`Saved the overtime limits from ${dateText(limits.starts_on)}.`)} />
      )}
      {panel?.kind === 'day-off' && <DayOffPanel onClose={() => setPanel(null)} onSaved={done} />}
      {panel?.kind === 'permission-kind' && (
        <KindPanel kind={panel.permissionKind} onClose={() => setPanel(null)}
          onSaved={saved => done(panel.permissionKind ? `Saved ${saved.name}.` : `${saved.name} was added.`)} />
      )}
    </>
  );
}
