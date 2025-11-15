'use client'

import { useState } from 'react'
import Link from 'next/link'

interface Activity {
  id: string
  title: string
  description: string | null
  type: string
  status: string
  settings: any
  course: { id: string; name: string; code: string }
  creator: { id: string; name: string; email: string }
  submissions: Array<{
    id: string
    content: any
    score: number | null
    submittedAt: string
    student: { id: string; name: string; email: string; studentId: string | null }
    group: { id: string; label: string; summary: string | null } | null
  }>
  groups: Array<{
    id: string
    label: string
    summary: string | null
    _count: { submissions: number }
  }>
  _count: { submissions: number }
}

interface User {
  id: string
  name: string
  role: string
}

export default function ActivityView({
  activity,
  user,
  isTeacher,
  isStudent,
}: {
  activity: Activity
  user: User
  isTeacher: boolean
  isStudent: boolean
}) {
  const [showParticipate, setShowParticipate] = useState(isStudent && activity.status === 'ACTIVE')
  const [submissionContent, setSubmissionContent] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async () => {
    if (!submissionContent.trim()) {
      alert('请输入答案')
      return
    }

    setSubmitting(true)
    try {
      const response = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activityId: activity.id,
          content: {
            answer: submissionContent,
            type: activity.type,
          },
        }),
      })

      if (response.ok) {
        alert('提交成功！')
        setShowParticipate(false)
        window.location.reload()
      } else {
        const data = await response.json()
        alert(data.error || '提交失败')
      }
    } catch (error) {
      alert('提交失败，请重试')
    } finally {
      setSubmitting(false)
    }
  }

  const handleStartActivity = async () => {
    try {
      const response = await fetch(`/api/activities/${activity.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'ACTIVE' }),
      })

      if (response.ok) {
        window.location.reload()
      }
    } catch (error) {
      alert('启动活动失败')
    }
  }

  const handleEndActivity = async () => {
    try {
      const response = await fetch(`/api/activities/${activity.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'COMPLETED' }),
      })

      if (response.ok) {
        window.location.reload()
      }
    } catch (error) {
      alert('结束活动失败')
    }
  }

  return (
    <div>
      <div className="mb-8">
        <div className="flex justify-between items-start mb-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">{activity.title}</h1>
            <p className="text-lg text-gray-600 mb-2">
              课程: {activity.course.name} ({activity.course.code})
            </p>
            {activity.description && (
              <p className="text-gray-700 mb-4">{activity.description}</p>
            )}
          </div>
          <span
            className={`px-3 py-1 rounded-full text-sm ${
              activity.status === 'ACTIVE'
                ? 'bg-green-100 text-green-700'
                : activity.status === 'COMPLETED'
                ? 'bg-gray-100 text-gray-700'
                : 'bg-yellow-100 text-yellow-700'
            }`}
          >
            {activity.status === 'ACTIVE' ? '进行中' :
             activity.status === 'COMPLETED' ? '已完成' : '草稿'}
          </span>
        </div>

        <div className="flex gap-4 text-sm text-gray-600">
          <span>
            类型: {
              activity.type === 'POLL' ? '投票' :
              activity.type === 'QUIZ' ? '测验' :
              activity.type === 'WORD_CLOUD' ? '词云' :
              activity.type === 'SHORT_ANSWER' ? '简答题' : '小游戏'
            }
          </span>
          <span>提交数: {activity._count.submissions}</span>
          <span>创建者: {activity.creator.name}</span>
        </div>
      </div>

      {/* 教师操作 */}
      {isTeacher && (
        <div className="mb-6 flex gap-4">
          {activity.status === 'DRAFT' && (
            <button
              onClick={handleStartActivity}
              className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
            >
              启动活动
            </button>
          )}
          {activity.status === 'ACTIVE' && (
            <button
              onClick={handleEndActivity}
              className="px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
            >
              结束活动
            </button>
          )}
          <Link
            href={`/api/activities/${activity.id}/group-answers`}
            className="px-6 py-3 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors"
            onClick={async (e) => {
              e.preventDefault()
              if (!confirm('确定要使用AI分组答案吗？')) return
              try {
                const response = await fetch(`/api/activities/${activity.id}/group-answers`, {
                  method: 'POST',
                })
                if (response.ok) {
                  alert('答案分组完成！')
                  window.location.reload()
                } else {
                  alert('分组失败')
                }
              } catch (error) {
                alert('分组失败')
              }
            }}
          >
            AI分组答案
          </Link>
        </div>
      )}

      {/* 学生参与 */}
      {isStudent && activity.status === 'ACTIVE' && !activity.submissions.length && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4">参与活动</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                您的答案
              </label>
              <textarea
                value={submissionContent}
                onChange={(e) => setSubmissionContent(e.target.value)}
                rows={6}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white text-gray-900 focus:ring-2 focus:ring-black focus:border-transparent"
                placeholder="输入您的答案..."
              />
            </div>
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="px-6 py-3 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-50"
            >
              {submitting ? '提交中...' : '提交答案'}
            </button>
          </div>
        </div>
      )}

      {/* 学生已提交 */}
      {isStudent && activity.submissions.length > 0 && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4">我的提交</h2>
          {activity.submissions.map((submission) => (
            <div key={submission.id} className="border-b pb-4 mb-4 last:border-0">
              <p className="text-gray-700 mb-2">
                {typeof submission.content === 'object'
                  ? submission.content.answer || JSON.stringify(submission.content)
                  : submission.content}
              </p>
              {submission.score !== null && (
                <p className="text-sm text-gray-600">得分: {submission.score}</p>
              )}
              {submission.group && (
                <div className="mt-2 p-2 bg-blue-50 rounded">
                  <p className="text-sm font-medium text-blue-900">
                    分组: {submission.group.label}
                  </p>
                  {submission.group.summary && (
                    <p className="text-sm text-blue-700">{submission.group.summary}</p>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 教师查看所有提交 */}
      {isTeacher && activity.submissions.length > 0 && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4">所有提交 ({activity.submissions.length})</h2>
          <div className="space-y-4">
            {activity.submissions.map((submission) => (
              <div key={submission.id} className="border-b pb-4 last:border-0">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <p className="font-medium text-gray-900">{submission.student.name}</p>
                    <p className="text-sm text-gray-500">{submission.student.email}</p>
                  </div>
                  {submission.score !== null && (
                    <span className="px-2 py-1 bg-green-100 text-green-700 rounded text-sm">
                      得分: {submission.score}
                    </span>
                  )}
                </div>
                <p className="text-gray-700 mt-2">
                  {typeof submission.content === 'object'
                    ? submission.content.answer || JSON.stringify(submission.content)
                    : submission.content}
                </p>
                {submission.group && (
                  <div className="mt-2 p-2 bg-blue-50 rounded">
                    <p className="text-sm font-medium text-blue-900">
                      分组: {submission.group.label}
                    </p>
                    {submission.group.summary && (
                      <p className="text-sm text-blue-700">{submission.group.summary}</p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AI分组结果 */}
      {isTeacher && activity.groups.length > 0 && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold mb-4">AI分组结果</h2>
          <div className="space-y-4">
            {activity.groups.map((group) => (
              <div key={group.id} className="border border-gray-200 rounded-lg p-4">
                <h3 className="font-semibold text-gray-900 mb-2">{group.label}</h3>
                {group.summary && (
                  <p className="text-sm text-gray-600 mb-2">{group.summary}</p>
                )}
                <p className="text-sm text-gray-500">
                  包含 {group._count.submissions} 个答案
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

