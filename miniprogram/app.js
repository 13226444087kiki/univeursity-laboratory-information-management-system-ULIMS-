const { BACKEND_BASE_URL } = require('./config')
const { ensureMockData, STORAGE_KEYS } = require('./utils/mock')

function isDevtoolsEnvironment() {
  try {
    if (typeof wx !== 'undefined' && typeof wx.getSystemInfoSync === 'function') {
      const systemInfo = wx.getSystemInfoSync()
      return systemInfo && systemInfo.platform === 'devtools'
    }
  } catch (error) {
  }

  return false
}

function shouldEnableBackend(baseUrl) {
  if (!baseUrl || typeof baseUrl !== 'string') {
    return false
  }

  const normalized = baseUrl.trim().toLowerCase()
  if (!/^https?:\/\//.test(normalized)) {
    return false
  }

  const isLocalBackend = /^https?:\/\/(127\.0\.0\.1|localhost|0\.0\.0\.0)(:\d+)?(\/|$)/.test(normalized)
  if (!isLocalBackend) {
    return true
  }

  // Allow local backend debugging in WeChat DevTools, but keep it disabled on real devices.
  return isDevtoolsEnvironment()
}

const useBackend = shouldEnableBackend(BACKEND_BASE_URL)

App({
  onLaunch() {
    ensureMockData()
    this.globalData.currentUser = wx.getStorageSync(STORAGE_KEYS.session) || null
    if (this.globalData.useBackend && this.globalData.currentUser && !wx.getStorageSync('lms.session.token')) {
      this.clearCurrentUser()
    }
    console.info(`[LMS Mini] platform=${this.globalData.runtimePlatform} backendBaseUrl=${BACKEND_BASE_URL || 'unset'} useBackend=${this.globalData.useBackend}`)
    if (!this.globalData.useBackend && BACKEND_BASE_URL) {
      console.warn(`当前后端地址 ${BACKEND_BASE_URL} 不适用于真机直连，已自动切换为本地模拟数据模式。若在微信开发者工具调试，请重新编译后再试。`)
    }
  },

  globalData: {
    currentUser: null,
    useBackend,
    runtimePlatform: isDevtoolsEnvironment() ? 'devtools' : 'device',
    backendBaseUrl: BACKEND_BASE_URL,
    subscriptionTemplates: {
      equipmentBorrowLifecycle: []
    }
  },

  setCurrentUser(user) {
    this.globalData.currentUser = user
    wx.setStorageSync(STORAGE_KEYS.session, user)
  },

  clearCurrentUser() {
    this.globalData.currentUser = null
    wx.removeStorageSync(STORAGE_KEYS.session)
  }
})
