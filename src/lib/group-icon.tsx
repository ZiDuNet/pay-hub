import type { ReactNode } from 'react'

import { GROUP_ICON_RULES } from './group-icon-rules'
import { getLobeIcon } from './lobe-icon'

/**
 * 分组 → 品牌图标。
 *
 * 分组名由运营在 new-api 后台自由填写，没有 icon 字段，所以按关键词全文匹配
 * 常见厂商。未命中时返回 null，由调用方回退到首字母头像。
 *
 * 目前只在 API 密钥列表与密钥抽屉启用（`GroupBadge` 的 `showBrandIcon`）。
 */
export function resolveGroupIcon(
  groupName: string | null | undefined,
  size = 14
): ReactNode {
  const name = typeof groupName === 'string' ? groupName.trim() : ''
  if (!name || name === 'auto') return null

  for (const rule of GROUP_ICON_RULES) {
    if (rule.pattern.test(name)) {
      return getLobeIcon(rule.icon, size)
    }
  }

  return null
}

/** 是否命中过规则——供测试与调试使用。 */
export function hasGroupIcon(groupName: string | null | undefined): boolean {
  return resolveGroupIcon(groupName) !== null
}
