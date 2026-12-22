import { useState } from 'react'
import PageContainer from '../core/ui/PageContainer'
import { ProCard } from '../core/ui/StatisticCard'
import ProForm, { type FormSection } from '../core/ui/ProForm'
import { useAdmin } from '../core/admin/AdminContext'
import { localizeMessage } from '../core/admin/accountKernel'
import { checkPasswordStrength, PASSWORD_PROBLEM_TEXT } from '../core/admin/passwords'
import { ROLE_LABEL } from '../core/admin/policies'

/** "My account": identity summary and password change through `authProvider.updatePassword`. */
export default function AccountPage({ language }: { language: 'fa' | 'en' }) {
  const isEn = language === 'en'
  const t = (fa: string, en: string) => isEn ? en : fa
  const { identity, authProvider } = useAdmin()
  const [done, setDone] = useState(false)

  const sections: FormSection[] = [{ key: 'password', fields: [
    { name: 'currentPassword', label: t('رمز عبور فعلی', 'Current password'), type: 'password', required: true, dir: 'ltr', autoComplete: 'current-password', colSpan: 2 },
    { name: 'password', label: t('رمز عبور جدید', 'New password'), type: 'password', required: true, dir: 'ltr', autoComplete: 'new-password', colSpan: 2,
      rules: [(value) => { const problem = checkPasswordStrength(String(value), identity?.username ?? ''); return problem ? PASSWORD_PROBLEM_TEXT[problem][isEn ? 'en' : 'fa'] : null }] },
    { name: 'confirm', label: t('تکرار رمز عبور جدید', 'Confirm new password'), type: 'password', required: true, dir: 'ltr', autoComplete: 'new-password', colSpan: 2,
      rules: [(value, values) => value === values.password ? null : t('تکرار رمز عبور یکسان نیست', 'Passwords do not match')] },
  ] }]

  if (!identity) return null
  return <PageContainer title={t('حساب من', 'My account')} subTitle={t('اطلاعات حساب و تغییر رمز عبور', 'Account details and password change')}>
    <ProCard title={t('اطلاعات حساب', 'Account details')}>
      <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '8px 20px', margin: 0, fontSize: 13 }}>
        <dt style={{ color: 'var(--muted)' }}>{t('نام', 'Name')}</dt><dd style={{ margin: 0 }}>{identity.name}</dd>
        <dt style={{ color: 'var(--muted)' }}>{t('نام کاربری', 'Username')}</dt><dd style={{ margin: 0 }} dir="ltr">{identity.username}</dd>
        <dt style={{ color: 'var(--muted)' }}>{t('نقش', 'Role')}</dt><dd style={{ margin: 0 }}>{ROLE_LABEL[identity.role][isEn ? 'en' : 'fa']}</dd>
      </dl>
    </ProCard>
    {!identity.implicit && <ProCard title={t('تغییر رمز عبور', 'Change password')}>
      <div style={{ maxWidth: 440 }}>
        {done && <div className="db-notice" role="status" style={{ marginBottom: 14 }}><span>{t('رمز عبور تغییر کرد.', 'Password changed.')}</span></div>}
        <ProForm sections={sections} language={language} initialValues={{ currentPassword: '', password: '', confirm: '' }} submitText={t('تغییر رمز', 'Change password')} key={String(done)}
          onFinish={async values => {
            setDone(false)
            const result = await authProvider.updatePassword({ currentPassword: String(values.currentPassword), password: String(values.password) })
            if (!result.success) return localizeMessage(result.error?.message, language)
            setDone(true)
          }}/>
      </div>
    </ProCard>}
  </PageContainer>
}
