const { getReservationDetail, checkInReservation, checkOutReservation, getCurrentUser } = require('../../utils/service')

function buildCheckInQr(code) {
  const rows = []
  const seed = (code || '').split('').reduce((sum, char) => sum + char.charCodeAt(0), 0)
  const size = 15

  for (let y = 0; y < size; y += 1) {
    const cells = []
    for (let x = 0; x < size; x += 1) {
      const inLeftTop = x <= 4 && y <= 4
      const inRightTop = x >= size - 5 && y <= 4
      const inLeftBottom = x <= 4 && y >= size - 5
      const finder = inLeftTop || inRightTop || inLeftBottom
      const timing = (x === 6 || y === 6) && ((x > 4 && x < size - 5) || (y > 4 && y < size - 5))
      const active = finder || timing || ((x * 17 + y * 11 + seed + x * y) % 7 < 3)
      cells.push({ id: `${x}-${y}`, active })
    }
    rows.push({ id: y, cells })
  }

  return rows
}

Page({
  data: {
    detail: null,
    qrRows: [],
    checkingIn: false,
    checkingOut: false,
    reservationId: '',
    scanMode: false,
    scanResult: ''
  },

  onLoad(options) {
    const currentUser = getCurrentUser()
    if (!currentUser) {
      wx.reLaunch({ url: '/pages/login/index' })
      return
    }

    if (options.id) {
      this.setData({ reservationId: options.id })
      this.loadData(options.id)
    } else if (options.scanCode) {
      this.setData({ scanResult: options.scanCode })
      this.handleScanResult(options.scanCode)
    }
  },

  async loadData(id) {
    try {
      const detail = await getReservationDetail(id)
      this.setData({
        detail,
        qrRows: buildCheckInQr(detail.checkInCode || detail.code)
      })
    } catch (error) {
      wx.showToast({ title: error.message || '加载失败', icon: 'none' })
    }
  },

  handleScanResult(scanCode) {
    const codeParts = scanCode.split('-')
    if (codeParts.length >= 2) {
      const type = codeParts[0]
      const id = codeParts[1]
      
      if (type === 'RES') {
        this.setData({ reservationId: id, scanMode: true })
        this.loadData(id)
      } else {
        wx.showToast({ title: '无效的二维码', icon: 'none' })
      }
    } else {
      wx.showToast({ title: '二维码格式错误', icon: 'none' })
    }
  },

  handleScanQrCode() {
    wx.scanCode({
      success: (res) => {
        this.setData({ scanResult: res.result, scanMode: true })
        this.handleScanResult(res.result)
      },
      fail: () => {
        wx.showToast({ title: '扫码失败', icon: 'none' })
      }
    })
  },

  handleCopyCode() {
    const { detail } = this.data
    if (!detail || !detail.checkInCode) {
      wx.showToast({ title: '当前还没有签到码', icon: 'none' })
      return
    }
    wx.setClipboardData({ 
      data: detail.checkInCode,
      success: () => {
        wx.showToast({ title: '复制成功', icon: 'success' })
      }
    })
  },

  async handleCheckIn() {
    const { detail, checkingIn } = this.data
    if (!detail || !detail.canCheckIn || checkingIn) {
      return
    }

    this.setData({ checkingIn: true })
    try {
      await checkInReservation(detail.id)
      await this.loadData(detail.id)
      wx.showToast({ title: '签到成功', icon: 'success' })
    } catch (error) {
      wx.showToast({ title: error.message || '签到失败', icon: 'none' })
    } finally {
      this.setData({ checkingIn: false })
    }
  },

  async handleCheckOut() {
    const { detail, checkingOut } = this.data
    if (!detail || checkingOut) {
      return
    }

    if (!detail.checkedInAt) {
      wx.showToast({ title: '请先完成签到', icon: 'none' })
      return
    }

    this.setData({ checkingOut: true })
    try {
      await checkOutReservation(detail.id)
      await this.loadData(detail.id)
      wx.showToast({ title: '签退成功', icon: 'success' })
    } catch (error) {
      wx.showToast({ title: error.message || '签退失败', icon: 'none' })
    } finally {
      this.setData({ checkingOut: false })
    }
  },

  goBack() {
    wx.navigateBack()
  }
})