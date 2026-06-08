const store = require('./store.js');

console.log('=== 测试：撤销编辑支出后 editHistory 是否正确 ===\n');

console.log('1. 创建测试活动...');
const activity = store.createActivity('trip', '测试旅行', '测试员');
const inviteCode = activity.inviteCode;
const memberId = activity.members[0].id;

console.log('2. 添加一笔支出...');
const expense = store.addExpense(inviteCode, memberId, '原始描述', 100, '餐饮', null, {}, [memberId]);
console.log('   支出ID:', expense.id);
console.log('   editHistory 长度:', expense.editHistory.length);
console.log('   editHistory 操作类型:', expense.editHistory.map(h => h.action).join(', '));

console.log('\n3. 第一次编辑支出...');
store.updateExpense(inviteCode, expense.id, {
  description: '第一次修改',
  amount: 200,
  category: '交通',
  participantIds: [memberId]
}, memberId);
const expenseAfterEdit1 = store.getExpenseById(inviteCode, expense.id);
console.log('   editHistory 长度:', expenseAfterEdit1.editHistory.length);
console.log('   editHistory 操作类型:', expenseAfterEdit1.editHistory.map(h => h.action).join(', '));
console.log('   当前描述:', expenseAfterEdit1.description);
console.log('   当前金额:', expenseAfterEdit1.amount);

console.log('\n4. 第二次编辑支出...');
store.updateExpense(inviteCode, expense.id, {
  description: '第二次修改',
  amount: 300,
  participantIds: [memberId]
}, memberId);
const expenseAfterEdit2 = store.getExpenseById(inviteCode, expense.id);
console.log('   editHistory 长度:', expenseAfterEdit2.editHistory.length);
console.log('   editHistory 操作类型:', expenseAfterEdit2.editHistory.map(h => h.action).join(', '));
console.log('   当前描述:', expenseAfterEdit2.description);
console.log('   当前金额:', expenseAfterEdit2.amount);

console.log('\n5. 撤销第二次编辑...');
const undo1 = store.undoLastAction(inviteCode);
console.log('   撤销结果:', undo1.success ? '成功' : '失败');
const expenseAfterUndo1 = store.getExpenseById(inviteCode, expense.id);
console.log('   editHistory 长度:', expenseAfterUndo1.editHistory.length);
console.log('   editHistory 操作类型:', expenseAfterUndo1.editHistory.map(h => h.action).join(', '));
console.log('   恢复后的描述:', expenseAfterUndo1.description);
console.log('   恢复后的金额:', expenseAfterUndo1.amount);
console.log('   描述是否等于第一次修改后的值？', expenseAfterUndo1.description === '第一次修改');
console.log('   金额是否等于第一次修改后的值？', expenseAfterUndo1.amount === 200);

console.log('\n6. 撤销第一次编辑...');
const undo2 = store.undoLastAction(inviteCode);
console.log('   撤销结果:', undo2.success ? '成功' : '失败');
const expenseAfterUndo2 = store.getExpenseById(inviteCode, expense.id);
console.log('   editHistory 长度:', expenseAfterUndo2.editHistory.length);
console.log('   editHistory 操作类型:', expenseAfterUndo2.editHistory.map(h => h.action).join(', '));
console.log('   恢复后的描述:', expenseAfterUndo2.description);
console.log('   恢复后的金额:', expenseAfterUndo2.amount);
console.log('   描述是否等于原始值？', expenseAfterUndo2.description === '原始描述');
console.log('   金额是否等于原始值？', expenseAfterUndo2.amount === 100);
console.log('   editHistory 是否只保留 create？', expenseAfterUndo2.editHistory.length === 1 && expenseAfterUndo2.editHistory[0].action === 'create');

console.log('\n7. 再试一次撤销（应该失败）...');
const undo3 = store.undoLastAction(inviteCode);
console.log('   撤销结果:', undo3.success ? '成功' : '失败');
console.log('   错误信息:', undo3.error || '无');
const expenseAfterUndo3 = store.getExpenseById(inviteCode, expense.id);
console.log('   editHistory 长度:', expenseAfterUndo3.editHistory.length);
console.log('   editHistory 操作类型:', expenseAfterUndo3.editHistory.map(h => h.action).join(', '));

console.log('\n=== 测试完成 ===');
