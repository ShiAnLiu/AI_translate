const DB_NAME = 'SmartTranslateCache'
const DB_VERSION = 1
const STORE_NAME = 'translations'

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
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' })
        store.createIndex('url', 'url', { unique: false })
        store.createIndex('timestamp', 'timestamp', { unique: false })
      }
    }

    request.onsuccess = (event) =>
    {
      resolve(event.target.result)
    }

    request.onerror = (event) =>
    {
      console.error('IndexedDB open error:', event.target.error)
      reject(event.target.error)
    }
  })

  return dbPromise
}

function generateCacheKey(url, text)
{
  const encoder = new TextEncoder()
  const data = encoder.encode(url + text)
  return crypto.subtle.digest('SHA-256', data).then(hashBuffer =>
  {
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
  })
}

export async function getCachedTranslation(url, text)
{
  try
  {
    const db = await openDB()
    const cacheKey = await generateCacheKey(url, text)

    return new Promise((resolve, reject) =>
    {
      const transaction = db.transaction(STORE_NAME, 'readonly')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.get(cacheKey)

      request.onsuccess = () =>
      {
        const result = request.result
        if(result)
        {
          const config = result
          const cacheDays = config.cacheDays || 7
          const expiryTime = result.timestamp + (cacheDays * 24 * 60 * 60 * 1000)
          if(Date.now() < expiryTime)
          {
            resolve(result)
          }
          else
          {
            deleteCachedTranslation(cacheKey)
            resolve(null)
          }
        }
        else
        {
          resolve(null)
        }
      }

      request.onerror = () => reject(request.error)
    })
  }
  catch(e)
  {
    console.warn('Cache read failed:', e)
    return null
  }
}

export async function setCachedTranslation(url, text, translation, sceneData, cacheDays = 7)
{
  try
  {
    const db = await openDB()
    const cacheKey = await generateCacheKey(url, text)

    return new Promise((resolve, reject) =>
    {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      const store = transaction.objectStore(STORE_NAME)
      const data = {
        id: cacheKey,
        url,
        originalText: text,
        translation,
        sceneData,
        timestamp: Date.now(),
        cacheDays
      }
      store.put(data)

      transaction.oncomplete = () => resolve(true)
      transaction.onerror = () => reject(transaction.error)
    })
  }
  catch(e)
  {
    console.warn('Cache write failed:', e)
    return false
  }
}

export async function deleteCachedTranslation(id)
{
  try
  {
    const db = await openDB()
    return new Promise((resolve, reject) =>
    {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      const store = transaction.objectStore(STORE_NAME)
      store.delete(id)
      transaction.oncomplete = () => resolve(true)
      transaction.onerror = () => reject(transaction.error)
    })
  }
  catch(e)
  {
    console.warn('Cache delete failed:', e)
    return false
  }
}

export async function clearCache()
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
    console.warn('Cache clear failed:', e)
    return false
  }
}

export async function getCacheStats()
{
  try
  {
    const db = await openDB()
    return new Promise((resolve) =>
    {
      const transaction = db.transaction(STORE_NAME, 'readonly')
      const store = transaction.objectStore(STORE_NAME)
      const countRequest = store.count()
      let totalCount = 0
      let totalOriginalSize = 0
      let totalTranslatedSize = 0

      countRequest.onsuccess = () =>
      {
        totalCount = countRequest.result
        const cursorRequest = store.openCursor()
        cursorRequest.onsuccess = (event) =>
        {
          const cursor = event.target.result
          if(cursor)
          {
            totalOriginalSize += (cursor.value.originalText || '').length
            totalTranslatedSize += (cursor.value.translation || '').length
            cursor.continue()
          }
          else
          {
            resolve({
              count: totalCount,
              originalSize: totalOriginalSize,
              translatedSize: totalTranslatedSize,
              estimatedSavings: Math.round(totalTranslatedSize / 1000 * 0.06 * 100) / 100
            })
          }
        }
      }
    })
  }
  catch(e)
  {
    return { count: 0, originalSize: 0, translatedSize: 0, estimatedSavings: 0 }
  }
}
