const { TIME_SLOTS, formatDate, getCourseCatalogs, getLabs, createCourseScheduleRequest } = require('../../../utils/service')
const { ensurePageAccess } = require('../../../utils/auth')

const CLASS_OPTIONS = [
  '计科2023级1班',
  '计科2023级2班',
  '人工智能2023级1班',
  '网安2023级1班'
]

Page({
  data: {
    catalogs: [],
    catalogIndex: 0,
    selectedCatalogText: '请选择课程',
    labs: [],
    labIndex: 0,
    selectedLabText: '请选择实验室',
    timeSlots: TIME_SLOTS,
    timeSlotIndex: 0,
    classOptions: CLASS_OPTIONS,
    selectedClasses: [],
    submitting: false,
    form: {
      catalogId: '',
      classNames: [],
      date: formatDate(new Date()),
      timeSlot: TIME_SLOTS[2],
      labId: '',
      remark: ''
    }
  },

  async onLoad(options = {}) {
    if (!ensurePageAccess({ route: '/pages/course/request/index' })) {
      return
    }
    await Promise.all([
      this.loadCatalogs(options.catalogId || ''),
      this.loadLabs()
    ])
  },

  async loadCatalogs(preselectedId = '') {
    try {
      const catalogs = await getCourseCatalogs()
      const matchedIndex = preselectedId
        ? catalogs.findIndex((item) => `${item.id}` === `${preselectedId}`)
        : 0
      const safeIndex = matchedIndex >= 0 ? matchedIndex : 0
      const target = catalogs[safeIndex] || null
      this.setData({
        catalogs,
        catalogIndex: safeIndex,
        selectedCatalogText: target ? `${target.name} · ${target.courseType}` : '暂无课程',
        'form.catalogId': target ? target.id : ''
      })
    } catch (error) {
      wx.showToast({ title: error.message || '加载课程失败', icon: 'none' })
    }
  },

  async loadLabs() {
    try {
      const labs = await getLabs({ status: 'all' })
      const target = labs[0] || null
      this.setData({
        labs,
        labIndex: 0,
        selectedLabText: target ? `${target.name} · ${target.roomNumber}` : '暂无实验室',
        'form.labId': target ? target.id : ''
      })
    } catch (error) {
      wx.showToast({ title: error.message || '加载实验室失败', icon: 'none' })
    }
  },

  handleCatalogChange(event) {
    const catalogIndex = Number(event.detail.value)
    const catalog = this.data.catalogs[catalogIndex]
    this.setData({
      catalogIndex,
      selectedCatalogText: catalog ? `${catalog.name} · ${catalog.courseType}` : '请选择课程',
      'form.catalogId': catalog ? catalog.id : ''
    })
  },

  handleClassChange(event) {
    const selectedClasses = event.detail.value || []
    this.setData({
      selectedClasses,
      'form.classNames': selectedClasses
    })
  },

  handleDateChange(event) {
    this.setData({
      'form.date': event.detail.value
    })
  },

  handleTimeSlotChange(event) {
    const timeSlotIndex = Number(event.detail.value)
    this.setData({
      timeSlotIndex,
      'form.timeSlot': TIME_SLOTS[timeSlotIndex]
    })
  },

  handleLabChange(event) {
    const labIndex = Number(event.detail.value)
    const lab = this.data.labs[labIndex]
    this.setData({
      labIndex,
      selectedLabText: lab ? `${lab.name} · ${lab.roomNumber}` : '请选择实验室',
      'form.labId': lab ? lab.id : ''
    })
  },

  handleRemarkInput(event) {
    this.setData({
      'form.remark': event.detail.value
    })
  },

  openPublish() {
    wx.redirectTo({ url: '/pages/course/publish/index' })
  },

  async submit() {
    if (this.data.submitting) {
      return
    }
    this.setData({ submitting: true })
    try {
      await createCourseScheduleRequest(this.data.form)
      wx.showToast({ title: '已提交', icon: 'success' })
      setTimeout(() => {
        wx.navigateBack()
      }, 500)
    } catch (error) {
      wx.showToast({ title: error.message || '提交失败', icon: 'none' })
    } finally {
      this.setData({ submitting: false })
    }
  }
})
