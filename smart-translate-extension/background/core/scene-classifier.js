import { callDeepSeekFlash } from '../api/router.js'
import { loadPrompt } from '../../lib/prompt-loader.js'

export async function classifyScene(pageContent)
{
  const systemPrompt = await loadPrompt('scene-classification')

  const contentSample = prepareContentSample(pageContent)

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: `请分析以下网页内容并返回场景分类 JSON：\n\n---\n${contentSample}\n---` }
  ]

  const response = await callDeepSeekFlash({
    messages,
    temperature: 0.1,
    maxTokens: 1024,
    responseFormat: { type: 'json_object' }
  })

  const content = response.choices?.[0]?.message?.content

  if(!content)
  {
    throw new Error('DeepSeek Flash 返回空响应')
  }

  return parseSceneResponse(content, pageContent)
}

function prepareContentSample(pageContent)
{
  const parts = []

  if(pageContent.title)
  {
    parts.push(`页面标题: ${pageContent.title}`)
  }

  if(pageContent.url)
  {
    parts.push(`URL: ${pageContent.url}`)
  }

  if(pageContent.metaDescription)
  {
    parts.push(`页面描述: ${pageContent.metaDescription}`)
  }

  if(pageContent.headings && pageContent.headings.length > 0)
  {
    parts.push('页面标题结构:')
    pageContent.headings.slice(0, 10).forEach(h =>
    {
      parts.push(`${'#'.repeat(h.level)} ${h.text}`)
    })
  }

  if(pageContent.stats)
  {
    parts.push(`统计: 代码块${pageContent.stats.codeBlockCount}个, 表格${pageContent.stats.tableCount}个, 链接${pageContent.stats.linkCount}个, 包含视频=${pageContent.stats.hasVideos}`)
  }

  if(pageContent.text)
  {
    const sampleText = pageContent.text.substring(0, 2000)
    parts.push(`页面文本摘录:\n${sampleText}`)
  }

  return parts.join('\n')
}

function parseSceneResponse(content, pageContent)
{
  try
  {
    const sceneData = JSON.parse(content)

    const validated = {
      scene: validateScene(sceneData.scene),
      confidence: Math.min(1, Math.max(0, sceneData.confidence || 0.5)),
      attributes: {
        language_pair: sceneData.attributes?.language_pair || 'auto',
        formality: sceneData.attributes?.formality || 'neutral',
        domain: sceneData.attributes?.domain || 'general',
        has_code: sceneData.attributes?.has_code ?? (pageContent.stats?.codeBlockCount > 0),
        has_table: sceneData.attributes?.has_table ?? (pageContent.stats?.tableCount > 0),
        urgency: sceneData.attributes?.urgency || 'normal'
      },
      translation_strategy: sceneData.translation_strategy || {
        preserve_code_blocks: pageContent.stats?.codeBlockCount > 0,
        preserve_formatting: true,
        terminology_style: 'consistent',
        tone: 'professional'
      }
    }

    return validated
  }
  catch(e)
  {
    console.warn('Failed to parse scene classification response:', e)
    return getDefaultScene(pageContent)
  }
}

function validateScene(scene)
{
  const validScenes = [
    'NEWS', 'TECH_DOC', 'ECOMMERCE', 'SOCIAL',
    'ACADEMIC', 'FORUM', 'VIDEO', 'GENERAL'
  ]
  if(validScenes.includes(scene))
  {
    return scene
  }
  return 'GENERAL'
}

function getDefaultScene(pageContent)
{
  const stats = pageContent.stats || {}
  let scene = 'GENERAL'

  if(stats.codeBlockCount > 10)
  {
    scene = 'TECH_DOC'
  }
  else if(stats.hasVideos)
  {
    scene = 'VIDEO'
  }

  return {
    scene,
    confidence: 0.3,
    attributes: {
      language_pair: 'auto',
      formality: 'neutral',
      domain: 'general',
      has_code: stats.codeBlockCount > 0,
      has_table: stats.tableCount > 0,
      urgency: 'normal'
    },
    translation_strategy: {
      preserve_code_blocks: stats.codeBlockCount > 0,
      preserve_formatting: true,
      terminology_style: 'consistent',
      tone: 'professional'
    }
  }
}
