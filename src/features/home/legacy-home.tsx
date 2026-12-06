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
import { useEffect } from 'react'

import { HomeMarkup } from './legacy/HomeMarkup'
import './legacy/legacy.css'

const SCRIPTS = [
  '/legacy/site/assets/logos-data.js',
  '/legacy/site/app.js',
  '/legacy/inline.js',
]

function loadScript(src: string) {
  return new Promise<void>((resolve) => {
    const el = document.createElement('script')
    el.src = src
    el.async = false
    el.onload = () => resolve()
    el.onerror = () => resolve()
    document.body.appendChild(el)
  })
}

// 整个页面生命周期只加载一次（React StrictMode 会重复执行 effect）
let bootPromise: Promise<void> | null = null
let revealBound = false

function bootLegacyHome() {
  if (!bootPromise) {
    bootPromise = (async () => {
      for (const src of SCRIPTS) {
        await loadScript(src)
      }
    })()
  }
  return bootPromise
}

/**
 * 原站的 reveal 动画依赖 IntersectionObserver。在 SPA 里滚动容器/跳转行为不同，
 * 这里补一个滚动检查，保证各屏按原过渡节奏显形。
 */
function bindReveal() {
  if (revealBound) return
  revealBound = true

  const reveal = () => {
    const vh = window.innerHeight || 0
    document
      .querySelectorAll<HTMLElement>('.reveal-block:not(.is-visible)')
      .forEach((el) => {
        if (el.getBoundingClientRect().top < vh * 0.92) {
          el.classList.add('is-visible')
        }
      })
  }

  reveal()
  window.addEventListener('scroll', reveal, { passive: true })
  window.addEventListener('resize', reveal)
  window.setTimeout(reveal, 300)
}

/**
 * LeeFun 首页（原站点原版实现）。
 *
 * - 结构：legacy/HomeMarkup.tsx（原页面 body 转换的 TSX，保留原 class/id）
 * - 样式：legacy/legacy.css（原 styles.css，@scope 隔离在 .lf-legacy 内）
 * - 动画：原 app.js / inline.js 按序加载
 *
 * 注意：原 app.js 的初始化挂在 DOMContentLoaded 上，而 SPA 挂载时该事件早已触发，
 * 所以脚本加载完成后需要手动派发一次，否则跑马灯、服务保障、日历、reveal 都不会初始化。
 */
export function LegacyHome() {
  useEffect(() => {
    let cancelled = false
    void bootLegacyHome().then(() => {
      if (cancelled) return
      document.dispatchEvent(new Event('DOMContentLoaded'))
      bindReveal()
    })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className='lf-legacy dark'>
      <HomeMarkup />
    </div>
  )
}
