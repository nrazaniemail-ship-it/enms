import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { localStore } from './core/storage/localStore'
import { applySettings, DEFAULT_SETTINGS, loadSettings, saveSettings, type AppSettings } from './core/settings/settings'
import { createProject, deleteProject, purgeRemovedCaseProjects, seedComfarReferenceProjects, listProjects, updateProject, type FeasibilityProject } from './core/projects/projectRepository'
import { installSpreadsheetEntry } from './core/spreadsheetPaste'
import ModuleExportActions from './core/export/ModuleExportActions'
import ProLayout, { type Crumb, type MenuGroup } from './core/ui/ProLayout'
import { AdminProvider, useAdmin } from './core/admin/AdminContext'
import type { ResourceAdapter } from './core/admin/accountKernel'
import type { ResourceDef } from './core/admin/types'
import { GROUP_LABEL, RESOURCES, visibleResources } from './core/admin/policies'
import ProjectsView from './features/projects/ProjectsView'
import SettingsView from './features/settings/SettingsView'
import SteelGroupWorkspace from './features/steel/SteelGroupWorkspace'
import FeasibilityWizard from './features/projects/FeasibilityWizard'
import Guide from './features/guide/Guide'
import BackupScheduler from './features/settings/BackupScheduler'
import RankingModule from './features/ranking/RankingModule'
import DashboardPage from './app/DashboardPage'
import UsersPage from './app/UsersPage'
import AccountPage from './app/AccountPage'
import LoginScreen from './app/AuthScreens'
import HeaderActions from './app/HeaderActions'
import { resourceIcon } from './app/icons'

type Page = 'dashboard' | 'projects' | 'steel-group' | 'project-wizard' | 'ranking' | 'users' | 'account' | 'settings' | 'guide'
type NavigationEntry = { page: Page; project: FeasibilityProject | null }

/** Projects are exposed to the admin data provider so tables, dashboards and permission checks share one path. */
const resourceAdapters: Record<string, ResourceAdapter> = {
  projects: {
    list: async () => (await listProjects()) as unknown as Record<string, unknown>[],
    remove: async id => { await deleteProject(id) },
  },
}

const GROUP_ORDER: ResourceDef['group'][] = ['overview', 'feasibility', 'modules', 'admin', 'system']

export default function App() {
  return <AdminProvider adapters={resourceAdapters}><AppShell/></AdminProvider>
}

function AppShell() {
  const { ready: adminReady, mode, identity, can } = useAdmin()
  const [page, setPage] = useState<Page>('dashboard')
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [projects, setProjects] = useState<FeasibilityProject[]>([])
  const [activeProject, setActiveProject] = useState<FeasibilityProject | null>(null)
  const [storageInfo, setStorageInfo] = useState({ backend: 'در حال بررسی', items: 0 })
  const [ready, setReady] = useState(false)
  const isEn = settings.language === 'en'
  const toggleLanguage = () => setSettings(current => ({ ...current, language: current.language === 'fa' ? 'en' : 'fa' }))
  const navigationStackRef = useRef<NavigationEntry[]>([{ page: 'dashboard', project: null }])
  const rankingBackHandlerRef = useRef<(() => boolean) | null>(null)
  const registerRankingBackHandler = useCallback((handler: (() => boolean) | null) => { rankingBackHandlerRef.current = handler }, [])

  // Excel-style entry: paste cells/rows/columns from a spreadsheet into any form grid, Enter moves down a column
  useEffect(() => installSpreadsheetEntry(), [])

  function navigateTo(nextPage: Page, nextProject: FeasibilityProject | null = activeProject) {
    const current = navigationStackRef.current[navigationStackRef.current.length - 1]
    if (current.page === nextPage && current.project?.id === nextProject?.id) return
    navigationStackRef.current.push({ page: nextPage, project: nextProject })
    window.history.pushState({ pishranNavigation: true }, '', window.location.href)
    setActiveProject(nextProject)
    setPage(nextPage)
  }

  function navigateBack(fallbackPage: Page) {
    if (navigationStackRef.current.length > 1) window.history.back()
    else navigateTo(fallbackPage)
  }

  useEffect(() => {
    // Each in-app navigation adds one history entry. Android's Back key therefore unwinds
    // nested screens first; at the dashboard, native back is left untouched so the user can exit.
    const handlePopState = () => {
      if (rankingBackHandlerRef.current?.()) {
        window.history.pushState({ pishranNavigation: true }, '', window.location.href)
        return
      }
      if (navigationStackRef.current.length > 1) {
        navigationStackRef.current.pop()
        const previous = navigationStackRef.current[navigationStackRef.current.length - 1]
        setPage(previous.page)
        setActiveProject(previous.project)
      }
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    let alive = true
    Promise.all([loadSettings(), purgeRemovedCaseProjects()])
      .then(async ([nextSettings]) => {
        const nextProjects = await seedComfarReferenceProjects()
        const info = await localStore.info()
        if (!alive) return
        setSettings(nextSettings)
        applySettings(nextSettings)
        setProjects(nextProjects)
        setStorageInfo(info)
        setReady(true)
      }).catch(() => setReady(true))
    return () => { alive = false }
  }, [])

  useEffect(() => {
    document.documentElement.lang = settings.language
    document.documentElement.dir = settings.language === 'en' ? 'ltr' : 'rtl'
  }, [settings.language])

  useEffect(() => {
    if (!ready) return
    applySettings(settings)
    void saveSettings(settings)
  }, [settings, ready])

  // Signing out or switching to a lower role must never leave a forbidden page on screen.
  useEffect(() => {
    if (!identity) return
    if (page !== 'dashboard' && !can(page, 'list')) {
      navigationStackRef.current = [{ page: 'dashboard', project: null }]
      setActiveProject(null)
      setPage('dashboard')
    }
  }, [identity, page, can])

  async function refreshStorage() {
    setStorageInfo(await localStore.info())
  }

  async function handleCreateProject(input: Pick<FeasibilityProject, 'name' | 'industry' | 'steelStage' | 'capacity' | 'location' | 'templateId'>) {
    const created = await createProject(input)
    setProjects(current => [created, ...current])
    await refreshStorage()
  }

  async function handleUpdateProject(id: string, patch: Partial<Pick<FeasibilityProject, 'name' | 'location'>>) {
    const updated = await updateProject(id, patch)
    setProjects(await listProjects())
    setActiveProject(current => current?.id === id ? updated : current)
  }
  void handleUpdateProject

  async function handleDeleteProject(id: string) {
    await deleteProject(id)
    setProjects(await listProjects())
    await refreshStorage()
  }

  async function refreshAfterRestore() {
    await purgeRemovedCaseProjects()
    setSettings(await loadSettings())
    setProjects(await listProjects())
    await refreshStorage()
  }

  const menuGroups = useMemo<MenuGroup[]>(() => {
    if (!identity) return []
    const allowed = visibleResources(identity.role)
    return GROUP_ORDER.map(group => ({
      key: group,
      label: GROUP_LABEL[group][isEn ? 'en' : 'fa'],
      items: allowed.filter(resource => resource.group === group).map(resource => ({ key: resource.name, label: resource.label[isEn ? 'en' : 'fa'], icon: resourceIcon(resource.icon) })),
    }))
  }, [identity, isEn])

  const breadcrumb = useMemo<Crumb[]>(() => {
    const home: Crumb = { label: isEn ? 'Pishran' : 'پیشران', key: 'dashboard' }
    const resource = RESOURCES.find(item => item.page === page)
    if (!resource || page === 'dashboard') return [home, { label: isEn ? 'Dashboard' : 'پیشخوان' }]
    const trail: Crumb[] = [home, { label: GROUP_LABEL[resource.group][isEn ? 'en' : 'fa'] }]
    if (page === 'project-wizard') return [...trail, { label: RESOURCES.find(item => item.name === 'projects')!.label[isEn ? 'en' : 'fa'], key: 'projects' }, { label: activeProject?.name ?? resource.label[isEn ? 'en' : 'fa'] }]
    return [...trail, { label: resource.label[isEn ? 'en' : 'fa'] }]
  }, [page, isEn, activeProject])

  if (!adminReady || !ready) {
    return <div className="au-wrap" role="status" aria-live="polite"><p className="au-note">{isEn ? 'Loading…' : 'در حال بارگذاری…'}</p></div>
  }
  if (mode === 'protected' && !identity) return <><BackupScheduler/><LoginScreen language={settings.language}/></>

  const navigateByResource = (key: string) => {
    const resource = RESOURCES.find(item => item.name === key)
    if (resource && can(resource.name, 'list')) navigateTo(resource.page as Page)
  }
  const activeKey = page === 'project-wizard' ? 'projects' : page
  const forbidden = page !== 'dashboard' && !can(page, 'list')

  const content = forbidden
    ? <div className="pcard" role="alert"><div className="pcard-body"><h1 className="pc-title">{isEn ? 'No access' : 'دسترسی ندارید'}</h1><p className="pc-sub">{isEn ? 'Your role does not include this page.' : 'نقش شما به این صفحه دسترسی ندارد.'}</p></div></div>
    : <>
      {page === 'dashboard' && <DashboardPage language={settings.language} projects={projects} storageInfo={storageInfo}
        onOpenProject={project => navigateTo('project-wizard', project)} onNavigate={target => navigateByResource(target)}/>}
      {page === 'users' && <UsersPage language={settings.language} confirmBeforeDelete={settings.confirmBeforeDelete}/>}
      {page === 'account' && <AccountPage language={settings.language}/>}
      {page === 'ranking' && <RankingModule language={settings.language} registerBackHandler={registerRankingBackHandler} onBack={() => navigateBack('dashboard')}/>}
      {(page === 'projects' || page === 'steel-group' || page === 'project-wizard' || page === 'guide' || page === 'settings') && <div className={`app-shell app-page-${page}`}>
        {page === 'projects' && <ProjectsView language={settings.language} projects={projects} storageInfo={storageInfo} onCreate={handleCreateProject} onDelete={handleDeleteProject} confirmBeforeDelete={settings.confirmBeforeDelete} onOpenProject={project => navigateTo('project-wizard', project)}/>}
        {page === 'guide' && <Guide language={settings.language}/>}
        {page === 'settings' && <SettingsView settings={settings} storageInfo={storageInfo} onChange={setSettings} onRestored={refreshAfterRestore}/>}
        {page === 'steel-group' && <SteelGroupWorkspace language={settings.language}/>}
        {page === 'project-wizard' && activeProject && <div data-module-export-root="true" data-project-export-id={activeProject.id} className="feasibility-project-export-root">
          <ModuleExportActions moduleId={`feasibility-${activeProject.id}`} moduleTitle={activeProject.name} projectId={activeProject.id} language={settings.language}/>
          <FeasibilityWizard language={settings.language} project={activeProject} onBack={() => navigateBack('projects')}/>
        </div>}
      </div>}
    </>

  return <>
    <BackupScheduler/>
    <ProLayout
      language={settings.language} groups={menuGroups} activeKey={activeKey} onNavigate={navigateByResource} breadcrumb={breadcrumb}
      className={`app-page-${page}`}
      brand={<button type="button" className="pl-brand-btn" onClick={() => navigateTo('dashboard')}>
        <img src={`${import.meta.env.BASE_URL}brand/logo-pishran-mark.png`} alt="" width={32} height={32}/>
        <span className="pl-brand-text"><strong>{isEn ? 'Pishran' : 'پیشران'}</strong><small>{isEn ? 'FEASIBILITY STUDY' : 'امکان‌سنجی'}</small></span>
      </button>}
      headerRight={<HeaderActions language={settings.language} onToggleLanguage={toggleLanguage} onAccount={() => navigateTo(identity?.implicit ? 'users' : 'account')}/>}
      footer={<>{isEn ? 'Pishran · Intelligent Feasibility & Investment Assessment Platform' : 'پیشران · سامانه هوشمند امکان‌سنجی و ارزیابی سرمایه‌گذاری'} <span>· {mode === 'protected' ? (isEn ? 'Sign-in required' : 'ورود الزامی است') : (isEn ? 'Open mode — no sign-in' : 'حالت باز — بدون ورود')}</span></>}
    >
      {content}
    </ProLayout>
  </>
}
