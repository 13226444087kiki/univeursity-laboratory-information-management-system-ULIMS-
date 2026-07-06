const { BACKEND_BASE_URL } = require('../config')
const { STORAGE_KEYS } = require('./mock')

let authRedirecting = false

function clearStoredAuth() {
  const app = getApp && getApp()
  if (app && typeof app.clearCurrentUser === 'function') {
    app.clearCurrentUser()
  } else {
    wx.removeStorageSync(STORAGE_KEYS.session)
  }
  wx.removeStorageSync('lms.session.token')
}

function redirectToLoginOnUnauthorized() {
  if (authRedirecting) {
    return
  }

  authRedirecting = true
  clearStoredAuth()

  wx.reLaunch({
    url: '/pages/login/index',
    complete: () => {
      setTimeout(() => {
        authRedirecting = false
      }, 1200)
    }
  })
}

function request(options) {
  const app = getApp()
  const baseUrl = app && app.globalData && app.globalData.backendBaseUrl
    ? app.globalData.backendBaseUrl
    : BACKEND_BASE_URL
  const token = wx.getStorageSync('lms.session.token')
  const method = options.method || 'GET'
  const requestUrl = `${baseUrl}${options.url}`

  return new Promise((resolve, reject) => {
    if (!baseUrl) {
      reject(new Error('未配置后端接口域名'))
      return
    }

    wx.request({
      url: requestUrl,
      method,
      data: options.data || {},
      timeout: options.timeout || 10000,
      header: {
        'content-type': 'application/json',
        Authorization: token ? `Bearer ${token}` : ''
      },
      success(res) {
        const { data } = res
        if (res.statusCode === 401 || (data && data.code === 401)) {
          console.warn(`[LMS Mini Unauthorized] ${method} ${requestUrl}`)
          redirectToLoginOnUnauthorized()
          reject(new Error('登录状态已失效，请重新登录'))
          return
        }
        if (res.statusCode >= 200 && res.statusCode < 300 && (!data.code || data.code === 200)) {
          resolve(data.data)
          return
        }
        const errorMessage = (data && data.message) || '接口请求失败'
        console.error(`[LMS Mini Request Failed] ${method} ${requestUrl} -> ${errorMessage}`)
        reject(new Error(errorMessage))
      },
      fail(error) {
        const message = (error && (error.errMsg || error.message)) || '请求失败'
        console.error(`[LMS Mini Request Failed] ${method} ${requestUrl} -> ${message}`)
        reject(new Error(message))
      }
    })
  })
}

module.exports = {
  request
}
