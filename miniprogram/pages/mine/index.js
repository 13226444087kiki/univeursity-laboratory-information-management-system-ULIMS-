const { getMineData, logout } = require('../../utils/service')
const { ensurePageAccess, getRoleLabel } = require('../../utils/auth')

function buildCoreEntries() {
  return [
    { title: '我的预约', desc: '查看审批进度、签到二维码与签退状态', path: '/pages/reservation/list/index' },
    { title: '我的设备借用', desc: '查看借用、归还与超期提醒', path: '/pages/equipment/records/index' },
    { title: '我的耗材申请', desc: '查看申领进度与审批意见', path: '/pages/consumable/records/index' },
    { title: '我的课程', desc: '查看课程安排、签到与实验报告', path: '/pages/course/index' }
  ]
}

Page({
  data: {
    user: null,
    avatarText: '我',
    roleLabel: '',
    stats: [],
    entries: [],
    settingEntries: [
      { key: 'binding', title: '账号绑定', desc: '查看手机号、微信绑定与身份认证信息' },
      { key: 'privacy', title: '隐私设置', desc: '查看 HTTPS、Token 校验与数据隔离规则' },
      { key: 'logout', title: '退出登录', desc: '清除当前登录状态并返回登录页' }
    ],
    canOpenAdminCenter: false
  },

  onShow() {
    const user = ensurePageAccess()
    if (!user) {
      return
    }
    this.loadData()
  },

  async loadData() {
    try {
      const data = await getMineData()
      const user = data.user || {}
      const isManager = ['teacher', 'admin', 'superAdmin'].includes(user.role)
      this.setData({
        user,
        avatarText: user.name ? `${user.name}`.slice(0, 1) : '我',
        roleLabel: getRoleLabel(user.role),
        stats: data.stats || [],
        entries: buildCoreEntries(),
        canOpenAdminCenter: isManager
      })
    } catch (error) {
      wx.showToast({ title: error.message || '加载个人中心失败', icon: 'none' })
    }
  },

  openPage(event) {
    const path = event.currentTarget.dataset.path
    if (!path) {
      return
    }
    if (['/pages/home/index', '/pages/lab/index', '/pages/course/index', '/pages/message/index', '/pages/mine/index'].includes(path)) {
      wx.switchTab({ url: path })
      return
    }
    wx.navigateTo({ url: path })
  },

  handleSetting(event) {
    const key = event.currentTarget.dataset.key
    const user = this.data.user || {}
    if (key === 'binding') {
      wx.showModal({
        title: '账号绑定信息',
        content: `姓名：${user.name || '-'}\n身份：${this.data.roleLabel}\n学号/工号：${user.studentNo || user.username || '-'}\n手机号：${user.phone || '-'}\n微信绑定：${user.wechatBound ? '已绑定' : '未绑定'}`,
        showCancel: false,
        confirmText: '我知道了'
      })
      return
    }
    if (key === 'privacy') {
      wx.showModal({
        title: '隐私与安全说明',
        content: '系统默认启用 HTTPS 传输、Token 登录校验、全表单防重复提交与数据权限隔离。退出登录后会清除当前会话信息。',
        showCancel: false,
        confirmText: '确定'
      })
      return
    }
    this.handleLogout()
  },

  handleLogout() {
    logout()
    wx.reLaunch({ url: '/pages/login/index' })
  }
})
