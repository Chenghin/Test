import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'
import { generateActivity } from '@/lib/ai'

const activitySchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  type: z.enum(['POLL', 'QUIZ', 'WORD_CLOUD', 'SHORT_ANSWER', 'MINI_GAME']),
  courseId: z.string(),
  settings: z.record(z.any()).optional(),
  useAI: z.boolean().optional(),
  aiPrompt: z.object({
    topic: z.string(),
    teachingContent: z.string().optional(),
    webResources: z.array(z.string()).optional(),
  }).optional(),
})

// GET /api/activities - 获取活动列表
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) {
      return NextResponse.json({ error: '未授权' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const courseId = searchParams.get('courseId')
    const status = searchParams.get('status')

    const where: any = {}

    if (courseId) {
      where.courseId = courseId
    }

    if (status) {
      where.status = status
    }

    // 学生只能看到自己课程的活动
    if (session.user.role === 'STUDENT') {
      where.course = {
        enrollments: {
          some: {
            studentId: session.user.id,
          },
        },
      }
    } else {
      // 教师和管理员可以看到自己课程的活动
      where.course = {
        OR: [
          { teacherId: session.user.id },
          { creatorId: session.user.id },
        ],
      }
    }

    const activities = await prisma.activity.findMany({
      where,
      include: {
        creator: {
          select: { id: true, name: true, email: true },
        },
        course: {
          select: { id: true, name: true, code: true },
        },
        _count: {
          select: {
            submissions: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    return NextResponse.json(activities)
  } catch (error) {
    console.error('Error fetching activities:', error)
    return NextResponse.json(
      { error: '获取活动失败' },
      { status: 500 }
    )
  }
}

// POST /api/activities - 创建新活动
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) {
      return NextResponse.json({ error: '未授权' }, { status: 401 })
    }

    if (session.user.role !== 'TEACHER' && session.user.role !== 'ADMIN') {
      return NextResponse.json(
        { error: '只有教师可以创建活动' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const validatedData = activitySchema.parse(body)

    // 验证课程权限
    const course = await prisma.course.findFirst({
      where: {
        id: validatedData.courseId,
        OR: [
          { teacherId: session.user.id },
          { creatorId: session.user.id },
        ],
      },
    })

    if (!course) {
      return NextResponse.json(
        { error: '课程不存在或无权访问' },
        { status: 404 }
      )
    }

    let activityData: any = {
      title: validatedData.title,
      description: validatedData.description,
      type: validatedData.type,
      courseId: validatedData.courseId,
      creatorId: session.user.id,
      settings: validatedData.settings || {},
      aiGenerated: false,
    }

    // 如果使用 AI 生成
    if (validatedData.useAI && validatedData.aiPrompt) {
      try {
        const aiGenerated = await generateActivity({
          courseName: course.name,
          topic: validatedData.aiPrompt.topic,
          activityType: validatedData.type,
          teachingContent: validatedData.aiPrompt.teachingContent,
          webResources: validatedData.aiPrompt.webResources,
        })

        activityData.title = aiGenerated.title || validatedData.title
        activityData.description = aiGenerated.description || validatedData.description
        activityData.settings = {
          ...activityData.settings,
          ...aiGenerated,
        }
        activityData.aiGenerated = true
      } catch (error) {
        console.error('AI generation error:', error)
        // 继续使用手动输入的数据
      }
    }

    const activity = await prisma.activity.create({
      data: activityData,
      include: {
        creator: {
          select: { id: true, name: true, email: true },
        },
        course: {
          select: { id: true, name: true, code: true },
        },
      },
    })

    return NextResponse.json(activity, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: '输入验证失败', details: error.errors },
        { status: 400 }
      )
    }

    console.error('Error creating activity:', error)
    return NextResponse.json(
      { error: '创建活动失败' },
      { status: 500 }
    )
  }
}

