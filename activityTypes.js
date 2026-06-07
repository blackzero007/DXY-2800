const ACTIVITY_TYPES = {
  dinner: {
    type: 'dinner',
    name: '聚餐',
    icon: '🍽️',
    description: '朋友聚餐、同事聚餐等餐饮类AA活动',
    themeColor: '#667eea',
    gradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    categories: ['餐饮', '酒水', '甜品', '服务费', '其他'],
    categoryIcons: {
      '餐饮': '🍽️',
      '酒水': '🍺',
      '甜品': '🍰',
      '服务费': '💁',
      '其他': '📦'
    },
    categoryColors: {
      '餐饮': '#FF6B6B',
      '酒水': '#4ECDC4',
      '甜品': '#FFE66D',
      '服务费': '#95E1D3',
      '其他': '#A8D8EA'
    },
    fields: [],
    settlementType: 'average',
    expenseLabel: '支出记录',
    totalLabel: '总计',
    perPersonLabel: '人均'
  },

  team_building: {
    type: 'team_building',
    name: '团建',
    icon: '🎯',
    description: '公司团建、部门活动等团队活动',
    themeColor: '#f093fb',
    gradient: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
    categories: ['餐饮', '交通', '住宿', '门票', '游戏道具', '其他'],
    categoryIcons: {
      '餐饮': '🍽️',
      '交通': '🚗',
      '住宿': '🏨',
      '门票': '🎫',
      '游戏道具': '🎮',
      '其他': '📦'
    },
    categoryColors: {
      '餐饮': '#FF6B6B',
      '交通': '#4ECDC4',
      '住宿': '#45B7D1',
      '门票': '#96CEB4',
      '游戏道具': '#FFEAA7',
      '其他': '#DDA0DD'
    },
    fields: [
      { name: 'department', label: '部门/团队', type: 'text', placeholder: '例如：技术部', required: false }
    ],
    settlementType: 'average',
    expenseLabel: '活动支出',
    totalLabel: '活动总费用',
    perPersonLabel: '人均费用'
  },

  trip: {
    type: 'trip',
    name: '旅行',
    icon: '✈️',
    description: '支持按天分组结算的旅行AA活动',
    themeColor: '#11998e',
    gradient: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)',
    categories: ['交通', '住宿', '餐饮', '门票', '购物', '其他'],
    categoryIcons: {
      '交通': '🚗',
      '住宿': '🏨',
      '餐饮': '🍽️',
      '门票': '🎫',
      '购物': '🛍️',
      '其他': '📦'
    },
    categoryColors: {
      '交通': '#FF6B6B',
      '住宿': '#4ECDC4',
      '餐饮': '#FFE66D',
      '门票': '#95E1D3',
      '购物': '#DDA0DD',
      '其他': '#A8D8EA'
    },
    fields: [
      { name: 'destination', label: '目的地', type: 'text', placeholder: '例如：三亚', required: false },
      { name: 'startDate', label: '开始日期', type: 'date', required: false },
      { name: 'endDate', label: '结束日期', type: 'date', required: false }
    ],
    settlementType: 'daily_groups',
    supportsDays: true,
    expenseLabel: '旅行支出',
    totalLabel: '旅行总费用',
    perPersonLabel: '人均费用'
  },

  roommate: {
    type: 'roommate',
    name: '合租分摊',
    icon: '🏠',
    description: '房租、水电、网费等合租费用分摊',
    themeColor: '#fa709a',
    gradient: 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
    categories: ['房租', '水电', '网费', '燃气', '物业费', '日用品', '其他'],
    categoryIcons: {
      '房租': '🏠',
      '水电': '💡',
      '网费': '📶',
      '燃气': '🔥',
      '物业费': '🧹',
      '日用品': '🧴',
      '其他': '📦'
    },
    categoryColors: {
      '房租': '#FF6B6B',
      '水电': '#4ECDC4',
      '网费': '#45B7D1',
      '燃气': '#FFE66D',
      '物业费': '#95E1D3',
      '日用品': '#DDA0DD',
      '其他': '#A8D8EA'
    },
    fields: [
      { name: 'billingMonth', label: '账单月份', type: 'month', placeholder: '例如：2024-01', required: false },
      { name: 'address', label: '房屋地址', type: 'text', placeholder: '例如：XX小区3号楼', required: false }
    ],
    settlementType: 'average',
    expenseLabel: '账单记录',
    totalLabel: '总费用',
    perPersonLabel: '人均分摊'
  },

  gift: {
    type: 'gift',
    name: '礼物拼单',
    icon: '🎁',
    description: '拼单买礼物、团购等按比例分摊活动',
    themeColor: '#fa709a',
    gradient: 'linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)',
    categories: ['礼物', '运费', '包装费', '其他'],
    categoryIcons: {
      '礼物': '🎁',
      '运费': '📦',
      '包装费': '🎀',
      '其他': '📋'
    },
    categoryColors: {
      '礼物': '#FF6B9D',
      '运费': '#4ECDC4',
      '包装费': '#FFE66D',
      '其他': '#A8D8EA'
    },
    fields: [
      { name: 'giftFor', label: '送给谁', type: 'text', placeholder: '例如：小明生日', required: false }
    ],
    settlementType: 'custom_ratio',
    supportsCustomRatio: true,
    expenseLabel: '礼物清单',
    totalLabel: '总金额',
    perPersonLabel: '人均'
  }
};

function getActivityType(type) {
  return ACTIVITY_TYPES[type] || ACTIVITY_TYPES.dinner;
}

function getAllActivityTypes() {
  return Object.values(ACTIVITY_TYPES);
}

function getCategories(type) {
  const activityType = getActivityType(type);
  return activityType.categories;
}

function getCategoryIcons(type) {
  const activityType = getActivityType(type);
  return activityType.categoryIcons;
}

function getCategoryColors(type) {
  const activityType = getActivityType(type);
  return activityType.categoryColors;
}

module.exports = {
  ACTIVITY_TYPES,
  getActivityType,
  getAllActivityTypes,
  getCategories,
  getCategoryIcons,
  getCategoryColors
};
