import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import OpenAI from 'openai'

// 动态获取AI客户端，确保环境变量正确加载
function getOpenAIClient() {
  const OPENAI_API_KEY = process.env.OPENAI_API_KEY
  const GITHUB_TOKEN = process.env.GITHUB_TOKEN
  const GITHUB_ENDPOINT = process.env.GITHUB_LLM_ENDPOINT || 'https://models.github.ai/inference'
  
  // 优先使用GitHub Copilot API（如果配置了GITHUB_TOKEN）
  if (GITHUB_TOKEN) {
    return new OpenAI({
      baseURL: GITHUB_ENDPOINT,
      apiKey: GITHUB_TOKEN,
    })
  }
  
  // 其次使用OpenAI API（如果配置了OPENAI_API_KEY且不是GitHub token）
  if (OPENAI_API_KEY && !OPENAI_API_KEY.startsWith('github_pat_')) {
    return new OpenAI({ apiKey: OPENAI_API_KEY })
  }
  
  // 如果OPENAI_API_KEY是GitHub token，也使用GitHub Copilot API
  if (OPENAI_API_KEY && OPENAI_API_KEY.startsWith('github_pat_')) {
    return new OpenAI({
      baseURL: GITHUB_ENDPOINT,
      apiKey: OPENAI_API_KEY,
    })
  }
  
  return null
}

const DEFAULT_MODEL = process.env.GITHUB_LLM_MODEL || 'gpt-4o-mini'

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) {
      return NextResponse.json({ error: '未授权' }, { status: 401 })
    }

    const { message } = await request.json()

    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: '消息不能为空' }, { status: 400 })
    }

    // 获取AI客户端（每次请求时动态获取，确保环境变量正确）
    const openai = getOpenAIClient()
    
    if (!openai) {
      return NextResponse.json(
        { error: 'AI 服务未配置，请设置 OPENAI_API_KEY 或 GITHUB_TOKEN' },
        { status: 503 }
      )
    }

    const completion = await openai.chat.completions.create({
      model: DEFAULT_MODEL,
      messages: [
        {
          role: 'system',
          content: '你是一个友好的AI助手，帮助用户解答问题。回答要简洁明了，用中文回答。',
        },
        { role: 'user', content: message },
      ],
      temperature: 0.7,
      max_tokens: 500,
    })

    const response = completion.choices[0]?.message?.content || '抱歉，我无法回答这个问题。'

    return NextResponse.json({ response })
  } catch (error) {
    console.error('AI chat error:', error)
    return NextResponse.json(
      { error: 'AI 服务错误' },
      { status: 500 }
    )
  }
}

