import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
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
    if (!session?.user || session.user.role !== 'STUDENT') {
      return NextResponse.json({ error: '未授权' }, { status: 401 })
    }

    const studentId = session.user.id

    // 获取学生的学习数据
    const [submissions, enrollments, activities] = await Promise.all([
      prisma.submission.findMany({
        where: { studentId },
        include: {
          activity: {
            select: { title: true, type: true, course: { select: { name: true } } },
          },
        },
        orderBy: { submittedAt: 'desc' },
        take: 20,
      }),
      prisma.enrollment.findMany({
        where: { studentId },
        include: {
          course: { select: { name: true, code: true } },
        },
      }),
      prisma.activity.findMany({
        where: {
          course: {
            enrollments: {
              some: { studentId },
            },
          },
          status: 'ACTIVE',
        },
        include: {
          course: { select: { name: true } },
        },
        take: 10,
      }),
    ])

    const avgScore =
      submissions.filter((s) => s.score !== null).length > 0
        ? submissions
            .filter((s) => s.score !== null)
            .reduce((sum, s) => sum + (s.score || 0), 0) /
          submissions.filter((s) => s.score !== null).length
        : null

    const completionRate =
      activities.length > 0
        ? (submissions.length / activities.length) * 100
        : 0

    const prompt = `作为教育AI助手，请分析以下学生的学习情况并给出个性化建议：

学生数据：
- 已选课程数：${enrollments.length}
- 已提交作业数：${submissions.length}
- 平均分数：${avgScore !== null ? avgScore.toFixed(1) : '暂无评分'}
- 完成率：${completionRate.toFixed(1)}%
- 进行中的活动数：${activities.length}

最近提交的活动：
${submissions.slice(0, 5).map((s, i) => `${i + 1}. ${s.activity.title} (${s.activity.course.name}) - 分数: ${s.score !== null ? s.score : '未评分'}`).join('\n')}

请用中文回答，格式如下：
1. 学习表现总结（2-3句话）
2. 需要加强的方面（列出2-3点）
3. 具体建议（3-4条实用建议）
回答要简洁、具体、有针对性。`

    // 获取AI客户端（每次请求时动态获取，确保环境变量正确）
    const openai = getOpenAIClient()
    
    if (!openai) {
      console.error('AI client not initialized. GITHUB_TOKEN:', !!process.env.GITHUB_TOKEN, 'OPENAI_API_KEY:', !!process.env.OPENAI_API_KEY)
      return NextResponse.json(
        { error: 'AI 服务未配置，请设置 OPENAI_API_KEY 或 GITHUB_TOKEN' },
        { status: 503 }
      )
    }

    console.log('Calling AI service with model:', DEFAULT_MODEL)
    const startTime = Date.now()

    // 调用AI服务，增加超时时间到30秒
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('AI服务响应超时，请稍后重试')), 30000)
    )

    const completionPromise = openai.chat.completions.create({
      model: DEFAULT_MODEL,
      messages: [
        {
          role: 'system',
          content: '你是一个专业的教育AI助手，擅长分析学生学习情况并提供个性化建议。',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.7,
      max_tokens: 800,
    })

    try {
      const completion = await Promise.race([completionPromise, timeoutPromise]) as any
      const elapsed = Date.now() - startTime
      console.log('AI service responded in', elapsed, 'ms')
      const analysis = completion.choices[0]?.message?.content || '无法生成分析'
      return NextResponse.json({ analysis })
    } catch (raceError: any) {
      const elapsed = Date.now() - startTime
      console.error('AI service error after', elapsed, 'ms:', raceError.message)
      throw raceError
    }
  } catch (error: any) {
    console.error('Student analysis error:', error)
    const errorMessage = error?.message || '分析失败，请稍后再试'
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    )
  }
}

