import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { prisma } from '@/lib/prisma'

export default async function AdminDashboardPage() {
  const session = await getServerSession(authOptions)

  if (!session?.user || session.user.role !== 'ADMIN') {
    redirect('/dashboard')
  }

  // 统计信息已移至各个子页面显示

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-sm border-b">
        <div className="container mx-auto px-4 py-4">
          <div className="flex justify-between items-center">
            <Link href="/dashboard" className="text-2xl font-bold text-gray-900">
              PolyU 学习平台
            </Link>
            <div className="flex items-center gap-4">
              <span className="text-gray-600">{session.user.name}</span>
              <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-sm">
                管理员
              </span>
            </div>
          </div>
        </div>
      </nav>

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">管理员仪表板</h1>
          <p className="text-gray-600">系统管理和监控</p>
        </div>

        {/* 快速操作 */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Link
            href="/admin/users"
            className="bg-white rounded-lg shadow p-6 hover:shadow-lg transition-shadow"
          >
            <h3 className="text-lg font-semibold text-gray-900 mb-2">用户管理</h3>
            <p className="text-gray-600 text-sm">管理所有用户（教师、学生、管理员）</p>
          </Link>
          <Link
            href="/admin/courses"
            className="bg-white rounded-lg shadow p-6 hover:shadow-lg transition-shadow"
          >
            <h3 className="text-lg font-semibold text-gray-900 mb-2">课程管理</h3>
            <p className="text-gray-600 text-sm">查看和管理所有课程</p>
          </Link>
          <Link
            href="/admin/activities"
            className="bg-white rounded-lg shadow p-6 hover:shadow-lg transition-shadow"
          >
            <h3 className="text-lg font-semibold text-gray-900 mb-2">活动管理</h3>
            <p className="text-gray-600 text-sm">查看和管理所有学习活动</p>
          </Link>
          <Link
            href="/admin/reports"
            className="bg-white rounded-lg shadow p-6 hover:shadow-lg transition-shadow"
          >
            <h3 className="text-lg font-semibold text-gray-900 mb-2">系统报告</h3>
            <p className="text-gray-600 text-sm">查看系统使用情况和统计</p>
          </Link>
        </div>
      </main>
    </div>
  )
}

