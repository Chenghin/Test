'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

interface Activity {
  id: string
  title: string
}

export default function AdminActivityActions({ activity }: { activity: Activity }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  const handleDelete = async () => {
    if (!confirm(`确定要删除活动 "${activity.title}" 吗？此操作不可恢复。`)) {
      return
    }

    setLoading(true)
    try {
      const response = await fetch(`/api/activities/${activity.id}`, {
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
        href={`/activities/${activity.id}`}
        className="text-black hover:text-primary-900"
      >
        查看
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

