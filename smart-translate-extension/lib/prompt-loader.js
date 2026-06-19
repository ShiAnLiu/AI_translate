const PROMPT_CACHE = {}

async function fetchPromptText(name)
{
  try
  {
    const url = chrome.runtime.getURL(`lib/prompts/${name}.txt`)
    const response = await fetch(url)
    if(response.ok)
    {
      return response.text()
    }
    console.warn(`Failed to load prompt: ${name}`)
    return ''
  }
  catch(e)
  {
    console.warn(`Error loading prompt ${name}:`, e)
    return ''
  }
}

export async function loadPrompt(name)
{
  if(PROMPT_CACHE[name])
  {
    return PROMPT_CACHE[name]
  }

  const text = await fetchPromptText(name)
  PROMPT_CACHE[name] = text
  return text
}

export function clearPromptCache()
{
  Object.keys(PROMPT_CACHE).forEach(key =>
  {
    delete PROMPT_CACHE[key]
  })
}
