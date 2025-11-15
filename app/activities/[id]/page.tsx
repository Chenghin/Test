import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import ActivityView from './activity-view'

export default async function ActivityPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await getServerSession(authOptions)

  if (!session?.user) {
    redirect('/auth/login')
  }

  const { id: activityId } = await params
  const user = session.user
  const role = user.role

  // 获取活动详情
  const whereCondition: any = { id: activityId }
  
  if (role === 'ADMIN') {
    // 管理员可以看到所有活动
    whereCondition.id = activityId
  } else if (role === 'TEACHER') {
    whereCondition.OR = [
      { creatorId: user.id },
      {
        course: {
          OR: [
            { teacherId: user.id },
            { creatorId: user.id },
          ],
        },
      },
    ]
  } else {
    // 学生只能看到自己课程的活动
    whereCondition.course = {
      enrollments: {
        some: {
          studentId: user.id,
        },
      },
    }
  }

  const activity = await prisma.activity.findFirst({
    where: whereCondition,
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
    redirect('/courses')
  }

  const isTeacher = role === 'TEACHER' || role === 'ADMIN'
  const isStudent = role === 'STUDENT'

  // 学生只能看到自己的提交
  if (isStudent) {
    activity.submissions = activity.submissions.filter(
      (s) => s.studentId === user.id
    )
  }

  // 转换 Date 为 string 以匹配组件类型
  const activityForView = {
    ...activity,
    submissions: activity.submissions.map((s) => ({
      ...s,
      submittedAt: s.submittedAt.toISOString(),
    })),
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-sm border-b">
        <div className="container mx-auto px-4 py-4">
          <div className="flex justify-between items-center">
            <Link href="/dashboard" className="text-2xl font-bold text-gray-900">
              PolyU 学习平台
            </Link>
            <div className="flex items-center gap-4">
              <Link
                href={`/courses/${activity.course.id}`}
                className="text-gray-600 hover:text-gray-900"
              >
                返回课程
              </Link>
              <span className="text-gray-600">{user.name}</span>
            </div>
          </div>
        </div>
      </nav>

      <main className="container mx-auto px-4 py-8">
        <ActivityView
          activity={activityForView as any}
          user={user}
          isTeacher={isTeacher}
          isStudent={isStudent}
        />
      </main>
    </div>
  )
}

