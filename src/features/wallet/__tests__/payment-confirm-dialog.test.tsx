import { act, render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { beforeEach, expect, it } from 'vitest'

import en from '@/i18n/locales/en.json'
import zh from '@/i18n/locales/zh.json'

import { PaymentConfirmDialog } from '../components/dialogs/payment-confirm-dialog'

const i18n = createInstance()

beforeEach(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'zh',
    fallbackLng: false,
    nsSeparator: false,
    resources: { en, zh },
    interpolation: { escapeValue: false },
  })
})

function renderDialog() {
  return render(
    <I18nextProvider i18n={i18n}>
      <PaymentConfirmDialog
        open
        onOpenChange={() => {}}
        onConfirm={() => {}}
        topupAmount={100}
        paymentAmount={100}
        paymentMethod={{ type: 'alipay', name: '支付宝' }}
        calculating={false}
        processing={false}
        usdExchangeRate={1}
      />
    </I18nextProvider>
  )
}

it('shows the aggregated payment provider link in the confirm dialog footer', () => {
  renderDialog()

  const link = screen.getByRole('link', {
    name: /屹芸付.*安全·稳定·低费率的聚合支付技术服务商/,
  })
  expect(link).toBeVisible()
  expect(link).toHaveAttribute('href', 'https://y1yun.net/')
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('rel', 'noopener noreferrer')
})

it('switches the provider description when the interface language changes', async () => {
  renderDialog()
  expect(
    screen.getByRole('link', {
      name: /安全·稳定·低费率的聚合支付技术服务商/,
    })
  ).toBeVisible()

  await act(() => i18n.changeLanguage('en'))
  expect(
    screen.getByRole('link', {
      name: /Secure, stable, low-fee aggregated payment technology provider/,
    })
  ).toBeVisible()
})
