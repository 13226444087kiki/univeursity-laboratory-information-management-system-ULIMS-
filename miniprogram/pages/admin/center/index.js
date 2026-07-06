const { ensurePageAccess, getRoleLabel } = require('../../../utils/auth')
const { getUsers, getDashboardData, getEquipmentRequests, getConsumableRequests, getCourses } = require('../../../utils/service')

function buildEntryList(role) {
  const common = [
    {
      title: '审批中心',
      desc: role === 'teacher' ? '处理设备与耗材申请' : '处理预约、设备、耗材与排课申请',
      path: '/pages/admin/approval/index',
      roles: ['teacher', 'admin', 'superAdmin']
    }
  ]

  const adminOnly = [
    {
      title: '数据统计',
      desc: '查看预约量、设备使用率与库存预警',
      path: '/pages/admin/dashboard/index',
      roles: ['admin', 'superAdmin']
    },
    {
      title: '用户管理',
      desc: '审核资质、分配角色与禁用账号',
      path: '/pages/admin/users/index',
      roles: ['admin', 'superAdmin']
    },
    {
      title: '黑名单管理',
      desc: '查看违规账号与解除限制',
      path: '/pages/admin/blacklist/index',
      roles: ['admin', 'superAdmin']
    },
    {
      title: '实验室管理',
      desc: '维护实验室资料、状态与开放时间',
      path: '/pages/admin/lab-manage/index',
      roles: ['admin', 'superAdmin']
    },
    {
      title: '设备管理',
      desc: '维护资产、登记维修与报废',
      path: '/pages/admin/equipment-manage/index',
      roles: ['admin', 'superAdmin']
    },
    {
      title: '耗材管理',
      desc: '维护库存、入出库与盘点',
      path: '/pages/admin/consumable-manage/index',
      roles: ['admin', 'superAdmin']
    },
    {
      title: '课程管理',
      desc: '总览课程、签到统计与成绩管理',
      path: '/pages/admin/course-manage/index',
      roles: ['admin', 'superAdmin']
    },
    {
      title: '系统配置',
      desc: '配置业务规则、权限模型与安全参数',
      path: '/pages/admin/system-config/index',
      roles: ['admin', 'superAdmin']
    }
  ]

  return [...common, ...adminOnly].filter((item) => item.roles.includes(role))
}

Page({
  data: {
    user: null,
    roleLabel: '',
    summary: [],
    entries: []
  },

  async onShow() {
    const user = ensurePageAccess({ route: '/pages/admin/center/index' })
    if (!user) {
      return
    }
    this.setData({
      user,
      roleLabel: getRoleLabel(user.role),
      entries: buildEntryList(user.role)
    })
    await this.loadData(user)
  },

  async loadData(user) {
    try {
      if (user.role === 'teacher') {
        const [equipmentRequests, consumableRequests, courses] = await Promise.all([
          getEquipmentRequests({ status: 'pending', scope: 'all' }),
          getConsumableRequests({ status: 'pending', scope: 'all' }),
          getCourses()
        ])
        this.setData({
          summary: [
            { label: '设备审批', value: equipmentRequests.length, intro: '设备借用审批' },
            { label: '耗材审批', value: consumableRequests.length, intro: '耗材申请审批' },
            { label: '排课审核中', value: courses.filter((item) => item.status === 'pending').length, intro: '我的排课申请' }
          ]
        })
        return
      }

      const [dashboard, users] = await Promise.all([
        getDashboardData(),
        getUsers()
      ])
      this.setData({
        summary: [
          ...(dashboard.cards || []).slice(0, 3),
          { label: '待审用户', value: users.filter((item) => item.auditStatus === 'pending').length, intro: '身份认证待审核' }
        ]
      })
    } catch (error) {
      wx.showToast({ title: error.message || '加载管理中心失败', icon: 'none' })
    }
  },

  openPage(event) {
    const { path } = event.currentTarget.dataset
    wx.navigateTo({ url: path })
  }
})
