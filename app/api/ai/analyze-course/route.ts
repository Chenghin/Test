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
    if (!session?.user || (session.user.role !== 'TEACHER' && session.user.role !== 'ADMIN')) {
      return NextResponse.json({ error: '未授权' }, { status: 401 })
    }

    const { courseId } = await request.json()

    // 如果没有提供courseId，获取教师的第一个课程
    let targetCourseId = courseId
    if (!targetCourseId) {
      const teacherCourses = await prisma.course.findMany({
        where: {
          OR: [
            { teacherId: session.user.id },
            { creatorId: session.user.id },
          ],
        },
        take: 1,
        orderBy: { createdAt: 'desc' },
      })
      if (teacherCourses.length === 0) {
        return NextResponse.json({ error: '您还没有创建任何课程' }, { status: 400 })
      }
      targetCourseId = teacherCourses[0].id
    }

    // 获取课程数据
    const [course, activities, enrollments, submissions] = await Promise.all([
      prisma.course.findUnique({
        where: { id: targetCourseId },
        include: {
          teacher: { select: { name: true } },
        },
      }),
      prisma.activity.findMany({
        where: { courseId: targetCourseId },
        include: {
          _count: { select: { submissions: true } },
        },
      }),
      prisma.enrollment.findMany({
        where: { courseId: targetCourseId },
      }),
      prisma.submission.findMany({
        where: {
          activity: { courseId: targetCourseId },
        },
        include: {
          activity: { select: { title: true, type: true } },
        },
      }),
    ])

    if (!course) {
      return NextResponse.json({ error: '课程不存在' }, { status: 404 })
    }

    // 检查权限
    if (session.user.role !== 'ADMIN' && course.teacherId !== session.user.id && course.creatorId !== session.user.id) {
      return NextResponse.json({ error: '无权访问此课程' }, { status: 403 })
    }

    const participationRate =
      enrollments.length > 0 && activities.length > 0
        ? (submissions.length / (enrollments.length * activities.length)) * 100
        : 0

    const avgScore =
      submissions.filter((s) => s.score !== null).length > 0
        ? submissions
            .filter((s) => s.score !== null)
            .reduce((sum, s) => sum + (s.score || 0), 0) /
          submissions.filter((s) => s.score !== null).length
        : null

    const prompt = `作为教育AI助手，请分析以下课程的教学效果并给出改进建议：

课程信息：
- 课程名称：${course.name} (${course.code})
- 教师：${course.teacher.name}
- 学生数：${enrollments.length}
- 活动数：${activities.length}
- 总提交数：${submissions.length}
- 参与率：${participationRate.toFixed(1)}%
- 平均分数：${avgScore !== null ? avgScore.toFixed(1) : '暂无评分'}

活动详情：
${activities.map((a, i) => `${i + 1}. ${a.title} (${a.type}) - 提交数: ${a._count.submissions}/${enrollments.length}`).join('\n')}

请用中文回答，格式如下：
1. 课程效果总结（2-3句话）
2. 优势分析（列出2-3点）
3. 需要改进的方面（列出2-3点）
4. 具体建议（3-4条实用建议）
回答要专业、具体、可操作。`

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
          content: '你是一个专业的教育AI助手，擅长分析课程教学效果并提供改进建议。',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.7,
      max_tokens: 1000,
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
    console.error('Course analysis error:', error)
    const errorMessage = error?.message || '分析失败，请稍后再试'
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    )
  }
}

