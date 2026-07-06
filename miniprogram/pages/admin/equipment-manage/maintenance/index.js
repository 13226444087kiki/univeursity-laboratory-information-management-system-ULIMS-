const { getEquipmentById, registerEquipmentMaintenance } = require('../../../../utils/service')
const { ensurePageAccess } = require('../../../../utils/auth')

Page({
  data: {
    equipment: null,
    maintenanceForm: {
      reason: '',
      description: '',
      estimatedDays: ''
    },
    processing: false,
    equipmentId: ''
  },

  onLoad(options) {
    const user = ensurePageAccess({ route: '/pages/admin/equipment-manage/maintenance/index' })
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
      [`maintenanceForm.${field}`]: event.detail.value
    })
  },

  async handleSubmit() {
    const { equipment, maintenanceForm, processing } = this.data
    if (processing) {
      return
    }
    if (!maintenanceForm.reason.trim()) {
      wx.showToast({ title: '请填写维修原因', icon: 'none' })
      return
    }
    if (!maintenanceForm.description.trim()) {
      wx.showToast({ title: '请填写故障描述', icon: 'none' })
      return
    }

    this.setData({ processing: true })
    wx.showLoading({ title: '提交中' })
    try {
      await registerEquipmentMaintenance(equipment.id, {
        reason: maintenanceForm.reason,
        description: maintenanceForm.description,
        estimatedDays: maintenanceForm.estimatedDays || '3'
      })
      wx.hideLoading()
      wx.showToast({ title: '登记成功', icon: 'success' })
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
