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
  const { members: allMembers, expenses: allExpenses, transferConfirmations } = activity;
  const members = allMembers.filter(m => !m.isRemoved);
  const memberCount = members.length;
  const expenses = allExpenses.filter(e => {
    const member = allMembers.find(m => m.id === e.memberId);
    return member && !member.isRemoved;
  });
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
      settlementType: 'average',
      hasPartialParticipation: false,
      minShare: 0,
      maxShare: 0
    };
  }

  const totalAmount = expenses.reduce((sum, e) => sum + e.amount, 0);

  const memberShares = {};
  members.forEach(m => {
    memberShares[m.id] = 0;
  });

  let hasPartialParticipation = false;
  expenses.forEach(expense => {
    const participantIds = expense.participantIds && expense.participantIds.length > 0
      ? expense.participantIds
      : members.map(m => m.id);
    
    const validParticipants = participantIds.filter(pid => 
      members.some(m => m.id === pid)
    );
    
    if (validParticipants.length === 0) return;
    
    if (validParticipants.length < memberCount) {
      hasPartialParticipation = true;
    }
    
    const sharePerPerson = expense.amount / validParticipants.length;
    validParticipants.forEach(pid => {
      memberShares[pid] += sharePerPerson;
    });
  });

  const categoryStats = calculateCategoryStats(expenses, totalAmount, categories, categoryColors);

  const balances = members.map(member => {
    const paid = expenses
      .filter(e => e.memberId === member.id)
      .reduce((sum, e) => sum + e.amount, 0);
    const shouldPay = memberShares[member.id] || 0;
    const balance = paid - shouldPay;
    return {
      memberId: member.id,
      memberName: member.name,
      paid: parseFloat(paid.toFixed(2)),
      shouldPay: parseFloat(shouldPay.toFixed(2)),
      balance: parseFloat(balance.toFixed(2)),
      ratio: member.ratio || 1
    };
  });

  const transfers = calculateMinTransfers(balances, transferConfirmations || {});
  const perExpenseTransfers = calculatePerExpenseTransfers(members, expenses, allMembers, transferConfirmations || {});

  const perPerson = memberCount > 0 ? totalAmount / memberCount : 0;
  
  const shareValues = Object.values(memberShares);
  const minShare = shareValues.length > 0 ? Math.min(...shareValues) : 0;
  const maxShare = shareValues.length > 0 ? Math.max(...shareValues) : 0;

  const totalTransferAmount = transfers.reduce((sum, t) => sum + t.amount, 0);
  const perExpenseTotalAmount = perExpenseTransfers.reduce((sum, t) => sum + t.amount, 0);

  return {
    totalAmount: parseFloat(totalAmount.toFixed(2)),
    perPerson: parseFloat(perPerson.toFixed(2)),
    memberCount,
    balances,
    transfers,
    perExpenseTransfers,
    transferStats: {
      minTransfers: {
        count: transfers.length,
        totalAmount: parseFloat(totalTransferAmount.toFixed(2))
      },
      perExpense: {
        count: perExpenseTransfers.length,
        totalAmount: parseFloat(perExpenseTotalAmount.toFixed(2))
      }
    },
    categoryStats,
    settlementType: 'average',
    hasPartialParticipation,
    minShare: parseFloat(minShare.toFixed(2)),
    maxShare: parseFloat(maxShare.toFixed(2))
  };
}

function calculateRatioSettlement(activity) {
  const { members: allMembers, expenses: allExpenses, transferConfirmations } = activity;
  const members = allMembers.filter(m => !m.isRemoved);
  const memberCount = members.length;
  const expenses = allExpenses.filter(e => {
    const member = allMembers.find(m => m.id === e.memberId);
    return member && !member.isRemoved;
  });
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
      settlementType: 'custom_ratio',
      totalRatio: 0,
      hasPartialParticipation: false,
      minShare: 0,
      maxShare: 0
    };
  }

  const totalAmount = expenses.reduce((sum, e) => sum + e.amount, 0);
  const totalRatio = members.reduce((sum, m) => sum + (m.ratio || 1), 0);

  const memberShares = {};
  members.forEach(m => {
    memberShares[m.id] = 0;
  });

  let hasPartialParticipation = false;
  expenses.forEach(expense => {
    const participantIds = expense.participantIds && expense.participantIds.length > 0
      ? expense.participantIds
      : members.map(m => m.id);
    
    const validParticipants = participantIds.filter(pid => 
      members.some(m => m.id === pid)
    );
    
    if (validParticipants.length === 0) return;
    
    if (validParticipants.length < memberCount) {
      hasPartialParticipation = true;
    }
    
    const participantsTotalRatio = validParticipants.reduce((sum, pid) => {
      const member = members.find(m => m.id === pid);
      return sum + (member ? (member.ratio || 1) : 0);
    }, 0);
    
    if (participantsTotalRatio <= 0) return;
    
    validParticipants.forEach(pid => {
      const member = members.find(m => m.id === pid);
      const ratio = member ? (member.ratio || 1) : 0;
      const share = expense.amount * (ratio / participantsTotalRatio);
      memberShares[pid] += share;
    });
  });

  const categoryStats = calculateCategoryStats(expenses, totalAmount, categories, categoryColors);

  const balances = members.map(member => {
    const ratio = member.ratio || 1;
    const ratioShare = totalRatio > 0 ? ratio / totalRatio : 0;
    const shouldPay = memberShares[member.id] || 0;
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
  const perExpenseTransfers = calculatePerExpenseTransfers(members, expenses, allMembers, transferConfirmations || {});

  const perPerson = memberCount > 0 ? totalAmount / memberCount : 0;
  
  const shareValues = Object.values(memberShares);
  const minShare = shareValues.length > 0 ? Math.min(...shareValues) : 0;
  const maxShare = shareValues.length > 0 ? Math.max(...shareValues) : 0;

  const totalTransferAmount = transfers.reduce((sum, t) => sum + t.amount, 0);
  const perExpenseTotalAmount = perExpenseTransfers.reduce((sum, t) => sum + t.amount, 0);

  return {
    totalAmount: parseFloat(totalAmount.toFixed(2)),
    perPerson: parseFloat(perPerson.toFixed(2)),
    memberCount,
    totalRatio: parseFloat(totalRatio.toFixed(2)),
    balances,
    transfers,
    perExpenseTransfers,
    transferStats: {
      minTransfers: {
        count: transfers.length,
        totalAmount: parseFloat(totalTransferAmount.toFixed(2))
      },
      perExpense: {
        count: perExpenseTransfers.length,
        totalAmount: parseFloat(perExpenseTotalAmount.toFixed(2))
      }
    },
    categoryStats,
    settlementType: 'custom_ratio',
    hasPartialParticipation,
    minShare: parseFloat(minShare.toFixed(2)),
    maxShare: parseFloat(maxShare.toFixed(2))
  };
}

function calculateDailySettlement(activity) {
  const { members: allMembers, expenses: allExpenses, transferConfirmations, days } = activity;
  const members = allMembers.filter(m => !m.isRemoved);
  const expenses = allExpenses.filter(e => {
    const member = allMembers.find(m => m.id === e.memberId);
    return member && !member.isRemoved;
  });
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
      settlementType: 'daily_groups',
      hasPartialParticipation: false,
      minShare: 0,
      maxShare: 0
    };
  }

  const memberCount = members.length;
  const totalAmount = expenses.reduce((sum, e) => sum + e.amount, 0);

  const memberShares = {};
  members.forEach(m => {
    memberShares[m.id] = 0;
  });

  let hasPartialParticipation = false;
  expenses.forEach(expense => {
    const participantIds = expense.participantIds && expense.participantIds.length > 0
      ? expense.participantIds
      : members.map(m => m.id);
    
    const validParticipants = participantIds.filter(pid => 
      members.some(m => m.id === pid)
    );
    
    if (validParticipants.length === 0) return;
    
    if (validParticipants.length < memberCount) {
      hasPartialParticipation = true;
    }
    
    const sharePerPerson = expense.amount / validParticipants.length;
    validParticipants.forEach(pid => {
      memberShares[pid] += sharePerPerson;
    });
  });

  const categoryStats = calculateCategoryStats(expenses, totalAmount, categories, categoryColors);

  const dayList = days && days.length > 0 ? days : [{ id: null, name: '未分类' }];
  const dailyStats = dayList.map(day => {
    const dayExpenses = expenses.filter(e => e.dayId === day.id || (day.id === null && !e.dayId));
    const dayTotal = dayExpenses.reduce((sum, e) => sum + e.amount, 0);
    const dayPerPerson = memberCount > 0 ? dayTotal / memberCount : 0;
    
    const dayMemberShares = {};
    members.forEach(m => {
      dayMemberShares[m.id] = 0;
    });
    
    let dayHasPartial = false;
    dayExpenses.forEach(expense => {
      const participantIds = expense.participantIds && expense.participantIds.length > 0
        ? expense.participantIds
        : members.map(m => m.id);
      
      const validParticipants = participantIds.filter(pid => 
        members.some(m => m.id === pid)
      );
      
      if (validParticipants.length === 0) return;
      
      if (validParticipants.length < memberCount) {
        dayHasPartial = true;
      }
      
      const sharePerPerson = expense.amount / validParticipants.length;
      validParticipants.forEach(pid => {
        dayMemberShares[pid] += sharePerPerson;
      });
    });
    
    const dayShareValues = Object.values(dayMemberShares);
    const dayMinShare = dayShareValues.length > 0 ? Math.min(...dayShareValues) : 0;
    const dayMaxShare = dayShareValues.length > 0 ? Math.max(...dayShareValues) : 0;

    return {
      dayId: day.id,
      dayName: day.name,
      dayDate: day.date || null,
      totalAmount: parseFloat(dayTotal.toFixed(2)),
      perPerson: parseFloat(dayPerPerson.toFixed(2)),
      expenseCount: dayExpenses.length,
      categoryStats: calculateCategoryStats(dayExpenses, dayTotal, categories, categoryColors),
      hasPartialParticipation: dayHasPartial,
      minShare: parseFloat(dayMinShare.toFixed(2)),
      maxShare: parseFloat(dayMaxShare.toFixed(2))
    };
  });

  const balances = members.map(member => {
    const paid = expenses
      .filter(e => e.memberId === member.id)
      .reduce((sum, e) => sum + e.amount, 0);
    const shouldPay = memberShares[member.id] || 0;
    const balance = paid - shouldPay;

    const dailyBalances = dayList.map(day => {
      const dayExpenses = expenses.filter(
        e => e.memberId === member.id && (e.dayId === day.id || (day.id === null && !e.dayId))
      );
      const dayPaid = dayExpenses.reduce((sum, e) => sum + e.amount, 0);
      
      const dayAllExpenses = expenses.filter(
        e => e.dayId === day.id || (day.id === null && !e.dayId)
      );
      
      const dayMemberShares = {};
      members.forEach(m => {
        dayMemberShares[m.id] = 0;
      });
      
      dayAllExpenses.forEach(expense => {
        const participantIds = expense.participantIds && expense.participantIds.length > 0
          ? expense.participantIds
          : members.map(m => m.id);
        
        const validParticipants = participantIds.filter(pid => 
          members.some(m => m.id === pid)
        );
        
        if (validParticipants.length === 0) return;
        
        const sharePerPerson = expense.amount / validParticipants.length;
        validParticipants.forEach(pid => {
          dayMemberShares[pid] += sharePerPerson;
        });
      });
      
      const dayShouldPay = dayMemberShares[member.id] || 0;
      const dayBalance = dayPaid - dayShouldPay;

      return {
        dayId: day.id,
        dayName: day.name,
        paid: parseFloat(dayPaid.toFixed(2)),
        shouldPay: parseFloat(dayShouldPay.toFixed(2)),
        balance: parseFloat(dayBalance.toFixed(2))
      };
    });

    return {
      memberId: member.id,
      memberName: member.name,
      paid: parseFloat(paid.toFixed(2)),
      shouldPay: parseFloat(shouldPay.toFixed(2)),
      balance: parseFloat(balance.toFixed(2)),
      dailyBalances
    };
  });

  const transfers = calculateMinTransfers(balances, transferConfirmations || {});
  const perExpenseTransfers = calculatePerExpenseTransfers(members, expenses, allMembers, transferConfirmations || {});

  const perPerson = memberCount > 0 ? totalAmount / memberCount : 0;
  
  const shareValues = Object.values(memberShares);
  const minShare = shareValues.length > 0 ? Math.min(...shareValues) : 0;
  const maxShare = shareValues.length > 0 ? Math.max(...shareValues) : 0;

  const totalTransferAmount = transfers.reduce((sum, t) => sum + t.amount, 0);
  const perExpenseTotalAmount = perExpenseTransfers.reduce((sum, t) => sum + t.amount, 0);

  return {
    totalAmount: parseFloat(totalAmount.toFixed(2)),
    perPerson: parseFloat(perPerson.toFixed(2)),
    memberCount,
    balances,
    transfers,
    perExpenseTransfers,
    transferStats: {
      minTransfers: {
        count: transfers.length,
        totalAmount: parseFloat(totalTransferAmount.toFixed(2))
      },
      perExpense: {
        count: perExpenseTransfers.length,
        totalAmount: parseFloat(perExpenseTotalAmount.toFixed(2))
      }
    },
    categoryStats,
    dailyStats,
    settlementType: 'daily_groups',
    hasPartialParticipation,
    minShare: parseFloat(minShare.toFixed(2)),
    maxShare: parseFloat(maxShare.toFixed(2))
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

function calculatePerExpenseTransfers(members, expenses, allMembers, confirmations = {}) {
  const activeMembers = members.filter(m => !m.isRemoved);
  const activeExpenses = expenses.filter(e => {
    const member = allMembers.find(m => m.id === e.memberId);
    return member && !member.isRemoved;
  });

  const transferMap = new Map();

  activeExpenses.forEach(expense => {
    const participantIds = expense.participantIds && expense.participantIds.length > 0
      ? expense.participantIds
      : activeMembers.map(m => m.id);

    const validParticipants = participantIds.filter(pid =>
      activeMembers.some(m => m.id === pid)
    );

    if (validParticipants.length === 0) return;

    const sharePerPerson = expense.amount / validParticipants.length;
    const payerId = expense.memberId;
    const payer = allMembers.find(m => m.id === payerId);
    if (!payer) return;

    validParticipants.forEach(pid => {
      if (pid === payerId) return;

      const key = `${pid}_${payerId}`;
      const existing = transferMap.get(key) || {
        fromId: pid,
        toId: payerId,
        amount: 0,
        expenses: []
      };

      existing.amount += sharePerPerson;
      existing.expenses.push({
        id: expense.id,
        description: expense.description,
        amount: parseFloat(sharePerPerson.toFixed(2)),
        totalAmount: expense.amount
      });

      transferMap.set(key, existing);
    });
  });

  const transfers = [];
  for (const [key, value] of transferMap.entries()) {
    const fromMember = allMembers.find(m => m.id === value.fromId);
    const toMember = allMembers.find(m => m.id === value.toId);

    if (!fromMember || !toMember) continue;

    const amount = parseFloat(value.amount.toFixed(2));
    if (amount <= 0.01) continue;

    const confirmation = confirmations[key];
    transfers.push({
      key: key,
      from: fromMember.name,
      fromId: value.fromId,
      to: toMember.name,
      toId: value.toId,
      amount: amount,
      expenseCount: value.expenses.length,
      expenses: value.expenses,
      confirmed: confirmation ? confirmation.confirmed : false,
      confirmedBy: confirmation ? confirmation.confirmedBy : null,
      confirmedAt: confirmation ? confirmation.confirmedAt : null
    });
  }

  transfers.sort((a, b) => b.amount - a.amount);

  return transfers;
}

module.exports = { calculateSettlement };
