/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import {
  Check,
  ExternalLink,
  Gift,
  Loader2,
  Receipt,
  WalletCards,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { IconBadge } from '@/components/ui/icon-badge'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { TitledCard } from '@/components/ui/titled-card'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  formatCurrencyFromUSD,
  formatPaymentAmount,
  formatUsdAmount,
} from '@/lib/currency'
import { cn } from '@/lib/utils'
import {
  useSystemConfigStore,
  type CurrencyConfig,
} from '@/stores/system-config-store'

import {
  getDiscountLabel,
  getPaymentIcon,
  getMinTopupAmount,
  calculatePresetPricing,
} from '../lib'
import type {
  PaymentMethod,
  PresetAmount,
  TopupInfo,
  CreemProduct,
  WaffoPayMethod,
} from '../types'
import { CreemProductsSection } from './creem-products-section'

interface RechargeFormCardProps {
  topupInfo: TopupInfo | null
  presetAmounts: PresetAmount[]
  selectedPreset: number | null
  onSelectPreset: (preset: PresetAmount) => void
  topupAmount: number
  onTopupAmountChange: (amount: number) => void
  paymentAmount: number
  calculating: boolean
  onPaymentMethodSelect: (method: PaymentMethod) => void
  paymentLoading: string | null
  /** 当前选中的支付方式类型，用于高亮已选项 */
  selectedPaymentType?: string
  redemptionCode: string
  onRedemptionCodeChange: (code: string) => void
  onRedeem: () => void
  redeeming: boolean
  topupLink?: string
  loading?: boolean
  priceRatio?: number
  usdExchangeRate?: number
  onOpenBilling?: () => void
  creemProducts?: CreemProduct[]
  enableCreemTopup?: boolean
  onCreemProductSelect?: (product: CreemProduct) => void
  enableWaffoTopup?: boolean
  waffoPayMethods?: WaffoPayMethod[]
  waffoMinTopup?: number
  onWaffoMethodSelect?: (method: WaffoPayMethod, index: number) => void
  enableWaffoPancakeTopup?: boolean
}

/**
 * 把输入框里的展示货币金额换回系统内部的 USD 额度。
 *
 * 后端 `/api/user/amount` 和 `/api/user/pay` 的 `amount` 固定是整数 USD，
 * 人民币展示时要按汇率折回去。接口只接受整数，所以按就近取整换算，
 * 实际支付金额以「待支付金额」为准；输入框本身不再被改写。
 */
function displayAmountToUsd(text: string, rate: number): number {
  if (text.trim() === '') return 0
  const value = Number(text)
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.round(value / (rate > 0 ? rate : 1))
}

/** 把内部 USD 额度写成输入框里的展示货币数值。 */
function usdToDisplayAmount(usd: number, rate: number): string {
  if (!Number.isFinite(usd) || usd <= 0) return '0'
  return String(Number((usd * (rate > 0 ? rate : 1)).toFixed(2)))
}

/** 输入框 / 「到账」金额采用的展示货币符号、代码与 USD 折算率。 */
function resolveDisplayCurrency(currency: CurrencyConfig): {
  symbol: string
  code: string
  rate: number
  tokens: boolean
} {
  switch (currency.quotaDisplayType) {
    case 'CNY':
      return {
        symbol: '¥',
        code: 'CNY',
        rate: currency.usdExchangeRate,
        tokens: false,
      }
    case 'CUSTOM':
      return {
        symbol: currency.customCurrencySymbol,
        code: currency.customCurrencySymbol,
        rate: currency.customCurrencyExchangeRate,
        tokens: false,
      }
    case 'TOKENS':
      return { symbol: '$', code: 'USD', rate: 1, tokens: true }
    case 'USD':
    default:
      return { symbol: '$', code: 'USD', rate: 1, tokens: false }
  }
}

/** 步骤小标题：蓝色序号 + 标题 + 可选提示。 */
function StepHeading(props: { step: number; title: string; hint?: string }) {
  return (
    <div className='flex min-w-0 items-center gap-2'>
      <span className='bg-primary text-primary-foreground flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold'>
        {props.step}
      </span>
      <span className='shrink-0 text-sm font-semibold'>{props.title}</span>
      {props.hint ? (
        <span className='text-muted-foreground hidden truncate text-xs sm:block'>
          {props.hint}
        </span>
      ) : null}
    </div>
  )
}

/** 支付方式卡片右侧的选中圆点（纯装饰，可访问名称仍来自按钮文本）。 */
function PaymentCheck(props: { selected: boolean }) {
  return (
    <span
      aria-hidden='true'
      className={cn(
        'flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors',
        props.selected
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-input'
      )}
    >
      {props.selected ? <Check className='size-2.5' strokeWidth={3} /> : null}
    </span>
  )
}

export function RechargeFormCard(props: RechargeFormCardProps) {
  const { t } = useTranslation()
  // 输入框和「到账」跟随全站展示货币；USD/TOKENS 时分别回落为 $ 和原始美元。
  const currencyConfig = useSystemConfigStore((state) => state.config.currency)
  const display = resolveDisplayCurrency(currencyConfig)
  const displayRate = display.rate
  const displaySymbol = display.symbol
  const formatCredits = (usd: number) =>
    display.tokens ? formatUsdAmount(usd) : formatCurrencyFromUSD(usd)

  const [localAmount, setLocalAmount] = useState(() =>
    usdToDisplayAmount(props.topupAmount, displayRate)
  )

  useEffect(() => {
    // Empty string must survive, otherwise the field can never be cleared.
    // 用户正在输入且换算后与当前额度一致时不要覆写，避免打断输入。
    setLocalAmount((prev) => {
      if (prev === '' && props.topupAmount === 0) return prev
      if (
        prev.trim() !== '' &&
        displayAmountToUsd(prev, displayRate) === props.topupAmount
      ) {
        return prev
      }
      return usdToDisplayAmount(props.topupAmount, displayRate)
    })
  }, [props.topupAmount, displayRate])

  const handleAmountChange = (value: string) => {
    setLocalAmount(value)
    props.onTopupAmountChange(displayAmountToUsd(value, displayRate))
  }

  // 接口以整数额度计价。这里如实告知计费单位、最小金额，
  // 以及当前输入被就近折算后的实付金额，避免用户以为数字被偷偷改掉。
  const roundingNotice = (() => {
    const typed = Number(localAmount)
    if (!Number.isFinite(typed) || typed <= 0 || props.calculating) return null
    if (!(props.paymentAmount > 0)) return null
    if (Math.abs(typed - props.paymentAmount) < 0.01) return null
    return formatPaymentAmount(props.paymentAmount)
  })()

  const hasConfigurableTopup =
    props.topupInfo?.enable_online_topup ||
    props.topupInfo?.enable_stripe_topup ||
    props.enableWaffoTopup ||
    props.enableWaffoPancakeTopup
  const hasAnyTopup = hasConfigurableTopup || props.enableCreemTopup

  const hasStandardPaymentMethods =
    Array.isArray(props.topupInfo?.pay_methods) &&
    props.topupInfo.pay_methods.length > 0
  const hasWaffoPaymentMethods =
    Array.isArray(props.waffoPayMethods) && props.waffoPayMethods.length > 0
  const minTopup = getMinTopupAmount(props.topupInfo)
  const redemptionEnabled = props.topupInfo?.enable_redemption !== false

  if (props.loading) {
    return (
      <Card data-card-hover='false' className='gap-0 overflow-hidden py-0'>
        <CardHeader className='border-b p-3 !pb-3 sm:p-5 sm:!pb-5'>
          <Skeleton className='h-6 w-32' />
          <Skeleton className='mt-2 h-4 w-48' />
        </CardHeader>
        <CardContent className='space-y-4 p-3 sm:space-y-6 sm:p-5'>
          <div className='space-y-4 sm:space-y-6'>
            <div className='space-y-3'>
              <Skeleton className='h-3 w-16' />
              <div className='grid grid-cols-3 gap-2 sm:grid-cols-4'>
                {Array.from({ length: 8 }, (_, index) => `preset-${index}`).map(
                  (key) => (
                    <Skeleton key={key} className='h-[58px] rounded-xl' />
                  )
                )}
              </div>
            </div>
            <div className='space-y-3'>
              <Skeleton className='h-3 w-28' />
              <Skeleton className='h-[42px] w-full' />
            </div>
            <div className='space-y-3'>
              <Skeleton className='h-3 w-32' />
              <div className='flex flex-wrap gap-3'>
                {['primary', 'secondary', 'tertiary'].map((key) => (
                  <Skeleton key={key} className='h-10 w-24 rounded-lg' />
                ))}
              </div>
            </div>
          </div>
          <div className='space-y-3 border-t pt-8'>
            <Skeleton className='h-3 w-24' />
            <div className='flex gap-2'>
              <Skeleton className='h-10 flex-1' />
              <Skeleton className='h-10 w-20' />
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <TitledCard
      title={t('Add Funds')}
      description={t('Choose an amount and payment method')}
      icon={<WalletCards className='h-4 w-4' />}
      iconTone='primary'
      disableHoverEffect
      action={
        props.onOpenBilling ? (
          <Button
            variant='outline'
            size='sm'
            onClick={props.onOpenBilling}
            className='w-full gap-2 sm:w-auto'
          >
            <Receipt className='h-4 w-4' />
            {t('Order History')}
          </Button>
        ) : null
      }
      contentClassName='space-y-5 sm:space-y-6'
    >
      {hasAnyTopup ? (
        <div className='space-y-5 sm:space-y-6'>
          {hasConfigurableTopup && (
            <>
              {props.presetAmounts.length > 0 && (
                <div className='space-y-2.5'>
                  <StepHeading
                    step={1}
                    title={t('Select recharge amount')}
                    hint={t('Quick select or enter a custom amount')}
                  />
                  <div className='grid grid-cols-3 gap-2 sm:grid-cols-4'>
                    {props.presetAmounts.map((preset) => {
                      const discount =
                        preset.discount ||
                        props.topupInfo?.discount?.[preset.value] ||
                        1.0
                      const { actualPrice, savedAmount, hasDiscount } =
                        calculatePresetPricing(
                          preset.value,
                          props.priceRatio ?? 1,
                          discount,
                          props.usdExchangeRate ?? 1
                        )
                      const selected = props.selectedPreset === preset.value
                      return (
                        <Button
                          key={preset.value}
                          variant='outline'
                          className={cn(
                            'group relative flex h-auto flex-col items-stretch justify-center gap-0.5 rounded-xl border px-3 py-2.5 text-left whitespace-normal transition-colors',
                            selected
                              ? 'border-primary bg-primary/10 hover:bg-primary/12 ring-primary/35 ring-2'
                              : 'border-border hover:border-foreground/25 hover:bg-accent/40'
                          )}
                          onClick={() => props.onSelectPreset(preset)}
                        >
                          <div className='flex w-full items-center justify-between gap-2'>
                            <span
                              className={cn(
                                'text-base font-semibold tabular-nums sm:text-lg',
                                selected && 'text-primary'
                              )}
                            >
                              {formatPaymentAmount(actualPrice)}
                            </span>
                            {hasDiscount && (
                              <span className='shrink-0 text-xs font-medium text-green-600'>
                                {getDiscountLabel(discount, t)}
                              </span>
                            )}
                          </div>
                          <div className='text-muted-foreground w-full truncate text-[11px] sm:text-xs'>
                            <span>
                              {t('Credits: {{amount}}', {
                                amount: formatCredits(preset.value),
                              })}
                            </span>
                            {hasDiscount && savedAmount > 0 ? (
                              <span className='text-green-600'>
                                {' '}
                                ·{' '}
                                {t('Save {{amount}}', {
                                  amount: formatPaymentAmount(savedAmount),
                                })}
                              </span>
                            ) : null}
                          </div>
                        </Button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className='space-y-2.5'>
                <Label
                  htmlFor='topup-amount'
                  className='text-muted-foreground text-xs font-medium tracking-wider uppercase'
                >
                  {t('Custom Amount')}
                </Label>
                <div className='grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(200px,auto)] lg:items-stretch'>
                  <InputGroup className='h-11 rounded-xl'>
                    <InputGroupAddon>
                      <InputGroupText className='pl-1 text-base font-semibold'>
                        {displaySymbol}
                      </InputGroupText>
                    </InputGroupAddon>
                    <InputGroupInput
                      id='topup-amount'
                      type='number'
                      value={localAmount}
                      onChange={(e) => handleAmountChange(e.target.value)}
                      min={minTopup * displayRate}
                      placeholder={t('Minimum {{amount}}', {
                        amount: formatCredits(minTopup),
                      })}
                      className='text-base font-medium sm:text-lg'
                    />
                    <InputGroupAddon align='inline-end'>
                      <InputGroupText className='text-[11px] font-semibold tracking-wider'>
                        {display.code}
                      </InputGroupText>
                    </InputGroupAddon>
                  </InputGroup>

                  <div className='bg-muted/40 flex flex-col justify-center gap-0.5 rounded-xl border px-3 py-2'>
                    <span className='text-muted-foreground truncate text-[11px]'>
                      {t('Credits: {{amount}}', {
                        amount: formatCredits(props.topupAmount),
                      })}
                    </span>
                    {props.calculating ? (
                      <Skeleton className='h-4 w-24' />
                    ) : (
                      <span className='text-sm font-semibold tabular-nums'>
                        {t('Amount to pay:')}{' '}
                        {formatPaymentAmount(props.paymentAmount)}
                      </span>
                    )}
                  </div>
                </div>
                <p className='text-muted-foreground text-[11px] leading-tight'>
                  {t('Charged in whole {{unit}} units, minimum {{min}}.', {
                    unit: formatPaymentAmount(displayRate),
                    min: formatPaymentAmount(minTopup * displayRate),
                  })}
                  {roundingNotice ? (
                    <>
                      {' '}
                      {t('Amount to pay after rounding: {{amount}}.', {
                        amount: roundingNotice,
                      })}
                    </>
                  ) : null}
                </p>
              </div>

              <div className='space-y-2.5'>
                <StepHeading
                  step={2}
                  title={t('Select payment method')}
                  hint={t('Channel fees are shown transparently in real time')}
                />
                {hasStandardPaymentMethods ? (
                  <div className='grid grid-cols-1 gap-2 min-[380px]:grid-cols-2'>
                    {props.topupInfo?.pay_methods?.map((method) => {
                      const methodMin = Math.max(
                        method.min_topup || 0,
                        getMinTopupAmount(props.topupInfo)
                      )
                      const disabled = methodMin > props.topupAmount
                      // 后台配的 min_topup 单位是美元额度，展示时要换成当前货币。
                      const methodMinDisplay = formatPaymentAmount(
                        methodMin * displayRate
                      )
                      const disabledReason = disabled
                        ? t('Minimum topup amount: {{amount}}', {
                            amount: methodMinDisplay,
                          })
                        : undefined
                      const disabledLabel = disabled
                        ? `${t('Minimum:')} ${methodMinDisplay}`
                        : undefined
                      const selected = props.selectedPaymentType === method.type

                      const button = (
                        <Button
                          key={method.type}
                          variant='outline'
                          onClick={() => props.onPaymentMethodSelect(method)}
                          disabled={disabled || !!props.paymentLoading}
                          title={disabledReason}
                          aria-label={
                            disabledReason
                              ? `${method.name}. ${disabledReason}`
                              : method.name
                          }
                          className={cn(
                            'min-h-12 min-w-0 justify-start gap-2 rounded-xl px-3 py-2 text-left transition-colors',
                            selected &&
                              'border-primary bg-primary/10 hover:bg-primary/12 ring-primary/35 ring-1'
                          )}
                        >
                          {props.paymentLoading === method.type ? (
                            <Loader2 className='h-4 w-4 animate-spin' />
                          ) : (
                            getPaymentIcon(
                              method.type,
                              'h-4 w-4',
                              method.icon,
                              method.name
                            )
                          )}
                          <span className='flex min-w-0 flex-1 flex-col items-start gap-0.5'>
                            <span className='max-w-full truncate'>
                              {method.name}
                            </span>
                            {disabledLabel && (
                              <span className='text-muted-foreground max-w-full truncate text-[11px] leading-4 font-normal'>
                                {disabledLabel}
                              </span>
                            )}
                          </span>
                          <PaymentCheck selected={selected} />
                        </Button>
                      )

                      return disabled ? (
                        <TooltipProvider key={method.type}>
                          <Tooltip>
                            <TooltipTrigger render={button} />
                            <TooltipContent>{disabledReason}</TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      ) : (
                        button
                      )
                    })}
                  </div>
                ) : null}
                {!hasStandardPaymentMethods && !hasWaffoPaymentMethods && (
                  <Alert>
                    <AlertDescription>
                      {t(
                        'No payment methods available. Please contact administrator.'
                      )}
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              {props.enableWaffoTopup &&
                hasWaffoPaymentMethods &&
                props.onWaffoMethodSelect && (
                  <div className='space-y-2.5'>
                    <Label className='text-muted-foreground text-xs font-medium tracking-wider uppercase'>
                      {t('Waffo Payment')}
                    </Label>
                    <div className='grid grid-cols-1 gap-2 min-[380px]:grid-cols-2'>
                      {props.waffoPayMethods?.map((method, index) => {
                        const loadingKey = `waffo-${index}`
                        const methodKey = `${method.payMethodType ?? 'unknown'}-${method.payMethodName ?? method.name}`
                        const waffoMin = props.waffoMinTopup || 0
                        const belowMin = waffoMin > props.topupAmount
                        const waffoMinDisplay = formatPaymentAmount(
                          waffoMin * displayRate
                        )
                        const disabledReason = belowMin
                          ? t('Minimum topup amount: {{amount}}', {
                              amount: waffoMinDisplay,
                            })
                          : undefined
                        const disabledLabel = belowMin
                          ? `${t('Minimum:')} ${waffoMinDisplay}`
                          : undefined

                        let methodIcon = getPaymentIcon('waffo')
                        if (props.paymentLoading === loadingKey) {
                          methodIcon = (
                            <Loader2 className='h-4 w-4 animate-spin' />
                          )
                        } else if (method.icon) {
                          methodIcon = (
                            <img
                              src={method.icon}
                              alt={method.name}
                              className='h-4 w-4 object-contain'
                            />
                          )
                        }

                        const button = (
                          <Button
                            key={methodKey}
                            variant='outline'
                            onClick={() =>
                              props.onWaffoMethodSelect?.(method, index)
                            }
                            disabled={belowMin || !!props.paymentLoading}
                            title={disabledReason}
                            aria-label={
                              disabledReason
                                ? `${method.name}. ${disabledReason}`
                                : method.name
                            }
                            className='min-h-12 min-w-0 justify-start gap-2 rounded-xl px-3 py-2 text-left'
                          >
                            {methodIcon}
                            <span className='flex min-w-0 flex-1 flex-col items-start gap-0.5'>
                              <span className='max-w-full truncate'>
                                {method.name}
                              </span>
                              {disabledLabel && (
                                <span className='text-muted-foreground max-w-full truncate text-[11px] leading-4 font-normal'>
                                  {disabledLabel}
                                </span>
                              )}
                            </span>
                          </Button>
                        )

                        return belowMin ? (
                          <TooltipProvider key={methodKey}>
                            <Tooltip>
                              <TooltipTrigger render={button} />
                              <TooltipContent>{disabledReason}</TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        ) : (
                          button
                        )
                      })}
                    </div>
                  </div>
                )}
            </>
          )}
        </div>
      ) : null}

      {!hasAnyTopup ? (
        <p className='text-muted-foreground flex items-center gap-2 text-xs'>
          <span className='bg-muted-foreground/50 size-1.5 shrink-0 rounded-full' />
          {t(
            'Online topup is not enabled. Please use redemption code or contact administrator.'
          )}
        </p>
      ) : null}

      <p className='text-muted-foreground -mt-4 mb-1 text-center text-[11px] leading-tight'>
        <a
          href='https://y1yun.net/'
          target='_blank'
          rel='noopener noreferrer'
          className='text-primary underline-offset-2 hover:underline'
        >
          Powered by 【屹芸付】 -{' '}
          {t('Secure, stable, low-fee aggregated payment technology provider')}
        </a>
      </p>

      {/* Creem Products Section */}
      {props.enableCreemTopup &&
        Array.isArray(props.creemProducts) &&
        props.creemProducts.length > 0 &&
        props.onCreemProductSelect && (
          <div className='space-y-2.5 border-t pt-4 sm:pt-5'>
            <Label className='text-muted-foreground text-xs font-medium tracking-wider uppercase'>
              {t('Creem Payment')}
            </Label>
            <CreemProductsSection
              products={props.creemProducts}
              onProductSelect={props.onCreemProductSelect}
            />
          </div>
        )}

      {/* Redemption Code Section */}
      {redemptionEnabled ? (
        <div className='space-y-2.5 border-t pt-4 sm:pt-5'>
          <div className='flex items-center gap-2'>
            <IconBadge tone='warning' size='xs'>
              <Gift />
            </IconBadge>
            <Label
              htmlFor='redemption-code'
              className='text-muted-foreground text-xs font-medium tracking-wider uppercase'
            >
              {t('Have a Code?')}
            </Label>
          </div>
          <div className='grid grid-cols-[minmax(0,1fr)_auto] gap-2'>
            <Input
              id='redemption-code'
              value={props.redemptionCode}
              onChange={(e) => props.onRedemptionCodeChange(e.target.value)}
              placeholder={t('Enter your redemption code')}
              className='h-10 min-w-0 rounded-xl'
            />
            <Button
              onClick={props.onRedeem}
              disabled={props.redeeming}
              variant='outline'
              className='h-10 rounded-xl px-4'
            >
              {props.redeeming && (
                <Loader2 className='mr-2 h-4 w-4 animate-spin' />
              )}
              {t('Redeem')}
            </Button>
          </div>
          {props.topupLink && (
            <p className='text-muted-foreground text-xs'>
              {t('Need a redemption code?')}{' '}
              <a
                href={props.topupLink}
                target='_blank'
                rel='noopener noreferrer'
                className='inline-flex items-center gap-1 underline-offset-4 hover:underline'
              >
                {t('Get one here')}
                <ExternalLink className='h-3 w-3' />
              </a>
            </p>
          )}
        </div>
      ) : (
        <Alert className='border-t'>
          <AlertDescription>
            {t(
              'Redemption codes are disabled until the administrator confirms compliance terms.'
            )}
          </AlertDescription>
        </Alert>
      )}
    </TitledCard>
  )
}
