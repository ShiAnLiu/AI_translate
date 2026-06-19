import { classifyScene } from './core/scene-classifier.js'
import { translateText, translateBatch } from './core/translation-engine.js'
import { analyzeIdentityAndNeeds } from './core/intent-analyzer.js'
import { getConfig, saveConfig, updateConfig } from './storage/config.js'
import { getCachedTranslation, setCachedTranslation, clearCache, getCacheStats } from './storage/cache.js'
import { recordPageVisit, getRecentHistory, getHistorySummary, clearHistory, getHistoryCount } from './storage/browsing-history.js'
import { isSensitiveUrl, getSensitiveCategories } from './storage/privacy-shield.js'
import { testConnection } from './api/router.js'

let translateInProgress = false

const ACTION_HANDLERS = {
  TRANSLATE_PAGE: handleTranslatePage,
  TRANSLATE_SELECTION: handleTranslateSelection,
  EXTRACT_CONTENT: handleExtractContent,
  GET_SCENE: handleGetScene,
  CLASSIFY_AND_TRANSLATE: handleClassifyAndTranslate,
  SAVE_CONFIG: handleSaveConfig,
  GET_CONFIG: handleGetConfig,
  GET_USAGE: handleGetUsage,
  GET_CACHE_STATS: handleGetCacheStats,
  CLEAR_CACHE: handleClearCache,
  GET_HISTORY_COUNT: handleGetHistoryCount,
  CLEAR_HISTORY: handleClearHistory,
  CHECK_PRIVACY: handleCheckPrivacy,
  GET_PRIVACY_INFO: handleGetPrivacyInfo,
  GET_BLOCKED_COUNT: handleGetBlockedCount,
  TEST_CONNECTION: handleTestConnection,
  TOGGLE_PRIVACY: handleTogglePrivacy
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) =>
{
  const handler = ACTION_HANDLERS[message.action]

  if(handler)
  {
    handler(message, sender).then(result =>
    {
      sendResponse({ success: true, data: result })
    }).catch(error =>
    {
      console.error('Background action failed:', message.action, error)
      sendResponse({ success: false, error: error.message })
    })
    return true
  }

  sendResponse({ success: false, error: `Unknown action: ${message.action}` })
  return false
})

chrome.commands.onCommand.addListener(async (command) =>
{
  if(command === 'translate-page')
  {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if(tab && tab.id)
    {
      triggerF1Translate(tab)
    }
  }

  if(command === 'toggle-privacy')
  {
    togglePrivacyMode()
  }
})

async function triggerF1Translate(tab)
{
  if(translateInProgress)
  {
    console.log('翻译正在进行中，忽略重复触发')
    return
  }

  translateInProgress = true

  try
  {
    const result = await handleTranslatePage({ tabId: tab.id }, { tab })

    await chrome.tabs.sendMessage(tab.id, {
      action: 'SHOW_TRANSLATION',
      data: {
        translation: result.translation,
        original: result.original,
        sceneData: result.sceneData,
        identityData: result.identityData,
        fromCache: result.fromCache
      }
    })
  }
  catch(error)
  {
    console.error('F1 翻译失败:', error)
    try
    {
      await chrome.tabs.sendMessage(tab.id, {
        action: 'SHOW_ERROR',
        data: { error: error.message }
      })
    }
    catch(e)
    {
    }
  }
  finally
  {
    translateInProgress = false
  }
}

async function handleTogglePrivacy()
{
  await togglePrivacyMode()
  const config = await getConfig()
  return { enabled: config.privacy?.enabled !== false }
}

async function togglePrivacyMode()
{
  const config = await getConfig()
  const currentEnabled = config.privacy?.enabled !== false
  const newEnabled = !currentEnabled

  const newConfig = await getConfig()
  if(!newConfig.privacy)
  {
    newConfig.privacy = {}
  }
  newConfig.privacy.enabled = newEnabled
  await saveConfig(newConfig)

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if(tab && tab.id)
  {
    try
    {
      await chrome.tabs.sendMessage(tab.id, {
        action: 'PRIVACY_TOGGLED',
        data: { enabled: newEnabled }
      }).catch(() => {})
    }
    catch(e) {}
  }

  console.log(`🔒 隐私模式已${newEnabled ? '开启' : '关闭'}`)
}

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) =>
{
  if(changeInfo.status !== 'complete')
  {
    return
  }

  if(!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://'))
  {
    return
  }

  const config = await getConfig()
  if(config.preferences.autoRecordHistory === false)
  {
    return
  }

  if(config.privacy?.enabled !== false)
  {
    const privacy = config.privacy || {}
    const customPatterns = privacy.customPatterns || []
    const result = isSensitiveUrl(tab.url, customPatterns)

    if(result.sensitive)
    {
      console.log(`🔒 隐私保护: 已跳过敏感站点 — ${result.reason}`)

      if(privacy.blockedCount !== undefined)
      {
        const newConfig = await getConfig()
        newConfig.privacy.blockedCount = (newConfig.privacy.blockedCount || 0) + 1
        await saveConfig(newConfig)
      }

      try
      {
        await chrome.tabs.sendMessage(tabId, {
          action: 'PRIVACY_BLOCKED',
          data: { reason: result.reason }
        }).catch(() => {})
      }
      catch(e) {}

      return
    }
  }

  try
  {
    const injectedResult = await chrome.scripting.executeScript({
      target: { tabId },
      func: () =>
      {
        const extractor = window.__smartTranslateExtractor
        if(extractor)
        {
          const content = extractor.extractPageContent()
          return {
            url: window.location.href,
            title: document.title,
            text: content.text?.substring(0, 1000) || '',
            textLength: content.textLength || 0
          }
        }
        return {
          url: window.location.href,
          title: document.title,
          text: '',
          textLength: 0
        }
      }
    })

    const pageInfo = injectedResult[0]?.result
    if(pageInfo)
    {
      await recordPageVisit(pageInfo)
      console.log(`📄 已记录浏览: ${pageInfo.title}`)
    }
  }
  catch(e)
  {
  }
})

chrome.runtime.onInstalled.addListener(async () =>
{
  console.log('智能场景翻译插件已安装 v2.0.0')
  await getConfig()
})

async function handleTranslatePage(message, sender)
{
  const tabId = message.tabId || sender.tab?.id
  if(!tabId)
  {
    throw new Error('No tab ID provided')
  }

  const injectedResult = await chrome.scripting.executeScript({
    target: { tabId },
    func: () =>
    {
      const TEXT_ELEMENTS = new Set([
        'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
        'LI', 'TD', 'TH', 'SPAN', 'DIV', 'A',
        'LABEL', 'BUTTON', 'FIGCAPTION', 'BLOCKQUOTE',
        'PRE', 'CODE', 'DT', 'DD', 'LEGEND', 'SUMMARY'
      ])
      const EXCLUDE_ELEMENTS = new Set([
        'SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'MATH',
        'IFRAME', 'OBJECT', 'EMBED', 'CANVAS', 'TEMPLATE'
      ])
      function shouldExclude(element)
      {
        if(!element || !element.tagName) return false
        if(EXCLUDE_ELEMENTS.has(element.tagName)) return true
        try
        {
          return element.matches && element.matches(
            'nav, footer, header, aside, [role="navigation"], [role="banner"], [role="contentinfo"]'
          )
        }
        catch(e) { return false }
      }
      function getVisibleText(element)
      {
        if(!element || shouldExclude(element)) return ''
        if(element.nodeType === Node.TEXT_NODE)
        {
          const text = element.textContent.trim()
          return text.length > 0 ? text : ''
        }
        const style = window.getComputedStyle(element)
        if(style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return ''
        let result = ''
        const directText = []
        for(const node of element.childNodes)
        {
          if(node.nodeType === Node.TEXT_NODE)
          {
            const t = node.textContent.trim()
            if(t.length > 0) directText.push(t)
          }
        }
        const ownText = directText.join(' ').trim()
        for(const node of element.childNodes)
        {
          if(node.nodeType === Node.ELEMENT_NODE)
          {
            result += getVisibleText(node)
          }
        }
        if(!result.trim() && ownText && TEXT_ELEMENTS.has(element.tagName)) result = ownText
        return result
      }
      function extractMainContent()
      {
        const mainSelectors = [
          'main', '[role="main"]', 'article',
          '.post-content', '.article-content', '.entry-content',
          '.content', '#content', '.main-content',
          '.documentation', '.doc-content', '.markdown-body',
          '.product', '.item', '#productDescription',
          '.thread', '.conversation', '.discussion'
        ]
        for(const selector of mainSelectors)
        {
          const element = document.querySelector(selector)
          if(element)
          {
            const text = getVisibleText(element)
            if(text.length > 200) return text
          }
        }
        if(document.body) return getVisibleText(document.body)
        return ''
      }
      const title = document.title || ''
      const metaDescription = document.querySelector('meta[name="description"]')?.content || ''
      const mainText = extractMainContent()
      const truncatedText = mainText.length > 5000 ? mainText.substring(0, 5000) + '...(已截断)' : mainText
      const headings = []
      document.querySelectorAll('h1, h2, h3').forEach(h =>
      {
        const text = h.textContent.trim()
        if(text.length > 0 && text.length < 200)
        {
          headings.push({ level: parseInt(h.tagName[1]), text: text.substring(0, 150) })
        }
      })
      const codeBlockCount = document.querySelectorAll('pre, code').length
      const tableCount = document.querySelectorAll('table').length
      const linkCount = document.querySelectorAll('a[href]').length
      const hasVideos = document.querySelectorAll('video, iframe[src*="youtube"], iframe[src*="bilibili"]').length > 0
      return {
        title, url: window.location.href, metaDescription,
        text: truncatedText, textLength: mainText.length,
        headings: headings.slice(0, 20),
        stats: { codeBlockCount, tableCount, linkCount, hasVideos }
      }
    }
  })

  const pageContent = injectedResult[0]?.result
  if(!pageContent || !pageContent.text)
  {
    throw new Error('无法提取页面内容')
  }

  const config = await getConfig()

  let result

  if(config.preferences.enableCache)
  {
    const cached = await getCachedTranslation(pageContent.url, pageContent.text)
    if(cached)
    {
      result = {
        translation: cached.translation,
        original: pageContent.text,
        sceneData: cached.sceneData,
        fromCache: true
      }
      await chrome.tabs.sendMessage(tabId, {
        action: 'SHOW_TRANSLATION',
        data: {
          translation: cached.translation,
          original: pageContent.text,
          sceneData: cached.sceneData,
          identityData: cached.identityData || null,
          fromCache: true
        }
      }).catch(() => {})
      return result
    }
  }

  const browsingHistory = await getHistorySummary(config.preferences.historyDays || 30)

  const [identityData, sceneData] = await Promise.all([
    getCachedOrInferIdentity(browsingHistory, pageContent),
    getCachedOrClassifyScene(pageContent)
  ])

  const enhancedSceneData = mergeIdentityWithScene(sceneData, identityData)

  const translation = await translateText(pageContent.text, enhancedSceneData, {
    targetLanguage: identityData.targetLanguage || config.preferences.targetLanguage
  })

  if(config.preferences.enableCache)
  {
    await setCachedTranslation(
      pageContent.url,
      pageContent.text,
      translation,
      enhancedSceneData,
      config.preferences.cacheDays || 7
    )
  }

  result = {
    translation,
    original: pageContent.text,
    sceneData: enhancedSceneData,
    identityData,
    fromCache: false
  }

  await chrome.tabs.sendMessage(tabId, {
    action: 'SHOW_TRANSLATION',
    data: {
      translation,
      original: pageContent.text,
      sceneData: enhancedSceneData,
      identityData,
      fromCache: false
    }
  }).catch(() => {})

  return result
}

function mergeIdentityWithScene(sceneData, identityData)
{
  return {
    ...sceneData,
    identity: identityData,
    translation_strategy: {
      ...sceneData.translation_strategy,
      tone: identityData.tonePreference || sceneData.translation_strategy.tone,
      preserve_code_blocks: identityData.specialRequirements?.includes('保留代码') || sceneData.translation_strategy.preserve_code_blocks,
      terminology_style: identityData.specialRequirements?.includes('术语对照') ? 'consistent' : sceneData.translation_strategy.terminology_style
    }
  }
}

async function handleTranslateSelection(message, sender)
{
  const tabId = message.tabId || sender.tab?.id
  if(!tabId)
  {
    throw new Error('No tab ID provided')
  }

  const injectedResult = await chrome.scripting.executeScript({
    target: { tabId },
    func: () =>
    {
      const TEXT_ELEMENTS = new Set([
        'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
        'LI', 'TD', 'TH', 'SPAN', 'DIV', 'A',
        'LABEL', 'BUTTON', 'FIGCAPTION', 'BLOCKQUOTE',
        'PRE', 'PRE', 'CODE', 'DT', 'DD', 'LEGEND', 'SUMMARY'
      ])
      const EXCLUDE_ELEMENTS = new Set([
        'SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'CANVAS', 'TEMPLATE'
      ])
      function shouldExclude(element)
      {
        if(!element || !element.tagName) return false
        if(EXCLUDE_ELEMENTS.has(element.tagName)) return true
        try
        {
          return element.matches && element.matches('nav, footer, header, aside')
        }
        catch(e) { return false }
      }
      function getVisibleText(element)
      {
        if(!element || shouldExclude(element)) return ''
        if(element.nodeType === Node.TEXT_NODE)
        {
          const text = element.textContent.trim()
          return text.length > 0 ? text : ''
        }
        const style = window.getComputedStyle(element)
        if(style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return ''
        let result = ''
        const directText = []
        for(const node of element.childNodes)
        {
          if(node.nodeType === Node.TEXT_NODE)
          {
            const t = node.textContent.trim()
            if(t.length > 0) directText.push(t)
          }
        }
        const ownText = directText.join(' ').trim()
        for(const node of element.childNodes)
        {
          if(node.nodeType === Node.ELEMENT_NODE) result += getVisibleText(node)
        }
        if(!result.trim() && ownText && TEXT_ELEMENTS.has(element.tagName)) result = ownText
        return result
      }
      function extractMainContent()
      {
        const mainSelectors = ['main', '[role="main"]', 'article', '.content', '#content', '.main-content']
        for(const s of mainSelectors)
        {
          const element = document.querySelector(s)
          if(element)
          {
            const text = getVisibleText(element)
            if(text.length > 200) return text
          }
        }
        return document.body ? getVisibleText(document.body) : ''
      }
      const selection = window.getSelection()
      const hasSelection = selection && !selection.isCollapsed && selection.toString().trim().length > 0
      const selectionText = hasSelection ? selection.toString().trim() : ''
      const mainText = extractMainContent()
      const codeBlockCount = document.querySelectorAll('pre, code').length
      const tableCount = document.querySelectorAll('table').length
      const linkCount = document.querySelectorAll('a[href]').length
      const hasVideos = document.querySelectorAll('video, iframe').length > 0
      const headings = []
      document.querySelectorAll('h1, h2, h3').forEach(h => {
        const t = h.textContent.trim()
        if (t.length > 0 && t.length < 200) {
          headings.push({ level: parseInt(h.tagName[1]), text: t.substring(0, 150) })
        }
      })
      return {
        selection: selectionText ? { text: selectionText, parentTag: 'SELECTION' } : null,
        pageContent: {
          title: document.title || '',
          url: window.location.href,
          metaDescription: document.querySelector('meta[name="description"]')?.content || '',
          text: mainText.substring(0, 5000) + (mainText.length > 5000 ? '...(已截断)' : ''),
          textLength: mainText.length,
          headings: headings.slice(0, 20),
          stats: { codeBlockCount, tableCount, linkCount, hasVideos }
        }
      }
    }
  })

  const { selection, pageContent } = injectedResult[0]?.result || {}

  if(!selection || !selection.text)
  {
    throw new Error('未选中文本')
  }

  const config = await getConfig()

  if(config.preferences.enableCache)
  {
    const cached = await getCachedTranslation(
      pageContent.url + '#selection',
      selection.text
    )
    if(cached)
    {
      return {
        translation: cached.translation,
        original: selection.text,
        sceneData: cached.sceneData,
        fromCache: true
      }
    }
  }

  const [identityData, sceneData] = await Promise.all([
    getCachedOrInferIdentity(await getHistorySummary(config.preferences.historyDays || 30), pageContent),
    getCachedOrClassifyScene(pageContent)
  ])
  const enhancedSceneData = mergeIdentityWithScene(sceneData, identityData)

  const translation = await translateText(selection.text, enhancedSceneData, {
    targetLanguage: identityData.targetLanguage || config.preferences.targetLanguage
  })

  if(config.preferences.enableCache)
  {
    await setCachedTranslation(
      pageContent.url + '#selection',
      selection.text,
      translation,
      enhancedSceneData,
      config.preferences.cacheDays || 7
    )
  }

  return {
    translation,
    original: selection.text,
    sceneData: enhancedSceneData,
    fromCache: false
  }
}

async function handleExtractContent(message, sender)
{
  const tabId = message.tabId || sender.tab?.id
  if(!tabId)
  {
    throw new Error('No tab ID provided')
  }

  const injectedResult = await chrome.scripting.executeScript({
    target: { tabId },
    func: () =>
    {
      const extractor = window.__smartTranslateExtractor
      if(extractor)
      {
        return extractor.extractPageContent()
      }
      return null
    }
  })

  return injectedResult[0]?.result
}

async function handleGetScene(message, sender)
{
  const tabId = message.tabId || sender.tab?.id
  if(!tabId)
  {
    throw new Error('No tab ID provided')
  }

  const injectedResult = await chrome.scripting.executeScript({
    target: { tabId },
    func: () =>
    {
      const TEXT_ELEMENTS = new Set([
        'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
        'LI', 'TD', 'TH', 'SPAN', 'DIV', 'A', 'H1', 'H2'
      ])
      function shouldExclude(element)
      {
        if(!element || !element.tagName) return false
        try
        {
          return element.matches && element.matches('nav, footer, header, aside')
        }
        catch(e) { return false }
      }
      function getVisibleText(element)
      {
        if(!element || shouldExclude(element)) return ''
        if(element.nodeType === Node.TEXT_NODE)
        {
          const text = element.textContent.trim()
          return text.length > 0 ? text : ''
        }
        const style = window.getComputedStyle(element)
        if(style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return ''
        let result = ''
        const directText = []
        for(const node of element.childNodes)
        {
          if(node.nodeType === Node.TEXT_NODE)
          {
            const t = node.textContent.trim()
            if(t.length > 0) directText.push(t)
          }
        }
        const ownText = directText.join(' ').trim()
        for(const node of element.childNodes)
        {
          if(node.nodeType === Node.ELEMENT_NODE) result += getVisibleText(node)
        }
        if(!result.trim() && ownText && TEXT_ELEMENTS.has(element.tagName)) result = ownText
        return result
      }
      const title = document.title || ''
      const mainText = document.body ? getVisibleText(document.body) : ''
      const headings = []
      document.querySelectorAll('h1, h2, h3').forEach(h => {
        const t = h.textContent.trim()
        if (t.length > 0 && t.length < 200) {
          headings.push({ level: parseInt(h.tagName[1]), text: t.substring(0, 150) })
        }
      })
      return {
        title,
        url: window.location.href,
        metaDescription: document.querySelector('meta[name="description"]')?.content || '',
        text: mainText.substring(0, 5000),
        textLength: mainText.length,
        headings: headings.slice(0, 20),
        stats: {
          codeBlockCount: document.querySelectorAll('pre, code').length,
          tableCount: document.querySelectorAll('table').length,
          linkCount: document.querySelectorAll('a[href]').length,
          hasVideos: document.querySelectorAll('video, iframe').length > 0
        }
      }
    }
  })

  const pageContent = injectedResult[0]?.result
  if(!pageContent)
  {
    throw new Error('无法提取页面内容')
  }

  return getCachedOrClassifyScene(pageContent)
}

async function handleClassifyAndTranslate(message, sender)
{
  return handleTranslatePage(message, sender)
}

async function handleSaveConfig(message)
{
  await saveConfig(message.config)
  return { saved: true }
}

async function handleGetConfig()
{
  return getConfig()
}

async function handleGetUsage()
{
  const config = await getConfig()
  return config.usage || {}
}

async function handleGetCacheStats()
{
  return getCacheStats()
}

async function handleClearCache()
{
  await clearCache()
  return { cleared: true }
}

async function handleGetHistoryCount()
{
  const count = await getHistoryCount()
  return { count }
}

async function handleClearHistory()
{
  await clearHistory()
  return { cleared: true }
}

async function handleCheckPrivacy(message)
{
  const url = message.url
  if(!url)
  {
    return { sensitive: false, reason: null }
  }

  const config = await getConfig()
  const privacy = config.privacy || {}
  const customPatterns = privacy.customPatterns || []
  const result = isSensitiveUrl(url, customPatterns)

  return {
    sensitive: result.sensitive,
    reason: result.reason,
    blockedCount: privacy.blockedCount || 0
  }
}

async function handleGetPrivacyInfo()
{
  const config = await getConfig()
  const privacy = config.privacy || {}

  return {
    enabled: privacy.enabled !== false,
    blockedCount: privacy.blockedCount || 0,
    customPatterns: privacy.customPatterns || [],
    categories: getSensitiveCategories()
  }
}

async function handleGetBlockedCount()
{
  const config = await getConfig()
  return { blockedCount: config.privacy?.blockedCount || 0 }
}

async function handleTestConnection(message)
{
  const result = await testConnection(message.provider)
  return { connected: true, result }
}

const IDENTITY_CACHE_KEY = '__identity_cache'
const IDENTITY_CACHE_TTL_MS = 60 * 60 * 1000

async function getCachedOrInferIdentity(browsingHistory, pageContent)
{
  try
  {
    const cached = await chrome.storage.local.get(IDENTITY_CACHE_KEY)
    const entry = cached[IDENTITY_CACHE_KEY]
    if(entry && entry.timestamp && (Date.now() - entry.timestamp) < IDENTITY_CACHE_TTL_MS)
    {
      console.log('身份缓存命中，剩余有效时间:', Math.round((IDENTITY_CACHE_TTL_MS - (Date.now() - entry.timestamp)) / 1000), '秒')
      return entry.data
    }
  }
  catch(e)
  {
  }

  const result = await analyzeIdentityAndNeeds(browsingHistory, pageContent)

  try
  {
    await chrome.storage.local.set({
      [IDENTITY_CACHE_KEY]: { data: result, timestamp: Date.now() }
    })
  }
  catch(e)
  {
  }

  return result
}

const SCENE_CACHE_PREFIX = '__scene_cache_'
const SCENE_CACHE_TTL_MS = 30 * 60 * 1000

async function getCachedOrClassifyScene(pageContent)
{
  let domain = 'unknown'
  try
  {
    domain = new URL(pageContent.url).hostname
  }
  catch(e)
  {
  }

  const cacheKey = SCENE_CACHE_PREFIX + domain

  try
  {
    const cached = await chrome.storage.local.get(cacheKey)
    const entry = cached[cacheKey]
    if(entry && entry.timestamp && (Date.now() - entry.timestamp) < SCENE_CACHE_TTL_MS)
    {
      console.log('场景缓存命中:', domain, '剩余有效时间:', Math.round((SCENE_CACHE_TTL_MS - (Date.now() - entry.timestamp)) / 1000), '秒')
      return entry.data
    }
  }
  catch(e)
  {
  }

  const result = await classifyScene(pageContent)

  try
  {
    await chrome.storage.local.set({
      [cacheKey]: { data: result, timestamp: Date.now() }
    })
  }
  catch(e)
  {
  }

  return result
}

console.log('智能场景翻译 Background Service Worker 已启动 v2.2')
