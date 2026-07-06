const { STORAGE_KEYS } = require('./mock')
const { PAGE_ROLE_RULES, ROLE_LABEL_MAP } = require('./constants')

function shouldRequireBackendToken() {
  const app = getApp && getApp()
  return !!(app && app.globalData && app.globalData.useBackend)
}

function getBackendToken() {
  return wx.getStorageSync('lms.session.token') || ''
}

function clearStoredAuth() {
  const app = getApp && getApp()
  if (app && typeof app.clearCurrentUser === 'function') {
    app.clearCurrentUser()
  } else {
    wx.removeStorageSync(STORAGE_KEYS.session)
  }
  wx.removeStorageSync('lms.session.token')
}

function expandAllowedRoles(allowedRoles = []) {
  const normalized = new Set(allowedRoles)
  if (normalized.has('admin')) {
    normalized.add('superAdmin')
  }
  if (normalized.has('superAdmin')) {
    normalized.add('admin')
  }
  return Array.from(normalized)
}

function getCurrentUser() {
  const app = getApp && getApp()
  const currentUser = app && app.globalData ? app.globalData.currentUser : null
  const storedUser = currentUser || wx.getStorageSync(STORAGE_KEYS.session) || null

  if (!storedUser) {
    return null
  }

  if (shouldRequireBackendToken() && !getBackendToken()) {
    clearStoredAuth()
    return null
  }

  return storedUser
}

function hasRole(user, allowedRoles = []) {
  if (!allowedRoles || !allowedRoles.length) {
    return true
  }
  if (!user || !user.role) {
    return false
  }
  return expandAllowedRoles(allowedRoles).includes(user.role)
}

function getRoleLabel(role) {
  return ROLE_LABEL_MAP[role] || role || '未定义角色'
}

function redirectToHome() {
  wx.switchTab({ url: '/pages/home/index' })
}

function ensurePageAccess(options = {}) {
  const user = getCurrentUser()
  if (!user) {
    wx.reLaunch({ url: '/pages/login/index' })
    return null
  }

  const route = options.route || ''
  const allowedRoles = expandAllowedRoles(options.allowedRoles || PAGE_ROLE_RULES[route] || [])
  if (allowedRoles.length && !hasRole(user, allowedRoles)) {
    const roleText = allowedRoles.map(getRoleLabel).join(' / ')
    wx.showToast({
      title: `${roleText}可访问`,
      icon: 'none'
    })
    setTimeout(() => {
      const pages = getCurrentPages()
      if (pages.length > 1) {
        wx.navigateBack()
      } else {
        redirectToHome()
      }
    }, 350)
    return null
  }

  return user
}

function ensureActionAccess(allowedRoles, message = '当前身份暂无权限执行此操作') {
  const user = getCurrentUser()
  if (!user) {
    wx.reLaunch({ url: '/pages/login/index' })
    return null
  }
  if (!hasRole(user, allowedRoles)) {
    wx.showToast({ title: message, icon: 'none' })
    return null
  }
  return user
}

module.exports = {
  getCurrentUser,
  hasRole,
  getRoleLabel,
  ensurePageAccess,
  ensureActionAccess
}
