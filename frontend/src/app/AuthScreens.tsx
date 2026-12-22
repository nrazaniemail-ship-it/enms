import { useState } from 'react'
import { LogIn } from 'lucide-react'
import ProForm, { type FormSection } from '../core/ui/ProForm'
import { useAdmin } from '../core/admin/AdminContext'
import { localizeMessage } from '../core/admin/accountKernel'

/** Sign-in screen (Refine `AuthPage type="login"`). Only shown when access protection is on. */
export default function LoginScreen({ language }: { language: 'fa' | 'en' }) {
  const isEn = language === 'en'
  const { authProvider, refresh, kernel } = useAdmin()
  const [forgot, setForgot] = useState(false)
  const [erasing, setErasing] = useState('')

  const sections: FormSection[] = [{
    key: 'login',
    fields: [
      { name: 'username', label: isEn ? 'Username' : 'نام کاربری', type: 'text', required: true, autoComplete: 'username', dir: 'ltr', colSpan: 2 },
      { name: 'password', label: isEn ? 'Password' : 'رمز عبور', type: 'password', required: true, autoComplete: 'current-password', dir: 'ltr', colSpan: 2 },
    ],
  }]

  const onFinish = async (values: Record<string, string | boolean>) => {
    const result = await authProvider.login({ username: String(values.username), password: String(values.password) })
    if (!result.success) return localizeMessage(result.error?.message, language) || (isEn ? 'Sign-in failed' : 'ورود ناموفق بود')
    await refresh()
  }

  const erase = async () => {
    if (erasing !== 'ERASE') return
    await kernel.eraseAccounts()
    await refresh()
  }

  return <div className="au-wrap" dir={isEn ? 'ltr' : 'rtl'}>
    <div className="au-card">
      <div className="au-brand">
        <img src={`${import.meta.env.BASE_URL}brand/logo-pishran-mark.png`} alt="" width={42} height={42}/>
        <div><h1>{isEn ? 'Sign in to Pishran' : 'ورود به پیشران'}</h1><p>{isEn ? 'Intelligent feasibility & investment assessment' : 'سامانه هوشمند امکان‌سنجی و ارزیابی سرمایه‌گذاری'}</p></div>
      </div>
      <ProForm sections={sections} language={language} submitText={isEn ? 'Sign in' : 'ورود'} onFinish={onFinish}/>
      <div className="au-alt">
        <button type="button" className="pt-link" onClick={() => setForgot(value => !value)}>{isEn ? 'Forgot your password?' : 'رمز عبور را فراموش کرده‌اید؟'}</button>
      </div>
      {forgot && <div className="cn-warn" role="note">
        <p style={{ margin: 0 }}>{isEn
          ? 'Accounts live only on this device, so there is no e-mail reset. An administrator can reset your password from Users & roles. If the only administrator forgot the password, you can erase the accounts on this device: your projects and ranking data are not touched, and the app returns to open mode.'
          : 'حساب‌ها فقط روی همین دستگاه ذخیره می‌شوند و بازیابی با ایمیل وجود ندارد. مدیر می‌تواند رمز شما را از بخش «کاربران و نقش‌ها» بازنشانی کند. اگر تنها مدیر رمز را فراموش کرده، می‌توانید حساب‌های این دستگاه را پاک کنید؛ پروژه‌ها و داده‌های رتبه‌بندی دست‌نخورده می‌مانند و برنامه به حالت باز برمی‌گردد.'}</p>
        <label style={{ display: 'grid', gap: 6, marginTop: 10, fontSize: 12 }}>
          {isEn ? 'To confirm, type ERASE' : 'برای تأیید، کلمه ERASE را بنویسید'}
          <input dir="ltr" value={erasing} onChange={event => setErasing(event.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '8px 10px', background: 'var(--surface)', color: 'var(--text)' }}/>
        </label>
        <button type="button" className="pt-btn pt-btn-danger pt-btn-sm" style={{ marginTop: 10 }} disabled={erasing !== 'ERASE'} onClick={() => void erase()}><LogIn size={14} aria-hidden="true"/>{isEn ? 'Erase accounts on this device' : 'پاک‌کردن حساب‌های این دستگاه'}</button>
      </div>}
    </div>
  </div>
}
