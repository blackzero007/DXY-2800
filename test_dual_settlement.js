const { calculateSettlement } = require('./settlement');

const testActivity = {
  type: 'dinner',
  members: [
    { id: '1', name: '张三', isRemoved: false },
    { id: '2', name: '李四', isRemoved: false },
    { id: '3', name: '王五', isRemoved: false },
    { id: '4', name: '赵六', isRemoved: false }
  ],
  expenses: [
    { id: 'e1', memberId: '1', memberName: '张三', description: '餐费', amount: 200, category: '餐饮', createdAt: '2024-01-01' },
    { id: 'e2', memberId: '2', memberName: '李四', description: '酒水', amount: 100, category: '酒水', createdAt: '2024-01-01' },
    { id: 'e3', memberId: '3', memberName: '王五', description: '甜品', amount: 80, category: '甜品', createdAt: '2024-01-01' }
  ],
  transferConfirmations: {}
};

const result = calculateSettlement(testActivity);

console.log('=== 最少转账方案 ===');
console.log('转账次数:', result.transferStats.minTransfers.count);
console.log('转账总金额:', result.transferStats.minTransfers.totalAmount);
console.log('转账列表:');
result.transfers.forEach(t => {
  console.log(`  ${t.from} -> ${t.to}: ¥${t.amount.toFixed(2)}`);
});

console.log('');
console.log('=== 按人均平摊方案 ===');
console.log('转账次数:', result.transferStats.perExpense.count);
console.log('转账总金额:', result.transferStats.perExpense.totalAmount);
console.log('转账列表:');
result.perExpenseTransfers.forEach(t => {
  console.log(`  ${t.from} -> ${t.to}: ¥${t.amount.toFixed(2)} (包含${t.expenseCount}笔消费)`);
  if (t.expenses && t.expenses.length > 0) {
    t.expenses.forEach(e => {
      console.log(`    - ${e.description}: ¥${e.amount.toFixed(2)}`);
    });
  }
});

console.log('');
console.log('=== 对比 ===');
const reduction = result.transferStats.perExpense.count - result.transferStats.minTransfers.count;
const reductionPercent = result.transferStats.perExpense.count > 0 
  ? ((reduction / result.transferStats.perExpense.count) * 100).toFixed(1) 
  : 0;
console.log('减少转账次数:', reduction, `(${reductionPercent}%)`);

console.log('');
console.log('=== 验证正确性 ===');
const minTotal = result.transfers.reduce((sum, t) => sum + t.amount, 0);
const perExpenseTotal = result.perExpenseTransfers.reduce((sum, t) => sum + t.amount, 0);
console.log('最少转账总金额:', minTotal.toFixed(2));
console.log('按人均平摊总金额:', perExpenseTotal.toFixed(2));
console.log('总金额是否一致:', Math.abs(minTotal - perExpenseTotal) < 0.01 ? '是 ✓' : '否 ✗');
