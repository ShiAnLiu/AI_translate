import { callDeepSeekFlash } from '../api/router.js'
import { loadPrompt } from '../../lib/prompt-loader.js'

export async function analyzeIdentityAndNeeds(browsingHistory, currentPageContent)
{
  const systemPrompt = await loadPrompt('identity-inference')
  const contextInfo = buildContext(browsingHistory, currentPageContent)

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: contextInfo }
  ]

  const response = await callDeepSeekFlash({
    messages,
    temperature: 0.2,
    maxTokens: 2048,
    responseFormat: { type: 'json_object' }
  })

  const content = response.choices?.[0]?.message?.content

  if(!content)
  {
    throw new Error('DeepSeek Flash 身份推断返回空响应')
  }

  return parseIdentityResponse(content)
}

function buildContext(browsingHistory, currentPageContent)
{
  const parts = []

  if(browsingHistory.summary)
  {
    parts.push(browsingHistory.summary)
    parts.push('')
  }

  parts.push(`## 当前正在浏览的页面`)
  parts.push(`URL: ${currentPageContent.url}`)
  parts.push(`标题: ${currentPageContent.title}`)

  if(currentPageContent.metaDescription)
  {
    parts.push(`描述: ${currentPageContent.metaDescription}`)
  }

  if(currentPageContent.headings && currentPageContent.headings.length > 0)
  {
    parts.push(`页面标题结构:`)
    currentPageContent.headings.slice(0, 5).forEach(h =>
    {
      parts.push(`${'#'.repeat(h.level)} ${h.text}`)
    })
  }

  parts.push(`文本预览: ${currentPageContent.text?.substring(0, 800) || '(无文本)'}`)

  return parts.join('\n')
}

function parseIdentityResponse(content)
{
  try
  {
    const data = JSON.parse(content)

    return {
      userIdentity: data.userIdentity || 'general-reader',
      identityConfidence: Math.min(1, Math.max(0, data.identityConfidence || 0.5)),
      secondaryIdentity: data.secondaryIdentity || null,
      userRole: data.userRole || '普通浏览者',
      interests: data.interests || [],
      targetLanguage: data.targetLanguage || 'zh-CN',
      translationStyle: data.translationStyle || 'general-neutral',
      translationDepth: data.translationDepth || 'standard',
      specialRequirements: data.specialRequirements || [],
      tonePreference: data.tonePreference || 'neutral',
      summary: data.summary || '',
      personaDescription: data.personaDescription || ''
    }
  }
  catch(e)
  {
    console.warn('Failed to parse identity inference response:', e)
    return {
      userIdentity: 'general-reader',
      identityConfidence: 0.3,
      secondaryIdentity: null,
      userRole: '普通浏览者',
      interests: [],
      targetLanguage: 'zh-CN',
      translationStyle: 'general-neutral',
      translationDepth: 'standard',
      specialRequirements: [],
      tonePreference: 'neutral',
      summary: '',
      personaDescription: ''
    }
  }
}
