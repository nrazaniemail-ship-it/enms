import { useEffect, useState } from 'react'
import { Check, Plus, Trash2 } from 'lucide-react'
import { localStore } from '../../core/storage/localStore'
import ModuleExportActions from '../../core/export/ModuleExportActions'
import RankingMethodsPanel from './RankingMethodsPanel'
import { rankingCapabilityProfile } from './rankingCapabilityProfile'

type RankingCriterion = { id: string; name: string; weight: number; direction: 'benefit' | 'cost'; minimum?: number | null }
type RankingOption = { id: string; name: string; scores: Record<string, number | null> }
type RankingDraft = { criteria: RankingCriterion[]; options: RankingOption[] }

function RankingPanel({ language, projectId, projectName }: { language: 'fa' | 'en'; projectId: string; projectName: string }) {
  const isEn = language === 'en'
  const [draft, setDraft] = useState<RankingDraft>({ criteria: [], options: [] })
  const [loaded, setLoaded] = useState(false)
  const [criterionName, setCriterionName] = useState('')
  const [optionName, setOptionName] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let alive = true
    localStore.get<RankingDraft>('mod10-ranking-draft:' + projectId).then(value => {
      if (alive && value && Array.isArray(value.criteria) && Array.isArray(value.options)) setDraft(value)
    }).catch(() => undefined).finally(() => { if (alive) setLoaded(true) })
    return () => { alive = false }
  }, [projectId])
  useEffect(() => {
    if (!loaded) return
    void localStore.set('mod10-ranking-draft:' + projectId, draft).then(() => setNotice(isEn ? 'Saved on this device' : 'روی این دستگاه ذخیره شد')).catch(() => setNotice(isEn ? 'Local save failed' : 'ذخیره محلی ناموفق بود'))
  }, [draft, loaded, isEn])
  const addCriterion = () => {
    const name = criterionName.trim()
    if (!name) return
    const id = `criterion-${Date.now()}`
    setDraft(current => ({ ...current, criteria: [...current.criteria, { id, name, weight: 1, direction: 'benefit', minimum: null }], options: current.options.map(option => ({ ...option, scores: { ...option.scores, [id]: null } })) }))
    setCriterionName('')
  }
  const addOption = () => {
    const name = optionName.trim()
    if (!name) return
    const id = `option-${Date.now()}`
    setDraft(current => ({ ...current, options: [...current.options, { id, name, scores: Object.fromEntries(current.criteria.map(item => [item.id, null])) }] }))
    setOptionName('')
  }
  const updateCriterion = (id: string, patch: Partial<RankingCriterion>) => setDraft(current => ({ ...current, criteria: current.criteria.map(item => item.id === id ? { ...item, ...patch } : item) }))
  const removeCriterion = (id: string) => setDraft(current => ({
    ...current,
    criteria: current.criteria.filter(item => item.id !== id),
    options: current.options.map(option => { const scores = { ...option.scores }; delete scores[id]; return { ...option, scores } }),
  }))
  const removeOption = (id: string) => setDraft(current => ({ ...current, options: current.options.filter(option => option.id !== id) }))
  const updateScore = (optionId: string, criterionId: string, value: string) => setDraft(current => ({ ...current, options: current.options.map(option => option.id === optionId ? { ...option, scores: { ...option.scores, [criterionId]: value === '' ? null : Number(value) } } : option) }))
  const complete = draft.criteria.length > 0 && draft.options.length > 1 && draft.criteria.every(item => item.weight > 0) && draft.criteria.reduce((sum, item) => sum + item.weight, 0) > 0 && draft.options.every(option => draft.criteria.every(item => Number.isFinite(option.scores[item.id]) && option.scores[item.id] !== null && Number(option.scores[item.id]) >= 0))
  const totalWeight = draft.criteria.reduce((sum, item) => sum + item.weight, 0)
  const results = complete ? draft.options.map(option => {
    let score = 0
    let eligible = true
    for (const criterion of draft.criteria) {
      const values = draft.options.map(item => Number(item.scores[criterion.id]))
      const value = Number(option.scores[criterion.id])
      const min = Math.min(...values)
      const max = Math.max(...values)
      const normalized = criterion.direction === 'benefit' ? (max === 0 ? 0 : value / max) : (value === 0 ? (min === 0 ? 1 : 0) : min / value)
      score += normalized * criterion.weight / totalWeight
      if (criterion.minimum !== null && criterion.minimum !== undefined && value < criterion.minimum) eligible = false
    }
    return { id: option.id, name: option.name, score: score * 100, eligible }
  }).sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score) : []
  const fieldStyle: React.CSSProperties = { minWidth: 0, width: '100%', boxSizing: 'border-box' }
  return <section className="module-workspace-card" aria-labelledby="mod10-ranking-title">
    <div className="section-head"><div><h2 id="mod10-ranking-title">{projectName ? projectName + (isEn ? ' · ranking workspace' : ' · محیط رتبه‌بندی') : (isEn ? 'Decision ranking workspace · MVP' : 'محیط رتبه‌بندی تصمیم · نسخه اولیه')}</h2><p>{isEn ? 'Define criteria and alternatives, enter evidence-based scores and calculate a transparent weighted-sum ranking.' : 'معیارها و گزینه‌ها را تعریف کنید، امتیازهای مبتنی بر شواهد را وارد کنید و رتبه‌بندی وزنی شفاف بگیرید.'}</p></div><span className="muted">{notice || (loaded ? (isEn ? 'Ready' : 'آماده') : (isEn ? 'Loading' : 'در حال بارگذاری'))}</span></div>
    <div className="module-create-form"><label>{isEn ? 'Add a criterion' : 'افزودن معیار'}</label><div><input style={fieldStyle} value={criterionName} onChange={event => setCriterionName(event.target.value)} placeholder={isEn ? 'e.g. NPV, implementation risk, delivery time' : 'مثلاً NPV، ریسک اجرا، زمان تحویل'} maxLength={100}/><button className="primary" type="button" onClick={addCriterion} disabled={!criterionName.trim()}><Plus size={16}/>{isEn ? 'Add criterion' : 'افزودن معیار'}</button></div></div>
    {draft.criteria.length > 0 && <div style={{overflowX:'auto', marginTop:12}}><table style={{width:'100%',borderCollapse:'collapse',minWidth:620}}><thead><tr><th style={{textAlign:'start',padding:8}}>{isEn?'Criterion':'معیار'}</th><th style={{padding:8}}>{isEn?'Weight':'وزن'}</th><th style={{padding:8}}>{isEn?'Direction':'جهت'}</th><th style={{padding:8}}>{isEn?'Minimum threshold':'حداقل احراز'}</th><th style={{padding:8}}>{isEn?'Actions':'عملیات'}</th></tr></thead><tbody>{draft.criteria.map(item=><tr key={item.id}><td style={{padding:8}}>{item.name}</td><td style={{padding:8}}><input aria-label={isEn?`Weight ${item.name}`:`وزن ${item.name}`} style={{width:84}} type="number" min="0.001" step="0.1" value={item.weight} onChange={event=>updateCriterion(item.id,{weight:Math.max(0,Number(event.target.value)||0)})}/></td><td style={{padding:8}}><select aria-label={isEn?`Direction ${item.name}`:`جهت ${item.name}`} value={item.direction} onChange={event=>updateCriterion(item.id,{direction:event.target.value as RankingCriterion['direction']})}><option value="benefit">{isEn?'Higher is better':'بیشتر بهتر است'}</option><option value="cost">{isEn?'Lower is better':'کمتر بهتر است'}</option></select></td><td style={{padding:8}}><input aria-label={isEn?`Minimum threshold ${item.name}`:`حداقل احراز ${item.name}`} style={{width:100}} type="number" min="0" placeholder={isEn?'None':'بدون شرط'} value={item.minimum ?? ''} onChange={event=>updateCriterion(item.id,{minimum:event.target.value===''?null:Number(event.target.value)})}/></td><td style={{padding:8}}><button className="secondary" type="button" aria-label={isEn?`Remove criterion ${item.name}`:`حذف معیار ${item.name}`} onClick={()=>removeCriterion(item.id)}><Trash2 size={15}/>{isEn?'Remove':'حذف'}</button></td></tr>)}</tbody></table></div>}
    <div className="module-create-form" style={{marginTop:18}}><label>{isEn ? 'Add an alternative' : 'افزودن گزینه قابل مقایسه'}</label><div><input style={fieldStyle} value={optionName} onChange={event => setOptionName(event.target.value)} placeholder={isEn ? 'Enter an option or project name' : 'نام گزینه یا پروژه را وارد کنید'} maxLength={100}/><button className="primary" type="button" onClick={addOption} disabled={!optionName.trim() || draft.criteria.length===0}><Plus size={16}/>{isEn ? 'Add option' : 'افزودن گزینه'}</button></div></div>
    {draft.options.length > 0 && draft.criteria.length > 0 && <div style={{overflowX:'auto',marginTop:12}}><table style={{width:'100%',borderCollapse:'collapse',minWidth:Math.max(560,180+draft.criteria.length*130)}}><thead><tr><th style={{textAlign:'start',padding:8}}>{isEn?'Alternative':'گزینه'}</th>{draft.criteria.map(item=><th key={item.id} style={{padding:8}}>{item.name}</th>)}<th style={{padding:8}}>{isEn?'Actions':'عملیات'}</th></tr></thead><tbody>{draft.options.map(option=><tr key={option.id}><td style={{padding:8,fontWeight:600}}>{option.name}</td>{draft.criteria.map(item=><td key={item.id} style={{padding:8}}><input aria-label={isEn?`${option.name}, ${item.name} score`:`امتیاز ${item.name} برای ${option.name}`} style={{width:100}} type="number" min="0" step="any" value={option.scores[item.id] ?? ''} onChange={event=>updateScore(option.id,item.id,event.target.value)} placeholder={isEn?'Score':'امتیاز'}/></td>)}<td style={{padding:8}}><button className="secondary" type="button" aria-label={isEn?`Remove option ${option.name}`:`حذف گزینه ${option.name}`} onClick={()=>removeOption(option.id)}><Trash2 size={15}/>{isEn?'Remove':'حذف'}</button></td></tr>)}</tbody></table></div>}
    {results.length > 0 ? <div style={{marginTop:20}}><h3>{isEn?'Weighted-sum ranking':'رتبه‌بندی با روش مجموع وزنی (WSM)'}</h3><ol>{results.map((item,index)=><li key={item.id} style={{padding:'7px 0'}}><b>{item.name}</b> — {item.eligible ? `${item.score.toFixed(2)}%` : (isEn?'Ineligible':'فاقد شرط احراز')} {item.eligible ? (index===0 || !results.slice(0,index).some(previous=>previous.eligible) ? (isEn?' · Highest eligible score':' · بالاترین امتیاز واجد شرایط') : '') : ''}</li>)}</ol><p className="muted">{isEn?'Weights are normalized to sum to 100%. This MVP uses min/max ratio normalization and is a decision aid, not an investment recommendation.':'وزن‌ها برای محاسبه به مجموع ۱۰۰٪ نرمال می‌شوند. این نسخه اولیه از نرمال‌سازی نسبتی حداقل/حداکثر استفاده می‌کند و ابزار پشتیبان تصمیم است، نه توصیه قطعی سرمایه‌گذاری.'}</p></div> : <p className="muted" style={{marginTop:14}}>{isEn?'Enter at least one criterion, at least two alternatives and a non-negative score for every criterion to calculate the ranking.':'برای محاسبه رتبه، دست‌کم یک معیار، دو گزینه و امتیاز غیرمنفی برای تمام خانه‌ها وارد کنید.'}</p>}
    <div style={{display:'flex',justifyContent:'flex-end',marginTop:14}}><button className="secondary" type="button" onClick={()=>{setDraft({criteria:[],options:[]});setNotice(isEn?'Draft cleared':'پیش‌نویس پاک شد')}}>{isEn?'Clear draft':'پاک‌کردن پیش‌نویس'}</button></div>
  </section>
}

type RankingAdvisorMethod = 'WSM' | 'AHP' | 'BWM' | 'TOPSIS' | 'AHP+TOPSIS' | 'BWM+TOPSIS' | 'TOPSIS+(AHP+BWM)'
type RankingAdvisorStep = 'purpose' | 'alternatives' | 'evidence' | 'weights' | 'decisionMakers' | 'time' | 'dependencies' | 'uncertainty' | 'result'
type RankingAdvisorAnswers = {
  purpose: 'investment' | 'supplier' | 'project' | 'strategy' | 'general'
  alternatives: string[]
  evidence: 'numeric' | 'mixed' | 'qualitative'
  weights: 'known' | 'experts' | 'unknown'
  decisionMakers: 'solo' | 'group'
  time: 'short' | 'enough'
  dependencies: 'independent' | 'dependent'
  uncertainty: 'low' | 'high'
}
type RankingAdvisorMessage = { role: 'assistant' | 'user'; text: string }
function RankingAdvisor({ language, onChoose }: { language: 'fa' | 'en'; onChoose: (method: RankingAdvisorMethod, criteria: string[], alternatives: string[], directions: Array<'benefit' | 'cost'>) => void }) {
  const isEn = language === 'en'
  const [started, setStarted] = useState(false)
  const [step, setStep] = useState<RankingAdvisorStep>('purpose')
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<RankingAdvisorMessage[]>([])
  const [answers, setAnswers] = useState<Partial<RankingAdvisorAnswers>>({})
  const [criteriaText, setCriteriaText] = useState('')
  const [alternativesText, setAlternativesText] = useState('')
  const [clarificationCount, setClarificationCount] = useState(0)
  const addAssistant = (text: string) => setMessages(current => [...current, { role: 'assistant', text }])
  const start = () => {
    setStarted(true)
    setStep('purpose')
    setAnswers({})
    setCriteriaText('')
    setAlternativesText('')
    setClarificationCount(0)
    setMessages([{ role: 'assistant', text: isEn ? 'Hello! I will help you choose a ranking method and prepare your manual data-entry plan. I will ask one question at a time, and you can answer naturally.' : 'سلام! کمک می‌کنم روش رتبه‌بندی مناسب را انتخاب و اطلاعات لازم برای ورود دستی را آماده کنید. هر بار فقط یک سؤال می‌پرسم؛ می‌توانید کاملاً محاوره‌ای پاسخ بدهید.' }, { role: 'assistant', text: isEn ? 'First, what decision are you trying to make? For example: selecting an investment, supplier, project, or strategy.' : 'اول بفرمایید دقیقاً چه تصمیمی می‌خواهید بگیرید؟ مثلاً انتخاب یک سرمایه‌گذاری، تأمین‌کننده، اولویت‌بندی پروژه‌ها یا انتخاب راهبرد.' }])
  }
  const questionFor = (next: RankingAdvisorStep, a: Partial<RankingAdvisorAnswers>) => {
    if (next === 'alternatives') return isEn ? 'What options do you want to compare? Write their names, separated by commas or on separate lines. At least two options are needed.' : 'چه گزینه‌هایی را می‌خواهید با هم مقایسه کنید؟ نام آن‌ها را با ویرگول یا در چند خط بنویسید. دست‌کم دو گزینه لازم است.'
    if (next === 'evidence') return isEn ? 'What kind of information do you have for comparing them: mostly measurable numbers, a mix of numbers and expert judgment, or mostly qualitative descriptions?' : 'اطلاعات مقایسه این گزینه‌ها از چه نوعی است؟ بیشتر عددی و قابل‌اندازه‌گیری، ترکیبی از عدد و نظر کارشناسی، یا عمدتاً توصیفی و کیفی؟'
    if (next === 'weights') return isEn ? 'Do you already know how important each criterion is, or should we determine criterion weights from your judgments or experts?' : 'اهمیت نسبی معیارها را از قبل می‌دانید، یا باید وزن معیارها را با نظر شما یا خبرگان تعیین کنیم؟'
    if (next === 'decisionMakers') return isEn ? 'Will one person make this decision, or should several experts/stakeholders contribute?' : 'تصمیم را یک نفر می‌گیرد یا لازم است چند خبره و ذی‌نفع در آن مشارکت کنند؟'
    if (next === 'time') return isEn ? 'How much time can the experts spend on comparisons: limited time and fewer questions, or enough time for detailed pairwise judgments?' : 'خبرگان چقدر برای مقایسه‌ها وقت دارند؟ زمان محدود است و پرسش‌های کمتر ترجیح دارد، یا برای قضاوت‌های دقیق‌تر فرصت کافی دارند؟'
    if (next === 'dependencies') return isEn ? 'Are the criteria largely independent, or does one criterion directly affect another? For example, quality may affect operating cost.' : 'معیارها عمدتاً مستقل‌اند یا بعضی معیارها مستقیماً بر هم اثر می‌گذارند؟ مثلاً کیفیت ممکن است بر هزینه بهره‌برداری اثر بگذارد.'
    if (next === 'uncertainty') return isEn ? 'How reliable are the available figures and judgments: relatively stable, or substantially uncertain?' : 'اطمینان شما به اعداد و قضاوت‌های موجود چقدر است؟ نسبتاً پایدار و قابل‌اتکا هستند یا عدم‌قطعیت قابل‌توجهی دارند؟'
    return ''
  }
  const clarify = (text: string) => {
    setClarificationCount(count => count + 1)
    addAssistant(text)
  }
  const parsePurpose = (v: string): RankingAdvisorAnswers['purpose'] | null => {
    if (/سرمایه|investment|طرح توجیه|اقتصادی/i.test(v)) return 'investment'
    if (/تأمین.?کننده|تامين.?كننده|supplier|فروشنده/i.test(v)) return 'supplier'
    if (/پروژه|طرح.?ها|project/i.test(v)) return 'project'
    if (/راهبرد|استراتژ|strategy/i.test(v)) return 'strategy'
    if (/سایر|عمومی|other|general/i.test(v)) return 'general'
    return null
  }
  const parseAlternatives = (v: string) => v.split(/[\n,،;؛]+/).map(item => item.trim()).filter(Boolean).slice(0, 12)
  const submit = (raw: string) => {
    const value = raw.trim()
    if (!value || step === 'result') return
    setMessages(current => [...current, { role: 'user', text: value }])
    setInput('')
    let next: RankingAdvisorStep | null = null
    const a = { ...answers }
    if (step === 'purpose') {
      const purpose = parsePurpose(value)
      if (!purpose) { clarify(isEn ? 'I could not identify the decision type. Could you clarify: investment, supplier, project prioritization, strategy, or another decision?' : 'نوع تصمیم برایم روشن نشد. لطفاً مشخص کنید موضوع سرمایه‌گذاری، انتخاب تأمین‌کننده، اولویت‌بندی پروژه، راهبرد یا تصمیم دیگری است؟'); return }
      a.purpose = purpose; next = 'alternatives'
    } else if (step === 'alternatives') {
      const names = parseAlternatives(value)
      if (names.length < 2) { clarify(isEn ? 'I need at least two distinct option names. Please write their names, not just the number of options.' : 'برای مقایسه حداقل دو نام متمایز لازم دارم. لطفاً نام گزینه‌ها را بنویسید، نه فقط تعداد آن‌ها را.'); return }
      a.alternatives = names; setAlternativesText(names.join('\n')); next = 'evidence'
    } else if (step === 'evidence') {
      if (/عددی|عدد|quantit|numeric|measur/i.test(value) && !/ترکیب|مختلط|mixed/i.test(value)) a.evidence = 'numeric'
      else if (/ترکیب|مختلط|کیفی.*عددی|mixed|both/i.test(value)) a.evidence = 'mixed'
      else if (/کیفی|توصیف|قضاوتی|qualit/i.test(value)) a.evidence = 'qualitative'
      else { clarify(isEn ? 'Do you mainly have numeric data, a mix of numeric and qualitative data, or qualitative judgments?' : 'منظورتان کدام است: داده عمدتاً عددی، ترکیبی از عددی و کیفی، یا قضاوت‌های عمدتاً کیفی؟'); return }
      next = 'weights'
    } else if (step === 'weights') {
      if (/مشخص|دارم|known|given|already|تعیین شده/i.test(value)) a.weights = 'known'
      else if (/خبره|کارشناس|نظر|استخراج|experts?|elicit/i.test(value)) a.weights = 'experts'
      else if (/نمی.?دانم|مطمئن نیستم|نامشخص|نامعلوم|unknown|not sure/i.test(value)) a.weights = 'unknown'
      else { clarify(isEn ? 'Are the weights already known, should experts determine them, or are you not sure yet?' : 'وزن‌ها از قبل مشخص‌اند، باید از خبرگان استخراج شوند یا هنوز مطمئن نیستید؟'); return }
      next = 'decisionMakers'
    } else if (step === 'decisionMakers') {
      if (/یک نفر|یک تصمیم|تنها|خودم|فردی|solo|one person|single/i.test(value)) { a.decisionMakers = 'solo'; next = 'dependencies' }
      else if (/چند|گروه|خبره|ذی.?نفع|group|multiple|several/i.test(value)) { a.decisionMakers = 'group'; next = 'time' }
      else { clarify(isEn ? 'Is this a single-person decision or a group decision involving several experts?' : 'تصمیم فردی است یا گروهی و با مشارکت چند خبره انجام می‌شود؟'); return }
    } else if (step === 'time') {
      if (/محدود|کم|کوتاه|short|limited|کمتر/i.test(value)) a.time = 'short'
      else if (/کافی|زیاد|فرصت|enough|ample|detailed/i.test(value)) a.time = 'enough'
      else { clarify(isEn ? 'Would you describe expert time as limited or sufficient for detailed comparisons?' : 'زمان خبرگان را محدود می‌دانید یا برای مقایسه‌های دقیق کافی است؟'); return }
      next = 'dependencies'
    } else if (step === 'dependencies') {
      if (/مستقل|جدا|independent|no relation/i.test(value)) a.dependencies = 'independent'
      else if (/وابسته|اثر.*هم|تأثیر|ارتباط|dependent|influence|interact/i.test(value)) a.dependencies = 'dependent'
      else { clarify(isEn ? 'Are criteria independent, or do some criteria influence one another?' : 'معیارها مستقل‌اند یا بعضی بر یکدیگر اثر می‌گذارند؟'); return }
      next = 'uncertainty'
    } else if (step === 'uncertainty') {
      if (/کم|پایین|قابل.?اتکا|مطمئن|stable|reliable|low/i.test(value)) a.uncertainty = 'low'
      else if (/زیاد|بالا|نامطمئن|متغیر|uncertain|high|volatile/i.test(value)) a.uncertainty = 'high'
      else { clarify(isEn ? 'Is uncertainty low and data relatively reliable, or high and data uncertain?' : 'عدم‌قطعیت کم و داده‌ها قابل‌اتکا هستند یا زیاد و داده‌ها نامطمئن‌اند؟'); return }
      next = 'result'
    }
    if (!next) return
    setAnswers(a)
    setClarificationCount(0)
    if (next !== 'result') {
      setStep(next)
      addAssistant(questionFor(next, a))
      return
    }
    const method: RankingAdvisorMethod =
      a.weights === 'known' && a.evidence === 'numeric'
        ? ((a.alternatives?.length ?? 0) >= 5 ? 'TOPSIS' : 'WSM')
        : a.decisionMakers === 'group' && a.time === 'short'
          ? 'BWM'
          : a.weights === 'experts' || a.decisionMakers === 'group' || a.evidence !== 'numeric'
            ? 'AHP+TOPSIS'
            : ((a.alternatives?.length ?? 0) >= 5 ? 'TOPSIS' : 'WSM')
    const criteriaByPurpose: Record<RankingAdvisorAnswers['purpose'], string[]> = {
      investment: ['ارزش فعلی خالص (NPV)', 'سرمایه‌گذاری ثابت (CAPEX)', 'هزینه بهره‌برداری (OPEX)', 'ریسک اجرا', 'زمان اجرا', 'ظرفیت یا خروجی'],
      supplier: ['قیمت کل مالکیت', 'کیفیت محصول', 'تحویل به‌موقع', 'انطباق فنی', 'خدمات و ضمانت', 'ریسک تأمین'],
      project: ['هم‌راستایی راهبردی', 'ارزش اقتصادی', 'امکان‌پذیری فنی', 'ریسک اجرا', 'نیاز منابع', 'زمان تحقق'],
      strategy: ['هم‌راستایی با اهداف', 'ارزش‌آفرینی', 'امکان‌پذیری', 'ریسک راهبردی', 'نیاز منابع', 'زمان اثرگذاری'],
      general: ['هزینه کل', 'کیفیت و عملکرد', 'ریسک', 'زمان اجرا', 'قابلیت توسعه', 'اثر بلندمدت'],
    }
    const criteria = criteriaByPurpose[a.purpose!]
    setCriteriaText(criteria.join('\n'))
    const rationale = method === 'WSM'
      ? (isEn ? 'WSM is transparent and easy to audit for a small set of options with known weights and numeric scores.' : 'WSM برای تعداد محدود گزینه، وزن‌های مشخص و امتیازهای عددی، ساده و شفاف است و به‌راحتی قابل بازبینی است.')
      : method === 'TOPSIS'
        ? (isEn ? 'TOPSIS compares each option with an ideal best and worst profile; it is useful for several numeric alternatives.' : 'TOPSIS هر گزینه را با وضعیت ایده‌آل و ضدایده‌آل مقایسه می‌کند و برای چندین گزینه با داده عددی مناسب است.')
        : method === 'BWM'
          ? (isEn ? 'BWM reduces expert workload: each expert identifies the best and worst criterion and makes focused comparisons.' : 'BWM بار کاری خبرگان را کم می‌کند؛ هر خبره بهترین و بدترین معیار را تعیین و مقایسه‌های محدودتری ثبت می‌کند.')
          : (isEn ? 'AHP elicits criterion weights from pairwise expert judgments, then TOPSIS ranks options using the performance matrix.' : 'در AHP وزن معیارها از مقایسه‌های زوجی خبرگان به‌دست می‌آید و سپس TOPSIS با ماتریس عملکرد، گزینه‌ها را رتبه‌بندی می‌کند.')
    const caution = a.dependencies === 'dependent'
      ? (isEn ? 'Some criteria influence one another. ANP models dependencies but is not currently available here; interpret the suggested method cautiously and avoid double-counting.' : 'برخی معیارها بر هم اثر دارند. ANP برای مدل‌سازی وابستگی‌ها مناسب‌تر است اما فعلاً در این ابزار پیاده‌سازی نشده؛ از دوباره‌شماری اثرها پرهیز کنید و نتیجه را با احتیاط تفسیر کنید.')
      : (isEn ? 'Keep criteria distinct and measurable; specify a unit, period, source and benefit/cost direction for each.' : 'معیارها را مستقل و بدون هم‌پوشانی تعریف کنید و برای هرکدام واحد، دوره سنجش، منبع و جهت سود/هزینه تعیین کنید.')
    setStep('result')
    addAssistant((isEn ? 'Thank you. Based on your answers, my recommendation is ' : 'ممنون. بر اساس پاسخ‌هایتان، پیشنهاد من روش ') + method + '. ' + rationale)
    addAssistant(caution)
    addAssistant(isEn ? 'Next, review the suggested criteria below. You can edit or remove any criterion before opening the manual entry form.' : 'حالا معیارهای پیشنهادی را در ادامه بازبینی کنید. پیش از ورود به فرم دستی می‌توانید هر معیار را ویرایش یا حذف کنید.')
  }
  const send = () => submit(input)
  const quickReplies = step === 'purpose'
    ? (isEn ? ['Investment', 'Supplier selection', 'Project prioritization', 'Strategy', 'Other'] : ['انتخاب سرمایه‌گذاری', 'انتخاب تأمین‌کننده', 'اولویت‌بندی پروژه', 'انتخاب راهبرد', 'سایر'])
    : step === 'evidence'
      ? (isEn ? ['Numeric data', 'Mixed data', 'Qualitative judgments'] : ['داده عددی', 'داده ترکیبی', 'اطلاعات کیفی'])
      : step === 'weights'
        ? (isEn ? ['Weights are known', 'Experts should set weights', 'Not sure yet'] : ['وزن‌ها مشخص است', 'استخراج وزن از خبرگان', 'هنوز مطمئن نیستم'])
        : step === 'decisionMakers'
          ? (isEn ? ['One decision maker', 'Several experts'] : ['یک تصمیم‌گیرنده', 'چند خبره'])
          : step === 'time'
            ? (isEn ? ['Limited time', 'Enough time'] : ['زمان محدود', 'زمان کافی'])
            : step === 'dependencies'
              ? (isEn ? ['Independent criteria', 'Some criteria are dependent'] : ['معیارها مستقل‌اند', 'برخی معیارها وابسته‌اند'])
              : step === 'uncertainty'
                ? (isEn ? ['Low uncertainty', 'High uncertainty'] : ['عدم‌قطعیت کم', 'عدم‌قطعیت زیاد'])
                : []
  const parsedCriteria = criteriaText.split(/\r?\n|[,،;؛]/).map(item => item.trim()).filter(Boolean).slice(0, 8)
  const parsedOptions = alternativesText.split(/\r?\n|[,،;؛]/).map(item => item.trim()).filter(Boolean).slice(0, 12)
  const directions = parsedCriteria.map(name => /هزینه|سرمایه|ریسک|زمان|مصرف|قیمت|نیاز منابع/i.test(name) ? 'cost' as const : 'benefit' as const)
  return <section className="module-workspace-card" aria-label={isEn ? 'Conversational ranking advisor' : 'دستیار محاوره‌ای رتبه‌بندی'} data-testid="ranking-conversation">
    <div className="section-head"><div><h2>{isEn ? 'Conversational decision advisor' : 'دستیار گفت‌وگومحور انتخاب روش رتبه‌بندی'}</h2><p>{isEn ? 'A step-by-step conversation that adapts to your answers. No other module data is accessed.' : 'گفت‌وگویی مرحله‌ای که با پاسخ شما پیش می‌رود؛ هیچ داده‌ای از ماژول‌های دیگر دریافت نمی‌شود.'}</p></div><button type="button" className="secondary-button" onClick={start}>{started ? (isEn ? 'Start over' : 'شروع گفت‌وگوی جدید') : (isEn ? 'Talk to the advisor' : 'گفت‌وگو با دستیار')}</button></div>
    {started && <div style={{ marginTop: 14 }}>
      <div role="log" aria-live="polite" aria-label={isEn ? 'Conversation' : 'گفت‌وگو'} style={{ display: 'grid', gap: 9, maxHeight: 360, overflowY: 'auto', padding: 10, border: '1px solid var(--line)', borderRadius: 10 }}>
        {messages.map((message, index) => <div key={index} style={{ justifySelf: message.role === 'user' ? 'end' : 'start', maxWidth: '92%', padding: '9px 12px', borderRadius: 12, background: message.role === 'user' ? 'var(--surface-2, #eef3f7)' : 'var(--surface, #fff)', border: '1px solid var(--line)' }}><b>{message.role === 'user' ? (isEn ? 'You' : 'شما') : (isEn ? 'Advisor' : 'دستیار')}</b><div style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{message.text}</div></div>)}
      </div>
      {step !== 'result' && <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
        {quickReplies.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>{quickReplies.map(reply => <button key={reply} type="button" className="secondary-button" onClick={() => submit(reply)}>{reply}</button>)}</div>}
        <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}><input aria-label={isEn ? 'Your answer' : 'پاسخ شما'} value={input} onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); send() } }} placeholder={isEn ? 'Type your answer in your own words…' : 'پاسخ خود را به زبان خودتان بنویسید…'}/><button type="button" className="primary" onClick={send} disabled={!input.trim()}>{isEn ? 'Send' : 'ارسال'}</button></div>
      </div>}
      {step === 'result' && <div style={{ marginTop: 14, display: 'grid', gap: 12 }}>
        <div><h3>{isEn ? 'Recommended method' : 'روش پیشنهادی'}: {answers.weights === 'known' && answers.evidence === 'numeric' ? ((answers.alternatives?.length ?? 0) >= 5 ? 'TOPSIS' : 'WSM') : answers.decisionMakers === 'group' && answers.time === 'short' ? 'BWM' : answers.weights === 'experts' || answers.decisionMakers === 'group' || answers.evidence !== 'numeric' ? 'AHP+TOPSIS' : ((answers.alternatives?.length ?? 0) >= 5 ? 'TOPSIS' : 'WSM')}</h3>
          <p className="muted">{isEn ? 'Method selection is advisory. Review the assumptions and use sensitivity analysis before a consequential decision.' : 'این پیشنهاد راهنماست؛ پیش از تصمیم مهم، مفروضات را بازبینی و تحلیل حساسیت را اجرا کنید.'}</p></div>
        <label style={{ display: 'grid', gap: 5 }}><b>{isEn ? 'Suggested criteria (one per line; edit freely)' : 'معیارهای پیشنهادی (هر معیار در یک خط؛ قابل ویرایش)'}</b><textarea rows={5} value={criteriaText} onChange={event => setCriteriaText(event.target.value)} /></label>
        <label style={{ display: 'grid', gap: 5 }}><b>{isEn ? 'Options to compare (one per line)' : 'گزینه‌های مقایسه (هر گزینه در یک خط)'}</b><textarea rows={3} value={alternativesText} onChange={event => setAlternativesText(event.target.value)} /></label>
        <div><b>{isEn ? 'How to define each criterion' : 'چگونه هر معیار را تعریف کنید'}</b><ul><li>{isEn ? 'Give it a unique, unambiguous name and a measurable operational definition.' : 'نام یکتا و بدون ابهام و تعریف عملیاتی قابل‌اندازه‌گیری برای آن بنویسید.'}</li><li>{isEn ? 'Specify the unit, time period, data source and whether higher or lower is better.' : 'واحد، دوره سنجش، منبع داده و بهتر بودن مقدار بیشتر یا کمتر را مشخص کنید.'}</li><li>{isEn ? 'For qualitative factors, use a shared anchored scale (for example 1–5) and describe what each score means.' : 'برای عوامل کیفی از مقیاس مشترک دارای تعریف (مثلاً ۱ تا ۵) استفاده کنید و معنای هر امتیاز را بنویسید.'}</li><li>{isEn ? 'Avoid overlapping criteria; record eligibility thresholds separately from weighted criteria.' : 'از معیارهای هم‌پوشان پرهیز کنید و شروط احراز را جدا از معیارهای وزن‌دار ثبت کنید.'}</li></ul></div>
        <div><b>{isEn ? 'Manual data-entry guide' : 'راهنمای ورود دستی اطلاعات'}</b><ol><li>{isEn ? 'Add or edit criteria and choose benefit/cost direction.' : 'معیارها را اضافه یا ویرایش و جهت سود/هزینه را تعیین کنید.'}</li><li>{isEn ? 'Add the alternatives and enter one comparable value per criterion and alternative.' : 'گزینه‌ها را اضافه کنید و برای هر گزینه در برابر هر معیار یک مقدار قابل‌مقایسه وارد کنید.'}</li><li>{isEn ? 'Use the same unit, reference period and scoring scale across all alternatives.' : 'برای تمام گزینه‌ها واحد، دوره مرجع و مقیاس امتیازدهی یکسان به‌کار ببرید.'}</li><li>{isEn ? 'Leave unknown values blank; do not replace missing evidence with zero.' : 'مقادیر نامعلوم را خالی بگذارید و داده مفقود را با صفر جایگزین نکنید.'}</li></ol></div>
        {answers.dependencies === 'dependent' && <p className="muted">{isEn ? 'Because some criteria are dependent, note that ANP is designed for interdependent criteria but is not currently implemented in this module.' : 'با توجه به وابستگی بعضی معیارها، توجه کنید ANP برای معیارهای وابسته مناسب است اما فعلاً در این ماژول پیاده‌سازی نشده است.'}</p>}
        {answers.uncertainty === 'high' && <p className="muted">{isEn ? 'Your data is uncertain: use optimistic/pessimistic scenarios and rank sensitivity; do not treat a single ranking as definitive.' : 'با توجه به عدم‌قطعیت بالا، سناریوهای خوش‌بینانه/بدبینانه و تحلیل حساسیت رتبه را اجرا کنید و یک رتبه منفرد را قطعی تلقی نکنید.'}</p>}
        <button type="button" className="primary" disabled={parsedCriteria.length < 1 || parsedOptions.length < 2} onClick={() => onChoose(
          answers.weights === 'known' && answers.evidence === 'numeric' ? ((answers.alternatives?.length ?? 0) >= 5 ? 'TOPSIS' : 'WSM') : answers.decisionMakers === 'group' && answers.time === 'short' ? 'BWM' : answers.weights === 'experts' || answers.decisionMakers === 'group' || answers.evidence !== 'numeric' ? 'AHP+TOPSIS' : ((answers.alternatives?.length ?? 0) >= 5 ? 'TOPSIS' : 'WSM'),
          parsedCriteria, parsedOptions, directions
        )}>{isEn ? 'Open manual ranking form' : 'تأیید و ورود به فرم دستی رتبه‌بندی'}</button>
      </div>}
    </div>}
  </section>
}

type RankingWorkspaceProject = { id: string; name: string; createdAt: string; updatedAt: string; method: RankingAdvisorMethod }

function RankingMethodChooser({ language, registerBackHandler }: { language: 'fa' | 'en'; registerBackHandler: (handler: (() => boolean) | null) => void }) {
  const isEn = language === 'en'
  const [category, setCategory] = useState<'INITIAL' | 'ADVANCED'>('INITIAL')
  const [rankingProjects, setRankingProjects] = useState<RankingWorkspaceProject[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [newRankingProjectName, setNewRankingProjectName] = useState('')
  const [editingRankingProjectName, setEditingRankingProjectName] = useState('')
  const [rankingProjectsLoaded, setRankingProjectsLoaded] = useState(false)
  const selectedProject = rankingProjects.find(project => project.id === selectedProjectId) ?? null
  const readRankingProjectFallback = (): RankingWorkspaceProject[] => {
    try {
      const stored = JSON.parse(localStorage.getItem('pishran_mod10-ranking-projects:v1') ?? 'null')
      return Array.isArray(stored) ? stored : []
    } catch { return [] }
  }
  const mergeRankingProjectLists = (...lists: RankingWorkspaceProject[][]): RankingWorkspaceProject[] => {
    const merged = new Map<string, RankingWorkspaceProject>()
    const timestamp = (project: RankingWorkspaceProject) => Date.parse(project.updatedAt || project.createdAt) || 0
    for (const list of lists) for (const project of list) {
      const previous = merged.get(project.id)
      if (!previous || timestamp(project) >= timestamp(previous)) merged.set(project.id, project)
    }
    return [...merged.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  }
  useEffect(() => {
    let alive = true
    localStore.get<RankingWorkspaceProject[]>('mod10-ranking-projects:v1').then(items => {
      if (!alive) return
      const safe = mergeRankingProjectLists(Array.isArray(items) ? items : [], readRankingProjectFallback())
      setRankingProjects(safe)
      setRankingProjectsLoaded(true)
    }).catch(() => { if (alive) setRankingProjectsLoaded(true) })
    return () => { alive = false }
  }, [])
  const persistRankingProjects = async (items: RankingWorkspaceProject[]) => {
    setRankingProjects(items)
    await localStore.set('mod10-ranking-projects:v1', items)
    try { localStorage.setItem('pishran_mod10-ranking-projects:v1', JSON.stringify(items)) } catch { /* IndexedDB remains authoritative. */ }
  }
  const createRankingProject = async () => {
    if (!rankingProjectsLoaded) return
    const name = newRankingProjectName.trim()
    if (!name) return
    const now = new Date().toISOString()
    const item: RankingWorkspaceProject = { id: 'ranking-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7), name, createdAt: now, updatedAt: now, method: 'WSM' }
    const key = 'mod10-ranking-projects:v1'
    // Merge against the authoritative persisted index so creating a second project
    // cannot overwrite a renamed project when React state is one render behind.
    const fallback = readRankingProjectFallback()
    const next = await localStore.update<RankingWorkspaceProject[]>(key, current => {
      const source = mergeRankingProjectLists(Array.isArray(current) ? current : [], rankingProjects, fallback)
      return [item, ...source.filter(project => project.id !== item.id)]
    })
    setRankingProjects(next)
    try { localStorage.setItem('pishran_' + key, JSON.stringify(next)) } catch { /* IndexedDB remains authoritative. */ }
    setNewRankingProjectName('')
    setSelectedProjectId(item.id)
    setEditingRankingProjectName(item.name)
    setCategory('INITIAL')
  }
  const saveRankingProjectName = async () => {
    if (!selectedProject) return
    const name = editingRankingProjectName.trim()
    if (!name) return
    const key = 'mod10-ranking-projects:v1'
    const fallback = readRankingProjectFallback()
    const next = await localStore.update<RankingWorkspaceProject[]>(key, current => {
      const source = mergeRankingProjectLists(Array.isArray(current) ? current : [], rankingProjects, fallback)
      return source.map(project => project.id === selectedProject.id
        ? { ...project, name, updatedAt: new Date().toISOString() }
        : project)
    })
    setRankingProjects(next)
    try { localStorage.setItem('pishran_' + key, JSON.stringify(next)) } catch { /* IndexedDB remains authoritative. */ }
  }
  const returnToRankingProjects = () => {
    // Creation and rename already commit the latest list and update React state.
    // Do not re-read storage here: a stale read can replace the current list and hide a saved project card.
    setSelectedProjectId(null)
  }
  useEffect(() => {
    registerBackHandler(() => {
      if (!selectedProjectId) return false
      void returnToRankingProjects()
      return true
    })
    return () => registerBackHandler(null)
  }, [selectedProjectId, registerBackHandler])
  const deleteRankingProject = async (projectId: string) => {
    const next = rankingProjects.filter(project => project.id !== projectId)
    await persistRankingProjects(next)
    if (selectedProjectId === projectId) setSelectedProjectId(null)
    await localStore.set('mod10-ranking-draft:' + projectId, null)
    await localStore.set('mod10-ranking-method-draft:' + projectId, null)
    await localStore.set('mod10-ranking-method-history:' + projectId, null)
    await localStore.set('mod10-ranking-sensitivity-history:' + projectId, null)
  }
  const [initialPanelKey, setInitialPanelKey] = useState(0)
  const [advancedPanelKey, setAdvancedPanelKey] = useState(0)
  const [recommendedMethod, setRecommendedMethod] = useState<RankingAdvisorMethod>('AHP')
  const [suggestedCriteria, setSuggestedCriteria] = useState<string[]>([])
  const [suggestedAlternatives, setSuggestedAlternatives] = useState<string[]>([])
  const [suggestedScores, setSuggestedScores] = useState<Array<Array<number | null>>>([])
  const [suggestedDirections, setSuggestedDirections] = useState<Array<'benefit' | 'cost'>>([])
  const applyAdvisor = async (method: RankingAdvisorMethod, criteria: string[], alternatives: string[], directions: Array<'benefit' | 'cost'>) => {
    const cleanCriteria = criteria.map(value => value.trim()).filter(Boolean).slice(0, 8)
    const cleanAlternatives = alternatives.map(value => value.trim()).filter(Boolean).slice(0, 12)
    if (!cleanCriteria.length || cleanAlternatives.length < 2) return
    setRecommendedMethod(method)
    if (selectedProject) await persistRankingProjects(rankingProjects.map(project => project.id === selectedProject.id ? { ...project, method, updatedAt: new Date().toISOString() } : project))
    const selectedDirections: Array<'benefit' | 'cost'> = cleanCriteria.map((name, index) => directions[index] ?? (/هزینه|سرمایه|ریسک|زمان|مصرف|قیمت|نیاز منابع/.test(name) ? 'cost' : 'benefit'))
    const blankMatrix = cleanAlternatives.map(() => cleanCriteria.map(() => null))
    if (method === 'WSM') {
      const id = (prefix: string) => prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7)
      const draft: RankingDraft = {
        criteria: cleanCriteria.map((name, index) => ({ id: id('criterion'), name, weight: 1, direction: selectedDirections[index], minimum: null })),
        options: cleanAlternatives.map(name => ({ id: id('option'), name, scores: {} })),
      }
      await localStore.set('mod10-ranking-draft:' + (selectedProject?.id ?? 'unsaved'), draft)
      setInitialPanelKey(value => value + 1)
      setSuggestedCriteria([])
      setSuggestedDirections([])
      setSuggestedAlternatives([])
      setSuggestedScores([])
      setCategory('INITIAL')
    } else {
      setAdvancedPanelKey(value => value + 1)
      setSuggestedCriteria(cleanCriteria)
      setSuggestedDirections(selectedDirections)
      setSuggestedAlternatives(cleanAlternatives)
      setSuggestedScores(blankMatrix)
      setCategory('ADVANCED')
    }
    setTimeout(() => document.getElementById('ranking-methods-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)
  }
  return <div className="ranking-methods-workspace">
    {!selectedProject ? <section className="module-workspace-card" aria-labelledby="ranking-projects-title">
      <div className="section-head"><div><h2 id="ranking-projects-title">{isEn ? 'Ranking projects' : 'پروژه‌های رتبه‌بندی'}</h2><p>{isEn ? 'Each project keeps its own criteria, alternatives and ranking inputs. Open a project card to continue editing.' : 'هر پروژه معیارها، گزینه‌ها و اطلاعات رتبه‌بندی مستقل خود را دارد. برای ادامه و ویرایش، روی کارت پروژه کلیک کنید.'}</p></div><span className="muted">{rankingProjects.length.toLocaleString(isEn ? 'en-US' : 'fa-IR')}</span></div>
      <form className="module-create-form" onSubmit={event => { event.preventDefault(); void createRankingProject() }}>
        <label htmlFor="ranking-project-new-name">{isEn ? 'New ranking project name' : 'نام پروژه رتبه‌بندی جدید'}</label>
        <div><input id="ranking-project-new-name" value={newRankingProjectName} onChange={event => setNewRankingProjectName(event.target.value)} placeholder={isEn ? 'Enter a project name' : 'نام پروژه را وارد کنید'} maxLength={100} disabled={!rankingProjectsLoaded}/><button className="primary" type="submit" disabled={!rankingProjectsLoaded || !newRankingProjectName.trim()}><Plus size={17}/>{isEn ? 'Create project' : 'ایجاد پروژه'}</button></div>
      </form>
      {rankingProjectsLoaded && rankingProjects.length > 0 ? <div className="module-workspace-list">{rankingProjects.map(project => <article className="module-workspace-item" key={project.id}>
        <button type="button" className="ranking-project-open" style={{flex:1,display:"flex",flexDirection:"column",alignItems:"flex-start",gap:5,textAlign:"start",padding:12,border:0,background:"transparent",cursor:"pointer",minWidth:0}} onClick={() => { setSelectedProjectId(project.id); setEditingRankingProjectName(project.name); setRecommendedMethod(project.method ?? 'WSM'); setCategory(project.method === 'WSM' ? 'INITIAL' : 'ADVANCED'); setInitialPanelKey(value => value + 1); setAdvancedPanelKey(value => value + 1) }}>
          <b>{project.name}</b><small>{isEn ? 'Last updated ' : 'آخرین ویرایش '} {new Date(project.updatedAt).toLocaleDateString(isEn ? 'en-US' : 'fa-IR')}</small><span>{isEn ? 'Open and edit →' : 'ورود و ویرایش ←'}</span>
        </button>
        <div className="module-workspace-item-actions"><button type="button" className="icon-button" aria-label={isEn ? 'Delete ' + project.name : 'حذف ' + project.name} title={isEn ? 'Delete project' : 'حذف پروژه'} onClick={() => void deleteRankingProject(project.id)}><Trash2 size={16}/></button></div>
      </article>)}</div> : <div className="empty-state"><b>{isEn ? 'No ranking projects yet' : 'هنوز پروژه رتبه‌بندی ایجاد نشده است'}</b><p>{isEn ? 'Create a project to start a separate ranking process.' : 'برای آغاز یک فرآیند رتبه‌بندی مستقل، اولین پروژه را ایجاد کنید.'}</p></div>}
    </section> : <div data-module-export-root="true" data-project-export-id={selectedProject.id} className="ranking-project-export-root">
      <section className="module-workspace-card" aria-label={isEn ? 'Current ranking project' : 'پروژه رتبه‌بندی جاری'}>
        <div className="section-head"><div><button type="button" className="secondary" onClick={() => void returnToRankingProjects()}>{isEn ? '← All ranking projects' : '→ بازگشت به پروژه‌های رتبه‌بندی'}</button><h2 style={{marginTop:12}}>{isEn ? 'Edit ranking project' : 'ویرایش پروژه رتبه‌بندی'}</h2></div></div>
        <form className="module-create-form" onSubmit={event => { event.preventDefault(); void saveRankingProjectName() }}>
          <label htmlFor="ranking-project-edit-name">{isEn ? 'Project name' : 'نام پروژه'}</label>
          <div><input id="ranking-project-edit-name" value={editingRankingProjectName} onChange={event => setEditingRankingProjectName(event.target.value)} maxLength={100}/><button type="submit" className="primary" disabled={!editingRankingProjectName.trim()}><Check size={16}/>{isEn ? 'Save name' : 'ذخیره نام'}</button></div>
        </form>
        <ModuleExportActions moduleId={`ranking-${selectedProject.id}`} moduleTitle={selectedProject.name} projectId={selectedProject.id} language={language}/>
      </section>
      <RankingAdvisor language={language} onChoose={applyAdvisor}/>
    <section className="module-workspace-card">
      <div role="group" aria-label={isEn ? 'Method categories' : 'دسته‌بندی روش‌ها'} className="ranking-category-tabs">
        <button type="button" data-testid="ranking-category-initial" data-category="initial" className={`ranking-category-tab ranking-category-tab--initial ${category === 'INITIAL' ? 'is-active' : ''}`} aria-pressed={category === 'INITIAL'} onClick={() => setCategory('INITIAL')}>
          <span className="ranking-category-tab__index">01</span><span>{isEn ? 'Initial methods' : 'روش‌های اولیه'}</span><span className="ranking-category-tab__hint">{isEn ? 'Core' : 'پایه'}</span>
        </button>
        <button type="button" data-testid="ranking-category-advanced" data-category="advanced" className={`ranking-category-tab ranking-category-tab--advanced ${category === 'ADVANCED' ? 'is-active' : ''}`} aria-pressed={category === 'ADVANCED'} onClick={() => setCategory('ADVANCED')}>
          <span className="ranking-category-tab__index">02</span><span>{isEn ? 'Advanced methods' : 'روش‌های پیشرفته'}</span><span className="ranking-category-tab__hint">{isEn ? 'Pro' : 'تخصصی'}</span>
        </button>
      </div>
      {category === 'INITIAL'
        ? <div data-testid="ranking-initial-method" className="ranking-method-intro ranking-method-intro--initial">
            <h3>{isEn ? 'WSM · Weighted Sum Model' : 'WSM · مجموع وزنی (روش اولیه)'}</h3>
            <p className="muted">{isEn ? 'A straightforward starting point for scoring and comparing alternatives.' : 'روش پایه برای تعریف معیارها، وزن‌دهی و مقایسه امتیازی گزینه‌ها.'}</p>
          </div>
        : <div data-testid="ranking-advanced-methods" className="ranking-method-intro ranking-method-intro--advanced"></div>}
    {category === 'INITIAL' ? <RankingPanel key={(selectedProject?.id ?? 'unsaved') + '-' + initialPanelKey} language={language} projectId={selectedProject?.id ?? 'unsaved'} projectName={selectedProject?.name ?? ''}/> : <RankingMethodsPanel key={(selectedProject?.id ?? 'unsaved') + '-' + advancedPanelKey} language={language} projectId={selectedProject?.id ?? 'unsaved'} initialMethod={recommendedMethod === 'WSM' || recommendedMethod === 'AHP' ? 'AHP+TOPSIS' : recommendedMethod === 'BWM' ? 'BWM+TOPSIS' : recommendedMethod} suggestedCriteria={suggestedCriteria} suggestedAlternatives={suggestedAlternatives} suggestedScores={suggestedScores} suggestedDirections={suggestedDirections}/>}
    </section>
    </div>}
  </div>
}
/** Ranking & Decision Intelligence — the only optional module of Pishran. */
export default function RankingModule({ language, registerBackHandler, onBack }: { language: 'fa' | 'en'; registerBackHandler: (handler: (() => boolean) | null) => void; onBack: () => void }) {
  const isEn = language === 'en'
  const [tab, setTab] = useState<'assessment' | 'market'>('assessment')
  const profile = rankingCapabilityProfile
  const assessment = isEn ? profile.assessmentEn : profile.assessment
  const benchmarks = isEn ? profile.benchmarksEn : profile.benchmarks
  const learning = isEn ? profile.learningEn : profile.learning
  return <section className="module-workspace-page" data-module-export-root="true">
    <div className="module-workspace-heading">
      <button type="button" className="pt-btn" onClick={onBack}>{isEn ? "Back" : "بازگشت"}</button>
      <span className="module-id">MOD-10</span>
      <h1 className="module-workspace-title">{isEn ? 'Ranking & Decision Intelligence' : 'رتبه‌بندی و هوشمندی تصمیم'}</h1>
    </div>
    <ModuleExportActions moduleId="MOD-10" moduleTitle={isEn ? 'Ranking & Decision Intelligence' : 'رتبه‌بندی و هوشمندی تصمیم'} language={language}/>
    <RankingMethodChooser language={language} registerBackHandler={registerBackHandler}/>
    <details className="module-capabilities-card module-capabilities-disclosure">
      <summary className="module-capabilities-summary">{isEn ? 'Comparative assessment & market position — Ranking module' : 'ارزیابی تطبیقی و جایگاه بازار ماژول رتبه بندی'}</summary>
      <div className="module-capabilities-body">
        <div className="module-capabilities-tabs" role="tablist" aria-label={isEn ? 'Module evaluation sections' : 'بخش‌های ارزیابی ماژول'}>
          <button type="button" role="tab" id="module-tab-assessment" aria-selected={tab === 'assessment'} aria-controls="module-panel-assessment" className={tab === 'assessment' ? 'active' : ''} onClick={() => setTab('assessment')}>{isEn ? 'Evaluation' : 'ارزیابی'}</button>
          <button type="button" role="tab" id="module-tab-market" aria-selected={tab === 'market'} aria-controls="module-panel-market" className={tab === 'market' ? 'active' : ''} onClick={() => setTab('market')}>{isEn ? 'Market position' : 'جایگاه بازار'}</button>
        </div>
        {tab === 'assessment'
          ? <div className="module-capabilities-grid" role="tabpanel" id="module-panel-assessment" aria-labelledby="module-tab-assessment">
              <article className="module-capability-column"><h3>{isEn ? 'Evaluation dimensions' : 'محورهای ارزیابی'}</h3><ul>{assessment.map((item, index) => <li key={index}>{item}</li>)}</ul></article>
            </div>
          : <div className="module-capabilities-grid" role="tabpanel" id="module-panel-market" aria-labelledby="module-tab-market">
              <article className="module-capability-column"><h3>{isEn ? 'Competitors & market references' : 'رقبا و نمونه‌های مرجع بازار'}</h3><ul>{benchmarks.map((item, index) => <li key={index}>{item}</li>)}</ul></article>
              <article className="module-capability-column"><h3>{isEn ? 'Benchmarking & adopted practices' : 'الگوبرداری و رویه‌های منتخب'}</h3><ul>{learning.map((item, index) => <li key={index}>{item}</li>)}</ul></article>
            </div>}
      </div>
    </details>
  </section>
}
