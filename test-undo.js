const store = require('./store.js');

console.log('=== 测试撤销功能 ===\n');

const testInviteCode = 'TEST123';

console.log('1. 创建测试活动...');
const activity = store.createActivity('trip', '测试旅行', '测试员');
console.log('   活动创建成功:', activity.inviteCode);
const inviteCode = activity.inviteCode;
const memberId = activity.members[0].id;

console.log('\n2. 添加一笔支出...');
const expense = store.addExpense(inviteCode, memberId, '测试餐饮', 100, '餐饮', null, {}, [memberId]);
console.log('   支出添加成功:', expense.id, expense.description, expense.amount);

console.log('\n3. 检查撤销历史...');
const latest = store.getLatestUndoRecord(inviteCode);
console.log('   最新撤销记录:', latest ? latest.type : '无');
console.log('   支出数据:', latest ? latest.data.expense.description : '无');

console.log('\n4. 执行撤销操作...');
const undoResult = store.undoLastAction(inviteCode);
console.log('   撤销结果:', undoResult.success ? '成功' : '失败');
console.log('   撤销操作类型:', undoResult.actionType);

console.log('\n5. 验证撤销结果 - 检查支出数量...');
const activityAfterUndo = store.getActivity(inviteCode);
console.log('   当前支出数量:', activityAfterUndo.expenses.length);

console.log('\n6. 测试删除支出撤销...');
const expense2 = store.addExpense(inviteCode, memberId, '待删除支出', 200, '交通', null, {}, [memberId]);
console.log('   添加第二笔支出:', expense2.description);
console.log('   当前支出数量:', store.getActivity(inviteCode).expenses.length);

store.deleteExpense(inviteCode, expense2.id);
console.log('   删除支出后数量:', store.getActivity(inviteCode).expenses.length);

const undoDelete = store.undoLastAction(inviteCode);
console.log('   撤销删除结果:', undoDelete.success ? '成功' : '失败');
console.log('   撤销后支出数量:', store.getActivity(inviteCode).expenses.length);

console.log('\n7. 测试编辑支出撤销...');
const expense3 = store.addExpense(inviteCode, memberId, '原始描述', 300, '住宿', null, {}, [memberId]);
console.log('   添加第三笔支出:', expense3.description, expense3.amount);

store.updateExpense(inviteCode, expense3.id, {
  description: '修改后的描述',
  amount: 350,
  category: '餐饮',
  participantIds: [memberId]
}, memberId);
const updated = store.getActivity(inviteCode).expenses.find(e => e.id === expense3.id);
console.log('   修改后支出:', updated.description, updated.amount);

const undoUpdate = store.undoLastAction(inviteCode);
console.log('   撤销编辑结果:', undoUpdate.success ? '成功' : '失败');
const reverted = store.getActivity(inviteCode).expenses.find(e => e.id === expense3.id);
console.log('   撤销后支出:', reverted.description, reverted.amount);

console.log('\n=== 所有测试完成 ===');

store.clearUndoHistory(inviteCode);
