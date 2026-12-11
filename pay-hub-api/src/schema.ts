import { z } from 'zod'

/**
 * Menu configuration contract shared with the SPA.
 *
 * Kept permissive on optional fields and strict on anything that ends up in a
 * link: `url` is validated per type so a misconfigured entry can never render a
 * `javascript:` href.
 */
export const MENU_EVENTS = ['session', 'logout'] as const

export const MENU_TYPES = ['route', 'link', 'iframe', 'html'] as const
export const MENU_ROLES = ['guest', 'user', 'admin'] as const

const httpUrl = z
  .string()
  .trim()
  .min(1)
  .refine(
    (value) => /^https?:\/\//i.test(value),
    'must start with http:// or https://'
  )

const routePath = z
  .string()
  .trim()
  .min(1)
  .refine((value) => value.startsWith('/'), 'must start with /')

export const menuItemSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .regex(
        /^[a-z0-9][a-z0-9_-]*$/i,
        'use letters, digits, dash or underscore'
      ),
    title: z.string().trim().min(1).max(60),
    icon: z.string().trim().max(40).optional(),
    type: z.enum(MENU_TYPES),
    url: z.string().trim().max(2048).optional(),
    /** Raw HTML document for `type: "html"` entries. Rendered via srcdoc. */
    html: z.string().max(200_000).optional(),
    openInNewTab: z.boolean().optional(),
    minRole: z.enum(MENU_ROLES).optional(),
    enabled: z.boolean().optional(),
    shareSession: z.boolean().optional(),
    /** Events pushed into the embedded page; empty means none. */
    events: z.array(z.enum(MENU_EVENTS)).max(8).optional(),
  })
  .superRefine((item, ctx) => {
    // Inline HTML carries its own document; a url would never be used.
    if (item.type === 'html') {
      if (!item.html || item.html.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['html'],
          message: 'html content is required for html entries',
        })
      }
      return
    }

    if (!item.url) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['url'],
        message: 'url is required',
      })
      return
    }

    if (item.type === 'route') {
      const result = routePath.safeParse(item.url)
      if (!result.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['url'],
          message: 'route url must start with /',
        })
      }
      return
    }

    const result = httpUrl.safeParse(item.url)
    if (!result.success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['url'],
        message: `${item.type} url must start with http:// or https://`,
      })
    }
  })

export const menuGroupSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9_-]*$/i, 'use letters, digits, dash or underscore'),
  title: z.string().trim().min(1).max(40),
  order: z.number().int().min(0).max(9999).optional(),
  menus: z.array(menuItemSchema).max(50),
})

export const sessionSharingSchema = z.object({
  enabled: z.boolean().optional(),
  origins: z
    .array(
      z
        .string()
        .trim()
        .refine(
          // 只接受精确来源。通配符（如 https://*.example.com）不予支持：
          // 运行时按字符串精确比对，存进去也永远匹配不上，不如直接拒绝。
          (value) => /^https?:\/\/[^/*\s]+$/i.test(value),
          'origin must look like https://host[:port]; wildcards are not supported'
        )
    )
    .max(20)
    .optional(),
})

export const menusConfigSchema = z.object({
  version: z.number().int().min(1).max(999).optional(),
  sessionSharing: sessionSharingSchema.optional(),
  groups: z.array(menuGroupSchema).max(20),
})

export type MenuItem = z.infer<typeof menuItemSchema>
export type MenuGroup = z.infer<typeof menuGroupSchema>
export type MenusConfig = z.infer<typeof menusConfigSchema>

/**
 * Reject duplicate ids, which would produce duplicate React keys and make the
 * iframe route ambiguous. Zod cannot express cross-item uniqueness.
 */
export function findDuplicateIds(config: MenusConfig): string[] {
  const seen = new Set<string>()
  const duplicates = new Set<string>()

  const claim = (id: string) => {
    if (seen.has(id)) duplicates.add(id)
    else seen.add(id)
  }

  for (const group of config.groups) {
    claim(`group:${group.id}`)
    for (const menu of group.menus) {
      claim(`menu:${menu.id}`)
    }
  }

  return [...duplicates]
}
