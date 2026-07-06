const { ensurePageAccess } = require('../../../../utils/auth')
const { TIME_SLOTS, formatDate, getCourseCatalogs, getScheduleAvailableLabs, createCourseSchedule } = require('../../../../utils/service')

const WEEKDAY_OPTIONS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

Page({
  data: {
    catalogs: [],
    catalogIndex: 0,
    selectedCatalogText: '请选择课程',
    timeSlots: TIME_SLOTS,
    timeSlotIndex: 0,
    weekdayOptions: WEEKDAY_OPTIONS,
    weekdayIndex: 0,
    availableLabs: [],
    labIndex: 0,
    selectedLabText: '请选择实验室',
    previewDate: '',
    submitting: false,
    form: {
      catalogId: '',
      className: '',
      weekStart: '1',
      weekEnd: '16',
      weekday: WEEKDAY_OPTIONS[0],
      timeSlot: TIME_SLOTS[0],
      termStartDate: formatDate(new Date()),
      labId: ''
    }
  },

  async onLoad(options = {}) {
    const user = ensurePageAccess({ route: '/pages/admin/course-manage/schedule/index' })
    if (!user) {
      return
    }
    await this.loadCatalogs(options.catalogId || '')
    await this.loadAvailableLabs()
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
        selectedCatalogText: target ? `${target.name} · ${target.courseCode}` : '暂无课程档案',
        'form.catalogId': target ? target.id : ''
      })
    } catch (error) {
      wx.showToast({ title: error.message || '加载课程失败', icon: 'none' })
    }
  },

  async loadAvailableLabs() {
    try {
      const result = await getScheduleAvailableLabs(this.data.form)
      const availableLabs = result.labs || []
      const target = availableLabs[0] || null
      this.setData({
        previewDate: result.previewDate || '',
        availableLabs,
        labIndex: 0,
        selectedLabText: target ? `${target.name} · ${target.roomNumber}` : '当前无空闲实验室',
        'form.labId': target ? target.id : ''
      })
    } catch (error) {
      wx.showToast({ title: error.message || '加载实验室失败', icon: 'none' })
    }
  },

  handleInput(event) {
    const field = event.currentTarget.dataset.field
    this.setData({
      [`form.${field}`]: event.detail.value
    }, () => {
      if (field === 'weekStart' || field === 'weekEnd') {
        this.loadAvailableLabs()
      }
    })
  },

  handleCatalogChange(event) {
    const catalogIndex = Number(event.detail.value)
    const catalog = this.data.catalogs[catalogIndex]
    this.setData({
      catalogIndex,
      selectedCatalogText: catalog ? `${catalog.name} · ${catalog.courseCode}` : '请选择课程',
      'form.catalogId': catalog ? catalog.id : ''
    })
  },

  handleWeekdayChange(event) {
    const weekdayIndex = Number(event.detail.value)
    this.setData({
      weekdayIndex,
      'form.weekday': WEEKDAY_OPTIONS[weekdayIndex]
    }, () => {
      this.loadAvailableLabs()
    })
  },

  handleTimeSlotChange(event) {
    const timeSlotIndex = Number(event.detail.value)
    this.setData({
      timeSlotIndex,
      'form.timeSlot': TIME_SLOTS[timeSlotIndex]
    }, () => {
      this.loadAvailableLabs()
    })
  },

  handleTermStartChange(event) {
    this.setData({
      'form.termStartDate': event.detail.value
    }, () => {
      this.loadAvailableLabs()
    })
  },

  handleLabChange(event) {
    const labIndex = Number(event.detail.value)
    const lab = this.data.availableLabs[labIndex]
    this.setData({
      labIndex,
      selectedLabText: lab ? `${lab.name} · ${lab.roomNumber}` : '请选择实验室',
      'form.labId': lab ? lab.id : ''
    })
  },

  openCreate() {
    wx.redirectTo({ url: '/pages/admin/course-manage/create/index' })
  },

  async submit() {
    if (this.data.submitting) {
      return
    }
    if (!this.data.form.catalogId) {
      wx.showToast({ title: '请先创建课程', icon: 'none' })
      return
    }
    if (!this.data.form.labId) {
      wx.showToast({ title: '当前无可排实验室', icon: 'none' })
      return
    }
    this.setData({ submitting: true })
    try {
      await createCourseSchedule({
        ...this.data.form,
        startDate: this.data.previewDate
      })
      wx.showToast({ title: '排课成功', icon: 'success' })
      setTimeout(() => {
        wx.navigateBack()
      }, 500)
    } catch (error) {
      wx.showToast({ title: error.message || '排课失败', icon: 'none' })
    } finally {
      this.setData({ submitting: false })
    }
  }
})
