const { getCourses, getCourseCatalogs, getCourseCheckins, getReports, submitCourseCheckIn, submitCourseCheckOut } = require('../../utils/service')
const { ensurePageAccess, getCurrentUser } = require('../../utils/auth')

const COMMON_STATUS_TABS = [
  { key: 'all', label: '全部' },
  { key: 'upcoming', label: '待开始' },
  { key: 'ongoing', label: '进行中' },
  { key: 'completed', label: '已结束' }
]

const TEACHER_STATUS_TABS = [
  { key: 'all', label: '全部' },
  { key: 'pending', label: '审核中' },
  { key: 'upcoming', label: '待开始' },
  { key: 'ongoing', label: '进行中' },
  { key: 'completed', label: '已结束' },
  { key: 'rejected', label: '已驳回' }
]

function getSettledValue(result, fallback = []) {
  if (!result || result.status !== 'fulfilled') {
    return fallback
  }
  return result.value
}

function getSettledReason(result, fallback = '接口请求失败') {
  if (!result || result.status !== 'rejected') {
    return ''
  }
  return (result.reason && result.reason.message) || fallback
}

Page({
  data: {
    currentUser: null,
    allCourses: [],
    courses: [],
    courseCatalogs: [],
    heroSubtitle: '课程安排',
    canManageCourses: false,
    primaryActionLabel: '发布课程',
    showScheduleAction: false,
    showApprovalAction: false,
    secondaryActionLabel: '课程排课',
    statusTabs: COMMON_STATUS_TABS,
    activeStatus: 'all',
    courseSectionTitle: '课程列表'
  },

  onShow() {
    const currentUser = ensurePageAccess()
    if (!currentUser) {
      return
    }
    const isCourseManager = ['teacher', 'admin', 'superAdmin'].includes(currentUser.role)
    const isAdminLike = ['admin', 'superAdmin'].includes(currentUser.role)
    this.setData({
      currentUser,
      canManageCourses: isCourseManager,
      primaryActionLabel: isAdminLike ? '创建课程' : '发布课程',
      showScheduleAction: isCourseManager,
      showApprovalAction: currentUser.role === 'teacher',
      secondaryActionLabel: currentUser.role === 'teacher' ? '申请排课' : '课程排课',
      statusTabs: currentUser.role === 'teacher' ? TEACHER_STATUS_TABS : COMMON_STATUS_TABS,
      courseSectionTitle: currentUser.role === 'teacher' ? '我的课表' : '课程列表'
    })
    this.loadData()
  },

  async loadData() {
    const currentUser = getCurrentUser()
    try {
      const results = await Promise.allSettled([
        getCourses(),
        getCourseCheckins(),
        getReports(),
        currentUser.role === 'teacher' ? getCourseCatalogs() : Promise.resolve([])
      ])

      const courses = getSettledValue(results[0], [])
      const checkins = getSettledValue(results[1], [])
      const reports = getSettledValue(results[2], [])
      const catalogs = getSettledValue(results[3], [])
      const failureMessages = [
        results[0].status === 'rejected' ? `课程列表：${getSettledReason(results[0], '加载失败')}` : '',
        results[1].status === 'rejected' ? `签到记录：${getSettledReason(results[1], '加载失败')}` : '',
        results[2].status === 'rejected' ? `实验报告：${getSettledReason(results[2], '加载失败')}` : '',
        results[3].status === 'rejected' ? `课程档案：${getSettledReason(results[3], '加载失败')}` : ''
      ].filter(Boolean)

      const mapped = courses.map((course) => ({
        ...course,
        signedIn: checkins.some((item) => item.courseId === course.id && item.userId === currentUser.id && item.signInAt),
        signedOut: checkins.some((item) => item.courseId === course.id && item.userId === currentUser.id && item.signOutAt),
        reportSubmitted: reports.some((item) => item.courseId === course.id && item.userId === currentUser.id),
        signedCount: checkins.filter((item) => item.courseId === course.id && item.signInAt).length,
        signedOutCount: checkins.filter((item) => item.courseId === course.id && item.signOutAt).length,
        reportCount: reports.filter((item) => item.courseId === course.id).length,
        canManageActions: !['pending', 'rejected'].includes(course.status),
        scheduleSummary: course.scheduleText || `${course.date} ${course.timeSlot}`,
        reviewRemarkText: course.reviewRemark || course.requestRemark || '',
        statusLabel: course.statusText || '待安排'
      }))
      const heroSubtitleMap = {
        student: '查看实验课程、完成签到签退并提交实验报告。',
        teacher: '我的课程库与课表',
        admin: '创建课程、全局查看签到统计与成绩管理。',
        superAdmin: '创建课程、全局查看签到统计与成绩管理。'
      }
      this.setData({
        allCourses: mapped,
        courseCatalogs: catalogs.map((item) => ({
          ...item,
          projectCount: (item.experimentProjects || []).length
        })),
        heroSubtitle: heroSubtitleMap[currentUser.role] || '查看实验课程安排。'
      }, () => {
        this.applyFilter()
      })

      if (failureMessages.length) {
        wx.showToast({
          title: `部分数据未加载：${failureMessages[0]}`,
          icon: 'none',
          duration: 2500
        })
      }
    } catch (error) {
      wx.showToast({ title: error.message || '加载课程失败', icon: 'none' })
    }
  },

  applyFilter() {
    const { activeStatus, allCourses } = this.data
    const courses = activeStatus === 'all'
      ? allCourses
      : allCourses.filter((item) => item.status === activeStatus)
    this.setData({ courses })
  },

  changeStatus(event) {
    this.setData({
      activeStatus: event.currentTarget.dataset.status
    }, () => {
      this.applyFilter()
    })
  },

  async signIn(event) {
    const id = event.currentTarget.dataset.id
    try {
      await submitCourseCheckIn(id)
      wx.showToast({ title: '签到成功', icon: 'success' })
      this.loadData()
    } catch (error) {
      wx.showToast({ title: error.message || '签到失败', icon: 'none' })
    }
  },

  async signOut(event) {
    const id = event.currentTarget.dataset.id
    try {
      await submitCourseCheckOut(id)
      wx.showToast({ title: '签退成功', icon: 'success' })
      this.loadData()
    } catch (error) {
      wx.showToast({ title: error.message || '签退失败', icon: 'none' })
    }
  },

  submitReport(event) {
    const { id, name } = event.currentTarget.dataset
    wx.navigateTo({ url: `/pages/report/submit/index?courseId=${id}&courseName=${name}` })
  },

  openDetail(event) {
    const { id } = event.currentTarget.dataset
    wx.navigateTo({ url: `/pages/course/detail/index?id=${id}` })
  },

  openPublish() {
    const { currentUser } = this.data
    if (currentUser && ['admin', 'superAdmin'].includes(currentUser.role)) {
      wx.navigateTo({ url: '/pages/admin/course-manage/create/index' })
      return
    }
    wx.navigateTo({ url: '/pages/course/publish/index' })
  },

  openSchedule() {
    const { currentUser } = this.data
    if (!currentUser || currentUser.role === 'teacher') {
      wx.navigateTo({ url: '/pages/course/request/index' })
      return
    }
    wx.navigateTo({ url: '/pages/admin/course-manage/schedule/index' })
  },

  openScheduleWithCatalog(event) {
    const { id } = event.currentTarget.dataset
    wx.navigateTo({ url: `/pages/course/request/index?catalogId=${id}` })
  },

  openAttendance(event) {
    const { id, name } = event.currentTarget.dataset
    wx.navigateTo({ url: `/pages/course/attendance/index?courseId=${id}&courseName=${name}` })
  },

  openGrades(event) {
    const { id, name } = event.currentTarget.dataset
    wx.navigateTo({ url: `/pages/course/grades/index?courseId=${id}&courseName=${name}` })
  },

  openApproval() {
    wx.navigateTo({ url: '/pages/admin/approval/index' })
  }
})
