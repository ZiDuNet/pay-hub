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
import { ReceiptText } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PublicLayout } from '@/components/layout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

/**
 * 企业开票：沿用站点首页的开票说明，放在前端内作为一个独立页面。
 * 二维码等静态资源随前端产物一起发布（public/ 下的文件会复制到 dist 根目录）。
 */
export function Invoice() {
  const { t } = useTranslation()

  const steps = [
    t(
      'Scan the QR code to add our invoicing specialist and note "Invoice + order number".'
    ),
    t('Send your order number and invoice title (personal or company).'),
    t(
      'For company special invoices, also provide the tax ID, bank and account number, registered address and phone.'
    ),
    t(
      'We support VAT ordinary and special invoices; e-invoices are sent to the email you provide.'
    ),
    t(
      'Invoices are issued within 1–3 business days, based on the amount actually received.'
    ),
  ]

  return (
    <PublicLayout>
      <div className='mx-auto max-w-4xl space-y-6 py-4'>
        <header className='space-y-2'>
          <div className='text-primary flex items-center gap-2'>
            <ReceiptText className='h-5 w-5' />
            <span className='text-sm font-medium'>
              {t('Enterprise Invoicing')}
            </span>
          </div>
          <h1 className='text-2xl font-bold tracking-tight md:text-3xl'>
            {t('Enterprise Invoicing')}
          </h1>
          <p className='text-muted-foreground'>
            {t('Scan the WeChat QR code to submit your invoicing details.')}
          </p>
        </header>

        <div className='grid gap-6 md:grid-cols-[280px_1fr]'>
          <div className='bg-card flex flex-col items-center gap-4 rounded-xl border p-6 text-center'>
            <h2 className='text-base font-semibold whitespace-nowrap'>
              {t('Invoicing QR code')}
            </h2>
            <img
              src='/invoice-qr.png'
              alt={t('Scan to add our invoicing specialist')}
              width={172}
              height={172}
              loading='lazy'
              className='rounded-lg border'
            />
            <p className='text-muted-foreground text-sm'>
              {t('WeChat scan · add the invoicing specialist')}
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className='text-base'>
                {t('How to request an invoice')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ol className='space-y-3'>
                {steps.map((step, index) => (
                  <li key={index} className='flex gap-3 text-sm'>
                    <span className='bg-primary/10 text-primary flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold'>
                      {index + 1}
                    </span>
                    <span className='text-muted-foreground leading-6'>
                      {step}
                    </span>
                  </li>
                ))}
              </ol>
              <p className='text-muted-foreground mt-4 text-sm'>
                {t(
                  'For contracts, corporate transfers, or paper invoices, mention it when you contact us.'
                )}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </PublicLayout>
  )
}
