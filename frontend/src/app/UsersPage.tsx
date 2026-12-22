import { useCallback, useEffect, useMemo, useState } from 'react'
import { KeyRound, Plus, ShieldCheck, ShieldOff, Trash2, Pencil } from 'lucide-react'
import PageContainer from '../core/ui/PageContainer'
import { ProCard } from '../core/ui/StatisticCard'
import ProTable, { type ProColumn, type RequestParams } from '../core/ui/ProTable'
import ProForm, { Modal, type FieldDef, type FormSection, type Rule } from '../core/ui/ProForm'
import { useAdmin } from '../core/admin/AdminContext'
import { isValidUsername, normalizeUsername, localizeMessage } from '../core/admin/accountKernel'
import { checkPasswordStrength, PASSWORD_PROBLEM_TEXT } from '../core/admin/passwords'
import { POLICIES, RESOURCES, ROLE_LABEL, GROUP_LABEL } from '../core/admin/policies'
import type { Action, PublicUser, RoleId } from '../core/admin/types'

const ACTION_LABEL: Record<Action, { fa: string; en: string }> = {
  list: { fa: 'مشاهده فهرست', en: 'List' }, show: { fa: 'مشاهده', en: 'View' }, create: { fa: 'ایجاد', en: 'Create' },
  edit: { fa: 'ویرایش', en: 'Edit' }, delete: { fa: 'حذف', en: 'Delete' }, field: { fa: 'فیلد', en: 'Field' },
}

type Props = { language: 'fa' | 'en'; confirmBeforeDelete: boolean }

export default function UsersPage({ language, confirmBeforeDelete }: Props) {
  const isEn = language === 'en'
  const { dataProvider, kernel, identity, mode, refresh, can } = useAdmin()
  const [tab, setTab] = useState<'users' | 'roles' | 'access'>('users')
  const [reload, setReload] = useState(0)
  const [editing, setEditing] = useState<PublicUser | 'new' | null>(null)
  const [resetting, setResetting] = useState<PublicUser | null>(null)
  const [notice, setNotice] = useState('')
  const [hasAccounts, setHasAccounts] = useState(false)
  useEffect(() => { void kernel.listUsers().then(list => setHasAccounts(list.length > 0)).catch(() => setHasAccounts(false)) }, [kernel, mode, reload])

  const t = (fa: string, en: string) => isEn ? en : fa
  const roleOptions = (Object.keys(ROLE_LABEL) as RoleId[]).map(role => ({ value: role, label: ROLE_LABEL[role][isEn ? 'en' : 'fa'] }))

  const request = useCallback(async ({ current, pageSize, filters, sorters }: RequestParams) => dataProvider.getList<PublicUser>({ resource: 'users', pagination: { current, pageSize }, filters, sorters }), [dataProvider])

  const guard = async (action: () => Promise<unknown>, success: string): Promise<string | void> => {
    try { await action(); setNotice(success); setReload(value => value + 1); await refresh() } catch (error) { return localizeMessage(error instanceof Error ? error.message : String(error), language) }
  }

  const remove = async (user: PublicUser) => {
    if (confirmBeforeDelete && !window.confirm(t(`کاربر «${user.displayName}» حذف شود؟`, `Delete user “${user.displayName}”?`))) return
    const message = await guard(() => dataProvider.deleteOne({ resource: 'users', id: user.id }), t('کاربر حذف شد', 'User deleted'))
    if (message) setNotice(message)
  }
  const toggleActive = async (user: PublicUser) => {
    const message = await guard(() => dataProvider.update({ resource: 'users', id: user.id, variables: { active: !user.active } }), user.active ? t('کاربر غیرفعال شد', 'User deactivated') : t('کاربر فعال شد', 'User activated'))
    if (message) setNotice(message)
  }

  const columns = useMemo<ProColumn<PublicUser>[]>(() => [
    { key: 'displayName', title: t('نام', 'Name'), dataIndex: 'displayName', sorter: true, search: 'text', render: row => <b>{row.displayName}</b> },
    { key: 'username', title: t('نام کاربری', 'Username'), dataIndex: 'username', sorter: true, search: 'text', render: row => <span dir="ltr">{row.username}</span> },
    { key: 'role', title: t('نقش', 'Role'), dataIndex: 'role', valueType: 'tag', search: 'select', sorter: true,
      options: [{ value: 'admin', label: ROLE_LABEL.admin[isEn ? 'en' : 'fa'], tone: 'purple' }, { value: 'analyst', label: ROLE_LABEL.analyst[isEn ? 'en' : 'fa'], tone: 'blue' }, { value: 'viewer', label: ROLE_LABEL.viewer[isEn ? 'en' : 'fa'], tone: 'gray' }] },
    { key: 'active', title: t('وضعیت', 'Status'), dataIndex: 'active', search: 'select', options: [{ value: 'true', label: t('فعال', 'Active') }, { value: 'false', label: t('غیرفعال', 'Inactive') }],
      render: row => <span className={`pt-tag ${row.active ? 'pt-tag-green' : 'pt-tag-red'}`}>{row.active ? t('فعال', 'Active') : t('غیرفعال', 'Inactive')}</span> },
    { key: 'lastLoginAt', title: t('آخرین ورود', 'Last sign-in'), dataIndex: 'lastLoginAt', valueType: 'date', sorter: true },
    { key: 'createdAt', title: t('ایجاد', 'Created'), dataIndex: 'createdAt', valueType: 'date', sorter: true, defaultHidden: true },
    { key: 'option', title: '', align: 'end', render: row => {
      const self = identity?.id === row.id
      return <div className="pt-actions" style={{ justifyContent: 'flex-end' }}>
        {can('users', 'edit') && <button type="button" className="pt-btn pt-btn-sm" onClick={() => setEditing(row)} aria-label={t('ویرایش', 'Edit') + ' ' + row.displayName}><Pencil size={13} aria-hidden="true"/>{t('ویرایش', 'Edit')}</button>}
        {can('users', 'edit') && <button type="button" className="pt-btn pt-btn-sm" onClick={() => setResetting(row)} aria-label={t('بازنشانی رمز', 'Reset password') + ' ' + row.displayName}><KeyRound size={13} aria-hidden="true"/>{t('رمز', 'Password')}</button>}
        {can('users', 'edit') && !self && <button type="button" className="pt-btn pt-btn-sm" onClick={() => void toggleActive(row)}>{row.active ? <ShieldOff size={13} aria-hidden="true"/> : <ShieldCheck size={13} aria-hidden="true"/>}{row.active ? t('غیرفعال', 'Deactivate') : t('فعال', 'Activate')}</button>}
        {can('users', 'delete') && !self && <button type="button" className="pt-btn pt-btn-sm" onClick={() => void remove(row)} aria-label={t('حذف', 'Delete') + ' ' + row.displayName}><Trash2 size={13} aria-hidden="true"/></button>}
      </div>
    } },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [isEn, identity?.id, can, confirmBeforeDelete])

  const usernameRules: Rule[] = [value => isValidUsername(normalizeUsername(String(value))) ? null : t('نام کاربری ۳ تا ۳۲ نویسه لاتین، رقم، نقطه، خط تیره یا زیرخط', 'Username: 3–32 latin letters, digits, dot, dash or underscore')]
  const passwordRules = (usernameField = 'username'): Rule[] => [(value, values) => {
    const problem = checkPasswordStrength(String(value), String(values[usernameField] ?? ''))
    return problem ? PASSWORD_PROBLEM_TEXT[problem][isEn ? 'en' : 'fa'] : null
  }]
  const confirmRule: Rule = (value, values) => value === values.password ? null : t('تکرار رمز عبور یکسان نیست', 'Passwords do not match')

  const userFields = (mode: 'create' | 'edit'): FieldDef[] => [
    { name: 'displayName', label: t('نام نمایشی', 'Display name'), type: 'text', required: true, colSpan: 2 },
    { name: 'username', label: t('نام کاربری', 'Username'), type: 'text', required: true, dir: 'ltr', autoComplete: 'off', disabled: mode === 'edit', rules: mode === 'create' ? usernameRules : [], colSpan: 1 },
    { name: 'role', label: t('نقش', 'Role'), type: 'select', required: true, options: roleOptions, colSpan: 1 },
    ...(mode === 'create' ? [
      { name: 'password', label: t('رمز عبور', 'Password'), type: 'password', required: true, dir: 'ltr', autoComplete: 'new-password', rules: passwordRules(), colSpan: 1 } as FieldDef,
      { name: 'confirm', label: t('تکرار رمز عبور', 'Confirm password'), type: 'password', required: true, dir: 'ltr', autoComplete: 'new-password', rules: [confirmRule], colSpan: 1 } as FieldDef,
    ] : []),
    { name: 'active', label: t('حساب فعال باشد', 'Account is active'), type: 'switch', colSpan: 2 },
  ]

  const userSections = (mode: 'create' | 'edit'): FormSection[] => [{ key: 'user', fields: userFields(mode) }]

  const roleHint = (role: string) => ROLE_LABEL[role as RoleId]?.description[isEn ? 'en' : 'fa'] ?? ''

  const resetSections: FormSection[] = [{ key: 'reset', fields: [
    { name: 'password', label: t('رمز عبور جدید', 'New password'), type: 'password', required: true, dir: 'ltr', autoComplete: 'new-password', rules: passwordRules('__none__'), colSpan: 2 },
    { name: 'confirm', label: t('تکرار رمز عبور', 'Confirm password'), type: 'password', required: true, dir: 'ltr', autoComplete: 'new-password', rules: [confirmRule], colSpan: 2 },
  ] }]

  const protectSections: FormSection[] = [{ key: 'protect', title: t('نخستین مدیر', 'First administrator'), description: t('این حساب مدیر کامل است و پس از فعال‌سازی، ورود برای همه الزامی می‌شود.', 'This is a full administrator. Once enabled, everyone must sign in.'), fields: [
    { name: 'displayName', label: t('نام نمایشی', 'Display name'), type: 'text', required: true, colSpan: 2 },
    { name: 'username', label: t('نام کاربری', 'Username'), type: 'text', required: true, dir: 'ltr', autoComplete: 'username', rules: usernameRules, colSpan: 2 },
    { name: 'password', label: t('رمز عبور', 'Password'), type: 'password', required: true, dir: 'ltr', autoComplete: 'new-password', rules: passwordRules(), colSpan: 1 },
    { name: 'confirm', label: t('تکرار رمز عبور', 'Confirm password'), type: 'password', required: true, dir: 'ltr', autoComplete: 'new-password', rules: [confirmRule], colSpan: 1 },
  ] }]

  const roleMatrix = (Object.keys(POLICIES) as RoleId[])
  const visibleResources = RESOURCES.filter(resource => !resource.hideInMenu || resource.name === 'account')

  return <PageContainer
    title={t('کاربران و نقش‌ها', 'Users & roles')}
    subTitle={t('مدیریت حساب‌ها، نقش‌ها و دسترسی‌ها روی همین دستگاه. این بخش بر الگوی معماری Refine (authProvider، accessControlProvider و dataProvider) بنا شده است.', 'Manage accounts, roles and access on this device. Built on the Refine architecture: authProvider, accessControlProvider and dataProvider.')}
    extra={mode === 'protected' && can('users', 'create') ? <button type="button" className="pt-btn pt-btn-primary" onClick={() => setEditing('new')}><Plus size={15} aria-hidden="true"/>{t('کاربر جدید', 'New user')}</button> : undefined}
    tabs={[{ key: 'users', label: t('کاربران', 'Users') }, { key: 'roles', label: t('نقش‌ها و دسترسی‌ها', 'Roles & permissions') }, { key: 'access', label: t('ورود و امنیت', 'Sign-in & security') }]}
    activeTab={tab} onTabChange={key => setTab(key as typeof tab)}
  >
    {notice && <div className="db-notice" role="status"><span>{notice}</span><button type="button" className="pt-btn pt-btn-sm" onClick={() => setNotice('')}>{t('بستن', 'Dismiss')}</button></div>}

    {tab === 'users' && (mode === 'open'
      ? <ProCard title={t('ورود کاربران خاموش است', 'Sign-in is off')}>
          <div className="cn-protect">
            <p>{t('اکنون برنامه در حالت باز کار می‌کند و حساب کاربری تعریف نشده است. با ساخت نخستین مدیر، ورود برای همه الزامی می‌شود و می‌توانید تحلیلگر و مشاهده‌گر اضافه کنید.', 'The app is in open mode and no accounts exist. Creating the first administrator makes sign-in mandatory, and you can then add analysts and viewers.')}</p>
            <button type="button" className="pt-btn pt-btn-primary" style={{ justifySelf: 'start' }} onClick={() => setTab('access')}>{t('فعال‌سازی ورود', 'Turn on sign-in')}</button>
          </div>
        </ProCard>
      : <ProTable<PublicUser> language={language} columns={columns} request={request} rowKey={row => row.id} reloadToken={reload} pageSize={10}
          headerTitle={t('فهرست کاربران', 'User list')} caption={t('فهرست کاربران', 'User list')} emptyText={t('کاربری یافت نشد', 'No users found')}/>)}

    {tab === 'roles' && <>
      <ProCard title={t('نقش‌ها', 'Roles')}>
        <div className="rm-roles">{roleMatrix.map(role => <article className="rm-role" key={role}><span className={`pt-tag ${role === 'admin' ? 'pt-tag-purple' : role === 'analyst' ? 'pt-tag-blue' : 'pt-tag-gray'}`} style={{ justifySelf: 'start' }}>{ROLE_LABEL[role][isEn ? 'en' : 'fa']}</span><p>{roleHint(role)}</p></article>)}</div>
      </ProCard>
      <ProCard title={t('ماتریس دسترسی', 'Permission matrix')} padded={false}>
        <div className="rm-wrap">
          <table className="rm-table">
            <caption className="pt-visually-hidden">{t('ماتریس دسترسی نقش‌ها به منابع', 'Role access per resource')}</caption>
            <thead><tr><th scope="col">{t('منبع', 'Resource')}</th>{roleMatrix.map(role => <th scope="col" key={role}>{ROLE_LABEL[role][isEn ? 'en' : 'fa']}</th>)}</tr></thead>
            <tbody>{visibleResources.map(resource => <tr key={resource.name}>
              <th scope="row" style={{ textAlign: 'start', fontWeight: 600 }}>{resource.label[isEn ? 'en' : 'fa']} <small style={{ color: 'var(--muted)', fontWeight: 400 }}>· {GROUP_LABEL[resource.group][isEn ? 'en' : 'fa']}</small></th>
              {roleMatrix.map(role => {
                const actions = (POLICIES[role][resource.name] ?? POLICIES[role]['*'] ?? []) as Action[]
                return <td key={role}>{actions.length ? <span className="rm-act">{actions.map(action => <i key={action}>{ACTION_LABEL[action][isEn ? 'en' : 'fa']}</i>)}</span> : <span className="rm-none">—</span>}</td>
              })}
            </tr>)}</tbody>
          </table>
        </div>
      </ProCard>
      <p className="pc-sub">{t('دسترسی‌ها هم در منوها و دکمه‌ها و هم هنگام خواندن و نوشتن داده‌های کاربران اعمال می‌شود. نقش مشاهده‌گر فقط پیشخوان و راهنما را می‌بیند.', 'Permissions apply to menus and buttons and to every user-data read and write. The viewer role sees only the dashboard and guide.')}</p>
    </>}

    {tab === 'access' && <>
      <ProCard title={t('ورود کاربران', 'User sign-in')}>
        <div className="cn-protect">
          <p>{mode === 'protected'
            ? t('ورود فعال است. نشست هر کاربر ۱۲ ساعت اعتبار دارد و پس از ۵ تلاش ناموفق، ورود آن نام کاربری ۵ دقیقه قفل می‌شود.', 'Sign-in is on. A session lasts 12 hours and five failed attempts lock that username for five minutes.')
            : t('ورود خاموش است. با ساخت نخستین مدیر، ورود فعال می‌شود.', 'Sign-in is off. Create the first administrator to turn it on.')}</p>
          {mode === 'open' && hasAccounts && can('users', 'edit') && <button type="button" className="pt-btn pt-btn-primary" style={{ justifySelf: 'start' }} onClick={async () => { try { await kernel.resumeProtection(); await refresh(); setNotice(t('ورود دوباره فعال شد', 'Sign-in turned back on')) } catch (error) { setNotice(localizeMessage(error instanceof Error ? error.message : String(error), language)) } }}>{t('فعال‌سازی دوباره ورود با حساب‌های موجود', 'Turn sign-in back on with the existing accounts')}</button>}
          {mode === 'open' && can('users', 'create') && <ProForm sections={protectSections} language={language} submitText={t('ساخت مدیر و فعال‌سازی ورود', 'Create administrator and turn on sign-in')}
            initialValues={{ displayName: '', username: '', password: '', confirm: '' }}
            onFinish={async values => { try {
              await kernel.enableProtection({ username: String(values.username), displayName: String(values.displayName), password: String(values.password) })
              await refresh(); setNotice(t('ورود فعال شد', 'Sign-in turned on'))
            } catch (error) { return localizeMessage(error instanceof Error ? error.message : String(error), language) } }}/>}
          {mode === 'protected' && can('users', 'edit') && <button type="button" className="pt-btn" style={{ justifySelf: 'start' }} onClick={async () => {
            if (!window.confirm(t('ورود کاربران خاموش شود؟ برنامه به حالت باز برمی‌گردد و حساب‌ها حفظ می‌شوند.', 'Turn sign-in off? The app returns to open mode; accounts are kept.'))) return
            await kernel.disableProtection(); await refresh()
          }}>{t('خاموش‌کردن ورود', 'Turn sign-in off')}</button>}
        </div>
      </ProCard>
      <ProCard title={t('چه چیزی را محافظت می‌کند و چه چیزی را نه', 'What this protects, and what it does not')}>
        <div className="cn-warn" role="note">
          {t('پیشران یک برنامه محلی است و داده‌ها روی همین دستگاه می‌مانند. ورود و نقش‌ها جلوی استفاده سهوی و ویرایش ناخواسته را می‌گیرند، اما مانع کسی که به خود دستگاه و مرورگر دسترسی دارد نیستند. حساب‌ها و رمزها (به‌صورت هش PBKDF2) فقط روی همین دستگاه می‌مانند و هرگز در فایل پشتیبان نمی‌آیند و با بازیابی پشتیبان هم جابه‌جا یا پاک نمی‌شوند. برای محافظت واقعی چندکاربره، این لایه باید روی سرور احراز هویت قرار بگیرد.', 'Pishran is a local app and its data stays on this device. Sign-in and roles prevent accidental use and unintended edits, but they do not stop someone with access to the device and browser itself. Accounts and passwords (PBKDF2 hashes) stay on this device, never enter backup files, and are neither moved nor erased by a restore. Real multi-user protection needs authentication on a server.')}
        </div>
      </ProCard>
    </>}

    <Modal open={editing !== null} onClose={() => setEditing(null)} language={language} title={editing === 'new' ? t('کاربر جدید', 'New user') : t('ویرایش کاربر', 'Edit user')}>
      {editing && <ProForm key={editing === 'new' ? 'new' : editing.id} language={language} sections={userSections(editing === 'new' ? 'create' : 'edit')}
        initialValues={editing === 'new' ? { displayName: '', username: '', role: 'analyst', password: '', confirm: '', active: true } : { displayName: editing.displayName, username: editing.username, role: editing.role, active: editing.active }}
        submitText={editing === 'new' ? t('ایجاد کاربر', 'Create user') : t('ذخیره', 'Save')} onCancel={() => setEditing(null)}
        onFinish={async values => {
          const message = await guard(async () => {
            if (editing === 'new') await dataProvider.create({ resource: 'users', variables: { username: values.username, displayName: values.displayName, role: values.role, password: values.password, active: values.active } })
            else await dataProvider.update({ resource: 'users', id: editing.id, variables: { displayName: values.displayName, role: values.role, active: values.active } })
          }, editing === 'new' ? t('کاربر ایجاد شد', 'User created') : t('کاربر ذخیره شد', 'User saved'))
          if (!message) setEditing(null)
          return message
        }}/>}
    </Modal>

    <Modal open={resetting !== null} onClose={() => setResetting(null)} language={language} title={resetting ? t(`بازنشانی رمز «${resetting.displayName}»`, `Reset password for “${resetting.displayName}”`) : ''}>
      {resetting && <ProForm key={resetting.id} language={language} sections={resetSections} initialValues={{ password: '', confirm: '' }} submitText={t('تغییر رمز', 'Change password')} onCancel={() => setResetting(null)}
        onFinish={async values => {
          const message = await guard(() => dataProvider.update({ resource: 'users', id: resetting.id, variables: { password: values.password } }), t('رمز عبور تغییر کرد', 'Password changed'))
          if (!message) setResetting(null)
          return message
        }}/>}
    </Modal>
  </PageContainer>
}
