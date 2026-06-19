const SCENE_LABELS = {
  NEWS: '新闻资讯',
  TECH_DOC: '技术文档',
  ECOMMERCE: '电商商品',
  SOCIAL: '社交媒体',
  ACADEMIC: '学术论文',
  FORUM: '论坛讨论',
  VIDEO: '视频内容',
  GENERAL: '通用页面'
}

document.addEventListener('DOMContentLoaded', () =>
{
  initPopup()
})

async function initPopup()
{
  await loadUsageStats()
  await loadCacheStats()
  await loadHistoryCount()
  await initPrivacyToggle()
  await checkConfigStatus()
  await checkPrivacyStatus()
  await initApiKeySection()
  bindButtonEvents()
}

async function initPrivacyToggle()
{
  try
  {
    const response = await chrome.runtime.sendMessage({ action: 'GET_CONFIG' })
    if(!response.success)
    {
      return
    }

    const privacyEnabled = response.data.privacy?.enabled !== false
    const toggle = document.getElementById('privacyToggle')
    const card = document.getElementById('privacyCard')
    const desc = document.getElementById('privacyCardDesc')

    if(toggle)
    {
      toggle.checked = privacyEnabled
    }

    if(card)
    {
      card.className = privacyEnabled ? 'popup-privacy-card active' : 'popup-privacy-card'
    }

    if(desc)
    {
      desc.textContent = privacyEnabled ? '已开启 · 敏感页面不采集' : '已关闭 · 正常记录浏览'
    }

    toggle?.addEventListener('change', async () =>
    {
      const enabled = toggle.checked

      await chrome.runtime.sendMessage({
        action: 'SAVE_CONFIG',
        config: { privacy: { ...response.data.privacy, enabled } }
      })

      card.className = enabled ? 'popup-privacy-card active' : 'popup-privacy-card'
      desc.textContent = enabled ? '已开启 · 敏感页面不采集' : '已关闭 · 正常记录浏览'

      await checkPrivacyStatus()
    })
  }
  catch(e)
  {
    console.warn('Failed to init privacy toggle:', e)
  }
}

async function loadUsageStats()
{
  try
  {
    const response = await chrome.runtime.sendMessage({ action: 'GET_USAGE' })
    if(response.success)
    {
      const usage = response.data
      const totalCalls = (usage.deepseekFlash?.calls || 0) +
        (usage.deepseekPro?.calls || 0)
      document.getElementById('statTodayCalls').textContent = totalCalls

      const totalTokens = (usage.deepseekFlash?.inputTokens || 0) + (usage.deepseekFlash?.outputTokens || 0) +
        (usage.deepseekPro?.inputTokens || 0) + (usage.deepseekPro?.outputTokens || 0)

      const estCost = Math.round(totalTokens / 1000000 * 0.06 * 100) / 100
      document.getElementById('statEstCost').textContent = '¥' + (estCost || '0')
    }
  }
  catch(e)
  {
    console.warn('Failed to load usage stats:', e)
  }
}

async function loadCacheStats()
{
  try
  {
    const response = await chrome.runtime.sendMessage({ action: 'GET_CACHE_STATS' })
    if(response.success)
    {
      document.getElementById('statCacheCount').textContent = response.data.count || 0
    }
  }
  catch(e)
  {
    console.warn('Failed to load cache stats:', e)
  }
}

async function loadHistoryCount()
{
  try
  {
    const response = await chrome.runtime.sendMessage({ action: 'GET_HISTORY_COUNT' })
    if(response.success)
    {
      document.getElementById('statHistoryCount').textContent = response.data.count || 0
    }
  }
  catch(e)
  {
    console.warn('Failed to load history count:', e)
  }
}

async function checkConfigStatus()
{
  try
  {
    const response = await chrome.runtime.sendMessage({ action: 'GET_CONFIG' })
    if(response.success)
    {
      const config = response.data
      const hasDeepSeek = !!(config.deepseekFlash?.apiKey || config.deepseekPro?.apiKey)

      const statusText = document.getElementById('statusText')
      const statusDot = document.getElementById('statusDot')

      if(hasDeepSeek)
      {
        statusText.textContent = '已配置完成 - 按 Alt+Shift+T 翻译'
        statusDot.className = 'popup-status-dot'
      }
      else
      {
        statusText.textContent = '请先配置 DeepSeek API Key'
        statusDot.className = 'popup-status-dot error'
      }
    }
  }
  catch(e)
  {
    console.warn('Failed to check config:', e)
  }
}

async function checkPrivacyStatus()
{
  try
  {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if(!tab || !tab.url)
    {
      return
    }

    const response = await chrome.runtime.sendMessage({
      action: 'CHECK_PRIVACY',
      url: tab.url
    })

    if(response.success && response.data.sensitive)
    {
      const bar = document.getElementById('privacyBar')
      const text = document.getElementById('privacyBarText')
      if(bar && text)
      {
        bar.style.display = 'flex'
        text.innerHTML = `🔒 隐私保护中 · ${response.data.reason} · 此页面不会被记录`
      }
    }
    else if(response.success)
    {
      const blockedResponse = await chrome.runtime.sendMessage({
        action: 'GET_BLOCKED_COUNT'
      })
      if(blockedResponse.success && blockedResponse.data.blockedCount > 0)
      {
        const bar = document.getElementById('privacyBar')
        const text = document.getElementById('privacyBarText')
        if(bar && text)
        {
          bar.style.display = 'flex'
          text.innerHTML = `🛡️ 已累计屏蔽 ${blockedResponse.data.blockedCount} 个敏感页面`
        }
      }
    }
  }
  catch(e)
  {
  }
}

function bindButtonEvents()
{
  document.getElementById('btnTranslatePage').addEventListener('click', handleTranslatePage)
  document.getElementById('btnTranslateSelection').addEventListener('click', handleTranslateSelection)
  document.getElementById('btnDetectScene').addEventListener('click', handleDetectScene)
  document.getElementById('btnSettings').addEventListener('click', () =>
  {
    chrome.runtime.openOptionsPage()
  })
  document.getElementById('btnClearCache').addEventListener('click', handleClearCache)
  document.getElementById('btnSaveApiKey').addEventListener('click', handleSaveApiKey)
  document.getElementById('apiKeyToggle').addEventListener('click', toggleApiKeyVisibility)
}

async function initApiKeySection()
{
  const input = document.getElementById('apiKeyInput')
  if(!input)
  {
    return
  }

  try
  {
    const response = await chrome.runtime.sendMessage({ action: 'GET_CONFIG' })
    if(response.success)
    {
      const apiKey = response.data.deepseekFlash?.apiKey || response.data.deepseekPro?.apiKey || ''
      if(apiKey)
      {
        input.value = maskApiKey(apiKey)
        const hint = document.getElementById('apiKeyHint')
        if(hint)
        {
          hint.textContent = 'API Key 已配置（显示为掩码）'
          hint.className = 'popup-api-key-hint success'
        }
      }
    }
  }
  catch(e)
  {
    console.warn('Failed to load API key:', e)
  }
}

function maskApiKey(apiKey)
{
  if(!apiKey || apiKey.length <= 8)
  {
    return apiKey
  }
  return apiKey.substring(0, 4) + '****************' + apiKey.substring(apiKey.length - 4)
}

function toggleApiKeyVisibility()
{
  const input = document.getElementById('apiKeyInput')
  if(input)
  {
    input.type = input.type === 'password' ? 'text' : 'password'
  }
}

async function handleSaveApiKey()
{
  const input = document.getElementById('apiKeyInput')
  const hint = document.getElementById('apiKeyHint')
  const saveBtn = document.getElementById('btnSaveApiKey')

  if(!input || !hint || !saveBtn)
  {
    return
  }

  const apiKey = input.value.trim()

  if(!apiKey)
  {
    hint.textContent = '请输入 API Key'
    hint.className = 'popup-api-key-hint error'
    return
  }

  if(!apiKey.startsWith('sk-'))
  {
    hint.textContent = 'API Key 格式不正确（应以 sk- 开头）'
    hint.className = 'popup-api-key-hint error'
    return
  }

  saveBtn.disabled = true
  hint.textContent = '正在保存...'
  hint.className = 'popup-api-key-hint'

  try
  {
    const response = await chrome.runtime.sendMessage({
      action: 'SAVE_CONFIG',
      config: {
        deepseekFlash: {
          apiKey: apiKey,
          baseUrl: 'https://api.deepseek.com/v1',
          model: 'deepseek-v4-flash'
        },
        deepseekPro: {
          apiKey: apiKey,
          baseUrl: 'https://api.deepseek.com/v1',
          model: 'deepseek-v4-pro'
        }
      }
    })

    if(response.success)
    {
      input.value = maskApiKey(apiKey)
      hint.textContent = '✓ 保存成功！Key 已存储在浏览器本地'
      hint.className = 'popup-api-key-hint success'
      await checkConfigStatus()
    }
    else
    {
      throw new Error(response.error || '保存失败')
    }
  }
  catch(e)
  {
    hint.textContent = '✕ 保存失败: ' + e.message
    hint.className = 'popup-api-key-hint error'
  }
  finally
  {
    saveBtn.disabled = false
  }
}

async function getCurrentTab()
{
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  return tab
}

function setStatus(message, type = 'normal')
{
  const statusText = document.getElementById('statusText')
  const statusDot = document.getElementById('statusDot')

  statusText.textContent = message
  statusDot.className = 'popup-status-dot'

  if(type === 'busy')
  {
    statusDot.classList.add('busy')
  }
  else if(type === 'error')
  {
    statusDot.classList.add('error')
  }
}

function setButtonsDisabled(disabled)
{
  document.querySelectorAll('.popup-btn').forEach(btn =>
  {
    btn.disabled = disabled
  })
}

async function handleTranslatePage()
{
  const tab = await getCurrentTab()
  if(!tab || !tab.id)
  {
    return
  }

  setStatus('正在翻译...', 'busy')
  setButtonsDisabled(true)

  try
  {
    const response = await chrome.runtime.sendMessage({ 
      action: 'TRANSLATE_PAGE',
      tabId: tab.id
    })
    if(response.success)
    {
      setStatus('翻译完成')
    }
    else
    {
      throw new Error(response.error || '翻译失败')
    }
  }
  catch(e)
  {
    setStatus('翻译失败: ' + e.message, 'error')
  }
  finally
  {
    setButtonsDisabled(false)
  }
}

async function handleTranslateSelection()
{
  const tab = await getCurrentTab()
  if(!tab || !tab.id)
  {
    return
  }

  setStatus('正在检查选中文本...', 'busy')
  setButtonsDisabled(true)

  try
  {
    const selectionResponse = await chrome.tabs.sendMessage(tab.id, { action: 'EXTRACT_SELECTION' })

    if(selectionResponse.success && selectionResponse.data && selectionResponse.data.text)
    {
      const response = await chrome.runtime.sendMessage({
        action: 'TRANSLATE_SELECTION',
        tabId: tab.id
      })

      if(response.success)
      {
        await chrome.tabs.sendMessage(tab.id, {
          action: 'TOGGLE_OVERLAY'
        })
        setStatus('翻译完成')
      }
      else
      {
        setStatus('翻译失败: ' + response.error, 'error')
      }
    }
    else
    {
      setStatus('请先选中要翻译的文本', 'error')
    }
  }
  catch(e)
  {
    setStatus('操作失败: 请刷新页面后重试', 'error')
  }
  finally
  {
    setButtonsDisabled(false)
  }
}

async function handleDetectScene()
{
  const tab = await getCurrentTab()
  if(!tab || !tab.id)
  {
    return
  }

  setStatus('正在识别场景...', 'busy')
  setButtonsDisabled(true)

  try
  {
    const response = await chrome.runtime.sendMessage({
      action: 'GET_SCENE',
      tabId: tab.id
    })

    if(response.success)
    {
      const sceneData = response.data
      showSceneInfo(sceneData)
      setStatus('场景识别完成')
    }
    else
    {
      setStatus('场景识别失败: ' + response.error, 'error')
    }
  }
  catch(e)
  {
    setStatus('场景识别失败: ' + e.message, 'error')
  }
  finally
  {
    setButtonsDisabled(false)
  }
}

function showSceneInfo(sceneData)
{
  const sceneInfo = document.getElementById('sceneInfo')
  const sceneValue = document.getElementById('sceneValue')
  const sceneProgress = document.getElementById('sceneProgress')
  const sceneMeta = document.getElementById('sceneMeta')

  sceneInfo.style.display = 'block'
  sceneValue.textContent = SCENE_LABELS[sceneData.scene] || sceneData.scene
  sceneProgress.style.width = Math.round(sceneData.confidence * 100) + '%'

  const metaTags = []
  if(sceneData.attributes?.domain && sceneData.attributes.domain !== 'general')
  {
    metaTags.push(sceneData.attributes.domain)
  }
  if(sceneData.attributes?.has_code)
  {
    metaTags.push('含代码')
  }
  if(sceneData.attributes?.has_table)
  {
    metaTags.push('含表格')
  }
  if(sceneData.attributes?.formality)
  {
    metaTags.push(sceneData.attributes.formality === 'formal' ? '正式' : sceneData.attributes.formality === 'casual' ? '口语' : '中性')
  }

  sceneMeta.innerHTML = metaTags.map(t => `<span>${t}</span>`).join('')
}

async function handleClearCache()
{
  const confirmed = confirm('确定要清除所有翻译缓存吗？')
  if(!confirmed)
  {
    return
  }

  try
  {
    await chrome.runtime.sendMessage({ action: 'CLEAR_CACHE' })
    document.getElementById('statCacheCount').textContent = '0'
    setStatus('缓存已清除')
  }
  catch(e)
  {
    setStatus('清除缓存失败', 'error')
  }
}
