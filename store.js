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
    archived: false,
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
    transferConfirmations: {},
    reminderSettings: {
      enabled: false,
      remindTime: '20:00',
      remindExpense: true,
      remindPayment: true,
      lastRemindedAt: null
    }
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
      if (!e.notes) {
        e.notes = {
          invoiceNo: '',
          location: '',
          remark: ''
        };
      }
      if (!e.updatedAt) {
        e.updatedAt = e.createdAt;
      }
      if (!e.editHistory) {
        e.editHistory = [
          {
            action: 'create',
            memberId: e.memberId,
            memberName: e.memberName,
            timestamp: e.createdAt,
            changes: {
              description: e.description,
              amount: e.amount,
              category: e.category
            }
          }
        ];
      }
      if (!e.participantIds || !Array.isArray(e.participantIds) || e.participantIds.length === 0) {
        e.participantIds = activity.members.map(m => m.id);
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

  if (activity.archived === undefined) {
    activity.archived = false;
  }

  if (!activity.reminderSettings) {
    activity.reminderSettings = {
      enabled: false,
      remindTime: '20:00',
      remindExpense: true,
      remindPayment: true,
      lastRemindedAt: null
    };
  }

  return activity;
}

function getUserActivities(memberId) {
  const activities = readActivities();
  const userActivities = [];

  for (const [code, activity] of Object.entries(activities)) {
    const isMember = activity.members && activity.members.some(m => m.id === memberId);
    if (isMember) {
      const activityType = getActivityType(activity.type);
      const totalAmount = activity.expenses
        ? activity.expenses.reduce((sum, e) => sum + e.amount, 0)
        : 0;
      const userPaid = activity.expenses
        ? activity.expenses.filter(e => e.memberId === memberId).reduce((sum, e) => sum + e.amount, 0)
        : 0;

      userActivities.push({
        inviteCode: activity.inviteCode,
        type: activity.type,
        typeName: activityType.name,
        typeIcon: activityType.icon,
        themeColor: activityType.themeColor,
        gradient: activityType.gradient,
        name: activity.name,
        createdAt: activity.createdAt,
        archived: activity.archived || false,
        memberCount: activity.members ? activity.members.length : 0,
        expenseCount: activity.expenses ? activity.expenses.length : 0,
        totalAmount: totalAmount,
        userPaid: userPaid,
        extraFields: activity.extraFields || {}
      });
    }
  }

  return userActivities.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function archiveActivity(inviteCode) {
  const activities = readActivities();
  const activity = activities[inviteCode.toUpperCase()];
  if (!activity) return false;

  activity.archived = true;
  activity.archivedAt = new Date().toISOString();
  writeActivities(activities);
  return true;
}

function unarchiveActivity(inviteCode) {
  const activities = readActivities();
  const activity = activities[inviteCode.toUpperCase()];
  if (!activity) return false;

  activity.archived = false;
  delete activity.archivedAt;
  writeActivities(activities);
  return true;
}

function batchArchiveActivities(inviteCodes) {
  const activities = readActivities();
  let count = 0;

  inviteCodes.forEach(code => {
    const activity = activities[code.toUpperCase()];
    if (activity) {
      activity.archived = true;
      activity.archivedAt = new Date().toISOString();
      count++;
    }
  });

  if (count > 0) {
    writeActivities(activities);
  }
  return count;
}

function batchDeleteActivities(inviteCodes) {
  const activities = readActivities();
  let count = 0;

  inviteCodes.forEach(code => {
    if (activities[code.toUpperCase()]) {
      delete activities[code.toUpperCase()];
      count++;
    }
  });

  if (count > 0) {
    writeActivities(activities);
  }
  return count;
}

function getBatchActivities(inviteCodes) {
  const activities = readActivities();
  const result = [];

  inviteCodes.forEach(code => {
    const activity = activities[code.toUpperCase()];
    if (activity) {
      const activityType = getActivityType(activity.type);
      const totalAmount = activity.expenses
        ? activity.expenses.reduce((sum, e) => sum + e.amount, 0)
        : 0;

      result.push({
        inviteCode: activity.inviteCode,
        type: activity.type,
        typeName: activityType.name,
        typeIcon: activityType.icon,
        themeColor: activityType.themeColor,
        gradient: activityType.gradient,
        name: activity.name,
        createdAt: activity.createdAt,
        archived: activity.archived || false,
        memberCount: activity.members ? activity.members.length : 0,
        expenseCount: activity.expenses ? activity.expenses.length : 0,
        totalAmount: totalAmount,
        extraFields: activity.extraFields || {}
      });
    }
  });

  return result.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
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
  
  pushUndoRecord(inviteCode, {
    type: 'add_member',
    data: { member: JSON.parse(JSON.stringify(member)) }
  });
  
  return { activity, member, isNew: true };
}

function addExpense(inviteCode, memberId, description, amount, category, dayId = null, notes = {}, participantIds = null) {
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

  let validParticipantIds = participantIds;
  if (!validParticipantIds || !Array.isArray(validParticipantIds) || validParticipantIds.length === 0) {
    validParticipantIds = activity.members.map(m => m.id);
  } else {
    validParticipantIds = validParticipantIds.filter(pid => 
      activity.members.some(m => m.id === pid)
    );
    if (validParticipantIds.length === 0) {
      validParticipantIds = activity.members.map(m => m.id);
    }
  }

  const expense = {
    id: 'expense_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
    memberId,
    memberName: member.name,
    description,
    amount: parseFloat(amount),
    category: validCategory,
    dayId: dayId || null,
    participantIds: validParticipantIds,
    notes: {
      invoiceNo: notes.invoiceNo || '',
      location: notes.location || '',
      remark: notes.remark || ''
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    editHistory: [
      {
        action: 'create',
        memberId,
        memberName: member.name,
        timestamp: new Date().toISOString(),
        changes: {
          description,
          amount: parseFloat(amount),
          category: validCategory,
          participantIds: validParticipantIds
        }
      }
    ]
  };

  activity.expenses.push(expense);
  writeActivities(activities);
  
  pushUndoRecord(inviteCode, {
    type: 'add_expense',
    data: { expense: JSON.parse(JSON.stringify(expense)) }
  });
  
  return expense;
}

function deleteExpense(inviteCode, expenseId) {
  const activities = readActivities();
  const activity = activities[inviteCode];
  if (!activity) {
    return false;
  }

  const expenseToDelete = activity.expenses.find(e => e.id === expenseId);
  if (!expenseToDelete) {
    return false;
  }

  const initialLength = activity.expenses.length;
  activity.expenses = activity.expenses.filter(e => e.id !== expenseId);

  if (activity.expenses.length === initialLength) {
    return false;
  }

  writeActivities(activities);
  
  pushUndoRecord(inviteCode, {
    type: 'delete_expense',
    data: { expense: JSON.parse(JSON.stringify(expenseToDelete)) }
  });
  
  return true;
}

function updateExpense(inviteCode, expenseId, updates, editorMemberId) {
  const activities = readActivities();
  const activity = activities[inviteCode];
  if (!activity) {
    return null;
  }

  const expense = activity.expenses.find(e => e.id === expenseId);
  if (!expense) {
    return null;
  }

  const editor = activity.members.find(m => m.id === editorMemberId);
  if (!editor) {
    return null;
  }

  const activityType = getActivityType(activity.type);
  const categories = activityType.categories;

  const changes = {};
  const oldValues = {};

  if (updates.description !== undefined && updates.description !== expense.description) {
    oldValues.description = expense.description;
    changes.description = updates.description.trim();
    expense.description = updates.description.trim();
  }

  if (updates.amount !== undefined && parseFloat(updates.amount) !== expense.amount) {
    const newAmount = parseFloat(updates.amount);
    if (!isNaN(newAmount) && newAmount > 0) {
      oldValues.amount = expense.amount;
      changes.amount = newAmount;
      expense.amount = newAmount;
    }
  }

  if (updates.category !== undefined && updates.category !== expense.category) {
    const validCategory = categories.includes(updates.category) 
      ? updates.category 
      : (categories[categories.length - 1] || '其他');
    if (validCategory !== expense.category) {
      oldValues.category = expense.category;
      changes.category = validCategory;
      expense.category = validCategory;
    }
  }

  if (updates.dayId !== undefined && updates.dayId !== expense.dayId) {
    oldValues.dayId = expense.dayId;
    changes.dayId = updates.dayId || null;
    expense.dayId = updates.dayId || null;
  }

  if (updates.notes !== undefined) {
    const oldNotes = expense.notes || { invoiceNo: '', location: '', remark: '' };
    const newNotes = {
      invoiceNo: updates.notes.invoiceNo !== undefined ? updates.notes.invoiceNo : oldNotes.invoiceNo,
      location: updates.notes.location !== undefined ? updates.notes.location : oldNotes.location,
      remark: updates.notes.remark !== undefined ? updates.notes.remark : oldNotes.remark
    };
    
    const notesChanged = 
      oldNotes.invoiceNo !== newNotes.invoiceNo ||
      oldNotes.location !== newNotes.location ||
      oldNotes.remark !== newNotes.remark;
    
    if (notesChanged) {
      oldValues.notes = { ...oldNotes };
      changes.notes = { ...newNotes };
      expense.notes = newNotes;
    }
  }

  if (updates.participantIds !== undefined) {
    const oldParticipantIds = expense.participantIds || activity.members.map(m => m.id);
    let newParticipantIds = updates.participantIds;
    
    if (!newParticipantIds || !Array.isArray(newParticipantIds) || newParticipantIds.length === 0) {
      newParticipantIds = activity.members.map(m => m.id);
    } else {
      newParticipantIds = newParticipantIds.filter(pid => 
        activity.members.some(m => m.id === pid)
      );
      if (newParticipantIds.length === 0) {
        newParticipantIds = activity.members.map(m => m.id);
      }
    }
    
    const participantsChanged = 
      oldParticipantIds.length !== newParticipantIds.length ||
      oldParticipantIds.some(id => !newParticipantIds.includes(id)) ||
      newParticipantIds.some(id => !oldParticipantIds.includes(id));
    
    if (participantsChanged) {
      oldValues.participantIds = [...oldParticipantIds];
      changes.participantIds = [...newParticipantIds];
      expense.participantIds = newParticipantIds;
    }
  }

  if (Object.keys(changes).length === 0) {
    return expense;
  }

  const oldUpdatedAt = expense.updatedAt;

  if (!expense.editHistory) {
    expense.editHistory = [];
  }
  
  expense.editHistory.push({
    action: 'update',
    memberId: editorMemberId,
    memberName: editor.name,
    timestamp: new Date().toISOString(),
    oldValues,
    changes
  });

  expense.updatedAt = new Date().toISOString();

  writeActivities(activities);
  
  pushUndoRecord(inviteCode, {
    type: 'update_expense',
    data: {
      expenseId,
      oldValues: JSON.parse(JSON.stringify(oldValues)),
      oldUpdatedAt
    }
  });
  
  return expense;
}

function getExpenseById(inviteCode, expenseId) {
  const activity = getActivity(inviteCode);
  if (!activity) return null;
  
  const expense = activity.expenses.find(e => e.id === expenseId);
  return expense || null;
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

  const confirmation = {
    confirmed: true,
    confirmedBy: {
      memberId,
      memberName
    },
    confirmedAt: new Date().toISOString()
  };

  activity.transferConfirmations[transferKey] = confirmation;

  writeActivities(activities);
  
  pushUndoRecord(inviteCode, {
    type: 'confirm_transfer',
    data: {
      transferKey,
      confirmation: JSON.parse(JSON.stringify(confirmation))
    }
  });
  
  return activity.transferConfirmations[transferKey];
}

function unconfirmTransfer(inviteCode, transferKey) {
  const activities = readActivities();
  const activity = activities[inviteCode];
  if (!activity || !activity.transferConfirmations) {
    return false;
  }

  const confirmation = activity.transferConfirmations[transferKey];
  if (!confirmation) {
    return false;
  }

  delete activity.transferConfirmations[transferKey];
  writeActivities(activities);
  
  pushUndoRecord(inviteCode, {
    type: 'unconfirm_transfer',
    data: {
      transferKey,
      confirmation: JSON.parse(JSON.stringify(confirmation))
    }
  });
  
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
  
  pushUndoRecord(inviteCode, {
    type: 'add_day',
    data: { day: JSON.parse(JSON.stringify(day)) }
  });
  
  return day;
}

function deleteDay(inviteCode, dayId) {
  const activities = readActivities();
  const activity = activities[inviteCode];
  if (!activity || !activity.days) {
    return false;
  }

  const dayToDelete = activity.days.find(d => d.id === dayId);
  if (!dayToDelete) {
    return false;
  }

  const affectedExpenses = activity.expenses
    .filter(e => e.dayId === dayId)
    .map(e => e.id);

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
  
  pushUndoRecord(inviteCode, {
    type: 'delete_day',
    data: {
      day: JSON.parse(JSON.stringify(dayToDelete)),
      affectedExpenses
    }
  });
  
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

function removeMember(inviteCode, memberId, operatorMemberId) {
  const activities = readActivities();
  const activity = activities[inviteCode];
  if (!activity) {
    return null;
  }

  const operator = activity.members.find(m => m.id === operatorMemberId);
  if (!operator || !operator.isCreator) {
    return null;
  }

  const targetMember = activity.members.find(m => m.id === memberId);
  if (!targetMember) {
    return null;
  }

  if (targetMember.isCreator) {
    return null;
  }

  if (targetMember.isRemoved) {
    return targetMember;
  }

  const removedAt = new Date().toISOString();
  const affectedExpenses = activity.expenses.filter(e => 
    e.memberId === memberId && !e.memberRemoved
  ).map(e => e.id);

  targetMember.isRemoved = true;
  targetMember.removedAt = removedAt;
  targetMember.removedBy = {
    memberId: operatorMemberId,
    memberName: operator.name
  };

  activity.expenses.forEach(e => {
    if (e.memberId === memberId && !e.memberRemoved) {
      e.memberRemoved = true;
      e.memberRemovedAt = removedAt;
    }
  });

  writeActivities(activities);
  
  pushUndoRecord(inviteCode, {
    type: 'remove_member',
    data: {
      member: JSON.parse(JSON.stringify(targetMember)),
      affectedExpenses
    }
  });
  
  return targetMember;
}

function updateMemberName(inviteCode, memberId, newName, operatorMemberId) {
  const activities = readActivities();
  const activity = activities[inviteCode];
  if (!activity) {
    return null;
  }

  const operator = activity.members.find(m => m.id === operatorMemberId);
  if (!operator || !operator.isCreator) {
    return null;
  }

  const targetMember = activity.members.find(m => m.id === memberId);
  if (!targetMember) {
    return null;
  }

  const trimmedName = newName.trim();
  if (!trimmedName) {
    return null;
  }

  const oldName = targetMember.name;
  targetMember.name = trimmedName;

  activity.expenses.forEach(e => {
    if (e.memberId === memberId) {
      e.memberName = trimmedName;
    }
  });

  if (activity.transferConfirmations) {
    for (const key of Object.keys(activity.transferConfirmations)) {
      const confirmation = activity.transferConfirmations[key];
      if (confirmation.confirmedBy && confirmation.confirmedBy.memberId === memberId) {
        confirmation.confirmedBy.memberName = trimmedName;
      }
    }
  }

  writeActivities(activities);
  return { member: targetMember, oldName };
}

function updateReminderSettings(inviteCode, settings) {
  const activities = readActivities();
  const activity = activities[inviteCode.toUpperCase()];
  if (!activity) {
    return null;
  }

  if (!activity.reminderSettings) {
    activity.reminderSettings = {
      enabled: false,
      remindTime: '20:00',
      remindExpense: true,
      remindPayment: true,
      lastRemindedAt: null
    };
  }

  if (settings.enabled !== undefined) {
    activity.reminderSettings.enabled = settings.enabled;
  }
  if (settings.remindTime !== undefined) {
    activity.reminderSettings.remindTime = settings.remindTime;
  }
  if (settings.remindExpense !== undefined) {
    activity.reminderSettings.remindExpense = settings.remindExpense;
  }
  if (settings.remindPayment !== undefined) {
    activity.reminderSettings.remindPayment = settings.remindPayment;
  }

  writeActivities(activities);
  return activity.reminderSettings;
}

function updateLastRemindedAt(inviteCode) {
  const activities = readActivities();
  const activity = activities[inviteCode.toUpperCase()];
  if (!activity) {
    return false;
  }

  if (!activity.reminderSettings) {
    activity.reminderSettings = {
      enabled: false,
      remindTime: '20:00',
      remindExpense: true,
      remindPayment: true,
      lastRemindedAt: null
    };
  }

  activity.reminderSettings.lastRemindedAt = new Date().toISOString();
  writeActivities(activities);
  return true;
}

function getPendingReminders() {
  const activities = readActivities();
  const pending = [];
  const now = new Date();
  const todayStr = now.toDateString();

  for (const [code, activity] of Object.entries(activities)) {
    if (activity.archived) continue;
    if (!activity.reminderSettings || !activity.reminderSettings.enabled) continue;

    const remindTime = activity.reminderSettings.remindTime || '20:00';
    const [hours, minutes] = remindTime.split(':').map(Number);
    const remindDate = new Date();
    remindDate.setHours(hours, minutes, 0, 0);

    const lastReminded = activity.reminderSettings.lastRemindedAt 
      ? new Date(activity.reminderSettings.lastRemindedAt) 
      : null;

    const lastRemindedToday = lastReminded && lastReminded.toDateString() === todayStr;

    if (now >= remindDate && !lastRemindedToday) {
      pending.push({
        inviteCode: code,
        name: activity.name,
        type: activity.type,
        remindTime: remindTime,
        remindExpense: activity.reminderSettings.remindExpense,
        remindPayment: activity.reminderSettings.remindPayment,
        members: activity.members,
        expenses: activity.expenses,
        transferConfirmations: activity.transferConfirmations || {}
      });
    }
  }

  return pending;
}

const UNDO_HISTORY_FILE = path.join(DATA_DIR, 'undoHistory.json');
const MAX_UNDO_PER_ACTIVITY = 10;

function readUndoHistory() {
  ensureDataDir();
  if (!fs.existsSync(UNDO_HISTORY_FILE)) {
    return {};
  }
  try {
    const content = fs.readFileSync(UNDO_HISTORY_FILE, 'utf-8');
    return JSON.parse(content);
  } catch (err) {
    return {};
  }
}

function writeUndoHistory(history) {
  ensureDataDir();
  fs.writeFileSync(UNDO_HISTORY_FILE, JSON.stringify(history, null, 2), 'utf-8');
}

function pushUndoRecord(inviteCode, record) {
  const history = readUndoHistory();
  if (!history[inviteCode]) {
    history[inviteCode] = [];
  }
  
  history[inviteCode].push({
    ...record,
    id: 'undo_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
    timestamp: new Date().toISOString()
  });
  
  if (history[inviteCode].length > MAX_UNDO_PER_ACTIVITY) {
    history[inviteCode] = history[inviteCode].slice(-MAX_UNDO_PER_ACTIVITY);
  }
  
  writeUndoHistory(history);
}

function popUndoRecord(inviteCode) {
  const history = readUndoHistory();
  if (!history[inviteCode] || history[inviteCode].length === 0) {
    return null;
  }
  
  const record = history[inviteCode].pop();
  writeUndoHistory(history);
  return record;
}

function getLatestUndoRecord(inviteCode) {
  const history = readUndoHistory();
  if (!history[inviteCode] || history[inviteCode].length === 0) {
    return null;
  }
  return history[inviteCode][history[inviteCode].length - 1];
}

function clearUndoHistory(inviteCode) {
  const history = readUndoHistory();
  if (history[inviteCode]) {
    delete history[inviteCode];
    writeUndoHistory(history);
  }
}

function undoLastAction(inviteCode) {
  const record = popUndoRecord(inviteCode);
  if (!record) {
    return { success: false, error: '没有可撤销的操作' };
  }

  const activities = readActivities();
  const activity = activities[inviteCode];
  
  if (!activity) {
    return { success: false, error: '活动不存在' };
  }

  try {
    switch (record.type) {
      case 'add_expense': {
        const expenseIndex = activity.expenses.findIndex(e => e.id === record.data.expense.id);
        if (expenseIndex !== -1) {
          activity.expenses.splice(expenseIndex, 1);
        }
        break;
      }
      
      case 'delete_expense': {
        activity.expenses.push(record.data.expense);
        break;
      }
      
      case 'update_expense': {
        const expense = activity.expenses.find(e => e.id === record.data.expenseId);
        if (expense) {
          Object.assign(expense, record.data.oldValues);
          expense.updatedAt = record.data.oldUpdatedAt || expense.updatedAt;
          if (expense.editHistory && expense.editHistory.length > 1) {
            expense.editHistory.pop();
          }
        }
        break;
      }
      
      case 'add_member': {
        const memberIndex = activity.members.findIndex(m => m.id === record.data.member.id);
        if (memberIndex !== -1) {
          activity.members.splice(memberIndex, 1);
        }
        break;
      }
      
      case 'remove_member': {
        const member = activity.members.find(m => m.id === record.data.member.id);
        if (member) {
          delete member.isRemoved;
          delete member.removedAt;
          delete member.removedBy;
        }
        activity.expenses.forEach(e => {
          if (e.memberId === record.data.member.id && e.memberRemoved) {
            delete e.memberRemoved;
            delete e.memberRemovedAt;
          }
        });
        break;
      }
      
      case 'add_day': {
        const dayIndex = activity.days ? activity.days.findIndex(d => d.id === record.data.day.id) : -1;
        if (dayIndex !== -1) {
          activity.days.splice(dayIndex, 1);
        }
        break;
      }
      
      case 'delete_day': {
        if (!activity.days) {
          activity.days = [];
        }
        activity.days.push(record.data.day);
        activity.expenses.forEach(e => {
          if (record.data.affectedExpenses.includes(e.id)) {
            e.dayId = record.data.day.id;
          }
        });
        break;
      }
      
      case 'confirm_transfer': {
        if (activity.transferConfirmations && activity.transferConfirmations[record.data.transferKey]) {
          delete activity.transferConfirmations[record.data.transferKey];
        }
        break;
      }
      
      case 'unconfirm_transfer': {
        if (!activity.transferConfirmations) {
          activity.transferConfirmations = {};
        }
        activity.transferConfirmations[record.data.transferKey] = record.data.confirmation;
        break;
      }
      
      default:
        return { success: false, error: '不支持的操作类型' };
    }
    
    writeActivities(activities);
    return { success: true, actionType: record.type, data: record.data };
  } catch (err) {
    console.error('撤销操作失败:', err);
    return { success: false, error: '撤销失败' };
  }
}

module.exports = {
  createActivity,
  getActivity,
  joinActivity,
  addExpense,
  deleteExpense,
  updateExpense,
  getExpenseById,
  confirmTransfer,
  unconfirmTransfer,
  addDay,
  deleteDay,
  updateMemberRatio,
  removeMember,
  updateMemberName,
  getUserActivities,
  archiveActivity,
  unarchiveActivity,
  batchArchiveActivities,
  batchDeleteActivities,
  getBatchActivities,
  updateReminderSettings,
  updateLastRemindedAt,
  getPendingReminders,
  undoLastAction,
  getLatestUndoRecord,
  clearUndoHistory,
  createDinner: (name, creatorName) => createActivity('dinner', name, creatorName),
  getDinner: getActivity,
  joinDinner: joinActivity
};
