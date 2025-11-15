import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { groupSimilarAnswers } from '@/lib/ai'

// POST /api/activities/[id]/group-answers - 使用 AI 分组答案
export async function POST(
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
      where: {
        id: activityId,
        course: {
          OR: [
            { teacherId: session.user.id },
            { creatorId: session.user.id },
          ],
        },
      },
      include: {
        submissions: {
          include: {
            student: {
              select: { id: true, name: true },
            },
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

    // 提取答案文本
    const answers = activity.submissions.map((submission) => {
      const content = submission.content as any
      return content.answer || content.text || JSON.stringify(content)
    })

    if (answers.length === 0) {
      return NextResponse.json(
        { error: '没有可分组的答案' },
        { status: 400 }
      )
    }

    // 使用 AI 分组
    const grouped = await groupSimilarAnswers(answers, activity.type)

    // 创建答案组
    const groups = []
    for (const groupData of grouped.groups) {
      const group = await prisma.answerGroup.create({
        data: {
          activityId: activityId,
          label: groupData.label,
          summary: groupData.summary,
        },
      })

      // 将提交关联到组
      for (const index of groupData.answerIndices) {
        if (index < activity.submissions.length) {
          await prisma.submission.update({
            where: { id: activity.submissions[index].id },
            data: { groupId: group.id },
          })
        }
      }

      groups.push({
        ...group,
        submissionCount: groupData.answerIndices.length,
      })
    }

    return NextResponse.json({
      message: '答案分组完成',
      groups,
    })
  } catch (error) {
    console.error('Error grouping answers:', error)
    return NextResponse.json(
      { error: '答案分组失败' },
      { status: 500 }
    )
  }
}

