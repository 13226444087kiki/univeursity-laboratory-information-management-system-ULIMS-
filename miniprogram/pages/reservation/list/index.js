const { getReservations, cancelReservation, getCurrentUser } = require('../../../utils/service')

function buildReservationStartTime(item = {}) {
  const [start = '00:00'] = `${item.timeSlot || ''}`.split('-')
  const value = new Date(`${item.date}T${start}:00`)
  return Number.isNaN(value.getTime()) ? null : value
}

function decorateReservation(item = {}) {
  const startTime = buildReservationStartTime(item)
  const canCancel = ['pending', 'approved'].includes(item.status) && !item.checkedIn && (!startTime || startTime.getTime() > Date.now())
  return {
    ...item,
    canCancel,
    canOpenCheckin: !!item.checkInAvailable
  }
}

Page({
  data: {
    tabs: [
      { key: 'all', label: '全部' },
      { key: 'pending', label: '待审核' },
      { key: 'approved', label: '已通过' },
      { key: 'completed', label: '已完成' },
      { key: 'cancelled', label: '已取消' }
    ],
    activeTab: 'all',
    reservations: []
  },

  onShow() {
    const currentUser = getCurrentUser()
    if (!currentUser) {
      wx.reLaunch({ url: '/pages/login/index' })
      return
    }
    this.loadData()
  },

  async loadData() {
    try {
      const reservations = await getReservations({
        status: this.data.activeTab
      })
      this.setData({
        reservations: reservations.map(decorateReservation)
      })
    } catch (error) {
      wx.showToast({ title: error.message || '加载预约记录失败', icon: 'none' })
    }
  },

  changeTab(event) {
    this.setData({
      activeTab: event.currentTarget.dataset.tab
    }, () => {
      this.loadData()
    })
  },

  openDetail(event) {
    wx.navigateTo({
      url: `/pages/reservation/detail/index?id=${event.currentTarget.dataset.id}`
    })
  },

  openCheckin(event) {
    wx.navigateTo({
      url: `/pages/checkin/index?id=${event.currentTarget.dataset.id}`
    })
  },

  async handleCancel(event) {
    const id = event.currentTarget.dataset.id
    wx.showModal({
      title: '取消预约',
      content: '未开始的预约支持取消，确定继续吗？',
      success: async (result) => {
        if (!result.confirm) {
          return
        }
        try {
          await cancelReservation(id)
          wx.showToast({ title: '已取消', icon: 'success' })
          this.loadData()
        } catch (error) {
          wx.showToast({ title: error.message || '取消失败', icon: 'none' })
        }
      }
    })
  }
})
