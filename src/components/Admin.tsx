import {useCallback, useEffect, useState, type ReactNode} from 'react';
import {closeDialog, fail, loadContacts, loadDirectory, refreshSettings, snack} from '../actions';
import {api, ApiError} from '../lib/api';
import {damageText} from '../lib/damages';
import {useOutsideClick} from '../lib/outsideClick';
import {set, tr, useApp, useT, type AdminTab} from '../store';
import type {CommonDamage, Employee, PackageType, User} from '../types';
import {EMAIL} from './Mail';
import {Field, Icon, IconButton, Modal, PasswordField} from './ui';

const TABS: [AdminTab, string, string][] = [['employees', 'badge', 'employees'], ['roles', 'work', 'jobRoles'], ['types', 'inventory_2', 'packageTypes'], ['damages', 'report_problem', 'commonDamages'], ['contacts', 'contact_mail', 'mailContacts'], ['users', 'manage_accounts', 'users']];
const PANELS = {employees: Employees, roles: Roles, types: Types, damages: Damages, contacts: Contacts, users: Users};
const REPORT_FIELDS: [string, string][] = [['WORK_MANAGER', 'workManager'], ['STOREKEEPER', 'storekeeperName'], ['FORKLIFT_OPERATORS', 'forkliftOperators'], ['WORKERS', 'workers']];
const ICONS = ['forklift', 'engineering', 'warehouse', 'construction', 'fact_check', 'badge', 'person', 'groups', 'supervisor_account', 'support_agent', 'handyman', 'security',
    'cleaning_services', 'local_shipping', 'directions_boat', 'directions_car', 'inventory_2', 'pallet', 'grid_on', 'package_2', 'deployed_code', 'shelves', 'propane_tank',
    'oil_barrel', 'crib', 'view_in_ar', 'widgets', 'category', 'luggage', 'conveyor_belt', 'scale', 'label', 'work', 'star', 'bolt'];

export function Admin() {
    const tab = useApp(s => s.adminTab);
    const t = useT(), Panel = PANELS[tab];
    return <Modal className="admin" onClose={closeDialog} title={<><Icon name="admin_panel_settings"/> <span>{t('admin')}</span></>}>
        <nav className="tabs" role="tablist">{TABS.map(([id, icon, label]) =>
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => set({adminTab: id})}><Icon name={icon}/><span>{t(label)}</span></button>)}</nav>
        <section className="tab-panel"><Panel/></section>
    </Modal>;
}

/** After any change: the lists the report uses (people, package types) are loaded again. */
const directoryChanged = () => Promise.all([loadDirectory(), refreshSettings()]);
/** Runs a change on the server and tells the result. True when it worked. */
async function change(work: () => Promise<unknown>, done: string, then: () => unknown): Promise<boolean> {
    try { await work(); await then(); snack(tr(done)); return true; } catch (e) { fail(e); return false; }
}
const orNull = (v: string) => v.trim() || null;

// ---------------------------------------------------------------- a table whose rows are edited in place
type Draft = Record<string, string | boolean>;
type Cell = {f: string; type?: 'check' | 'number' | 'icon' | 'select'; max?: number; dir?: 'ltr' | 'rtl'; fallback?: string; options?: [string, string][]; placeholder?: string; hint?: string; fixed?: boolean; shown?: string};      // shown: what is used while the cell is empty

/** One row; without `item` it is the empty "add new" row at the end. */
function EditRow({cells, item, defaults, add, onSave, onDelete, extra}: {cells: Cell[]; item?: object; defaults?: Draft; add: string; extra?: ReactNode; onSave: (d: Draft) => Promise<boolean>; onDelete?: () => void}) {
    const t = useT();
    const start = (): Draft => Object.fromEntries(cells.map(c => {
        const v = (item as Record<string, unknown> | undefined)?.[c.f] ?? defaults?.[c.f];
        return [c.f, c.type === 'check' ? !!v : v == null ? '' : String(v)];
    }));
    const [draft, setDraft] = useState(start);
    useEffect(() => { if (item) setDraft(start()); }, [item]);
    const edit = (f: string, v: string | boolean) => setDraft({...draft, [f]: v});
    return <tr className={item ? '' : 'new-row'}>
        {cells.map((c, i) => {
            const v = draft[c.f];
            if (c.type === 'check') return <td key={c.f} className="center"><input type="checkbox" aria-label={t(c.f)} checked={!!v} onChange={e => edit(c.f, e.target.checked)}/></td>;
            if (c.type === 'icon') return <td key={c.f} className="c-icon"><IconChoice icon={String(v)} fallback={c.fallback!} onChoose={x => edit(c.f, x)}/></td>;
            if (c.type === 'select') return <td key={c.f}><select aria-label={t(c.f)} value={String(v)} onChange={e => edit(c.f, e.target.value)}><option value="">{t('fieldNone')}</option>{c.options!.map(([o, label]) => <option key={o} value={o}>{t(label)}</option>)}</select></td>;
            if (c.fixed && item) return <td key={c.f} className="c-code"><b className="mono">{String(v)}</b></td>;
            return <td key={c.f}><input type={c.type ?? 'text'} min={0} max={c.type ? 9999 : undefined} maxLength={c.max} dir={c.dir} aria-label={t(c.hint ?? c.f)} value={String(v)}
                                        placeholder={item ? c.shown ?? '' : c.placeholder ?? (i === cells.findIndex(x => x.f === 'name') ? t(add) : '')} onChange={e => edit(c.f, e.target.value)}/></td>;
        })}
        {extra}
        <td className="acts">
            <IconButton className={`small-icon ${item ? '' : 'primary'}`} icon={item ? 'save' : 'add'} title={t(item ? 'save' : add)} onClick={async () => { if (await onSave(draft) && !item) setDraft(start()); }}/>
            {onDelete && <IconButton className="small-icon danger" icon="delete" title={t('delete')} onClick={onDelete}/>}
        </td>
    </tr>;
}

function IconChoice({icon, fallback, onChoose}: {icon: string; fallback: string; onChoose: (icon: string) => void}) {
    const [at, setAt] = useState<{top: number; left: number} | null>(null);
    const t = useT();
    const root = useOutsideClick<HTMLSpanElement>(!!at, () => setAt(null));
    const open = (b: HTMLElement) => {
        const r = b.getBoundingClientRect(), width = 280, height = 260;
        const start = document.documentElement.dir === 'rtl' ? r.right - width : r.left;
        setAt({top: Math.max(8, Math.min(r.bottom + 4, window.innerHeight - height)), left: Math.max(8, Math.min(start, window.innerWidth - width - 8))});
    };
    return <span ref={root}>
        <button type="button" className="icon-choose" title={t('chooseIcon')} aria-label={t('chooseIcon')} onClick={e => at ? setAt(null) : open(e.currentTarget)}><Icon name={icon || fallback}/></button>
        {at && <div className="icon-picker" role="listbox" style={at}>{ICONS.map(name =>
            <button key={name} type="button" title={name} className={name === icon ? 'selected' : ''} onClick={() => { onChoose(name); setAt(null); }}><Icon name={name}/></button>)}</div>}
    </span>;
}

const Head = ({children}: {children: ReactNode}) => <thead><tr>{children}</tr></thead>;

// ---------------------------------------------------------------- employees
function Employees() {
    const {roles, employees} = useApp(s => s.directory);
    const t = useT();
    const [query, setQuery] = useState(''), [role, setRole] = useState<number | null>(null), [editing, setEditing] = useState<Employee | 'new' | null>(null);
    const q = query.trim().toLocaleLowerCase();
    const list = employees.filter(e => (role === null || e.roleIds.includes(role)) && (!q || e.fullName.toLocaleLowerCase().includes(q) || (e.phone ?? '').includes(q)));
    const chip = (id: number | null, label: string, icon: string, n: number) => <button key={id ?? 'all'} type="button" className={`filter-chip ${role === id ? 'on' : ''}`} onClick={() => setRole(id)}>
        <Icon name={icon}/><span className="fc-l">{label}</span><span className="fc-n">{n}</span></button>;
    const remove = (e: Employee) => { if (confirm(tr('confirmDeleteEmployee', e.fullName))) void change(() => api(`/api/v1/employees/${e.id}`, 'DELETE'), 'employeeDeleted', directoryChanged); };
    return <>
        <div className="panel-tools">
            <div className="field outlined search"><Icon name="search" className="lead"/><input id="empSearch" placeholder=" " autoComplete="off" value={query} onChange={e => setQuery(e.target.value)}/><label htmlFor="empSearch">{t('searchEmployees')}</label></div>
            <div className="role-filter">{chip(null, t('employees'), 'groups', employees.length)}{roles.map(r => chip(r.id, r.name, r.icon || 'work', employees.filter(e => e.roleIds.includes(r.id)).length))}</div>
            <button type="button" className="btn filled" onClick={() => setEditing('new')}><Icon name="person_add"/> <span>{t('addEmployee')}</span></button>
        </div>
        {editing && <EmployeeForm key={editing === 'new' ? 'new' : editing.id} employee={editing === 'new' ? null : editing} role={role} onClose={() => setEditing(null)}/>}
        <ul className="emp-list">
            {list.map(e => {
                const own = e.roleIds.flatMap(id => roles.find(r => r.id === id) ?? []);
                return <li key={e.id} className={`emp ${e.active ? '' : 'inactive'}`}>
                    <span className="emp-avatar">{e.fullName.split(' ').map(w => w[0]).slice(0, 2).join('')}</span>
                    <div className="emp-main">
                        <div className="emp-name"><span className="nm">{e.fullName}</span>{!e.active && <span className="chip off">{t('inactive')}</span>}</div>
                        <div className="emp-roles">{own.map(r => <span key={r.id} className="role-chip"><Icon name={r.icon || 'work'}/><span>{r.name}</span></span>)}{!own.length && <span className="role-chip none">{t('noRoles')}</span>}</div>
                    </div>
                    {e.phone && <a className="emp-phone" dir="ltr" href={`tel:${e.phone.replace(/[^0-9+]/g, '')}`}>{e.phone}</a>}
                    <IconButton className="small-icon emp-edit" icon="edit" title={t('edit')} onClick={() => setEditing(e)}/>
                    <IconButton className="small-icon emp-del" icon="delete" title={t('delete')} onClick={() => remove(e)}/>
                </li>;
            })}
            {!list.length && <li className="emp-empty"><Icon name="person_search"/><span>{t('noEmployees')}</span></li>}
        </ul>
    </>;
}

function EmployeeForm({employee: e, role, onClose}: {employee: Employee | null; role: number | null; onClose: () => void}) {
    const roles = useApp(s => s.directory.roles);
    const t = useT();
    const [fullName, setFullName] = useState(e?.fullName ?? ''), [phone, setPhone] = useState(e?.phone ?? ''), [active, setActive] = useState(e?.active ?? true);
    const [roleIds, setRoleIds] = useState<number[]>(e?.roleIds ?? (role === null ? [] : [role])), [invalid, setInvalid] = useState<string[]>([]);
    const save = async () => {
        if (!fullName.trim()) return setInvalid(['fullName']);
        const body = {fullName: fullName.trim(), phone: orNull(phone), active, roleIds};
        try {
            await (e ? api(`/api/v1/employees/${e.id}`, 'PUT', body) : api('/api/v1/employees', 'POST', body));
            onClose();
            snack(tr('employeeSaved'));
            await directoryChanged();
        } catch (err) { if (err instanceof ApiError) setInvalid(Object.keys(err.fields)); fail(err); }
    };
    return <form className="editor" noValidate onSubmit={x => { x.preventDefault(); void save(); }}>
        <h3><Icon name="badge"/> <span>{t(e ? 'editEmployee' : 'addEmployee')}</span></h3>
        <div className="grid">
            <Field label={t('fullName')} required maxLength={100} autoFocus invalid={invalid.includes('fullName')} value={fullName} onChange={x => setFullName(x.target.value)}/>
            <Field label={t('phone')} maxLength={30} inputMode="tel" dir="ltr" invalid={invalid.includes('phone')} value={phone} onChange={x => setPhone(x.target.value)}/>
        </div>
        <div className="role-toggles">{roles.filter(r => r.active || e?.roleIds.includes(r.id)).map(r => <label key={r.id} className="role-toggle">
            <input type="checkbox" checked={roleIds.includes(r.id)} onChange={x => setRoleIds(x.target.checked ? [...roleIds, r.id] : roleIds.filter(i => i !== r.id))}/><Icon name={r.icon || 'work'}/><span>{r.name}</span></label>)}</div>
        <label className="switch"><input type="checkbox" checked={active} onChange={x => setActive(x.target.checked)}/><span>{t('active')}</span></label>
        <div className="dialog-actions">
            <button type="button" className="btn text" onClick={onClose}>{t('cancel')}</button>
            <button type="submit" className="btn filled"><Icon name="save"/> <span>{t('save')}</span></button>
        </div>
    </form>;
}

// ---------------------------------------------------------------- job roles, package types, e-mail contacts
/** Saves one row of a simple list (POST = new, PUT = existing). The name is always needed. */
const saveRow = (url: string, id: number | undefined, body: object, done: string, then: () => unknown) =>
    change(() => id ? api(`${url}/${id}`, 'PUT', body) : api(url, 'POST', body), done, then);
const order = (d: Draft) => d.sortOrder === '' ? null : Number(d.sortOrder);

function Roles() {
    const roles = useApp(s => s.directory.roles);
    const t = useT(), url = '/api/v1/job-roles';
    const cells: Cell[] = [{f: 'icon', type: 'icon', fallback: 'work'}, {f: 'name', max: 60, hint: 'roleName'}, {f: 'reportField', type: 'select', options: REPORT_FIELDS}, {f: 'sortOrder', type: 'number', hint: 'order'}, {f: 'active', type: 'check'}];
    const save = (id?: number) => async (d: Draft) => !!orNull(String(d.name)) && saveRow(url, id, {name: String(d.name).trim(), icon: d.icon || null, reportField: d.reportField || null, sortOrder: order(d), active: d.active}, 'roleSaved', directoryChanged);
    return <div className="table-wrap"><table className="tally dir-table">
        <Head><th className="c-icon">{t('icon')}</th><th>{t('roleName')}</th><th>{t('reportField')}</th><th className="c-num">{t('order')}</th><th className="c-chk">{t('active')}</th><th className="c-num">{t('employeesCount')}</th><th className="c-act2"/></Head>
        <tbody>
        {roles.map(r => <EditRow key={r.id} cells={cells} item={r} add="addRole" extra={<td className="center count">{r.employees}</td>} onSave={save(r.id)}
                                 onDelete={() => { if (confirm(tr('confirmDeleteRole', r.name))) void change(() => api(`${url}/${r.id}`, 'DELETE'), 'roleDeleted', directoryChanged); }}/>)}
        <EditRow cells={cells} add="addRole" defaults={{active: true}} extra={<td className="center count"/>} onSave={save()}/>
        </tbody>
    </table></div>;
}

function Types() {
    const [types, setTypes] = useState<PackageType[]>([]);
    const t = useT(), url = '/api/v1/package-types';
    const load = useCallback(() => api<PackageType[]>(url).then(setTypes).catch(fail), []);
    useEffect(() => { void load(); }, [load]);
    const reload = () => Promise.all([load(), directoryChanged()]);
    const cells: Cell[] = [{f: 'icon', type: 'icon', fallback: 'inventory_2'}, {f: 'code', max: 20, dir: 'ltr', fixed: true, placeholder: 'DRUM'}, {f: 'name', max: 60, dir: 'rtl', hint: 'ptName'}, {f: 'nameEn', max: 60, dir: 'ltr', hint: 'English'},
        {f: 'nameRu', max: 60, dir: 'ltr', hint: 'Русский'}, {f: 'sortOrder', type: 'number', hint: 'order'}, {f: 'active', type: 'check'}];
    const save = (id?: number) => async (d: Draft) => !!orNull(String(d.code)) && saveRow(url, id, {code: String(d.code).trim().toUpperCase(), name: orNull(String(d.name)), nameEn: orNull(String(d.nameEn)), nameRu: orNull(String(d.nameRu)),
        icon: d.icon || null, sortOrder: order(d), active: d.active}, 'ptSaved', reload);
    return <div className="table-wrap"><table className="tally dir-table">
        <Head><th className="c-icon">{t('icon')}</th><th className="c-code">{t('code')}</th><th>{t('ptName')}</th><th>English</th><th>Русский</th><th className="c-num">{t('order')}</th><th className="c-chk">{t('active')}</th><th className="c-act2"/></Head>
        <tbody>
        {types.map(p => <EditRow key={p.id} cells={cells} item={p} add="addPackageType" onSave={save(p.id)}
                                 onDelete={() => { if (confirm(tr('confirmDeletePt', p.code))) void change(() => api(`${url}/${p.id}`, 'DELETE'), 'ptDeleted', reload); }}/>)}
        <EditRow cells={cells} add="addPackageType" defaults={{active: true}} onSave={save()}/>
        </tbody>
    </table></div>;
}

function Damages() {
    const damages = useApp(s => s.directory.damages), lang = useApp(s => s.lang);
    const t = useT(), url = '/api/v1/common-damages';
    // the chosen language comes first
    const texts = [{f: 'text', lang: 'he', name: 'עברית'}, {f: 'textEn', lang: 'en', name: 'English'}, {f: 'textRu', lang: 'ru', name: 'Русский'}].sort((a, b) => Number(b.lang === lang) - Number(a.lang === lang));
    const cells = (d?: CommonDamage): Cell[] => [...texts.map((x, i): Cell => ({f: x.f, max: 200, dir: x.lang === 'he' ? 'rtl' : 'ltr', hint: x.name, placeholder: i ? '' : t('addDamage'), shown: d?.text})), {f: 'sortOrder', type: 'number', hint: 'order'}, {f: 'active', type: 'check'}];
    const save = (id?: number) => async (d: Draft) => {
        const [he, en, ru] = [d.text, d.textEn, d.textRu].map(x => orNull(String(x))), text = he ?? en ?? ru;      // one language is enough
        return !!text && saveRow(url, id, {text, textEn: en, textRu: ru, sortOrder: order(d), active: d.active}, 'damageSaved', directoryChanged);
    };
    return <>
        <p className="hint panel-hint"><Icon name="info"/> <span>{t('commonDamagesHint')}</span></p>
        <div className="table-wrap"><table className="tally dir-table">
            <Head>{texts.map(x => <th key={x.f}>{x.name}</th>)}<th className="c-num">{t('order')}</th><th className="c-chk">{t('active')}</th><th className="c-act2"/></Head>
            <tbody>
            {damages.map(d => <EditRow key={d.id} cells={cells(d)} item={d} add="addDamage" onSave={save(d.id)}
                                       onDelete={() => { if (confirm(tr('confirmDeleteDamage', damageText(d, lang)))) void change(() => api(`${url}/${d.id}`, 'DELETE'), 'damageDeleted', directoryChanged); }}/>)}
            <EditRow key={lang} cells={cells()} add="addDamage" defaults={{active: true}} onSave={save()}/>
            </tbody>
        </table></div>
    </>;
}

function Contacts() {
    const contacts = useApp(s => s.contacts);
    const t = useT(), url = '/api/v1/mail-contacts';
    useEffect(() => { void loadContacts(); }, []);
    const cells: Cell[] = [{f: 'name', max: 100, hint: 'contactName'}, {f: 'email', max: 254, dir: 'ltr', hint: 'emailAddress', placeholder: 'office@example.com'}, {f: 'note', max: 100, hint: 'contactNote'}, {f: 'defaultSelected', type: 'check'}, {f: 'active', type: 'check'}];
    const save = (id?: number) => async (d: Draft) => {
        const name = orNull(String(d.name)), email = String(d.email).trim();
        if (!name) return false;
        if (!EMAIL.test(email)) { snack(tr('badEmail', email), true); return false; }
        return saveRow(url, id, {name, email, note: orNull(String(d.note)), defaultSelected: d.defaultSelected, active: d.active}, 'contactSaved', loadContacts);
    };
    return <>
        <OfficeEmail/>
        <p className="hint panel-hint"><Icon name="info"/> <span>{t('mailContactsHint')}</span></p>
        <div className="table-wrap"><table className="tally dir-table">
            <Head><th>{t('contactName')}</th><th>{t('emailAddress')}</th><th>{t('contactNote')}</th><th className="c-chk">{t('defaultSelected')}</th><th className="c-chk">{t('active')}</th><th className="c-act2"/></Head>
            <tbody>
            {contacts.map(c => <EditRow key={c.id} cells={cells} item={c} add="addContact" onSave={save(c.id)}
                                        onDelete={() => { if (confirm(tr('confirmDeleteContact', c.name))) void change(() => api(`${url}/${c.id}`, 'DELETE'), 'contactDeleted', loadContacts); }}/>)}
            <EditRow cells={cells} add="addContact" defaults={{active: true}} onSave={save()}/>
            </tbody>
        </table></div>
    </>;
}

/** Every finished tally goes to this address. */
function OfficeEmail() {
    const saved = useApp(s => s.settings.officeEmail ?? '');
    const t = useT(), [email, setEmail] = useState(saved);
    useEffect(() => setEmail(saved), [saved]);
    const save = async () => {
        const address = email.trim();
        if (address && !EMAIL.test(address)) return snack(tr('badEmail', address), true);
        try {
            await api('/api/v1/settings/office-email', 'PUT', {email: address});
            await refreshSettings();
            snack(tr('officeSaved'));
        } catch (e) { fail(e); }
    };
    return <form className="office-email" noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
        <div><b>{t('officeEmail')}</b><small>{t('officeEmailHint')}</small></div>
        <Field label={t('officeEmail')} dir="ltr" inputMode="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)}/>
        <button type="submit" className="btn filled" disabled={email.trim() === saved}><Icon name="save"/> <span>{t('save')}</span></button>
    </form>;
}

// ---------------------------------------------------------------- users of the app
function Users() {
    const [users, setUsers] = useState<User[]>([]), [round, setRound] = useState(0);
    const t = useT();
    const load = useCallback(() => api<User[]>('/api/v1/users').then(u => { setUsers(u); setRound(r => r + 1); }).catch(fail), []);
    useEffect(() => { void load(); }, [load]);
    return <>
        <div className="table-wrap"><table className="tally users">
            <Head><th>{t('username')}</th><th>{t('fullName')}</th><th>{t('role')}</th><th>{t('active')}</th><th>{t('newPassword')}</th><th/></Head>
            <tbody>{users.map(u => <UserRow key={`${u.id}-${round}`} user={u} reload={load}/>)}</tbody>
        </table></div>
        <AddUser reload={load}/>
    </>;
}

const RoleSelect = ({value, onChange}: {value: string; onChange: (v: 'CLERK' | 'ADMIN') => void}) => {
    const t = useT();
    return <select aria-label={t('role')} value={value} onChange={e => onChange(e.target.value as 'CLERK' | 'ADMIN')}><option value="CLERK">{t('roleCLERK')}</option><option value="ADMIN">{t('roleADMIN')}</option></select>;
};

function UserRow({user, reload}: {user: User; reload: () => Promise<void>}) {
    const [u, setU] = useState(user), [password, setPassword] = useState('');
    const t = useT();
    return <tr>
        <td className="mono">{u.username}</td>
        <td><input aria-label={t('fullName')} value={u.fullName} onChange={e => setU({...u, fullName: e.target.value})}/></td>
        <td><RoleSelect value={u.role} onChange={role => setU({...u, role})}/></td>
        <td className="center"><input type="checkbox" aria-label={t('active')} checked={!!u.enabled} onChange={e => setU({...u, enabled: e.target.checked})}/></td>
        <td><input type="password" aria-label={t('newPassword')} autoComplete="new-password" placeholder={t('passwordHint')} value={password} onChange={e => setPassword(e.target.value)}/></td>
        <td><IconButton className="small-icon" icon="save" title={t('save')} onClick={() => void change(() => api(`/api/v1/users/${u.id}`, 'PUT', {fullName: u.fullName, role: u.role, enabled: u.enabled, password: password || null}), 'userSaved', reload)}/></td>
    </tr>;
}

function AddUser({reload}: {reload: () => Promise<void>}) {
    const blank = {username: '', fullName: '', role: 'CLERK' as 'CLERK' | 'ADMIN', password: ''};
    const [u, setU] = useState(blank), [invalid, setInvalid] = useState<string[]>([]);
    const t = useT();
    const add = async () => {
        setInvalid([]);
        try {
            await api('/api/v1/users', 'POST', {...u, username: u.username.trim(), fullName: u.fullName.trim()});
            setU(blank);
            snack(tr('userSaved'));
            await reload();
        } catch (e) { if (e instanceof ApiError) setInvalid(Object.keys(e.fields)); fail(e); }
    };
    return <form className="add-user" noValidate onSubmit={e => { e.preventDefault(); void add(); }}>
        <h3>{t('addUser')}</h3>
        <div className="grid">
            <Field label={t('username')} dir="ltr" required autoComplete="off" invalid={invalid.includes('username')} value={u.username} onChange={e => setU({...u, username: e.target.value})}/>
            <Field label={t('fullName')} required invalid={invalid.includes('fullName')} value={u.fullName} onChange={e => setU({...u, fullName: e.target.value})}/>
            <div className="field outlined"><RoleSelect value={u.role} onChange={role => setU({...u, role})}/><label aria-hidden="true">{t('role')}</label></div>
            <PasswordField label={t('password')} autoComplete="new-password" invalid={invalid.includes('password')} value={u.password} onChange={e => setU({...u, password: e.target.value})}/>
        </div>
        <div className="dialog-actions"><button type="submit" className="btn filled"><Icon name="person_add"/> <span>{t('addUser')}</span></button></div>
    </form>;
}
