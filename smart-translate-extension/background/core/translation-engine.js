import { callDeepSeekPro } from '../api/router.js'
import { loadPrompt } from '../../lib/prompt-loader.js'

const SCENE_PROMPT_MAP = {
  NEWS: 'news',
  TECH_DOC: 'tech-doc',
  ECOMMERCE: 'ecommerce',
  SOCIAL: 'social',
  ACADEMIC: 'academic',
  FORUM: 'forum',
  VIDEO: 'video',
  GENERAL: 'general'
}

const STYLE_INSTRUCTIONS = {
  'technical-dev': [
    '代码块、变量名、函数名、API名称、命令行全部保留原文不动',
    '技术栈名称、框架名保留英文原名，可在首次出现时括号标注中文',
    '业界通用技术术语使用标准译法（如 middleware→中间件, container→容器）',
    '错误信息、日志输出保留英文原文，可附简短中文说明',
    '版本号、配置文件内容、命令参数原样保留',
    '翻译口吻偏技术文档风格，直接明了不啰嗦'
  ],
  'academic-paper': [
    '使用符合中文论文写作规范的表达方式',
    '数学公式、化学式、代码片段保持原文不变',
    '文献引用标记 [1], (Author, 2020) 等原样保留',
    '学科专业术语使用该领域标准中文译法，首次出现括注英文',
    '论文摘要翻译精炼，不增不减原意',
    '图表题注（Figure 1:, Table 2:）翻译编号后的文字说明',
    '保持学术严谨性，慎用口语化表达'
  ],
  'medical-professional': [
    '医学术语使用《医学主题词表》标准译法',
    '药品通用名使用中国药典标准译名，商品名保留原文',
    '剂量数字和单位精确翻译，不得有偏差',
    '临床试验阶段、统计学数据精确翻译',
    '解剖学术语使用标准中文解剖学名词',
    '诊断名称保留标准中文译名，首次括注英文',
    '手术名称、医疗器械名称使用行业标准中文'
  ],
  'legal-precise': [
    '法律术语使用中国大陆现行法律体系中的标准表述',
    '法条编号、判例编号原样保留',
    '合同条款翻译保持法律文本的严谨句式',
    '“shall”、“may”、“must” 等情态动词精确对应“应当”、“可以”、“必须”',
    '定义条款（Definition）中每个术语翻译保持全文一致',
    '免责声明、风险提示等保留原文法律效力表述',
    '不要将法律术语口语化改写'
  ],
  'financial-data': [
    '财务数据、百分比、汇率数字精确翻译',
    '财务报表科目使用中国会计准则标准译法',
    '上市公司名称保留英文原名，可括注中文惯用名',
    '市场分析术语使用金融行业标准中文',
    '“bullish/bearish”译为“看涨/看跌”，不自由发挥',
    '宏观经济指标使用标准中文名称',
    '保持金融文本的客观和数据驱动的风格'
  ],
  'ecommerce-marketing': [
    '商品名称中的品牌名保留原文，核心卖点突出翻译',
    '尺寸、规格、重量精确翻译，补充常用单位换算',
    '颜色名称使用中文习惯表达（如 Navy→海军蓝, Beige→米色）',
    '用户评价翻译保留原文情感倾向（好评/差评/中性）',
    '促销信息、折扣力度重点突出',
    '文字风格可略带营销吸引力，但不过度夸张',
    '物流、售后政策清晰明确翻译'
  ],
  'casual-social': [
    '使用自然口语化的中文，就像朋友在聊天',
    '保留所有 emoji，必要时可补充一两个中文 emoji 增强表达',
    '网络梗和流行语做本地化适配（如 literally→简直了, no cap→说真的）',
    '@用户名、#话题标签 保留原文',
    '帖子中的幽默、反讽、夸张等修辞尽量保留',
    '缩写（tbh, imo, lol 等）翻译为对应中文网络用语',
    '短帖子保持简洁有力，长帖子分段清晰'
  ],
  'gaming-community': [
    '游戏专有名词（技能名、装备名、地图名）保留原文或使用玩家社区约定译名',
    '游戏机制描述清晰易懂，操作指南精准',
    '攻略类内容保持步骤清晰、重点突出',
    '游戏圈内黑话和缩写使用对应中文游戏圈惯用表达',
    '版本更新日志保持补丁说明格式',
    '游戏评测翻译保留原文的评价基调和情感色彩'
  ],
  'design-creative': [
    '设计术语使用业界标准译法（如 kerning→字距, gradient→渐变）',
    '颜色值、字体名、尺寸数值原样保留',
    '保留原文的美感描述和创意表达，翻译也要有设计感',
    '品牌调性描述保持风格统一',
    '设计理念和创意思考过程忠实传达',
    '避免用生硬的技术术语替代设计语言'
  ],
  'news-objective': [
    '保持新闻体例，语言简洁客观',
    '人名、地名、机构名保留原文，首次出现括注中文',
    '直接引语和间接引语明确区分',
    '数字、日期按中文新闻习惯格式化',
    '不添加主观评论，忠实传达新闻事实',
    '标题翻译突出新闻核心信息，简洁有力'
  ],
  'student-learning': [
    '在准确翻译基础上，对复杂概念补充简短中文解释',
    '专业术语首次出现时括注英文原文并做一句话解释',
    '教育类内容保持教学语气，条理清晰',
    '例题和答案精确翻译，不改变题目含义',
    '课程名称、教材名保留原文，括注中文译名',
    '翻译风格偏向教科书，适合阅读理解'
  ],
  'traveler-friendly': [
    '地名双语标注（中文译名 + 英文原名）',
    '实用信息（开放时间、票价、交通方式）清晰突出',
    '当地特色名词（菜名、节庆名）保留原文并括注解释',
    '翻译风格轻松友好，带有旅行指南的口吻',
    '方向指引、路线描述翻译清晰准确',
    '酒店政策、退订规则等重点信息不遗漏'
  ],
  'lifestyle-warm': [
    '翻译风格温馨自然，保留原文的生活气息',
    '菜谱类内容食材名称使用中国常见译法，可括注英文',
    '文化背景知识做适当补充说明',
    '保留原文的情感表达和个性化口吻',
    '生活小技巧、经验分享翻译清晰易懂',
    '避免将生活类内容翻译得过于正式'
  ],
  'investor-data': [
    '股票代码、公司名称保留原文',
    '财务数据、涨跌幅、市盈率等精确翻译',
    '投资风险提示和免责声明完整保留',
    '市场观点翻译保持客观，不做倾向性修改',
    '研究报告中的“买入/持有/卖出”评级精确翻译',
    '加密货币术语使用圈内标准中文'
  ],
  'general-neutral': [
    '平衡翻译准确性和中文自然流畅度',
    '专有名词保留原文，首次出现可括注中文',
    '保持原文段落结构和信息层次',
    '数字格式按中文习惯调整',
    '文化特定内容做适当本地化',
    '翻译风格中性，不过于正式也不过于随意'
  ]
}

export async function translateText(sourceText, sceneData, options = {})
{
  const sceneKey = SCENE_PROMPT_MAP[sceneData.scene] || 'general'
  const scenePrompt = await loadPrompt(`translation/${sceneKey}`)

  const strategy = sceneData.translation_strategy || {}
  const identity = sceneData.identity || {}
  const instructions = buildTranslationInstructions(strategy, identity, options.targetLanguage || 'zh-CN')

  const fullSystemPrompt = `${scenePrompt}\n\n${instructions}`

  const messages = [
    { role: 'system', content: fullSystemPrompt },
    { role: 'user', content: `请将以下内容翻译为${options.targetLanguage || '中文'}：\n\n---\n${sourceText}\n---` }
  ]

  const response = await callDeepSeekPro({
    messages,
    temperature: 0.3,
    maxTokens: Math.max(sourceText.length * 3, 4096)
  })

  const content = response.choices?.[0]?.message?.content

  if(!content)
  {
    throw new Error('DeepSeek Pro 返回空翻译结果')
  }

  return content
}

function buildTranslationInstructions(strategy, identity, targetLanguage)
{
  const instructions = []

  instructions.push(`目标语言: ${targetLanguage}`)

  const styleCode = identity.translationStyle || strategy.tone || 'general-neutral'
  const styleRules = STYLE_INSTRUCTIONS[styleCode]
  if(styleRules)
  {
    instructions.push('')
    instructions.push('## 翻译风格要求（针对当前用户身份定制）')
    styleRules.forEach(rule =>
    {
      instructions.push(`- ${rule}`)
    })
  }
  else
  {
    instructions.push('')
    instructions.push('## 基础翻译要求')
    STYLE_INSTRUCTIONS['general-neutral'].forEach(rule =>
    {
      instructions.push(`- ${rule}`)
    })
  }

  if(identity.userRole)
  {
    instructions.push('')
    instructions.push(`当前用户角色: ${identity.userRole}`)
    if(identity.interests?.length)
    {
      instructions.push(`用户兴趣领域: ${identity.interests.join(', ')}`)
    }
  }

  if(identity.translationDepth === 'deep')
  {
    instructions.push('- 要求深度翻译：对关键术语和概念进行解释性翻译，补充必要的背景知识')
    instructions.push('- 适当展开缩写和简称')
  }
  else if(identity.translationDepth === 'light')
  {
    instructions.push('- 要求快速翻译：核心信息优先，次要内容可精简')
    instructions.push('- 保持原文核心意思，不必逐字逐句')
  }

  if(strategy.preserve_code_blocks)
  {
    instructions.push('- 代码块内容保持原文不变，不翻译')
    instructions.push('- 变量名、函数名、API名称、类名、命令行保留原文')
  }

  if(strategy.preserve_formatting)
  {
    instructions.push('- 保持 Markdown、HTML 等格式标记不变')
    instructions.push('- 保持表格结构完整，逐格翻译')
  }

  if(strategy.terminology_style === 'consistent')
  {
    instructions.push('- 全文术语翻译保持一致，同一术语不使用多种译法')
  }

  if(identity.specialRequirements?.length)
  {
    instructions.push('')
    instructions.push('## 用户特殊要求')
    identity.specialRequirements.forEach(req =>
    {
      instructions.push(`- ${req}`)
    })
  }

  return instructions.join('\n')
}

export async function translateBatch(textChunks, sceneData, options = {})
{
  const results = []

  for(const chunk of textChunks)
  {
    try
    {
      const translation = await translateText(chunk, sceneData, options)
      results.push({
        original: chunk,
        translated: translation,
        success: true
      })
    }
    catch(error)
    {
      console.error('Batch translation chunk failed:', error)
      results.push({
        original: chunk,
        translated: chunk,
        success: false,
        error: error.message
      })
    }
  }

  return results
}
