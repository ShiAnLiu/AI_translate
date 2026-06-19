document.addEventListener('DOMContentLoaded', () =>
{
  initNavigation()
  initAPIConfig()
  initPreferences()
  initPrivacySettings()
  initUsageStats()
  initCacheManagement()
})

function initNavigation()
{
  const navItems = document.querySelectorAll('.nav-item')
  const sections = document.querySelectorAll('.settings-section')

  navItems.forEach(item =>
  {
    item.addEventListener('click', (e) =>
    {
      e.preventDefault()
      const sectionId = item.dataset.section

      navItems.forEach(n => n.classList.remove('active'))
      item.classList.add('active')

      sections.forEach(s => s.classList.remove('active'))
      const section = document.getElementById('section-' + sectionId)
      if(section)
      {
        section.classList.add('active')
      }

      if(sectionId === 'usage')
      {
        loadUsageStats()
      }
      if(sectionId === 'cache')
      {
        loadCacheStats()
      }
      if(sectionId === 'history')
      {
        loadHistoryStats()
      }
    })
  })
}

async function initAPIConfig()
{
  const config = await loadFullConfig()

  if(!config)
  {
    return
  }

  document.getElementById('deepseekFlashKey').value = config.deepseekFlash?.apiKey || ''
  document.getElementById('deepseekFlashModel').value = config.deepseekFlash?.model || 'deepseek-v4-flash'

  document.getElementById('deepseekProKey').value = config.deepseekPro?.apiKey || ''
  document.getElementById('deepseekProModel').value = config.deepseekPro?.model || 'deepseek-v4-pro'

  document.querySelectorAll('.input-toggle').forEach(btn =>
  {
    btn.addEventListener('click', () =>
    {
      const targetId = btn.dataset.target
      const input = document.getElementById(targetId)
      if(input)
      {
        input.type = input.type === 'password' ? 'text' : 'password'
      }
    })
  })

  document.querySelectorAll('.btn-test').forEach(btn =>
  {
    btn.addEventListener('click', async () =>
    {
      const provider = btn.dataset.provider
      await testConnection(provider)
    })
  })

  document.getElementById('btnSaveAPI').addEventListener('click', saveAPIConfig)
}

async function loadFullConfig()
{
  try
  {
    const response = await chrome.runtime.sendMessage({ action: 'GET_CONFIG' })
    if(response.success)
    {
      return response.data
    }
  }
  catch(e)
  {
    console.warn('Failed to load config:', e)
  }
  return null
}

async function saveAPIConfig()
{
  const statusEl = document.getElementById('saveStatus')

  const config = {
    deepseekFlash: {
      apiKey: document.getElementById('deepseekFlashKey').value.trim(),
      baseUrl: 'https://api.deepseek.com/v1',
      model: document.getElementById('deepseekFlashModel').value.trim() || 'deepseek-v4-flash'
    },
    deepseekPro: {
      apiKey: document.getElementById('deepseekProKey').value.trim(),
      baseUrl: 'https://api.deepseek.com/v1',
      model: document.getElementById('deepseekProModel').value.trim() || 'deepseek-v4-pro'
    }
  }

  try
  {
    const response = await chrome.runtime.sendMessage({
      action: 'SAVE_CONFIG',
      config
    })

    if(response.success)
    {
      statusEl.textContent = '✓ 保存成功'
      statusEl.className = 'save-status success'
    }
    else
    {
      throw new Error(response.error)
    }
  }
  catch(e)
  {
    statusEl.textContent = '✕ 保存失败: ' + e.message
    statusEl.className = 'save-status error'
  }

  setTimeout(() =>
  {
    statusEl.textContent = ''
    statusEl.className = 'save-status'
  }, 3000)
}

async function testConnection(provider)
{
  const resultEl = document.getElementById('test' + provider.charAt(0).toUpperCase() + provider.slice(1))
  resultEl.textContent = '正在测试...'
  resultEl.className = 'test-result loading'

  try
  {
    const response = await chrome.runtime.sendMessage({
      action: 'TEST_CONNECTION',
      provider
    })

    if(response.success)
    {
      resultEl.textContent = '✓ 连接成功'
      resultEl.className = 'test-result success'
    }
    else
    {
      resultEl.textContent = '✕ 连接失败: ' + (response.error || '未知错误')
      resultEl.className = 'test-result error'
    }
  }
  catch(e)
  {
    resultEl.textContent = '✕ 连接失败: ' + e.message
    resultEl.className = 'test-result error'
  }

  setTimeout(() =>
  {
    resultEl.textContent = ''
    resultEl.className = 'test-result'
  }, 5000)
}

async function initPreferences()
{
  const config = await loadFullConfig()
  if(!config)
  {
    return
  }

  const prefs = config.preferences || {}

  document.getElementById('targetLanguage').value = prefs.targetLanguage || 'zh-CN'
  document.getElementById('showOriginal').checked = prefs.showOriginal !== false
  document.getElementById('enableCache').checked = prefs.enableCache !== false
  document.getElementById('cacheDays').value = prefs.cacheDays || 7
  document.getElementById('autoRecordHistory').checked = prefs.autoRecordHistory !== false

  const enableCacheCheckbox = document.getElementById('enableCache')
  const cacheDaysHint = document.getElementById('cacheDaysHint')
  cacheDaysHint.style.display = enableCacheCheckbox.checked ? '' : 'none'
  enableCacheCheckbox.addEventListener('change', () =>
  {
    cacheDaysHint.style.display = enableCacheCheckbox.checked ? '' : 'none'
  })

  document.getElementById('btnSavePrefs').addEventListener('click', async () =>
  {
    const statusEl = document.getElementById('prefSaveStatus')

    try
    {
      const updates = {};
      [
        ['preferences.targetLanguage', document.getElementById('targetLanguage').value],
        ['preferences.showOriginal', document.getElementById('showOriginal').checked],
        ['preferences.enableCache', document.getElementById('enableCache').checked],
        ['preferences.cacheDays', parseInt(document.getElementById('cacheDays').value) || 7],
        ['preferences.autoRecordHistory', document.getElementById('autoRecordHistory').checked]
      ].forEach(([path, value]) =>
      {
        const keys = path.split('.')
        let target = updates
        for(let i = 0; i < keys.length - 1; i++)
        {
          if(!target[keys[i]])
          {
            target[keys[i]] = {}
          }
          target = target[keys[i]]
        }
        target[keys[keys.length - 1]] = value
      })

      const response = await chrome.runtime.sendMessage({
        action: 'SAVE_CONFIG',
        config: updates
      })

      if(response.success)
      {
        statusEl.textContent = '✓ 偏好已保存'
        statusEl.className = 'save-status success'
      }
      else
      {
        throw new Error(response.error)
      }
    }
    catch(e)
    {
      statusEl.textContent = '✕ 保存失败'
      statusEl.className = 'save-status error'
    }

    setTimeout(() =>
    {
      statusEl.textContent = ''
      statusEl.className = 'save-status'
    }, 3000)
  })
}

async function initPrivacySettings()
{
  const config = await loadFullConfig()
  if(!config)
  {
    return
  }

  const privacy = config.privacy || {}

  document.getElementById('privacyEnabled').checked = privacy.enabled !== false
  document.getElementById('autoDetectIntranet').checked = privacy.autoDetectIntranet !== false
  document.getElementById('autoDetectGov').checked = privacy.autoDetectGov !== false
  document.getElementById('autoDetectSensitivePath').checked = privacy.autoDetectSensitivePath !== false
  document.getElementById('customPrivacyPatterns').value = (privacy.customPatterns || []).join('\n')
  document.getElementById('privacyBlockedCount').textContent = privacy.blockedCount || 0

  try
  {
    const response = await chrome.runtime.sendMessage({ action: 'GET_PRIVACY_INFO' })
    if(response.success)
    {
      const categoriesEl = document.getElementById('privacyCategories')
      if(categoriesEl && response.data.categories)
      {
        categoriesEl.innerHTML = response.data.categories
          .map(c => `<span class="privacy-category-tag">${c}</span>`)
          .join('')
      }
    }
  }
  catch(e) {}

  document.getElementById('btnSavePrivacy').addEventListener('click', async () =>
  {
    const statusEl = document.getElementById('privacySaveStatus')

    try
    {
      const customPatterns = document.getElementById('customPrivacyPatterns').value
        .split('\n')
        .map(s => s.trim())
        .filter(s => s.length > 0)

      const updates = {};
      [
        ['privacy.enabled', document.getElementById('privacyEnabled').checked],
        ['privacy.autoDetectIntranet', document.getElementById('autoDetectIntranet').checked],
        ['privacy.autoDetectGov', document.getElementById('autoDetectGov').checked],
        ['privacy.autoDetectSensitivePath', document.getElementById('autoDetectSensitivePath').checked],
        ['privacy.customPatterns', customPatterns]
      ].forEach(([path, value]) =>
      {
        const keys = path.split('.')
        let target = updates
        for(let i = 0; i < keys.length - 1; i++)
        {
          if(!target[keys[i]])
          {
            target[keys[i]] = {}
          }
          target = target[keys[i]]
        }
        target[keys[keys.length - 1]] = value
      })

      const response = await chrome.runtime.sendMessage({
        action: 'SAVE_CONFIG',
        config: updates
      })

      if(response.success)
      {
        statusEl.textContent = '✓ 隐私设置已保存'
        statusEl.className = 'save-status success'
      }
      else
      {
        throw new Error(response.error)
      }
    }
    catch(e)
    {
      statusEl.textContent = '✕ 保存失败'
      statusEl.className = 'save-status error'
    }

    setTimeout(() =>
    {
      statusEl.textContent = ''
      statusEl.className = 'save-status'
    }, 3000)
  })

  document.getElementById('btnResetBlockedCount')?.addEventListener('click', async () =>
  {
    await chrome.runtime.sendMessage({
      action: 'SAVE_CONFIG',
      config: { privacy: { ...privacy, blockedCount: 0 } }
    })
    document.getElementById('privacyBlockedCount').textContent = '0'
  })
}

async function loadUsageStats()
{
  try
  {
    const response = await chrome.runtime.sendMessage({ action: 'GET_USAGE' })
    if(!response.success)
    {
      return
    }

    const usage = response.data
    const flash = usage.deepseekFlash || {}
    const pro = usage.deepseekPro || {}

    document.getElementById('rowFlashCalls').textContent = flash.calls || 0
    document.getElementById('rowFlashInput').textContent = flash.inputTokens || 0
    document.getElementById('rowFlashOutput').textContent = flash.outputTokens || 0
    document.getElementById('rowFlashCost').textContent = '¥' + calcCost(flash, 1.0, 2.0)

    document.getElementById('rowProCalls').textContent = pro.calls || 0
    document.getElementById('rowProInput').textContent = pro.inputTokens || 0
    document.getElementById('rowProOutput').textContent = pro.outputTokens || 0
    document.getElementById('rowProCost').textContent = '¥' + calcCost(pro, 3.13, 6.26)

    const totalCalls = (flash.calls || 0) + (pro.calls || 0)
    const totalTokens = (flash.inputTokens || 0) + (flash.outputTokens || 0) +
      (pro.inputTokens || 0) + (pro.outputTokens || 0)

    const totalCost = parseFloat(calcCost(flash, 1.0, 2.0)) +
      parseFloat(calcCost(pro, 3.13, 6.26))

    document.getElementById('totalCalls').textContent = totalCalls
    document.getElementById('totalTokens').textContent = formatNumber(totalTokens)
    document.getElementById('estMonthlyCost').textContent = '¥' + totalCost.toFixed(2)
  }
  catch(e)
  {
    console.warn('Failed to load usage stats:', e)
  }

  document.getElementById('btnResetUsage').addEventListener('click', async () =>
  {
    if(!confirm('确定要重置所有用量统计数据吗？这不会影响翻译缓存和浏览历史。'))
    {
      return
    }

    const resetUsage = {
      usage: {
        deepseekFlash: { calls: 0, inputTokens: 0, outputTokens: 0 },
        deepseekPro: { calls: 0, inputTokens: 0, outputTokens: 0 }
      }
    }

    await chrome.runtime.sendMessage({ action: 'SAVE_CONFIG', config: resetUsage })
    loadUsageStats()
  })
}

function calcCost(usage, inputPrice, outputPrice)
{
  const inputTokens = usage.inputTokens || 0
  const outputTokens = usage.outputTokens || 0
  const cost = (inputTokens / 1000000) * inputPrice + (outputTokens / 1000000) * outputPrice
  return cost.toFixed(4)
}

function formatNumber(num)
{
  if(num >= 1000000)
  {
    return (num / 1000000).toFixed(1) + 'M'
  }
  if(num >= 1000)
  {
    return (num / 1000).toFixed(1) + 'K'
  }
  return num.toString()
}

async function loadHistoryStats()
{
  try
  {
    const response = await chrome.runtime.sendMessage({ action: 'GET_HISTORY_COUNT' })
    if(response.success)
    {
      document.getElementById('historyCount').textContent = response.data.count || 0
    }
  }
  catch(e)
  {
    console.warn('Failed to load history stats:', e)
  }
}

async function initCacheManagement()
{
  document.getElementById('btnClearAllCache').addEventListener('click', async () =>
  {
    if(!confirm('确定要清除全部翻译缓存吗？清除后下次翻译相同内容将重新调用 API。'))
    {
      return
    }

    const statusEl = document.getElementById('cacheStatus')
    try
    {
      await chrome.runtime.sendMessage({ action: 'CLEAR_CACHE' })
      statusEl.textContent = '✓ 翻译缓存已清除'
      statusEl.className = 'save-status success'
      loadCacheStats()
    }
    catch(e)
    {
      statusEl.textContent = '✕ 清除失败'
      statusEl.className = 'save-status error'
    }

    setTimeout(() =>
    {
      statusEl.textContent = ''
      statusEl.className = 'save-status'
    }, 3000)
  })

  document.getElementById('btnClearHistory')?.addEventListener('click', async () =>
  {
    if(!confirm('确定要清除全部浏览历史吗？清除后将无法基于历史推断你的身份。'))
    {
      return
    }

    try
    {
      await chrome.runtime.sendMessage({ action: 'CLEAR_HISTORY' })
      document.getElementById('historyCount').textContent = '0'
    }
    catch(e)
    {
      console.warn('Clear history failed:', e)
    }
  })
}

async function loadCacheStats()
{
  try
  {
    const response = await chrome.runtime.sendMessage({ action: 'GET_CACHE_STATS' })
    if(response.success)
    {
      const stats = response.data
      document.getElementById('cacheCount').textContent = stats.count || 0
      document.getElementById('cacheSize').textContent = formatSize(stats.originalSize + stats.translatedSize)
      document.getElementById('cacheSavings').textContent = '¥' + (stats.estimatedSavings || 0).toFixed(2)
    }
  }
  catch(e)
  {
    console.warn('Failed to load cache stats:', e)
  }
}

function formatSize(bytes)
{
  if(bytes >= 1048576)
  {
    return (bytes / 1048576).toFixed(1) + ' MB'
  }
  if(bytes >= 1024)
  {
    return (bytes / 1024).toFixed(1) + ' KB'
  }
  return bytes + ' B'
}

document.getElementById('openPopup')?.addEventListener('click', (e) =>
{
  e.preventDefault()
  window.close()
})
