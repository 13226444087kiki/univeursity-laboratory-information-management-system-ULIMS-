const { ROLE_LABEL_MAP } = require('../../../utils/constants')
const { ensurePageAccess } = require('../../../utils/auth')
const { getBlacklistedUsers, getUsers, addToBlacklist, removeFromBlacklist } = require('../../../utils/service')

Page({
  data: {
    blacklist: [],
    loading: false,
    processing: false,
    showAddModal: false,
    searchKeyword: '',
    reason: '',
    selectedUserId: '',
    allUsers: [],
    roleLabelMap: ROLE_LABEL_MAP
  },

  onShow() {
    const user = ensurePageAccess({ route: '/pages/admin/blacklist/index' })
    if (!user) {
      return
    }
    this.loadBlacklist()
    this.loadAllUsers()
  },

  async loadBlacklist() {
    this.setData({ loading: true })
    try {
      const blacklist = await getBlacklistedUsers(this.data.searchKeyword)
      this.setData({ blacklist })
    } catch (error) {
      wx.showToast({ title: error.message || '加载失败', icon: 'none' })
    } finally {
      this.setData({ loading: false })
    }
  },

  async loadAllUsers() {
    try {
      const users = await getUsers()
      this.setData({
        allUsers: users.filter((item) => !item.blacklisted && (item.auditStatus || 'approved') === 'approved')
      })
    } catch (error) {
      wx.showToast({ title: error.message || '加载用户失败', icon: 'none' })
    }
  },

  handleSearch(event) {
    this.setData({ searchKeyword: event.detail.value })
  },

  handleSearchConfirm() {
    this.loadBlacklist()
  },

  openAddModal() {
    this.setData({ showAddModal: true, selectedUserId: '', reason: '' })
  },

  closeAddModal() {
    this.setData({ showAddModal: false, selectedUserId: '', reason: '' })
  },

  selectUser(event) {
    this.setData({ selectedUserId: event.currentTarget.dataset.id })
  },

  handleReasonInput(event) {
    this.setData({ reason: event.detail.value })
  },

  async handleAddToBlacklist() {
    const { selectedUserId, reason } = this.data
    if (!selectedUserId) {
      wx.showToast({ title: '请选择用户', icon: 'none' })
      return
    }
    if (!reason.trim()) {
      wx.showToast({ title: '请填写拉黑原因', icon: 'none' })
      return
    }
    if (this.data.processing) {
      return
    }

    this.setData({ processing: true })
    wx.showLoading({ title: '处理中' })

    try {
      await addToBlacklist(selectedUserId, reason)
      wx.hideLoading()
      wx.showToast({ title: '加入成功', icon: 'success' })
      this.closeAddModal()
      this.loadBlacklist()
      this.loadAllUsers()
    } catch (error) {
      wx.hideLoading()
      wx.showToast({ title: error.message || '操作失败', icon: 'none' })
    } finally {
      this.setData({ processing: false })
    }
  },

  handleRemoveFromBlacklist(event) {
    const userId = event.currentTarget.dataset.userId
    wx.showModal({
      title: '确认移除',
      content: '确定要将该用户移出黑名单吗？',
      success: async (res) => {
        if (!res.confirm) {
          return
        }
        this.setData({ processing: true })
        wx.showLoading({ title: '处理中' })
        try {
          await removeFromBlacklist(userId)
          wx.hideLoading()
          wx.showToast({ title: '移除成功', icon: 'success' })
          this.loadBlacklist()
          this.loadAllUsers()
        } catch (error) {
          wx.hideLoading()
          wx.showToast({ title: error.message || '操作失败', icon: 'none' })
        } finally {
          this.setData({ processing: false })
        }
      }
    })
  },

  noop() {},

  goBack() {
    wx.navigateBack()
  }
})
