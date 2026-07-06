const { getEquipmentById, registerEquipmentScrap } = require('../../../../utils/service')
const { ensurePageAccess } = require('../../../../utils/auth')

Page({
  data: {
    equipment: null,
    scrapForm: {
      reason: '',
      description: ''
    },
    processing: false,
    equipmentId: ''
  },

  onLoad(options) {
    const user = ensurePageAccess({ route: '/pages/admin/equipment-manage/scrap/index' })
    if (!user) {
      return
    }
    if (options.id) {
      this.setData({ equipmentId: options.id })
      this.loadEquipment(options.id)
    }
  },

  async loadEquipment(id) {
    this.setData({ processing: true })
    try {
      const equipment = await getEquipmentById(id)
      this.setData({ equipment })
    } catch (error) {
      wx.showToast({ title: error.message || '加载失败', icon: 'none' })
    } finally {
      this.setData({ processing: false })
    }
  },

  handleInput(event) {
    const field = event.currentTarget.dataset.field
    this.setData({
      [`scrapForm.${field}`]: event.detail.value
    })
  },

  async handleSubmit() {
    const { equipment, scrapForm, processing } = this.data
    if (processing) {
      return
    }
    if (!scrapForm.reason.trim()) {
      wx.showToast({ title: '请填写报废原因', icon: 'none' })
      return
    }

    this.setData({ processing: true })
    wx.showLoading({ title: '提交中' })
    try {
      await registerEquipmentScrap(equipment.id, {
        reason: scrapForm.reason,
        description: scrapForm.description
      })
      wx.hideLoading()
      wx.showToast({ title: '报废登记成功', icon: 'success' })
      setTimeout(() => {
        wx.navigateBack()
      }, 600)
    } catch (error) {
      wx.hideLoading()
      wx.showToast({ title: error.message || '登记失败', icon: 'none' })
    } finally {
      this.setData({ processing: false })
    }
  },

  goBack() {
    wx.navigateBack()
  }
})
