const BUILTIN_SENSITIVE_PATTERNS = [
  { pattern: /\.gov\.cn(\/|$|\:)/, category: '中国政府网站' },
  { pattern: /\.gov\.hk(\/|$|\:)/, category: '香港政府网站' },
  { pattern: /\.gov(\/|$|\:)/, category: '政府网站 (.gov)' },
  { pattern: /\.mil\.cn(\/|$|\:)/, category: '中国军事网站' },
  { pattern: /\.mil(\/|$|\:)/, category: '军事网站 (.mil)' },
  { pattern: /\.mod\.uk(\/|$|\:)/, category: '英国国防部' },
  { pattern: /\.edu\.cn(\/|$|\:)/, category: '中国教育机构' },
  { pattern: /\.ac\.cn(\/|$|\:)/, category: '中国科研机构' },
  { pattern: /\.bank\.cn(\/|$|\:)/, category: '银行内部系统' },
  { pattern: /\.icbc\.com\.cn(\/|$|\:)/, category: '工商银行' },
  { pattern: /\.ccb\.com(\/|$|\:)/, category: '建设银行' },
  { pattern: /\.abchina\.com(\/|$|\:)/, category: '农业银行' },
  { pattern: /\.boc\.cn(\/|$|\:)/, category: '中国银行' },
  { pattern: /\.intranet(\/|$|\:)/, category: '企业内网' },
  { pattern: /\.corp(\/|$|\:)/, category: '企业内网 (.corp)' },
  { pattern: /\.internal(\/|$|\:)/, category: '内部系统' },
  { pattern: /\.lan(\/|$|\:)/, category: '局域网 (.lan)' },
  { pattern: /\.local(\/|$|\:)/, category: '本地域名 (.local)' },
  { pattern: /\.oa\.com(\/|$|\:)/, category: 'OA办公系统' },
  { pattern: /\.erp(\/|$|\:)/, category: 'ERP内部系统' },
  { pattern: /\.hospital(\/|$|\:)/, category: '医院内部系统' },
  { pattern: /\.med(\/|$|\:)/, category: '医疗系统 (.med)' },
  { pattern: /\.court(\/|$|\:)/, category: '法院系统' },
  { pattern: /\.police(\/|$|\:)/, category: '公安系统' },
  { pattern: /\.sso(\/|$|\:)/, category: '单点登录系统' },
  { pattern: /\.vpn(\/|$|\:)/, category: 'VPN入口' },
  { pattern: /\.admin(\/|$|\:)/, category: '管理后台' },
  { pattern: /\.dxxz(\/|$|\:)/, category: '党政系统' },
]

const SENSITIVE_TLDS = [
  'gov', 'gov.cn', 'gov.hk', 'gov.tw',
  'mil', 'mil.cn',
  'edu.cn', 'ac.cn',
  'bank', 'bank.cn',
  'corp', 'internal', 'intranet', 'lan', 'local'
]

const SENSITIVE_PATH_PREFIXES = [
  '/admin', '/manage', '/dashboard', '/console',
  '/internal', '/intranet', '/oa', '/erp',
  '/sso', '/login/admin', '/cms/admin',
  '/wp-admin', '/administrator',
  '/api/internal', '/api/admin'
]

const SENSITIVE_IP_RANGES = [
  { cidr: '10.0.0.0', mask: 8, category: '私有A类地址 — 企业内网' },
  { cidr: '172.16.0.0', mask: 12, category: '私有B类地址 — 企业内网' },
  { cidr: '192.168.0.0', mask: 16, category: '私有C类地址 — 家庭/办公网络' },
  { cidr: '127.0.0.0', mask: 8, category: '本地回环地址' },
  { cidr: '169.254.0.0', mask: 16, category: '链路本地地址' },
  { cidr: '100.64.0.0', mask: 10, category: '运营商级NAT地址 — 内部网络' },
  { cidr: '0.0.0.0', mask: 8, category: '保留地址' },
  { cidr: '224.0.0.0', mask: 4, category: '组播地址 — 内部网络' },
  { cidr: '240.0.0.0', mask: 4, category: '保留地址 — 内部网络' },
]

export function isSensitiveUrl(url, customPatterns = [])
{
  if(!url)
  {
    return { sensitive: false, reason: null }
  }

  let hostname, pathname

  try
  {
    const parsed = new URL(url)
    hostname = parsed.hostname
    pathname = parsed.pathname
  }
  catch(e)
  {
    hostname = url
    pathname = ''
  }

  for(const range of SENSITIVE_IP_RANGES)
  {
    if(isIpInRange(hostname, range))
    {
      return { sensitive: true, reason: `内网IP地址 · ${range.category}` }
    }
  }

  for(const pattern of BUILTIN_SENSITIVE_PATTERNS)
  {
    if(pattern.pattern.test(hostname))
    {
      return { sensitive: true, reason: pattern.category }
    }
  }

  for(const prefix of SENSITIVE_PATH_PREFIXES)
  {
    if(pathname.toLowerCase().startsWith(prefix))
    {
      return { sensitive: true, reason: `敏感路径: ${prefix}` }
    }
  }

  if(hostname === 'localhost')
  {
    return { sensitive: true, reason: '本地开发服务 (localhost)' }
  }

  for(const tld of SENSITIVE_TLDS)
  {
    if(hostname.endsWith('.' + tld))
    {
      return { sensitive: true, reason: `敏感顶级域: .${tld}` }
    }
  }

  for(const customPattern of customPatterns)
  {
    try
    {
      const regex = new RegExp(customPattern, 'i')
      if(regex.test(hostname) || regex.test(url))
      {
        return { sensitive: true, reason: `用户自定义规则: ${customPattern}` }
      }
    }
    catch(e)
    {
      console.warn(`Invalid custom privacy pattern: ${customPattern}`)
    }
  }

  return { sensitive: false, reason: null }
}

function isIpInRange(hostname, range)
{
  const ip = parseIpV4(hostname)
  if(ip === null)
  {
    return false
  }

  const rangeIp = parseIpV4(range.cidr)
  if(rangeIp === null)
  {
    return false
  }

  const mask = ~((1 << (32 - range.mask)) - 1)
  return (ip & mask) === (rangeIp & mask)
}

function parseIpV4(str)
{
  const parts = str.split('.')
  if(parts.length !== 4)
  {
    return null
  }
  let result = 0
  for(let i = 0; i < 4; i++)
  {
    const num = parseInt(parts[i], 10)
    if(isNaN(num) || num < 0 || num > 255)
    {
      return null
    }
    result = (result << 8) | num
  }
  return result >>> 0
}

export function getSensitiveCategories()
{
  const categories = new Set()
  for(const pattern of BUILTIN_SENSITIVE_PATTERNS)
  {
    categories.add(pattern.category)
  }
  for(const range of SENSITIVE_IP_RANGES)
  {
    categories.add(range.category)
  }
  return Array.from(categories).sort()
}
