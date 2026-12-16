import { fireEvent, render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'
import zh from '@/i18n/locales/zh.json'
import {
  DEFAULT_CURRENCY_CONFIG,
  useSystemConfigStore,
} from '@/stores/system-config-store'

import { RechargeFormCard } from '../components/recharge-form-card'

const i18n = createInstance()

function renderCard(
  overrides: Partial<Parameters<typeof RechargeFormCard>[0]> = {}
) {
  return render(
    <I18nextProvider i18n={i18n}>
      <RechargeFormCard
        topupInfo={{
          enable_online_topup: true,
          enable_stripe_topup: false,
          pay_methods: [],
          min_topup: 1,
          stripe_min_topup: 1,
          amount_options: [1, 10],
          discount: {},
        }}
        presetAmounts={[{ value: 1 }, { value: 10 }]}
        selectedPreset={null}
        topupAmount={1}
        paymentAmount={7}
        priceRatio={7}
        usdExchangeRate={7}
        calculating={false}
        paymentLoading={null}
        redemptionCode=''
        redeeming={false}
        onSelectPreset={vi.fn()}
        onTopupAmountChange={vi.fn()}
        onPaymentMethodSelect={vi.fn()}
        onRedemptionCodeChange={vi.fn()}
        onRedeem={vi.fn()}
        {...overrides}
      />
    </I18nextProvider>
  )
}

function setDisplayCurrency(
  quotaDisplayType: 'USD' | 'CNY',
  usdExchangeRate: number
) {
  useSystemConfigStore.getState().setConfig({
    currency: {
      ...DEFAULT_CURRENCY_CONFIG,
      quotaDisplayType,
      usdExchangeRate,
    },
  })
}

beforeEach(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'zh',
    fallbackLng: false,
    nsSeparator: false,
    resources: { en, zh },
    interpolation: { escapeValue: false },
  })
  setDisplayCurrency('CNY', 7)
})

afterEach(() => {
  setDisplayCurrency('USD', 1)
})

it('shows credits in the site display currency when CNY is chosen', () => {
  renderCard()

  // 预设卡片与自定义金额面板的「到账」都显示人民币，而不是美元
  expect(screen.getAllByText('到账 ¥7')).toHaveLength(2)
  expect(screen.queryByText(/到账 \$1/)).toBeNull()
})

it('prefills the custom amount input with the display-currency equivalent', () => {
  renderCard()

  const input = screen.getByLabelText('自定义金额') as HTMLInputElement
  expect(input.value).toBe('7')
  expect(screen.getByText('¥')).toBeVisible()
  expect(screen.getByPlaceholderText('最低 ¥7')).toBeVisible()
})

it('converts a CNY custom amount back to integer USD credits', () => {
  const onTopupAmountChange = vi.fn()
  renderCard({ onTopupAmountChange })

  const input = screen.getByLabelText('自定义金额') as HTMLInputElement
  fireEvent.change(input, { target: { value: '70' } })

  // 70 元人民币按 1:7 折算为 10 USD 额度
  expect(onTopupAmountChange).toHaveBeenLastCalledWith(10)
})

it('keeps the dollar input when the site displays USD', () => {
  setDisplayCurrency('USD', 1)
  renderCard({
    topupAmount: 1,
    paymentAmount: 7,
    priceRatio: 7,
    usdExchangeRate: 1,
  })

  const input = screen.getByLabelText('自定义金额') as HTMLInputElement
  expect(input.value).toBe('1')
  expect(screen.getAllByText('到账 $1')).toHaveLength(2)
  expect(screen.getByPlaceholderText('最低 $1')).toBeVisible()
})
