import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { prisma } from '@/lib/prisma'

export default async function AdminReportsPage() {
  const session = await getServerSession(authOptions)

  if (!session?.user || session.user.role !== 'ADMIN') {
    redirect('/dashboard')
  }

  // 获取系统统计
  const [
    totalUsers,
    totalTeachers,
    totalStudents,
    totalCourses,
    totalActivities,
    totalSubmissions,
    recentUsers,
    recentCourses,
    topCourses,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: 'TEACHER' } }),
    prisma.user.count({ where: { role: 'STUDENT' } }),
    prisma.course.count(),
    prisma.activity.count(),
    prisma.submission.count(),
    prisma.user.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    }),
    prisma.course.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: {
        teacher: { select: { name: true } },
        _count: { select: { enrollments: true, activities: true } },
      },
    }),
    prisma.course.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: {
        teacher: { select: { name: true } },
        _count: { select: { enrollments: true, activities: true } },
      },
    }),
  ])

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-sm border-b">
        <div className="container mx-auto px-4 py-4">
          <div className="flex justify-between items-center">
            <Link href="/admin/dashboard" className="text-2xl font-bold text-gray-900">
              PolyU 学习平台
            </Link>
            <Link
              href="/admin/dashboard"
              className="text-gray-600 hover:text-gray-900"
            >
              返回管理员面板
            </Link>
          </div>
        </div>
      </nav>

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">系统报告</h1>
          <p className="text-gray-600">系统使用情况和统计分析</p>
        </div>

        {/* 总体统计 */}
        <div className="grid md:grid-cols-3 lg:grid-cols-6 gap-6 mb-8">
          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-sm font-medium text-gray-500 mb-2">总用户数</h3>
            <p className="text-3xl font-bold text-black">{totalUsers}</p>
          </div>
          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-sm font-medium text-gray-500 mb-2">教师数</h3>
            <p className="text-3xl font-bold text-blue-600">{totalTeachers}</p>
          </div>
          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-sm font-medium text-gray-500 mb-2">学生数</h3>
            <p className="text-3xl font-bold text-green-600">{totalStudents}</p>
          </div>
          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-sm font-medium text-gray-500 mb-2">课程数</h3>
            <p className="text-3xl font-bold text-gray-600">{totalCourses}</p>
          </div>
          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-sm font-medium text-gray-500 mb-2">活动数</h3>
            <p className="text-3xl font-bold text-yellow-600">{totalActivities}</p>
          </div>
          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-sm font-medium text-gray-500 mb-2">提交数</h3>
            <p className="text-3xl font-bold text-gray-600">{totalSubmissions}</p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* 最近注册用户 */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">最近注册用户</h2>
            {recentUsers.length === 0 ? (
              <p className="text-gray-500">暂无用户</p>
            ) : (
              <div className="space-y-3">
                {recentUsers.map((user) => (
                  <div key={user.id} className="flex justify-between items-center border-b pb-3 last:border-0">
                    <div>
                      <p className="font-medium text-gray-900">{user.name}</p>
                      <p className="text-sm text-gray-500">{user.email}</p>
                    </div>
                    <span
                      className={`px-2 py-1 text-xs rounded-full ${
                        user.role === 'ADMIN'
                          ? 'bg-red-100 text-red-700'
                          : user.role === 'TEACHER'
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-green-100 text-green-700'
                      }`}
                    >
                      {user.role === 'ADMIN' ? '管理员' : user.role === 'TEACHER' ? '教师' : '学生'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 最近创建课程 */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">最近创建课程</h2>
            {recentCourses.length === 0 ? (
              <p className="text-gray-500">暂无课程</p>
            ) : (
              <div className="space-y-3">
                {recentCourses.map((course) => (
                  <Link
                    key={course.id}
                    href={`/courses/${course.id}`}
                    className="block border-b pb-3 last:border-0 hover:bg-gray-50 p-2 rounded"
                  >
                    <p className="font-medium text-gray-900">{course.name}</p>
                    <p className="text-sm text-gray-500">{course.code} - {course.teacher.name}</p>
                    <p className="text-xs text-gray-400 mt-1">
                      学生: {course._count.enrollments} | 活动: {course._count.activities}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

