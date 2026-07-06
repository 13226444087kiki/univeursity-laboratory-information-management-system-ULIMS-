const { getEquipmentRequestByCode, borrowEquipmentByScan, returnEquipmentByScan, getCurrentUser } = require('../../../utils/service')

Page({
  data: {
    scanResult: '',
    equipmentInfo: null,
    requestInfo: null,
    scanning: false,
    processing: false,
    operationType: '',
    showConfirm: false
  },

  onLoad() {
    const currentUser = getCurrentUser()
    if (!currentUser) {
      wx.reLaunch({ url: '/pages/login/index' })
      return
    }
  },

  handleScanQrCode() {
    if (this.data.scanning) return
    
    this.setData({ scanning: true })
    wx.scanCode({
      success: (res) => {
        this.setData({ scanResult: res.result })
        this.handleScanResult(res.result)
      },
      fail: (err) => {
        wx.showToast({ title: '扫码失败', icon: 'none' })
      },
      complete: () => {
        this.setData({ scanning: false })
      }
    })
  },

  handleInputCode(e) {
    this.setData({ scanResult: e.detail.value })
  },

  handleSubmitCode() {
    if (!this.data.scanResult.trim()) {
      wx.showToast({ title: '请输入设备码', icon: 'none' })
      return
    }
    this.handleScanResult(this.data.scanResult)
  },

  async handleScanResult(code) {
    if (!code) return

    this.setData({ processing: true })
    wx.showLoading({ title: '识别中' })

    try {
      const result = await getEquipmentRequestByCode(code)
      wx.hideLoading()

      if (!result) {
        wx.showToast({ title: '未找到相关设备', icon: 'none' })
        return
      }

      this.setData({
        equipmentInfo: result.equipment,
        requestInfo: result.request,
        operationType: result.operationType
      })

      if (result.operationType === 'borrow') {
        wx.showModal({
          title: '确认借出',
          content: `设备：${result.equipment.name}\n借用用户：${result.request.applicantName}\n借用时间：${result.request.borrowDate} ${result.request.borrowTime}`,
          success: (res) => {
            if (res.confirm) {
              this.executeBorrow()
            }
          }
        })
      } else if (result.operationType === 'return') {
        wx.showModal({
          title: '确认归还',
          content: `设备：${result.equipment.name}\n借用用户：${result.request.applicantName}\n应还时间：${result.request.returnDate} ${result.request.returnTime}`,
          success: (res) => {
            if (res.confirm) {
              this.executeReturn()
            }
          }
        })
      }
    } catch (error) {
      wx.hideLoading()
      wx.showToast({ title: error.message || '操作失败', icon: 'none' })
    } finally {
      this.setData({ processing: false })
    }
  },

  async executeBorrow() {
    const { requestInfo } = this.data
    if (!requestInfo) return

    this.setData({ processing: true })
    wx.showLoading({ title: '借出中' })

    try {
      await borrowEquipmentByScan(requestInfo.id, this.data.scanResult)
      wx.hideLoading()
      wx.showToast({ title: '借出成功', icon: 'success' })
      this.resetState()
    } catch (error) {
      wx.hideLoading()
      wx.showToast({ title: error.message || '借出失败', icon: 'none' })
    } finally {
      this.setData({ processing: false })
    }
  },

  async executeReturn() {
    const { requestInfo } = this.data
    if (!requestInfo) return

    this.setData({ processing: true })
    wx.showLoading({ title: '归还中' })

    try {
      await returnEquipmentByScan(requestInfo.id, this.data.scanResult)
      wx.hideLoading()
      wx.showToast({ title: '归还成功', icon: 'success' })
      this.resetState()
    } catch (error) {
      wx.hideLoading()
      wx.showToast({ title: error.message || '归还失败', icon: 'none' })
    } finally {
      this.setData({ processing: false })
    }
  },

  resetState() {
    this.setData({
      scanResult: '',
      equipmentInfo: null,
      requestInfo: null,
      operationType: ''
    })
  },

  goBack() {
    wx.navigateBack()
  }
})
