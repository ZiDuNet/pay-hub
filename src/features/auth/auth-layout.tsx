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
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { Skeleton } from '@/components/ui/skeleton'
import { useSystemConfig } from '@/hooks/use-system-config'

type AuthLayoutProps = {
  children: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  const { t } = useTranslation()
  const { systemName, logo, loading } = useSystemConfig()

  return (
    <div className='auth-glass'>
      {/* A blurred colour source behind the card. Without something luminous
          underneath, a translucent panel over a near-black page reads as flat
          grey instead of glass. */}
      <div
        aria-hidden='true'
        className='pointer-events-none absolute top-1/2 left-1/2 -z-10 h-[460px] w-[460px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(20,224,184,0.26),rgba(0,150,255,0.14)_45%,transparent_72%)] blur-[95px] sm:h-[560px] sm:w-[560px]'
      />
      {/* Secondary violet lobe on the lower right keeps the field from
          reading as a single flat gradient. */}
      <div
        aria-hidden='true'
        className='pointer-events-none absolute top-[64%] left-[62%] -z-10 hidden h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(124,92,255,0.16),transparent_70%)] blur-[110px] sm:block'
      />

      <Link
        to='/'
        className='absolute top-5 left-5 z-10 flex items-center gap-2.5 transition-opacity hover:opacity-80 sm:top-8 sm:left-8'
      >
        <div className='relative h-9 w-9'>
          {loading ? (
            <Skeleton className='absolute inset-0 rounded-full' />
          ) : (
            <img
              src={logo}
              alt={t('Logo')}
              className='h-9 w-9 rounded-full object-cover'
            />
          )}
        </div>
        {loading ? (
          <Skeleton className='h-6 w-24' />
        ) : (
          <h1 className='text-xl font-medium tracking-tight'>{systemName}</h1>
        )}
      </Link>

      <div className='flex min-h-svh items-center justify-center px-4 py-24 sm:py-16'>
        <div
          data-slot='auth-card'
          className='flex max-h-[calc(100svh-4rem)] w-full max-w-[440px] flex-col justify-center space-y-2 overflow-y-auto overscroll-contain p-7 sm:max-h-[calc(100svh-6rem)] sm:p-9'
        >
          {children}
        </div>
      </div>
    </div>
  )
}
