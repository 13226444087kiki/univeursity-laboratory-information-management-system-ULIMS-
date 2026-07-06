const { TIME_SLOTS, RESERVATION_STATUS, EQUIPMENT_STATUS, EQUIPMENT_REQUEST_STATUS, CONSUMABLE_STATUS, APPROVAL_TABS_BY_ROLE, ROLE_LABEL_MAP } = require('./constants')
const { createStatusClass, formatDate, formatDateTime, formatTodayLabel, getWeekdayLabel, getWeekIndex, clone } = require('./format')
const { request } = require('./request')
const { STORAGE_KEYS, ensureMockData, readStore, writeStore, createId } = require('./mock')

function getAppConfig() {
  const app = getApp()
  return app && app.globalData ? app.globalData : { useBackend: false }
}

function getSession() {
  return wx.getStorageSync(STORAGE_KEYS.session) || null
}

function saveSession(session) {
  const app = getApp()
  if (app && app.setCurrentUser) {
    app.setCurrentUser(session)
    return
  }
  wx.setStorageSync(STORAGE_KEYS.session, session)
}

function clearSession() {
  const app = getApp()
  if (app && app.clearCurrentUser) {
    app.clearCurrentUser()
    return
  }
  wx.removeStorageSync(STORAGE_KEYS.session)
}

function shouldUseBackend() {
  return !!getAppConfig().useBackend
}

function assertUserRole(allowedRoles, message = '当前身份暂无权限执行此操作') {
  const user = getCurrentUser()
  const normalizedRoles = new Set(allowedRoles || [])
  if (normalizedRoles.has('admin')) {
    normalizedRoles.add('superAdmin')
  }
  if (!user || !normalizedRoles.has(user.role)) {
    throw new Error(message)
  }
  return user
}

function isAdminRole(user) {
  return !!user && ['admin', 'superAdmin'].includes(user.role)
}

function isTeacherOrAdminRole(user) {
  return !!user && ['teacher', 'admin', 'superAdmin'].includes(user.role)
}

function getApprovalScopesByRole(role) {
  return APPROVAL_TABS_BY_ROLE[role] || []
}

function getStudentUsers() {
  return readStore(STORAGE_KEYS.users, []).filter((item) => (
    item.role === 'student' &&
    (item.auditStatus || 'approved') === 'approved' &&
    !item.blacklisted
  ))
}

function getAvailableTeachers() {
  ensureMockData()
  return readStore(STORAGE_KEYS.users, []).filter((item) => (
    item.role === 'teacher' &&
    (item.auditStatus || 'approved') === 'approved' &&
    !item.blacklisted
  ))
}

function buildSessionFromUser(user) {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    studentNo: user.studentNo,
    department: user.department,
    phone: user.phone,
    avatarUrl: user.wechatAvatar || '',
    wechatBound: !!user.wechatOpenId
  }
}

function getWechatDeviceProfile() {
  ensureMockData()
  return wx.getStorageSync(STORAGE_KEYS.wechatDeviceProfile) || null
}

function saveWechatDeviceProfile(profile) {
  wx.setStorageSync(STORAGE_KEYS.wechatDeviceProfile, profile)
}

function getWechatLoginDraft() {
  ensureMockData()
  return wx.getStorageSync(STORAGE_KEYS.wechatLoginDraft) || null
}

function getRegisterDraft() {
  ensureMockData()
  return wx.getStorageSync(STORAGE_KEYS.registerDraft) || null
}

function saveRegisterDraft(draft) {
  wx.setStorageSync(STORAGE_KEYS.registerDraft, draft)
}

function clearRegisterDraft() {
  wx.removeStorageSync(STORAGE_KEYS.registerDraft)
}

function saveWechatLoginDraft(draft) {
  wx.setStorageSync(STORAGE_KEYS.wechatLoginDraft, draft)
}

function clearWechatLoginDraft() {
  wx.removeStorageSync(STORAGE_KEYS.wechatLoginDraft)
}

function validatePhone(phone) {
  return /^1\d{10}$/.test(`${phone || ''}`.trim())
}

function canManageCourse(user, course) {
  if (!user || !course) {
    return false
  }
  if (isAdminRole(user)) {
    return true
  }
  return (
    `${course.teacherId || ''}` === `${user.id}` ||
    course.teacherName === user.name
  )
}

const USER_AUDIT_STATUS_MAP = {
  pending: { text: '待审核', className: 'status-pending' },
  approved: { text: '已通过', className: 'status-approved' },
  rejected: { text: '已驳回', className: 'status-rejected' }
}

const USER_PERMISSION_TEXT = {
  student: '实验室预约、课程查看、设备借用、耗材申请、签到签退与实验报告提交',
  teacher: '课程发布、设备与耗材审批、签到管理与实验成绩录入',
  admin: '用户管理、实验室管理、设备管理、耗材管理、数据统计与系统配置',
  superAdmin: '全局权限管理、系统治理、资源配置与管理员能力全量访问'
}

const LAB_COVER_MAP = {
  L101: '/assets/labs/l101.svg',
  L102: '/assets/labs/l102.svg',
  L103: '/assets/labs/l103.svg',
  L104: '/assets/labs/l104.svg'
}

function countAvailableAdmins(users, excludeUserId = '') {
  return users.filter((item) => (
    ['admin', 'superAdmin'].includes(item.role) &&
    (item.auditStatus || 'approved') === 'approved' &&
    !item.blacklisted &&
    `${item.id}` !== `${excludeUserId}`
  )).length
}

function getUserReviewState(item = {}) {
  const accountAuditStatus = item.auditStatus || 'approved'
  const hasPendingWechatReview = (
    accountAuditStatus === 'approved' &&
    !!item.pendingWechatOpenId &&
    item.wechatAuditStatus === 'pending'
  )
  const hasRejectedWechatReview = (
    accountAuditStatus === 'approved' &&
    !!item.pendingWechatOpenId &&
    item.wechatAuditStatus === 'rejected'
  )

  if (hasPendingWechatReview) {
    return {
      status: 'pending',
      text: '微信待审核',
      className: USER_AUDIT_STATUS_MAP.pending.className,
      type: 'wechat',
      remark: item.wechatAuditRemark || '待管理员审核微信登录绑定',
      reviewedAt: item.wechatReviewedAt || '',
      reviewedByName: item.wechatReviewedByName || ''
    }
  }

  if (hasRejectedWechatReview) {
    return {
      status: 'rejected',
      text: '微信已驳回',
      className: USER_AUDIT_STATUS_MAP.rejected.className,
      type: '',
      remark: item.wechatAuditRemark || '微信登录绑定审核未通过',
      reviewedAt: item.wechatReviewedAt || '',
      reviewedByName: item.wechatReviewedByName || ''
    }
  }

  const statusConfig = USER_AUDIT_STATUS_MAP[accountAuditStatus] || USER_AUDIT_STATUS_MAP.pending
  return {
    status: accountAuditStatus,
    text: statusConfig.text,
    className: statusConfig.className,
    type: accountAuditStatus === 'approved' ? '' : 'account',
    remark: item.auditRemark || '',
    reviewedAt: item.reviewedAt || '',
    reviewedByName: item.reviewedByName || ''
  }
}

function buildUserRecord(item, users = [], currentUserId = '') {
  const auditStatus = item.auditStatus || 'approved'
  const reviewState = getUserReviewState(item)
  const blacklisted = !!item.blacklisted
  const isSelf = `${currentUserId}` === `${item.id}`
  const isProtectedAdmin = (
    ['admin', 'superAdmin'].includes(item.role) &&
    auditStatus === 'approved' &&
    !blacklisted &&
    countAvailableAdmins(users, item.id) === 0
  )

  return {
    ...item,
    auditStatus,
    blacklisted,
    roleLabel: ROLE_LABEL_MAP[item.role] || item.role || '未定义角色',
    auditStatusText: reviewState.text,
    auditStatusClass: reviewState.className,
    blacklistText: blacklisted ? '黑名单' : '正常',
    blacklistClass: blacklisted ? 'status-maintenance' : 'status-approved',
    permissionsText: USER_PERMISSION_TEXT[item.role] || '基础访问权限',
    auditRemark: item.auditRemark || '',
    reviewRemarkText: reviewState.remark,
    reviewedAt: item.reviewedAt || '',
    reviewedByName: item.reviewedByName || '',
    reviewedAtDisplay: reviewState.reviewedAt,
    reviewedByNameDisplay: reviewState.reviewedByName,
    roleUpdatedAt: item.roleUpdatedAt || '',
    roleUpdatedByName: item.roleUpdatedByName || '',
    blacklistReason: item.blacklistReason || '',
    blacklistAt: item.blacklistAt || '',
    blacklistByName: item.blacklistByName || '',
    reviewQueueStatus: reviewState.status,
    reviewType: reviewState.type,
    reviewTypeText: reviewState.type === 'wechat' ? '微信登录绑定申请' : reviewState.type === 'account' ? '账号开通申请' : '',
    approveText: reviewState.type === 'wechat' ? '通过绑定' : '通过审核',
    rejectText: reviewState.type === 'wechat' ? '驳回绑定' : '驳回审核',
    isSelf,
    isProtectedAdmin,
    canReview: !isSelf && !!reviewState.type,
    canAssignRole: !isSelf && auditStatus === 'approved',
    canToggleBlacklist: !isSelf && !isProtectedAdmin
  }
}

function getUserRecordWeight(item = {}) {
  if (item.reviewQueueStatus === 'pending') {
    return 0
  }
  if (item.blacklisted) {
    return 1
  }
  if (item.reviewQueueStatus === 'rejected') {
    return 2
  }
  return 3
}

function normalizeUserRecords(list = [], currentUserId = '') {
  const users = Array.isArray(list) ? list : []
  return users
    .map((item) => buildUserRecord(item, users, currentUserId))
    .sort((left, right) => getUserRecordWeight(left) - getUserRecordWeight(right))
}

function syncSessionUser(user) {
  const currentUser = getCurrentUser()
  if (!currentUser || `${currentUser.id}` !== `${user.id}`) {
    return
  }
  if ((user.auditStatus || 'approved') !== 'approved' || user.blacklisted) {
    logout()
    return
  }
  saveSession(buildSessionFromUser(user))
}

function getLabCoverImage(lab = {}) {
  return lab.coverImage || LAB_COVER_MAP[lab.id] || '/assets/labs/default.svg'
}

function getTimeSlotWeight(timeSlot = '') {
  const [start = '00:00'] = `${timeSlot}`.split('-')
  return Number(start.replace(':', '')) || 0
}

function compareReservationSchedule(left, right) {
  if (left.date !== right.date) {
    return `${left.date}`.localeCompare(`${right.date}`)
  }
  return getTimeSlotWeight(left.timeSlot) - getTimeSlotWeight(right.timeSlot)
}

function buildLabReservationMeta(lab, reservations = []) {
  const today = formatDate(new Date())
  const now = formatDateTime(new Date()).slice(11, 16)
  const currentSlotWeight = Number(now.replace(':', '')) || 0
  const relatedReservations = reservations
    .filter((item) => (
      `${item.labId}` === `${lab.id}` &&
      !['cancelled', 'rejected'].includes(item.status)
    ))
    .sort(compareReservationSchedule)
  const todayReservations = relatedReservations.filter((item) => item.date === today)
  const pendingReservations = relatedReservations.filter((item) => item.status === 'pending')
  const approvedReservations = relatedReservations.filter((item) => item.status === 'approved')
  const nextReservation = relatedReservations.find((item) => (
    item.date > today ||
    (item.date === today && getTimeSlotWeight(item.timeSlot) >= currentSlotWeight)
  )) || relatedReservations[0] || null

  return {
    coverImage: getLabCoverImage(lab),
    todayReservationCount: todayReservations.length,
    pendingReservationCount: pendingReservations.length,
    approvedReservationCount: approvedReservations.length,
    activeCount: todayReservations.length,
    currentReservationText: todayReservations.length ? `今日已排 ${todayReservations.length} 场` : '今日暂无预约',
    reservationSummaryText: pendingReservations.length ? `待审核 ${pendingReservations.length} 条` : approvedReservations.length ? `已生效 ${approvedReservations.length} 条` : '暂无生效预约',
    nextReservationText: nextReservation ? `${nextReservation.date} ${nextReservation.timeSlot}` : '暂无预约安排'
  }
}

function buildReservationCheckInMeta(item) {
  const today = formatDate(new Date())
  const approved = ['approved', 'completed'].includes(item.status)
  const checkedIn = !!item.checkedInAt
  const checkedOut = !!item.checkedOutAt

  let checkInTip = '审批通过后生成签到码'
  if (checkedOut) {
    checkInTip = `已于 ${item.checkedOutAt} 完成签退`
  } else if (checkedIn) {
    checkInTip = `已于 ${item.checkedInAt} 完成签到`
  } else if (approved && item.date === today) {
    checkInTip = '请在到场后出示二维码完成签到'
  } else if (approved) {
    checkInTip = `${item.date} 当天可使用签到码核验入场`
  }

  return {
    checkedIn,
    checkedOut,
    canCheckOut: approved && item.date === today && checkedIn && !checkedOut,
    checkInStatusText: checkedOut ? '已签退' : checkedIn ? '已签到' : approved ? '待签到' : '待审批',
    checkInStatusClass: checkedOut ? 'status-completed' : checkedIn ? 'status-approved' : approved ? 'status-pending' : createStatusClass(item.status),
    checkInTip,
    checkInAvailable: approved,
    canCheckIn: approved && item.date === today && !checkedIn,
    checkInExpiresText: approved ? `${item.date} 当天有效` : '审批通过后生效'
  }
}

function buildLabCard(lab, reservations = []) {
  return {
    ...lab,
    ...buildLabReservationMeta(lab, reservations),
    statusText: {
      available: '空闲可约',
      occupied: '当前使用中',
      maintenance: '维护中'
    }[lab.status] || '待确认',
    statusClass: createStatusClass(lab.status)
  }
}

function buildReservationCard(item) {
  return {
    ...item,
    ...buildReservationCheckInMeta(item),
    statusText: RESERVATION_STATUS[item.status] || '处理中',
    statusClass: createStatusClass(item.status)
  }
}

function buildEquipmentCard(item) {
  return {
    ...item,
    statusText: EQUIPMENT_STATUS[item.status] || '待处理',
    statusClass: createStatusClass(item.status)
  }
}

function buildEquipmentRequest(item, equipmentMap = new Map()) {
  const equipment = equipmentMap.get(item.equipmentId) || {}
  const scanCode = item.scanCode || equipment.no || `EQ-${item.equipmentId}`
  const borrowTime = normalizeTime(item.borrowTime, '09:00')
  const returnTime = normalizeTime(item.returnTime, '18:00')
  return {
    ...item,
    equipmentNo: item.equipmentNo || equipment.no || '',
    model: item.model || equipment.model || '',
    category: item.category || equipment.category || '',
    location: item.location || equipment.location || '',
    borrowTime,
    returnTime,
    scanCode,
    statusText: EQUIPMENT_REQUEST_STATUS[item.status] || '处理中',
    statusClass: createStatusClass(item.status),
    canBorrowByScan: item.status === 'approved',
    canReturnByScan: ['borrowed', 'overdue'].includes(item.status),
    borrowWindow: `${formatScheduleLabel(item.borrowDate, borrowTime, '09:00')} 至 ${formatScheduleLabel(item.returnDate, returnTime, '18:00')}`
  }
}

function buildConsumableRequest(item) {
  return {
    ...item,
    statusText: CONSUMABLE_STATUS[item.status] || '待处理',
    statusClass: createStatusClass(item.status)
  }
}

function notifyConsumableLowStock(consumable) {
  if (!consumable || Number(consumable.stock) > Number(consumable.warningValue)) {
    return
  }

  const content = `${consumable.name} 当前库存 ${consumable.stock}${consumable.unit}，已低于预警值 ${consumable.warningValue}${consumable.unit}，请及时补货。`
  const messages = readStore(STORAGE_KEYS.messages, [])
  const duplicated = messages.find((item) => (
    item.category === 'alert' &&
    item.recipientRole === 'admin' &&
    item.title === '耗材库存预警' &&
    item.content === content
  ))

  if (duplicated) {
    return
  }
  pushMessage({
    category: 'alert',
    title: '耗材库存预警',
    content,
    recipientRole: 'admin',
    targetPage: '/pages/admin/consumable-manage/index'
  })
}

function pushMessage(message) {
  const messages = readStore(STORAGE_KEYS.messages, [])
  messages.unshift({
    id: createId('M'),
    read: false,
    createdAt: formatDateTime(new Date()),
    ...message
  })
  writeStore(STORAGE_KEYS.messages, messages)
}

function pushRoleMessages(roles, message) {
  roles.forEach((role) => {
    pushMessage({
      ...message,
      recipientRole: role
    })
  })
}

function compareDateOnly(left, right) {
  return formatDate(left).localeCompare(formatDate(right))
}

function normalizeTime(value, fallback = '00:00') {
  if (!value || typeof value !== 'string') {
    return fallback
  }
  return /^\d{2}:\d{2}$/.test(value) ? value : fallback
}

function buildScheduleDateTime(dateValue, timeValue, fallbackTime = '00:00') {
  if (!dateValue) {
    return null
  }
  const normalizedDate = formatDate(dateValue)
  const normalizedTime = normalizeTime(timeValue, fallbackTime)
  return new Date(`${normalizedDate}T${normalizedTime}:00`)
}

function formatScheduleLabel(dateValue, timeValue, fallbackTime = '00:00') {
  if (!dateValue) {
    return ''
  }
  return `${formatDate(dateValue)} ${normalizeTime(timeValue, fallbackTime)}`
}

function notifyEquipmentReminder(request, title, content) {
  if (request.notifyMiniProgram !== false) {
    pushMessage({
      category: 'alert',
      title,
      content,
      recipientId: request.applicantId
    })
  }
  if (request.notifySubscribe !== false) {
    pushMessage({
      category: 'system',
      title: `订阅提醒：${title}`,
      content,
      recipientId: request.applicantId
    })
  }
}

function syncEquipmentBorrowingState() {
  ensureMockData()
  const equipment = readStore(STORAGE_KEYS.equipment, [])
  const requests = readStore(STORAGE_KEYS.equipmentRequests, [])
  const now = new Date()

  let requestsChanged = false
  const nextRequests = requests.map((item) => {
    const nextItem = { ...item }
    const returnAt = buildScheduleDateTime(nextItem.returnDate, nextItem.returnTime, '18:00')
    if (['approved', 'borrowed', 'overdue'].includes(nextItem.status) && returnAt && returnAt.getTime() < now.getTime()) {
      if (nextItem.status !== 'overdue') {
        nextItem.status = 'overdue'
        requestsChanged = true
      }
      if (!nextItem.overdueNotifiedAt) {
        nextItem.overdueNotifiedAt = formatDateTime(new Date())
        const overdueReturnLabel = formatScheduleLabel(nextItem.returnDate, nextItem.returnTime, '18:00')
        notifyEquipmentReminder(
          nextItem,
          '设备借用已超期',
          `${nextItem.equipmentName} 已超过归还时间 ${overdueReturnLabel}，请尽快扫码归还。`
        )
        requestsChanged = true
      }
    }
    return nextItem
  })

  const activeRequestMap = new Map()
  nextRequests.forEach((item) => {
    if (!activeRequestMap.has(item.equipmentId) && ['approved', 'borrowed', 'overdue'].includes(item.status)) {
      activeRequestMap.set(item.equipmentId, item)
    }
  })

  let equipmentChanged = false
  const nextEquipment = equipment.map((item) => {
    if (['maintenance', 'scrapped'].includes(item.status)) {
      return item
    }
    const active = activeRequestMap.get(item.id)
    let nextStatus = item.status
    if (active) {
      nextStatus = active.status === 'approved' ? 'reserved' : active.status === 'overdue' ? 'overdue' : 'borrowed'
    } else if (['reserved', 'borrowed', 'overdue'].includes(item.status)) {
      nextStatus = 'idle'
    }
    if (nextStatus !== item.status) {
      equipmentChanged = true
      return {
        ...item,
        status: nextStatus
      }
    }
    return item
  })

  if (requestsChanged) {
    writeStore(STORAGE_KEYS.equipmentRequests, nextRequests)
  }
  if (equipmentChanged) {
    writeStore(STORAGE_KEYS.equipment, nextEquipment)
  }

  return {
    equipment: equipmentChanged ? nextEquipment : equipment,
    requests: requestsChanged ? nextRequests : requests
  }
}

function updateEquipmentStatus(equipmentId, status) {
  const equipment = readStore(STORAGE_KEYS.equipment, [])
  const index = equipment.findIndex((item) => `${item.id}` === `${equipmentId}`)
  if (index > -1) {
    equipment[index].status = status
    writeStore(STORAGE_KEYS.equipment, equipment)
  }
}

function matchesEquipmentScan(scanResult, request) {
  const normalized = `${scanResult || ''}`.trim()
  if (!normalized) {
    return false
  }
  const values = [
    request.scanCode,
    request.equipmentNo,
    request.equipmentId,
    `EQ-${request.equipmentId}`,
    `NO-${request.equipmentNo}`
  ].filter(Boolean).map((item) => `${item}`.trim())
  return values.includes(normalized)
}

async function tryBackendRooms() {
  const rooms = await request({ url: '/api/v1/rooms' })
  return rooms.map((room) => buildLabCard({
    id: room.RoomID || room.id,
    name: room.RoomName || room.room_name,
    building: room.BuildingName || room.building_name || '实验楼',
    roomNumber: room.RoomNumber || room.room_number || '',
    capacity: room.SeatCount || room.seat_count || 0,
    status: room.IsAvailable === 1 ? 'available' : 'occupied',
    openTime: '请以管理员设置为准',
    description: room.Description || '实验室信息由后台同步',
    equipment: ['待同步'],
    guide: '详情将按后台房间信息展示。',
    activeCount: 0
  }))
}

async function tryBackendCourses() {
  const courses = await request({ url: '/api/v1/courses' })
  return courses.map((course, index) => ({
    id: course.CourseID || `${index + 1}`,
    name: course.CourseName || course.course_name,
    teacherName: '待分配教师',
    date: formatTodayLabel(),
    timeSlot: TIME_SLOTS[index % TIME_SLOTS.length],
    labId: '',
    labName: '待安排实验室',
    status: index === 0 ? 'ongoing' : 'upcoming',
    className: '待排班级',
    scoreStatus: '待开始'
  }))
}

async function login(payload) {
  ensureMockData()

  if (shouldUseBackend() && payload.role === 'admin') {
    try {
      const auth = await request({
        url: '/api/v1/auth/login',
        method: 'POST',
        data: {
          username: payload.username,
          password: payload.password
        }
      })
      const session = {
        id: auth.user.id,
        username: auth.user.username,
        name: auth.user.name,
        role: 'admin',
        department: '实验中心',
        token: auth.token
      }
      saveSession(session)
      wx.setStorageSync('lms.session.token', auth.token)
      return session
    } catch (error) {
      console.warn('后台登录失败，已切换本地 mock 登录。', error)
    }
  }

  const users = readStore(STORAGE_KEYS.users, [])
  const matched = users.find((item) => item.username === payload.username && item.password === payload.password && item.role === payload.role)
  if (!matched) {
    throw new Error('账号、密码或身份不匹配')
  }
  if ((matched.auditStatus || 'approved') === 'pending') {
    throw new Error('账号待管理员审核，请稍后再试')
  }
  if ((matched.auditStatus || 'approved') === 'rejected') {
    throw new Error('账号审核未通过，请联系管理员')
  }
  if (matched.blacklisted) {
    throw new Error(`账号已被加入黑名单${matched.blacklistReason ? `：${matched.blacklistReason}` : ''}`)
  }

  const session = buildSessionFromUser(matched)
  saveSession(session)
  return session
}

async function loginByWechat(payload = {}) {
  ensureMockData()
  const role = payload.role || 'student'
  const now = formatDateTime(new Date())
  const currentProfile = getWechatDeviceProfile()
  const nextProfile = currentProfile || {
    openId: `WX-${createId('OPEN')}`,
    unionId: `WU-${createId('UNION')}`,
    nickName: payload.nickName || '微信用户',
    avatarUrl: payload.avatarUrl || '',
    createdAt: now
  }

  nextProfile.nickName = payload.nickName || nextProfile.nickName || '微信用户'
  nextProfile.avatarUrl = payload.avatarUrl || nextProfile.avatarUrl || ''
  nextProfile.lastCode = payload.code || nextProfile.lastCode || ''
  nextProfile.updatedAt = now
  saveWechatDeviceProfile(nextProfile)

  const users = readStore(STORAGE_KEYS.users, [])
  const boundUser = users.find((item) => item.wechatOpenId === nextProfile.openId)
  const pendingBindingUser = users.find((item) => item.pendingWechatOpenId === nextProfile.openId)

  if (boundUser) {
    if (boundUser.role !== role) {
      throw new Error(`该微信已绑定${ROLE_LABEL_MAP[boundUser.role]}身份，请切换身份后再登录`)
    }
    if ((boundUser.auditStatus || 'approved') === 'pending') {
      throw new Error('身份认证待管理员审核，请稍后再试')
    }
    if ((boundUser.auditStatus || 'approved') === 'rejected') {
      const draft = {
        role,
        openId: nextProfile.openId,
        nickName: nextProfile.nickName,
        avatarUrl: nextProfile.avatarUrl,
        existingUserId: boundUser.id,
        username: boundUser.username || '',
        name: boundUser.name || '',
        phone: boundUser.phone || '',
        identityNo: boundUser.studentNo || '',
        department: boundUser.department || '',
        createdAt: now
      }
      saveWechatLoginDraft(draft)
      return {
        status: 'needs_binding',
        reason: 'rebind',
        draft
      }
    }
    if (boundUser.blacklisted) {
      throw new Error(`账号已被加入黑名单${boundUser.blacklistReason ? `：${boundUser.blacklistReason}` : ''}`)
    }

    const index = users.findIndex((item) => `${item.id}` === `${boundUser.id}`)
    if (index > -1) {
      users[index] = {
        ...users[index],
        authChannel: 'wechat',
        wechatNickName: nextProfile.nickName,
        wechatAvatar: nextProfile.avatarUrl,
        lastWechatLoginAt: now
      }
      writeStore(STORAGE_KEYS.users, users)
    }

    clearWechatLoginDraft()
    const session = buildSessionFromUser(index > -1 ? users[index] : boundUser)
    saveSession(session)
    return {
      status: 'logged_in',
      session
    }
  }

  if (pendingBindingUser) {
    if (pendingBindingUser.role !== role) {
      throw new Error(`该微信正在申请${ROLE_LABEL_MAP[pendingBindingUser.role]}身份，请切换身份后再登录`)
    }
    if (pendingBindingUser.blacklisted) {
      throw new Error(`账号已被加入黑名单${pendingBindingUser.blacklistReason ? `：${pendingBindingUser.blacklistReason}` : ''}`)
    }

    const draft = {
      role,
      openId: nextProfile.openId,
      nickName: nextProfile.nickName,
      avatarUrl: nextProfile.avatarUrl,
      existingUserId: pendingBindingUser.id,
      username: pendingBindingUser.username || '',
      name: pendingBindingUser.name || '',
      phone: pendingBindingUser.phone || '',
      identityNo: pendingBindingUser.studentNo || '',
      department: pendingBindingUser.department || '',
      createdAt: now
    }
    saveWechatLoginDraft(draft)

    if (pendingBindingUser.wechatAuditStatus === 'pending') {
      throw new Error('微信登录绑定待管理员审核，请审核通过后再登录')
    }

    return {
      status: 'needs_binding',
      reason: 'rebind',
      draft
    }
  }

  const draft = {
    role,
    openId: nextProfile.openId,
    nickName: nextProfile.nickName,
    avatarUrl: nextProfile.avatarUrl,
    createdAt: now
  }
  saveWechatLoginDraft(draft)
  return {
    status: 'needs_binding',
    draft
  }
}

async function submitIdentityAuth(payload) {
  ensureMockData()
  const draft = getWechatLoginDraft()
  if (!draft || !draft.openId) {
    throw new Error('微信登录状态已失效，请重新发起微信登录')
  }

  const role = payload.role || draft.role || 'student'
  const username = `${payload.username || draft.username || ''}`.trim()
  const name = `${payload.name || ''}`.trim()
  const department = `${payload.department || ''}`.trim()
  const identityNo = `${payload.identityNo || ''}`.trim()
  const phone = `${payload.phone || ''}`.trim()
  const now = formatDateTime(new Date())

  if (!ROLE_LABEL_MAP[role]) {
    throw new Error('请选择有效身份')
  }
  if (!username || !name || !department || !identityNo) {
    throw new Error('请完整填写身份认证信息')
  }
  if (!validatePhone(phone)) {
    throw new Error('请输入有效的手机号')
  }

  const users = readStore(STORAGE_KEYS.users, [])
  const existingOpenIdUser = users.find((item) => item.wechatOpenId === draft.openId)
  const existingPendingWechatUser = users.find((item) => item.pendingWechatOpenId === draft.openId)
  const existingUsernameUser = users.find((item) => `${item.username || ''}`.toLowerCase() === username.toLowerCase())
  const existingIdentityUser = users.find((item) => (
    `${item.studentNo || ''}` === identityNo &&
    item.role === role
  ))

  if ((existingOpenIdUser && existingOpenIdUser.role !== role) || (existingPendingWechatUser && existingPendingWechatUser.role !== role)) {
    throw new Error('该微信已存在其他身份申请，请联系管理员处理')
  }
  if (existingUsernameUser && existingUsernameUser.role !== role) {
    throw new Error('该账号已用于其他身份，请更换账号后重试')
  }
  if (existingUsernameUser && existingIdentityUser && `${existingIdentityUser.id}` !== `${existingUsernameUser.id}`) {
    throw new Error('用户名与学号/工号信息不匹配，请核对后重试')
  }
  if (existingOpenIdUser && existingIdentityUser && `${existingIdentityUser.id}` !== `${existingOpenIdUser.id}`) {
    throw new Error('该微信已绑定其他账号，请联系管理员处理')
  }

  let target = existingOpenIdUser || existingPendingWechatUser || existingUsernameUser || existingIdentityUser
  let targetIndex = target ? users.findIndex((item) => `${item.id}` === `${target.id}`) : -1

  if (target && target.username && target.username.toLowerCase() !== username.toLowerCase() && (target.auditStatus || 'approved') === 'approved') {
    throw new Error('该账号已存在，请填写已审核通过的账号名')
  }
  if (target && target.name && target.name !== name && (target.auditStatus || 'approved') === 'approved') {
    throw new Error('姓名与当前学号/工号档案不匹配，请核对后重试')
  }
  if (target && target.blacklisted) {
    throw new Error(`账号已被加入黑名单${target.blacklistReason ? `：${target.blacklistReason}` : ''}`)
  }

  const isApprovedAccount = !!target && (target.auditStatus || 'approved') === 'approved'

  if (!target && existingUsernameUser) {
    throw new Error('该账号已存在，请更换后重试')
  }

  if (isApprovedAccount) {
    const nextUser = {
      ...target,
      pendingWechatOpenId: draft.openId,
      pendingWechatNickName: draft.nickName || '',
      pendingWechatAvatar: draft.avatarUrl || '',
      wechatAuditStatus: 'pending',
      wechatAuditRemark: '待管理员审核微信登录绑定',
      wechatSubmittedAt: now,
      wechatReviewedAt: '',
      wechatReviewedById: '',
      wechatReviewedByName: '',
      authType: role
    }
    users.splice(targetIndex, 1, nextUser)
    writeStore(STORAGE_KEYS.users, users)
    clearWechatLoginDraft()

    pushRoleMessages(['admin'], {
      category: 'system',
      title: '新的微信绑定申请',
      content: `${target.name} 提交了${ROLE_LABEL_MAP[role]}微信登录绑定申请，请及时审核。`,
      targetPage: '/pages/admin/users/index'
    })
    pushMessage({
      category: 'system',
      title: '微信绑定申请已提交',
      content: '当前微信登录绑定申请已提交，审核通过后即可直接使用微信一键登录。',
      recipientId: target.id,
      targetPage: '/pages/mine/index'
    })

    return {
      status: 'pending',
      reviewType: 'wechat',
      userId: target.id
    }
  }

  const nextUser = {
    ...(target || {}),
    id: target ? target.id : createId('U'),
    username,
    password: target ? (target.password || '') : '',
    role,
    name,
    studentNo: identityNo,
    department,
    phone,
    auditStatus: 'pending',
    auditRemark: '待管理员审核身份信息',
    blacklisted: target ? !!target.blacklisted : false,
    wechatOpenId: draft.openId,
    wechatNickName: draft.nickName || '',
    wechatAvatar: draft.avatarUrl || '',
    pendingWechatOpenId: '',
    pendingWechatNickName: '',
    pendingWechatAvatar: '',
    wechatAuditStatus: '',
    wechatAuditRemark: '',
    authChannel: 'wechat',
    authType: role,
    phoneBoundAt: now,
    identityBoundAt: now,
    identitySubmittedAt: now,
    reviewedAt: '',
    reviewedById: '',
    reviewedByName: ''
  }

  if (targetIndex > -1) {
    users.splice(targetIndex, 1, nextUser)
  } else {
    users.unshift(nextUser)
    targetIndex = 0
  }
  writeStore(STORAGE_KEYS.users, users)
  clearWechatLoginDraft()

  pushRoleMessages(['admin'], {
    category: 'system',
    title: '新的身份认证申请',
    content: `${name} 提交了${ROLE_LABEL_MAP[role]}微信登录申请，请及时审核。`,
    targetPage: '/pages/admin/users/index'
  })
  pushMessage({
    category: 'system',
    title: '微信登录申请已提交',
    content: '已提交微信登录申请，请等待管理员审核通过后再登录。',
    recipientId: nextUser.id,
    targetPage: '/pages/mine/index'
  })
  return {
    status: 'pending',
    userId: nextUser.id
  }
}

async function registerUser(payload = {}) {
  ensureMockData()
  const role = payload.role || 'student'
  const name = `${payload.name || ''}`.trim()
  const username = `${payload.username || ''}`.trim()
  const password = `${payload.password || ''}`
  const department = `${payload.department || ''}`.trim()
  const identityNo = `${payload.identityNo || ''}`.trim()
  const phone = `${payload.phone || ''}`.trim()
  const now = formatDateTime(new Date())

  if (!ROLE_LABEL_MAP[role]) {
    throw new Error('请选择有效身份')
  }
  if (!name || !username || !department || !identityNo) {
    throw new Error('请完整填写注册信息')
  }
  if (!validatePhone(phone)) {
    throw new Error('请输入有效的手机号')
  }
  if (password.length < 6) {
    throw new Error('密码长度至少为 6 位')
  }

  const users = readStore(STORAGE_KEYS.users, [])
  if (users.some((item) => `${item.username || ''}`.toLowerCase() === username.toLowerCase())) {
    throw new Error('该账号已存在，请更换后重试')
  }
  if (users.some((item) => `${item.studentNo || ''}` === identityNo && item.role === role)) {
    throw new Error('该学号/工号已存在，请直接登录或联系管理员')
  }
  if (users.some((item) => `${item.phone || ''}` === phone)) {
    throw new Error('该手机号已被使用，请更换后重试')
  }

  const record = {
    id: createId('U'),
    username,
    password,
    role,
    name,
    studentNo: identityNo,
    department,
    phone,
    auditStatus: 'pending',
    auditRemark: '待管理员审核身份信息',
    blacklisted: false,
    authChannel: 'password',
    authType: role,
    registeredAt: now,
    identitySubmittedAt: now
  }

  users.unshift(record)
  writeStore(STORAGE_KEYS.users, users)

  pushMessage({
    category: 'system',
    title: '注册申请已提交',
    content: '你的账号注册信息已提交，请等待管理员审核通过后再登录。',
    recipientId: record.id,
    targetPage: '/pages/mine/index'
  })
  pushMessage({
    category: 'system',
    title: '新的用户注册申请',
    content: `${record.name} 提交了${ROLE_LABEL_MAP[role]}账号注册申请，请及时审核。`,
    recipientRole: 'admin',
    targetPage: '/pages/admin/users/index'
  })

  return {
    status: 'pending',
    userId: record.id
  }
}

async function createRegisterDraft(payload = {}) {
  ensureMockData()
  const role = payload.role || 'student'
  const username = `${payload.username || ''}`.trim()
  const password = `${payload.password || ''}`

  if (!ROLE_LABEL_MAP[role]) {
    throw new Error('请选择有效身份')
  }
  if (!username) {
    throw new Error('请输入注册账号')
  }
  if (password.length < 6) {
    throw new Error('密码长度至少为 6 位')
  }

  const users = readStore(STORAGE_KEYS.users, [])
  if (users.some((item) => `${item.username || ''}`.toLowerCase() === username.toLowerCase())) {
    throw new Error('该账号已存在，请更换后重试')
  }

  const draft = {
    role,
    username,
    password,
    createdAt: formatDateTime(new Date())
  }
  saveRegisterDraft(draft)
  return draft
}

function logout() {
  clearSession()
  wx.removeStorageSync('lms.session.token')
}

function getCurrentUser() {
  const session = getSession()
  if (!session) {
    return null
  }
  if (shouldUseBackend() && !wx.getStorageSync('lms.session.token')) {
    logout()
    return null
  }
  return session
}

async function getHomeData() {
  ensureMockData()
  syncEquipmentBorrowingState()
  const user = getCurrentUser()
  const today = formatTodayLabel()
  const banners = readStore(STORAGE_KEYS.banners, [])
  const labs = await getLabs()
  const messages = await getMessages({ category: 'all' })
  const courses = await getCourses()
  const reservations = await getReservations({ status: 'all' })

  return {
    user,
    banners,
    todayCourses: courses.filter((item) => item.date === today).slice(0, 3),
    todayReservations: reservations.filter((item) => item.date === today).slice(0, 3),
    unreadCount: messages.filter((item) => !item.read).length,
    quickLabs: labs.slice(0, 3),
    reservationCount: reservations.filter((item) => item.status === 'approved').length
  }
}

async function getLabs(filters = {}) {
  ensureMockData()
  const useBackend = shouldUseBackend()
  let labs = []

  if (useBackend) {
    try {
      labs = await tryBackendRooms()
    } catch (error) {
      labs = readStore(STORAGE_KEYS.labs, [])
    }
  } else {
    labs = readStore(STORAGE_KEYS.labs, [])
  }

  const reservations = readStore(STORAGE_KEYS.reservations, [])
  const keyword = (filters.keyword || '').trim()
  const status = filters.status || 'all'
  return labs
    .map((item) => buildLabCard(item, reservations))
    .filter((item) => {
      const matchKeyword = !keyword || item.name.includes(keyword) || item.building.includes(keyword) || item.roomNumber.includes(keyword)
      const matchStatus = status === 'all' || item.status === status
      return matchKeyword && matchStatus
    })
}

async function getLabDetail(id) {
  const labs = await getLabs()
  const reservations = readStore(STORAGE_KEYS.reservations, [])
  const lab = labs.find((item) => `${item.id}` === `${id}`)
  if (!lab) {
    throw new Error('未找到实验室信息')
  }
  const schedules = reservations
    .filter((item) => `${item.labId}` === `${lab.id}` && !['cancelled', 'rejected'].includes(item.status))
    .sort(compareReservationSchedule)
    .slice(0, 4)
    .map(buildReservationCard)
  return {
    ...lab,
    schedules
  }
}

async function getReservations(options = {}) {
  ensureMockData()
  const currentUser = getCurrentUser()
  let reservations = readStore(STORAGE_KEYS.reservations, [])

  if (shouldUseBackend()) {
    try {
      const remote = await request({ url: '/api/v1/reservation' })
      reservations = remote.map((item) => ({
        id: item.id,
        code: item.reservation_code,
        labId: item.room_id,
        labName: item.room_name,
        roomNumber: item.room_number,
        date: item.use_date,
        timeSlot: item.time_slot,
        headCount: item.member_count,
        purpose: item.remarks || item.project_category,
        projectName: item.project_name,
        applicantId: item.applicant_id,
        applicantName: item.applicant_name,
        phone: item.applicant_phone,
        status: item.approval_status === 'approved' ? 'approved' : item.approval_status,
        remark: item.approval_comment || '',
        checkInCode: item.approval_status === 'approved' ? `LAB-${item.id}` : '',
        checkedInAt: item.checked_in_at || '',
        checkedOutAt: item.checked_out_at || '',
        createdAt: item.created_at
      }))
    } catch (error) {
      console.warn('获取后台预约失败，已切换本地数据。', error)
    }
  }

  const allowAll = options.scope === 'all' && currentUser && ['teacher', 'admin', 'superAdmin'].includes(currentUser.role)
  if (currentUser && !allowAll && !isAdminRole(currentUser)) {
    reservations = reservations.filter((item) => item.applicantId === currentUser.id)
  }
  if (options.status && options.status !== 'all') {
    reservations = reservations.filter((item) => item.status === options.status)
  }
  if (options.limit) {
    reservations = reservations.slice(0, options.limit)
  }
  return reservations.map(buildReservationCard)
}

async function createReservation(payload) {
  ensureMockData()
  const user = getCurrentUser()
  const reservations = readStore(STORAGE_KEYS.reservations, [])
  const labs = readStore(STORAGE_KEYS.labs, [])
  const targetLab = labs.find((item) => item.id === payload.labId)

  if (!targetLab) {
    throw new Error('实验室不存在')
  }

  if (payload.headCount > targetLab.capacity) {
    throw new Error('预约人数超过实验室容量')
  }

  const duplicate = reservations.find((item) => (
    `${item.applicantId}` === `${user.id}` &&
    item.date === payload.date &&
    item.timeSlot === payload.timeSlot &&
    ['pending', 'approved'].includes(item.status)
  ))
  if (duplicate) {
    throw new Error(duplicate.labId === payload.labId ? '你已提交过该时段预约，请勿重复申请' : `你在 ${duplicate.labName} 已有同一时段预约，请勿重复预约`)
  }

  const conflict = reservations.find((item) => item.labId === payload.labId && item.date === payload.date && item.timeSlot === payload.timeSlot && ['pending', 'approved'].includes(item.status))
  if (conflict) {
    throw new Error('所选时间段已被预约，请更换时段')
  }

  if (shouldUseBackend()) {
    try {
      const created = await request({
        url: '/api/v1/reservation',
        method: 'POST',
        data: {
          semesterId: 1,
          buildingId: 1,
          buildingName: targetLab.building,
          roomId: targetLab.id,
          roomName: targetLab.name,
          roomNumber: targetLab.roomNumber,
          useDate: payload.date,
          weekNo: getWeekIndex(payload.date),
          weekDay: getWeekdayLabel(payload.date),
          timeSlot: payload.timeSlot,
          projectName: payload.projectName,
          projectCategory: payload.purpose,
          applicantId: user.id,
          applicantName: user.name,
          applicantPhone: user.phone,
          projectLeader: payload.projectLeader,
          projectLeaderPhone: payload.phone,
          memberGrade: payload.memberGrade,
          memberClass: payload.memberClass,
          memberCount: payload.headCount,
          expectedDuration: payload.timeSlot,
          remarks: payload.remark
        }
      })
      return buildReservationCard({
        id: created.id,
        code: created.reservation_code || createId('RV-'),
        labId: targetLab.id,
        labName: targetLab.name,
        roomNumber: targetLab.roomNumber,
        date: payload.date,
        timeSlot: payload.timeSlot,
        headCount: payload.headCount,
        purpose: payload.purpose,
        projectName: payload.projectName,
        applicantId: user.id,
        applicantName: user.name,
        phone: user.phone,
        status: 'pending',
        remark: payload.remark || '',
        checkedInAt: '',
        checkedOutAt: '',
        createdAt: formatDateTime(new Date())
      })
    } catch (error) {
      console.warn('提交后台预约失败，已切换本地保存。', error)
    }
  }

  const status = isAdminRole(user) ? 'approved' : 'pending'
  const record = {
    id: createId('R'),
    code: `RV-${Date.now()}`,
    labId: targetLab.id,
    labName: targetLab.name,
    roomNumber: targetLab.roomNumber,
    date: payload.date,
    timeSlot: payload.timeSlot,
    headCount: payload.headCount,
    purpose: payload.purpose,
    projectName: payload.projectName,
    applicantId: user.id,
    applicantName: user.name,
    phone: payload.phone || user.phone,
    projectLeader: payload.projectLeader,
    memberGrade: payload.memberGrade,
    memberClass: payload.memberClass,
    status,
    remark: payload.remark,
    checkInCode: status === 'approved' ? `LAB-CHECK-${Date.now()}` : '',
    checkedInAt: '',
    checkedOutAt: '',
    createdAt: formatDateTime(new Date())
  }
  reservations.unshift(record)
  writeStore(STORAGE_KEYS.reservations, reservations)

  pushRoleMessages(['admin'], {
    category: 'approval',
    title: '新的实验室预约申请',
    content: `${user.name} 提交了 ${targetLab.name} 的预约申请，请及时处理。`,
    targetPage: '/pages/admin/approval/index',
    targetTab: 'reservation'
  })
  pushMessage({
    category: 'system',
    title: status === 'approved' ? '预约已自动通过' : '预约提交成功',
    content: status === 'approved' ? '管理员身份提交的预约已直接生效。' : '申请已进入审批队列，请留意消息通知。',
    recipientId: user.id,
    targetPage: '/pages/reservation/list/index'
  })

  return buildReservationCard(record)
}

async function cancelReservation(id) {
  const reservations = readStore(STORAGE_KEYS.reservations, [])
  const index = reservations.findIndex((item) => `${item.id}` === `${id}`)
  if (index < 0) {
    throw new Error('未找到预约记录')
  }
  const current = reservations[index]
  if (!['pending', 'approved'].includes(current.status)) {
    throw new Error('当前预约状态不支持取消')
  }
  const [startTime = '00:00'] = `${current.timeSlot || ''}`.split('-')
  const reservationStart = buildScheduleDateTime(current.date, startTime, '00:00')
  if (reservationStart && reservationStart.getTime() <= Date.now()) {
    throw new Error('预约开始后不可取消，请联系管理员处理')
  }
  reservations[index].status = 'cancelled'
  writeStore(STORAGE_KEYS.reservations, reservations)
  pushMessage({
    category: 'alert',
    title: '预约已取消',
    content: `${reservations[index].labName} ${reservations[index].date} ${reservations[index].timeSlot} 已取消。`,
    recipientId: reservations[index].applicantId
  })
  return buildReservationCard(reservations[index])
}

async function getReservationDetail(id) {
  ensureMockData()
  const user = getCurrentUser()
  const reservations = readStore(STORAGE_KEYS.reservations, [])
  const detail = reservations.find((item) => `${item.id}` === `${id}`)
  if (!detail) {
    throw new Error('预约详情不存在')
  }
  const canViewAll = isTeacherOrAdminRole(user)
  if (!canViewAll && user && `${detail.applicantId}` !== `${user.id}`) {
    throw new Error('你无权查看这条预约记录')
  }
  const labs = readStore(STORAGE_KEYS.labs, [])
  const lab = labs.find((item) => `${item.id}` === `${detail.labId}`) || {}
  return buildReservationCard({
    ...detail,
    labBuilding: lab.building || '',
    labRoomNumber: lab.roomNumber || detail.roomNumber || '',
    labOpenTime: lab.openTime || '',
    coverImage: getLabCoverImage(lab)
  })
}

async function checkInReservation(id) {
  ensureMockData()
  const user = getCurrentUser()
  const reservations = readStore(STORAGE_KEYS.reservations, [])
  const index = reservations.findIndex((item) => `${item.id}` === `${id}`)
  if (index < 0) {
    throw new Error('未找到预约记录')
  }

  const current = reservations[index]
  const canManage = isTeacherOrAdminRole(user)
  if (!canManage && `${current.applicantId}` !== `${user.id}`) {
    throw new Error('你无权操作这条预约记录')
  }
  if (!['approved', 'completed'].includes(current.status)) {
    throw new Error('预约通过后才能签到')
  }
  if (current.date !== formatDate(new Date())) {
    throw new Error('仅可在预约当天完成签到')
  }
  if (current.checkedInAt) {
    throw new Error('当前预约已完成签到，无需重复提交')
  }
  if (!current.checkInCode) {
    throw new Error('当前预约尚未生成签到码')
  }

  reservations[index] = {
    ...current,
    checkedInAt: formatDateTime(new Date()),
    checkedOutAt: '',
    checkedInById: user.id,
    checkedInByName: user.name
  }
  writeStore(STORAGE_KEYS.reservations, reservations)
  pushMessage({
    category: 'course',
    title: '实验室签到成功',
    content: `${current.labName} ${current.date} ${current.timeSlot} 已完成签到。`,
    recipientId: current.applicantId
  })
  return getReservationDetail(id)
}

async function checkOutReservation(id) {
  ensureMockData()
  const user = getCurrentUser()
  const reservations = readStore(STORAGE_KEYS.reservations, [])
  const index = reservations.findIndex((item) => `${item.id}` === `${id}`)
  if (index < 0) {
    throw new Error('未找到预约记录')
  }

  const current = reservations[index]
  const canManage = user && ['teacher', 'admin', 'superAdmin'].includes(user.role)
  if (!canManage && `${current.applicantId}` !== `${user.id}`) {
    throw new Error('你无权操作这条预约记录')
  }
  if (!current.checkedInAt) {
    throw new Error('请先完成签到后再签退')
  }
  if (current.checkedOutAt) {
    throw new Error('当前预约已完成签退，无需重复提交')
  }

  reservations[index] = {
    ...current,
    status: 'completed',
    checkedOutAt: formatDateTime(new Date()),
    checkedOutById: user.id,
    checkedOutByName: user.name
  }
  writeStore(STORAGE_KEYS.reservations, reservations)
  pushMessage({
    category: 'course',
    title: '实验室签退成功',
    content: `${current.labName} ${current.date} ${current.timeSlot} 已完成签退。`,
    recipientId: current.applicantId
  })
  return getReservationDetail(id)
}

async function getEquipment(filters = {}) {
  ensureMockData()
  const synced = syncEquipmentBorrowingState()
  const equipment = synced.equipment
  const keyword = (filters.keyword || '').trim()
  const category = filters.category || 'all'
  const status = filters.status || 'all'
  return equipment
    .map(buildEquipmentCard)
    .filter((item) => {
      const matchKeyword = !keyword || item.name.includes(keyword) || item.no.includes(keyword) || item.model.includes(keyword) || item.category.includes(keyword)
      const matchCategory = category === 'all' || item.category === category
      const matchStatus = status === 'all' || item.status === status
      return matchKeyword && matchCategory && matchStatus
    })
}

async function createEquipmentRequest(payload) {
  const user = assertUserRole(['student', 'teacher', 'admin'], '请先登录后再申请借用设备')
  const { equipment } = syncEquipmentBorrowingState()
  const requests = readStore(STORAGE_KEYS.equipmentRequests, [])
  const target = equipment.find((item) => item.id === payload.equipmentId)
  if (!target) {
    throw new Error('设备不存在')
  }
  if (target.status === 'scrapped') {
    throw new Error('报废设备不可借用')
  }
  if (target.status !== 'idle') {
    throw new Error('当前设备不可借用')
  }
  if (!payload.borrowDate || !payload.borrowTime || !payload.returnDate || !payload.returnTime || !payload.purpose) {
    throw new Error('请填写完整借用申请信息')
  }
  const borrowAt = buildScheduleDateTime(payload.borrowDate, payload.borrowTime, '09:00')
  const returnAt = buildScheduleDateTime(payload.returnDate, payload.returnTime, '18:00')
  if (!borrowAt || !returnAt) {
    throw new Error('借用时间格式不正确')
  }
  if (returnAt.getTime() < borrowAt.getTime()) {
    throw new Error('归还时间不能早于借用时间')
  }
  const now = new Date()
  now.setSeconds(0, 0)
  if (borrowAt.getTime() < now.getTime()) {
    throw new Error('借用时间不能早于当前时间')
  }
  const activeRequest = requests.find((item) => `${item.equipmentId}` === `${target.id}` && ['pending', 'approved', 'borrowed', 'overdue'].includes(item.status))
  if (activeRequest) {
    throw new Error('该设备已有进行中的借用流程，请选择其他设备')
  }
  const record = {
    id: createId('ER'),
    equipmentId: target.id,
    equipmentName: target.name,
    equipmentNo: target.no,
    model: target.model,
    category: target.category,
    location: target.location,
    applicantId: user.id,
    applicantName: user.name,
    borrowDate: payload.borrowDate,
    borrowTime: normalizeTime(payload.borrowTime, '09:00'),
    returnDate: payload.returnDate,
    returnTime: normalizeTime(payload.returnTime, '18:00'),
    purpose: payload.purpose,
    scanCode: target.no || `EQ-${target.id}`,
    notifySubscribe: payload.notifySubscribe !== false,
    notifyMiniProgram: payload.notifyMiniProgram !== false,
    status: isAdminRole(user) ? 'approved' : 'pending',
    borrowedAt: '',
    returnedAt: '',
    createdAt: formatDateTime(new Date())
  }
  requests.unshift(record)
  writeStore(STORAGE_KEYS.equipmentRequests, requests)

  if (record.status === 'approved') {
    updateEquipmentStatus(target.id, 'reserved')
  }

  pushRoleMessages(['teacher', 'admin'], {
    category: 'approval',
    title: '新的设备借用申请',
    content: `${user.name} 申请借用 ${target.name}。`,
    targetPage: '/pages/admin/approval/index',
    targetTab: 'equipment'
  })
  pushMessage({
    category: 'system',
    title: record.status === 'approved' ? '设备申请已通过，请扫码借出' : '设备借用申请已提交',
    content: record.status === 'approved' ? `请在设备页使用“扫码借出”完成 ${target.name} 的领用。` : '请等待管理员审批设备借用申请。',
    recipientId: user.id,
    targetPage: '/pages/equipment/records/index'
  })
  return buildEquipmentRequest(record, new Map(equipment.map((item) => [item.id, item])))
}

async function getEquipmentRequests(options = {}) {
  const currentUser = getCurrentUser()
  const synced = syncEquipmentBorrowingState()
  const equipmentMap = new Map(synced.equipment.map((item) => [item.id, item]))
  let list = synced.requests
  const allowAll = options.scope === 'all' && currentUser && ['teacher', 'admin', 'superAdmin'].includes(currentUser.role)
  if (currentUser && !allowAll && !isAdminRole(currentUser)) {
    list = list.filter((item) => item.applicantId === currentUser.id)
  }
  if (options.status && options.status !== 'all') {
    list = list.filter((item) => item.status === options.status)
  }
  if (options.keyword) {
    const keyword = `${options.keyword}`.trim()
    list = list.filter((item) =>
      !keyword ||
      item.equipmentName.includes(keyword) ||
      (item.equipmentNo || '').includes(keyword) ||
      (item.category || '').includes(keyword)
    )
  }
  return list.map((item) => {
    const result = buildEquipmentRequest(item, equipmentMap)
    const borrowTime = normalizeTime(item.borrowTime, '09:00')
    const returnTime = normalizeTime(item.returnTime, '18:00')
    return {
      ...result,
      borrowTime,
      returnTime,
      borrowWindow: `${formatScheduleLabel(item.borrowDate, borrowTime, '09:00')} 至 ${formatScheduleLabel(item.returnDate, returnTime, '18:00')}`
    }
  })
}

async function borrowEquipmentByScan(requestId, scanResult) {
  const user = assertUserRole(['student', 'teacher', 'admin'], '请先登录后再扫码借出')
  const synced = syncEquipmentBorrowingState()
  const requests = synced.requests
  const index = requests.findIndex((item) => `${item.id}` === `${requestId}`)
  if (index < 0) {
    throw new Error('借用申请不存在')
  }
  const target = requests[index]
  if (!isAdminRole(user) && `${target.applicantId}` !== `${user.id}`) {
    throw new Error('只能扫码处理自己的借用申请')
  }
  if (target.status !== 'approved') {
    throw new Error('当前申请尚未通过审批或已完成借出')
  }
  if (!matchesEquipmentScan(scanResult, target)) {
    throw new Error('扫码结果与申请设备不匹配')
  }

  requests[index] = {
    ...target,
    status: 'borrowed',
    borrowedAt: formatDateTime(new Date())
  }
  writeStore(STORAGE_KEYS.equipmentRequests, requests)
  updateEquipmentStatus(target.equipmentId, 'borrowed')
  const dueAtLabel = formatScheduleLabel(target.returnDate, target.returnTime, '18:00')
  pushMessage({
    category: 'system',
    title: '设备已扫码借出',
    content: `${target.equipmentName} 已完成借出，请在 ${dueAtLabel} 前归还。`,
    recipientId: target.applicantId
  })
  return buildEquipmentRequest(requests[index], new Map(synced.equipment.map((item) => [item.id, item])))
}

async function returnEquipmentByScan(requestId, scanResult) {
  const user = assertUserRole(['student', 'teacher', 'admin'], '请先登录后再扫码归还')
  const synced = syncEquipmentBorrowingState()
  const requests = synced.requests
  const index = requests.findIndex((item) => `${item.id}` === `${requestId}`)
  if (index < 0) {
    throw new Error('借用申请不存在')
  }
  const target = requests[index]
  if (!isAdminRole(user) && `${target.applicantId}` !== `${user.id}`) {
    throw new Error('只能扫码处理自己的归还申请')
  }
  if (!['borrowed', 'overdue'].includes(target.status)) {
    throw new Error('当前申请尚未借出或已经归还')
  }
  if (!matchesEquipmentScan(scanResult, target)) {
    throw new Error('扫码结果与申请设备不匹配')
  }

  requests[index] = {
    ...target,
    status: 'returned',
    returnedAt: formatDateTime(new Date())
  }
  writeStore(STORAGE_KEYS.equipmentRequests, requests)
  updateEquipmentStatus(target.equipmentId, 'idle')
  pushMessage({
    category: 'system',
    title: '设备已归还',
    content: `${target.equipmentName} 已完成归还，感谢按时归还设备。`,
    recipientId: target.applicantId
  })
  return buildEquipmentRequest(requests[index], new Map(synced.equipment.map((item) => [item.id, item])))
}

async function getConsumables() {
  ensureMockData()
  return readStore(STORAGE_KEYS.consumables, [])
}

async function createConsumableRequest(payload) {
  ensureMockData()
  const list = readStore(STORAGE_KEYS.consumables, [])
  const requests = readStore(STORAGE_KEYS.consumableRequests, [])
  const user = assertUserRole(['student', 'teacher', 'admin'], '请先登录后再提交耗材申请')
  const quantity = Number(payload.quantity)
  const purpose = `${payload.purpose || ''}`.trim()
  const target = list.find((item) => item.id === payload.consumableId)
  if (!target) {
    throw new Error('耗材不存在')
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error('申请数量需为大于 0 的整数')
  }
  if (!purpose) {
    throw new Error('请填写使用用途')
  }
  if (quantity > Number(target.stock)) {
    throw new Error('申请数量超过当前库存')
  }
  const record = {
    id: createId('CR'),
    consumableId: target.id,
    consumableName: target.name,
    quantity,
    unit: target.unit,
    purpose,
    applicantId: user.id,
    applicantName: user.name,
    status: isAdminRole(user) ? 'approved' : 'pending',
    createdAt: formatDateTime(new Date())
  }
  requests.unshift(record)
  writeStore(STORAGE_KEYS.consumableRequests, requests)

  if (record.status === 'approved') {
    const index = list.findIndex((item) => item.id === target.id)
    list[index].stock = Math.max(0, list[index].stock - record.quantity)
    writeStore(STORAGE_KEYS.consumables, list)
    notifyConsumableLowStock(list[index])
  }

  pushRoleMessages(['teacher', 'admin'], {
    category: 'approval',
    title: '新的耗材申请',
    content: `${user.name} 申请 ${target.name} ${record.quantity}${target.unit}。`,
    targetPage: '/pages/admin/approval/index',
    targetTab: 'consumable'
  })
  pushMessage({
    category: 'system',
    title: record.status === 'approved' ? '耗材申请已通过' : '耗材申请已提交',
    content: record.status === 'approved' ? '库存已自动扣减，请及时领取。' : '请留意审批结果通知。',
    recipientId: user.id,
    targetPage: '/pages/consumable/records/index'
  })
  return buildConsumableRequest(record)
}

async function getConsumableRequests(options = {}) {
  const currentUser = getCurrentUser()
  let requests = readStore(STORAGE_KEYS.consumableRequests, [])
  const allowAll = options.scope === 'all' && currentUser && ['teacher', 'admin', 'superAdmin'].includes(currentUser.role)
  if (currentUser && !allowAll && !isAdminRole(currentUser)) {
    requests = requests.filter((item) => item.applicantId === currentUser.id)
  }
  if (options.status && options.status !== 'all') {
    requests = requests.filter((item) => item.status === options.status)
  }
  return requests.map(buildConsumableRequest)
}

const COURSE_WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

function normalizeTextLines(value) {
  if (Array.isArray(value)) {
    return value.map((item) => `${item || ''}`.trim()).filter(Boolean)
  }
  return `${value || ''}`
    .split(/\r?\n|，|,|、|；|;/)
    .map((item) => item.trim())
    .filter(Boolean)
}

function buildExperimentProjectText(projects = []) {
  return projects.length ? projects.join(' / ') : '未设置实验项目'
}

function buildCourseCatalogCode() {
  return `KC-${Date.now().toString().slice(-6)}`
}

function normalizeCourseCatalogRecord(item = {}, index = 0) {
  const experimentProjects = normalizeTextLines(
    item.experimentProjects !== undefined ? item.experimentProjects : item.experimentProjectText
  )
  const credits = Number(item.credits)
  const totalHours = Number(item.totalHours)
  return {
    ...item,
    id: item.id || `CC${1000 + index}`,
    name: item.name || `课程${index + 1}`,
    courseCode: item.courseCode || buildCourseCatalogCode(),
    teacherId: item.teacherId || '',
    teacherName: item.teacherName || '待分配教师',
    department: item.department || '',
    major: item.major || '',
    courseType: item.courseType || '必修',
    credits: Number.isFinite(credits) && credits > 0 ? credits : 2,
    totalHours: Number.isFinite(totalHours) && totalHours > 0 ? totalHours : Math.max(experimentProjects.length * 4, 16),
    description: item.description || (experimentProjects.length ? `实验项目：${buildExperimentProjectText(experimentProjects)}` : '课程档案'),
    experimentProjects,
    experimentProjectText: buildExperimentProjectText(experimentProjects),
    createdAt: item.createdAt || item.publishedAt || formatDateTime(new Date()),
    createdByName: item.createdByName || item.publishedByName || '系统'
  }
}

function buildFallbackCourseCatalog(course, index) {
  return normalizeCourseCatalogRecord({
    id: course.catalogId || `CC${1000 + index}`,
    name: course.name || `课程${index + 1}`,
    courseCode: course.courseCode || `KC-${1000 + index}`,
    teacherId: course.teacherId || '',
    teacherName: course.teacherName || '待分配教师',
    department: course.department || '',
    major: course.major || '',
    courseType: course.courseType || '必修',
    credits: Number(course.credits) || 0,
    totalHours: Number(course.totalHours) || 0,
    description: course.description || '由已有课次自动补全的课程档案。',
    experimentProjects: course.experimentProjects || [],
    createdAt: course.publishedAt || formatDateTime(new Date()),
    createdByName: course.publishedByName || '系统'
  }, index)
}

function getCourseCatalogStore() {
  ensureMockData()
  let catalogs = readStore(STORAGE_KEYS.courseCatalogs, [])
  if (Array.isArray(catalogs) && catalogs.length) {
    return catalogs.map((item, index) => normalizeCourseCatalogRecord(item, index))
  }

  const courses = readStore(STORAGE_KEYS.courses, [])
  const derived = []
  const cache = new Set()

  courses.forEach((course, index) => {
    const key = `${course.catalogId || ''}-${course.courseCode || ''}-${course.name || ''}-${course.teacherName || ''}`
    if (cache.has(key)) {
      return
    }
    cache.add(key)
    derived.push(buildFallbackCourseCatalog(course, index))
  })

  if (derived.length) {
    writeStore(STORAGE_KEYS.courseCatalogs, derived)
  }
  return derived
}

function getCourseWeekdayIndex(label = '') {
  return COURSE_WEEKDAY_LABELS.findIndex((item) => item === label) + 1
}

function getCourseStatusText(status = '') {
  return {
    pending: '审核中',
    rejected: '已驳回',
    upcoming: '待开始',
    ongoing: '进行中',
    completed: '已结束'
  }[status] || '待安排'
}

function isHiddenCourseStatus(status = '') {
  return ['pending', 'rejected', 'cancelled'].includes(status)
}

function isLockedCourseStatus(status = '') {
  return !isHiddenCourseStatus(status)
}

function buildCourseScheduleText(course = {}) {
  const slotLabel = course.sectionLabel || course.timeSlot || ''
  if (course.weekStart && course.weekEnd && course.weekday) {
    return `第${course.weekStart}-${course.weekEnd}周 · ${course.weekday} · ${slotLabel}`
  }
  if (course.weekLabel && course.weekday) {
    return `${course.weekLabel} · ${course.weekday} · ${slotLabel}`
  }
  if (course.date && course.timeSlot) {
    return `${course.date} ${course.timeSlot}`
  }
  return slotLabel || course.date || '待排课'
}

function resolveCourseStatus(course = {}) {
  if (['pending', 'rejected', 'cancelled'].includes(course.status)) {
    return course.status
  }
  if (!course.date) {
    return course.status || 'upcoming'
  }

  const today = formatDate(new Date())
  if (`${course.date}` > today) {
    return 'upcoming'
  }
  if (`${course.date}` < today) {
    return 'completed'
  }

  const [start = '00:00', end = '23:59'] = `${course.timeSlot || ''}`.split('-')
  const now = formatDateTime(new Date()).slice(11, 16)
  if (now < start) {
    return 'upcoming'
  }
  if (now > end) {
    return 'completed'
  }
  return 'ongoing'
}

function decorateCourseRecord(course, catalogs = []) {
  const catalog = course.catalogId
    ? catalogs.find((item) => `${item.id}` === `${course.catalogId}`)
    : catalogs.find((item) => item.name === course.name && item.teacherName === course.teacherName)

  const merged = {
    ...normalizeCourseCatalogRecord(catalog || {}, 0),
    ...course
  }
  const status = resolveCourseStatus(merged)

  return {
    ...merged,
    className: merged.className || merged.major || merged.department || '',
    courseType: merged.courseType || '必修',
    experimentProjects: normalizeTextLines(merged.experimentProjects !== undefined ? merged.experimentProjects : merged.experimentProjectText),
    experimentProjectText: buildExperimentProjectText(normalizeTextLines(merged.experimentProjects !== undefined ? merged.experimentProjects : merged.experimentProjectText)),
    weekday: merged.weekday || (merged.date ? getWeekdayLabel(merged.date) : ''),
    weekdayIndex: merged.weekdayIndex || getCourseWeekdayIndex(merged.weekday || ''),
    status,
    statusText: getCourseStatusText(status),
    statusClass: createStatusClass(status),
    scheduleText: buildCourseScheduleText(merged)
  }
}

async function getCourses() {
  ensureMockData()
  const currentUser = getCurrentUser()
  let courses = readStore(STORAGE_KEYS.courses, [])
  const catalogs = getCourseCatalogStore()

  if (shouldUseBackend()) {
    try {
      courses = await tryBackendCourses()
    } catch (error) {
      console.warn('获取后台课程失败，已切换本地数据。', error)
    }
  }

  courses = courses.map((item) => decorateCourseRecord(item, catalogs))
  if (currentUser && currentUser.role === 'student') {
    courses = courses.filter((item) => !isHiddenCourseStatus(item.status))
  }
  if (currentUser && currentUser.role === 'teacher') {
    courses = courses.filter((item) => canManageCourse(currentUser, item))
  }
  return courses.sort((left, right) => {
    const leftDate = `${left.date || ''}`
    const rightDate = `${right.date || ''}`
    if (leftDate !== rightDate) {
      return leftDate.localeCompare(rightDate)
    }
    return getTimeSlotWeight(left.timeSlot) - getTimeSlotWeight(right.timeSlot)
  })
}

function getCourseCheckins(courseId) {
  const checkins = readStore(STORAGE_KEYS.checkins, [])
  if (!courseId) {
    return checkins
  }
  return checkins.filter((item) => `${item.courseId}` === `${courseId}`)
}

function getReports() {
  return readStore(STORAGE_KEYS.reports, [])
}

function getCourseScores(courseId) {
  const scores = readStore(STORAGE_KEYS.courseScores, [])
  if (!courseId) {
    return scores
  }
  return scores.filter((item) => `${item.courseId}` === `${courseId}`)
}

function upsertCourseCheckin(courseId, userId, updater) {
  const checkins = readStore(STORAGE_KEYS.checkins, [])
  const index = checkins.findIndex((item) => `${item.courseId}` === `${courseId}` && `${item.userId}` === `${userId}`)
  const current = index > -1 ? checkins[index] : null
  const next = updater(current)

  if (index > -1) {
    checkins.splice(index, 1, next)
  } else {
    checkins.push(next)
  }

  writeStore(STORAGE_KEYS.checkins, checkins)
  return next
}

async function submitCourseCheckIn(courseId) {
  const user = assertUserRole(['student'], '仅学生可进行课程签到')
  const signInAt = formatDateTime(new Date())
  const record = upsertCourseCheckin(courseId, user.id, (current) => {
    if (current && current.signInAt) {
      throw new Error('当前课程已签到，无需重复提交')
    }
    return {
      id: current ? current.id : createId('CK'),
      courseId,
      userId: user.id,
      signInAt,
      signOutAt: current?.signOutAt || '',
      updatedAt: signInAt
    }
  })
  pushMessage({
    category: 'course',
    title: '课程签到成功',
    content: '已记录本次课程签到，可继续提交实验报告。',
    recipientId: user.id
  })
  return record
}

async function submitCourseCheckOut(courseId) {
  const user = assertUserRole(['student'], '仅学生可进行课程签退')
  const signOutAt = formatDateTime(new Date())
  const record = upsertCourseCheckin(courseId, user.id, (current) => {
    if (!current || !current.signInAt) {
      throw new Error('请先完成签到后再签退')
    }
    if (current.signOutAt) {
      throw new Error('当前课程已签退，无需重复提交')
    }
    return {
      ...current,
      signOutAt,
      updatedAt: signOutAt
    }
  })
  pushMessage({
    category: 'course',
    title: '课程签退成功',
    content: '本次课程签退已记录，实验过程数据已归档。',
    recipientId: user.id
  })
  return record
}

async function getReportByCourse(courseId) {
  const reports = getReports()
  const currentUser = getCurrentUser()
  return reports.find((item) => item.courseId === courseId && item.userId === currentUser.id) || null
}

async function submitReport(payload) {
  const reports = readStore(STORAGE_KEYS.reports, [])
  const user = getCurrentUser()
  const existingIndex = reports.findIndex((item) => item.courseId === payload.courseId && item.userId === user.id)
  const report = {
    id: existingIndex > -1 ? reports[existingIndex].id : createId('RP'),
    courseId: payload.courseId,
    courseName: payload.courseName,
    userId: user.id,
    userName: user.name,
    content: payload.content,
    updatedAt: formatDateTime(new Date())
  }
  if (existingIndex > -1) {
    reports.splice(existingIndex, 1, report)
  } else {
    reports.unshift(report)
  }
  writeStore(STORAGE_KEYS.reports, reports)
  pushMessage({
    category: 'course',
    title: '实验报告已提交',
    content: `${payload.courseName} 的实验报告已保存，教师可在后台查看。`,
    recipientId: user.id
  })
  return report
}

async function createCourse(payload) {
  const user = assertUserRole(['teacher', 'admin'], '仅教师或管理员可创建课程')
  const mode = payload.mode || 'schedule'
  const catalogs = getCourseCatalogStore()
  const labs = readStore(STORAGE_KEYS.labs, [])
  const users = readStore(STORAGE_KEYS.users, [])
  const courses = readStore(STORAGE_KEYS.courses, [])
  const selectedTeacherId = payload.teacherId || user.id
  const selectedTeacher = users.find((item) => (
    item.role === 'teacher' &&
    (item.auditStatus || 'approved') === 'approved' &&
    !item.blacklisted &&
    `${item.id}` === `${selectedTeacherId}`
  )) || null

  if (mode === 'catalog') {
    const name = `${payload.name || ''}`.trim()
    const experimentProjects = normalizeTextLines(payload.experimentProjects !== undefined ? payload.experimentProjects : payload.experimentProjectText)
    const isTeacherCatalog = user.role === 'teacher'
    let courseCode = `${payload.courseCode || ''}`.trim() || buildCourseCatalogCode()
    const department = `${payload.department || selectedTeacher?.department || user.department || ''}`.trim()
    const major = `${payload.major || ''}`.trim()
    const description = `${payload.description || ''}`.trim() || (experimentProjects.length ? `实验项目：${buildExperimentProjectText(experimentProjects)}` : `${name}课程档案`)
    const credits = Number(payload.credits)
    const totalHoursValue = payload.totalHours !== undefined && payload.totalHours !== '' ? Number(payload.totalHours) : Math.max(experimentProjects.length * 4, 16)
    const normalizedCourseType = ['必修', '选修'].includes(`${payload.courseType || ''}`.trim()) ? `${payload.courseType}`.trim() : '必修'

    if (!name) {
      throw new Error('请填写课程名称')
    }
    if (Number.isNaN(credits) || credits <= 0) {
      throw new Error('学分需为有效数值')
    }
    if (!isTeacherCatalog && (!department || !major || !description)) {
      throw new Error('请完整填写课程档案')
    }
    if (Number.isNaN(totalHoursValue) || totalHoursValue <= 0) {
      throw new Error('总课时需为有效数值')
    }
    if (catalogs.some((item) => `${item.courseCode}` === courseCode)) {
      if (!`${payload.courseCode || ''}`.trim()) {
        courseCode = `${courseCode}-${Math.floor(Math.random() * 90) + 10}`
      } else {
        throw new Error('课程编号已存在')
      }
    }
    const teacherRecord = selectedTeacher || (isTeacherCatalog ? {
      id: user.id,
      name: user.name,
      department: user.department || ''
    } : null)
    if (!teacherRecord) {
      throw new Error('请为课程选择有效的授课教师')
    }

    const record = normalizeCourseCatalogRecord({
      id: createId('CC'),
      name,
      courseCode,
      teacherId: teacherRecord.id,
      teacherName: teacherRecord.name,
      department,
      major,
      courseType: normalizedCourseType,
      credits,
      totalHours: totalHoursValue,
      description,
      experimentProjects,
      createdAt: formatDateTime(new Date()),
      createdById: user.id,
      createdByName: user.name
    })

    catalogs.unshift(record)
    writeStore(STORAGE_KEYS.courseCatalogs, catalogs)
    pushRoleMessages(['teacher', 'admin', 'superAdmin'], {
      category: 'course',
      title: '课程档案已创建',
      content: `${record.name}（${record.courseCode}）已进入课程库。`
    })
    return record
  }

  const { catalogId, labId, weekStart, weekEnd, weekday, timeSlot, className } = payload
  if (!catalogId) {
    const name = `${payload.name || ''}`.trim()
    const date = `${payload.date || ''}`.trim()
    if (!name || !date || !timeSlot || !className) {
      throw new Error('请完整填写课程信息')
    }

    let teacherName = user.name
    let teacherId = user.id
    if (isAdminRole(user)) {
      if (!selectedTeacher) {
        throw new Error('请为课程选择有效的授课教师')
      }
      teacherName = selectedTeacher.name
      teacherId = selectedTeacher.id
    }

    const selectedLab = labs.find((item) => `${item.id}` === `${labId}`)
    const conflict = getCourseResourceConflict({
      id: '',
      date,
      timeSlot,
      labId,
      labName: selectedLab ? selectedLab.name : payload.labName || '待安排实验室'
    }, courses)
    if (conflict.conflict) {
      throw new Error('该实验室在同一日期时段已存在课程安排')
    }

    const record = {
      id: createId('C'),
      name,
      teacherName,
      teacherId,
      date,
      timeSlot,
      weekday: getWeekdayLabel(date),
      labId: selectedLab ? selectedLab.id : labId || '',
      labName: selectedLab ? selectedLab.name : payload.labName || '待安排实验室',
      courseType: payload.courseType || '必修',
      status: 'upcoming',
      className: className.trim(),
      scoreStatus: '待录入',
      publishedAt: formatDateTime(new Date()),
      publishedByName: user.name
    }

    courses.unshift(record)
    writeStore(STORAGE_KEYS.courses, courses)
    pushRoleMessages(['teacher', 'admin'], {
      category: 'course',
      title: '新课程已发布',
      content: `${record.teacherName} 负责《${record.name}》，时间为 ${record.date} ${record.timeSlot}。`
    })
    return decorateCourseRecord(record, catalogs)
  }

  if (!catalogId || !labId || !weekStart || !weekEnd || !weekday || !timeSlot || !className) {
    throw new Error('请完整填写排课信息')
  }

  const catalog = catalogs.find((item) => `${item.id}` === `${catalogId}`)
  if (!catalog) {
    throw new Error('请选择已创建的课程')
  }
  const selectedLab = labs.find((item) => `${item.id}` === `${labId}`)
  if (!selectedLab) {
    throw new Error('请选择有效的实验室')
  }

  const weekStartNumber = Number(weekStart)
  const weekEndNumber = Number(weekEnd)
  if (!Number.isInteger(weekStartNumber) || !Number.isInteger(weekEndNumber) || weekStartNumber <= 0 || weekEndNumber < weekStartNumber) {
    throw new Error('周次范围不正确')
  }

  const weekdayIndex = getCourseWeekdayIndex(weekday)
  if (!weekdayIndex) {
    throw new Error('请选择有效的星期')
  }

  const courseStartDate = payload.startDate || formatDate(new Date())
  const existingPlan = courses.find((item) => (
    `${item.catalogId || ''}` === `${catalogId}` &&
    `${item.labId}` === `${labId}` &&
    `${item.weekStart || ''}` === `${weekStartNumber}` &&
    `${item.weekEnd || ''}` === `${weekEndNumber}` &&
    `${item.weekday || ''}` === `${weekday}` &&
    `${item.timeSlot}` === `${timeSlot}`
  ))
  if (existingPlan) {
    throw new Error('该排课计划已存在')
  }

  const conflict = getCourseResourceConflict({
    id: '',
    date: courseStartDate,
    timeSlot,
    labId,
    labName: selectedLab.name
  }, courses)
  if (conflict.conflict) {
    throw new Error('该实验室在同一时间段已存在排课')
  }

  const scheduleTeacher = selectedTeacher || (
    catalog.teacherId || catalog.teacherName
      ? {
          id: catalog.teacherId || '',
          name: catalog.teacherName || '未命名教师'
        }
      : null
  )
  if (!scheduleTeacher) {
    throw new Error('请选择有效的授课教师')
  }

  const record = {
    id: createId('C'),
    catalogId: catalog.id,
    schedulePlanId: createId('CP'),
    name: catalog.name,
    courseCode: catalog.courseCode,
    teacherId: scheduleTeacher.id,
    teacherName: scheduleTeacher.name,
    department: catalog.department,
    major: catalog.major,
    courseType: catalog.courseType || '必修',
    credits: catalog.credits,
    totalHours: catalog.totalHours,
    description: catalog.description,
    experimentProjects: catalog.experimentProjects || [],
    experimentProjectText: catalog.experimentProjectText || buildExperimentProjectText(normalizeTextLines(catalog.experimentProjects || [])),
    date: courseStartDate,
    timeSlot,
    weekStart: weekStartNumber,
    weekEnd: weekEndNumber,
    weekLabel: `第${weekStartNumber}-${weekEndNumber}周`,
    weekday,
    weekdayIndex,
    labId: selectedLab.id,
    labName: selectedLab.name,
    status: 'upcoming',
    className: className.trim(),
    scoreStatus: '待录入',
    publishedAt: formatDateTime(new Date()),
    publishedByName: user.name,
    scheduleText: `第${weekStartNumber}-${weekEndNumber}周 · ${weekday} · ${timeSlot}`
  }

  courses.unshift(record)
  writeStore(STORAGE_KEYS.courses, courses)
  pushRoleMessages(['teacher', 'admin'], {
    category: 'course',
    title: '课程已排课',
    content: `${record.name} 已安排在 ${record.scheduleText}。`
  })
  return decorateCourseRecord(record, catalogs)
}

function getCourseScheduleWeekRange(course = {}) {
  const start = Number(course.weekStart || course.weekNo || 0)
  const end = Number(course.weekEnd || course.weekNo || 0)
  return {
    start: start > 0 ? start : 0,
    end: end >= start ? end : start
  }
}

function hasOverlapWeekRange(left = {}, right = {}) {
  const leftRange = getCourseScheduleWeekRange(left)
  const rightRange = getCourseScheduleWeekRange(right)
  if (!leftRange.start || !rightRange.start) {
    return false
  }
  return Math.max(leftRange.start, rightRange.start) <= Math.min(leftRange.end, rightRange.end)
}

function buildSchedulePreviewDate(termStartDate, weekStart, weekday = '') {
  const base = new Date(`${termStartDate}T00:00:00`)
  if (Number.isNaN(base.getTime())) {
    return formatDate(new Date())
  }
  const weekdayIndex = getCourseWeekdayIndex(weekday)
  if (!weekdayIndex) {
    return formatDate(base)
  }
  const nextDate = new Date(base.getTime())
  nextDate.setDate(base.getDate() + (Math.max(1, Number(weekStart)) - 1) * 7 + (weekdayIndex - 1))
  return formatDate(nextDate)
}

function normalizeClassNames(value) {
  if (Array.isArray(value)) {
    return value.map((item) => `${item || ''}`.trim()).filter(Boolean)
  }
  const text = `${value || ''}`.trim()
  return text ? [text] : []
}

function getCourseResourceConflict(course, sourceCourses = null, sourceReservations = null) {
  const catalogs = getCourseCatalogStore()
  const courseList = (sourceCourses || readStore(STORAGE_KEYS.courses, []))
    .map((item) => decorateCourseRecord(item, catalogs))
  const reservationList = sourceReservations || readStore(STORAGE_KEYS.reservations, [])
  const conflictingCourse = courseList.find((item) => (
    `${item.id}` !== `${course.id}` &&
    `${item.labId || ''}` === `${course.labId || ''}` &&
    `${item.date || ''}` === `${course.date || ''}` &&
    `${item.timeSlot || ''}` === `${course.timeSlot || ''}` &&
    isLockedCourseStatus(item.status)
  ))
  if (conflictingCourse) {
    return {
      conflict: true,
      message: '该时段实验室已被占用',
      detail: `${conflictingCourse.name} · ${conflictingCourse.className || conflictingCourse.teacherName}`
    }
  }
  const conflictingReservation = reservationList.find((item) => (
    `${item.labId || ''}` === `${course.labId || ''}` &&
    `${item.date || ''}` === `${course.date || ''}` &&
    `${item.timeSlot || ''}` === `${course.timeSlot || ''}` &&
    ['approved', 'completed'].includes(item.status)
  ))
  if (conflictingReservation) {
    return {
      conflict: true,
      message: '该时段已有实验室预约',
      detail: `${conflictingReservation.applicantName || '其他申请'} · ${conflictingReservation.headCount || 0}人`
    }
  }
  return {
    conflict: false,
    message: '资源可用',
    detail: `${course.labName || '目标实验室'} · ${course.date || ''} ${course.timeSlot || ''}`.trim()
  }
}

function buildCourseApprovalCard(item) {
  const decorated = decorateCourseRecord(item, getCourseCatalogStore())
  const conflict = getCourseResourceConflict(decorated)
  return {
    ...decorated,
    projectName: decorated.name,
    applicantName: decorated.requestedByName || decorated.teacherName,
    createdAt: decorated.requestedAt || decorated.publishedAt || decorated.createdAt,
    purpose: decorated.requestRemark || decorated.description || '',
    reviewRemark: decorated.reviewRemark || '',
    conflictText: conflict.message,
    conflictDetail: conflict.detail,
    resourceAvailable: !conflict.conflict,
    conflictClass: conflict.conflict ? 'status-rejected' : 'status-approved'
  }
}

async function getCourseCatalogs(options = {}) {
  const currentUser = getCurrentUser()
  let catalogs = getCourseCatalogStore()
  const schedules = await getCourses()

  if (currentUser && currentUser.role === 'teacher') {
    catalogs = catalogs.filter((item) => (
      `${item.teacherId || ''}` === `${currentUser.id}` ||
      item.teacherName === currentUser.name
    ))
  }

  if (options.keyword) {
    const keyword = `${options.keyword}`.trim()
    catalogs = catalogs.filter((item) => (
      item.name.includes(keyword) ||
      `${item.courseCode || ''}`.includes(keyword) ||
      `${item.teacherName || ''}`.includes(keyword)
    ))
  }

  return catalogs.map((item) => {
    const related = schedules.filter((course) => (
      `${course.catalogId || ''}` === `${item.id}` &&
      course.status !== 'rejected'
    ))
    const latest = related[0] || null
    return {
      ...item,
      scheduleCount: related.length,
      latestScheduleText: latest
        ? `${latest.scheduleText || `${latest.date} ${latest.timeSlot}`}${latest.status === 'pending' ? ' · 审核中' : ''}`
        : '未排课'
    }
  }).sort((left, right) => `${right.createdAt || ''}`.localeCompare(`${left.createdAt || ''}`))
}

async function getScheduleAvailableLabs(payload = {}) {
  const { weekStart, weekEnd, weekday, timeSlot, termStartDate = formatDate(new Date()) } = payload
  const weekStartNumber = Number(weekStart)
  const weekEndNumber = Number(weekEnd)
  if (!weekStartNumber || !weekEndNumber || !weekday || !timeSlot) {
    return {
      previewDate: buildSchedulePreviewDate(termStartDate, 1, '周一'),
      labs: []
    }
  }

  const schedules = readStore(STORAGE_KEYS.courses, [])
    .map((item) => decorateCourseRecord(item, getCourseCatalogStore()))
    .filter((item) => isLockedCourseStatus(item.status))
  const labs = readStore(STORAGE_KEYS.labs, [])
  const previewDate = buildSchedulePreviewDate(termStartDate, weekStartNumber, weekday)

  const availableLabs = labs.filter((lab) => {
    if (lab.status === 'maintenance') {
      return false
    }
    return !schedules.some((course) => (
      `${course.labId || ''}` === `${lab.id}` &&
      `${course.timeSlot || ''}` === `${timeSlot}` &&
      (
        (
          `${course.weekday || ''}` === `${weekday}` &&
          hasOverlapWeekRange(course, { weekStart: weekStartNumber, weekEnd: weekEndNumber })
        ) ||
        (!getCourseScheduleWeekRange(course).start && `${course.date || ''}` === `${previewDate}`)
      )
    ))
  }).map((lab) => ({
    ...lab,
    previewDate
  }))

  return {
    previewDate,
    labs: availableLabs
  }
}

async function createCourseCatalog(payload) {
  return createCourse({
    ...payload,
    mode: 'catalog'
  })
}

async function createCourseSchedule(payload) {
  return createCourse({
    ...payload,
    mode: 'schedule'
  })
}

async function createCourseScheduleRequest(payload) {
  const user = assertUserRole(['teacher'], '仅教师可申请排课')
  const catalogs = getCourseCatalogStore()
  const labs = readStore(STORAGE_KEYS.labs, [])
  const courses = readStore(STORAGE_KEYS.courses, [])
  const catalogId = `${payload.catalogId || ''}`.trim()
  const labId = `${payload.labId || ''}`.trim()
  const date = `${payload.date || ''}`.trim()
  const timeSlot = `${payload.timeSlot || ''}`.trim()
  const classNames = normalizeClassNames(payload.classNames || payload.className)
  const remark = `${payload.remark || ''}`.trim()

  if (!catalogId || !labId || !date || !timeSlot || !classNames.length) {
    throw new Error('请完整填写排课申请')
  }

  const catalog = catalogs.find((item) => `${item.id}` === `${catalogId}`)
  if (!catalog) {
    throw new Error('请选择已发布的课程')
  }
  if (`${catalog.teacherId || ''}` !== `${user.id}` && catalog.teacherName !== user.name) {
    throw new Error('只能为自己的课程申请排课')
  }

  const selectedLab = labs.find((item) => `${item.id}` === `${labId}`)
  if (!selectedLab) {
    throw new Error('请选择目标实验室')
  }

  const duplicate = courses.find((item) => (
    `${item.catalogId || ''}` === `${catalogId}` &&
    `${item.labId || ''}` === `${labId}` &&
    `${item.date || ''}` === `${date}` &&
    `${item.timeSlot || ''}` === `${timeSlot}` &&
    `${item.className || ''}` === `${classNames.join('、')}` &&
    item.status === 'pending'
  ))
  if (duplicate) {
    throw new Error('相同的排课申请已提交，请勿重复申请')
  }

  const record = decorateCourseRecord({
    id: createId('C'),
    catalogId: catalog.id,
    schedulePlanId: createId('CP'),
    name: catalog.name,
    courseCode: catalog.courseCode,
    teacherId: user.id,
    teacherName: user.name,
    department: catalog.department,
    major: catalog.major,
    courseType: catalog.courseType || '必修',
    credits: catalog.credits,
    totalHours: catalog.totalHours,
    description: catalog.description,
    experimentProjects: catalog.experimentProjects || [],
    experimentProjectText: catalog.experimentProjectText || buildExperimentProjectText(normalizeTextLines(catalog.experimentProjects || [])),
    date,
    timeSlot,
    weekday: getWeekdayLabel(date),
    labId: selectedLab.id,
    labName: selectedLab.name,
    status: 'pending',
    classNames,
    className: classNames.join('、'),
    requestRemark: remark,
    requestedAt: formatDateTime(new Date()),
    requestedById: user.id,
    requestedByName: user.name,
    reviewRemark: '',
    scoreStatus: '待审批',
    publishedAt: formatDateTime(new Date()),
    publishedByName: user.name
  }, catalogs)

  courses.unshift(record)
  writeStore(STORAGE_KEYS.courses, courses)
  pushRoleMessages(['admin', 'superAdmin'], {
    category: 'approval',
    title: '新的排课申请',
    content: `${user.name} 提交了《${record.name}》的排课申请。`,
    targetPage: '/pages/admin/approval/index?tab=course'
  })
  pushMessage({
    category: 'course',
    title: '排课申请已提交',
    content: `《${record.name}》排课申请已提交，等待管理员审批。`,
    recipientId: user.id,
    targetPage: '/pages/course/index'
  })
  return record
}

async function getCourseAttendance(courseId) {
  const user = assertUserRole(['teacher', 'admin'], '仅教师或管理员可管理课程签到')
  const courses = readStore(STORAGE_KEYS.courses, [])
  const course = courses.find((item) => `${item.id}` === `${courseId}`)
  if (!course) {
    throw new Error('课程不存在')
  }
  if (!canManageCourse(user, course)) {
    throw new Error('只能管理本人发布或负责的课程')
  }

  const students = getStudentUsers()
  const reports = readStore(STORAGE_KEYS.reports, []).filter((item) => `${item.courseId}` === `${courseId}`)
  const checkins = getCourseCheckins(courseId)
  const studentList = students.map((student) => {
    const checkin = checkins.find((item) => `${item.userId}` === `${student.id}`)
    const report = reports.find((item) => `${item.userId}` === `${student.id}`)
    return {
      id: student.id,
      name: student.name,
      studentNo: student.studentNo,
      department: student.department,
      signInAt: checkin?.signInAt || '',
      signOutAt: checkin?.signOutAt || '',
      attendanceStatus: checkin?.signOutAt ? '已签退' : checkin?.signInAt ? '已签到' : '未签到',
      reportSubmitted: !!report
    }
  })
  const signedInCount = studentList.filter((item) => item.signInAt).length
  const signedOutCount = studentList.filter((item) => item.signOutAt).length
  const reportCount = studentList.filter((item) => item.reportSubmitted).length

  return {
    course,
    summary: [
      { label: '应到学生', value: studentList.length, intro: '纳入本课程的统计人数' },
      { label: '已签到', value: signedInCount, intro: '已完成签到登记' },
      { label: '已签退', value: signedOutCount, intro: '已完成签退归档' },
      { label: '报告提交', value: reportCount, intro: '实验报告提交情况' }
    ],
    students: studentList
  }
}

async function manageCourseAttendance(courseId, studentId, action) {
  const user = assertUserRole(['teacher', 'admin'], '仅教师或管理员可管理课程签到')
  const courses = readStore(STORAGE_KEYS.courses, [])
  const course = courses.find((item) => `${item.id}` === `${courseId}`)
  if (!course) {
    throw new Error('课程不存在')
  }
  if (!canManageCourse(user, course)) {
    throw new Error('只能管理本人负责的课程')
  }

  const student = getStudentUsers().find((item) => `${item.id}` === `${studentId}`)
  if (!student) {
    throw new Error('学生信息不存在')
  }

  const timestamp = formatDateTime(new Date())
  if (action === 'reset') {
    const list = getCourseCheckins()
    const nextList = list.filter((item) => !(`${item.courseId}` === `${courseId}` && `${item.userId}` === `${studentId}`))
    writeStore(STORAGE_KEYS.checkins, nextList)
    return { action, studentId }
  }

  return upsertCourseCheckin(courseId, studentId, (current) => {
    if (action === 'signIn') {
      return {
        id: current ? current.id : createId('CK'),
        courseId,
        userId: studentId,
        signInAt: current?.signInAt || timestamp,
        signOutAt: current?.signOutAt || '',
        updatedAt: timestamp
      }
    }

    if (action === 'signOut') {
      if (!current || !current.signInAt) {
        throw new Error('学生尚未签到，无法签退')
      }
      return {
        ...current,
        signOutAt: timestamp,
        updatedAt: timestamp
      }
    }

    throw new Error('未知的签到操作')
  })
}

async function getCourseGradebook(courseId) {
  const user = assertUserRole(['teacher', 'admin'], '仅教师或管理员可录入实验成绩')
  const courses = readStore(STORAGE_KEYS.courses, [])
  const course = courses.find((item) => `${item.id}` === `${courseId}`)
  if (!course) {
    throw new Error('课程不存在')
  }
  if (!canManageCourse(user, course)) {
    throw new Error('只能录入本人负责课程的成绩')
  }

  const students = getStudentUsers()
  const reports = readStore(STORAGE_KEYS.reports, []).filter((item) => `${item.courseId}` === `${courseId}`)
  const checkins = getCourseCheckins(courseId)
  const scores = getCourseScores(courseId)
  const studentList = students.map((student) => {
    const score = scores.find((item) => `${item.studentId}` === `${student.id}`)
    const checkin = checkins.find((item) => `${item.userId}` === `${student.id}`)
    const report = reports.find((item) => `${item.userId}` === `${student.id}`)
    return {
      id: student.id,
      name: student.name,
      studentNo: student.studentNo,
      attendanceStatus: checkin?.signOutAt ? '已签退' : checkin?.signInAt ? '已签到' : '未签到',
      reportSubmitted: !!report,
      score: score?.score ?? '',
      comment: score?.comment || '',
      updatedAt: score?.updatedAt || ''
    }
  })
  const scoredList = studentList.filter((item) => item.score !== '' && item.score !== null && item.score !== undefined)
  const averageScore = scoredList.length
    ? (scoredList.reduce((sum, item) => sum + Number(item.score || 0), 0) / scoredList.length).toFixed(1)
    : '--'

  return {
    course,
    summary: [
      { label: '学生人数', value: studentList.length, intro: '本课程成绩簿范围' },
      { label: '已录成绩', value: scoredList.length, intro: '已完成成绩录入' },
      { label: '待录成绩', value: studentList.length - scoredList.length, intro: '仍需补录或修改' },
      { label: '平均分', value: averageScore, intro: '已录入成绩平均值' }
    ],
    students: studentList
  }
}

async function saveCourseScores(courseId, items) {
  const user = assertUserRole(['teacher', 'admin'], '仅教师或管理员可录入实验成绩')
  const courses = readStore(STORAGE_KEYS.courses, [])
  const courseIndex = courses.findIndex((item) => `${item.id}` === `${courseId}`)
  if (courseIndex < 0) {
    throw new Error('课程不存在')
  }
  if (!canManageCourse(user, courses[courseIndex])) {
    throw new Error('只能录入本人负责课程的成绩')
  }

  const scoreStore = readStore(STORAGE_KEYS.courseScores, [])
  const now = formatDateTime(new Date())
  items.forEach((item) => {
    if (item.score !== '' && item.score !== null && item.score !== undefined) {
      const numericScore = Number(item.score)
      if (Number.isNaN(numericScore) || numericScore < 0 || numericScore > 100) {
        throw new Error(`学生 ${item.studentName} 的成绩需在 0-100 之间`)
      }
    }
    const record = {
      id: item.id || createId('SC'),
      courseId,
      studentId: item.studentId,
      studentName: item.studentName,
      score: item.score === '' ? '' : Number(item.score),
      comment: item.comment || '',
      updatedAt: now
    }
    const index = scoreStore.findIndex((score) => `${score.courseId}` === `${courseId}` && `${score.studentId}` === `${item.studentId}`)
    if (index > -1) {
      scoreStore.splice(index, 1, {
        ...scoreStore[index],
        ...record,
        id: scoreStore[index].id
      })
    } else {
      scoreStore.unshift(record)
    }

    if (record.score !== '') {
      pushMessage({
        category: 'course',
        title: '实验成绩已更新',
        content: `《${courses[courseIndex].name}》的实验成绩已录入，请及时查看。`,
        recipientId: item.studentId
      })
    }
  })
  writeStore(STORAGE_KEYS.courseScores, scoreStore)

  const courseScores = scoreStore.filter((item) => `${item.courseId}` === `${courseId}` && item.score !== '')
  courses[courseIndex].scoreStatus = courseScores.length ? '已录入' : '待录入'
  writeStore(STORAGE_KEYS.courses, courses)
  return {
    updatedCount: items.length,
    updatedAt: now
  }
}

async function getMessages(options = {}) {
  ensureMockData()
  syncEquipmentBorrowingState()
  const user = getCurrentUser()
  let messages = readStore(STORAGE_KEYS.messages, [])
  messages = messages.filter((item) => {
    const roleMatched = (
      !item.recipientRole ||
      item.recipientRole === 'all' ||
      item.recipientRole === user.role ||
      (item.recipientRole === 'admin' && user.role === 'superAdmin')
    )
    const userMatched = !item.recipientId || item.recipientId === user.id
    return roleMatched && userMatched
  })
  if (options.category && options.category !== 'all') {
    messages = messages.filter((item) => item.category === options.category)
  }
  if (options.channel === 'subscribe') {
    messages = messages.filter((item) => ['approval', 'alert', 'course'].includes(item.category))
  }
  if (options.channel === 'system') {
    messages = messages.filter((item) => item.category === 'system')
  }
  if (options.readState === 'read') {
    messages = messages.filter((item) => !!item.read)
  }
  if (options.readState === 'unread') {
    messages = messages.filter((item) => !item.read)
  }
  if (options.limit) {
    messages = messages.slice(0, options.limit)
  }
  return messages
}

function markMessageRead(id) {
  const messages = readStore(STORAGE_KEYS.messages, [])
  const index = messages.findIndex((item) => `${item.id}` === `${id}`)
  if (index > -1) {
    messages[index].read = true
    writeStore(STORAGE_KEYS.messages, messages)
  }
}

async function getApprovalData(type) {
  const user = assertUserRole(['teacher', 'admin'], '仅教师或管理员可进入审批中心')
  const allowedTabs = getApprovalScopesByRole(user.role)
  if (!allowedTabs.includes(type)) {
    throw new Error('当前身份暂无此审批权限')
  }
  if (type === 'course') {
    return readStore(STORAGE_KEYS.courses, [])
      .map((item) => buildCourseApprovalCard(item))
      .filter((item) => item.status === 'pending')
      .sort((left, right) => `${right.createdAt || ''}`.localeCompare(`${left.createdAt || ''}`))
  }
  if (type === 'equipment') {
    return getEquipmentRequests({ status: 'pending', scope: 'all' })
  }
  if (type === 'consumable') {
    return getConsumableRequests({ status: 'pending', scope: 'all' })
  }
  return getReservations({ status: 'pending', scope: 'all' })
}

async function handleApproval(type, id, approved, remark = '') {
  const user = assertUserRole(['teacher', 'admin'], '仅教师或管理员可处理审批')
  const allowedTabs = getApprovalScopesByRole(user.role)
  if (!allowedTabs.includes(type)) {
    throw new Error('当前身份暂无此审批权限')
  }
  const status = approved ? 'approved' : 'rejected'
  const reviewRemark = `${remark || ''}`.trim()
  if (type === 'course') {
    const courses = readStore(STORAGE_KEYS.courses, [])
    const index = courses.findIndex((item) => `${item.id}` === `${id}`)
    if (index < 0) {
      throw new Error('排课申请不存在')
    }
    const current = buildCourseApprovalCard(courses[index])
    if (approved) {
      const conflict = getCourseResourceConflict(current)
      if (conflict.conflict) {
        throw new Error(`${conflict.message}，请先调整或驳回申请`)
      }
    }

    courses[index] = {
      ...courses[index],
      status: approved ? 'upcoming' : 'rejected',
      reviewRemark: reviewRemark || (approved ? '排课申请已通过' : '排课申请已驳回'),
      reviewedAt: formatDateTime(new Date()),
      reviewedByName: user.name,
      scoreStatus: approved ? '待录入' : '已驳回'
    }
    writeStore(STORAGE_KEYS.courses, courses)
    pushMessage({
      category: 'approval',
      title: approved ? '排课申请已通过' : '排课申请已驳回',
      content: `《${courses[index].name}》${approved ? '已排入课表' : '申请未通过'}。${reviewRemark ? ` 审批意见：${reviewRemark}` : ''}`,
      recipientId: courses[index].teacherId || courses[index].requestedById,
      targetPage: '/pages/course/index'
    })
    if (approved) {
      pushRoleMessages(['student'], {
        category: 'course',
        title: '新课程已加入课表',
        content: `《${courses[index].name}》已安排在 ${courses[index].date} ${courses[index].timeSlot}。`,
        targetPage: '/pages/course/index'
      })
    }
    return buildCourseApprovalCard(courses[index])
  }
  if (type === 'reservation') {
    const reservations = readStore(STORAGE_KEYS.reservations, [])
    const index = reservations.findIndex((item) => `${item.id}` === `${id}`)
    if (index < 0) {
      throw new Error('预约记录不存在')
    }
    reservations[index].status = status
    reservations[index].checkInCode = approved ? `LAB-CHECK-${Date.now()}` : ''
    reservations[index].checkedInAt = approved ? reservations[index].checkedInAt || '' : ''
    reservations[index].checkedOutAt = approved ? reservations[index].checkedOutAt || '' : ''
    reservations[index].remark = reviewRemark || (approved ? '预约审批通过' : '预约审批驳回')
    reservations[index].reviewedAt = formatDateTime(new Date())
    reservations[index].reviewedByName = user.name
    writeStore(STORAGE_KEYS.reservations, reservations)
    pushMessage({
      category: 'approval',
      title: approved ? '实验室预约已通过' : '实验室预约未通过',
      content: `${reservations[index].labName} ${reservations[index].date} ${reservations[index].timeSlot} 的申请结果已更新。${reviewRemark ? ` 审批意见：${reviewRemark}` : ''}`,
      recipientId: reservations[index].applicantId,
      targetPage: '/pages/reservation/list/index'
    })
    return buildReservationCard(reservations[index])
  }

  if (type === 'equipment') {
    const synced = syncEquipmentBorrowingState()
    const requests = synced.requests
    const index = requests.findIndex((item) => `${item.id}` === `${id}`)
    if (index < 0) {
      throw new Error('设备申请不存在')
    }
    requests[index].status = status
    requests[index].remark = reviewRemark || (approved ? '设备借用审批通过' : '设备借用审批驳回')
    requests[index].reviewedAt = formatDateTime(new Date())
    requests[index].reviewedByName = user.name
    writeStore(STORAGE_KEYS.equipmentRequests, requests)
    if (approved) {
      updateEquipmentStatus(requests[index].equipmentId, 'reserved')
      pushMessage({
        category: 'system',
        title: '设备申请已通过，请扫码借出',
        content: `${requests[index].equipmentName} 已通过审批，请在设备中心扫码借出。${reviewRemark ? ` 审批意见：${reviewRemark}` : ''}`,
        recipientId: requests[index].applicantId,
        targetPage: '/pages/equipment/records/index'
      })
    } else {
      updateEquipmentStatus(requests[index].equipmentId, 'idle')
    }
    pushMessage({
      category: 'approval',
      title: approved ? '设备申请已通过' : '设备申请未通过',
      content: `${requests[index].equipmentName} 的借用申请结果已更新。${reviewRemark ? ` 审批意见：${reviewRemark}` : ''}`,
      recipientId: requests[index].applicantId,
      targetPage: '/pages/equipment/records/index'
    })
    return buildEquipmentRequest(requests[index], new Map(synced.equipment.map((item) => [item.id, item])))
  }

  const requests = readStore(STORAGE_KEYS.consumableRequests, [])
  const consumables = readStore(STORAGE_KEYS.consumables, [])
  const index = requests.findIndex((item) => `${item.id}` === `${id}`)
  if (index < 0) {
    throw new Error('耗材申请不存在')
  }
  if (requests[index].status !== 'pending') {
    throw new Error('该耗材申请已处理，请刷新后重试')
  }
  let targetIndex = -1
  if (approved) {
    targetIndex = consumables.findIndex((item) => item.id === requests[index].consumableId)
    if (targetIndex < 0) {
      throw new Error('耗材不存在，无法完成审批')
    }
    if (Number(consumables[targetIndex].stock) < Number(requests[index].quantity)) {
      throw new Error('当前库存不足，无法通过该耗材申请')
    }
  }
  requests[index].status = status
  requests[index].remark = reviewRemark || (approved ? '耗材领用审批通过' : '耗材领用审批驳回')
  requests[index].reviewedAt = formatDateTime(new Date())
  requests[index].reviewedByName = user.name
  writeStore(STORAGE_KEYS.consumableRequests, requests)
  if (approved) {
    consumables[targetIndex].stock = Math.max(0, consumables[targetIndex].stock - requests[index].quantity)
    writeStore(STORAGE_KEYS.consumables, consumables)
    notifyConsumableLowStock(consumables[targetIndex])
  }
  pushMessage({
    category: 'approval',
    title: approved ? '耗材申请已通过' : '耗材申请未通过',
    content: `${requests[index].consumableName} 的领用申请结果已更新。${reviewRemark ? ` 审批意见：${reviewRemark}` : ''}`,
    recipientId: requests[index].applicantId,
    targetPage: '/pages/consumable/records/index'
  })
  return buildConsumableRequest(requests[index])
}

async function getDashboardData() {
  assertUserRole(['admin'], '仅管理员可查看数据统计')
  const synced = syncEquipmentBorrowingState()
  const labs = await getLabs()
  const reservations = readStore(STORAGE_KEYS.reservations, [])
  const equipment = synced.equipment
  const consumables = readStore(STORAGE_KEYS.consumables, [])
  const pendingReservationCount = reservations.filter((item) => item.status === 'pending').length
  const approvedReservationCount = reservations.filter((item) => item.status === 'approved').length
  const borrowedEquipmentCount = equipment.filter((item) => item.status === 'borrowed').length
  const lowStockCount = consumables.filter((item) => item.stock <= item.warningValue).length

  const usageList = labs.map((lab) => {
    const usage = reservations.filter((item) => item.labId === lab.id && item.status === 'approved').length
    return {
      id: lab.id,
      name: lab.name,
      value: usage,
      statusText: lab.statusText
    }
  })

  return {
    cards: [
      { label: '待审预约', value: pendingReservationCount, intro: '预约审批中心' },
      { label: '已生效预约', value: approvedReservationCount, intro: '本期有效安排' },
      { label: '借用中设备', value: borrowedEquipmentCount, intro: '设备流转状态' },
      { label: '低库存耗材', value: lowStockCount, intro: '需要补货提醒' }
    ],
    usageList,
    lowStockList: consumables.filter((item) => item.stock <= item.warningValue)
  }
}

async function getUsers() {
  const currentUser = assertUserRole(['admin'], '仅管理员可查看用户信息')
  const users = readStore(STORAGE_KEYS.users, [])
  return normalizeUserRecords(users, currentUser.id)
}

async function reviewUser(userId, approved, reviewType = 'account') {
  const currentUser = assertUserRole(['admin'], '仅管理员可审核用户')
  const users = readStore(STORAGE_KEYS.users, [])
  const index = users.findIndex((item) => `${item.id}` === `${userId}`)
  if (index < 0) {
    throw new Error('用户不存在')
  }

  const target = users[index]
  if (`${target.id}` === `${currentUser.id}`) {
    throw new Error('不能审核当前登录账号')
  }

  if (reviewType === 'wechat') {
    if ((target.auditStatus || 'approved') !== 'approved') {
      throw new Error('请先完成账号审核，再处理微信绑定申请')
    }
    if (!target.pendingWechatOpenId || target.wechatAuditStatus !== 'pending') {
      throw new Error('当前用户暂无待审核的微信绑定申请')
    }

    users[index] = {
      ...target,
      wechatAuditStatus: approved ? 'approved' : 'rejected',
      wechatAuditRemark: approved ? '管理员审核通过微信登录绑定' : '管理员驳回微信登录绑定',
      wechatReviewedAt: formatDateTime(new Date()),
      wechatReviewedById: currentUser.id,
      wechatReviewedByName: currentUser.name,
      wechatOpenId: approved ? target.pendingWechatOpenId : (target.wechatOpenId || ''),
      wechatNickName: approved ? (target.pendingWechatNickName || target.wechatNickName || '') : (target.wechatNickName || ''),
      wechatAvatar: approved ? (target.pendingWechatAvatar || target.wechatAvatar || '') : (target.wechatAvatar || ''),
      pendingWechatOpenId: approved ? '' : target.pendingWechatOpenId,
      pendingWechatNickName: approved ? '' : target.pendingWechatNickName,
      pendingWechatAvatar: approved ? '' : target.pendingWechatAvatar
    }

    writeStore(STORAGE_KEYS.users, users)
    syncSessionUser(users[index])
    pushMessage({
      category: 'system',
      title: approved ? '微信登录绑定已通过' : '微信登录绑定未通过',
      content: approved
        ? '你的微信一键登录已开通，后续可以直接使用微信授权进入系统。'
        : '你的微信一键登录绑定未通过，请重新提交资料或联系管理员。',
      recipientId: users[index].id,
      targetPage: '/pages/mine/index'
    })
    return buildUserRecord(users[index], users, currentUser.id)
  }

  const nextStatus = approved ? 'approved' : 'rejected'
  if (['admin', 'superAdmin'].includes(target.role) && nextStatus !== 'approved' && countAvailableAdmins(users, target.id) === 0) {
    throw new Error('请至少保留一个可用管理员账号')
  }

  users[index] = {
    ...target,
    auditStatus: nextStatus,
    auditRemark: approved ? '管理员审核通过' : '管理员审核驳回',
    reviewedAt: formatDateTime(new Date()),
    reviewedById: currentUser.id,
    reviewedByName: currentUser.name,
    wechatAuditStatus: target.wechatOpenId ? nextStatus : (target.wechatAuditStatus || ''),
    wechatAuditRemark: target.wechatOpenId
      ? (approved ? '管理员审核通过微信登录申请' : '管理员驳回微信登录申请')
      : (target.wechatAuditRemark || ''),
    wechatReviewedAt: target.wechatOpenId ? formatDateTime(new Date()) : (target.wechatReviewedAt || ''),
    wechatReviewedById: target.wechatOpenId ? currentUser.id : (target.wechatReviewedById || ''),
    wechatReviewedByName: target.wechatOpenId ? currentUser.name : (target.wechatReviewedByName || ''),
    blacklisted: nextStatus === 'approved' ? !!target.blacklisted : false,
    blacklistReason: nextStatus === 'approved' ? (target.blacklistReason || '') : '',
    blacklistAt: nextStatus === 'approved' ? (target.blacklistAt || '') : '',
    blacklistByName: nextStatus === 'approved' ? (target.blacklistByName || '') : ''
  }

  writeStore(STORAGE_KEYS.users, users)
  syncSessionUser(users[index])
  pushMessage({
    category: 'system',
    title: approved ? '账号审核已通过' : '账号审核未通过',
    content: approved
      ? (target.wechatOpenId ? '你的微信登录申请已通过管理员审核，后续可以直接微信一键登录。' : '你的账号已通过管理员审核，可以正常使用小程序功能。')
      : (target.wechatOpenId ? '你的微信登录申请未通过，如有疑问请联系管理员。' : '你的账号审核未通过，如有疑问请联系管理员。'),
    recipientId: users[index].id,
    targetPage: '/pages/mine/index'
  })
  return buildUserRecord(users[index], users, currentUser.id)
}

async function assignUserRole(userId, role) {
  const currentUser = assertUserRole(['admin'], '仅管理员可分配用户权限')
  if (!ROLE_LABEL_MAP[role]) {
    throw new Error('目标角色不合法')
  }

  const users = readStore(STORAGE_KEYS.users, [])
  const index = users.findIndex((item) => `${item.id}` === `${userId}`)
  if (index < 0) {
    throw new Error('用户不存在')
  }

  const target = users[index]
  if (`${target.id}` === `${currentUser.id}`) {
    throw new Error('不能修改当前登录账号的权限')
  }
  if ((target.auditStatus || 'approved') !== 'approved') {
    throw new Error('请先完成用户审核再分配权限')
  }
  if (target.role === role) {
    throw new Error('该用户当前已是此角色')
  }
  if (['admin', 'superAdmin'].includes(target.role) && !['admin', 'superAdmin'].includes(role) && countAvailableAdmins(users, target.id) === 0) {
    throw new Error('请至少保留一个可用管理员账号')
  }

  users[index] = {
    ...target,
    role,
    roleUpdatedAt: formatDateTime(new Date()),
    roleUpdatedById: currentUser.id,
    roleUpdatedByName: currentUser.name
  }

  writeStore(STORAGE_KEYS.users, users)
  syncSessionUser(users[index])
  pushMessage({
    category: 'system',
    title: '账号权限已更新',
    content: `你的角色已调整为${ROLE_LABEL_MAP[role]}，请重新确认可访问功能。`,
    recipientId: users[index].id,
    targetPage: '/pages/mine/index'
  })
  return buildUserRecord(users[index], users, currentUser.id)
}

async function toggleUserBlacklist(userId, blacklisted, reason = '') {
  const currentUser = assertUserRole(['admin'], '仅管理员可管理黑名单')
  const users = readStore(STORAGE_KEYS.users, [])
  const index = users.findIndex((item) => `${item.id}` === `${userId}`)
  if (index < 0) {
    throw new Error('用户不存在')
  }

  const target = users[index]
  if (`${target.id}` === `${currentUser.id}`) {
    throw new Error('不能操作当前登录账号的黑名单状态')
  }
  if (blacklisted && ['admin', 'superAdmin'].includes(target.role) && countAvailableAdmins(users, target.id) === 0) {
    throw new Error('请至少保留一个可用管理员账号')
  }

  users[index] = {
    ...target,
    blacklisted: !!blacklisted,
    blacklistReason: blacklisted ? (reason || '管理员设置') : '',
    blacklistAt: blacklisted ? formatDateTime(new Date()) : '',
    blacklistByName: blacklisted ? currentUser.name : ''
  }

  writeStore(STORAGE_KEYS.users, users)
  syncSessionUser(users[index])
  pushMessage({
    category: 'system',
    title: blacklisted ? '账号已加入黑名单' : '账号已解除黑名单',
    content: blacklisted
      ? `由于${reason || '管理要求'}，你的账号已被限制使用，请联系管理员。`
      : '你的账号黑名单限制已解除，可恢复正常使用。',
    recipientId: users[index].id
  })
  return buildUserRecord(users[index], users, currentUser.id)
}

async function saveLab(payload) {
  assertUserRole(['admin'], '仅管理员可管理实验室')
  if (!payload.name || !payload.building || !payload.roomNumber) {
    throw new Error('请完整填写实验室信息')
  }

  const labs = readStore(STORAGE_KEYS.labs, [])
  const index = labs.findIndex((item) => `${item.id}` === `${payload.id}`)
  const base = index > -1 ? labs[index] : null
  const record = {
    id: base?.id || createId('L'),
    name: payload.name.trim(),
    building: payload.building.trim(),
    roomNumber: payload.roomNumber.trim(),
    capacity: Number(payload.capacity) || 0,
    status: payload.status || base?.status || 'available',
    openTime: payload.openTime || base?.openTime || '周一至周日 08:00-21:00',
    description: payload.description || base?.description || '由管理员维护的实验室基础信息。',
    equipment: base?.equipment || [],
    guide: payload.guide || base?.guide || '使用前请完成安全检查与预约登记。',
    activeCount: base?.activeCount || 0
  }

  if (index > -1) {
    labs.splice(index, 1, record)
  } else {
    labs.unshift(record)
  }

  writeStore(STORAGE_KEYS.labs, labs)
  return buildLabCard(record)
}

async function updateCourseScheduleStatus(courseId, status) {
  const currentUser = assertUserRole(['admin'], '仅管理员可调整课程排课状态')
  const courses = readStore(STORAGE_KEYS.courses, [])
  const index = courses.findIndex((item) => `${item.id}` === `${courseId}`)
  if (index < 0) {
    throw new Error('排课记录不存在')
  }

  const allowed = ['upcoming', 'ongoing', 'completed', 'cancelled']
  if (!allowed.includes(status)) {
    throw new Error('目标状态不合法')
  }

  courses[index] = {
    ...courses[index],
    status,
    updatedAt: formatDateTime(new Date()),
    updatedByName: currentUser.name
  }
  writeStore(STORAGE_KEYS.courses, courses)
  return decorateCourseRecord(courses[index], getCourseCatalogStore())
}

async function saveEquipment(payload) {
  assertUserRole(['admin'], '仅管理员可管理设备')
  if (!payload.name || !payload.no || !payload.category || !payload.location) {
    throw new Error('请完整填写设备信息')
  }

  const synced = syncEquipmentBorrowingState()
  const equipment = synced.equipment
  const requests = synced.requests
  const index = equipment.findIndex((item) => `${item.id}` === `${payload.id}`)
  const base = index > -1 ? equipment[index] : null
  const nextStatus = payload.status || base?.status || 'idle'
  const activeRequest = requests.find((item) => (
    `${item.equipmentId}` === `${base?.id || payload.id}` &&
    ['pending', 'approved', 'borrowed', 'overdue'].includes(item.status)
  ))

  if (nextStatus === 'scrapped' && activeRequest) {
    throw new Error('该设备存在进行中的借用流程，暂不能报废')
  }

  const record = {
    ...(base || {}),
    id: base?.id || createId('E'),
    name: payload.name.trim(),
    no: payload.no.trim(),
    model: payload.model || base?.model || '待补充型号',
    category: payload.category.trim(),
    status: nextStatus,
    location: payload.location.trim(),
    maintenanceReason: payload.maintenanceReason !== undefined ? payload.maintenanceReason : (base?.maintenanceReason || ''),
    maintenanceDescription: payload.maintenanceDescription !== undefined ? payload.maintenanceDescription : (base?.maintenanceDescription || ''),
    estimatedRepairDays: payload.estimatedRepairDays !== undefined ? payload.estimatedRepairDays : (base?.estimatedRepairDays || ''),
    maintenanceAt: payload.maintenanceAt !== undefined ? payload.maintenanceAt : (base?.maintenanceAt || ''),
    maintenanceByName: payload.maintenanceByName !== undefined ? payload.maintenanceByName : (base?.maintenanceByName || ''),
    scrapReason: payload.scrapReason !== undefined ? payload.scrapReason : (base?.scrapReason || ''),
    scrappedAt: payload.scrappedAt !== undefined ? payload.scrappedAt : (base?.scrappedAt || ''),
    scrappedByName: payload.scrappedByName !== undefined ? payload.scrappedByName : (base?.scrappedByName || ''),
    history: Array.isArray(payload.history) ? payload.history : Array.isArray(base?.history) ? base.history : []
  }

  if (index > -1) {
    equipment.splice(index, 1, record)
  } else {
    equipment.unshift(record)
  }

  writeStore(STORAGE_KEYS.equipment, equipment)
  return buildEquipmentCard(record)
}

async function getEquipmentById(id) {
  const list = await getEquipment({ status: 'all' })
  const target = list.find((item) => `${item.id}` === `${id}`)
  if (!target) {
    throw new Error('设备不存在')
  }
  return target
}

async function getEquipmentRequestByCode(scanCode) {
  const normalized = `${scanCode || ''}`.trim()
  if (!normalized) {
    throw new Error('请先提供有效的设备码')
  }

  const synced = syncEquipmentBorrowingState()
  const equipmentMap = new Map(synced.equipment.map((item) => [item.id, item]))
  const request = synced.requests.find((item) => matchesEquipmentScan(normalized, item))
  if (!request) {
    return null
  }

  const equipment = equipmentMap.get(request.equipmentId) || null
  const operationType = request.status === 'approved'
    ? 'borrow'
    : ['borrowed', 'overdue'].includes(request.status)
      ? 'return'
      : ''

  return {
    equipment,
    request: buildEquipmentRequest(request, equipmentMap),
    operationType
  }
}

async function registerEquipmentMaintenance(equipmentId, payload = {}) {
  const user = assertUserRole(['admin'], '仅管理员可登记设备维修')
  const target = await getEquipmentById(equipmentId)
  const now = formatDateTime(new Date())
  const nextHistory = Array.isArray(target.history) ? target.history.slice() : []
  nextHistory.unshift({
    id: createId('EH'),
    type: 'maintenance',
    reason: payload.reason || '设备维修',
    description: payload.description || '',
    estimatedDays: payload.estimatedDays || '',
    createdAt: now,
    createdBy: user.name
  })

  const result = await saveEquipment({
    ...target,
    status: 'maintenance',
    maintenanceReason: payload.reason || '设备维修',
    maintenanceDescription: payload.description || '',
    estimatedRepairDays: payload.estimatedDays || '',
    maintenanceAt: now,
    maintenanceByName: user.name,
    history: nextHistory
  })

  pushRoleMessages(['admin'], {
    category: 'system',
    title: '设备维修已登记',
    content: `${target.name} 已登记维修，原因：${payload.reason || '设备维修'}。`
  })

  return result
}

async function registerEquipmentScrap(equipmentId, payload = {}) {
  const user = assertUserRole(['admin'], '仅管理员可登记设备报废')
  const target = await getEquipmentById(equipmentId)
  const now = formatDateTime(new Date())
  const nextHistory = Array.isArray(target.history) ? target.history.slice() : []
  nextHistory.unshift({
    id: createId('EH'),
    type: 'scrap',
    reason: payload.reason || '设备报废',
    description: payload.description || '',
    createdAt: now,
    createdBy: user.name
  })

  const result = await saveEquipment({
    ...target,
    status: 'scrapped',
    scrapReason: payload.reason || '设备报废',
    scrappedAt: now,
    scrappedByName: user.name,
    history: nextHistory
  })

  pushRoleMessages(['admin'], {
    category: 'alert',
    title: '设备报废已登记',
    content: `${target.name} 已完成报废登记。`
  })

  return result
}

async function saveConsumable(payload) {
  assertUserRole(['admin'], '仅管理员可管理耗材库存')
  if (!payload.name || !payload.category || !payload.unit) {
    throw new Error('请完整填写耗材信息')
  }

  const consumables = readStore(STORAGE_KEYS.consumables, [])
  const index = consumables.findIndex((item) => `${item.id}` === `${payload.id}`)
  const base = index > -1 ? consumables[index] : null
  const record = {
    id: base?.id || createId('CNS'),
    name: payload.name.trim(),
    stock: Number(payload.stock) || 0,
    unit: payload.unit.trim(),
    category: payload.category.trim(),
    warningValue: Number(payload.warningValue) || 0
  }

  if (index > -1) {
    consumables.splice(index, 1, record)
  } else {
    consumables.unshift(record)
  }

  writeStore(STORAGE_KEYS.consumables, consumables)
  notifyConsumableLowStock(record)
  return record
}

async function getBlacklistedUsers(keyword = '') {
  const list = await getUsers()
  const normalized = `${keyword || ''}`.trim()
  return list.filter((item) => {
    if (!item.blacklisted) {
      return false
    }
    if (!normalized) {
      return true
    }
    return (
      item.name.includes(normalized) ||
      (item.username || '').includes(normalized) ||
      (item.studentNo || '').includes(normalized)
    )
  })
}

async function addToBlacklist(userId, reason) {
  return toggleUserBlacklist(userId, true, reason)
}

async function removeFromBlacklist(userId) {
  return toggleUserBlacklist(userId, false)
}

function getSystemConfig() {
  return readStore(STORAGE_KEYS.systemConfig, {})
}

function saveSystemConfig(payload = {}) {
  const currentUser = assertUserRole(['admin'], '仅管理员可更新系统配置')
  const current = getSystemConfig()
  const nextConfig = {
    ...current,
    ...clone(payload),
    updatedAt: formatDateTime(new Date()),
    updatedByName: currentUser.name
  }
  writeStore(STORAGE_KEYS.systemConfig, nextConfig)
  return nextConfig
}

async function getMineData() {
  const user = getCurrentUser()
  const reservations = await getReservations({ status: 'all' })
  const equipmentRequests = await getEquipmentRequests({ status: 'all' })
  const consumableRequests = await getConsumableRequests({ status: 'all' })
  const courses = await getCourses()
  const users = readStore(STORAGE_KEYS.users, [])
  const labs = readStore(STORAGE_KEYS.labs, [])
  const equipment = readStore(STORAGE_KEYS.equipment, [])
  const consumables = readStore(STORAGE_KEYS.consumables, [])

  if (user.role === 'teacher') {
    const teacherCourseIds = courses.map((item) => `${item.id}`)
    const reports = readStore(STORAGE_KEYS.reports, [])
    return {
      user,
      stats: [
        { label: '负责课程', value: courses.length },
        { label: '设备待审', value: (await getEquipmentRequests({ status: 'pending', scope: 'all' })).length },
        { label: '耗材待审', value: (await getConsumableRequests({ status: 'pending', scope: 'all' })).length },
        { label: '已交报告', value: reports.filter((item) => teacherCourseIds.includes(`${item.courseId}`)).length }
      ]
    }
  }

  if (isAdminRole(user)) {
    return {
      user,
      stats: [
        { label: '用户总数', value: users.length },
        { label: '实验室', value: labs.length },
        { label: '设备资产', value: equipment.length },
        { label: '耗材种类', value: consumables.length }
      ]
    }
  }

  return {
    user,
    stats: [
      { label: '我的预约', value: reservations.length },
      { label: '设备借用', value: equipmentRequests.length },
      { label: '耗材申请', value: consumableRequests.length },
      { label: '相关课程', value: courses.length }
    ]
  }
}

module.exports = {
  TIME_SLOTS,
  login,
  loginByWechat,
  createRegisterDraft,
  registerUser,
  logout,
  getCurrentUser,
  getRegisterDraft,
  saveRegisterDraft,
  clearRegisterDraft,
  getWechatLoginDraft,
  saveWechatLoginDraft,
  clearWechatLoginDraft,
  submitIdentityAuth,
  getHomeData,
  getLabs,
  getLabDetail,
  getReservations,
  createReservation,
  cancelReservation,
  getReservationDetail,
  checkInReservation,
  checkOutReservation,
  getEquipment,
  getEquipmentById,
  getEquipmentRequestByCode,
  createEquipmentRequest,
  getEquipmentRequests,
  borrowEquipmentByScan,
  returnEquipmentByScan,
  registerEquipmentMaintenance,
  registerEquipmentScrap,
  getConsumables,
  createConsumableRequest,
  getConsumableRequests,
  getCourses,
  getCourseCheckins,
  getCourseAttendance,
  manageCourseAttendance,
  getCourseGradebook,
  getReports,
  getReportByCourse,
  submitCourseCheckIn,
  submitCourseCheckOut,
  submitReport,
  createCourse,
  createCourseCatalog,
  createCourseSchedule,
  createCourseScheduleRequest,
  getCourseCatalogs,
  getScheduleAvailableLabs,
  getAvailableTeachers,
  saveCourseScores,
  getMessages,
  markMessageRead,
  getApprovalData,
  handleApproval,
  getDashboardData,
  getUsers,
  getBlacklistedUsers,
  addToBlacklist,
  removeFromBlacklist,
  reviewUser,
  assignUserRole,
  toggleUserBlacklist,
  saveLab,
  saveEquipment,
  saveConsumable,
  getMineData,
  getSystemConfig,
  saveSystemConfig,
  getWeekdayLabel,
  getWeekIndex,
  formatDate,
  createStatusClass
}

const legacyService = {
  login,
  loginByWechat,
  submitIdentityAuth,
  getHomeData,
  getLabs,
  getLabDetail,
  getReservations,
  createReservation,
  cancelReservation,
  getReservationDetail,
  checkInReservation,
  checkOutReservation,
  getEquipment,
  getEquipmentById,
  getEquipmentRequestByCode,
  createEquipmentRequest,
  getEquipmentRequests,
  borrowEquipmentByScan,
  returnEquipmentByScan,
  registerEquipmentMaintenance,
  registerEquipmentScrap,
  getConsumables,
  createConsumableRequest,
  getConsumableRequests,
  getCourses,
  getCourseCheckins,
  getCourseAttendance,
  manageCourseAttendance,
  getCourseGradebook,
  getReports,
  getReportByCourse,
  submitCourseCheckIn,
  submitCourseCheckOut,
  submitReport,
  createCourse,
  createCourseCatalog,
  createCourseSchedule,
  createCourseScheduleRequest,
  getCourseCatalogs,
  getScheduleAvailableLabs,
  getAvailableTeachers,
  saveCourseScores,
  getMessages,
  markMessageRead,
  getApprovalData,
  handleApproval,
  getDashboardData,
  getUsers,
  getBlacklistedUsers,
  addToBlacklist,
  removeFromBlacklist,
  reviewUser,
  assignUserRole,
  toggleUserBlacklist,
  saveLab,
  saveEquipment,
  saveConsumable,
  getMineData,
  getSystemConfig,
  saveSystemConfig
}

function getMiniAppInstance() {
  try {
    return getApp()
  } catch (error) {
    return null
  }
}

async function runLegacyMock(fn, args = []) {
  const app = getMiniAppInstance()
  const hasGlobalData = !!(app && app.globalData)
  const previousUseBackend = hasGlobalData ? app.globalData.useBackend : undefined

  if (hasGlobalData) {
    app.globalData.useBackend = false
  }

  try {
    return await Promise.resolve(fn(...args))
  } finally {
    if (hasGlobalData) {
      app.globalData.useBackend = previousUseBackend
    }
  }
}

function isBackendTransportError(error) {
  const message = String(error && error.message ? error.message : error || '')
  return /request:fail|timeout|network|econnrefused|failed to fetch|enotfound|invalid url|url not in domain list|domain list|ssl|certificate|tls/i.test(message)
}

async function withMiniBackend(executor, fallback) {
  if (!shouldUseBackend()) {
    return fallback()
  }

  try {
    return await executor()
  } catch (error) {
    if (fallback && isBackendTransportError(error)) {
      return fallback()
    }
    throw error
  }
}

function buildMiniRequest(url, data = {}, method = 'GET') {
  return request({
    url,
    method,
    data
  })
}

function saveBackendSession(payload = {}) {
  const session = buildSessionFromUser(payload.user || payload)
  saveSession(session)
  if (payload.token) {
    wx.setStorageSync('lms.session.token', payload.token)
  }
  return session
}

function refreshSessionUser(user) {
  if (!user) {
    return null
  }
  const currentUser = getCurrentUser()
  if (currentUser && `${currentUser.id}` === `${user.id}`) {
    saveSession(buildSessionFromUser(user))
  }
  return user
}

function getLabStatusText(status) {
  return {
    available: '空闲可约',
    occupied: '当前使用中',
    maintenance: '维护中'
  }[status] || '待确认'
}

function decorateLabFromBackend(lab = {}, schedules = []) {
  const normalizedSchedules = Array.isArray(schedules)
    ? schedules.map((item) => buildReservationCard(item))
    : []
  const todayReservationCount = Number(lab.todayReservationCount || lab.activeCount || 0)
  const pendingReservationCount = Number(lab.pendingReservationCount || 0)
  const approvedReservationCount = Number(lab.approvedReservationCount || 0)
  const nextReservation = normalizedSchedules[0] || null

  return {
    ...lab,
    schedules: normalizedSchedules,
    coverImage: getLabCoverImage(lab),
    activeCount: Number(lab.activeCount || todayReservationCount || 0),
    todayReservationCount,
    pendingReservationCount,
    approvedReservationCount,
    statusText: getLabStatusText(lab.status),
    statusClass: createStatusClass(lab.status),
    currentReservationText: todayReservationCount ? `今日已排 ${todayReservationCount} 场` : '今日暂无预约',
    reservationSummaryText: pendingReservationCount
      ? `待审核 ${pendingReservationCount} 场`
      : (approvedReservationCount ? `已生效 ${approvedReservationCount} 场` : '暂无生效预约'),
    nextReservationText: nextReservation ? `${nextReservation.date} ${nextReservation.timeSlot}` : '暂无预约安排'
  }
}

function decorateEquipmentRequestFromBackend(item) {
  return item ? buildEquipmentRequest(item, new Map()) : null
}

function decorateDashboardData(payload = {}) {
  return {
    ...payload,
    usageList: Array.isArray(payload.usageList)
      ? payload.usageList.map((item) => ({
        ...item,
        statusText: getLabStatusText(item.status)
      }))
      : []
  }
}

login = async function (payload) {
  return withMiniBackend(
    async () => {
      const auth = await buildMiniRequest('/api/miniprogram/auth/login', payload, 'POST')
      return saveBackendSession(auth)
    },
    () => runLegacyMock(legacyService.login, [payload])
  )
}

loginByWechat = async function (payload = {}) {
  return withMiniBackend(
    async () => {
      const result = await buildMiniRequest('/api/miniprogram/auth/wechat-login', payload, 'POST')
      if (result.status === 'logged_in') {
        clearWechatLoginDraft()
        return {
          status: 'logged_in',
          session: saveBackendSession(result)
        }
      }

      const draft = {
        ...(result.draft || {}),
        role: (result.draft && result.draft.role) || payload.role || 'student'
      }
      saveWechatLoginDraft(draft)
      wx.removeStorageSync('lms.session.token')
      return {
        status: 'needs_binding',
        draft
      }
    },
    () => runLegacyMock(legacyService.loginByWechat, [payload])
  )
}

submitIdentityAuth = async function (payload) {
  return withMiniBackend(
    async () => {
      const draft = getWechatLoginDraft()
      if (!draft || !draft.openId) {
        throw new Error('微信登录状态已失效，请重新发起微信登录')
      }

      const result = await buildMiniRequest('/api/miniprogram/auth/bind', {
        ...payload,
        role: payload.role || draft.role || 'student',
        openId: draft.openId,
        nickName: draft.nickName || '',
        avatarUrl: draft.avatarUrl || ''
      }, 'POST')

      clearWechatLoginDraft()

      if (result.status === 'approved') {
        return {
          status: 'approved',
          session: saveBackendSession(result)
        }
      }

      return result
    },
    () => runLegacyMock(legacyService.submitIdentityAuth, [payload])
  )
}

getHomeData = async function () {
  return withMiniBackend(
    async () => {
      const data = await buildMiniRequest('/api/miniprogram/home')
      refreshSessionUser(data.user)
      return {
        ...data,
        quickLabs: Array.isArray(data.quickLabs) ? data.quickLabs.map((item) => decorateLabFromBackend(item)) : [],
        todayReservations: Array.isArray(data.todayReservations) ? data.todayReservations.map((item) => buildReservationCard(item)) : []
      }
    },
    () => runLegacyMock(legacyService.getHomeData, [])
  )
}

getLabs = async function (filters = {}) {
  return withMiniBackend(
    async () => {
      const list = await buildMiniRequest('/api/miniprogram/labs')
      const detailed = await Promise.all((list || []).map(async (lab) => {
        try {
          const detail = await buildMiniRequest(`/api/miniprogram/labs/${lab.id}`)
          return decorateLabFromBackend(detail, detail.schedules || [])
        } catch (error) {
          return decorateLabFromBackend(lab)
        }
      }))

      const keyword = `${filters.keyword || ''}`.trim()
      const status = filters.status || 'all'
      return detailed.filter((item) => {
        const matchKeyword = !keyword || item.name.includes(keyword) || item.building.includes(keyword) || item.roomNumber.includes(keyword)
        const matchStatus = status === 'all' || item.status === status
        return matchKeyword && matchStatus
      })
    },
    () => runLegacyMock(legacyService.getLabs, [filters])
  )
}

getLabDetail = async function (id) {
  return withMiniBackend(
    async () => {
      const detail = await buildMiniRequest(`/api/miniprogram/labs/${id}`)
      return decorateLabFromBackend(detail, detail.schedules || [])
    },
    () => runLegacyMock(legacyService.getLabDetail, [id])
  )
}

getReservations = async function (options = {}) {
  return withMiniBackend(
    async () => {
      const list = await buildMiniRequest('/api/miniprogram/reservations', {
        status: options.status || 'all',
        scope: options.scope || ''
      })
      const result = Array.isArray(list) ? list.map((item) => buildReservationCard(item)) : []
      return options.limit ? result.slice(0, options.limit) : result
    },
    () => runLegacyMock(legacyService.getReservations, [options])
  )
}

createReservation = async function (payload) {
  return withMiniBackend(
    async () => buildReservationCard(await buildMiniRequest('/api/miniprogram/reservations', payload, 'POST')),
    () => runLegacyMock(legacyService.createReservation, [payload])
  )
}

cancelReservation = async function (id) {
  return withMiniBackend(
    async () => {
      await buildMiniRequest(`/api/miniprogram/reservations/${id}/cancel`, { cancelReason: '用户取消' }, 'PUT')
      return null
    },
    () => runLegacyMock(legacyService.cancelReservation, [id])
  )
}

getReservationDetail = async function (id) {
  return withMiniBackend(
    async () => buildReservationCard(await buildMiniRequest(`/api/miniprogram/reservations/${id}`)),
    () => runLegacyMock(legacyService.getReservationDetail, [id])
  )
}

checkInReservation = async function (id) {
  return withMiniBackend(
    async () => buildReservationCard(await buildMiniRequest(`/api/miniprogram/reservations/${id}/check-in`, {}, 'PUT')),
    () => runLegacyMock(legacyService.checkInReservation, [id])
  )
}

getEquipment = async function (filters = {}) {
  return withMiniBackend(
    async () => {
      const list = await buildMiniRequest('/api/miniprogram/equipment', {
        keyword: filters.keyword || '',
        category: filters.category || 'all',
        status: filters.status || 'all'
      })
      return Array.isArray(list) ? list.map((item) => buildEquipmentCard(item)) : []
    },
    () => runLegacyMock(legacyService.getEquipment, [filters])
  )
}

createEquipmentRequest = async function (payload) {
  return withMiniBackend(
    async () => decorateEquipmentRequestFromBackend(await buildMiniRequest('/api/miniprogram/equipment/requests', payload, 'POST')),
    () => runLegacyMock(legacyService.createEquipmentRequest, [payload])
  )
}

getEquipmentRequests = async function (options = {}) {
  return withMiniBackend(
    async () => {
      const list = await buildMiniRequest('/api/miniprogram/equipment/requests', {
        status: options.status || 'all',
        scope: options.scope || ''
      })
      let result = Array.isArray(list) ? list.map((item) => decorateEquipmentRequestFromBackend(item)) : []
      if (options.keyword) {
        const keyword = `${options.keyword}`.trim()
        result = result.filter((item) => (
          !keyword ||
          item.equipmentName.includes(keyword) ||
          (item.equipmentNo || '').includes(keyword) ||
          (item.category || '').includes(keyword)
        ))
      }
      return result
    },
    () => runLegacyMock(legacyService.getEquipmentRequests, [options])
  )
}

borrowEquipmentByScan = async function (requestId, scanResult) {
  return withMiniBackend(
    async () => decorateEquipmentRequestFromBackend(await buildMiniRequest(`/api/miniprogram/equipment/requests/${requestId}/borrow`, { scanResult }, 'PUT')),
    () => runLegacyMock(legacyService.borrowEquipmentByScan, [requestId, scanResult])
  )
}

returnEquipmentByScan = async function (requestId, scanResult) {
  return withMiniBackend(
    async () => decorateEquipmentRequestFromBackend(await buildMiniRequest(`/api/miniprogram/equipment/requests/${requestId}/return`, { scanResult }, 'PUT')),
    () => runLegacyMock(legacyService.returnEquipmentByScan, [requestId, scanResult])
  )
}

getConsumables = async function () {
  return withMiniBackend(
    async () => {
      const list = await buildMiniRequest('/api/miniprogram/consumables')
      return Array.isArray(list) ? list : []
    },
    () => runLegacyMock(legacyService.getConsumables, [])
  )
}

createConsumableRequest = async function (payload) {
  return withMiniBackend(
    async () => buildConsumableRequest(await buildMiniRequest('/api/miniprogram/consumables/requests', payload, 'POST')),
    () => runLegacyMock(legacyService.createConsumableRequest, [payload])
  )
}

getConsumableRequests = async function (options = {}) {
  return withMiniBackend(
    async () => {
      const list = await buildMiniRequest('/api/miniprogram/consumables/requests', {
        status: options.status || 'all',
        scope: options.scope || ''
      })
      return Array.isArray(list) ? list.map((item) => buildConsumableRequest(item)) : []
    },
    () => runLegacyMock(legacyService.getConsumableRequests, [options])
  )
}

getCourses = async function () {
  return withMiniBackend(
    async () => {
      const list = await buildMiniRequest('/api/miniprogram/courses')
      return Array.isArray(list) ? list : []
    },
    () => runLegacyMock(legacyService.getCourses, [])
  )
}

getCourseCheckins = async function (courseId = '') {
  return withMiniBackend(
    async () => {
      const list = await buildMiniRequest('/api/miniprogram/courses/checkins', courseId ? { courseId } : {})
      return Array.isArray(list) ? list : []
    },
    () => runLegacyMock(legacyService.getCourseCheckins, [courseId])
  )
}

submitCourseCheckIn = async function (courseId) {
  return withMiniBackend(
    async () => buildMiniRequest(`/api/miniprogram/courses/${courseId}/check-in`, {}, 'POST'),
    () => runLegacyMock(legacyService.submitCourseCheckIn, [courseId])
  )
}

submitCourseCheckOut = async function (courseId) {
  return withMiniBackend(
    async () => buildMiniRequest(`/api/miniprogram/courses/${courseId}/check-out`, {}, 'POST'),
    () => runLegacyMock(legacyService.submitCourseCheckOut, [courseId])
  )
}

getReports = async function (options = {}) {
  return withMiniBackend(
    async () => {
      const courseId = typeof options === 'object' && options ? options.courseId : ''
      const list = await buildMiniRequest('/api/miniprogram/reports', courseId ? { courseId } : {})
      return Array.isArray(list) ? list : []
    },
    () => runLegacyMock(legacyService.getReports, [options])
  )
}

getReportByCourse = async function (courseId) {
  return withMiniBackend(
    async () => buildMiniRequest(`/api/miniprogram/reports/course/${courseId}`),
    () => runLegacyMock(legacyService.getReportByCourse, [courseId])
  )
}

submitReport = async function (payload) {
  return withMiniBackend(
    async () => buildMiniRequest('/api/miniprogram/reports', payload, 'POST'),
    () => runLegacyMock(legacyService.submitReport, [payload])
  )
}

createCourse = async function (payload) {
  return withMiniBackend(
    async () => buildMiniRequest('/api/miniprogram/courses', payload, 'POST'),
    () => runLegacyMock(legacyService.createCourse, [payload])
  )
}

function normalizeBackendClassName(value) {
  if (Array.isArray(value)) {
    return value.map((item) => `${item || ''}`.trim()).filter(Boolean).join('、')
  }
  return `${value || ''}`.trim()
}

getCourseCatalogs = async function (options = {}) {
  return withMiniBackend(
    async () => {
      const list = await buildMiniRequest('/api/miniprogram/course-catalogs', options.keyword ? { keyword: options.keyword } : {})
      return Array.isArray(list) ? list : []
    },
    () => runLegacyMock(legacyService.getCourseCatalogs, [options])
  )
}

createCourseCatalog = async function (payload) {
  return withMiniBackend(
    async () => buildMiniRequest('/api/miniprogram/course-catalogs', payload, 'POST'),
    () => runLegacyMock(legacyService.createCourseCatalog, [payload])
  )
}

getScheduleAvailableLabs = async function (payload = {}) {
  return withMiniBackend(
    async () => {
      const { weekStart, weekEnd, weekday, timeSlot, termStartDate = formatDate(new Date()) } = payload
      const weekStartNumber = Number(weekStart)
      const weekEndNumber = Number(weekEnd)
      if (!weekStartNumber || !weekEndNumber || !weekday || !timeSlot) {
        return {
          previewDate: buildSchedulePreviewDate(termStartDate, 1, '周一'),
          labs: []
        }
      }

      const [labs, courses, reservations] = await Promise.all([
        getLabs({ status: 'all' }),
        getCourses(),
        getReservations({ status: 'all', scope: 'all' })
      ])
      const previewDate = buildSchedulePreviewDate(termStartDate, weekStartNumber, weekday)

      const availableLabs = labs.filter((lab) => {
        if (lab.status === 'maintenance') {
          return false
        }

        const courseConflict = courses.some((course) => (
          `${course.labId || ''}` === `${lab.id}` &&
          `${course.timeSlot || ''}` === `${timeSlot}` &&
          (
            (
              `${course.weekday || ''}` === `${weekday}` &&
              hasOverlapWeekRange(course, { weekStart: weekStartNumber, weekEnd: weekEndNumber })
            ) ||
            (!getCourseScheduleWeekRange(course).start && `${course.date || ''}` === `${previewDate}`)
          ) &&
          isLockedCourseStatus(course.status)
        ))
        if (courseConflict) {
          return false
        }

        return !reservations.some((item) => (
          `${item.labId || ''}` === `${lab.id}` &&
          `${item.date || ''}` === `${previewDate}` &&
          `${item.timeSlot || ''}` === `${timeSlot}` &&
          ['pending', 'approved', 'completed'].includes(item.status)
        ))
      })

      return {
        previewDate,
        labs: availableLabs
      }
    },
    () => runLegacyMock(legacyService.getScheduleAvailableLabs, [payload])
  )
}

createCourseSchedule = async function (payload) {
  return withMiniBackend(
    async () => {
      const catalogs = await getCourseCatalogs()
      const catalog = catalogs.find((item) => `${item.id}` === `${payload.catalogId || ''}`)
      if (!catalog) {
        throw new Error('请选择已创建的课程')
      }

      const effectiveDate = `${payload.startDate || ''}`.trim() || buildSchedulePreviewDate(payload.termStartDate || formatDate(new Date()), Number(payload.weekStart || 1), payload.weekday || '周一')
      const normalizedPayload = {
        catalogId: catalog.id,
        name: catalog.name,
        teacherId: catalog.teacherId || '',
        date: effectiveDate,
        timeSlot: `${payload.timeSlot || ''}`.trim(),
        labId: payload.labId,
        className: normalizeBackendClassName(payload.className),
        weekStart: Number(payload.weekStart || 0) || '',
        weekEnd: Number(payload.weekEnd || 0) || '',
        weekday: `${payload.weekday || ''}`.trim(),
        weekLabel: payload.weekStart && payload.weekEnd ? `第${Number(payload.weekStart)}-${Number(payload.weekEnd)}周` : ''
      }
      return buildMiniRequest('/api/miniprogram/courses', normalizedPayload, 'POST')
    },
    () => runLegacyMock(legacyService.createCourseSchedule, [payload])
  )
}

createCourseScheduleRequest = async function (payload) {
  return withMiniBackend(
    async () => {
      const normalizedPayload = {
        ...payload,
        className: normalizeBackendClassName(payload.classNames || payload.className),
        classNames: Array.isArray(payload.classNames) ? payload.classNames : undefined
      }
      return buildMiniRequest('/api/miniprogram/course-schedule-requests', normalizedPayload, 'POST')
    },
    () => runLegacyMock(legacyService.createCourseScheduleRequest, [payload])
  )
}

getAvailableTeachers = async function () {
  return withMiniBackend(
    async () => {
      const list = await buildMiniRequest('/api/miniprogram/teachers')
      return Array.isArray(list) ? list : []
    },
    () => runLegacyMock(legacyService.getAvailableTeachers, [])
  )
}

getCourseAttendance = async function (courseId) {
  return withMiniBackend(
    async () => buildMiniRequest(`/api/miniprogram/courses/${courseId}/attendance`),
    () => runLegacyMock(legacyService.getCourseAttendance, [courseId])
  )
}

manageCourseAttendance = async function (courseId, studentId, action) {
  return withMiniBackend(
    async () => buildMiniRequest(`/api/miniprogram/courses/${courseId}/attendance/${studentId}`, { action }, 'PUT'),
    () => runLegacyMock(legacyService.manageCourseAttendance, [courseId, studentId, action])
  )
}

getCourseGradebook = async function (courseId) {
  return withMiniBackend(
    async () => buildMiniRequest(`/api/miniprogram/courses/${courseId}/gradebook`),
    () => runLegacyMock(legacyService.getCourseGradebook, [courseId])
  )
}

saveCourseScores = async function (courseId, items) {
  return withMiniBackend(
    async () => buildMiniRequest(`/api/miniprogram/courses/${courseId}/scores`, { items }, 'PUT'),
    () => runLegacyMock(legacyService.saveCourseScores, [courseId, items])
  )
}

getMessages = async function (options = {}) {
  return withMiniBackend(
    async () => {
      const list = await buildMiniRequest('/api/miniprogram/messages', {
        category: options.category || 'all'
      })
      const result = Array.isArray(list) ? list : []
      return options.limit ? result.slice(0, options.limit) : result
    },
    () => runLegacyMock(legacyService.getMessages, [options])
  )
}

markMessageRead = function (id) {
  if (!shouldUseBackend()) {
    return legacyService.markMessageRead(id)
  }

  buildMiniRequest(`/api/miniprogram/messages/${id}/read`, {}, 'PUT').catch((error) => {
    if (isBackendTransportError(error)) {
      try {
        legacyService.markMessageRead(id)
      } catch (fallbackError) {
      }
    }
  })
}

getApprovalData = async function (type) {
  return withMiniBackend(
    async () => {
      const list = await buildMiniRequest(`/api/miniprogram/approvals/${type}`)
      if (!Array.isArray(list)) {
        return []
      }
      if (type === 'course') {
        return list
      }
      if (type === 'reservation') {
        return list.map((item) => buildReservationCard(item))
      }
      if (type === 'equipment') {
        return list.map((item) => decorateEquipmentRequestFromBackend(item))
      }
      return list.map((item) => buildConsumableRequest(item))
    },
    () => runLegacyMock(legacyService.getApprovalData, [type])
  )
}

handleApproval = async function (type, id, approved, remark = '') {
  return withMiniBackend(
    async () => {
      const result = await buildMiniRequest(`/api/miniprogram/approvals/${type}/${id}`, { approved, remark }, 'PUT')
      if (!result) {
        return result
      }
      if (type === 'course') {
        return result
      }
      if (type === 'reservation') {
        return buildReservationCard(result)
      }
      if (type === 'equipment') {
        return decorateEquipmentRequestFromBackend(result)
      }
      return buildConsumableRequest(result)
    },
    () => runLegacyMock(legacyService.handleApproval, [type, id, approved, remark])
  )
}

checkOutReservation = async function (id) {
  return withMiniBackend(
    async () => buildReservationCard(await buildMiniRequest(`/api/miniprogram/reservations/${id}/check-out`, {}, 'PUT')),
    () => runLegacyMock(legacyService.checkOutReservation, [id])
  )
}

getEquipmentById = async function (id) {
  return withMiniBackend(
    async () => buildMiniRequest(`/api/miniprogram/equipment/${id}`),
    () => runLegacyMock(legacyService.getEquipmentById, [id])
  )
}

getEquipmentRequestByCode = async function (scanCode) {
  return withMiniBackend(
    async () => buildMiniRequest('/api/miniprogram/equipment/scan', { scanCode }, 'POST'),
    () => runLegacyMock(legacyService.getEquipmentRequestByCode, [scanCode])
  )
}

registerEquipmentMaintenance = async function (equipmentId, payload) {
  return withMiniBackend(
    async () => buildMiniRequest(`/api/miniprogram/admin/equipment/${equipmentId}/maintenance`, payload, 'POST'),
    () => runLegacyMock(legacyService.registerEquipmentMaintenance, [equipmentId, payload])
  )
}

registerEquipmentScrap = async function (equipmentId, payload) {
  return withMiniBackend(
    async () => buildMiniRequest(`/api/miniprogram/admin/equipment/${equipmentId}/scrap`, payload, 'POST'),
    () => runLegacyMock(legacyService.registerEquipmentScrap, [equipmentId, payload])
  )
}

getDashboardData = async function () {
  return withMiniBackend(
    async () => decorateDashboardData(await buildMiniRequest('/api/miniprogram/admin/dashboard')),
    () => runLegacyMock(legacyService.getDashboardData, [])
  )
}

getUsers = async function () {
  return withMiniBackend(
    async () => {
      const currentUser = getCurrentUser() || {}
      const list = await buildMiniRequest('/api/miniprogram/admin/users')
      return normalizeUserRecords(list, currentUser.id)
    },
    () => runLegacyMock(legacyService.getUsers, [])
  )
}

getBlacklistedUsers = async function (keyword = '') {
  return withMiniBackend(
    async () => {
      const currentUser = getCurrentUser() || {}
      const list = await buildMiniRequest('/api/miniprogram/admin/users/blacklist', keyword ? { keyword } : {})
      return normalizeUserRecords(list, currentUser.id).filter((item) => item.blacklisted)
    },
    () => runLegacyMock(legacyService.getBlacklistedUsers, [keyword])
  )
}

addToBlacklist = async function (userId, reason) {
  return withMiniBackend(
    async () => buildMiniRequest(`/api/miniprogram/admin/users/${userId}/blacklist`, { blacklisted: true, reason }, 'PUT'),
    () => runLegacyMock(legacyService.addToBlacklist, [userId, reason])
  )
}

removeFromBlacklist = async function (userId) {
  return withMiniBackend(
    async () => buildMiniRequest(`/api/miniprogram/admin/users/${userId}/blacklist`, { blacklisted: false }, 'PUT'),
    () => runLegacyMock(legacyService.removeFromBlacklist, [userId])
  )
}

reviewUser = async function (userId, approved, reviewType = 'account') {
  return withMiniBackend(
    async () => buildMiniRequest(`/api/miniprogram/admin/users/${userId}/review`, { approved, reviewType }, 'PUT'),
    () => runLegacyMock(legacyService.reviewUser, [userId, approved, reviewType])
  )
}

assignUserRole = async function (userId, role) {
  return withMiniBackend(
    async () => buildMiniRequest(`/api/miniprogram/admin/users/${userId}/role`, { role }, 'PUT'),
    () => runLegacyMock(legacyService.assignUserRole, [userId, role])
  )
}

toggleUserBlacklist = async function (userId, blacklisted, reason = '') {
  return withMiniBackend(
    async () => buildMiniRequest(`/api/miniprogram/admin/users/${userId}/blacklist`, { blacklisted, reason }, 'PUT'),
    () => runLegacyMock(legacyService.toggleUserBlacklist, [userId, blacklisted, reason])
  )
}

saveLab = async function (payload) {
  return withMiniBackend(
    async () => buildMiniRequest('/api/miniprogram/admin/labs', payload, 'POST'),
    () => runLegacyMock(legacyService.saveLab, [payload])
  )
}

saveEquipment = async function (payload) {
  return withMiniBackend(
    async () => buildMiniRequest('/api/miniprogram/admin/equipment', payload, 'POST'),
    () => runLegacyMock(legacyService.saveEquipment, [payload])
  )
}

saveConsumable = async function (payload) {
  return withMiniBackend(
    async () => buildMiniRequest('/api/miniprogram/admin/consumables', payload, 'POST'),
    () => runLegacyMock(legacyService.saveConsumable, [payload])
  )
}

getMineData = async function () {
  return withMiniBackend(
    async () => {
      const data = await buildMiniRequest('/api/miniprogram/mine')
      refreshSessionUser(data.user)
      return data
    },
    () => runLegacyMock(legacyService.getMineData, [])
  )
}

getSystemConfig = async function () {
  return withMiniBackend(
    async () => buildMiniRequest('/api/miniprogram/admin/system-config'),
    () => runLegacyMock(legacyService.getSystemConfig, [])
  )
}

saveSystemConfig = async function (payload) {
  return withMiniBackend(
    async () => buildMiniRequest('/api/miniprogram/admin/system-config', payload, 'PUT'),
    () => runLegacyMock(legacyService.saveSystemConfig, [payload])
  )
}

Object.assign(module.exports, {
  login,
  loginByWechat,
  createRegisterDraft,
  getRegisterDraft,
  saveRegisterDraft,
  clearRegisterDraft,
  getWechatLoginDraft,
  saveWechatLoginDraft,
  clearWechatLoginDraft,
  submitIdentityAuth,
  getHomeData,
  getLabs,
  getLabDetail,
  getReservations,
  createReservation,
  cancelReservation,
  getReservationDetail,
  checkInReservation,
  checkOutReservation,
  getEquipment,
  getEquipmentById,
  getEquipmentRequestByCode,
  createEquipmentRequest,
  getEquipmentRequests,
  borrowEquipmentByScan,
  returnEquipmentByScan,
  registerEquipmentMaintenance,
  registerEquipmentScrap,
  getConsumables,
  createConsumableRequest,
  getConsumableRequests,
  getCourses,
  getCourseCheckins,
  getCourseAttendance,
  manageCourseAttendance,
  getCourseGradebook,
  getReports,
  getReportByCourse,
  submitCourseCheckIn,
  submitCourseCheckOut,
  submitReport,
  createCourse,
  createCourseCatalog,
  createCourseSchedule,
  createCourseScheduleRequest,
  getCourseCatalogs,
  getScheduleAvailableLabs,
  getAvailableTeachers,
  saveCourseScores,
  getMessages,
  markMessageRead,
  getApprovalData,
  handleApproval,
  getDashboardData,
  getUsers,
  getBlacklistedUsers,
  addToBlacklist,
  removeFromBlacklist,
  reviewUser,
  assignUserRole,
  toggleUserBlacklist,
  saveLab,
  saveEquipment,
  saveConsumable,
  getMineData,
  getSystemConfig,
  saveSystemConfig
})
