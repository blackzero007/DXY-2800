const fs = require('fs');
const path = require('path');
const { getActivityType, getCategories } = require('./activityTypes');

const DATA_DIR = path.join(__dirname, 'data');
const ACTIVITIES_FILE = path.join(DATA_DIR, 'activities.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readActivities() {
  ensureDataDir();
  if (!fs.existsSync(ACTIVITIES_FILE)) {
    return {};
  }
  try {
    const content = fs.readFileSync(ACTIVITIES_FILE, 'utf-8');
    return JSON.parse(content);
  } catch (err) {
    return {};
  }
}

function writeActivities(activities) {
  ensureDataDir();
  fs.writeFileSync(ACTIVITIES_FILE, JSON.stringify(activities, null, 2), 'utf-8');
}

function migrateOldData() {
  const oldFile = path.join(DATA_DIR, 'dinners.json');
  if (!fs.existsSync(oldFile)) return;

  try {
    const content = fs.readFileSync(oldFile, 'utf-8');
    const oldDinners = JSON.parse(content);
    const activities = readActivities();

    for (const [code, dinner] of Object.entries(oldDinners)) {
      if (!activities[code]) {
        activities[code] = {
          ...dinner,
          type: 'dinner',
          extraFields: {}
        };
      }
    }

    writeActivities(activities);
    console.log('已迁移旧数据到新格式');
  } catch (err) {
    console.error('迁移旧数据失败:', err);
  }
}

migrateOldData();

function generateInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

function createActivity(type, name, creatorName, extraFields = {}) {
  const activityType = getActivityType(type);
  const activities = readActivities();
  let inviteCode;
  do {
    inviteCode = generateInviteCode();
  } while (activities[inviteCode]);

  const activity = {
    inviteCode,
    type: type || 'dinner',
    name,
    createdAt: new Date().toISOString(),
    members: [
      {
        id: 'member_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
        name: creatorName,
        isCreator: true,
        joinedAt: new Date().toISOString(),
        ratio: activityType.supportsCustomRatio ? 1 : undefined
      }
    ],
    expenses: [],
    extraFields: extraFields || {},
    days: activityType.supportsDays ? [] : undefined,
    transferConfirmations: {}
  };

  if (activityType.supportsDays) {
    activity.days = [];
  }

  activities[inviteCode] = activity;
  writeActivities(activities);
  return activity;
}

function getActivity(inviteCode) {
  const activities = readActivities();
  const activity = activities[inviteCode];
  if (!activity) return null;

  const activityType = getActivityType(activity.type);
  const categories = activityType.categories;

  if (activity.expenses) {
    activity.expenses.forEach(e => {
      if (!e.category || !categories.includes(e.category)) {
        e.category = categories[categories.length - 1] || '其他';
      }
    });
  }

  if (!activity.transferConfirmations) {
    activity.transferConfirmations = {};
  }

  if (!activity.extraFields) {
    activity.extraFields = {};
  }

  if (activityType.supportsDays && !activity.days) {
    activity.days = [];
  }

  return activity;
}

function joinActivity(inviteCode, memberName) {
  const activities = readActivities();
  const activity = activities[inviteCode];
  if (!activity) {
    return null;
  }

  const existingMember = activity.members.find(m => m.name === memberName);
  if (existingMember) {
    return { activity, member: existingMember, isNew: false };
  }

  const activityType = getActivityType(activity.type);

  const member = {
    id: 'member_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
    name: memberName,
    isCreator: false,
    joinedAt: new Date().toISOString(),
    ratio: activityType.supportsCustomRatio ? 1 : undefined
  };

  activity.members.push(member);
  writeActivities(activities);
  return { activity, member, isNew: true };
}

function addExpense(inviteCode, memberId, description, amount, category, dayId = null) {
  const activities = readActivities();
  const activity = activities[inviteCode];
  if (!activity) {
    return null;
  }

  const member = activity.members.find(m => m.id === memberId);
  if (!member) {
    return null;
  }

  const activityType = getActivityType(activity.type);
  const categories = activityType.categories;
  const validCategory = categories.includes(category) ? category : (categories[categories.length - 1] || '其他');

  const expense = {
    id: 'expense_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
    memberId,
    memberName: member.name,
    description,
    amount: parseFloat(amount),
    category: validCategory,
    dayId: dayId || null,
    createdAt: new Date().toISOString()
  };

  activity.expenses.push(expense);
  writeActivities(activities);
  return expense;
}

function deleteExpense(inviteCode, expenseId) {
  const activities = readActivities();
  const activity = activities[inviteCode];
  if (!activity) {
    return false;
  }

  const initialLength = activity.expenses.length;
  activity.expenses = activity.expenses.filter(e => e.id !== expenseId);

  if (activity.expenses.length === initialLength) {
    return false;
  }

  writeActivities(activities);
  return true;
}

function confirmTransfer(inviteCode, transferKey, memberId, memberName) {
  const activities = readActivities();
  const activity = activities[inviteCode];
  if (!activity) {
    return null;
  }

  if (!activity.transferConfirmations) {
    activity.transferConfirmations = {};
  }

  activity.transferConfirmations[transferKey] = {
    confirmed: true,
    confirmedBy: {
      memberId,
      memberName
    },
    confirmedAt: new Date().toISOString()
  };

  writeActivities(activities);
  return activity.transferConfirmations[transferKey];
}

function unconfirmTransfer(inviteCode, transferKey) {
  const activities = readActivities();
  const activity = activities[inviteCode];
  if (!activity || !activity.transferConfirmations) {
    return false;
  }

  if (!activity.transferConfirmations[transferKey]) {
    return false;
  }

  delete activity.transferConfirmations[transferKey];
  writeActivities(activities);
  return true;
}

function addDay(inviteCode, dayName, dayDate) {
  const activities = readActivities();
  const activity = activities[inviteCode];
  if (!activity) {
    return null;
  }

  const activityType = getActivityType(activity.type);
  if (!activityType.supportsDays) {
    return null;
  }

  if (!activity.days) {
    activity.days = [];
  }

  const day = {
    id: 'day_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
    name: dayName,
    date: dayDate || null,
    createdAt: new Date().toISOString()
  };

  activity.days.push(day);
  writeActivities(activities);
  return day;
}

function deleteDay(inviteCode, dayId) {
  const activities = readActivities();
  const activity = activities[inviteCode];
  if (!activity || !activity.days) {
    return false;
  }

  const initialLength = activity.days.length;
  activity.days = activity.days.filter(d => d.id !== dayId);

  activity.expenses.forEach(e => {
    if (e.dayId === dayId) {
      e.dayId = null;
    }
  });

  if (activity.days.length === initialLength) {
    return false;
  }

  writeActivities(activities);
  return true;
}

function updateMemberRatio(inviteCode, memberId, ratio) {
  const activities = readActivities();
  const activity = activities[inviteCode];
  if (!activity) {
    return null;
  }

  const activityType = getActivityType(activity.type);
  if (!activityType.supportsCustomRatio) {
    return null;
  }

  const member = activity.members.find(m => m.id === memberId);
  if (!member) {
    return null;
  }

  member.ratio = parseFloat(ratio) || 1;
  writeActivities(activities);
  return member;
}

module.exports = {
  createActivity,
  getActivity,
  joinActivity,
  addExpense,
  deleteExpense,
  confirmTransfer,
  unconfirmTransfer,
  addDay,
  deleteDay,
  updateMemberRatio,
  createDinner: (name, creatorName) => createActivity('dinner', name, creatorName),
  getDinner: getActivity,
  joinDinner: joinActivity
};
