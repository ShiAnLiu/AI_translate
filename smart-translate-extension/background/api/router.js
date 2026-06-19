import { getConfig, updateUsage } from '../storage/config.js'

const RETRY_CONFIG = {
  maxRetries: 3,
  baseDelay: 1000,
  maxDelay: 10000
}

async function sleep(ms)
{
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function callAPI(provider, endpoint, body, apiKey)
{
  let lastError = null

  for(let attempt = 0; attempt < RETRY_CONFIG.maxRetries; attempt++)
  {
    try
    {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify(body)
      })

      if(response.status === 429)
      {
        const retryAfter = response.headers.get('Retry-After')
        const delay = retryAfter ? parseInt(retryAfter) * 1000 : Math.min(
          RETRY_CONFIG.baseDelay * Math.pow(2, attempt),
          RETRY_CONFIG.maxDelay
        )
        console.warn(`Rate limited for ${provider}, retrying in ${delay}ms...`)
        await sleep(delay)
        continue
      }

      if(!response.ok)
      {
        const errorText = await response.text()
        throw new Error(`${provider} API error (${response.status}): ${errorText}`)
      }

      const data = await response.json()
      const usage = extractUsage(data)

      if(usage)
      {
        await updateUsage(provider, usage.inputTokens, usage.outputTokens)
      }

      return data
    }
    catch(error)
    {
      lastError = error
      if(attempt < RETRY_CONFIG.maxRetries - 1)
      {
        const delay = Math.min(
          RETRY_CONFIG.baseDelay * Math.pow(2, attempt),
          RETRY_CONFIG.maxDelay
        )
        console.warn(`${provider} API call failed, retrying in ${delay}ms:`, error.message)
        await sleep(delay)
      }
    }
  }

  throw lastError || new Error(`${provider} API call failed after ${RETRY_CONFIG.maxRetries} retries`)
}

function extractUsage(data)
{
  if(data.usage)
  {
    return {
      inputTokens: data.usage.prompt_tokens || data.usage.input_tokens || 0,
      outputTokens: data.usage.completion_tokens || data.usage.output_tokens || 0
    }
  }
  return null
}

async function callDeepSeek(providerKey, body)
{
  const config = await getConfig()
  const providerConfig = config[providerKey]
  const fallbackConfig = providerKey === 'deepseekFlash' ? config.deepseekPro : config.deepseekFlash
  const apiKey = providerConfig?.apiKey || fallbackConfig?.apiKey

  if(!apiKey)
  {
    throw new Error('DeepSeek API Key 未配置')
  }

  const endpoint = `${providerConfig?.baseUrl || 'https://api.deepseek.com/v1'}/chat/completions`
  const requestBody = {
    model: providerConfig?.model || 'deepseek-v4-flash',
    messages: body.messages,
    temperature: body.temperature ?? 0.3,
    max_tokens: body.maxTokens || 4096,
    response_format: body.responseFormat || undefined,
    stream: false
  }

  return callAPI(providerKey, endpoint, requestBody, apiKey)
}

export async function callDeepSeekFlash(body)
{
  return callDeepSeek('deepseekFlash', {
    ...body,
    temperature: body.temperature ?? 0.1,
    maxTokens: body.maxTokens || 1024
  })
}

export async function callDeepSeekPro(body)
{
  return callDeepSeek('deepseekPro', {
    ...body,
    temperature: body.temperature ?? 0.3,
    maxTokens: body.maxTokens || 8192
  })
}

export async function testConnection(provider)
{
  const testBody = {
    messages: [
      { role: 'user', content: 'Respond with just "OK".' }
    ],
    temperature: 0,
    maxTokens: 10,
    stream: false
  }

  switch(provider)
  {
    case 'deepseekFlash':
      return callDeepSeekFlash({ ...testBody, responseFormat: undefined })
    case 'deepseekPro':
      return callDeepSeekPro(testBody)
    default:
      throw new Error(`Unknown provider: ${provider}`)
  }
}
