import { render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { beforeEach, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'
import zh from '@/i18n/locales/zh.json'

import { RechargeFormCard } from '../components/recharge-form-card'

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

function renderRechargeCard() {
  return render(
    <I18nextProvider i18n={i18n}>
      <RechargeFormCard
        topupInfo={{
          enable_online_topup: true,
          enable_stripe_topup: false,
          pay_methods: [
            {
              type: 'alipay',
              name: '支付宝',
              min_topup: 1,
              icon: '',
            },
          ],
          min_topup: 1,
          stripe_min_topup: 1,
          amount_options: [100],
          discount: {},
        }}
        presetAmounts={[{ value: 100 }]}
        selectedPreset={null}
        topupAmount={100}
        paymentAmount={100}
        priceRatio={1}
        calculating={false}
        paymentLoading={null}
        redemptionCode=''
        redeeming={false}
        onSelectPreset={vi.fn()}
        onTopupAmountChange={vi.fn()}
        onPaymentMethodSelect={vi.fn()}
        onRedemptionCodeChange={vi.fn()}
        onRedeem={vi.fn()}
      />
    </I18nextProvider>
  )
}

it('renders the aggregated payment provider credit above the redemption divider', () => {
  renderRechargeCard()

  const link = screen.getByRole('link', {
    name: /Powered by 【屹芸付】 - 安全·稳定·低费率的聚合支付技术服务商/,
  })
  expect(link).toBeVisible()
  expect(link).toHaveAttribute('href', 'https://y1yun.net/')
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('rel', 'noopener noreferrer')

  // 文案在上，兑换码区块（带 border-t 的横线）在下：DOM 顺序即视觉顺序。
  const redeemLabel = screen.getByText('有兑换码吗？')
  expect(
    link.compareDocumentPosition(redeemLabel) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy()
})
