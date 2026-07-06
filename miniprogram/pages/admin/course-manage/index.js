const { ensurePageAccess } = require('../../../utils/auth')
const { getCourseCatalogs, getCourses, getCourseCheckins, getReports } = require('../../../utils/service')

Page({
  data: {
    summary: [],
    catalogs: [],
    schedules: []
  },

  async onShow() {
    const user = ensurePageAccess({ route: '/pages/admin/course-manage/index' })
    if (!user) {
      return
    }
    await this.loadData()
  },

  async loadData() {
    try {
      const [catalogs, courses, checkins, reports] = await Promise.all([
        getCourseCatalogs(),
        getCourses(),
        getCourseCheckins(),
        getReports()
      ])
      const scheduleCards = courses.map((item) => ({
        ...item,
        signedCount: checkins.filter((record) => record.courseId === item.id && record.signInAt).length,
        reportCount: reports.filter((record) => record.courseId === item.id).length
      }))
      const catalogCards = catalogs.map((item) => ({
        ...item,
        latestScheduleText: item.latestScheduleText || '未排课'
      }))
      this.setData({
        catalogs: catalogCards,
        schedules: scheduleCards,
        summary: [
          { label: '课程档案', value: catalogs.length },
          { label: '教学任务', value: courses.length },
          { label: '待录成绩', value: courses.filter((item) => item.scoreStatus !== '已录入').length }
        ]
      })
    } catch (error) {
      wx.showToast({ title: error.message || '加载课程管理失败', icon: 'none' })
    }
  },

  openCreate() {
    wx.navigateTo({ url: '/pages/admin/course-manage/create/index' })
  },

  openSchedule() {
    wx.navigateTo({ url: '/pages/admin/course-manage/schedule/index' })
  },

  openScheduleWithCatalog(event) {
    const { id } = event.currentTarget.dataset
    wx.navigateTo({ url: `/pages/admin/course-manage/schedule/index?catalogId=${id}` })
  },

  openCourse(event) {
    const { id } = event.currentTarget.dataset
    wx.navigateTo({ url: `/pages/course/detail/index?id=${id}` })
  }
})
