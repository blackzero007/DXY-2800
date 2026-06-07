const { getActivityType, getCategories, getCategoryColors } = require('./activityTypes');

function calculateSettlement(activity) {
  const activityType = getActivityType(activity.type);

  switch (activityType.settlementType) {
    case 'daily_groups':
      return calculateDailySettlement(activity);
    case 'custom_ratio':
      return calculateRatioSettlement(activity);
    case 'average':
    default:
      return calculateAverageSettlement(activity);
  }
}

function calculateAverageSettlement(activity) {
  const { members, expenses, transferConfirmations } = activity;
  const memberCount = members.length;
  const categories = getCategories(activity.type);
  const categoryColors = getCategoryColors(activity.type);

  if (memberCount === 0) {
    return {
      totalAmount: 0,
      perPerson: 0,
      memberCount: 0,
      balances: [],
      transfers: [],
      categoryStats: [],
      settlementType: 'average'
    };
  }

  const totalAmount = expenses.reduce((sum, e) => sum + e.amount, 0);
  const perPerson = totalAmount / memberCount;

  const categoryStats = calculateCategoryStats(expenses, totalAmount, categories, categoryColors);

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
      balance: parseFloat(balance.toFixed(2)),
      ratio: member.ratio || 1
    };
  });

  const transfers = calculateMinTransfers(balances, transferConfirmations || {});

  return {
    totalAmount: parseFloat(totalAmount.toFixed(2)),
    perPerson: parseFloat(perPerson.toFixed(2)),
    memberCount,
    balances,
    transfers,
    categoryStats,
    settlementType: 'average'
  };
}

function calculateRatioSettlement(activity) {
  const { members, expenses, transferConfirmations } = activity;
  const categories = getCategories(activity.type);
  const categoryColors = getCategoryColors(activity.type);

  if (members.length === 0) {
    return {
      totalAmount: 0,
      memberCount: 0,
      balances: [],
      transfers: [],
      categoryStats: [],
      settlementType: 'custom_ratio',
      totalRatio: 0
    };
  }

  const totalAmount = expenses.reduce((sum, e) => sum + e.amount, 0);
  const totalRatio = members.reduce((sum, m) => sum + (m.ratio || 1), 0);

  const categoryStats = calculateCategoryStats(expenses, totalAmount, categories, categoryColors);

  const balances = members.map(member => {
    const ratio = member.ratio || 1;
    const ratioShare = totalRatio > 0 ? ratio / totalRatio : 0;
    const shouldPay = totalAmount * ratioShare;
    const paid = expenses
      .filter(e => e.memberId === member.id)
      .reduce((sum, e) => sum + e.amount, 0);
    const balance = paid - shouldPay;

    return {
      memberId: member.id,
      memberName: member.name,
      paid: parseFloat(paid.toFixed(2)),
      shouldPay: parseFloat(shouldPay.toFixed(2)),
      balance: parseFloat(balance.toFixed(2)),
      ratio: ratio,
      ratioShare: parseFloat((ratioShare * 100).toFixed(2))
    };
  });

  const transfers = calculateMinTransfers(balances, transferConfirmations || {});

  return {
    totalAmount: parseFloat(totalAmount.toFixed(2)),
    memberCount: members.length,
    totalRatio: parseFloat(totalRatio.toFixed(2)),
    balances,
    transfers,
    categoryStats,
    settlementType: 'custom_ratio'
  };
}

function calculateDailySettlement(activity) {
  const { members, expenses, transferConfirmations, days } = activity;
  const categories = getCategories(activity.type);
  const categoryColors = getCategoryColors(activity.type);

  if (members.length === 0) {
    return {
      totalAmount: 0,
      perPerson: 0,
      memberCount: 0,
      balances: [],
      transfers: [],
      categoryStats: [],
      dailyStats: [],
      settlementType: 'daily_groups'
    };
  }

  const memberCount = members.length;
  const totalAmount = expenses.reduce((sum, e) => sum + e.amount, 0);
  const perPerson = totalAmount / memberCount;

  const categoryStats = calculateCategoryStats(expenses, totalAmount, categories, categoryColors);

  const dayList = days && days.length > 0 ? days : [{ id: null, name: '未分类' }];
  const dailyStats = dayList.map(day => {
    const dayExpenses = expenses.filter(e => e.dayId === day.id || (day.id === null && !e.dayId));
    const dayTotal = dayExpenses.reduce((sum, e) => sum + e.amount, 0);
    const dayPerPerson = memberCount > 0 ? dayTotal / memberCount : 0;

    return {
      dayId: day.id,
      dayName: day.name,
      dayDate: day.date || null,
      totalAmount: parseFloat(dayTotal.toFixed(2)),
      perPerson: parseFloat(dayPerPerson.toFixed(2)),
      expenseCount: dayExpenses.length,
      categoryStats: calculateCategoryStats(dayExpenses, dayTotal, categories, categoryColors)
    };
  });

  const balances = members.map(member => {
    const paid = expenses
      .filter(e => e.memberId === member.id)
      .reduce((sum, e) => sum + e.amount, 0);
    const balance = paid - perPerson;

    const dailyBalances = dayList.map(day => {
      const dayExpenses = expenses.filter(
        e => e.memberId === member.id && (e.dayId === day.id || (day.id === null && !e.dayId))
      );
      const dayPaid = dayExpenses.reduce((sum, e) => sum + e.amount, 0);
      const dayExpensesAll = expenses.filter(
        e => e.dayId === day.id || (day.id === null && !e.dayId)
      );
      const dayTotal = dayExpensesAll.reduce((sum, e) => sum + e.amount, 0);
      const dayPerPerson = memberCount > 0 ? dayTotal / memberCount : 0;
      const dayBalance = dayPaid - dayPerPerson;

      return {
        dayId: day.id,
        dayName: day.name,
        paid: parseFloat(dayPaid.toFixed(2)),
        shouldPay: parseFloat(dayPerPerson.toFixed(2)),
        balance: parseFloat(dayBalance.toFixed(2))
      };
    });

    return {
      memberId: member.id,
      memberName: member.name,
      paid: parseFloat(paid.toFixed(2)),
      shouldPay: parseFloat(perPerson.toFixed(2)),
      balance: parseFloat(balance.toFixed(2)),
      dailyBalances
    };
  });

  const transfers = calculateMinTransfers(balances, transferConfirmations || {});

  return {
    totalAmount: parseFloat(totalAmount.toFixed(2)),
    perPerson: parseFloat(perPerson.toFixed(2)),
    memberCount,
    balances,
    transfers,
    categoryStats,
    dailyStats,
    settlementType: 'daily_groups'
  };
}

function calculateCategoryStats(expenses, totalAmount, categories, categoryColors) {
  const stats = {};

  categories.forEach(cat => {
    stats[cat] = {
      category: cat,
      amount: 0,
      count: 0,
      percentage: 0,
      color: categoryColors[cat] || '#ccc'
    };
  });

  expenses.forEach(e => {
    const cat = e.category || categories[categories.length - 1] || '其他';
    if (stats[cat]) {
      stats[cat].amount += e.amount;
      stats[cat].count += 1;
    }
  });

  const result = categories.map(cat => {
    const item = stats[cat];
    return {
      category: cat,
      amount: parseFloat(item.amount.toFixed(2)),
      count: item.count,
      percentage: totalAmount > 0 ? parseFloat(((item.amount / totalAmount) * 100).toFixed(2)) : 0,
      color: item.color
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
