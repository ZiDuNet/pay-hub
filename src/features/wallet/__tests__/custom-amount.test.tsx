import { fireEvent, render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { useState } from 'react'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { beforeEach, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'
import zh from '@/i18n/locales/zh.json'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { RechargeFormCard } from '../components/recharge-form-card'
import { getMinTopupAmount } from '../lib/payment'
import type { TopupInfo } from '../types'

const i18n = createInstance()

beforeEach(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'zh',
    fallbackLng: false,
    nsSeparator: false,
    resources: { en, zh },
    interpolation: { escapeValue: false },
  })
  // 线上口径：CNY 展示，1 USD = 7 CNY
  useSystemConfigStore.getState().setConfig({
    currency: {
      displayInCurrency: true,
      quotaDisplayType: 'CNY',
      quotaPerUnit: 500000,
      usdExchangeRate: 7,
      customCurrencySymbol: '¤',
      customCurrencyExchangeRate: 1,
    },
  })
})

function baseTopupInfo(overrides: Partial<TopupInfo> = {}): TopupInfo {
  return {
    enable_online_topup: true,
    enable_stripe_topup: false,
    pay_methods: [],
    min_topup: 1,
    stripe_min_topup: 1,
    amount_options: [],
    discount: {},
    ...overrides,
  } as TopupInfo
}

/** 受控包装：把 onTopupAmountChange 真正回灌给组件，模拟真实页面。 */
function ControlledCard(props: { topupInfo: TopupInfo }) {
  const [topupAmount, setTopupAmount] = useState(0)

  return (
    <I18nextProvider i18n={i18n}>
      <RechargeFormCard
        topupInfo={props.topupInfo}
        presetAmounts={[]}
        selectedPreset={null}
        topupAmount={topupAmount}
        paymentAmount={0}
        priceRatio={7}
        usdExchangeRate={7}
        calculating={false}
        paymentLoading={null}
        redemptionCode=''
        redeeming={false}
        onSelectPreset={vi.fn()}
        onTopupAmountChange={setTopupAmount}
        onPaymentMethodSelect={vi.fn()}
        onRedemptionCodeChange={vi.fn()}
        onRedeem={vi.fn()}
      />
    </I18nextProvider>
  )
}

it('falls back to a usable minimum when the backend returns min_topup 0', () => {
  // 后台填 0.1 会被后端 int 解析成 0，最小值不能因此变成 0。
  expect(getMinTopupAmount(baseTopupInfo({ min_topup: 0 }))).toBe(1)
  expect(getMinTopupAmount(baseTopupInfo({ min_topup: 0.5 }))).toBe(0.5)
})

it('keeps the typed custom amount instead of rewriting it on blur', () => {
  render(<ControlledCard topupInfo={baseTopupInfo()} />)

  const input = screen.getByLabelText('自定义金额') as HTMLInputElement
  fireEvent.change(input, { target: { value: '100' } })
  fireEvent.blur(input)

  // 失焦后输入框不得被后端折算值覆盖（以前会从 100 变成 98）。
  expect(input.value).toBe('100')
})

it('shows payment method minimum in the display currency instead of raw USD', () => {
  render(
    <ControlledCard
      topupInfo={baseTopupInfo({
        pay_methods: [
          { name: '支付宝', type: 'alipay', min_topup: 5, icon: 'SiAlipay' },
        ],
      })}
    />
  )

  // 5 美元额度按汇率 7 展示，应是 ¥35 而不是 5。
  expect(screen.getByText(/最低.*¥35/)).toBeVisible()
})

it('follows the default rounding rule for amounts below one unit', () => {
  render(<ControlledCard topupInfo={baseTopupInfo()} />)

  const input = screen.getByLabelText('自定义金额') as HTMLInputElement
  fireEvent.change(input, { target: { value: '1' } })
  fireEvent.blur(input)

  // 规则不变：1 元不足一个单位，折算为 0，不被强行放行，也不被改写。
  expect(input.value).toBe('1')
})

it('always explains the billing unit and minimum amount', () => {
  render(<ControlledCard topupInfo={baseTopupInfo()} />)

  expect(screen.getByText(/按 ¥7\.00 的整数倍计费，最低 ¥7\.00/)).toBeVisible()
})
