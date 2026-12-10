/**
 * 分组名 → lobehub 图标 id 的匹配规则。
 *
 * 全文匹配（正则不加锚点），不区分大小写。顺序有意义：具体厂商在前，
 * `openai` 放最后，这样 `CMB-Openai`、`CMB-Gpt-Image`、`OpenAI-image2`
 * 都落到 OpenAI，而 `banana` 先命中 Gemini。
 */
export type GroupIconRule = {
  pattern: RegExp
  /** lobehub 图标 id，须存在于 @lobehub/icons */
  icon: string
}

export const GROUP_ICON_RULES: GroupIconRule[] = [
  { pattern: /banana|香蕉/i, icon: 'Gemini' },
  { pattern: /claude|anthropic/i, icon: 'Claude' },
  { pattern: /deepseek/i, icon: 'DeepSeek' },
  { pattern: /qwen|通义|千问/i, icon: 'Qwen' },
  { pattern: /grok/i, icon: 'Grok' },
  { pattern: /gemini|google|谷歌/i, icon: 'Gemini' },
  { pattern: /glm|zhipu|智谱/i, icon: 'ChatGLM' },
  { pattern: /moonshot|kimi|月之暗面/i, icon: 'Moonshot' },
  { pattern: /doubao|豆包|volc|火山/i, icon: 'Doubao' },
  { pattern: /wenxin|文心|ernie/i, icon: 'Wenxin' },
  { pattern: /hunyuan|混元|tencent|腾讯/i, icon: 'Hunyuan' },
  { pattern: /spark|星火|讯飞/i, icon: 'Spark' },
  { pattern: /minimax/i, icon: 'Minimax' },
  { pattern: /baichuan|百川/i, icon: 'Baichuan' },
  // 放最后：CMB-Openai / CMB-Gpt-Image / OpenAI-image2 都归到这里
  { pattern: /openai|gpt/i, icon: 'OpenAI' },
]
