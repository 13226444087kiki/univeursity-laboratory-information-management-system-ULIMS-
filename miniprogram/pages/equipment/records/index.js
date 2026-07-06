const { ensurePageAccess } = require('../../../utils/auth')
const { getEquipmentRequests } = require('../../../utils/service')

Page({
  data: {
    tabs: [
      { key: 'all', label: '全部' },
      { key: 'pending', label: '待审批' },
      { key: 'approved', label: '待借出' },
      { key: 'borrowed', label: '借用中' },
      { key: 'overdue', label: '已超期' },
      { key: 'returned', label: '已归还' }
    ],
    activeTab: 'all',
    records: []
  },

  onShow() {
    const user = ensurePageAccess({ route: '/pages/equipment/records/index' })
    if (!user) {
      return
    }
    this.loadData()
  },

  async loadData() {
    try {
      const records = await getEquipmentRequests({ status: this.data.activeTab })
      this.setData({ records })
    } catch (error) {
      wx.showToast({ title: error.message || '加载设备借用记录失败', icon: 'none' })
    }
  },

  changeTab(event) {
    this.setData({
      activeTab: event.currentTarget.dataset.tab
    }, () => {
      this.loadData()
    })
  }
})
