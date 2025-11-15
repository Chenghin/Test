import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'

// GET /api/activities/[id] - 获取单个活动详情
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) {
      return NextResponse.json({ error: '未授权' }, { status: 401 })
    }

    const activityId = params.id

    const activity = await prisma.activity.findFirst({
      where: {
        id: activityId,
        OR: [
          {
            course: {
              OR: [
                { teacherId: session.user.id },
                { creatorId: session.user.id },
              ],
            },
          },
          {
            course: {
              enrollments: {
                some: {
                  studentId: session.user.id,
                },
              },
            },
          },
        ],
      },
      include: {
        creator: {
          select: { id: true, name: true, email: true },
        },
        course: {
          select: { id: true, name: true, code: true },
        },
        submissions: {
          include: {
            student: {
              select: { id: true, name: true, email: true, studentId: true },
            },
            group: {
              select: { id: true, label: true, summary: true },
            },
          },
        },
        groups: {
          include: {
            _count: {
              select: { submissions: true },
            },
          },
        },
        _count: {
          select: {
            submissions: true,
          },
        },
      },
    })

    if (!activity) {
      return NextResponse.json(
        { error: '活动不存在或无权访问' },
        { status: 404 }
      )
    }

    // 学生只能看到自己的提交
    if (session.user.role === 'STUDENT') {
      activity.submissions = activity.submissions.filter(
        (s) => s.studentId === session.user.id
      )
    }

    return NextResponse.json(activity)
  } catch (error) {
    console.error('Error fetching activity:', error)
    return NextResponse.json(
      { error: '获取活动失败' },
      { status: 500 }
    )
  }
}

// PATCH /api/activities/[id] - 更新活动（如启动、结束）
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) {
      return NextResponse.json({ error: '未授权' }, { status: 401 })
    }

    if (session.user.role !== 'TEACHER' && session.user.role !== 'ADMIN') {
      return NextResponse.json(
        { error: '只有教师可以更新活动' },
        { status: 403 }
      )
    }

    const activityId = params.id
    const body = await request.json()

    // 检查活动权限
    const existingActivity = await prisma.activity.findFirst({
      where: {
        id: activityId,
        course: session.user.role === 'ADMIN'
          ? undefined
          : {
              OR: [
                { teacherId: session.user.id },
                { creatorId: session.user.id },
              ],
            },
      },
    })

    if (!existingActivity) {
      return NextResponse.json(
        { error: '活动不存在或无权访问' },
        { status: 404 }
      )
    }

    const updateData: any = {}

    if (body.status) {
      updateData.status = body.status
      if (body.status === 'ACTIVE') {
        updateData.startedAt = new Date()
      } else if (body.status === 'COMPLETED') {
        updateData.endedAt = new Date()
      }
    }

    if (body.settings) {
      updateData.settings = body.settings
    }

    if (body.title) {
      updateData.title = body.title
    }

    if (body.description !== undefined) {
      updateData.description = body.description
    }

    const activity = await prisma.activity.update({
      where: { id: activityId },
      data: updateData,
      include: {
        creator: {
          select: { id: true, name: true, email: true },
        },
        course: {
          select: { id: true, name: true, code: true },
        },
      },
    })

    return NextResponse.json(activity)
  } catch (error) {
    console.error('Error updating activity:', error)
    return NextResponse.json(
      { error: '更新活动失败' },
      { status: 500 }
    )
  }
}

// DELETE /api/activities/[id] - 删除活动
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) {
      return NextResponse.json({ error: '未授权' }, { status: 401 })
    }

    const activityId = params.id

        // 检查活动权限
        const activity = await prisma.activity.findFirst({
          where: session.user.role === 'ADMIN'
            ? { id: activityId } // 管理员可以删除任何活动
            : {
                id: activityId,
                OR: [
                  { creatorId: session.user.id },
                  {
                    course: {
                      OR: [
                        { teacherId: session.user.id },
                        { creatorId: session.user.id },
                      ],
                    },
                  },
                ],
              },
        })

    if (!activity) {
      return NextResponse.json(
        { error: '活动不存在或无权访问' },
        { status: 404 }
      )
    }

    await prisma.activity.delete({
      where: { id: activityId },
    })

    return NextResponse.json({ message: '活动已删除' })
  } catch (error) {
    console.error('Error deleting activity:', error)
    return NextResponse.json(
      { error: '删除活动失败' },
      { status: 500 }
    )
  }
}
