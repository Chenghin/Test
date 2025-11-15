'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

interface Course {
  id: string
  name: string
  code: string
}

export default function AdminCourseActions({ course }: { course: Course }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  const handleDelete = async () => {
    if (!confirm(`确定要删除课程 "${course.name}" 吗？此操作将删除所有相关数据，不可恢复。`)) {
      return
    }

    setLoading(true)
    try {
      const response = await fetch(`/api/courses/${course.id}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        router.refresh()
      } else {
        const data = await response.json()
        alert(data.error || '删除失败')
      }
    } catch (error) {
      alert('删除失败，请重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex gap-2">
      <Link
        href={`/courses/${course.id}`}
        className="text-black hover:text-primary-900"
      >
        查看
      </Link>
      <Link
        href={`/courses/${course.id}/edit`}
        className="text-blue-600 hover:text-blue-900"
      >
        编辑
      </Link>
      <button
        onClick={handleDelete}
        disabled={loading}
        className="text-red-600 hover:text-red-900 disabled:opacity-50"
      >
        {loading ? '删除中...' : '删除'}
      </button>
    </div>
  )
}

