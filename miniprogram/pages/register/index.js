const { ROLE_OPTIONS } = require('../../utils/constants')
const { getCurrentUser, getRegisterDraft, createRegisterDraft } = require('../../utils/service')

function getRoleMeta(role) {
  const roleInfo = ROLE_OPTIONS.find((item) => item.key === role) || ROLE_OPTIONS[0]
  return {
    activeRole: roleInfo.key,
    roleLabel: roleInfo.label
  }
}

function createForm() {
  return {
    username: '',
    password: '',
    confirmPassword: ''
  }
}

Page({
  data: {
    activeRole: 'student',
    roleLabel: '学生',
    submitting: false,
    form: createForm()
  },

  onLoad(options) {
    const user = getCurrentUser()
    if (user) {
      wx.switchTab({ url: '/pages/home/index' })
      return
    }

    const draft = getRegisterDraft()
    const role = options.role || (draft && draft.role) || 'student'
    const meta = getRoleMeta(role)
    const sameRoleDraft = draft && draft.role === role ? draft : null

    this.setData({
      ...meta,
      form: {
        username: sameRoleDraft ? sameRoleDraft.username : '',
        password: sameRoleDraft ? sameRoleDraft.password : '',
        confirmPassword: sameRoleDraft ? sameRoleDraft.password : ''
      }
    })
  },

  handleInput(event) {
    const field = event.currentTarget.dataset.field
    this.setData({
      [`form.${field}`]: event.detail.value
    })
  },

  async submit() {
    const { form, activeRole, submitting } = this.data
    if (submitting) {
      return
    }
    if (!form.username.trim() || !form.password || !form.confirmPassword) {
      wx.showToast({ title: '请完整填写账号信息', icon: 'none' })
      return
    }
    if (form.password !== form.confirmPassword) {
      wx.showToast({ title: '两次输入的密码不一致', icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    wx.showLoading({ title: '处理中' })
    try {
      await createRegisterDraft({
        role: activeRole,
        username: form.username.trim(),
        password: form.password
      })
      wx.hideLoading()
      wx.navigateTo({
        url: `/pages/login/bind/index?flow=password&role=${activeRole}`
      })
    } catch (error) {
      wx.hideLoading()
      wx.showToast({ title: error.message || '注册信息保存失败', icon: 'none' })
    } finally {
      this.setData({ submitting: false })
    }
  },

  backToLogin() {
    wx.reLaunch({
      url: `/pages/login/index?role=${this.data.activeRole}`
    })
  }
})
