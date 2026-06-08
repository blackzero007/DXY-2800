let currentDinner = null;
let currentInviteCode = null;
let memberId = localStorage.getItem('memberId');
let memberName = localStorage.getItem('memberName');
let currentQrUrl = '';
let currentCategoryFilter = 'all';
let currentTransferTab = 'minTransfers';
let pieChart = null;
let barChart = null;
let exportImageDataUrl = '';
let editingMemberId = null;

let pollingInterval = null;
const POLLING_INTERVAL = 15000;
let lastMemberIds = [];
let lastExpenseIds = [];
let isFirstLoad = true;
let syncNotificationTimer = null;

const CATEGORIES = ['餐饮', '酒水', '甜品', '服务费', '其他'];
const CATEGORY_COLORS = {
  '餐饮': '#FF6B6B',
  '酒水': '#4ECDC4',
  '甜品': '#FFE66D',
  '服务费': '#95E1D3',
  '其他': '#A8D8EA'
};
const CATEGORY_ICONS = {
  '餐饮': '🍽️',
  '酒水': '🍺',
  '甜品': '🍰',
  '服务费': '💁',
  '其他': '📦'
};

function calculateSettlement(dinner) {
  const { members, expenses, transferConfirmations } = dinner;
  const activeMembers = members.filter(m => !m.isRemoved);
  const memberCount = activeMembers.length;

  if (memberCount === 0) {
    return { 
      totalAmount: 0, 
      perPerson: 0, 
      balances: [], 
      transfers: [], 
      perExpenseTransfers: [],
      transferStats: {
        minTransfers: { count: 0, totalAmount: 0 },
        perExpense: { count: 0, totalAmount: 0 }
      },
      categoryStats: [] 
    };
  }

  const activeExpenses = expenses.filter(e => {
    const member = members.find(m => m.id === e.memberId);
    return member && !member.isRemoved;
  });

  const totalAmount = activeExpenses.reduce((sum, e) => sum + e.amount, 0);
  const perPerson = totalAmount / memberCount;

  const categoryStats = calculateCategoryStats(activeExpenses, totalAmount);

  const balances = activeMembers.map(member => {
    const paid = activeExpenses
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
  const perExpenseTransfers = calculatePerExpenseTransfers(dinner);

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

function calculatePerExpenseTransfers(dinner) {
  const { members: allMembers, expenses, transferConfirmations } = dinner;
  const activeMembers = allMembers.filter(m => !m.isRemoved);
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

    const confirmation = (transferConfirmations || {})[key];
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

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = 'toast show ' + type;
  setTimeout(() => {
    toast.className = 'toast';
  }, 3000);
}

function showSyncNotification(message, type = 'info') {
  let notification = document.getElementById('syncNotification');
  
  if (!notification) {
    notification = document.createElement('div');
    notification.id = 'syncNotification';
    notification.className = 'sync-notification';
    document.body.appendChild(notification);
  }
  
  notification.innerHTML = `<span class="sync-icon">${type === 'member' ? '👥' : type === 'expense' ? '💰' : '🔄'}</span>${message}`;
  notification.className = `sync-notification show ${type}`;
  
  if (syncNotificationTimer) {
    clearTimeout(syncNotificationTimer);
  }
  
  syncNotificationTimer = setTimeout(() => {
    notification.classList.remove('show');
  }, 3000);
}

function updateSyncStatus(isSyncing) {
  let statusEl = document.getElementById('syncStatus');
  
  if (!statusEl) {
    const header = document.querySelector('.detail-header h1');
    if (header) {
      statusEl = document.createElement('span');
      statusEl.id = 'syncStatus';
      statusEl.className = 'sync-status-indicator';
      statusEl.innerHTML = '<span class="sync-status-dot"></span><span class="sync-status-text">实时同步</span>';
      header.parentNode.insertBefore(statusEl, header.nextSibling);
    }
  }
  
  if (statusEl) {
    const dot = statusEl.querySelector('.sync-status-dot');
    const text = statusEl.querySelector('.sync-status-text');
    if (dot) {
      dot.classList.toggle('syncing', isSyncing);
    }
    if (text) {
      text.textContent = isSyncing ? '同步中...' : '实时同步';
    }
  }
}

let undoToastTimer = null;
let undoCountdownTimer = null;
let undoCountdown = 5;
let currentUndoActionType = null;

function showUndoToast(message, actionType) {
  const undoToast = document.getElementById('undoToast');
  const undoText = document.getElementById('undoText');
  const undoCountdownEl = document.getElementById('undoCountdown');
  
  if (undoToastTimer) {
    clearTimeout(undoToastTimer);
  }
  if (undoCountdownTimer) {
    clearInterval(undoCountdownTimer);
  }
  
  currentUndoActionType = actionType;
  undoText.textContent = message;
  undoCountdown = 5;
  undoCountdownEl.textContent = undoCountdown + 's';
  
  undoToast.classList.add('show');
  
  undoCountdownTimer = setInterval(() => {
    undoCountdown--;
    undoCountdownEl.textContent = undoCountdown + 's';
    if (undoCountdown <= 0) {
      clearInterval(undoCountdownTimer);
    }
  }, 1000);
  
  undoToastTimer = setTimeout(() => {
    hideUndoToast();
  }, 5000);
}

function hideUndoToast() {
  const undoToast = document.getElementById('undoToast');
  undoToast.classList.remove('show');
  
  if (undoToastTimer) {
    clearTimeout(undoToastTimer);
    undoToastTimer = null;
  }
  if (undoCountdownTimer) {
    clearInterval(undoCountdownTimer);
    undoCountdownTimer = null;
  }
  currentUndoActionType = null;
}

async function undoLastAction() {
  if (!currentInviteCode) return;
  
  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}/undo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    
    const data = await res.json();
    
    if (!res.ok) {
      showToast(data.error || '撤销失败', 'error');
      return;
    }
    
    hideUndoToast();
    showToast('已撤销', 'success');
    
    loadDinner();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function getUrlParam(name) {
  const params = new URLSearchParams(window.location.search);
  return params.get(name);
}

function goBack() {
  window.location.href = '/';
}

function copyInviteCode() {
  if (!currentInviteCode) return;
  navigator.clipboard.writeText(currentInviteCode).then(() => {
    showToast('邀请码已复制', 'success');
  }).catch(() => {
    showToast('复制失败', 'error');
  });
}

async function loadDinner() {
  currentInviteCode = getUrlParam('code');
  if (!currentInviteCode) {
    showToast('缺少邀请码', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}`);
    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '加载失败', 'error');
      return;
    }

    currentDinner = data;
    
    lastMemberIds = data.members.filter(m => !m.isRemoved).map(m => m.id);
    lastExpenseIds = data.expenses.map(e => e.id);
    isFirstLoad = false;
    
    renderDinner();
    loadSettlement();
    updateSyncStatus(false);

    const isCreated = getUrlParam('created');
    if (isCreated === '1') {
      setTimeout(() => {
        showQrCode();
      }, 500);
    }
    
    startPolling();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function startPolling() {
  if (pollingInterval) return;
  
  pollingInterval = setInterval(() => {
    pollDinnerData();
  }, POLLING_INTERVAL);
  
  document.addEventListener('visibilitychange', handleVisibilityChange);
}

function stopPolling() {
  if (pollingInterval) {
    clearInterval(pollingInterval);
    pollingInterval = null;
  }
  document.removeEventListener('visibilitychange', handleVisibilityChange);
}

function handleVisibilityChange() {
  if (document.hidden) {
    stopPolling();
  } else {
    if (currentInviteCode) {
      pollDinnerData().then(() => {
        startPolling();
      });
    }
  }
}

async function pollDinnerData() {
  if (!currentInviteCode) return;
  
  updateSyncStatus(true);
  
  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}`);
    const data = await res.json();

    if (!res.ok) {
      updateSyncStatus(false);
      return;
    }

    const newMembers = data.members.filter(m => !m.isRemoved);
    const newMemberIds = newMembers.map(m => m.id);
    const newExpenseIds = data.expenses.map(e => e.id);

    const addedMembers = newMembers.filter(m => !lastMemberIds.includes(m.id));
    const removedMembers = lastMemberIds.filter(id => !newMemberIds.includes(id));
    
    const addedExpenses = data.expenses.filter(e => !lastExpenseIds.includes(e.id));
    const removedExpenses = lastExpenseIds.filter(id => !newExpenseIds.includes(id));

    const hasChanges = addedMembers.length > 0 || removedMembers.length > 0 || 
                        addedExpenses.length > 0 || removedExpenses.length > 0;

    if (hasChanges) {
      currentDinner = data;
      renderDinner();
      loadSettlement();
      
      if (addedMembers.length > 0) {
        const names = addedMembers.map(m => m.name).join('、');
        showSyncNotification(`${names} 加入了聚餐`, 'member');
      }
      
      if (addedExpenses.length > 0) {
        const expense = addedExpenses[0];
        if (addedExpenses.length === 1) {
          showSyncNotification(`${expense.memberName} 新增了「${expense.description}」¥${expense.amount.toFixed(2)}`, 'expense');
        } else {
          showSyncNotification(`新增了 ${addedExpenses.length} 条支出记录`, 'expense');
        }
      }
      
      lastMemberIds = newMemberIds;
      lastExpenseIds = newExpenseIds;
    }

    updateSyncStatus(false);
  } catch (err) {
    console.error('轮询数据失败:', err);
    updateSyncStatus(false);
  }
}

function normalizeExpensesCategories() {
  if (!currentDinner || !currentDinner.expenses) return;
  currentDinner.expenses.forEach(e => {
    if (!e.category || !CATEGORIES.includes(e.category)) {
      e.category = '其他';
    }
  });
}

function renderDinner() {
  document.getElementById('dinnerTitle').textContent = currentDinner.name;
  document.getElementById('inviteCodeDisplay').textContent = currentDinner.inviteCode;

  normalizeExpensesCategories();
  renderMembers();
  renderExpenses();
  populatePayerSelect();
}

function renderMembers() {
  const list = document.getElementById('memberList');
  const activeMembers = currentDinner.members.filter(m => !m.isRemoved);
  const removedMembers = currentDinner.members.filter(m => m.isRemoved);
  const totalMembers = activeMembers.length;
  document.getElementById('memberCount').textContent = totalMembers;

  const isCreator = currentDinner.members.some(m => m.id === memberId && m.isCreator);

  if (currentDinner.members.length === 0) {
    list.innerHTML = '<p class="empty">暂无成员</p>';
    return;
  }

  let html = '';

  html += activeMembers.map(m => `
    <div class="member-tag ${m.isCreator ? 'creator' : ''} ${isCreator && !m.isCreator ? 'with-actions' : ''}">
      ${m.isCreator ? '<span class="crown">👑</span>' : ''}
      <span class="member-name">${escapeHtml(m.name)}</span>
      ${isCreator && !m.isCreator ? `
        <span class="member-actions">
          <button class="member-action-btn" onclick="editMemberName('${m.id}')" title="修改昵称">✏️</button>
          <button class="member-action-btn remove" onclick="removeMember('${m.id}')" title="移除成员">🗑️</button>
        </span>
      ` : ''}
    </div>
  `).join('');

  if (removedMembers.length > 0) {
    html += '<div class="removed-members-section">';
    html += '<div class="removed-members-title">已退出成员 (' + removedMembers.length + ')</div>';
    html += removedMembers.map(m => `
      <div class="member-tag removed">
        <span class="member-name">${escapeHtml(m.name)}</span>
        <span class="removed-badge">已退出</span>
      </div>
    `).join('');
    html += '</div>';
  }

  list.innerHTML = html;
}

function renderExpenses() {
  const list = document.getElementById('expenseList');
  const activeMemberIds = currentDinner.members.filter(m => !m.isRemoved).map(m => m.id);
  const activeExpenses = currentDinner.expenses.filter(e => activeMemberIds.includes(e.memberId));
  const total = activeExpenses.reduce((sum, e) => sum + e.amount, 0);
  document.getElementById('totalAmount').textContent = total.toFixed(2);

  let filteredExpenses = currentDinner.expenses;
  if (currentCategoryFilter !== 'all') {
    filteredExpenses = currentDinner.expenses.filter(e => (e.category || '其他') === currentCategoryFilter);
  }

  if (filteredExpenses.length === 0) {
    list.innerHTML = '<p class="empty">暂无支出记录</p>';
    return;
  }

  const sorted = [...filteredExpenses].sort((a, b) =>
    new Date(b.createdAt) - new Date(a.createdAt)
  );

  list.innerHTML = sorted.map(e => {
    const category = e.category || '其他';
    const icon = CATEGORY_ICONS[category] || '📦';
    const isRemovedMember = e.memberRemoved;
    return `
    <div class="expense-item ${isRemovedMember ? 'expense-removed-member' : ''}">
      <div class="expense-info">
        <div class="desc">
          <span class="expense-category-tag" style="background: ${CATEGORY_COLORS[category] || '#ccc'}20; color: ${CATEGORY_COLORS[category] || '#666'}">
            ${icon} ${escapeHtml(category)}
          </span>
          ${escapeHtml(e.description)}
          ${isRemovedMember ? '<span class="expense-removed-tag">已退出</span>' : ''}
        </div>
        <div class="meta">${escapeHtml(e.memberName)} · ${formatDate(e.createdAt)}</div>
      </div>
      <span class="expense-amount">¥${e.amount.toFixed(2)}</span>
      <button class="expense-delete" onclick="deleteExpense('${e.id}')" title="删除">🗑️</button>
    </div>
  `}).join('');
}

function populatePayerSelect() {
  const select = document.getElementById('expensePayer');
  const activeMembers = currentDinner.members.filter(m => !m.isRemoved);
  select.innerHTML = activeMembers.map(m =>
    `<option value="${m.id}" ${m.id === memberId ? 'selected' : ''}>${escapeHtml(m.name)}</option>`
  ).join('');
}

async function loadSettlement() {
  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}/settlement`);
    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '结算计算失败', 'error');
      return;
    }

    renderSettlement(data);
  } catch (err) {
    console.error(err);
  }
}

function renderSettlement(data) {
  document.getElementById('settlementTotal').textContent = data.totalAmount.toFixed(2);
  document.getElementById('settlementPerPerson').textContent = data.perPerson.toFixed(2);
  
  const stats = data.transferStats || {
    minTransfers: { count: data.transfers.length, totalAmount: 0 },
    perExpense: { count: 0, totalAmount: 0 }
  };
  
  document.getElementById('transferCount').textContent = 
    currentTransferTab === 'minTransfers' ? stats.minTransfers.count : stats.perExpense.count;

  document.getElementById('minTransfersBadge').textContent = `${stats.minTransfers.count}笔`;
  document.getElementById('perExpenseBadge').textContent = `${stats.perExpense.count}笔`;

  document.getElementById('compareMinCount').textContent = `${stats.minTransfers.count} 次`;
  document.getElementById('comparePerExpenseCount').textContent = `${stats.perExpense.count} 次`;
  
  const reduction = stats.perExpense.count - stats.minTransfers.count;
  const reductionPercent = stats.perExpense.count > 0 
    ? ((reduction / stats.perExpense.count) * 100).toFixed(1) 
    : 0;
  document.getElementById('compareReduction').textContent = 
    reduction > 0 ? `${reduction} 次 (${reductionPercent}%)` : '无差异';

  renderCategoryStats(data.categoryStats || []);
  renderCharts(data.categoryStats || []);

  const balanceList = document.getElementById('balanceList');
  if (data.balances.length === 0) {
    balanceList.innerHTML = '<p class="empty">暂无数据</p>';
  } else {
    balanceList.innerHTML = data.balances.map(b => {
      const balanceClass = b.balance > 0.01 ? 'positive' : (b.balance < -0.01 ? 'negative' : 'zero');
      const balanceText = b.balance > 0.01
        ? `+¥${b.balance.toFixed(2)} (应收)`
        : (b.balance < -0.01
          ? `-¥${Math.abs(b.balance).toFixed(2)} (应付)`
          : `¥0.00`);
      return `
        <div class="balance-item">
          <span class="name">${escapeHtml(b.memberName)}</span>
          <div class="balance-info">
            <div class="balance-amount ${balanceClass}">${balanceText}</div>
            <div class="paid">已垫付: ¥${b.paid.toFixed(2)}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  const transfers = currentTransferTab === 'minTransfers' 
    ? data.transfers 
    : (data.perExpenseTransfers || []);

  const transferList = document.getElementById('transferList');
  if (transfers.length === 0) {
    transferList.innerHTML = '<p class="empty">暂无转账需求</p>';
    return;
  }

  const totalTransfers = transfers.length;
  const confirmedTransfers = transfers.filter(t => t.confirmed).length;
  const progressPercent = totalTransfers > 0 ? (confirmedTransfers / totalTransfers) * 100 : 0;

  const pendingFromMembers = [...new Set(transfers.filter(t => !t.confirmed).map(t => t.from))];

  const isParticipant = (t) => t.fromId === memberId || t.toId === memberId;

  const totalTransferAmount = transfers.reduce((sum, t) => sum + t.amount, 0);

  transferList.innerHTML = `
    <div class="payment-progress-section">
      <div class="progress-header">
        <span class="progress-title">付款进度</span>
        <span class="progress-text">${confirmedTransfers}/${totalTransfers} 笔已完成</span>
      </div>
      <div class="progress-bar">
        <div class="progress-fill" style="width: ${progressPercent}%"></div>
      </div>
      <div class="transfer-amount-summary">
        <span class="summary-label">转账总金额:</span>
        <span class="summary-value">¥${totalTransferAmount.toFixed(2)}</span>
      </div>
      ${pendingFromMembers.length > 0 ? `
        <div class="pending-info">
          <span class="pending-label">待付款:</span>
          <span class="pending-names">${pendingFromMembers.map(name => escapeHtml(name)).join('、')}</span>
        </div>
      ` : ''}
    </div>
    ${transfers.map(t => `
      <div class="transfer-item ${t.confirmed ? 'confirmed' : ''} ${isParticipant(t) ? 'my-transfer' : ''}">
        <div class="transfer-main">
          <span class="from">${escapeHtml(t.from)}</span>
          <span class="arrow">→</span>
          <span class="to">${escapeHtml(t.to)}</span>
          <span class="amount">¥${t.amount.toFixed(2)}</span>
        </div>
        ${t.expenseCount ? `
          <div class="transfer-detail">
            <span class="detail-label">包含 ${t.expenseCount} 笔消费</span>
          </div>
        ` : ''}
        <div class="transfer-actions">
          ${t.confirmed
            ? `
              <span class="confirmed-badge">
                ✅ 已确认
                ${t.confirmedBy ? `<span class="confirmed-by">(${escapeHtml(t.confirmedBy.memberName)})</span>` : ''}
              </span>
              <button class="btn btn-unconfirm" onclick="unconfirmTransfer('${t.key}')" title="取消确认">撤销</button>
            `
            : `
              <button class="btn btn-confirm" onclick="confirmTransfer('${t.key}')">
                ✓ 确认已付款
              </button>
            `
          }
        </div>
      </div>
    `).join('')}
  `;
}

function switchTransferTab(tab) {
  currentTransferTab = tab;
  
  document.querySelectorAll('.transfer-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });

  if (currentDinner) {
    loadSettlement();
  }
}

async function confirmTransfer(transferKey) {
  if (!memberId || !memberName) {
    showToast('请先加入聚餐', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}/transfers/${transferKey}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memberId,
        memberName
      })
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '确认失败', 'error');
      return;
    }

    loadSettlement();
    showUndoToast('已确认付款，点击撤销', 'confirm_transfer');
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

async function unconfirmTransfer(transferKey) {
  if (!confirm('确定要取消该笔转账的确认吗？')) return;

  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}/transfers/${transferKey}/unconfirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '取消失败', 'error');
      return;
    }

    loadSettlement();
    showUndoToast('已取消确认，点击撤销', 'unconfirm_transfer');
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function renderCategoryStats(categoryStats) {
  const list = document.getElementById('categoryStatsList');
  if (!categoryStats || categoryStats.length === 0) {
    list.innerHTML = '<p class="empty">暂无分类数据</p>';
    return;
  }

  list.innerHTML = categoryStats.map(s => {
    const color = CATEGORY_COLORS[s.category] || '#ccc';
    const icon = CATEGORY_ICONS[s.category] || '📦';
    return `
      <div class="category-stat-item">
        <div class="category-stat-info">
          <span class="category-stat-color" style="background: ${color}"></span>
          <span class="category-stat-name">${icon} ${escapeHtml(s.category)}</span>
        </div>
        <div class="category-stat-detail">
          <span class="category-stat-amount">¥${s.amount.toFixed(2)}</span>
          <span class="category-stat-percentage">${s.percentage.toFixed(1)}%</span>
          <span class="category-stat-count">${s.count}笔</span>
        </div>
      </div>
    `;
  }).join('');
}

function renderCharts(categoryStats) {
  if (!categoryStats || categoryStats.length === 0) {
    if (pieChart) { pieChart.destroy(); pieChart = null; }
    if (barChart) { barChart.destroy(); barChart = null; }
    return;
  }

  const labels = categoryStats.map(s => s.category);
  const data = categoryStats.map(s => s.amount);
  const colors = categoryStats.map(s => CATEGORY_COLORS[s.category] || '#ccc');
  const counts = categoryStats.map(s => s.count);

  const pieCtx = document.getElementById('pieChart').getContext('2d');
  if (pieChart) pieChart.destroy();
  pieChart = new Chart(pieCtx, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{
        data: data,
        backgroundColor: colors,
        borderWidth: 2,
        borderColor: '#fff'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            padding: 15,
            usePointStyle: true,
            font: { size: 12 }
          }
        },
        tooltip: {
          callbacks: {
            label: function(context) {
              const value = context.parsed;
              const total = context.dataset.data.reduce((a, b) => a + b, 0);
              const percentage = ((value / total) * 100).toFixed(1);
              return `${context.label}: ¥${value.toFixed(2)} (${percentage}%)`;
            }
          }
        }
      }
    }
  });

  const barCtx = document.getElementById('barChart').getContext('2d');
  if (barChart) barChart.destroy();
  barChart = new Chart(barCtx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: '金额 (¥)',
        data: data,
        backgroundColor: colors.map(c => c + 'cc'),
        borderColor: colors,
        borderWidth: 2,
        borderRadius: 8
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          callbacks: {
            afterLabel: function(context) {
              const idx = context.dataIndex;
              return `笔数: ${counts[idx]}笔`;
            }
          }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            callback: function(value) {
              return '¥' + value;
            }
          }
        }
      }
    }
  });
}

document.getElementById('expenseForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const description = document.getElementById('expenseDesc').value.trim();
  const amount = parseFloat(document.getElementById('expenseAmount').value);
  const payerId = document.getElementById('expensePayer').value;
  const category = document.getElementById('expenseCategory').value;

  if (!description || isNaN(amount) || amount <= 0 || !payerId) {
    showToast('请填写完整信息', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memberId: payerId,
        description,
        amount,
        category
      })
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '添加失败', 'error');
      return;
    }

    document.getElementById('expenseDesc').value = '';
    document.getElementById('expenseAmount').value = '';

    loadDinner();
    showUndoToast('已添加支出，点击撤销', 'add_expense');
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
});

async function deleteExpense(expenseId) {
  if (!confirm('确定要删除这条支出记录吗？')) return;

  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}/expenses/${expenseId}`, {
      method: 'DELETE'
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '删除失败', 'error');
      return;
    }

    loadDinner();
    showUndoToast('已删除支出，点击撤销', 'delete_expense');
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(text));
  return div.innerHTML;
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now - date;

  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return Math.floor(diff / 60000) + '分钟前';
  if (diff < 86400000) return Math.floor(diff / 3600000) + '小时前';

  return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
}

async function showQrCode() {
  if (!currentInviteCode) return;

  const modal = document.getElementById('qrModal');
  const qrImage = document.getElementById('qrCodeImage');
  const qrUrlEl = document.getElementById('qrUrl');

  modal.style.display = 'flex';
  qrImage.innerHTML = '<p class="empty">加载中...</p>';

  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}/qrcode`);
    const data = await res.json();

    if (!res.ok) {
      qrImage.innerHTML = '<p class="empty">加载失败</p>';
      showToast(data.error || '生成二维码失败', 'error');
      return;
    }

    currentQrUrl = data.inviteUrl;
    qrImage.innerHTML = `<img src="${data.qrCode}" alt="邀请二维码">`;
    qrUrlEl.textContent = data.inviteUrl;
  } catch (err) {
    qrImage.innerHTML = '<p class="empty">加载失败</p>';
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function closeQrModal() {
  document.getElementById('qrModal').style.display = 'none';
}

function copyQrUrl() {
  if (!currentQrUrl) return;
  navigator.clipboard.writeText(currentQrUrl).then(() => {
    showToast('邀请链接已复制', 'success');
  }).catch(() => {
    showToast('复制失败', 'error');
  });
}

window.addEventListener('click', (e) => {
  const modal = document.getElementById('qrModal');
  if (e.target === modal) {
    closeQrModal();
  }
});

let ocrItems = [];
let ocrMerchantName = '';

function showOcrModal() {
  const modal = document.getElementById('ocrModal');
  modal.style.display = 'flex';
  resetOcrModal();
}

function closeOcrModal() {
  document.getElementById('ocrModal').style.display = 'none';
}

function resetOcrModal() {
  ocrItems = [];
  document.getElementById('ocrUploadArea').style.display = 'flex';
  document.getElementById('ocrPreviewArea').style.display = 'none';
  document.getElementById('ocrLoading').style.display = 'none';
  document.getElementById('ocrResultArea').style.display = 'none';
  document.getElementById('ocrFileInput').value = '';
}

function retakePhoto() {
  document.getElementById('ocrUploadArea').style.display = 'flex';
  document.getElementById('ocrPreviewArea').style.display = 'none';
  document.getElementById('ocrResultArea').style.display = 'none';
  document.getElementById('ocrFileInput').value = '';
}

function handleOcrFileSelect(event) {
  const file = event.target.files[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    showToast('请选择图片文件', 'error');
    return;
  }

  const reader = new FileReader();
  reader.onload = function(e) {
    const img = document.getElementById('ocrPreviewImg');
    img.src = e.target.result;

    document.getElementById('ocrUploadArea').style.display = 'none';
    document.getElementById('ocrPreviewArea').style.display = 'block';
    document.getElementById('ocrResultArea').style.display = 'none';

    performOcr(e.target.result);
  };
  reader.readAsDataURL(file);
}

async function performOcr(imageData) {
  document.getElementById('ocrLoading').style.display = 'flex';
  document.getElementById('ocrResultArea').style.display = 'none';

  try {
    const res = await fetch('/api/ocr/receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: imageData })
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '识别失败', 'error');
      document.getElementById('ocrLoading').style.display = 'none';
      return;
    }

    ocrMerchantName = data.merchant || '';
    ocrItems = data.items.map(item => ({
      description: item.description,
      amount: item.amount,
      selected: true,
      category: guessCategory(item.description, data.merchant)
    }));

    renderOcrResults(data);

    document.getElementById('ocrLoading').style.display = 'none';
    document.getElementById('ocrPreviewArea').style.display = 'none';
    document.getElementById('ocrResultArea').style.display = 'block';
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    document.getElementById('ocrLoading').style.display = 'none';
    console.error(err);
  }
}

function renderOcrResults(data) {
  document.getElementById('ocrTotalAmount').textContent = data.total.toFixed(2);
  document.getElementById('ocrMerchant').textContent = data.merchant || '';
  document.getElementById('ocrDate').textContent = data.date || '';

  const itemsList = document.getElementById('ocrItemsList');
  itemsList.innerHTML = ocrItems.map((item, index) => {
    const catColor = CATEGORY_COLORS[item.category] || '#ccc';
    return `
    <div class="ocr-item" data-index="${index}">
      <label class="ocr-item-checkbox">
        <input type="checkbox" ${item.selected ? 'checked' : ''} onchange="toggleOcrItem(${index})">
      </label>
      <div class="ocr-item-info">
        <input type="text" class="ocr-item-desc" value="${escapeHtml(item.description)}" onchange="updateOcrItemDesc(${index}, this.value)">
      </div>
      <div class="ocr-item-category">
        <select class="ocr-item-category-select" onchange="updateOcrItemCategory(${index}, this.value)">
          ${CATEGORIES.map(cat => `
            <option value="${cat}" ${item.category === cat ? 'selected' : ''}>
              ${CATEGORY_ICONS[cat]} ${cat}
            </option>
          `).join('')}
        </select>
      </div>
      <div class="ocr-item-amount">
        <span class="currency">¥</span>
        <input type="number" class="ocr-item-amount-input" step="0.01" min="0.01" value="${item.amount.toFixed(2)}" onchange="updateOcrItemAmount(${index}, this.value)">
      </div>
    </div>
  `}).join('');

  updateOcrTotal();
}

function toggleOcrItem(index) {
  ocrItems[index].selected = !ocrItems[index].selected;
  updateOcrTotal();
}

function updateOcrItemDesc(index, value) {
  ocrItems[index].description = value.trim();
}

function updateOcrItemAmount(index, value) {
  const amount = parseFloat(value);
  if (!isNaN(amount) && amount > 0) {
    ocrItems[index].amount = amount;
    updateOcrTotal();
  }
}

function updateOcrItemCategory(index, value) {
  if (CATEGORIES.includes(value)) {
    ocrItems[index].category = value;
  }
}

function updateOcrTotal() {
  const selectedItems = ocrItems.filter(item => item.selected);
  const total = selectedItems.reduce((sum, item) => sum + item.amount, 0);
  document.getElementById('ocrTotalAmount').textContent = total.toFixed(2);
}

function guessCategory(description, merchant) {
  const desc = description.toLowerCase();
  const merchantLower = (merchant || '').toLowerCase();

  const drinkKeywords = ['可乐', '雪碧', '啤酒', '酒', '奶茶', '咖啡', '茶', '饮料', '果汁', '矿泉水', '牛奶', '水'];
  const dessertKeywords = ['蛋糕', '冰淇淋', '麦旋风', '蛋挞', '派', '布丁', '甜品', '饼干', '巧克力', '糖果', '薯片', '瓜子', '坚果', '麦芬'];
  const foodKeywords = ['饭', '面', '肉', '菜', '堡', '卷', '翅', '腿', '鸡', '牛', '鱼', '虾', '锅', '饺', '包', '馒头', '饼', '肠', '粉', '米', '锅底', '毛肚', '鸭肠', '金针', '土豆', '宽粉', '腰子', '串', '花生', '毛豆'];
  const serviceKeywords = ['服务费', '小料', '茶位费', '配送费', '打包费'];

  if (serviceKeywords.some(k => desc.includes(k))) return '服务费';
  if (dessertKeywords.some(k => desc.includes(k))) return '甜品';
  if (drinkKeywords.some(k => desc.includes(k))) return '酒水';
  if (foodKeywords.some(k => desc.includes(k))) return '餐饮';

  if (merchantLower.includes('茶') || merchantLower.includes('星巴克') || merchantLower.includes('咖啡')) {
    if (drinkKeywords.some(k => desc.includes(k)) || dessertKeywords.some(k => desc.includes(k))) {
      return drinkKeywords.some(k => desc.includes(k)) ? '酒水' : '甜品';
    }
    return '酒水';
  }
  if (merchantLower.includes('超市') || merchantLower.includes('便利店')) return '其他';

  return '餐饮';
}

async function addOcrItemsToExpenses() {
  const selectedItems = ocrItems.filter(item => item.selected && item.description && item.amount > 0);

  if (selectedItems.length === 0) {
    showToast('请至少选择一个项目', 'error');
    return;
  }

  const payerId = document.getElementById('expensePayer').value;
  if (!payerId) {
    showToast('请先选择垫付人', 'error');
    return;
  }

  try {
    for (const item of selectedItems) {
      const category = item.category || guessCategory(item.description, ocrMerchantName);
      const res = await fetch(`/api/dinners/${currentInviteCode}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId: payerId,
          description: item.description,
          amount: item.amount,
          category: category
        })
      });

      if (!res.ok) {
        const data = await res.json();
        showToast(`添加"${item.description}"失败: ${data.error}`, 'error');
        return;
      }
    }

    showToast(`成功添加 ${selectedItems.length} 项支出`, 'success');
    closeOcrModal();
    loadDinner();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function initCategoryFilter() {
  const filterTags = document.querySelectorAll('#categoryFilter .filter-tag');
  filterTags.forEach(tag => {
    tag.addEventListener('click', () => {
      const category = tag.dataset.category;
      currentCategoryFilter = category;
      
      filterTags.forEach(t => t.classList.remove('active'));
      tag.classList.add('active');
      
      renderExpenses();
    });
  });
}

window.addEventListener('click', (e) => {
  const ocrModal = document.getElementById('ocrModal');
  if (e.target === ocrModal) {
    closeOcrModal();
  }
});

document.getElementById('ocrFileInput').addEventListener('change', handleOcrFileSelect);

loadDinner();
initCategoryFilter();

function exportPDF() {
  if (!currentInviteCode) {
    showToast('缺少邀请码', 'error');
    return;
  }
  showToast('正在生成PDF...', 'info');
  window.location.href = `/api/dinners/${currentInviteCode}/export/pdf`;
}

function populateExportReport(dinnerData, settlementData) {
  const dinner = dinnerData;
  const settlement = settlementData;

  document.getElementById('reportDinnerName').textContent = dinner.name;
  document.getElementById('reportInviteCode').textContent = `邀请码: ${dinner.inviteCode}`;
  document.getElementById('reportDate').textContent = `生成时间: ${new Date().toLocaleString('zh-CN')}`;
  document.getElementById('reportFooterInviteCode').textContent = `邀请码: ${dinner.inviteCode}`;

  document.getElementById('reportTotalAmount').textContent = `¥${settlement.totalAmount.toFixed(2)}`;
  document.getElementById('reportPerPerson').textContent = `¥${settlement.perPerson.toFixed(2)}`;
  document.getElementById('reportMemberCount').textContent = `${settlement.memberCount}人`;

  const sortedExpenses = [...dinner.expenses].sort((a, b) =>
    new Date(b.createdAt) - new Date(a.createdAt)
  );

  const expenseListEl = document.getElementById('reportExpenseList');
  if (sortedExpenses.length === 0) {
    expenseListEl.innerHTML = '<div class="report-transfer-empty">暂无支出记录</div>';
  } else {
    expenseListEl.innerHTML = sortedExpenses.map(e => {
      const category = e.category || '其他';
      const icon = CATEGORY_ICONS[category] || '📦';
      const color = CATEGORY_COLORS[category] || '#ccc';
      return `
        <div class="report-expense-item">
          <span class="desc">${escapeHtml(e.description)}</span>
          <span class="category">
            <span class="category-tag" style="background: ${color}20; color: ${color}">
              ${icon} ${escapeHtml(category)}
            </span>
          </span>
          <span class="payer">${escapeHtml(e.memberName)}</span>
          <span class="amount">¥${e.amount.toFixed(2)}</span>
        </div>
      `;
    }).join('');
  }

  const totalAmount = dinner.expenses.reduce((sum, e) => sum + e.amount, 0);
  document.getElementById('reportExpenseTotal').textContent = `¥${totalAmount.toFixed(2)}`;

  const categoryStatsEl = document.getElementById('reportCategoryStats');
  const categoryStats = settlement.categoryStats || [];
  if (categoryStats.length === 0) {
    categoryStatsEl.innerHTML = '<div class="report-transfer-empty">暂无分类数据</div>';
  } else {
    const maxAmount = Math.max(...categoryStats.map(s => s.amount));
    categoryStatsEl.innerHTML = categoryStats.map(s => {
      const color = CATEGORY_COLORS[s.category] || '#ccc';
      const icon = CATEGORY_ICONS[s.category] || '📦';
      const barWidth = maxAmount > 0 ? (s.amount / maxAmount) * 100 : 0;
      return `
        <div class="report-category-item">
          <span class="report-category-color" style="background: ${color}"></span>
          <span class="report-category-name">${icon} ${escapeHtml(s.category)}</span>
          <span class="report-category-bar">
            <span class="report-category-bar-fill" style="width: ${barWidth}%; background: ${color}"></span>
          </span>
          <span class="report-category-amount">¥${s.amount.toFixed(2)}</span>
          <span class="report-category-percentage">${s.percentage.toFixed(1)}%</span>
        </div>
      `;
    }).join('');
  }

  const balanceListEl = document.getElementById('reportBalanceList');
  if (settlement.balances.length === 0) {
    balanceListEl.innerHTML = '<div class="report-transfer-empty">暂无数据</div>';
  } else {
    balanceListEl.innerHTML = settlement.balances.map(b => {
      const isPositive = b.balance > 0.01;
      const isNegative = b.balance < -0.01;
      const balanceClass = isPositive ? 'positive' : (isNegative ? 'negative' : 'zero');
      const balanceText = isPositive
        ? `+¥${b.balance.toFixed(2)} (应收)`
        : (isNegative
          ? `-¥${Math.abs(b.balance).toFixed(2)} (应付)`
          : `¥0.00`);
      return `
        <div class="report-balance-item">
          <div>
            <div class="name">${escapeHtml(b.memberName)}</div>
            <div class="paid">已垫付: ¥${b.paid.toFixed(2)}</div>
          </div>
          <div class="balance ${balanceClass}">${balanceText}</div>
        </div>
      `;
    }).join('');
  }

  const transferListEl = document.getElementById('reportTransferList');
  if (settlement.transfers.length === 0) {
    transferListEl.innerHTML = '<div class="report-transfer-empty">暂无转账需求，账目已平</div>';
  } else {
    transferListEl.innerHTML = settlement.transfers.map(t => `
      <div class="report-transfer-item">
        <span class="from">${escapeHtml(t.from)}</span>
        <span class="arrow">→</span>
        <span class="to">${escapeHtml(t.to)}</span>
        <span class="amount">¥${t.amount.toFixed(2)}</span>
      </div>
    `).join('');
  }
}

function exportImage() {
  if (!currentDinner) {
    showToast('数据加载中，请稍后再试', 'error');
    return;
  }

  const modal = document.getElementById('exportImageModal');
  const container = document.getElementById('exportImageContainer');

  modal.style.display = 'flex';
  container.innerHTML = `
    <div class="export-loading">
      <div class="loading-spinner"></div>
      <p>正在生成图片...</p>
    </div>
  `;
  exportImageDataUrl = '';

  loadAllDataForExport().then(result => {
    if (!result || !result.dinner || !result.settlement) {
      container.innerHTML = `
        <div class="export-loading">
          <p style="color: #e74c3c;">数据加载失败，请稍后重试</p>
        </div>
      `;
      showToast('数据加载失败', 'error');
      return;
    }

    populateExportReport(result.dinner, result.settlement);

    setTimeout(async () => {
      try {
        const reportArea = document.getElementById('exportReportArea');
        const canvas = await html2canvas(reportArea, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#ffffff',
          logging: false,
          width: 600,
        });

        exportImageDataUrl = canvas.toDataURL('image/png');

        container.innerHTML = `
          <img src="${exportImageDataUrl}" alt="结算报表">
        `;
      } catch (err) {
        console.error('生成图片失败:', err);
        container.innerHTML = `
          <div class="export-loading">
            <p style="color: #e74c3c;">生成图片失败，请稍后重试</p>
          </div>
        `;
        showToast('生成图片失败', 'error');
      }
    }, 300);
  }).catch(err => {
    console.error('加载数据失败:', err);
    container.innerHTML = `
      <div class="export-loading">
        <p style="color: #e74c3c;">数据加载失败，请稍后重试</p>
      </div>
    `;
    showToast('数据加载失败', 'error');
  });
}

async function loadAllDataForExport() {
  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}`);
    const dinnerData = await res.json();

    if (!res.ok) {
      return null;
    }

    const settlementData = calculateSettlement(dinnerData);

    return {
      dinner: dinnerData,
      settlement: settlementData
    };
  } catch (err) {
    console.error(err);
    return null;
  }
}

function closeExportImageModal() {
  document.getElementById('exportImageModal').style.display = 'none';
}

function downloadExportImage() {
  if (!exportImageDataUrl) {
    showToast('图片生成中，请稍候', 'error');
    return;
  }

  const link = document.createElement('a');
  link.download = `${currentDinner.name || '结算报表'}_长图.png`;
  link.href = exportImageDataUrl;
  link.click();
  showToast('图片已保存', 'success');
}

let shareCardImageDataUrl = '';
let shareCardQrCodeUrl = '';

function showShareCard() {
  if (!currentDinner) {
    showToast('数据加载中，请稍后再试', 'error');
    return;
  }

  const modal = document.getElementById('shareCardModal');
  const container = document.getElementById('shareCardContainer');

  modal.style.display = 'flex';
  container.innerHTML = `
    <div class="share-loading">
      <div class="loading-spinner"></div>
      <p>正在生成分享卡片...</p>
    </div>
  `;
  shareCardImageDataUrl = '';

  generateShareCard();
}

function closeShareCardModal() {
  document.getElementById('shareCardModal').style.display = 'none';
}

async function generateShareCard() {
  try {
    const qrRes = await fetch(`/api/dinners/${currentInviteCode}/qrcode`);
    const qrData = await qrRes.json();
    
    if (qrRes.ok && qrData.qrCode) {
      shareCardQrCodeUrl = qrData.inviteUrl;
      const qrImg = document.getElementById('shareCardQrCode');
      qrImg.src = qrData.qrCode;
    }

    populateShareCardData();

    setTimeout(async () => {
      try {
        const shareCardArea = document.getElementById('shareCardArea');
        const canvas = await html2canvas(shareCardArea, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#ffffff',
          logging: false,
          width: 360,
        });

        shareCardImageDataUrl = canvas.toDataURL('image/png');

        const container = document.getElementById('shareCardContainer');
        container.innerHTML = `
          <img src="${shareCardImageDataUrl}" alt="分享卡片">
        `;
      } catch (err) {
        console.error('生成分享卡片失败:', err);
        showShareCardError();
      }
    }, 500);
  } catch (err) {
    console.error('加载二维码失败:', err);
    showShareCardError();
  }
}

function showShareCardError() {
  const container = document.getElementById('shareCardContainer');
  container.innerHTML = `
    <div class="share-loading">
      <p style="color: #e74c3c;">生成分享卡片失败，请稍后重试</p>
    </div>
  `;
  showToast('生成分享卡片失败', 'error');
}

function populateShareCardData() {
  const creator = currentDinner.members.find(m => m.isCreator);
  
  document.getElementById('shareCardTitle').textContent = currentDinner.name;
  document.getElementById('shareCardInviteCode').textContent = currentDinner.inviteCode;
  document.getElementById('shareCardCreator').textContent = creator ? creator.name : '创建者';

  const avatarEl = document.getElementById('shareCardAvatar');
  if (creator && creator.name) {
    const firstChar = creator.name.charAt(0);
    avatarEl.textContent = firstChar;
  } else {
    avatarEl.textContent = '👤';
  }

  const totalAmount = currentDinner.expenses.reduce((sum, e) => sum + e.amount, 0);
  const memberCount = currentDinner.members.length;
  const perPerson = memberCount > 0 ? totalAmount / memberCount : 0;

  document.getElementById('shareCardTotal').textContent = `¥${totalAmount.toFixed(2)}`;
  document.getElementById('shareCardPerPerson').textContent = `¥${perPerson.toFixed(2)}`;
  document.getElementById('shareCardMemberCount').textContent = `${memberCount}人`;
}

function shareToWeChat() {
  if (!shareCardImageDataUrl) {
    showToast('分享卡片生成中，请稍候', 'error');
    return;
  }
  
  if (isWeChatBrowser()) {
    showToast('请长按图片保存后分享', 'info');
  } else {
    downloadShareImage();
    showToast('图片已保存，请在微信中分享', 'success');
  }
}

function shareToQQ() {
  if (!shareCardImageDataUrl) {
    showToast('分享卡片生成中，请稍候', 'error');
    return;
  }

  const shareUrl = shareCardQrCodeUrl || window.location.href;
  const title = `${currentDinner.name} - 聚餐AA制分账`;
  const summary = '快来加入聚餐，一起轻松AA！';
  
  const qqShareUrl = `http://connect.qq.com/widget/shareqq/index.html?url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(title)}&summary=${encodeURIComponent(summary)}&desc=${encodeURIComponent(summary)}`;
  
  window.open(qqShareUrl, '_blank', 'width=600,height=500');
}

function shareToWeibo() {
  if (!shareCardImageDataUrl) {
    showToast('分享卡片生成中，请稍候', 'error');
    return;
  }

  const shareUrl = shareCardQrCodeUrl || window.location.href;
  const title = `${currentDinner.name} - 聚餐AA制分账工具`;
  
  const weiboShareUrl = `https://service.weibo.com/share/share.php?url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(title)}&pic=${encodeURIComponent(shareCardImageDataUrl)}`;
  
  window.open(weiboShareUrl, '_blank', 'width=600,height=500');
}

async function copyShareImage() {
  if (!shareCardImageDataUrl) {
    showToast('分享卡片生成中，请稍候', 'error');
    return;
  }

  try {
    const response = await fetch(shareCardImageDataUrl);
    const blob = await response.blob();
    
    if (navigator.clipboard && navigator.clipboard.write) {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob })
      ]);
      showToast('图片已复制到剪贴板', 'success');
    } else {
      showToast('您的浏览器不支持复制图片，请保存图片后手动分享', 'error');
    }
  } catch (err) {
    console.error('复制图片失败:', err);
    showToast('复制图片失败，请保存图片后手动分享', 'error');
  }
}

function copyShareLink() {
  const shareUrl = shareCardQrCodeUrl || window.location.href;
  
  navigator.clipboard.writeText(shareUrl).then(() => {
    showToast('分享链接已复制', 'success');
  }).catch(() => {
    showToast('复制失败，请手动复制', 'error');
  });
}

function downloadShareImage() {
  if (!shareCardImageDataUrl) {
    showToast('分享卡片生成中，请稍候', 'error');
    return;
  }

  const link = document.createElement('a');
  link.download = `${currentDinner.name || '聚餐分享'}_卡片.png`;
  link.href = shareCardImageDataUrl;
  link.click();
  showToast('图片已保存', 'success');
}

function isWeChatBrowser() {
  const ua = navigator.userAgent.toLowerCase();
  return ua.match(/MicroMessenger/i) && ua.match(/MicroMessenger/i)[0] === 'micromessenger';
}

function editMemberName(memberId) {
  const member = currentDinner.members.find(m => m.id === memberId);
  if (!member) return;

  editingMemberId = memberId;
  document.getElementById('editMemberName').value = member.name;
  document.getElementById('editMemberModal').style.display = 'flex';
  setTimeout(() => {
    document.getElementById('editMemberName').focus();
    document.getElementById('editMemberName').select();
  }, 100);
}

function closeEditMemberModal() {
  document.getElementById('editMemberModal').style.display = 'none';
  editingMemberId = null;
}

async function saveMemberName() {
  if (!editingMemberId) return;

  const newName = document.getElementById('editMemberName').value.trim();
  if (!newName) {
    showToast('昵称不能为空', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}/members/${editingMemberId}/name`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newName,
        operatorMemberId: memberId
      })
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '修改失败', 'error');
      return;
    }

    showToast('昵称已修改', 'success');
    closeEditMemberModal();
    loadDinner();
    loadSettlement();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

async function removeMember(targetMemberId) {
  const member = currentDinner.members.find(m => m.id === targetMemberId);
  if (!member) return;

  const expenseCount = currentDinner.expenses.filter(e => e.memberId === targetMemberId).length;
  let confirmMsg = `确定要移除成员「${member.name}」吗？`;
  if (expenseCount > 0) {
    confirmMsg += `\n\n该成员有 ${expenseCount} 条消费记录，移除后消费记录将保留并标记为"已退出"，结算会自动重新计算。`;
  }

  if (!confirm(confirmMsg)) return;

  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}/members/${targetMemberId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        operatorMemberId: memberId
      })
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '移除失败', 'error');
      return;
    }

    showToast('成员已移除', 'success');
    loadDinner();
    loadSettlement();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

window.addEventListener('click', (e) => {
  const exportModal = document.getElementById('exportImageModal');
  if (e.target === exportModal) {
    closeExportImageModal();
  }
  
  const shareModal = document.getElementById('shareCardModal');
  if (e.target === shareModal) {
    closeShareCardModal();
  }

  const editMemberModal = document.getElementById('editMemberModal');
  if (e.target === editMemberModal) {
    closeEditMemberModal();
  }
});

window.addEventListener('beforeunload', () => {
  stopPolling();
});
