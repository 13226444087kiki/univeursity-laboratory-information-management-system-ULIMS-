const { ensurePageAccess } = require('../../../../utils/auth')
const { getAvailableTeachers, createCourseCatalog } = require('../../../../utils/service')

Page({
  data: {
    teachers: [],
    teacherIndex: 0,
    selectedTeacherText: '请选择授课教师',
    submitting: false,
    form: {
      name: '',
      courseCode: '',
      teacherId: '',
      department: '',
      major: '',
      credits: '',
      totalHours: '',
      description: ''
    }
  },

  async onLoad() {
    const user = ensurePageAccess({ route: '/pages/admin/course-manage/create/index' })
    if (!user) {
      return
    }
    await this.loadTeachers()
  },

  async loadTeachers() {
    try {
      const teachers = await getAvailableTeachers()
      const target = teachers[0] || null
      this.setData({
        teachers,
        selectedTeacherText: target ? `${target.name} · ${target.department}` : '暂无可选教师',
        'form.teacherId': target ? target.id : ''
      })
    } catch (error) {
      wx.showToast({ title: error.message || '加载教师失败', icon: 'none' })
    }
  },

  handleInput(event) {
    const field = event.currentTarget.dataset.field
    this.setData({
      [`form.${field}`]: event.detail.value
    })
  },

  handleTeacherChange(event) {
    const teacherIndex = Number(event.detail.value)
    const teacher = this.data.teachers[teacherIndex]
    this.setData({
      teacherIndex,
      selectedTeacherText: teacher ? `${teacher.name} · ${teacher.department}` : '请选择授课教师',
      'form.teacherId': teacher ? teacher.id : ''
    })
  },

  async submit() {
    if (this.data.submitting) {
      return
    }
    this.setData({ submitting: true })
    try {
      const record = await createCourseCatalog(this.data.form)
      wx.showModal({
        title: '已保存',
        content: '继续排课？',
        confirmText: '去排课',
        cancelText: '返回',
        success: ({ confirm }) => {
          if (confirm) {
            wx.redirectTo({ url: `/pages/admin/course-manage/schedule/index?catalogId=${record.id}` })
            return
          }
          wx.navigateBack()
        }
      })
    } catch (error) {
      wx.showToast({ title: error.message || '保存失败', icon: 'none' })
    } finally {
      this.setData({ submitting: false })
    }
  }
})
