const { ensurePageAccess } = require('../../../utils/auth')
const { getSystemConfig, saveSystemConfig } = require('../../../utils/service')

Page({
  data: {
    config: null,
    form: {
      platformName: '',
      loginExpiryHours: '',
      preventDuplicateSubmit: true,
      enableConflictCheck: true,
      enableCapacityCheck: true,
      concurrencyTarget: '',
      pageLoadTargetMs: '',
      apiResponseTargetMs: ''
    },
    submitting: false
  },

  async onShow() {
    const user = ensurePageAccess({ route: '/pages/admin/system-config/index' })
    if (!user) {
      return
    }
    this.loadData()
  },

  async loadData() {
    try {
      const config = await getSystemConfig()
      this.setData({
        config,
        form: {
          platformName: config.base.platformName,
          loginExpiryHours: `${config.base.loginExpiryHours}`,
          preventDuplicateSubmit: !!config.businessRules.preventDuplicateSubmit,
          enableConflictCheck: !!config.businessRules.enableConflictCheck,
          enableCapacityCheck: !!config.businessRules.enableCapacityCheck,
          concurrencyTarget: `${config.performance.concurrencyTarget}`,
          pageLoadTargetMs: `${config.performance.pageLoadTargetMs}`,
          apiResponseTargetMs: `${config.performance.apiResponseTargetMs}`
        }
      })
    } catch (error) {
      wx.showToast({ title: error.message || '加载系统配置失败', icon: 'none' })
    }
  },

  handleInput(event) {
    const field = event.currentTarget.dataset.field
    this.setData({
      [`form.${field}`]: event.detail.value
    })
  },

  handleSwitch(event) {
    const field = event.currentTarget.dataset.field
    this.setData({
      [`form.${field}`]: !!event.detail.value
    })
  },

  async submit() {
    if (this.data.submitting) {
      return
    }
    this.setData({ submitting: true })
    wx.showLoading({ title: '保存中' })
    try {
      await saveSystemConfig({
        base: {
          platformName: this.data.form.platformName,
          tokenMode: 'JWT Token',
          transport: 'HTTPS',
          loginExpiryHours: Number(this.data.form.loginExpiryHours) || 12
        },
        businessRules: {
          preventDuplicateSubmit: !!this.data.form.preventDuplicateSubmit,
          enableConflictCheck: !!this.data.form.enableConflictCheck,
          enableCapacityCheck: !!this.data.form.enableCapacityCheck,
          allowTeacherApproval: true,
          allowAutoLowStockAlert: true
        },
        performance: {
          concurrencyTarget: Number(this.data.form.concurrencyTarget) || 1000,
          pageLoadTargetMs: Number(this.data.form.pageLoadTargetMs) || 2000,
          apiResponseTargetMs: Number(this.data.form.apiResponseTargetMs) || 1000
        },
        permissions: {
          model: 'RBAC',
          roles: ['student', 'teacher', 'admin', 'superAdmin'],
          hideUnauthorizedPages: true
        },
        privacy: {
          httpsOnly: true,
          tokenValidation: true,
          isolateDataByRole: true
        }
      })
      wx.hideLoading()
      wx.showToast({ title: '配置已保存', icon: 'success' })
      this.loadData()
    } catch (error) {
      wx.hideLoading()
      wx.showToast({ title: error.message || '保存配置失败', icon: 'none' })
    } finally {
      this.setData({ submitting: false })
    }
  }
})
