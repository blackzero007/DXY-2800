const { calculateSettlement } = require('./settlement');

console.log('=== 测试人均统计数据修复 ===\n');

// 测试1：全员参与的消费
console.log('--- 测试1：全员参与 ---');
const activity1 = {
  type: 'dinner',
  members: [
    { id: 'm1', name: '张三', ratio: 1 },
    { id: 'm2', name: '李四', ratio: 1 },
    { id: 'm3', name: '王五', ratio: 1 }
  ],
  expenses: [
    {
      id: 'e1',
      memberId: 'm1',
      memberName: '张三',
      description: '餐费',
      amount: 300,
      category: '餐饮',
      participantIds: ['m1', 'm2', 'm3']
    }
  ],
  transferConfirmations: {}
};

const result1 = calculateSettlement(activity1);
console.log('总金额:', result1.totalAmount);
console.log('人均:', result1.perPerson);
console.log('是否部分参与:', result1.hasPartialParticipation);
console.log('最小分摊:', result1.minShare);
console.log('最大分摊:', result1.maxShare);
console.log('预期：全员参与，人均100元，hasPartialParticipation=false');
console.log('');

// 测试2：部分成员参与的消费
console.log('--- 测试2：部分成员参与 ---');
const activity2 = {
  type: 'dinner',
  members: [
    { id: 'm1', name: '张三', ratio: 1 },
    { id: 'm2', name: '李四', ratio: 1 },
    { id: 'm3', name: '王五', ratio: 1 }
  ],
  expenses: [
    {
      id: 'e1',
      memberId: 'm1',
      memberName: '张三',
      description: '餐费',
      amount: 300,
      category: '餐饮',
      participantIds: ['m1', 'm2', 'm3']
    },
    {
      id: 'e2',
      memberId: 'm1',
      memberName: '张三',
      description: '酒水费',
      amount: 100,
      category: '酒水',
      participantIds: ['m1', 'm2']
    }
  ],
  transferConfirmations: {}
};

const result2 = calculateSettlement(activity2);
console.log('总金额:', result2.totalAmount);
console.log('人均(平均值):', result2.perPerson);
console.log('是否部分参与:', result2.hasPartialParticipation);
console.log('最小分摊:', result2.minShare);
console.log('最大分摊:', result2.maxShare);
console.log('预期：部分参与，hasPartialParticipation=true');
console.log('预期：张三分摊 100+50=150元，李四分摊 100+50=150元，王五分摊 100元');
console.log('预期：minShare=100, maxShare=150');
console.log('');

// 测试3：自定义比例 + 部分参与
console.log('--- 测试3：自定义比例 + 部分参与 ---');
const activity3 = {
  type: 'gift',
  members: [
    { id: 'm1', name: '张三', ratio: 2 },
    { id: 'm2', name: '李四', ratio: 1 },
    { id: 'm3', name: '王五', ratio: 1 }
  ],
  expenses: [
    {
      id: 'e1',
      memberId: 'm1',
      memberName: '张三',
      description: '礼物',
      amount: 400,
      category: '礼物',
      participantIds: ['m1', 'm2', 'm3']
    },
    {
      id: 'e2',
      memberId: 'm1',
      memberName: '张三',
      description: '包装费',
      amount: 100,
      category: '包装费',
      participantIds: ['m1', 'm3']
    }
  ],
  transferConfirmations: {}
};

const result3 = calculateSettlement(activity3);
console.log('总金额:', result3.totalAmount);
console.log('人均(平均值):', result3.perPerson);
console.log('是否部分参与:', result3.hasPartialParticipation);
console.log('最小分摊:', result3.minShare);
console.log('最大分摊:', result3.maxShare);
console.log('预期：部分参与，hasPartialParticipation=true');
console.log('预期：礼物400元按比例2:1:1 → 张三200, 李四100, 王五100');
console.log('预期：包装费100元按参与比例2:1 → 张三66.67, 王五33.33');
console.log('预期：张三266.67, 李四100, 王五133.33');
console.log('预期：minShare=100, maxShare=266.67');

console.log('\n=== 个人明细验证 ===');
result3.balances.forEach(b => {
  console.log(`${b.memberName}: 应分摊 ¥${b.shouldPay.toFixed(2)}`);
});
