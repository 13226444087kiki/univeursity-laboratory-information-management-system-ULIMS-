const { getHomeData, getReservations, getEquipmentRequests, getConsumableRequests, getConsumables, getUsers } = require('../../utils/service')
const { ensurePageAccess, getRoleLabel } = require('../../utils/auth')

Page({
  data: {
    user: null,
    banners: [],
    todayCourses: [],
    todayReservations: [],
    quickLabs: [],
    unreadCount: 0,
    reservationCount: 0,
    quickActions: [],
    overviewCards: [],
    roleReminders: [],
    todayFeeds: []
  },

  onShow() {
    const user = ensurePageAccess()
    if (!user) {
      return
    }
    this.loadData()
  },

  async loadData() {
    const currentUser = ensurePageAccess()
    if (!currentUser) {
      return
    }
    const isAdminLike = ['admin', 'superAdmin'].includes(currentUser.role)
    let quickActions = [
      { title: '预约实验室', desc: '快速发起预约申请', path: '/pages/lab/index' },
      { title: '借设备', desc: '查看设备状态并提交申请', path: '/pages/equipment/index' },
      { title: '申请耗材', desc: '库存可视化，领用留痕', path: '/pages/consumable/index' },
      { title: '我的课程', desc: '查看课程、签到与报告', path: '/pages/course/index' }
    ]

    if (currentUser.role === 'teacher') {
      quickActions = [
        { title: '课程发布', desc: '快速新增实验课程安排', path: '/pages/course/publish/index' },
        { title: '审批中心', desc: '处理设备与耗材申请', path: '/pages/admin/approval/index' },
        { title: '成绩录入', desc: '进入课程中心录入实验成绩', path: '/pages/course/index' },
        { title: '签到管理', desc: '查看学生签到签退状态', path: '/pages/course/index' },
        { title: '管理中心', desc: '进入教师工作台处理待办', path: '/pages/admin/center/index' }
      ]
    }

    if (isAdminLike) {
      quickActions = [
        { title: '管理中心', desc: '进入后台统一维护系统业务', path: '/pages/admin/center/index' },
        { title: '课程管理', desc: '创建课程、排课和教学进度管理', path: '/pages/admin/course-manage/index' },
        { title: '数据统计', desc: '查看预约、设备与库存总览', path: '/pages/admin/dashboard/index' },
        { title: '用户管理', desc: '查看角色分布与账号信息', path: '/pages/admin/users/index' },
        { title: '实验室管理', desc: '维护实验室状态与容量', path: '/pages/admin/lab-manage/index' },
        { title: '设备管理', desc: '维护设备资产与可借状态', path: '/pages/admin/equipment-manage/index' },
        { title: '耗材库存', desc: '维护库存与预警阈值', path: '/pages/admin/consumable-manage/index' }
      ]
    }

    const [data, reservations, equipmentRequests, teacherConsumableRequests, consumables, users] = await Promise.all([
      getHomeData(),
      getReservations({ status: 'all', scope: currentUser.role === 'student' ? '' : 'all' }),
      getEquipmentRequests({ status: 'all', scope: currentUser.role === 'student' ? '' : 'all' }),
      currentUser.role === 'teacher'
        ? getConsumableRequests({ status: 'all', scope: 'all' })
        : Promise.resolve([]),
      isAdminLike ? getConsumables() : Promise.resolve([]),
      isAdminLike ? getUsers() : Promise.resolve([])
    ])

    const overviewCards = [
      { label: '今日课程数', value: data.todayCourses.length, intro: '实验课程安排' },
      { label: '今日预约数', value: data.todayReservations.length, intro: '已生效预约' },
      { label: '个人待办数', value: data.unreadCount, intro: '待处理消息' }
    ]

    const todayFeeds = [
      ...data.todayReservations.map((item) => ({
        id: `reservation-${item.id}`,
        title: item.labName,
        desc: `${item.date} ${item.timeSlot} · ${item.projectName}`,
        tag: item.statusText
      })),
      ...data.todayCourses.map((item) => ({
        id: `course-${item.id}`,
        title: item.name,
        desc: `${item.timeSlot} · ${item.labName}`,
        tag: '课程提醒'
      }))
    ].slice(0, 6)

    let roleReminders = [
      {
        title: '待签到提醒',
        value: data.todayReservations.filter((item) => item.canCheckIn).length,
        desc: '审批通过且今日可签到的预约'
      }
    ]

    if (currentUser.role === 'teacher') {
      roleReminders = [
        {
          title: '设备待审批',
          value: equipmentRequests.filter((item) => item.status === 'pending').length,
          desc: '设备借用申请待处理'
        },
        {
          title: '耗材待审批',
          value: teacherConsumableRequests.filter((item) => item.status === 'pending').length,
          desc: '耗材申请待处理'
        },
        {
          title: '今日课程',
          value: data.todayCourses.length,
          desc: '按时完成签到与授课'
        }
      ]
    }

    if (isAdminLike) {
      roleReminders = [
        {
          title: '库存预警',
          value: consumables.filter((item) => Number(item.stock) <= Number(item.warningValue)).length,
          desc: '低于阈值的耗材种类'
        },
        {
          title: '系统待办',
          value: reservations.filter((item) => item.status === 'pending').length + equipmentRequests.filter((item) => item.status === 'pending').length,
          desc: '审批与异常提醒总数'
        },
        {
          title: '待审用户',
          value: users.filter((item) => item.auditStatus === 'pending').length,
          desc: '待完成身份审核'
        }
      ]
    }

    this.setData({
      ...data,
      quickActions,
      overviewCards,
      roleReminders,
      todayFeeds,
      roleLabel: getRoleLabel(currentUser.role)
    })
  },

  goTo(event) {
    const { path } = event.currentTarget.dataset
    if (['/pages/home/index', '/pages/lab/index', '/pages/course/index', '/pages/message/index', '/pages/mine/index'].includes(path)) {
      wx.switchTab({ url: path })
      return
    }
    wx.navigateTo({ url: path })
  },

  openLab(event) {
    const { id } = event.currentTarget.dataset
    wx.navigateTo({ url: `/pages/lab/detail/index?id=${id}` })
  }
})
