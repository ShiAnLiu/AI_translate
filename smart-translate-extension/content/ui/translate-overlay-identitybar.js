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
