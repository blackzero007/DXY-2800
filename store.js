const fs = require('fs');
const path = require('path');

const CATEGORIES = ['餐饮', '酒水', '甜品', '服务费', '其他'];

const DATA_DIR = path.join(__dirname, 'data');
const DINNERS_FILE = path.join(DATA_DIR, 'dinners.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readDinners() {
  ensureDataDir();
  if (!fs.existsSync(DINNERS_FILE)) {
    return {};
  }
  try {
    const content = fs.readFileSync(DINNERS_FILE, 'utf-8');
    return JSON.parse(content);
  } catch (err) {
    return {};
  }
}

function writeDinners(dinners) {
  ensureDataDir();
  fs.writeFileSync(DINNERS_FILE, JSON.stringify(dinners, null, 2), 'utf-8');
}

function generateInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

function createDinner(name, creatorName) {
  const dinners = readDinners();
  let inviteCode;
  do {
    inviteCode = generateInviteCode();
  } while (dinners[inviteCode]);

  const dinner = {
    inviteCode,
    name,
    createdAt: new Date().toISOString(),
    members: [
      {
        id: 'member_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
        name: creatorName,
        isCreator: true,
        joinedAt: new Date().toISOString()
      }
    ],
    expenses: []
  };

  dinners[inviteCode] = dinner;
  writeDinners(dinners);
  return dinner;
}

function getDinner(inviteCode) {
  const dinners = readDinners();
  const dinner = dinners[inviteCode];
  if (!dinner) return null;

  if (dinner.expenses) {
    dinner.expenses.forEach(e => {
      if (!e.category || !CATEGORIES.includes(e.category)) {
        e.category = '其他';
      }
    });
  }

  if (!dinner.transferConfirmations) {
    dinner.transferConfirmations = {};
  }

  return dinner;
}

function joinDinner(inviteCode, memberName) {
  const dinners = readDinners();
  const dinner = dinners[inviteCode];
  if (!dinner) {
    return null;
  }

  const existingMember = dinner.members.find(m => m.name === memberName);
  if (existingMember) {
    return { dinner, member: existingMember, isNew: false };
  }

  const member = {
    id: 'member_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
    name: memberName,
    isCreator: false,
    joinedAt: new Date().toISOString()
  };

  dinner.members.push(member);
  writeDinners(dinners);
  return { dinner, member, isNew: true };
}

function addExpense(inviteCode, memberId, description, amount, category) {
  const dinners = readDinners();
  const dinner = dinners[inviteCode];
  if (!dinner) {
    return null;
  }

  const member = dinner.members.find(m => m.id === memberId);
  if (!member) {
    return null;
  }

  const validCategory = CATEGORIES.includes(category) ? category : '其他';

  const expense = {
    id: 'expense_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
    memberId,
    memberName: member.name,
    description,
    amount: parseFloat(amount),
    category: validCategory,
    createdAt: new Date().toISOString()
  };

  dinner.expenses.push(expense);
  writeDinners(dinners);
  return expense;
}

function deleteExpense(inviteCode, expenseId) {
  const dinners = readDinners();
  const dinner = dinners[inviteCode];
  if (!dinner) {
    return false;
  }

  const initialLength = dinner.expenses.length;
  dinner.expenses = dinner.expenses.filter(e => e.id !== expenseId);

  if (dinner.expenses.length === initialLength) {
    return false;
  }

  writeDinners(dinners);
  return true;
}

function confirmTransfer(inviteCode, transferKey, memberId, memberName) {
  const dinners = readDinners();
  const dinner = dinners[inviteCode];
  if (!dinner) {
    return null;
  }

  if (!dinner.transferConfirmations) {
    dinner.transferConfirmations = {};
  }

  dinner.transferConfirmations[transferKey] = {
    confirmed: true,
    confirmedBy: {
      memberId,
      memberName
    },
    confirmedAt: new Date().toISOString()
  };

  writeDinners(dinners);
  return dinner.transferConfirmations[transferKey];
}

function unconfirmTransfer(inviteCode, transferKey) {
  const dinners = readDinners();
  const dinner = dinners[inviteCode];
  if (!dinner || !dinner.transferConfirmations) {
    return false;
  }

  if (!dinner.transferConfirmations[transferKey]) {
    return false;
  }

  delete dinner.transferConfirmations[transferKey];
  writeDinners(dinners);
  return true;
}

module.exports = {
  createDinner,
  getDinner,
  joinDinner,
  addExpense,
  deleteExpense,
  confirmTransfer,
  unconfirmTransfer
};
