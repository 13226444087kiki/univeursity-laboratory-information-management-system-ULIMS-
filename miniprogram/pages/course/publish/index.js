const { createCourseCatalog } = require('../../../utils/service')
const { ensurePageAccess } = require('../../../utils/auth')

const COURSE_TYPES = ['必修', '选修']

Page({
  data: {
    courseTypes: COURSE_TYPES,
    typeIndex: 0,
    form: {
      name: '',
      courseType: COURSE_TYPES[0],
      credits: '2',
      experimentProjectText: ''
    },
    submitting: false
  },

  async onLoad() {
    if (!ensurePageAccess({ route: '/pages/course/publish/index' })) {
      return
    }
  },

  handleInput(event) {
    const field = event.currentTarget.dataset.field
    this.setData({
      [`form.${field}`]: event.detail.value
    })
  },

  handleTypeChange(event) {
    const index = Number(event.detail.value)
    this.setData({
      typeIndex: index,
      'form.courseType': COURSE_TYPES[index]
    })
  },

  async submit() {
    if (this.data.submitting) {
      return
    }

    this.setData({ submitting: true })
    try {
      const record = await createCourseCatalog({
        ...this.data.form,
        experimentProjects: this.data.form.experimentProjectText
      })
      wx.showModal({
        title: '已发布',
        content: '去申请排课？',
        confirmText: '去申请',
        cancelText: '稍后',
        success: ({ confirm }) => {
          if (confirm) {
            wx.redirectTo({ url: `/pages/course/request/index?catalogId=${record.id}` })
            return
          }
          wx.navigateBack()
        }
      })
    } catch (error) {
      wx.showToast({ title: error.message || '发布失败', icon: 'none' })
    } finally {
      this.setData({ submitting: false })
    }
  }
})
