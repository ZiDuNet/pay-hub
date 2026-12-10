import { describe, expect, it } from 'vitest'

import { GROUP_ICON_RULES } from '../group-icon-rules'

function matchIcon(name: string): string | null {
  for (const rule of GROUP_ICON_RULES) {
    if (rule.pattern.test(name)) return rule.icon
  }
  return null
}

describe('group icon rules', () => {
  it('matches vendor keywords anywhere in the name', () => {
    expect(matchIcon('CMB-Openai')).toBe('OpenAI')
    expect(matchIcon('CMB-Openai-Pro')).toBe('OpenAI')
    expect(matchIcon('Claude-低价')).toBe('Claude')
    expect(matchIcon('Grok模型')).toBe('Grok')
  })

  it('treats image variants as OpenAI', () => {
    expect(matchIcon('OpenAI-image2系列-优质')).toBe('OpenAI')
    expect(matchIcon('OpenAI-image2系列-标准')).toBe('OpenAI')
    expect(matchIcon('CMB-Gpt-Image')).toBe('OpenAI')
  })

  it('maps banana groups to Gemini before the openai rule', () => {
    expect(matchIcon('banana香蕉稳定分组')).toBe('Gemini')
  })

  it('is case insensitive', () => {
    expect(matchIcon('OPENAI-Plus')).toBe('OpenAI')
    expect(matchIcon('deepseek-V3')).toBe('DeepSeek')
  })

  it('leaves unrelated groups without an icon', () => {
    expect(matchIcon('国内模型-标准')).toBeNull()
    expect(matchIcon('国内模型-低价')).toBeNull()
    expect(matchIcon('CMB-视频模型')).toBeNull()
    expect(matchIcon('default')).toBeNull()
    expect(matchIcon('测试分组，请勿选择')).toBeNull()
  })
})
