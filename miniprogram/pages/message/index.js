const { getMessages, markMessageRead, getCurrentUser } = require('../../utils/service')

function resolveMessageTarget(message, user) {
  if (!message || !user) {
    return ''
  }

  if (message.targetPage) {
    if (message.targetTab && message.targetPage.includes('/pages/admin/approval/index')) {
      return `${message.targetPage}?tab=${message.targetTab}`
    }
    return message.targetPage
  }

  if (message.category === 'approval' && ['teacher', 'admin', 'superAdmin'].includes(user.role)) {
    if ((message.title || '').includes('设备')) {
      return '/pages/admin/approval/index?tab=equipment'
    }
    if ((message.title || '').includes('耗材')) {
      return '/pages/admin/approval/index?tab=consumable'
    }
    return '/pages/admin/approval/index?tab=reservation'
  }

  return ''
}

const CHANNEL_TABS = [
  { key: 'subscribe', label: '微信订阅消息', intro: '审批结果、借还提醒、上课提醒' },
  { key: 'system', label: '系统消息', intro: '公告通知、安全提醒、维护通知' }
]

const READ_TABS = [
  { key: 'all', label: '全部' },
  { key: 'unread', label: '未读' },
  { key: 'read', label: '已读' }
]

Page({
  data: {
    channelTabs: CHANNEL_TABS,
    readTabs: READ_TABS,
    activeChannel: 'subscribe',
    activeReadState: 'all',
    list: [],
    unreadCount: 0
  },

  onShow() {
    const user = getCurrentUser()
    if (!user) {
      wx.reLaunch({ url: '/pages/login/index' })
      return
    }
    this.loadData()
  },

  async loadData() {
    try {
      const [list, unreadList] = await Promise.all([
        getMessages({
          channel: this.data.activeChannel,
          readState: this.data.activeReadState
        }),
        getMessages({
          channel: this.data.activeChannel,
          readState: 'unread'
        })
      ])

      const user = getCurrentUser()
      this.setData({
        list: list.map((item) => ({
          ...item,
          actionText: resolveMessageTarget(item, user) ? '查看详情' : (item.read ? '已读消息' : '标记已读'),
          targetPath: resolveMessageTarget(item, user)
        })),
        unreadCount: unreadList.length
      })
    } catch (error) {
      wx.showToast({ title: error.message || '加载消息失败', icon: 'none' })
    }
  },

  changeChannel(event) {
    this.setData({
      activeChannel: event.currentTarget.dataset.channel
    }, () => {
      this.loadData()
    })
  },

  changeReadState(event) {
    this.setData({
      activeReadState: event.currentTarget.dataset.read
    }, () => {
      this.loadData()
    })
  },

  openMessage(event) {
    const { id, read, targetPath } = event.currentTarget.dataset
    if (!read) {
      markMessageRead(id)
    }
    if (targetPath) {
      const navigator = targetPath.includes('/pages/home/index')
        || targetPath.includes('/pages/lab/index')
        || targetPath.includes('/pages/course/index')
        || targetPath.includes('/pages/message/index')
        || targetPath.includes('/pages/mine/index')
        ? wx.switchTab
        : wx.navigateTo
      navigator({ url: targetPath })
      return
    }
    if (!read) {
      wx.showToast({ title: '已标记已读', icon: 'success' })
    }
    this.loadData()
  },

  markAsRead(event) {
    const { id } = event.currentTarget.dataset
    markMessageRead(id)
    wx.showToast({ title: '已标记已读', icon: 'success' })
    this.loadData()
  }
})
