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

const EXCLUDE_SELECTORS = [
  'nav', 'footer', 'header', 'aside',
  '[role="navigation"]', '[role="banner"]', '[role="contentinfo"]',
  '.nav', '.navbar', '.navigation', '.footer',
  '.sidebar', '.menu', '.advertisement', '.ad',
  '.cookie', '.popup', '.modal', '.overlay',
  '[aria-hidden="true"]'
]

function shouldExclude(element)
{
  if(element.tagName && EXCLUDE_ELEMENTS.has(element.tagName))
  {
    return true
  }

  try
  {
    for(const selector of EXCLUDE_SELECTORS)
    {
      if(element.matches && element.matches(selector))
      {
        return true
      }
    }
  }
  catch(e)
  {
    return true
  }

  return false
}

function getVisibleText(element)
{
  if(!element || shouldExclude(element))
  {
    return ''
  }

  if(element.nodeType === Node.TEXT_NODE)
  {
    const parent = element.parentElement
    if(parent && !shouldExclude(parent))
    {
      const text = element.textContent.trim()
      if(text.length > 0)
      {
        return text
      }
    }
    return ''
  }

  const style = window.getComputedStyle(element)
  if(style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0)
  {
    return ''
  }

  const tagName = element.tagName
  let result = ''

  const directText = []
  for(const node of element.childNodes)
  {
    if(node.nodeType === Node.TEXT_NODE)
    {
      const text = node.textContent.trim()
      if(text.length > 0)
      {
        directText.push(text)
      }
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

  if(!result.trim() && ownText && TEXT_ELEMENTS.has(tagName))
  {
    result = ownText
  }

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
      if(text.length > 200)
      {
        return text
      }
    }
  }

  const body = document.body
  if(body)
  {
    return getVisibleText(body)
  }

  return ''
}

function extractStructuredContent()
{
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
      headings.push({
        level: parseInt(h.tagName[1]),
        text: text.substring(0, 150)
      })
    }
  })

  const codeBlockCount = document.querySelectorAll('pre, code').length
  const tableCount = document.querySelectorAll('table').length
  const linkCount = document.querySelectorAll('a[href]').length
  const hasVideos = document.querySelectorAll('video, iframe[src*="youtube"], iframe[src*="bilibili"]').length > 0

  return {
    title,
    url: window.location.href,
    metaDescription,
    text: truncatedText,
    textLength: mainText.length,
    headings: headings.slice(0, 20),
    stats: {
      codeBlockCount,
      tableCount,
      linkCount,
      hasVideos
    }
  }
}

export function extractPageContent()
{
  return extractStructuredContent()
}

export function extractSelectedText()
{
  const selection = window.getSelection()
  if(!selection || selection.isCollapsed)
  {
    return null
  }

  const range = selection.getRangeAt(0)
  const fragment = range.cloneContents()

  const container = document.createElement('div')
  container.appendChild(fragment)

  return {
    text: selection.toString().trim(),
    html: container.innerHTML,
    parentTag: range.commonAncestorContainer.parentElement?.tagName || 'UNKNOWN'
  }
}

export function getPageMetadata()
{
  return {
    url: window.location.href,
    title: document.title,
    lang: document.documentElement.lang || 'unknown',
    charset: document.characterSet,
    metaDescription: document.querySelector('meta[name="description"]')?.content || ''
  }
}
