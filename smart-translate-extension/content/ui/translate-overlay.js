(function()
{
  if(window.__smartTranslateOverlay)
  {
    return
  }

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

  let overlayContainer = null
  let isVisible = false
  let currentMode = 'translated'

  function createOverlay()
  {
    if(overlayContainer)
    {
      return overlayContainer
    }

    overlayContainer = document.createElement('div')
    overlayContainer.className = 'smart-translate-overlay-container'
    overlayContainer.innerHTML = `
      <div class="smart-translate-panel">
        <div class="smart-translate-header">
          <div class="smart-translate-header-left">
            <div class="smart-translate-logo">译</div>
            <span class="smart-translate-title">智能场景翻译</span>
            <span class="smart-translate-scene-badge scene-GENERAL" id="sceneBadge">通用页面</span>
            <span class="smart-translate-confidence" id="confidenceText"></span>
          </div>
          <div class="smart-translate-header-actions">
            <button class="smart-translate-btn active" id="btnTranslated" title="查看译文">译</button>
            <button class="smart-translate-btn" id="btnOriginal" title="查看原文">原</button>
            <button class="smart-translate-btn" id="btnCopy" title="复制译文">📋</button>
            <button class="smart-translate-btn" id="btnClose" title="关闭翻译面板">✕</button>
          </div>
        </div>
        <div class="smart-translate-subheader" id="identityBar" style="display:none;"></div>
        <div class="smart-translate-content" id="translateContent">
          <div class="smart-translate-loading">
            <div class="smart-translate-loading-spinner"></div>
            <div class="smart-translate-loading-text">正在翻译...</div>
            <div class="smart-translate-loading-steps">
              <div class="smart-translate-loading-step active" id="stepExtract">
                <span class="dot"></span> 正在提取页面内容
              </div>
              <div class="smart-translate-loading-step" id="stepIdentity">
                <span class="dot"></span> 正在分析浏览历史，推断你的身份
              </div>
              <div class="smart-translate-loading-step" id="stepClassify">
                <span class="dot"></span> 正在识别场景类型
              </div>
              <div class="smart-translate-loading-step" id="stepTranslate">
                <span class="dot"></span> 正在执行场景适配翻译
              </div>
            </div>
          </div>
        </div>
        <div class="smart-translate-footer">
          <div class="smart-translate-footer-left">
            <span id="cacheIndicator"></span>
          </div>
          <div class="smart-translate-footer-right" id="costIndicator"></div>
        </div>
      </div>
    `

    document.body.appendChild(overlayContainer)
    bindEvents()
    return overlayContainer
  }

  function bindEvents()
  {
    const btnClose = document.getElementById('btnClose')
    btnClose.addEventListener('click', hideOverlay)

    const btnCopy = document.getElementById('btnCopy')
    btnCopy.addEventListener('click', copyTranslation)

    const btnTranslated = document.getElementById('btnTranslated')
    const btnOriginal = document.getElementById('btnOriginal')

    btnTranslated.addEventListener('click', () =>
    {
      btnTranslated.classList.add('active')
      btnOriginal.classList.remove('active')
      showTranslatedContent()
    })

    btnOriginal.addEventListener('click', () =>
    {
      btnOriginal.classList.add('active')
      btnTranslated.classList.remove('active')
      showOriginalContent()
    })
  }

  let originalText = ''
  let translatedText = ''
  let identityData = null

  function showTranslatedContent()
  {
    currentMode = 'translated'
    const content = document.getElementById('translateContent')
    if(translatedText)
    {
      content.innerHTML = `<div style="white-space:pre-wrap;word-break:break-word;">${escapeHtml(translatedText)}</div>`
    }
  }

  function showOriginalContent()
  {
    currentMode = 'original'
    const content = document.getElementById('translateContent')
    if(originalText)
    {
      content.innerHTML = `<div style="white-space:pre-wrap;word-break:break-word;">${escapeHtml(originalText)}</div>`
    }
  }

  function escapeHtml(text)
  {
    const div = document.createElement('div')
    div.textContent = text
    return div.innerHTML
  }

  function showOverlay()
  {
    createOverlay()
    overlayContainer.style.display = 'flex'
    isVisible = true
  }

  function hideOverlay()
  {
    if(overlayContainer)
    {
      const panel = overlayContainer.querySelector('.smart-translate-panel')
      if(panel)
      {
        panel.classList.add('closing')
        setTimeout(() =>
        {
          overlayContainer.style.display = 'none'
          panel.classList.remove('closing')
        }, 200)
      }
      else
      {
        overlayContainer.style.display = 'none'
      }
    }
    isVisible = false
  }

  function toggleOverlay()
  {
    if(isVisible)
    {
      hideOverlay()
    }
    else
    {
      showOverlay()
      requestTranslation()
    }
  }

  async function copyTranslation()
  {
    try
    {
      const textToCopy = currentMode === 'translated' ? translatedText : originalText
      if(textToCopy)
      {
        await navigator.clipboard.writeText(textToCopy)
        const btnCopy = document.getElementById('btnCopy')
        btnCopy.textContent = '✓'
        setTimeout(() =>
        {
          btnCopy.textContent = '📋'
        }, 2000)
      }
    }
    catch(e)
    {
      console.warn('Copy failed:', e)
    }
  }

  function updateLoadingStep(stepId)
  {
    const steps = ['stepExtract', 'stepIdentity', 'stepClassify', 'stepTranslate']
    let found = false

    for(const step of steps)
    {
      const el = document.getElementById(step)
      if(!el)
      {
        continue
      }
      if(step === stepId)
      {
        el.className = 'smart-translate-loading-step active'
        found = true
      }
      else if(!found)
      {
        el.className = 'smart-translate-loading-step done'
      }
      else
      {
        el.className = 'smart-translate-loading-step'
      }
    }
  }

  function showError(errorMessage)
  {
    const content = document.getElementById('translateContent')
    content.innerHTML = `
      <div class="smart-translate-error">
        <div class="smart-translate-error-icon">⚠️</div>
        <div class="smart-translate-error-text">${escapeHtml(errorMessage)}</div>
        <button class="smart-translate-error-retry" onclick="window.__smartTranslateOverlay.requestTranslation()">按 Alt+Shift+T 重新翻译</button>
      </div>
    `
  }

  function updateSceneBadge(sceneData)
  {
    const badge = document.getElementById('sceneBadge')
    const confidence = document.getElementById('confidenceText')

    if(badge && sceneData)
    {
      badge.textContent = SCENE_LABELS[sceneData.scene] || sceneData.scene
      badge.className = `smart-translate-scene-badge scene-${sceneData.scene}`
    }

    if(confidence && sceneData?.confidence)
    {
      confidence.textContent = `(${Math.round(sceneData.confidence * 100)}%)`
    }
  }

  function updateIdentityBar(identity)
  {
    if(!identity)
    {
      return
    }

    identityData = identity
    const bar = document.getElementById('identityBar')
    if(!bar)
    {
      return
    }

    const interests = identity.interests?.length ? identity.interests.slice(0, 3).join('·') : '兴趣广泛'

    const emojiMap = {
      'backend-engineer': '💻', 'frontend-engineer': '🎨', 'data-scientist': '📊',
      'ai-researcher': '🤖', 'medical-professional': '🩺', 'legal-professional': '⚖️',
      'finance-analyst': '📈', 'graduate-researcher': '🎓', 'undergrad-student': '📝',
      'ecommerce-seller': '📦', 'overseas-shopper': '🛒', 'gamer': '🎮',
      'designer': '✨', 'tech-enthusiast': '🔌', 'social-active': '💬',
      'content-creator': '✍️', 'investor': '💰', 'traveler': '✈️',
      'foodie': '🍳', 'music-artist': '🎵', 'general-reader': '📖'
    }

    const emoji = emojiMap[identity.userIdentity] || '🧑'

    const confidencePct = identity.identityConfidence ? Math.round(identity.identityConfidence * 100) : 0
    const confidenceColor = confidencePct >= 80 ? '#10b981' : confidencePct >= 50 ? '#f59e0b' : '#ef4444'

    bar.style.display = 'flex'
    bar.style.padding = '8px 18px'
    bar.style.background = '#eef2ff'
    bar.style.borderBottom = '1px solid #e0e7ff'
    bar.style.fontSize = '12px'
    bar.style.color = '#4f46e5'
    bar.style.alignItems = 'center'
    bar.style.gap = '10px'
    bar.style.flexWrap = 'wrap'

    bar.innerHTML = `
      <span style="font-size:16px;">${emoji}</span>
      <span style="font-weight:600;">${identity.userRole || '浏览者'}</span>
      <span style="color:#6b7280;">${interests}</span>
      <span style="margin-left:auto;font-size:11px;color:${confidenceColor};font-weight:500;">推断置信度 ${confidencePct}%</span>
    `

    if(identity.personaDescription)
    {
      bar.title = identity.personaDescription
    }
  }

  async function requestTranslation()
  {
    const content = document.getElementById('translateContent')
    content.innerHTML = `
      <div class="smart-translate-loading">
        <div class="smart-translate-loading-spinner"></div>
        <div class="smart-translate-loading-text">正在翻译...</div>
        <div class="smart-translate-loading-steps">
          <div class="smart-translate-loading-step active" id="stepExtract">
            <span class="dot"></span> 正在提取页面内容
          </div>
          <div class="smart-translate-loading-step" id="stepIdentity">
            <span class="dot"></span> 正在分析浏览历史，推断你的身份
          </div>
          <div class="smart-translate-loading-step" id="stepClassify">
            <span class="dot"></span> 正在识别场景类型
          </div>
          <div class="smart-translate-loading-step" id="stepTranslate">
            <span class="dot"></span> 正在执行场景适配翻译
          </div>
        </div>
      </div>
    `

    try
    {
      updateLoadingStep('stepExtract')

      const response = await chrome.runtime.sendMessage({
        action: 'TRANSLATE_PAGE',
        scope: 'full_page'
      })

      updateLoadingStep('stepIdentity')
      await sleep(300)
      updateLoadingStep('stepClassify')
      await sleep(300)
      updateLoadingStep('stepTranslate')

      if(!response.success)
      {
        throw new Error(response.error || '翻译失败')
      }

      const data = response.data
      translatedText = data.translation
      originalText = data.original || ''

      const cacheIndicator = document.getElementById('cacheIndicator')
      if(cacheIndicator)
      {
        cacheIndicator.textContent = data.fromCache ? '💾 来自缓存' : ''
      }

      const costIndicator = document.getElementById('costIndicator')
      if(costIndicator && !data.fromCache)
      {
        costIndicator.textContent = '预估 ¥0.06'
      }

      updateSceneBadge(data.sceneData)
      updateIdentityBar(data.identityData)
      showTranslatedContent()
    }
    catch(error)
    {
      console.error('Translation request failed:', error)

      const errorMessages = {
        'API Key 未配置': '请先在插件设置中配置 DeepSeek API Key',
        'Failed to fetch': '网络连接失败，请检查网络后重试',
        '429': 'API 请求频率过高，请稍后重试'
      }

      const userMessage = errorMessages[Object.keys(errorMessages).find(k => error.message.includes(k))]
        || error.message
        || '翻译请求失败，请重试'

      showError(userMessage)
    }
  }

  function sleep(ms)
  {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  window.__smartTranslateOverlay = {
    show: showOverlay,
    hide: hideOverlay,
    toggle: toggleOverlay,
    requestTranslation
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) =>
  {
    if(message.action === 'TOGGLE_OVERLAY')
    {
      toggleOverlay()
      sendResponse({ success: true })
      return true
    }

    if(message.action === 'SHOW_TRANSLATION')
    {
      showOverlay()
      if(message.data)
      {
        translatedText = message.data.translation
        originalText = message.data.original || ''
        updateSceneBadge(message.data.sceneData)
        updateIdentityBar(message.data.identityData)

        const cacheIndicator = document.getElementById('cacheIndicator')
        if(cacheIndicator)
        {
          cacheIndicator.textContent = message.data.fromCache ? '💾 来自缓存' : ''
        }

        const costIndicator = document.getElementById('costIndicator')
        if(costIndicator && !message.data.fromCache)
        {
          costIndicator.textContent = '预估 ¥0.06'
        }

        showTranslatedContent()
      }
      sendResponse({ success: true })
      return true
    }

    if(message.action === 'SHOW_ERROR')
    {
      showOverlay()
      if(message.data)
      {
        showError(message.data.error)
      }
      sendResponse({ success: true })
      return true
    }

    if(message.action === 'PRIVACY_BLOCKED')
    {
      if(window.__smartTranslatePrivacyBlocked === undefined)
      {
        Object.defineProperty(window, '__smartTranslatePrivacyBlocked', { value: true, writable: true })
        Object.defineProperty(window, '__smartTranslatePrivacyReason', { value: message.data?.reason || '', writable: true })
      }
      else
      {
        window.__smartTranslatePrivacyBlocked = true
        window.__smartTranslatePrivacyReason = message.data?.reason || ''
      }
      sendResponse({ success: true })
      return true
    }

    return false
  })

  console.log('智能场景翻译 Overlay 已初始化')
})()
