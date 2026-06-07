function calculateSettlement(dinner) {
  const { members, expenses } = dinner;
  const memberCount = members.length;

  if (memberCount === 0) {
    return { totalAmount: 0, perPerson: 0, balances: [], transfers: [] };
  }

  const totalAmount = expenses.reduce((sum, e) => sum + e.amount, 0);
  const perPerson = totalAmount / memberCount;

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

  const transfers = calculateMinTransfers(balances);

  return {
    totalAmount: parseFloat(totalAmount.toFixed(2)),
    perPerson: parseFloat(perPerson.toFixed(2)),
    memberCount,
    balances,
    transfers
  };
}

function calculateMinTransfers(balances) {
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
      transfers.push({
        from: debtor.memberName,
        fromId: debtor.memberId,
        to: creditor.memberName,
        toId: creditor.memberId,
        amount: parseFloat(amount.toFixed(2))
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
