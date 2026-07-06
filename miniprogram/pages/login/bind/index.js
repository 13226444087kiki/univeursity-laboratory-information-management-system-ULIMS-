const { ROLE_OPTIONS } = require('../../../utils/constants')
const { getCurrentUser } = require('../../../utils/auth')
const { getWechatLoginDraft, getRegisterDraft, clearRegisterDraft, registerUser, submitIdentityAuth } = require('../../../utils/service')

function getRoleMeta(role) {
  const roleInfo = ROLE_OPTIONS.find((item) => item.key === role) || ROLE_OPTIONS[0]
  const isStudent = roleInfo.key === 'student'
  return {
    role: roleInfo.key,
    roleLabel: roleInfo.label,
    identityLabel: isStudent ? '学号' : '工号',
    departmentLabel: isStudent ? '学院信息' : '部门信息',
    heroSubtitle: roleInfo.label
  }
}

Page({
  data: {
    pageTitle: '完善资料',
    role: 'student',
    roleLabel: '学生',
    identityLabel: '学号',
    departmentLabel: '学院信息',
    heroSubtitle: '',
    draft: null,
    flow: 'wechat',
    isRebind: false,
    submitText: '提交申请',
    phoneAuthorized: false,
    submitting: false,
    form: {
      username: '',
      name: '',
      phone: '',
      identityNo: '',
      department: ''
    }
  },

  onLoad(options) {
    const currentUser = getCurrentUser()
    if (currentUser) {
      wx.switchTab({ url: '/pages/home/index' })
      return
    }

    const flow = options.flow === 'password' ? 'password' : 'wechat'
    const draft = flow === 'password' ? getRegisterDraft() : getWechatLoginDraft()
    if (!draft) {
      wx.showToast({ title: flow === 'password' ? '请先填写注册账号信息' : '请先发起微信登录', icon: 'none' })
      setTimeout(() => {
        wx.reLaunch({ url: flow === 'password' ? `/pages/register/index?role=${options.role || 'student'}` : '/pages/login/index' })
      }, 400)
      return
    }

    const meta = getRoleMeta(options.role || draft.role || 'student')
    const isRebind = options.mode === 'rebind' || !!draft.existingUserId
    const isWechatFlow = flow === 'wechat'
    this.setData({
      draft,
      flow,
      isRebind,
      pageTitle: isWechatFlow ? (isRebind ? '重新提交微信资料' : '完善微信资料') : '完善注册资料',
      submitText: isWechatFlow ? (isRebind ? '重新提交申请' : '提交申请') : '提交申请',
      ...meta,
      form: {
        ...this.data.form,
        username: draft.username || '',
        name: draft.name || (draft.nickName && draft.nickName !== '微信用户' ? draft.nickName : ''),
        phone: draft.phone || '',
        identityNo: draft.identityNo || '',
        department: draft.department || ''
      }
    })
  },

  handleInput(event) {
    const field = event.currentTarget.dataset.field
    this.setData({
      [`form.${field}`]: event.detail.value
    })
  },

  handleGetPhoneNumber(event) {
    const success = event.detail && event.detail.errMsg && event.detail.errMsg.includes(':ok')
    const suggestedPhone = this.data.form.phone || (this.data.draft && this.data.draft.phone) || ''
    this.setData({
      phoneAuthorized: !!success,
      'form.phone': suggestedPhone
    })
    wx.showToast({
      title: success ? '已完成手机号授权，请确认或补充号码' : '未完成授权，可手动输入手机号',
      icon: 'none'
    })
  },

  async submit() {
    const { form, role, submitting, flow } = this.data
    if (submitting) {
      return
    }
    if (!form.username.trim() || !form.name.trim() || !form.phone.trim() || !form.identityNo.trim() || !form.department.trim()) {
      wx.showToast({ title: '请完整填写申请信息', icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    wx.showLoading({ title: '提交中' })
    try {
      let result = null
      if (flow === 'password') {
        const registerDraft = getRegisterDraft()
        if (!registerDraft) {
          throw new Error('注册信息已失效，请重新填写账号和密码')
        }
        result = await registerUser({
          role,
          username: registerDraft.username,
          password: registerDraft.password,
          name: form.name.trim(),
          phone: form.phone.trim(),
          identityNo: form.identityNo.trim(),
          department: form.department.trim()
        })
        clearRegisterDraft()
      } else {
        result = await submitIdentityAuth({
          role,
          username: form.username.trim(),
          name: form.name.trim(),
          phone: form.phone.trim(),
          identityNo: form.identityNo.trim(),
          department: form.department.trim()
        })
      }
      wx.hideLoading()
      if (result.status === 'approved') {
        wx.showToast({ title: '审核通过并已登录', icon: 'success' })
        wx.switchTab({ url: '/pages/home/index' })
        return
      }

      wx.showModal({
        title: '申请已提交',
        content: flow === 'password'
          ? '账号资料已提交至管理员后台，审核通过后可使用账号密码登录。'
          : '微信登录资料已提交至管理员后台，审核通过后可直接微信一键登录。',
        showCancel: false,
        confirmText: '返回登录',
        success: () => {
          const nextUrl = flow === 'password'
            ? `/pages/login/index?role=${role}&username=${encodeURIComponent(form.username.trim())}`
            : `/pages/login/index?role=${role}`
          wx.reLaunch({ url: nextUrl })
        }
      })
    } catch (error) {
      wx.hideLoading()
      wx.showToast({ title: error.message || '提交失败', icon: 'none' })
    } finally {
      this.setData({ submitting: false })
    }
  },

  backToRegister() {
    wx.navigateBack()
  }
})
