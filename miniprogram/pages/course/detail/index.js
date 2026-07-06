const { ensurePageAccess } = require('../../../utils/auth')
const { getCourses, getCourseCheckins, getReports, submitCourseCheckIn, submitCourseCheckOut } = require('../../../utils/service')

Page({
  data: {
    currentUser: null,
    detail: null,
    reportCount: 0,
    signedCount: 0,
    signedOutCount: 0,
    signedIn: false,
    signedOut: false,
    reportSubmitted: false
  },

  async onLoad(options) {
    const currentUser = ensurePageAccess({ route: '/pages/course/detail/index' })
    if (!currentUser) {
      return
    }
    this.setData({ currentUser })
    if (options.id) {
      await this.loadData(options.id, currentUser)
    }
  },

  async loadData(courseId, currentUser = this.data.currentUser) {
    try {
      const [courses, checkins, reports] = await Promise.all([
        getCourses(),
        getCourseCheckins(courseId),
        getReports({ courseId })
      ])
      const detail = courses.find((item) => `${item.id}` === `${courseId}`)
      if (!detail) {
        throw new Error('课程不存在')
      }
      const currentCheckin = checkins.find((item) => `${item.userId}` === `${currentUser.id}`)
      this.setData({
        detail,
        reportCount: reports.length,
        signedCount: checkins.filter((item) => item.signInAt).length,
        signedOutCount: checkins.filter((item) => item.signOutAt).length,
        signedIn: !!(currentCheckin && currentCheckin.signInAt),
        signedOut: !!(currentCheckin && currentCheckin.signOutAt),
        reportSubmitted: reports.some((item) => `${item.userId}` === `${currentUser.id}`),
        canManageActions: !['pending', 'rejected'].includes(detail.status)
      })
    } catch (error) {
      wx.showToast({ title: error.message || '加载课程详情失败', icon: 'none' })
    }
  },

  async signIn() {
    const { detail } = this.data
    try {
      await submitCourseCheckIn(detail.id)
      wx.showToast({ title: '签到成功', icon: 'success' })
      this.loadData(detail.id)
    } catch (error) {
      wx.showToast({ title: error.message || '签到失败', icon: 'none' })
    }
  },

  async signOut() {
    const { detail } = this.data
    try {
      await submitCourseCheckOut(detail.id)
      wx.showToast({ title: '签退成功', icon: 'success' })
      this.loadData(detail.id)
    } catch (error) {
      wx.showToast({ title: error.message || '签退失败', icon: 'none' })
    }
  },

  openReport() {
    const { detail } = this.data
    wx.navigateTo({ url: `/pages/report/submit/index?courseId=${detail.id}&courseName=${detail.name}` })
  },

  openAttendance() {
    const { detail } = this.data
    wx.navigateTo({ url: `/pages/course/attendance/index?courseId=${detail.id}&courseName=${detail.name}` })
  },

  openGrades() {
    const { detail } = this.data
    wx.navigateTo({ url: `/pages/course/grades/index?courseId=${detail.id}&courseName=${detail.name}` })
  }
})
