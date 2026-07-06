const { ROLE_OPTIONS } = require('../../utils/constants')
const { login, loginByWechat, getCurrentUser } = require('../../utils/service')

const DEMO_ACCOUNTS = {
  student: {
    title: '学生测试账号',
    username: 'stu2026001',
    password: '123456',
    tip: '可直接登录。若使用 stu2026002 / 123456，会提示待管理员审核。'
  },
  teacher: {
    title: '教师测试账号',
    username: 'tea2026001',
    password: '123456',
    tip: '可直接登录。若使用 tea2026002 / 123456，会提示已加入黑名单。'
  },
  admin: {
    title: '管理员测试账号',
    username: 'admin',
    password: '123456',
    tip: '请先选择“管理员”身份，再使用该账号登录。'
  }
}

function getRoleLabel(role) {
  const target = ROLE_OPTIONS.find((item) => item.key === role)
  return target ? target.label : '学生'
}

function getDemoAccount(role) {
  return DEMO_ACCOUNTS[role] || DEMO_ACCOUNTS.student
}

Page({
  data: {
    roles: ROLE_OPTIONS,
    activeRole: 'student',
    activeRoleLabel: '学生',
    demoAccount: getDemoAccount('student'),
    currentStep: 1,
    form: {
      username: '',
      password: ''
    },
    loading: false,
    wechatLoading: false
  },

  onLoad(options) {
    const role = options.role || this.data.activeRole
    const username = options.username || ''
    const nextData = {
      activeRole: role,
      activeRoleLabel: getRoleLabel(role),
      demoAccount: getDemoAccount(role),
      currentStep: options.role || options.username ? 2 : 1,
      'form.username': username || '',
      'form.password': ''
    }

    this.setData(nextData)
  },

  onShow() {
    const currentUser = getCurrentUser()
    if (currentUser) {
      wx.switchTab({ url: '/pages/home/index' })
    }
  },

  handleRoleSelect(event) {
    const role = event.currentTarget.dataset.role
    this.setData({
      activeRole: role,
      activeRoleLabel: getRoleLabel(role),
      demoAccount: getDemoAccount(role)
    })
    this.goNextStep()
  },

  goNextStep() {
    this.setData({ currentStep: 2 })
  },

  backToRoleStep() {
    this.setData({ currentStep: 1 })
  },

  handleInput(event) {
    const field = event.currentTarget.dataset.field
    this.setData({
      [`form.${field}`]: event.detail.value
    })
  },

  useDemoAccount() {
    const { demoAccount } = this.data
    this.setData({
      'form.username': demoAccount.username,
      'form.password': demoAccount.password
    })
    wx.showToast({
      title: '已填入测试账号',
      icon: 'none'
    })
  },

  async submitLogin() {
    const { form, activeRole, loading } = this.data
    if (loading) {
      return
    }
    if (!form.username || !form.password) {
      wx.showToast({ title: '请输入账号和密码', icon: 'none' })
      return
    }

    this.setData({ loading: true })
    wx.showLoading({ title: '登录中' })
    try {
      await login({
        username: form.username.trim(),
        password: form.password,
        role: activeRole
      })
      wx.hideLoading()
      wx.switchTab({ url: '/pages/home/index' })
    } catch (error) {
      wx.hideLoading()
      wx.showToast({
        title: error.message || '登录失败',
        icon: 'none'
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  requestWechatCode() {
    return new Promise((resolve) => {
      wx.login({
        success: (result) => {
          resolve(result.code || `mock-code-${Date.now()}`)
        },
        fail: () => {
          resolve(`mock-code-${Date.now()}`)
        }
      })
    })
  },

  requestWechatProfile() {
    return new Promise((resolve) => {
      if (!wx.getUserProfile) {
        resolve({
          nickName: '微信用户',
          avatarUrl: ''
        })
        return
      }

      wx.getUserProfile({
        desc: '用于完善微信登录与身份认证信息',
        success: (result) => {
          resolve(result.userInfo || {
            nickName: '微信用户',
            avatarUrl: ''
          })
        },
        fail: () => {
          resolve({
            nickName: '微信用户',
            avatarUrl: ''
          })
        }
      })
    })
  },

  async handleWechatLogin() {
    const { activeRole, wechatLoading } = this.data
    if (wechatLoading) {
      return
    }

    this.setData({ wechatLoading: true })
    wx.showLoading({ title: '授权中' })
    try {
      const [code, profile] = await Promise.all([
        this.requestWechatCode(),
        this.requestWechatProfile()
      ])
      const result = await loginByWechat({
        role: activeRole,
        code,
        nickName: profile.nickName,
        avatarUrl: profile.avatarUrl
      })
      wx.hideLoading()
      if (result.status === 'logged_in') {
        wx.showToast({ title: '微信登录成功', icon: 'success' })
        wx.switchTab({ url: '/pages/home/index' })
        return
      }
      const modeQuery = result.reason === 'rebind' ? '&mode=rebind' : ''
      wx.navigateTo({
        url: `/pages/login/bind/index?role=${activeRole}&flow=wechat${modeQuery}`
      })
    } catch (error) {
      wx.hideLoading()
      wx.showToast({
        title: error.message || '微信登录失败',
        icon: 'none'
      })
    } finally {
      this.setData({ wechatLoading: false })
    }
  },

  goRegister() {
    wx.navigateTo({
      url: `/pages/register/index?role=${this.data.activeRole}`
    })
  }
})
