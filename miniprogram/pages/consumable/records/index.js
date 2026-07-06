const { ensurePageAccess } = require('../../../utils/auth')
const { getConsumableRequests } = require('../../../utils/service')

Page({
  data: {
    tabs: [
      { key: 'all', label: '全部' },
      { key: 'pending', label: '待审批' },
      { key: 'approved', label: '已通过' },
      { key: 'rejected', label: '已驳回' }
    ],
    activeTab: 'all',
    records: []
  },

  onShow() {
    const user = ensurePageAccess({ route: '/pages/consumable/records/index' })
    if (!user) {
      return
    }
    this.loadData()
  },

  async loadData() {
    try {
      const records = await getConsumableRequests({ status: this.data.activeTab })
      this.setData({ records })
    } catch (error) {
      wx.showToast({ title: error.message || '加载耗材申请记录失败', icon: 'none' })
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
