const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const QRCode = require('qrcode');
const store = require('./store');
const { calculateSettlement } = require('./settlement');
const { generateSettlementPDF } = require('./pdfGenerator');
const { getAllActivityTypes, getActivityType } = require('./activityTypes');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.use((req, res, next) => {
  if (req.url === '/sw.js') {
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache');
  }
  if (req.url === '/manifest.json') {
    res.setHeader('Content-Type', 'application/manifest+json');
    res.setHeader('Cache-Control', 'public, max-age=86400');
  }
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/activity-types', (req, res) => {
  try {
    const types = getAllActivityTypes();
    res.json(types);
  } catch (err) {
    console.error('获取活动类型失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/activities', (req, res) => {
  try {
    const { type, name, creatorName, extraFields } = req.body;

    if (!name || !creatorName) {
      return res.status(400).json({ error: '活动名称和创建者姓名不能为空' });
    }

    const activityType = type || 'dinner';
    const activity = store.createActivity(
      activityType,
      name.trim(),
      creatorName.trim(),
      extraFields || {}
    );
    res.json(activity);
  } catch (err) {
    console.error('创建活动失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/activities/:inviteCode', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const activity = store.getActivity(inviteCode.toUpperCase());

    if (!activity) {
      return res.status(404).json({ error: '活动不存在，请检查邀请码' });
    }

    res.json(activity);
  } catch (err) {
    console.error('获取活动信息失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/activities/:inviteCode/qrcode', async (req, res) => {
  try {
    const { inviteCode } = req.params;
    const activity = store.getActivity(inviteCode.toUpperCase());

    if (!activity) {
      return res.status(404).json({ error: '活动不存在' });
    }

    const protocol = req.protocol;
    const host = req.get('host');
    const inviteUrl = `${protocol}://${host}/?code=${inviteCode.toUpperCase()}`;

    const qrDataUrl = await QRCode.toDataURL(inviteUrl, {
      width: 300,
      margin: 2,
      color: {
        dark: '#333333',
        light: '#ffffff'
      }
    });

    res.json({ qrCode: qrDataUrl, inviteUrl });
  } catch (err) {
    console.error('生成二维码失败:', err);
    res.status(500).json({ error: '生成二维码失败' });
  }
});

app.post('/api/activities/:inviteCode/join', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const { memberName } = req.body;

    if (!memberName) {
      return res.status(400).json({ error: '姓名不能为空' });
    }

    const result = store.joinActivity(inviteCode.toUpperCase(), memberName.trim());

    if (!result) {
      return res.status(404).json({ error: '活动不存在，请检查邀请码' });
    }

    res.json(result);
  } catch (err) {
    console.error('加入活动失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/activities/:inviteCode/expenses', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const { memberId, description, amount, category, dayId, notes, participantIds } = req.body;

    if (!memberId || !description || amount === undefined || amount === null) {
      return res.status(400).json({ error: '成员ID、描述和金额不能为空' });
    }

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ error: '金额必须是有效的正数' });
    }

    const expense = store.addExpense(
      inviteCode.toUpperCase(),
      memberId,
      description.trim(),
      numAmount,
      category,
      dayId || null,
      notes || {},
      participantIds || null
    );

    if (!expense) {
      return res.status(404).json({ error: '活动或成员不存在' });
    }

    res.json(expense);
  } catch (err) {
    console.error('添加支出失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/activities/:inviteCode/expenses/:expenseId', (req, res) => {
  try {
    const { inviteCode, expenseId } = req.params;
    const expense = store.getExpenseById(inviteCode.toUpperCase(), expenseId);

    if (!expense) {
      return res.status(404).json({ error: '支出记录不存在' });
    }

    res.json(expense);
  } catch (err) {
    console.error('获取支出详情失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.put('/api/activities/:inviteCode/expenses/:expenseId', (req, res) => {
  try {
    const { inviteCode, expenseId } = req.params;
    const { memberId, description, amount, category, dayId, notes, participantIds } = req.body;

    if (!memberId) {
      return res.status(400).json({ error: '缺少操作人信息' });
    }

    const updates = {};
    if (description !== undefined) updates.description = description;
    if (amount !== undefined) updates.amount = amount;
    if (category !== undefined) updates.category = category;
    if (dayId !== undefined) updates.dayId = dayId;
    if (notes !== undefined) updates.notes = notes;
    if (participantIds !== undefined) updates.participantIds = participantIds;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: '没有需要更新的内容' });
    }

    const expense = store.updateExpense(
      inviteCode.toUpperCase(),
      expenseId,
      updates,
      memberId
    );

    if (!expense) {
      return res.status(404).json({ error: '支出记录不存在' });
    }

    res.json(expense);
  } catch (err) {
    console.error('更新支出失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.delete('/api/activities/:inviteCode/expenses/:expenseId', (req, res) => {
  try {
    const { inviteCode, expenseId } = req.params;
    const success = store.deleteExpense(inviteCode.toUpperCase(), expenseId);

    if (!success) {
      return res.status(404).json({ error: '支出记录不存在' });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('删除支出失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/activities/:inviteCode/undo', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const result = store.undoLastAction(inviteCode.toUpperCase());

    if (!result.success) {
      return res.status(400).json({ error: result.error || '撤销失败' });
    }

    res.json({ success: true, actionType: result.actionType });
  } catch (err) {
    console.error('撤销操作失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/activities/:inviteCode/undo/latest', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const record = store.getLatestUndoRecord(inviteCode.toUpperCase());

    if (!record) {
      return res.json({ hasUndo: false });
    }

    res.json({ hasUndo: true, record });
  } catch (err) {
    console.error('获取撤销记录失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/activities/:inviteCode/settlement', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const activity = store.getActivity(inviteCode.toUpperCase());

    if (!activity) {
      return res.status(404).json({ error: '活动不存在' });
    }

    const settlement = calculateSettlement(activity);
    res.json(settlement);
  } catch (err) {
    console.error('计算结算失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/activities/:inviteCode/transfers/:transferKey/confirm', (req, res) => {
  try {
    const { inviteCode, transferKey } = req.params;
    const { memberId, memberName } = req.body;

    if (!memberId || !memberName) {
      return res.status(400).json({ error: '成员信息不完整' });
    }

    const activity = store.getActivity(inviteCode.toUpperCase());
    if (!activity) {
      return res.status(404).json({ error: '活动不存在' });
    }

    const member = activity.members.find(m => m.id === memberId);
    if (!member) {
      return res.status(404).json({ error: '成员不存在' });
    }

    const result = store.confirmTransfer(
      inviteCode.toUpperCase(),
      transferKey,
      memberId,
      memberName
    );

    if (!result) {
      return res.status(500).json({ error: '确认失败' });
    }

    res.json(result);
  } catch (err) {
    console.error('确认转账失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/activities/:inviteCode/transfers/:transferKey/unconfirm', (req, res) => {
  try {
    const { inviteCode, transferKey } = req.params;

    const activity = store.getActivity(inviteCode.toUpperCase());
    if (!activity) {
      return res.status(404).json({ error: '活动不存在' });
    }

    const success = store.unconfirmTransfer(inviteCode.toUpperCase(), transferKey);

    if (!success) {
      return res.status(404).json({ error: '转账确认记录不存在' });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('取消确认失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/activities/:inviteCode/export/pdf', async (req, res) => {
  try {
    const { inviteCode } = req.params;
    const activity = store.getActivity(inviteCode.toUpperCase());

    if (!activity) {
      return res.status(404).json({ error: '活动不存在' });
    }

    const pdfBuffer = await generateSettlementPDF(activity);
    const fileName = encodeURIComponent(`${activity.name}_结算报表.pdf`);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', pdfBuffer.length);

    res.send(pdfBuffer);
  } catch (err) {
    console.error('生成PDF失败:', err);
    res.status(500).json({ error: '生成PDF失败' });
  }
});

app.post('/api/activities/:inviteCode/days', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const { dayName, dayDate } = req.body;

    if (!dayName) {
      return res.status(400).json({ error: '日期名称不能为空' });
    }

    const day = store.addDay(inviteCode.toUpperCase(), dayName.trim(), dayDate || null);

    if (!day) {
      return res.status(400).json({ error: '该活动类型不支持按天分组' });
    }

    res.json(day);
  } catch (err) {
    console.error('添加日期失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.delete('/api/activities/:inviteCode/days/:dayId', (req, res) => {
  try {
    const { inviteCode, dayId } = req.params;
    const success = store.deleteDay(inviteCode.toUpperCase(), dayId);

    if (!success) {
      return res.status(404).json({ error: '日期不存在' });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('删除日期失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.put('/api/activities/:inviteCode/members/:memberId/ratio', (req, res) => {
  try {
    const { inviteCode, memberId } = req.params;
    const { ratio } = req.body;

    if (ratio === undefined || ratio === null) {
      return res.status(400).json({ error: '分摊比例不能为空' });
    }

    const numRatio = parseFloat(ratio);
    if (isNaN(numRatio) || numRatio <= 0) {
      return res.status(400).json({ error: '分摊比例必须是有效的正数' });
    }

    const member = store.updateMemberRatio(inviteCode.toUpperCase(), memberId, numRatio);

    if (!member) {
      return res.status(400).json({ error: '该活动类型不支持自定义比例' });
    }

    res.json(member);
  } catch (err) {
    console.error('更新分摊比例失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.delete('/api/activities/:inviteCode/members/:memberId', (req, res) => {
  try {
    const { inviteCode, memberId } = req.params;
    const { operatorMemberId } = req.body;

    if (!operatorMemberId) {
      return res.status(400).json({ error: '缺少操作人信息' });
    }

    const result = store.removeMember(inviteCode.toUpperCase(), memberId, operatorMemberId);

    if (!result) {
      return res.status(403).json({ error: '只有活动创建者可以移除成员' });
    }

    res.json({ success: true, member: result });
  } catch (err) {
    console.error('移除成员失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.put('/api/activities/:inviteCode/members/:memberId/name', (req, res) => {
  try {
    const { inviteCode, memberId } = req.params;
    const { name, operatorMemberId } = req.body;

    if (!operatorMemberId) {
      return res.status(400).json({ error: '缺少操作人信息' });
    }

    if (!name || !name.trim()) {
      return res.status(400).json({ error: '昵称不能为空' });
    }

    const result = store.updateMemberName(inviteCode.toUpperCase(), memberId, name.trim(), operatorMemberId);

    if (!result) {
      return res.status(403).json({ error: '只有活动创建者可以修改成员昵称' });
    }

    res.json({ success: true, member: result.member, oldName: result.oldName });
  } catch (err) {
    console.error('修改成员昵称失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/user/activities', (req, res) => {
  try {
    const { memberId } = req.query;

    if (!memberId) {
      return res.status(400).json({ error: '缺少成员ID' });
    }

    const activities = store.getUserActivities(memberId);
    res.json(activities);
  } catch (err) {
    console.error('获取用户活动列表失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/activities/:inviteCode/archive', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const success = store.archiveActivity(inviteCode);

    if (!success) {
      return res.status(404).json({ error: '活动不存在' });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('归档活动失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/activities/:inviteCode/unarchive', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const success = store.unarchiveActivity(inviteCode);

    if (!success) {
      return res.status(404).json({ error: '活动不存在' });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('取消归档活动失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/activities/batch/archive', (req, res) => {
  try {
    const { inviteCodes } = req.body;

    if (!Array.isArray(inviteCodes) || inviteCodes.length === 0) {
      return res.status(400).json({ error: '请选择要归档的活动' });
    }

    const count = store.batchArchiveActivities(inviteCodes);
    res.json({ success: true, count });
  } catch (err) {
    console.error('批量归档活动失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/activities/batch/delete', (req, res) => {
  try {
    const { inviteCodes } = req.body;

    if (!Array.isArray(inviteCodes) || inviteCodes.length === 0) {
      return res.status(400).json({ error: '请选择要删除的活动' });
    }

    const count = store.batchDeleteActivities(inviteCodes);
    res.json({ success: true, count });
  } catch (err) {
    console.error('批量删除活动失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/activities/batch/get', (req, res) => {
  try {
    const { inviteCodes } = req.body;

    if (!Array.isArray(inviteCodes)) {
      return res.status(400).json({ error: '参数格式错误' });
    }

    const activities = store.getBatchActivities(inviteCodes);
    res.json(activities);
  } catch (err) {
    console.error('批量获取活动失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/activities/:inviteCode/reminder', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const activity = store.getActivity(inviteCode.toUpperCase());

    if (!activity) {
      return res.status(404).json({ error: '活动不存在' });
    }

    res.json(activity.reminderSettings || {
      enabled: false,
      remindTime: '20:00',
      remindExpense: true,
      remindPayment: true,
      lastRemindedAt: null
    });
  } catch (err) {
    console.error('获取提醒设置失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.put('/api/activities/:inviteCode/reminder', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const { enabled, remindTime, remindExpense, remindPayment, memberId } = req.body;

    const activity = store.getActivity(inviteCode.toUpperCase());
    if (!activity) {
      return res.status(404).json({ error: '活动不存在' });
    }

    const isCreator = activity.members.some(m => m.id === memberId && m.isCreator);
    if (!isCreator) {
      return res.status(403).json({ error: '只有活动创建者可以设置提醒' });
    }

    const settings = store.updateReminderSettings(inviteCode, {
      enabled,
      remindTime,
      remindExpense,
      remindPayment
    });

    if (!settings) {
      return res.status(500).json({ error: '更新失败' });
    }

    res.json(settings);
  } catch (err) {
    console.error('更新提醒设置失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/reminders/pending', (req, res) => {
  try {
    const { memberId } = req.query;
    const pending = store.getPendingReminders();

    if (memberId) {
      const userPending = pending.filter(p => 
        p.members.some(m => m.id === memberId)
      ).map(p => {
        const member = p.members.find(m => m.id === memberId);
        const hasExpense = p.expenses.some(e => e.memberId === memberId);
        const transfers = calculateTransfersForMember(p, memberId);
        
        return {
          inviteCode: p.inviteCode,
          name: p.name,
          type: p.type,
          remindTime: p.remindTime,
          remindExpense: p.remindExpense && !hasExpense,
          remindPayment: p.remindPayment && transfers.needsToPay,
          needsToPayAmount: transfers.needsToPayAmount,
          needsToPayTo: transfers.needsToPayTo,
          memberName: member ? member.name : ''
        };
      });
      res.json(userPending);
    } else {
      res.json(pending);
    }
  } catch (err) {
    console.error('获取待提醒列表失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

function calculateTransfersForMember(activityData, memberId) {
  const { members, expenses, transferConfirmations } = activityData;
  const memberCount = members.length;

  if (memberCount === 0 || expenses.length === 0) {
    return { needsToPay: false, needsToPayAmount: 0, needsToPayTo: [] };
  }

  const totalAmount = expenses.reduce((sum, e) => sum + e.amount, 0);
  const perPerson = totalAmount / memberCount;
  const member = members.find(m => m.id === memberId);

  if (!member) {
    return { needsToPay: false, needsToPayAmount: 0, needsToPayTo: [] };
  }

  const paid = expenses
    .filter(e => e.memberId === memberId)
    .reduce((sum, e) => sum + e.amount, 0);
  const balance = paid - perPerson;

  const debtors = [];
  const creditors = [];

  for (const m of members) {
    const memberPaid = expenses
      .filter(e => e.memberId === m.id)
      .reduce((sum, e) => sum + e.amount, 0);
    const memberBalance = memberPaid - perPerson;
    const rounded = Math.round(memberBalance * 100) / 100;

    if (rounded < -0.01) {
      debtors.push({ ...m, balance: Math.abs(rounded) });
    } else if (rounded > 0.01) {
      creditors.push({ ...m, balance: rounded });
    }
  }

  if (balance < -0.01) {
    const needsToPayAmount = Math.abs(Math.round(balance * 100) / 100);
    const payTo = creditors.map(c => c.name);
    return { needsToPay: true, needsToPayAmount, needsToPayTo: payTo };
  }

  return { needsToPay: false, needsToPayAmount: 0, needsToPayTo: [] };
}

app.post('/api/reminders/:inviteCode/acknowledge', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const { memberId } = req.body;

    const activity = store.getActivity(inviteCode.toUpperCase());
    if (!activity) {
      return res.status(404).json({ error: '活动不存在' });
    }

    const isMember = activity.members.some(m => m.id === memberId);
    if (!isMember) {
      return res.status(403).json({ error: '不是活动成员' });
    }

    const isCreator = activity.members.some(m => m.id === memberId && m.isCreator);
    if (isCreator) {
      store.updateLastRemindedAt(inviteCode);
    }

    res.json({ success: true });
  } catch (err) {
    console.error('确认提醒失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/dinners', (req, res) => {
  try {
    const { name, creatorName } = req.body;

    if (!name || !creatorName) {
      return res.status(400).json({ error: '聚餐名称和创建者姓名不能为空' });
    }

    const dinner = store.createActivity('dinner', name.trim(), creatorName.trim());
    res.json(dinner);
  } catch (err) {
    console.error('创建聚餐失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/dinners/:inviteCode', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const dinner = store.getActivity(inviteCode.toUpperCase());

    if (!dinner) {
      return res.status(404).json({ error: '聚餐不存在，请检查邀请码' });
    }

    res.json(dinner);
  } catch (err) {
    console.error('获取聚餐信息失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/dinners/:inviteCode/qrcode', async (req, res) => {
  try {
    const { inviteCode } = req.params;
    const dinner = store.getActivity(inviteCode.toUpperCase());

    if (!dinner) {
      return res.status(404).json({ error: '聚餐不存在' });
    }

    const protocol = req.protocol;
    const host = req.get('host');
    const inviteUrl = `${protocol}://${host}/?code=${inviteCode.toUpperCase()}`;

    const qrDataUrl = await QRCode.toDataURL(inviteUrl, {
      width: 300,
      margin: 2,
      color: {
        dark: '#333333',
        light: '#ffffff'
      }
    });

    res.json({ qrCode: qrDataUrl, inviteUrl });
  } catch (err) {
    console.error('生成二维码失败:', err);
    res.status(500).json({ error: '生成二维码失败' });
  }
});

app.post('/api/dinners/:inviteCode/join', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const { memberName } = req.body;

    if (!memberName) {
      return res.status(400).json({ error: '姓名不能为空' });
    }

    const result = store.joinActivity(inviteCode.toUpperCase(), memberName.trim());

    if (!result) {
      return res.status(404).json({ error: '聚餐不存在，请检查邀请码' });
    }

    res.json(result);
  } catch (err) {
    console.error('加入聚餐失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/dinners/:inviteCode/expenses', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const { memberId, description, amount, category } = req.body;

    if (!memberId || !description || amount === undefined || amount === null) {
      return res.status(400).json({ error: '成员ID、描述和金额不能为空' });
    }

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ error: '金额必须是有效的正数' });
    }

    const expense = store.addExpense(
      inviteCode.toUpperCase(),
      memberId,
      description.trim(),
      numAmount,
      category
    );

    if (!expense) {
      return res.status(404).json({ error: '聚餐或成员不存在' });
    }

    res.json(expense);
  } catch (err) {
    console.error('添加支出失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.delete('/api/dinners/:inviteCode/expenses/:expenseId', (req, res) => {
  try {
    const { inviteCode, expenseId } = req.params;
    const success = store.deleteExpense(inviteCode.toUpperCase(), expenseId);

    if (!success) {
      return res.status(404).json({ error: '支出记录不存在' });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('删除支出失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/dinners/:inviteCode/undo', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const result = store.undoLastAction(inviteCode.toUpperCase());

    if (!result.success) {
      return res.status(400).json({ error: result.error || '撤销失败' });
    }

    res.json({ success: true, actionType: result.actionType });
  } catch (err) {
    console.error('撤销操作失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.delete('/api/dinners/:inviteCode/members/:memberId', (req, res) => {
  try {
    const { inviteCode, memberId } = req.params;
    const { operatorMemberId } = req.body;

    if (!operatorMemberId) {
      return res.status(400).json({ error: '缺少操作人信息' });
    }

    const result = store.removeMember(inviteCode.toUpperCase(), memberId, operatorMemberId);

    if (!result) {
      return res.status(403).json({ error: '只有聚餐创建者可以移除成员' });
    }

    res.json({ success: true, member: result });
  } catch (err) {
    console.error('移除成员失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.put('/api/dinners/:inviteCode/members/:memberId/name', (req, res) => {
  try {
    const { inviteCode, memberId } = req.params;
    const { name, operatorMemberId } = req.body;

    if (!operatorMemberId) {
      return res.status(400).json({ error: '缺少操作人信息' });
    }

    if (!name || !name.trim()) {
      return res.status(400).json({ error: '昵称不能为空' });
    }

    const result = store.updateMemberName(inviteCode.toUpperCase(), memberId, name.trim(), operatorMemberId);

    if (!result) {
      return res.status(403).json({ error: '只有聚餐创建者可以修改成员昵称' });
    }

    res.json({ success: true, member: result.member, oldName: result.oldName });
  } catch (err) {
    console.error('修改成员昵称失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/dinners/:inviteCode/settlement', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const dinner = store.getActivity(inviteCode.toUpperCase());

    if (!dinner) {
      return res.status(404).json({ error: '聚餐不存在' });
    }

    const settlement = calculateSettlement(dinner);
    res.json(settlement);
  } catch (err) {
    console.error('计算结算失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/dinners/:inviteCode/transfers/:transferKey/confirm', (req, res) => {
  try {
    const { inviteCode, transferKey } = req.params;
    const { memberId, memberName } = req.body;

    if (!memberId || !memberName) {
      return res.status(400).json({ error: '成员信息不完整' });
    }

    const dinner = store.getActivity(inviteCode.toUpperCase());
    if (!dinner) {
      return res.status(404).json({ error: '聚餐不存在' });
    }

    const member = dinner.members.find(m => m.id === memberId);
    if (!member) {
      return res.status(404).json({ error: '成员不存在' });
    }

    const result = store.confirmTransfer(
      inviteCode.toUpperCase(),
      transferKey,
      memberId,
      memberName
    );

    if (!result) {
      return res.status(500).json({ error: '确认失败' });
    }

    res.json(result);
  } catch (err) {
    console.error('确认转账失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/dinners/:inviteCode/transfers/:transferKey/unconfirm', (req, res) => {
  try {
    const { inviteCode, transferKey } = req.params;

    const dinner = store.getActivity(inviteCode.toUpperCase());
    if (!dinner) {
      return res.status(404).json({ error: '聚餐不存在' });
    }

    const success = store.unconfirmTransfer(inviteCode.toUpperCase(), transferKey);

    if (!success) {
      return res.status(404).json({ error: '转账确认记录不存在' });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('取消确认失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/dinners/:inviteCode/export/pdf', async (req, res) => {
  try {
    const { inviteCode } = req.params;
    const dinner = store.getActivity(inviteCode.toUpperCase());

    if (!dinner) {
      return res.status(404).json({ error: '聚餐不存在' });
    }

    const pdfBuffer = await generateSettlementPDF(dinner);
    const fileName = encodeURIComponent(`${dinner.name}_结算报表.pdf`);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', pdfBuffer.length);

    res.send(pdfBuffer);
  } catch (err) {
    console.error('生成PDF失败:', err);
    res.status(500).json({ error: '生成PDF失败' });
  }
});

app.post('/api/ocr/receipt', (req, res) => {
  try {
    const { image } = req.body;

    if (!image) {
      return res.status(400).json({ error: '请上传小票图片' });
    }

    const receiptTypes = [
      {
        name: '麦当劳',
        items: [
          { description: '巨无霸', amount: 28.00 },
          { description: '麦辣鸡腿堡', amount: 22.00 },
          { description: '薯条(中)', amount: 13.50 },
          { description: '薯条(大)', amount: 16.50 },
          { description: '可乐(中)', amount: 12.50 },
          { description: '可乐(大)', amount: 15.50 },
          { description: '麦旋风', amount: 11.00 },
          { description: '香芋派', amount: 8.00 },
          { description: '板烧鸡腿堡', amount: 25.00 },
          { description: '麦乐鸡(5块)', amount: 13.00 },
        ]
      },
      {
        name: '肯德基',
        items: [
          { description: '香辣鸡腿堡', amount: 23.50 },
          { description: '原味鸡(1块)', amount: 14.00 },
          { description: '蛋挞', amount: 8.50 },
          { description: '薯条(中)', amount: 12.00 },
          { description: '百事可乐(中)', amount: 11.50 },
          { description: '老北京鸡肉卷', amount: 19.50 },
          { description: '新奥尔良烤翅', amount: 16.50 },
          { description: '劲爆鸡米花', amount: 13.00 },
        ]
      },
      {
        name: '物美超市',
        items: [
          { description: '可口可乐330ml*6', amount: 15.80 },
          { description: '农夫山泉550ml', amount: 2.00 },
          { description: '乐事薯片原味', amount: 9.90 },
          { description: '康师傅红烧牛肉面', amount: 5.50 },
          { description: '三只松鼠坚果', amount: 29.90 },
          { description: '伊利纯牛奶250ml*12', amount: 39.90 },
          { description: '双汇火腿肠', amount: 12.50 },
          { description: '洽洽香瓜子', amount: 8.80 },
          { description: '奥利奥饼干', amount: 15.60 },
          { description: '德芙巧克力', amount: 25.90 },
          { description: '卫龙大面筋', amount: 6.50 },
          { description: '旺仔牛奶', amount: 5.50 },
        ]
      },
      {
        name: '永辉超市',
        items: [
          { description: '东北大米5kg', amount: 39.90 },
          { description: '金龙鱼大豆油', amount: 59.90 },
          { description: '五花肉500g', amount: 32.80 },
          { description: '鸡蛋10枚', amount: 12.80 },
          { description: '土豆1kg', amount: 5.99 },
          { description: '西红柿500g', amount: 6.80 },
          { description: '黄瓜500g', amount: 4.50 },
          { description: '苹果1kg', amount: 15.80 },
          { description: '香蕉500g', amount: 8.90 },
          { description: '生抽酱油', amount: 14.50 },
          { description: '食用盐', amount: 3.50 },
          { description: '白砂糖', amount: 8.80 },
        ]
      },
      {
        name: '喜茶',
        items: [
          { description: '多肉葡萄', amount: 29.00 },
          { description: '芝芝莓莓', amount: 30.00 },
          { description: '烤黑糖啵啵', amount: 25.00 },
          { description: '芋泥波波奶茶', amount: 23.00 },
          { description: '满杯红柚', amount: 26.00 },
          { description: '轻芝士金凤茶王', amount: 28.00 },
          { description: '波波冰', amount: 24.00 },
          { description: '豆乳双拼', amount: 26.00 },
        ]
      },
      {
        name: '星巴克',
        items: [
          { description: '美式咖啡(中杯)', amount: 28.00 },
          { description: '拿铁(中杯)', amount: 32.00 },
          { description: '卡布奇诺(中杯)', amount: 32.00 },
          { description: '摩卡(中杯)', amount: 35.00 },
          { description: '焦糖玛奇朵(中杯)', amount: 36.00 },
          { description: '星冰乐', amount: 38.00 },
          { description: '抹茶拿铁(中杯)', amount: 35.00 },
          { description: '牛肉芝士可颂', amount: 28.00 },
          { description: '蓝莓麦芬', amount: 18.00 },
        ]
      },
      {
        name: '海底捞火锅',
        items: [
          { description: '番茄锅底', amount: 59.00 },
          { description: '麻辣锅底', amount: 69.00 },
          { description: '肥牛卷', amount: 48.00 },
          { description: '羊肉卷', amount: 46.00 },
          { description: '毛肚', amount: 42.00 },
          { description: '虾滑', amount: 38.00 },
          { description: '鸭肠', amount: 28.00 },
          { description: '金针菇', amount: 12.00 },
          { description: '土豆片', amount: 8.00 },
          { description: '宽粉', amount: 10.00 },
          { description: '酸梅汁', amount: 18.00 },
          { description: '小料', amount: 10.00 },
        ]
      },
      {
        name: '烤串大排档',
        items: [
          { description: '羊肉串', amount: 6.00 },
          { description: '牛肉串', amount: 8.00 },
          { description: '烤鸡翅', amount: 10.00 },
          { description: '烤茄子', amount: 12.00 },
          { description: '烤韭菜', amount: 8.00 },
          { description: '烤馒头', amount: 4.00 },
          { description: '烤玉米', amount: 8.00 },
          { description: '烤生蚝', amount: 15.00 },
          { description: '啤酒', amount: 12.00 },
          { description: '花生毛豆', amount: 18.00 },
          { description: '烤腰子', amount: 18.00 },
          { description: '烤肠', amount: 6.00 },
        ]
      },
      {
        name: '中式餐馆',
        items: [
          { description: '红烧肉', amount: 58.00 },
          { description: '清蒸鲈鱼', amount: 78.00 },
          { description: '宫保鸡丁', amount: 38.00 },
          { description: '糖醋里脊', amount: 42.00 },
          { description: '麻婆豆腐', amount: 28.00 },
          { description: '鱼香肉丝', amount: 32.00 },
          { description: '回锅肉', amount: 45.00 },
          { description: '米饭', amount: 10.00 },
          { description: '酸辣土豆丝', amount: 22.00 },
          { description: '西红柿炒鸡蛋', amount: 26.00 },
          { description: '可乐', amount: 12.00 },
          { description: '果粒橙', amount: 15.00 },
        ]
      },
      {
        name: '便利店',
        items: [
          { description: '矿泉水', amount: 3.00 },
          { description: '可乐', amount: 4.50 },
          { description: '面包', amount: 8.50 },
          { description: '关东煮', amount: 12.00 },
          { description: '饭团', amount: 7.50 },
          { description: '三明治', amount: 15.00 },
          { description: '牛奶', amount: 6.50 },
          { description: '咖啡', amount: 12.00 },
          { description: '薯片', amount: 9.90 },
          { description: '口香糖', amount: 3.50 },
        ]
      },
    ];

    const selectedType = receiptTypes[Math.floor(Math.random() * receiptTypes.length)];
    const shuffled = [...selectedType.items].sort(() => Math.random() - 0.5);
    const itemCount = Math.floor(Math.random() * 5) + 3;
    const items = shuffled.slice(0, Math.min(itemCount, shuffled.length));

    const total = items.reduce((sum, item) => sum + item.amount, 0);

    setTimeout(() => {
      res.json({
        success: true,
        items: items,
        total: parseFloat(total.toFixed(2)),
        merchant: selectedType.name,
        date: new Date().toLocaleDateString('zh-CN')
      });
    }, 800 + Math.random() * 1000);
  } catch (err) {
    console.error('OCR识别失败:', err);
    res.status(500).json({ error: '识别失败，请稍后重试' });
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`AA制分账工具服务已启动: http://localhost:${PORT}`);
  console.log(`支持多种活动类型：聚餐、团建、旅行、合租分摊、礼物拼单`);
});
