const DB_NAME = 'SmartTranslateBrowsingHistory'
const DB_VERSION = 1
const STORE_NAME = 'pageVisits'

let dbPromise = null

function openDB()
{
  if(dbPromise)
  {
    return dbPromise
  }

  dbPromise = new Promise((resolve, reject) =>
  {
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = (event) =>
    {
      const db = event.target.result
      if(!db.objectStoreNames.contains(STORE_NAME))
      {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true })
        store.createIndex('url', 'url', { unique: false })
        store.createIndex('domain', 'domain', { unique: false })
        store.createIndex('timestamp', 'timestamp', { unique: false })
      }
    }

    request.onsuccess = (event) =>
    {
      resolve(event.target.result)
    }

    request.onerror = (event) =>
    {
      console.error('BrowsingHistory DB open error:', event.target.error)
      reject(event.target.error)
    }
  })

  return dbPromise
}

export async function recordPageVisit(pageInfo)
{
  try
  {
    const db = await openDB()
    const domain = extractDomain(pageInfo.url)

    const existingEntry = await findRecentEntryByUrl(db, pageInfo.url)

    if(existingEntry)
    {
      return updatePageVisit(db, existingEntry.id, pageInfo)
    }

    return new Promise((resolve, reject) =>
    {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      const store = transaction.objectStore(STORE_NAME)
      const data = {
        url: pageInfo.url,
        domain,
        title: pageInfo.title || '',
        textPreview: (pageInfo.text || '').substring(0, 1000),
        textLength: pageInfo.textLength || 0,
        timestamp: Date.now(),
        visitCount: 1,
        firstVisit: Date.now()
      }
      store.add(data)

      transaction.oncomplete = () => resolve(true)
      transaction.onerror = () => reject(transaction.error)
    })
  }
  catch(e)
  {
    console.warn('Record page visit failed:', e)
    return false
  }
}

function findRecentEntryByUrl(db, url)
{
  return new Promise((resolve, reject) =>
  {
    const transaction = db.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    const index = store.index('url')
    const request = index.getAll(url)

    request.onsuccess = () =>
    {
      const entries = request.result
      if(entries.length > 0)
      {
        const sorted = entries.sort((a, b) => b.timestamp - a.timestamp)
        const recent = sorted[0]
        if(Date.now() - recent.timestamp < 3600000)
        {
          resolve(recent)
          return
        }
      }
      resolve(null)
    }

    request.onerror = () => reject(request.error)
  })
}

function updatePageVisit(db, id, pageInfo)
{
  return new Promise((resolve, reject) =>
  {
    const transaction = db.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    const getRequest = store.get(id)

    getRequest.onsuccess = () =>
    {
      const entry = getRequest.result
      if(entry)
      {
        entry.title = pageInfo.title || entry.title
        entry.textPreview = (pageInfo.text || entry.textPreview).substring(0, 1000)
        entry.textLength = pageInfo.textLength || entry.textLength
        entry.timestamp = Date.now()
        entry.visitCount = (entry.visitCount || 1) + 1
        store.put(entry)
      }
    }

    transaction.oncomplete = () => resolve(true)
    transaction.onerror = () => reject(transaction.error)
  })
}

function extractDomain(url)
{
  try
  {
    return new URL(url).hostname
  }
  catch(e)
  {
    return url
  }
}

export async function getRecentHistory(limit = 50, daysBack = 30)
{
  try
  {
    const db = await openDB()
    const cutoffTime = Date.now() - (daysBack * 24 * 60 * 60 * 1000)

    return new Promise((resolve) =>
    {
      const transaction = db.transaction(STORE_NAME, 'readonly')
      const store = transaction.objectStore(STORE_NAME)
      const results = []

      store.openCursor(null, 'prev').onsuccess = (event) =>
      {
        const cursor = event.target.result
        if(cursor && results.length < limit)
        {
          if(cursor.value.timestamp >= cutoffTime)
          {
            results.push({
              url: cursor.value.url,
              domain: cursor.value.domain,
              title: cursor.value.title,
              textPreview: cursor.value.textPreview,
              textLength: cursor.value.textLength,
              timestamp: cursor.value.timestamp,
              visitCount: cursor.value.visitCount || 1
            })
          }
          cursor.continue()
        }
        else
        {
          resolve(results)
        }
      }
    })
  }
  catch(e)
  {
    console.warn('Get recent history failed:', e)
    return []
  }
}

export async function getDomainStats(daysBack = 30)
{
  try
  {
    const db = await openDB()
    const cutoffTime = Date.now() - (daysBack * 24 * 60 * 60 * 1000)

    return new Promise((resolve) =>
    {
      const transaction = db.transaction(STORE_NAME, 'readonly')
      const store = transaction.objectStore(STORE_NAME)
      const domainMap = {}

      store.openCursor().onsuccess = (event) =>
      {
        const cursor = event.target.result
        if(cursor)
        {
          if(cursor.value.timestamp >= cutoffTime)
          {
            const domain = cursor.value.domain
            if(!domainMap[domain])
            {
              domainMap[domain] = { domain, count: 0, totalTextLength: 0 }
            }
            domainMap[domain].count += (cursor.value.visitCount || 1)
            domainMap[domain].totalTextLength += (cursor.value.textLength || 0)
          }
          cursor.continue()
        }
        else
        {
          const stats = Object.values(domainMap)
            .sort((a, b) => b.count - a.count)
            .slice(0, 20)
          resolve(stats)
        }
      }
    })
  }
  catch(e)
  {
    console.warn('Get domain stats failed:', e)
    return []
  }
}

export async function getHistorySummary(daysBack = 30)
{
  try
  {
    const recentHistory = await getRecentHistory(50, daysBack)
    const domainStats = await getDomainStats(daysBack)

    const totalPages = recentHistory.length
    const uniqueDomains = domainStats.length
    const topDomains = domainStats.slice(0, 10)

    const longTextPages = recentHistory.filter(p => p.textLength > 5000).length
    const shortTextPages = recentHistory.filter(p => p.textLength > 0 && p.textLength <= 500).length

    return {
      totalPages,
      uniqueDomains,
      topDomains,
      recentPages: recentHistory.slice(0, 20),
      readingStyle: longTextPages > shortTextPages ? 'deep-reader' : 'skimmer',
      summary: formatHistorySummary(recentHistory, topDomains)
    }
  }
  catch(e)
  {
    console.warn('Get history summary failed:', e)
    return { totalPages: 0, uniqueDomains: 0, topDomains: [], recentPages: [], readingStyle: 'unknown', summary: '' }
  }
}

function formatHistorySummary(recentHistory, topDomains)
{
  const parts = []

  parts.push(`## 用户最近浏览了 ${recentHistory.length} 个网页`)

  if(topDomains.length > 0)
  {
    parts.push(`## 最常访问的域名:`)
    topDomains.slice(0, 10).forEach((d, i) =>
    {
      const emojiMap = {
        'github.com': '💻', 'stackoverflow.com': '🔧', 'docs.python.org': '🐍',
        'developer.mozilla.org': '📖', 'reddit.com': '💬', 'twitter.com': '🐦',
        'x.com': '🐦', 'youtube.com': '🎬', 'amazon.com': '🛒', 'ebay.com': '🛍️',
        'arxiv.org': '📄', 'scholar.google.com': '🎓', 'news.ycombinator.com': '💡',
        'medium.com': '📝', 'en.wikipedia.org': '📚', 'bilibili.com': '📺'
      }
      const emoji = Object.entries(emojiMap).find(([key]) => d.domain.includes(key))?.[1] || '🌐'
      parts.push(`${i + 1}. ${emoji} ${d.domain} (${d.count}次访问)`)
    })
  }

  if(recentHistory.length > 0)
  {
    parts.push(`## 最近浏览的页面:`)
    recentHistory.slice(0, 15).forEach((p, i) =>
    {
      const date = new Date(p.timestamp)
      const timeStr = `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`
      parts.push(`${i + 1}. [${timeStr}] ${p.title || p.domain}\n   ${p.url}`)

      if(p.textPreview && p.textPreview.length > 20)
      {
        parts.push(`   摘要: ${p.textPreview.substring(0, 150)}...`)
      }
    })
  }

  return parts.join('\n')
}

export async function clearHistory()
{
  try
  {
    const db = await openDB()
    return new Promise((resolve, reject) =>
    {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      const store = transaction.objectStore(STORE_NAME)
      store.clear()
      transaction.oncomplete = () => resolve(true)
      transaction.onerror = () => reject(transaction.error)
    })
  }
  catch(e)
  {
    console.warn('Clear history failed:', e)
    return false
  }
}

export async function getHistoryCount()
{
  try
  {
    const db = await openDB()
    return new Promise((resolve) =>
    {
      const transaction = db.transaction(STORE_NAME, 'readonly')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.count()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(0)
    })
  }
  catch(e)
  {
    return 0
  }
}
