const CATEGORIES = ['餐饮', '酒水', '甜品', '服务费', '其他'];

function calculateSettlement(dinner) {
  const { members, expenses, transferConfirmations } = dinner;
  const memberCount = members.length;

  if (memberCount === 0) {
    return { totalAmount: 0, perPerson: 0, balances: [], transfers: [], categoryStats: [] };
  }

  const totalAmount = expenses.reduce((sum, e) => sum + e.amount, 0);
  const perPerson = totalAmount / memberCount;

  const categoryStats = calculateCategoryStats(expenses, totalAmount);

  const balances = members.map(member => {
    const paid = expenses
      .filter(e => e.memberId === member.id)
      .reduce((sum, e) => sum + e.amount, 0);
    const balance = paid - perPerson;
    return {
      memberId: member.id,
      memberName: member.name,
      paid: parseFloat(paid.toFixed(2)),
      shouldPay: parseFloat(perPerson.toFixed(2)),
      balance: parseFloat(balance.toFixed(2))
    };
  });

  const transfers = calculateMinTransfers(balances, transferConfirmations || {});

  return {
    totalAmount: parseFloat(totalAmount.toFixed(2)),
    perPerson: parseFloat(perPerson.toFixed(2)),
    memberCount,
    balances,
    transfers,
    categoryStats
  };
}

function calculateCategoryStats(expenses, totalAmount) {
  const stats = {};
  
  CATEGORIES.forEach(cat => {
    stats[cat] = {
      category: cat,
      amount: 0,
      count: 0,
      percentage: 0
    };
  });

  expenses.forEach(e => {
    const cat = e.category || '其他';
    if (stats[cat]) {
      stats[cat].amount += e.amount;
      stats[cat].count += 1;
    }
  });

  const result = CATEGORIES.map(cat => {
    const item = stats[cat];
    return {
      category: cat,
      amount: parseFloat(item.amount.toFixed(2)),
      count: item.count,
      percentage: totalAmount > 0 ? parseFloat(((item.amount / totalAmount) * 100).toFixed(2)) : 0
    };
  }).filter(s => s.amount > 0 || s.count > 0);

  result.sort((a, b) => b.amount - a.amount);

  return result;
}

function calculateMinTransfers(balances, confirmations = {}) {
  const debtors = [];
  const creditors = [];

  for (const b of balances) {
    const rounded = Math.round(b.balance * 100) / 100;
    if (rounded < -0.01) {
      debtors.push({ ...b, balance: Math.abs(rounded) });
    } else if (rounded > 0.01) {
      creditors.push({ ...b, balance: rounded });
    }
  }

  debtors.sort((a, b) => b.balance - a.balance);
  creditors.sort((a, b) => b.balance - a.balance);

  const transfers = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const amount = Math.min(debtor.balance, creditor.balance);

    if (amount > 0.01) {
      const transferKey = `${debtor.memberId}_${creditor.memberId}`;
      const confirmation = confirmations[transferKey];
      transfers.push({
        key: transferKey,
        from: debtor.memberName,
        fromId: debtor.memberId,
        to: creditor.memberName,
        toId: creditor.memberId,
        amount: parseFloat(amount.toFixed(2)),
        confirmed: confirmation ? confirmation.confirmed : false,
        confirmedBy: confirmation ? confirmation.confirmedBy : null,
        confirmedAt: confirmation ? confirmation.confirmedAt : null
      });
    }

    debtor.balance -= amount;
    creditor.balance -= amount;

    if (debtor.balance < 0.01) i++;
    if (creditor.balance < 0.01) j++;
  }

  return transfers;
}

module.exports = { calculateSettlement };
