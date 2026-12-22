import { useCallback, useEffect, useMemo, useState } from 'react'
import ReactECharts from 'echarts-for-react'
import { BriefcaseBusiness, FolderKanban, Gauge, HardDrive, ShieldCheck, TrendingUp, BookOpen } from 'lucide-react'
import PageContainer from '../core/ui/PageContainer'
import StatisticCard, { ProCard } from '../core/ui/StatisticCard'
import ProTable, { type ProColumn, type RequestParams } from '../core/ui/ProTable'
import { useAdmin } from '../core/admin/AdminContext'
import { localStore } from '../core/storage/localStore'
import type { FeasibilityProject } from '../core/projects/projectRepository'

type Props = {
  language: 'fa' | 'en'
  projects: FeasibilityProject[]
  storageInfo: { backend: string; items: number }
  onOpenProject: (project: FeasibilityProject) => void
  onNavigate: (page: string) => void
}

const num = (value: number, isEn: boolean, digits = 0) => value.toLocaleString(isEn ? 'en-US' : 'fa-IR', { maximumFractionDigits: digits, minimumFractionDigits: digits })

/**
 * Dashboard in the Ant Design Pro "analysis" composition:
 * statistic cards → chart + quick actions → recent-items table.
 * Every number is read from the user's own data; nothing is illustrative.
 */
export default function DashboardPage({ language, projects, storageInfo, onOpenProject, onNavigate }: Props) {
  const isEn = language === 'en'
  const { dataProvider, can, identity } = useAdmin()
  const [rankingCount, setRankingCount] = useState<number | null>(null)

  useEffect(() => {
    let alive = true
    localStore.get<unknown[]>('mod10-ranking-projects:v1').then(items => { if (alive) setRankingCount(Array.isArray(items) ? items.length : 0) }).catch(() => { if (alive) setRankingCount(0) })
    return () => { alive = false }
  }, [])

  // The table reads through the data provider; reload it whenever the project list in memory changes.
  const reloadToken = useMemo(() => Date.now(), [projects])
  const withBaseline = useMemo(() => projects.filter(project => project.sourceReport), [projects])
  const averageIrr = useMemo(() => {
    const values = withBaseline.map(project => project.sourceReport!.investmentIrr).filter(value => Number.isFinite(value))
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
  }, [withBaseline])
  const totalCapacity = useMemo(() => projects.reduce((sum, project) => sum + (Number(project.capacity) || 0), 0), [projects])

  const chart = useMemo(() => {
    const rows = withBaseline.slice(0, 8)
    const short = (name: string) => name.length > 26 ? name.slice(0, 25) + '…' : name
    return {
      tooltip: { trigger: 'axis' },
      legend: { data: [isEn ? 'Investment NPV' : 'ارزش فعلی خالص سرمایه', isEn ? 'Investment IRR %' : 'نرخ بازده سرمایه ٪'], top: 0 },
      grid: { left: 8, right: 8, top: 40, bottom: 8, containLabel: true },
      xAxis: { type: 'category', data: rows.map(row => short(row.name)), axisLabel: { interval: 0, rotate: 18, fontSize: 10 } },
      yAxis: [
        { type: 'value', name: isEn ? 'NPV' : 'ارزش فعلی', splitLine: { lineStyle: { color: 'rgba(128,140,160,.2)' } } },
        { type: 'value', name: '%', splitLine: { show: false } },
      ],
      series: [
        { name: isEn ? 'Investment NPV' : 'ارزش فعلی خالص سرمایه', type: 'bar', barMaxWidth: 34, data: rows.map(row => Math.round(row.sourceReport!.investmentNpv)), itemStyle: { borderRadius: [4, 4, 0, 0] } },
        { name: isEn ? 'Investment IRR %' : 'نرخ بازده سرمایه ٪', type: 'line', yAxisIndex: 1, smooth: true, symbolSize: 8, data: rows.map(row => row.sourceReport!.investmentIrr) },
      ],
    }
  }, [withBaseline, isEn])

  const columns = useMemo<ProColumn<FeasibilityProject>[]>(() => [
    { key: 'name', title: isEn ? 'Project' : 'پروژه', dataIndex: 'name', sorter: true, search: 'text', render: row => <b>{row.name}</b> },
    { key: 'steelStage', title: isEn ? 'Stage' : 'مرحله', dataIndex: 'steelStage', render: row => row.steelStage || row.projectType || '—' },
    { key: 'capacity', title: isEn ? 'Capacity' : 'ظرفیت', dataIndex: 'capacity', valueType: 'number', sorter: true, align: 'end' },
    { key: 'location', title: isEn ? 'Location' : 'محل', dataIndex: 'location', search: 'text' },
    { key: 'updatedAt', title: isEn ? 'Updated' : 'آخرین ویرایش', dataIndex: 'updatedAt', valueType: 'date', sorter: true },
    {
      key: 'option', title: '', align: 'end',
      render: row => <div className="pt-actions" style={{ justifyContent: 'flex-end' }}>
        {can('projects', 'show') && <button type="button" className="pt-btn pt-btn-sm" onClick={() => onOpenProject(row)}>{isEn ? 'Open' : 'باز کردن'}</button>}
      </div>,
    },
  ], [isEn, can, onOpenProject])

  const request = useCallback(async ({ current, pageSize, filters, sorters }: RequestParams) => {
    const result = await dataProvider.getList<FeasibilityProject>({ resource: 'projects', pagination: { current, pageSize }, filters, sorters: sorters.length ? sorters : [{ field: 'updatedAt', order: 'desc' }] })
    return result
  }, [dataProvider])

  return <PageContainer
    title={isEn ? 'Dashboard' : 'پیشخوان'}
    subTitle={isEn ? 'Technical & economic assessment — feasibility study, with the ranking module for decisions between alternatives.' : 'ارزیابی فنی و اقتصادی ـ امکان‌سنجی، همراه با ماژول رتبه‌بندی برای تصمیم‌گیری میان گزینه‌ها.'}
    extra={can('projects', 'create') ? <button type="button" className="pt-btn pt-btn-primary" onClick={() => onNavigate('projects')}><BriefcaseBusiness size={15} aria-hidden="true"/>{isEn ? 'New feasibility project' : 'پروژه امکان‌سنجی جدید'}</button> : undefined}
  >
    {identity?.implicit && can('users', 'list') && <div className="db-notice" role="note">
      <span>{isEn ? 'The app is in open mode: anyone using this device can see and change everything. Turn on sign-in to give people their own accounts and roles.' : 'برنامه در حالت باز است: هر کسی که از این دستگاه استفاده کند همه‌چیز را می‌بیند و می‌تواند تغییر دهد. برای تعریف حساب و نقش جداگانه، ورود کاربران را فعال کنید.'}</span>
      <button type="button" className="pt-btn pt-btn-sm" onClick={() => onNavigate('users')}>{isEn ? 'Set up users' : 'تنظیم کاربران'}</button>
    </div>}

    <div className="sc-grid">
      <StatisticCard tone="blue" icon={<FolderKanban size={18}/>} title={isEn ? 'Feasibility projects' : 'پروژه‌های امکان‌سنجی'} value={num(projects.length, isEn)}
        footer={isEn ? `${num(withBaseline.length, isEn)} with a COMFAR baseline` : `${num(withBaseline.length, isEn)} پروژه دارای مبنای کامفار`}/>
      <StatisticCard tone="green" icon={<TrendingUp size={18}/>} title={isEn ? 'Average investment IRR' : 'میانگین نرخ بازده سرمایه'} value={averageIrr === null ? '—' : num(averageIrr, isEn, 1)} suffix={averageIrr === null ? undefined : '%'}
        footer={isEn ? 'Across COMFAR-based projects' : 'روی پروژه‌های دارای مبنای کامفار'}/>
      <StatisticCard tone="orange" icon={<Gauge size={18}/>} title={isEn ? 'Declared capacity' : 'مجموع ظرفیت اعلام‌شده'} value={num(totalCapacity, isEn)}
        footer={isEn ? 'Sum of project capacity fields' : 'جمع فیلد ظرفیت پروژه‌ها'}/>
      <StatisticCard tone="purple" icon={<ShieldCheck size={18}/>} title={isEn ? 'Ranking projects' : 'پروژه‌های رتبه‌بندی'} value={rankingCount === null ? '…' : num(rankingCount, isEn)} loading={rankingCount === null}
        footer={<><HardDrive size={12} aria-hidden="true" style={{ verticalAlign: '-2px' }}/> {storageInfo.backend} · {num(storageInfo.items, isEn)} {isEn ? 'records' : 'رکورد'}</>}/>
    </div>

    <div className="db-row">
      <ProCard title={isEn ? 'Investment NPV and IRR of COMFAR-based projects' : 'ارزش فعلی و بازده سرمایه در پروژه‌های دارای مبنای کامفار'}>
        {withBaseline.length
          ? <div className="db-chart"><ReactECharts option={chart} style={{ height: '100%' }} notMerge/></div>
          : <p className="pc-sub" style={{ margin: 0 }}>{isEn ? 'Create a project from a COMFAR report to see its NPV and IRR here.' : 'با ساخت پروژه از روی گزارش کامفار، ارزش فعلی و بازده آن اینجا نمایش داده می‌شود.'}</p>}
      </ProCard>
      <ProCard title={isEn ? 'Quick actions' : 'دسترسی سریع'}>
        <div className="db-quick">
          {can('projects', 'list') && <button type="button" onClick={() => onNavigate('projects')}><span className="qi"><BriefcaseBusiness size={18}/></span><span><strong>{isEn ? 'Feasibility projects' : 'پروژه‌های امکان‌سنجی'}</strong><small>{isEn ? 'Create, open and compare projects' : 'ایجاد، بازکردن و مقایسه پروژه‌ها'}</small></span></button>}
          {can('ranking', 'list') && <button type="button" data-testid="open-ranking-module" onClick={() => onNavigate('ranking')}><span className="qi"><ShieldCheck size={18}/></span><span><strong>{isEn ? 'Ranking module' : 'ماژول رتبه‌بندی'}</strong><small>{isEn ? 'AHP, BWM, TOPSIS and WSM' : 'AHP، BWM، TOPSIS و WSM'}</small></span></button>}
          {can('guide', 'list') && <button type="button" onClick={() => onNavigate('guide')}><span className="qi"><BookOpen size={18}/></span><span><strong>{isEn ? 'Guide' : 'راهنما'}</strong><small>{isEn ? 'How to enter data and read results' : 'نحوه ورود داده و خواندن نتایج'}</small></span></button>}
        </div>
      </ProCard>
    </div>

    {can('projects', 'list') &&     <ProTable<FeasibilityProject>
      language={language} columns={columns} request={request} rowKey={row => row.id} pageSize={5} pageSizeOptions={[5, 10, 20]} compact
      headerTitle={isEn ? 'Recent projects' : 'پروژه‌های اخیر'} caption={isEn ? 'Recent projects' : 'پروژه‌های اخیر'}
      emptyText={isEn ? 'No project yet' : 'هنوز پروژه‌ای ثبت نشده است'}
      reloadToken={reloadToken}
    />}
  </PageContainer>
}
