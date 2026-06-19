const DEFAULT_CONFIG = {
  deepseekFlash: {
    apiKey: '',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-v4-flash'
  },
  deepseekPro: {
    apiKey: '',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-v4-pro'
  },
  preferences: {
    targetLanguage: 'zh-CN',
    autoTranslate: false,
    showOriginal: true,
    enableCache: true,
    cacheDays: 7,
    historyDays: 30,
    autoRecordHistory: true
  },
  privacy: {
    enabled: true,
    autoDetectIntranet: true,
    autoDetectGov: true,
    autoDetectSensitivePath: true,
    customPatterns: [],
    blockedCount: 0
  },
  usage: {
    deepseekFlash: { calls: 0, inputTokens: 0, outputTokens: 0 },
    deepseekPro: { calls: 0, inputTokens: 0, outputTokens: 0 }
  }
}

export async function getConfig()
{
  const result = await chrome.storage.local.get('config')
  if(result.config)
  {
    return { ...DEFAULT_CONFIG, ...result.config }
  }
  await saveConfig(DEFAULT_CONFIG)
  return DEFAULT_CONFIG
}

export async function saveConfig(config)
{
  await chrome.storage.local.set({ config })
}

export async function updateConfig(path, value)
{
  const config = await getConfig()
  const keys = path.split('.')
  let target = config
  for(let i = 0; i < keys.length - 1; i++)
  {
    if(!target[keys[i]])
    {
      target[keys[i]] = {}
    }
    target = target[keys[i]]
  }
  target[keys[keys.length - 1]] = value
  await saveConfig(config)
  return config
}

export async function getApiKey(provider)
{
  const config = await getConfig()
  switch(provider)
  {
    case 'deepseek':
      return config.deepseekFlash.apiKey || config.deepseekPro.apiKey
    case 'deepseekFlash':
      return config.deepseekFlash.apiKey
    case 'deepseekPro':
      return config.deepseekPro.apiKey
    default:
      return ''
  }
}

export async function updateUsage(provider, inputTokens, outputTokens)
{
  const config = await getConfig()
  const usage = config.usage[provider]
  if(usage)
  {
    usage.calls += 1
    usage.inputTokens += inputTokens
    usage.outputTokens += outputTokens
  }
  await saveConfig(config)
}

export async function getUsageStats()
{
  const config = await getConfig()
  return config.usage
}
