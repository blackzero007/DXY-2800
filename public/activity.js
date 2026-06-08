let currentActivity = null;
let currentActivityType = null;
let currentInviteCode = null;
let memberId = localStorage.getItem('memberId');
let memberName = localStorage.getItem('memberName');
let currentQrUrl = '';
let currentCategoryFilter = 'all';
let currentDayFilter = 'all';
let currentTransferTab = 'minTransfers';
let searchKeyword = '';
let startDate = '';
let endDate = '';
let sortOrder = 'date-desc';
let pieChart = null;
let barChart = null;
let exportImageDataUrl = '';
let ocrItems = [];
let ocrMerchantName = '';
let reminderSettings = null;
let reminderCheckInterval = null;
let lastReminderDate = null;
let editingMemberId = null;

let CATEGORIES = [];
let CATEGORY_COLORS = {};
let CATEGORY_ICONS = {};

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = 'toast show ' + type;
  setTimeout(() => {
    toast.className = 'toast';
  }, 3000);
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
    const res = await fetch(`/api/activities/${currentInviteCode}/undo`, {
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
    
    loadActivity();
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

function escapeHtml(text) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(text));
  return div.innerHTML;
}

function addToActivityHistory(inviteCode, activityInfo = {}) {
  try {
    let history = getActivityHistory();
    const existingIndex = history.findIndex(item => 
      (typeof item === 'string' ? item : item.code) === inviteCode
    );
    
    let existingItem = null;
    if (existingIndex !== -1) {
      existingItem = history[existingIndex];
      history.splice(existingIndex, 1);
    }
    
    const currentMemberId = localStorage.getItem('memberId');
    const currentMemberName = localStorage.getItem('memberName');
    
    const historyItem = {
      code: inviteCode,
      name: activityInfo.name || (existingItem && existingItem.name) || '',
      type: activityInfo.type || (existingItem && existingItem.type) || '',
      typeIcon: activityInfo.typeIcon || (existingItem && existingItem.typeIcon) || '',
      typeName: activityInfo.typeName || (existingItem && existingItem.typeName) || '',
      memberId: activityInfo.memberId || currentMemberId || (existingItem && existingItem.memberId) || '',
      memberName: activityInfo.memberName || currentMemberName || (existingItem && existingItem.memberName) || '',
      lastVisited: Date.now()
    };
    
    history.unshift(historyItem);
    history = history.slice(0, 20);
    localStorage.setItem('activityHistory', JSON.stringify(history));
  } catch (e) {
    console.error('保存活动历史失败:', e);
  }
}

function getActivityHistory() {
  try {
    const raw = localStorage.getItem('activityHistory') || '[]';
    const history = JSON.parse(raw);
    return history.map(item => {
      if (typeof item === 'string') {
        return { code: item, name: '', type: '', memberId: '', memberName: '', lastVisited: 0 };
      }
      return item;
    });
  } catch (e) {
    return [];
  }
}

function getActivityMemberInfo(inviteCode) {
  try {
    const history = getActivityHistory();
    const item = history.find(h => h.code === inviteCode);
    if (item && item.memberId && item.memberName) {
      return { memberId: item.memberId, memberName: item.memberName };
    }
  } catch (e) {
    console.error('获取活动用户信息失败:', e);
  }
  return null;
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

function applyThemeColor() {
  if (!currentActivityType) return;
  document.body.style.background = currentActivityType.gradient;
}

function initCategoryVars() {
  if (!currentActivityType) return;
  CATEGORIES = currentActivityType.categories || [];
  CATEGORY_COLORS = currentActivityType.categoryColors || {};
  CATEGORY_ICONS = currentActivityType.categoryIcons || {};
}

async function loadActivity() {
  currentInviteCode = getUrlParam('code');
  if (!currentInviteCode) {
    showToast('缺少邀请码', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/activities/${currentInviteCode}`);
    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '加载失败', 'error');
      return;
    }

    currentActivity = data;
    
    const typesRes = await fetch('/api/activity-types');
    const typesData = await typesRes.json();
    currentActivityType = typesData.find(t => t.type === data.type) || typesData[0];
    
    const isCurrentMember = data.members.some(m => m.id === memberId);
    if (!isCurrentMember) {
      const activityMemberInfo = getActivityMemberInfo(currentInviteCode);
      if (activityMemberInfo && data.members.some(m => m.id === activityMemberInfo.memberId)) {
        memberId = activityMemberInfo.memberId;
        memberName = activityMemberInfo.memberName;
        localStorage.setItem('memberId', memberId);
        localStorage.setItem('memberName', memberName);
      }
    }
    
    initCategoryVars();
    applyThemeColor();
    renderActivity();
    loadSettlement();
    loadReminderSettings();
    startReminderCheck();
    
    addToActivityHistory(currentInviteCode, {
      name: currentActivity.name,
      type: currentActivity.type,
      typeIcon: currentActivityType.icon,
      typeName: currentActivityType.name
    });

    const isCreated = getUrlParam('created');
    if (isCreated === '1') {
      setTimeout(() => {
        showQrCode();
      }, 500);
    }
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function normalizeExpensesCategories() {
  if (!currentActivity || !currentActivity.expenses) return;
  const defaultCat = CATEGORIES[CATEGORIES.length - 1] || '其他';
  currentActivity.expenses.forEach(e => {
    if (!e.category || !CATEGORIES.includes(e.category)) {
      e.category = defaultCat;
    }
  });
}

function renderActivity() {
  document.getElementById('activityTitle').textContent = currentActivity.name;
  document.getElementById('inviteCodeDisplay').textContent = currentActivity.inviteCode;
  document.getElementById('expenseLabel').textContent = currentActivityType.expenseLabel || '支出记录';
  document.getElementById('totalLabel').textContent = currentActivityType.totalLabel || '总计';
  document.getElementById('perPersonLabel').textContent = currentActivityType.perPersonLabel || '人均';
  document.getElementById('reportPerPersonLabel').textContent = currentActivityType.perPersonLabel || '人均';
  document.getElementById('reportTitle').textContent = `${currentActivityType.icon} ${currentActivityType.name}结算报表`;

  if (currentActivity.archived) {
    document.getElementById('archivedStatus').style.display = 'flex';
    document.getElementById('activeStatus').style.display = 'none';
  } else {
    document.getElementById('archivedStatus').style.display = 'none';
    document.getElementById('activeStatus').style.display = 'flex';
    
    const isCreator = currentActivity.members.some(m => m.id === memberId && m.isCreator);
    const reminderBtn = document.getElementById('reminderSettingsBtn');
    if (reminderBtn) {
      reminderBtn.style.display = isCreator ? 'inline-block' : 'none';
    }
  }

  renderActivityInfo();
  normalizeExpensesCategories();
  renderMembers();
  renderCategoryFilter();
  renderCategorySelect();
  initSearchFilters();
  renderExpenses();
  populatePayerSelect();
  populateExpenseParticipants();
  populateEditExpenseParticipants();

  if (currentActivityType.supportsDays) {
    document.getElementById('daysCard').style.display = 'block';
    document.getElementById('dayFilterSection').style.display = 'flex';
    document.getElementById('daySelectGroup').style.display = 'block';
    renderDays();
    renderDayFilter();
    populateDaySelect();
  } else {
    document.getElementById('daysCard').style.display = 'none';
    document.getElementById('dayFilterSection').style.display = 'none';
    document.getElementById('daySelectGroup').style.display = 'none';
  }

  if (currentActivityType.supportsCustomRatio) {
    document.getElementById('ratioBtn').style.display = 'block';
    document.getElementById('perPersonItem').style.display = 'none';
    document.getElementById('reportPerPersonItem').style.display = 'none';
  } else {
    document.getElementById('ratioBtn').style.display = 'none';
    document.getElementById('perPersonItem').style.display = 'block';
    document.getElementById('reportPerPersonItem').style.display = 'block';
  }
}

function renderActivityInfo() {
  const infoEl = document.getElementById('activityInfo');
  const extra = currentActivity.extraFields || {};
  const fields = currentActivityType.fields || [];
  
  const infoItems = fields.filter(f => extra[f.name]).map(f => {
    let value = extra[f.name];
    if (f.type === 'date') {
      value = new Date(value).toLocaleDateString('zh-CN');
    }
    return `<span class="info-tag">${f.label}: ${escapeHtml(value)}</span>`;
  });

  if (infoItems.length > 0) {
    infoEl.innerHTML = `<div class="activity-info-tags">${infoItems.join('')}</div>`;
  } else {
    infoEl.innerHTML = '';
  }
}

function renderMembers() {
  const list = document.getElementById('memberList');
  const activeMembers = currentActivity.members.filter(m => !m.isRemoved);
  const removedMembers = currentActivity.members.filter(m => m.isRemoved);
  const isCreator = currentActivity.members.some(m => m.id === memberId && m.isCreator);
  document.getElementById('memberCount').textContent = activeMembers.length;

  if (currentActivity.members.length === 0) {
    list.innerHTML = '<p class="empty">暂无成员</p>';
    return;
  }

  let html = '';

  activeMembers.forEach(m => {
    const showActions = isCreator && !m.isCreator;
    html += `
    <div class="member-tag ${m.isCreator ? 'creator' : ''} ${showActions ? 'with-actions' : ''}">
      ${m.isCreator ? '<span class="crown">👑</span>' : ''}
      ${escapeHtml(m.name)}
      ${currentActivityType.supportsCustomRatio ? `<span class="member-ratio">比例: ${m.ratio || 1}</span>` : ''}
      ${showActions ? `
        <span class="member-actions">
          <button class="member-action-btn" onclick="editMemberName('${m.id}')" title="修改昵称">✏️</button>
          <button class="member-action-btn remove" onclick="removeMember('${m.id}')" title="移除成员">🗑️</button>
        </span>
      ` : ''}
    </div>
  `;
  });

  if (removedMembers.length > 0) {
    html += '<div class="removed-members-section">';
    html += `<div class="removed-members-title">已退出成员 (${removedMembers.length}人)</div>`;
    html += '<div class="member-list">';
    removedMembers.forEach(m => {
      html += `
        <div class="member-tag removed">
          ${escapeHtml(m.name)}
          <span class="removed-badge">已退出</span>
        </div>
      `;
    });
    html += '</div></div>';
  }

  list.innerHTML = html;
}

function renderCategorySelect() {
  const select = document.getElementById('expenseCategory');
  select.innerHTML = CATEGORIES.map(cat =>
    `<option value="${cat}">${CATEGORY_ICONS[cat] || '📦'} ${cat}</option>`
  ).join('');
}

function renderCategoryFilter() {
  const container = document.getElementById('categoryFilter');
  const tags = ['<span class="filter-tag active" data-category="all">全部</span>'];
  
  CATEGORIES.forEach(cat => {
    const icon = CATEGORY_ICONS[cat] || '📦';
    tags.push(`<span class="filter-tag" data-category="${cat}">${icon} ${cat}</span>`);
  });
  
  container.innerHTML = tags.join('');
  
  container.querySelectorAll('.filter-tag').forEach(tag => {
    tag.addEventListener('click', () => {
      currentCategoryFilter = tag.dataset.category;
      container.querySelectorAll('.filter-tag').forEach(t => t.classList.remove('active'));
      tag.classList.add('active');
      renderExpenses();
    });
  });
}

function renderDayFilter() {
  const container = document.getElementById('dayFilter');
  const days = currentActivity.days || [];
  const tags = ['<span class="filter-tag active" data-day="all">全部</span>'];
  
  days.forEach(day => {
    tags.push(`<span class="filter-tag" data-day="${day.id}">${escapeHtml(day.name)}</span>`);
  });
  
  container.innerHTML = tags.join('');
  
  container.querySelectorAll('.filter-tag').forEach(tag => {
    tag.addEventListener('click', () => {
      currentDayFilter = tag.dataset.day;
      container.querySelectorAll('.filter-tag').forEach(t => t.classList.remove('active'));
      tag.classList.add('active');
      renderExpenses();
    });
  });
}

function initSearchFilters() {
  const searchInput = document.getElementById('searchInput');
  const startDateInput = document.getElementById('startDate');
  const endDateInput = document.getElementById('endDate');
  const sortSelect = document.getElementById('sortSelect');

  if (searchInput) {
    searchInput.value = searchKeyword;
    let searchTimeout;
    searchInput.addEventListener('input', (e) => {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        searchKeyword = e.target.value;
        renderExpenses();
      }, 200);
    });
  }

  if (startDateInput) {
    startDateInput.value = startDate;
    startDateInput.addEventListener('change', (e) => {
      startDate = e.target.value;
      if (endDate && startDate && startDate > endDate) {
        endDate = startDate;
        endDateInput.value = endDate;
      }
      renderExpenses();
    });
  }

  if (endDateInput) {
    endDateInput.value = endDate;
    endDateInput.addEventListener('change', (e) => {
      endDate = e.target.value;
      if (startDate && endDate && endDate < startDate) {
        startDate = endDate;
        startDateInput.value = startDate;
      }
      renderExpenses();
    });
  }

  if (sortSelect) {
    sortSelect.value = sortOrder;
    sortSelect.addEventListener('change', (e) => {
      sortOrder = e.target.value;
      renderExpenses();
    });
  }
}

function renderDays() {
  const list = document.getElementById('dayList');
  const days = currentActivity.days || [];

  if (days.length === 0) {
    list.innerHTML = '<p class="empty">暂无行程，点击上方按钮添加</p>';
    return;
  }

  list.innerHTML = days.map(day => {
    const dayExpenses = currentActivity.expenses.filter(e => e.dayId === day.id);
    const dayTotal = dayExpenses.reduce((sum, e) => sum + e.amount, 0);
    
    return `
      <div class="day-item">
        <div class="day-info">
          <div class="day-name">📅 ${escapeHtml(day.name)}</div>
          ${day.date ? `<div class="day-date">${new Date(day.date).toLocaleDateString('zh-CN')}</div>` : ''}
        </div>
        <div class="day-stats">
          <span class="day-expense-count">${dayExpenses.length}笔支出</span>
          <span class="day-total">¥${dayTotal.toFixed(2)}</span>
        </div>
        <button class="day-delete" onclick="deleteDay('${day.id}')" title="删除">🗑️</button>
      </div>
    `;
  }).join('');
}

function populatePayerSelect() {
  const select = document.getElementById('expensePayer');
  const activeMembers = currentActivity.members.filter(m => !m.isRemoved);
  select.innerHTML = activeMembers.map(m =>
    `<option value="${m.id}" ${m.id === memberId ? 'selected' : ''}>${escapeHtml(m.name)}</option>`
  ).join('');
}

function populateExpenseParticipants() {
  const container = document.getElementById('expenseParticipants');
  if (!container || !currentActivity || !currentActivity.members) return;
  
  const activeMembers = currentActivity.members.filter(m => !m.isRemoved);
  container.innerHTML = activeMembers.map(m => `
    <label>
      <input type="checkbox" value="${m.id}" checked>
      ${escapeHtml(m.name)}
    </label>
  `).join('');
}

function populateEditExpenseParticipants() {
  const container = document.getElementById('editExpenseParticipants');
  if (!container || !currentActivity || !currentActivity.members) return;
  
  const activeMembers = currentActivity.members.filter(m => !m.isRemoved);
  container.innerHTML = activeMembers.map(m => `
    <label>
      <input type="checkbox" value="${m.id}" checked>
      ${escapeHtml(m.name)}
    </label>
  `).join('');
}

function getSelectedParticipantIds(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return [];
  
  const checkboxes = container.querySelectorAll('input[type="checkbox"]:checked');
  return Array.from(checkboxes).map(cb => cb.value);
}

function toggleAllParticipants(checked) {
  const container = document.getElementById('expenseParticipants');
  if (!container) return;
  
  const checkboxes = container.querySelectorAll('input[type="checkbox"]');
  checkboxes.forEach(cb => {
    cb.checked = checked;
  });
}

function toggleEditAllParticipants(checked) {
  const container = document.getElementById('editExpenseParticipants');
  if (!container) return;
  
  const checkboxes = container.querySelectorAll('input[type="checkbox"]');
  checkboxes.forEach(cb => {
    cb.checked = checked;
  });
}

function setEditParticipants(participantIds) {
  const container = document.getElementById('editExpenseParticipants');
  if (!container || !participantIds) return;
  
  const checkboxes = container.querySelectorAll('input[type="checkbox"]');
  checkboxes.forEach(cb => {
    cb.checked = participantIds.includes(cb.value);
  });
}

function populateDaySelect() {
  const select = document.getElementById('expenseDay');
  const days = currentActivity.days || [];
  
  const options = ['<option value="">不分类</option>'];
  days.forEach(day => {
    options.push(`<option value="${day.id}">${escapeHtml(day.name)}</option>`);
  });
  
  select.innerHTML = options.join('');
}

function renderExpenses() {
  const list = document.getElementById('expenseList');
  let expenses = currentActivity.expenses;
  const activeMemberIds = currentActivity.members.filter(m => !m.isRemoved).map(m => m.id);

  if (currentCategoryFilter !== 'all') {
    expenses = expenses.filter(e => (e.category || '其他') === currentCategoryFilter);
  }

  if (currentActivityType.supportsDays && currentDayFilter !== 'all') {
    expenses = expenses.filter(e => e.dayId === currentDayFilter);
  }

  if (searchKeyword.trim()) {
    const keyword = searchKeyword.trim().toLowerCase();
    expenses = expenses.filter(e => {
      const descMatch = e.description && e.description.toLowerCase().includes(keyword);
      const locationMatch = e.notes && e.notes.location && e.notes.location.toLowerCase().includes(keyword);
      const remarkMatch = e.notes && e.notes.remark && e.notes.remark.toLowerCase().includes(keyword);
      const invoiceMatch = e.notes && e.notes.invoiceNo && e.notes.invoiceNo.toLowerCase().includes(keyword);
      const payerMatch = e.memberName && e.memberName.toLowerCase().includes(keyword);
      return descMatch || locationMatch || remarkMatch || invoiceMatch || payerMatch;
    });
  }

  if (startDate) {
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    expenses = expenses.filter(e => new Date(e.createdAt) >= start);
  }

  if (endDate) {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    expenses = expenses.filter(e => new Date(e.createdAt) <= end);
  }

  const total = expenses.filter(e => activeMemberIds.includes(e.memberId)).reduce((sum, e) => sum + e.amount, 0);
  
  if (currentDayFilter === 'all' && !searchKeyword.trim() && !startDate && !endDate) {
    document.getElementById('totalAmount').textContent = 
      currentActivity.expenses.filter(e => activeMemberIds.includes(e.memberId)).reduce((sum, e) => sum + e.amount, 0).toFixed(2);
  } else {
    document.getElementById('totalAmount').textContent = total.toFixed(2);
  }

  if (expenses.length === 0) {
    list.innerHTML = '<p class="empty">暂无匹配的支出记录</p>';
    return;
  }

  let sorted = [...expenses];
  switch (sortOrder) {
    case 'date-asc':
      sorted.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      break;
    case 'date-desc':
      sorted.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      break;
    case 'amount-asc':
      sorted.sort((a, b) => a.amount - b.amount);
      break;
    case 'amount-desc':
      sorted.sort((a, b) => b.amount - a.amount);
      break;
    default:
      sorted.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  const dayMap = {};
  if (currentActivityType.supportsDays) {
    (currentActivity.days || []).forEach(d => {
      dayMap[d.id] = d;
    });
  }

  list.innerHTML = sorted.map(e => {
    const category = e.category || '其他';
    const icon = CATEGORY_ICONS[category] || '📦';
    const day = dayMap[e.dayId];
    const hasNotes = e.notes && (e.notes.invoiceNo || e.notes.location || e.notes.remark);
    const hasHistory = e.editHistory && e.editHistory.length > 1;
    const isRemovedMember = !activeMemberIds.includes(e.memberId);
    const participantCount = e.participantIds && e.participantIds.length > 0 
      ? e.participantIds.length 
      : currentActivity.members.length;
    const isFullParticipation = participantCount === currentActivity.members.length;
    
    return `
    <div class="expense-item ${isRemovedMember ? 'expense-removed-member' : ''}" onclick="showExpenseDetail('${e.id}')" style="cursor: pointer;">
      <div class="expense-info">
        <div class="desc">
          <span class="expense-category-tag" style="background: ${CATEGORY_COLORS[category] || '#ccc'}20; color: ${CATEGORY_COLORS[category] || '#666'}">
            ${icon} ${escapeHtml(category)}
          </span>
          ${escapeHtml(e.description)}
          ${day ? `<span class="expense-day-tag">📅 ${escapeHtml(day.name)}</span>` : ''}
          ${!isFullParticipation ? `<span class="expense-participants-tag" title="仅${participantCount}人参与分摊">👥 ${participantCount}人</span>` : ''}
          ${hasNotes ? '<span class="expense-note-tag" title="有备注信息">📝</span>' : ''}
          ${hasHistory ? '<span class="expense-history-tag" title="有修改历史">📜</span>' : ''}
          ${isRemovedMember ? '<span class="expense-removed-tag">已退出</span>' : ''}
        </div>
        <div class="meta">${escapeHtml(e.memberName)} · ${formatDate(e.createdAt)}</div>
      </div>
      <span class="expense-amount">¥${e.amount.toFixed(2)}</span>
      <button class="expense-delete" onclick="event.stopPropagation(); deleteExpense('${e.id}')" title="删除">🗑️</button>
    </div>
  `}).join('');
}

async function loadSettlement() {
  try {
    const res = await fetch(`/api/activities/${currentInviteCode}/settlement`);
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
  
  const perPersonEl = document.getElementById('settlementPerPerson');
  const perPersonLabel = document.getElementById('perPersonLabel');
  if (data.hasPartialParticipation && data.minShare !== undefined && data.maxShare !== undefined && data.minShare !== data.maxShare) {
    perPersonEl.textContent = `${data.minShare.toFixed(2)} ~ ¥${data.maxShare.toFixed(2)}`;
    perPersonLabel.textContent = '分摊范围';
    perPersonEl.title = '存在部分成员参与的消费，显示分摊金额范围';
  } else {
    perPersonEl.textContent = data.perPerson ? data.perPerson.toFixed(2) : '0.00';
    perPersonLabel.textContent = currentActivityType.perPersonLabel || '人均金额';
    perPersonEl.title = '';
  }
  
  const stats = data.transferStats || {
    minTransfers: { count: data.transfers.length, totalAmount: 0 },
    perExpense: { count: 0, totalAmount: 0 }
  };
  
  document.getElementById('transferCount').textContent = 
    currentTransferTab === 'minTransfers' ? stats.minTransfers.count : stats.perExpense.count;

  const minBadge = document.getElementById('minTransfersBadge');
  const perExpenseBadge = document.getElementById('perExpenseBadge');
  if (minBadge) minBadge.textContent = `${stats.minTransfers.count}笔`;
  if (perExpenseBadge) perExpenseBadge.textContent = `${stats.perExpense.count}笔`;

  const compareMin = document.getElementById('compareMinCount');
  const comparePerExpense = document.getElementById('comparePerExpenseCount');
  const compareReduction = document.getElementById('compareReduction');
  if (compareMin) compareMin.textContent = `${stats.minTransfers.count} 次`;
  if (comparePerExpense) comparePerExpense.textContent = `${stats.perExpense.count} 次`;
  
  const reduction = stats.perExpense.count - stats.minTransfers.count;
  const reductionPercent = stats.perExpense.count > 0 
    ? ((reduction / stats.perExpense.count) * 100).toFixed(1) 
    : 0;
  if (compareReduction) {
    compareReduction.textContent = 
      reduction > 0 ? `${reduction} 次 (${reductionPercent}%)` : '无差异';
  }

  renderCategoryStats(data.categoryStats || []);
  renderCharts(data.categoryStats || []);

  if (data.dailyStats) {
    document.getElementById('dailyStatsSection').style.display = 'block';
    renderDailyStats(data.dailyStats);
  } else {
    document.getElementById('dailyStatsSection').style.display = 'none';
  }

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
      
      let extraInfo = '';
      if (b.ratioShare !== undefined) {
        extraInfo = `<div class="paid">分摊比例: ${b.ratioShare}%</div>`;
      }
      
      return `
        <div class="balance-item">
          <span class="name">${escapeHtml(b.memberName)}</span>
          <div class="balance-info">
            <div class="balance-amount ${balanceClass}">${balanceText}</div>
            <div class="paid">已垫付: ¥${b.paid.toFixed(2)}</div>
            ${extraInfo}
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

  if (currentActivity) {
    loadSettlement();
  }
}

function renderDailyStats(dailyStats) {
  const list = document.getElementById('dailyStatsList');
  
  list.innerHTML = dailyStats.map(day => {
    let perPersonText = `¥${day.perPerson.toFixed(2)}`;
    let perPersonTitle = '';
    if (day.hasPartialParticipation && day.minShare !== undefined && day.maxShare !== undefined) {
      if (day.minShare !== day.maxShare) {
        perPersonText = `¥${day.minShare.toFixed(2)} ~ ¥${day.maxShare.toFixed(2)}`;
      }
      perPersonTitle = '存在部分成员参与的消费，显示分摊金额范围';
    }
    
    return `
      <div class="daily-stat-item">
        <div class="daily-stat-header">
          <span class="daily-stat-name">📅 ${escapeHtml(day.dayName)}</span>
          <span class="daily-stat-total">¥${day.totalAmount.toFixed(2)}</span>
        </div>
        <div class="daily-stat-detail">
          <span>${day.expenseCount}笔支出</span>
          <span title="${perPersonTitle}">人均: ${perPersonText}</span>
        </div>
      </div>
    `;
  }).join('');
}

function renderCategoryStats(categoryStats) {
  const list = document.getElementById('categoryStatsList');
  if (!categoryStats || categoryStats.length === 0) {
    list.innerHTML = '<p class="empty">暂无分类数据</p>';
    return;
  }

  list.innerHTML = categoryStats.map(s => {
    const color = s.color || CATEGORY_COLORS[s.category] || '#ccc';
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
  const colors = categoryStats.map(s => s.color || CATEGORY_COLORS[s.category] || '#ccc');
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
  const dayId = document.getElementById('expenseDay').value || null;
  const invoiceNo = document.getElementById('expenseInvoiceNo').value.trim();
  const location = document.getElementById('expenseLocation').value.trim();
  const remark = document.getElementById('expenseRemark').value.trim();
  const participantIds = getSelectedParticipantIds('expenseParticipants');

  if (!description || isNaN(amount) || amount <= 0 || !payerId) {
    showToast('请填写完整信息', 'error');
    return;
  }

  if (participantIds.length === 0) {
    showToast('请至少选择一位参与分摊的成员', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/activities/${currentInviteCode}/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memberId: payerId,
        description,
        amount,
        category,
        dayId,
        notes: {
          invoiceNo,
          location,
          remark
        },
        participantIds
      })
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '添加失败', 'error');
      return;
    }

    document.getElementById('expenseDesc').value = '';
    document.getElementById('expenseAmount').value = '';
    document.getElementById('expenseInvoiceNo').value = '';
    document.getElementById('expenseLocation').value = '';
    document.getElementById('expenseRemark').value = '';

    loadActivity();
    showUndoToast('已添加支出，点击撤销', 'add_expense');
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
});

async function deleteExpense(expenseId) {
  if (!confirm('确定要删除这条支出记录吗？')) return;

  try {
    const res = await fetch(`/api/activities/${currentInviteCode}/expenses/${expenseId}`, {
      method: 'DELETE'
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '删除失败', 'error');
      return;
    }

    loadActivity();
    showUndoToast('已删除支出，点击撤销', 'delete_expense');
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

async function confirmTransfer(transferKey) {
  if (!memberId || !memberName) {
    showToast('请先加入活动', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/activities/${currentInviteCode}/transfers/${transferKey}/confirm`, {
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
    const res = await fetch(`/api/activities/${currentInviteCode}/transfers/${transferKey}/unconfirm`, {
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

async function showQrCode() {
  if (!currentInviteCode) return;

  const modal = document.getElementById('qrModal');
  const qrImage = document.getElementById('qrCodeImage');
  const qrUrlEl = document.getElementById('qrUrl');

  modal.style.display = 'flex';
  qrImage.innerHTML = '<p class="empty">加载中...</p>';

  try {
    const res = await fetch(`/api/activities/${currentInviteCode}/qrcode`);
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

function showAddDayModal() {
  document.getElementById('addDayModal').style.display = 'flex';
  document.getElementById('dayName').value = '';
  document.getElementById('dayDate').value = '';
}

function closeAddDayModal() {
  document.getElementById('addDayModal').style.display = 'none';
}

document.getElementById('addDayForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const dayName = document.getElementById('dayName').value.trim();
  const dayDate = document.getElementById('dayDate').value || null;
  
  if (!dayName) {
    showToast('请输入日期名称', 'error');
    return;
  }
  
  try {
    const res = await fetch(`/api/activities/${currentInviteCode}/days`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dayName, dayDate })
    });
    
    const data = await res.json();
    
    if (!res.ok) {
      showToast(data.error || '添加失败', 'error');
      return;
    }
    
    closeAddDayModal();
    loadActivity();
    showUndoToast('已添加日期，点击撤销', 'add_day');
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
});

async function deleteDay(dayId) {
  if (!confirm('确定要删除这个日期吗？相关支出将变为未分类状态。')) return;
  
  try {
    const res = await fetch(`/api/activities/${currentInviteCode}/days/${dayId}`, {
      method: 'DELETE'
    });
    
    const data = await res.json();
    
    if (!res.ok) {
      showToast(data.error || '删除失败', 'error');
      return;
    }
    
    loadActivity();
    showUndoToast('已删除日期，点击撤销', 'delete_day');
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function showRatioModal() {
  const modal = document.getElementById('ratioModal');
  const list = document.getElementById('ratioList');
  
  list.innerHTML = currentActivity.members.map(m => `
    <div class="ratio-item">
      <span class="ratio-name">${escapeHtml(m.name)}</span>
      <div class="ratio-input-wrapper">
        <button type="button" class="ratio-btn" onclick="adjustRatio('${m.id}', -0.5)">-</button>
        <input type="number" class="ratio-input" id="ratio_${m.id}" value="${m.ratio || 1}" step="0.5" min="0.5">
        <button type="button" class="ratio-btn" onclick="adjustRatio('${m.id}', 0.5)">+</button>
      </div>
    </div>
  `).join('');
  
  updateTotalRatio();
  modal.style.display = 'flex';
}

function adjustRatio(memberId, delta) {
  const input = document.getElementById(`ratio_${memberId}`);
  if (!input) return;
  
  let value = parseFloat(input.value) || 1;
  value = Math.max(0.5, value + delta);
  input.value = value.toFixed(1);
  updateTotalRatio();
}

function updateTotalRatio() {
  const inputs = document.querySelectorAll('.ratio-input');
  let total = 0;
  inputs.forEach(input => {
    total += parseFloat(input.value) || 0;
  });
  document.getElementById('totalRatio').textContent = total.toFixed(1);
}

function closeRatioModal() {
  document.getElementById('ratioModal').style.display = 'none';
}

async function saveRatios() {
  const inputs = document.querySelectorAll('.ratio-input');
  const updates = [];
  
  inputs.forEach(input => {
    const memberId = input.id.replace('ratio_', '');
    const ratio = parseFloat(input.value) || 1;
    updates.push({ memberId, ratio });
  });
  
  try {
    for (const update of updates) {
      const res = await fetch(`/api/activities/${currentInviteCode}/members/${update.memberId}/ratio`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ratio: update.ratio })
      });
      
      if (!res.ok) {
        const data = await res.json();
        showToast(data.error || '保存失败', 'error');
        return;
      }
    }
    
    showToast('分摊比例已保存', 'success');
    closeRatioModal();
    loadActivity();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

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
              ${CATEGORY_ICONS[cat] || '📦'} ${cat}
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

  const defaultCat = CATEGORIES[0] || '其他';
  
  const categoryMap = {};
  CATEGORIES.forEach(cat => {
    categoryMap[cat.toLowerCase()] = cat;
  });

  if (categoryMap['餐饮'] && /饭|面|肉|菜|堡|卷|翅|腿|鸡|牛|鱼|虾|锅|饺|包|馒头|饼|肠|粉|米|锅底|毛肚|鸭肠|金针|土豆|宽粉|腰子|串|花生|毛豆|餐|食/.test(desc)) {
    return categoryMap['餐饮'];
  }
  if (categoryMap['酒水'] && /可乐|雪碧|啤酒|酒|奶茶|咖啡|茶|饮料|果汁|矿泉水|牛奶|水/.test(desc)) {
    return categoryMap['酒水'];
  }
  if (categoryMap['甜品'] && /蛋糕|冰淇淋|麦旋风|蛋挞|派|布丁|甜品|饼干|巧克力|糖果|薯片|瓜子|坚果|麦芬/.test(desc)) {
    return categoryMap['甜品'];
  }
  if (categoryMap['服务费'] && /服务费|小料|茶位费|配送费|打包费/.test(desc)) {
    return categoryMap['服务费'];
  }

  return defaultCat;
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

  const dayId = document.getElementById('expenseDay').value || null;

  try {
    for (const item of selectedItems) {
      const category = item.category || guessCategory(item.description, ocrMerchantName);
      const res = await fetch(`/api/activities/${currentInviteCode}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId: payerId,
          description: item.description,
          amount: item.amount,
          category: category,
          dayId: dayId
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
    loadActivity();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function exportPDF() {
  if (!currentInviteCode) {
    showToast('缺少邀请码', 'error');
    return;
  }
  showToast('正在生成PDF...', 'info');
  window.location.href = `/api/activities/${currentInviteCode}/export/pdf`;
}

function populateExportReport(activityData, settlementData) {
  const activity = activityData;
  const settlement = settlementData;

  document.getElementById('reportActivityName').textContent = activity.name;
  document.getElementById('reportInviteCode').textContent = `邀请码: ${activity.inviteCode}`;
  document.getElementById('reportDate').textContent = `生成时间: ${new Date().toLocaleString('zh-CN')}`;
  document.getElementById('reportFooterInviteCode').textContent = `邀请码: ${activity.inviteCode}`;

  document.getElementById('reportTotalAmount').textContent = `¥${settlement.totalAmount.toFixed(2)}`;
  
  const reportPerPersonEl = document.getElementById('reportPerPerson');
  if (settlement.hasPartialParticipation && settlement.minShare !== undefined && settlement.maxShare !== undefined) {
    if (settlement.minShare === settlement.maxShare) {
      reportPerPersonEl.textContent = `¥${settlement.perPerson.toFixed(2)}`;
    } else {
      reportPerPersonEl.textContent = `¥${settlement.minShare.toFixed(2)} ~ ¥${settlement.maxShare.toFixed(2)}`;
    }
  } else {
    reportPerPersonEl.textContent = `¥${settlement.perPerson ? settlement.perPerson.toFixed(2) : '0.00'}`;
  }
  
  document.getElementById('reportMemberCount').textContent = `${settlement.memberCount}人`;

  const sortedExpenses = [...activity.expenses].sort((a, b) =>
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

  const totalAmount = activity.expenses.reduce((sum, e) => sum + e.amount, 0);
  document.getElementById('reportExpenseTotal').textContent = `¥${totalAmount.toFixed(2)}`;

  const categoryStatsEl = document.getElementById('reportCategoryStats');
  const categoryStats = settlement.categoryStats || [];
  if (categoryStats.length === 0) {
    categoryStatsEl.innerHTML = '<div class="report-transfer-empty">暂无分类数据</div>';
  } else {
    const maxAmount = Math.max(...categoryStats.map(s => s.amount));
    categoryStatsEl.innerHTML = categoryStats.map(s => {
      const color = s.color || CATEGORY_COLORS[s.category] || '#ccc';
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
  if (!currentActivity) {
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
    if (!result || !result.activity || !result.settlement) {
      container.innerHTML = `
        <div class="export-loading">
          <p style="color: #e74c3c;">数据加载失败，请稍后重试</p>
        </div>
      `;
      showToast('数据加载失败', 'error');
      return;
    }

    populateExportReport(result.activity, result.settlement);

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
    const res = await fetch(`/api/activities/${currentInviteCode}`);
    const activityData = await res.json();

    if (!res.ok) {
      return null;
    }

    const settlementRes = await fetch(`/api/activities/${currentInviteCode}/settlement`);
    const settlementData = await settlementRes.json();

    if (!settlementRes.ok) {
      return null;
    }

    return {
      activity: activityData,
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
  link.download = `${currentActivity.name || '结算报表'}_长图.png`;
  link.href = exportImageDataUrl;
  link.click();
  showToast('图片已保存', 'success');
}

window.addEventListener('click', (e) => {
  const qrModal = document.getElementById('qrModal');
  const ocrModal = document.getElementById('ocrModal');
  const exportModal = document.getElementById('exportImageModal');
  const shareModal = document.getElementById('shareCardModal');
  const addDayModal = document.getElementById('addDayModal');
  const ratioModal = document.getElementById('ratioModal');
  const reminderModal = document.getElementById('reminderModal');
  const expenseDetailModal = document.getElementById('expenseDetailModal');
  const editExpenseModal = document.getElementById('editExpenseModal');
  const editMemberModal = document.getElementById('editMemberModal');

  if (e.target === qrModal) closeQrModal();
  if (e.target === ocrModal) closeOcrModal();
  if (e.target === exportModal) closeExportImageModal();
  if (e.target === shareModal) closeShareCardModal();
  if (e.target === addDayModal) closeAddDayModal();
  if (e.target === ratioModal) closeRatioModal();
  if (e.target === reminderModal) closeReminderModal();
  if (e.target === expenseDetailModal) closeExpenseDetailModal();
  if (e.target === editExpenseModal) closeEditExpenseModal();
  if (e.target === editMemberModal) closeEditMemberModal();
});

async function toggleArchive() {
  if (!currentActivity) return;

  const isArchived = currentActivity.archived;
  const action = isArchived ? '取消归档' : '归档';

  if (!confirm(`确定要${action}这个活动吗？`)) return;

  try {
    const endpoint = isArchived ? 'unarchive' : 'archive';
    const res = await fetch(`/api/activities/${currentInviteCode}/${endpoint}`, {
      method: 'POST'
    });
    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || `${action}失败`, 'error');
      return;
    }

    currentActivity.archived = !isArchived;
    showToast(`${action}成功`, 'success');
    
    if (currentActivity.archived) {
      document.getElementById('archivedStatus').style.display = 'flex';
      document.getElementById('activeStatus').style.display = 'none';
    } else {
      document.getElementById('archivedStatus').style.display = 'none';
      document.getElementById('activeStatus').style.display = 'flex';
    }
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

document.getElementById('ocrFileInput').addEventListener('change', handleOcrFileSelect);

async function loadReminderSettings() {
  if (!currentInviteCode) return;
  
  try {
    const res = await fetch(`/api/activities/${currentInviteCode}/reminder`);
    const data = await res.json();
    
    if (res.ok) {
      reminderSettings = data;
    }
  } catch (err) {
    console.error('加载提醒设置失败:', err);
  }
}

function showReminderModal() {
  if (!currentActivity || !currentActivity.members.some(m => m.id === memberId && m.isCreator)) {
    showToast('只有创建者可以设置提醒', 'error');
    return;
  }
  
  const modal = document.getElementById('reminderModal');
  if (!modal) return;
  
  if (reminderSettings) {
    document.getElementById('reminderEnabled').checked = reminderSettings.enabled;
    document.getElementById('remindTime').value = reminderSettings.remindTime || '20:00';
    document.getElementById('remindExpense').checked = reminderSettings.remindExpense !== false;
    document.getElementById('remindPayment').checked = reminderSettings.remindPayment !== false;
  }
  
  updateNotificationPermissionHint();
  modal.style.display = 'flex';
}

function closeReminderModal() {
  const modal = document.getElementById('reminderModal');
  if (modal) {
    modal.style.display = 'none';
  }
}

async function saveReminderSettings() {
  if (!currentInviteCode || !memberId) {
    showToast('请先加入活动', 'error');
    return;
  }
  
  const enabled = document.getElementById('reminderEnabled').checked;
  const remindTime = document.getElementById('remindTime').value;
  const remindExpense = document.getElementById('remindExpense').checked;
  const remindPayment = document.getElementById('remindPayment').checked;
  
  try {
    const res = await fetch(`/api/activities/${currentInviteCode}/reminder`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        enabled,
        remindTime,
        remindExpense,
        remindPayment,
        memberId
      })
    });
    
    const data = await res.json();
    
    if (!res.ok) {
      showToast(data.error || '保存失败', 'error');
      return;
    }
    
    reminderSettings = data;
    showToast('提醒设置已保存', 'success');
    closeReminderModal();
    
    if (enabled && Notification.permission !== 'granted') {
      requestNotificationPermission();
    }
    
    if (enabled) {
      startReminderCheck();
    } else {
      stopReminderCheck();
    }
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function updateNotificationPermissionHint() {
  const hintEl = document.getElementById('notificationPermissionHint');
  if (!hintEl) return;
  
  if (Notification.permission === 'granted') {
    hintEl.style.display = 'none';
  } else if (Notification.permission === 'denied') {
    hintEl.innerHTML = '<p>⚠️ 通知权限已被拒绝，请在浏览器设置中开启通知权限</p>';
    hintEl.style.display = 'block';
  } else {
    hintEl.innerHTML = `
      <p>💡 提示：需要开启浏览器通知权限才能收到桌面提醒</p>
      <button type="button" class="btn btn-small btn-secondary" onclick="requestNotificationPermission()">开启通知权限</button>
    `;
    hintEl.style.display = 'block';
  }
}

function requestNotificationPermission() {
  if (!('Notification' in window)) {
    showToast('您的浏览器不支持通知功能', 'error');
    return;
  }
  
  Notification.requestPermission().then((permission) => {
    if (permission === 'granted') {
      showToast('通知权限已开启', 'success');
      updateNotificationPermissionHint();
      
      if (currentActivity) {
        sendBrowserNotification('🔔 提醒设置已生效', `当到达提醒时间时，您将收到"${currentActivity.name}"的催款提醒`, currentInviteCode);
      }
    } else if (permission === 'denied') {
      showToast('通知权限被拒绝', 'error');
      updateNotificationPermissionHint();
    }
  });
}

function sendBrowserNotification(title, body, inviteCode) {
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return;
  }
  
  try {
    const notification = new Notification(title, {
      body: body,
      icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">🔔</text></svg>',
      badge: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">💰</text></svg>',
      tag: `reminder_${inviteCode}`,
      requireInteraction: true
    });
    
    notification.onclick = () => {
      window.focus();
      if (inviteCode) {
        window.location.href = `/activity.html?code=${inviteCode}`;
      }
      notification.close();
    };
    
    setTimeout(() => {
      notification.close();
    }, 30000);
  } catch (err) {
    console.error('发送通知失败:', err);
  }
}

function startReminderCheck() {
  stopReminderCheck();
  
  if (!reminderSettings || !reminderSettings.enabled) {
    return;
  }
  
  checkAndSendReminders();
  reminderCheckInterval = setInterval(checkAndSendReminders, 60000);
}

function stopReminderCheck() {
  if (reminderCheckInterval) {
    clearInterval(reminderCheckInterval);
    reminderCheckInterval = null;
  }
}

async function checkAndSendReminders() {
  if (!memberId || !currentActivity || !reminderSettings || !reminderSettings.enabled) {
    return;
  }
  
  const now = new Date();
  const todayStr = now.toDateString();
  
  if (lastReminderDate === todayStr) {
    return;
  }
  
  const remindTime = reminderSettings.remindTime || '20:00';
  const [hours, minutes] = remindTime.split(':').map(Number);
  const remindDate = new Date();
  remindDate.setHours(hours, minutes, 0, 0);
  
  if (now < remindDate) {
    return;
  }
  
  const hasExpense = currentActivity.expenses.some(e => e.memberId === memberId);
  const needsReminderExpense = reminderSettings.remindExpense && !hasExpense;
  
  let needsReminderPayment = false;
  let paymentAmount = 0;
  let payTo = [];
  
  if (reminderSettings.remindPayment) {
    const settlement = await getSettlementData();
    if (settlement && settlement.balances) {
      const myBalance = settlement.balances.find(b => b.memberId === memberId);
      if (myBalance && myBalance.balance < -0.01) {
        needsReminderPayment = true;
        paymentAmount = Math.abs(myBalance.balance);
        
        const pendingTransfers = settlement.transfers.filter(t => 
          t.fromId === memberId && !t.confirmed
        );
        payTo = pendingTransfers.map(t => t.to);
      }
    }
  }
  
  if (!needsReminderExpense && !needsReminderPayment) {
    lastReminderDate = todayStr;
    acknowledgeReminder();
    return;
  }
  
  let title = '';
  let body = '';
  
  if (needsReminderExpense && needsReminderPayment) {
    title = '🔔 催款提醒';
    body = `「${currentActivity.name}」您还未填写消费记录，且需付款 ¥${paymentAmount.toFixed(2)}，请尽快处理！`;
  } else if (needsReminderExpense) {
    title = '📝 消费记录提醒';
    body = `「${currentActivity.name}」您还未填写消费记录，请尽快补充您的消费信息！`;
  } else if (needsReminderPayment) {
    title = '💰 付款提醒';
    body = `「${currentActivity.name}」您需付款 ¥${paymentAmount.toFixed(2)}${payTo.length > 0 ? ' 给 ' + payTo.join('、') : ''}，请尽快转账！`;
  }
  
  if (title && body) {
    sendBrowserNotification(title, body, currentInviteCode);
    lastReminderDate = todayStr;
    acknowledgeReminder();
  }
}

async function getSettlementData() {
  if (!currentInviteCode) return null;
  
  try {
    const res = await fetch(`/api/activities/${currentInviteCode}/settlement`);
    const data = await res.json();
    return res.ok ? data : null;
  } catch (err) {
    console.error('获取结算数据失败:', err);
    return null;
  }
}

async function acknowledgeReminder() {
  if (!currentInviteCode || !memberId) return;
  
  try {
    await fetch(`/api/reminders/${currentInviteCode}/acknowledge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberId })
    });
  } catch (err) {
    console.error('确认提醒失败:', err);
  }
}

let currentExpenseId = null;

async function showExpenseDetail(expenseId) {
  currentExpenseId = expenseId;
  
  const modal = document.getElementById('expenseDetailModal');
  const content = document.getElementById('expenseDetailContent');
  
  modal.style.display = 'flex';
  content.innerHTML = '<p class="empty">加载中...</p>';
  
  try {
    const res = await fetch(`/api/activities/${currentInviteCode}/expenses/${expenseId}`);
    const expense = await res.json();
    
    if (!res.ok) {
      content.innerHTML = '<p class="empty" style="color: #e74c3c;">加载失败</p>';
      showToast(expense.error || '加载失败', 'error');
      return;
    }
    
    renderExpenseDetail(expense);
  } catch (err) {
    content.innerHTML = '<p class="empty" style="color: #e74c3c;">加载失败</p>';
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function renderExpenseDetail(expense) {
  const content = document.getElementById('expenseDetailContent');
  const category = expense.category || '其他';
  const icon = CATEGORY_ICONS[category] || '📦';
  const color = CATEGORY_COLORS[category] || '#ccc';
  
  const dayMap = {};
  if (currentActivityType.supportsDays) {
    (currentActivity.days || []).forEach(d => {
      dayMap[d.id] = d;
    });
  }
  const day = dayMap[expense.dayId];
  
  const notes = expense.notes || {};
  const hasNotes = notes.invoiceNo || notes.location || notes.remark;
  
  const participantIds = expense.participantIds && expense.participantIds.length > 0
    ? expense.participantIds
    : currentActivity.members.map(m => m.id);
  const participantNames = participantIds
    .map(pid => {
      const member = currentActivity.members.find(m => m.id === pid);
      return member ? member.name : '';
    })
    .filter(name => name);
  
  const editHistory = expense.editHistory || [];
  const historyHtml = renderEditHistory(editHistory);
  
  content.innerHTML = `
    <div class="expense-detail-header">
      <div class="expense-detail-amount">¥${expense.amount.toFixed(2)}</div>
      <div class="expense-detail-desc">${escapeHtml(expense.description)}</div>
      <div class="expense-detail-tags">
        <span class="expense-category-tag" style="background: ${color}20; color: ${color}">
          ${icon} ${escapeHtml(category)}
        </span>
        ${day ? `<span class="expense-day-tag">📅 ${escapeHtml(day.name)}</span>` : ''}
      </div>
    </div>
    
    <div class="expense-detail-info">
      <div class="info-row">
        <span class="info-label">垫付人</span>
        <span class="info-value">${escapeHtml(expense.memberName)}</span>
      </div>
      <div class="info-row">
        <span class="info-label">参与分摊</span>
        <span class="info-value">${expense.participantIds && expense.participantIds.length > 0 ? `${expense.participantIds.length}人` : `${currentActivity.members.length}人(全员)`}</span>
      </div>
      <div class="info-row">
        <span class="info-label">创建时间</span>
        <span class="info-value">${formatDateTime(expense.createdAt)}</span>
      </div>
      <div class="info-row">
        <span class="info-label">更新时间</span>
        <span class="info-value">${formatDateTime(expense.updatedAt || expense.createdAt)}</span>
      </div>
    </div>
    
    ${hasNotes ? `
      <div class="expense-detail-section">
        <h4>📝 备注信息</h4>
        <div class="notes-list">
          ${notes.invoiceNo ? `<div class="note-item"><span class="note-label">发票号:</span> <span class="note-value">${escapeHtml(notes.invoiceNo)}</span></div>` : ''}
          ${notes.location ? `<div class="note-item"><span class="note-label">消费地点:</span> <span class="note-value">${escapeHtml(notes.location)}</span></div>` : ''}
          ${notes.remark ? `<div class="note-item"><span class="note-label">备注:</span> <span class="note-value">${escapeHtml(notes.remark)}</span></div>` : ''}
        </div>
      </div>
    ` : ''}
    
    <div class="expense-detail-section">
      <h4>� 参与分摊成员 (${participantNames.length}人)</h4>
      <div class="participant-list">
        ${participantNames.map(name => `<span class="participant-tag">${escapeHtml(name)}</span>`).join('')}
      </div>
    </div>
    
    <div class="expense-detail-section">
      <h4>�� 变更时间线 (${editHistory.length}条记录)</h4>
      <div class="timeline">
        ${historyHtml}
      </div>
    </div>
  `;
}

function renderEditHistory(history) {
  if (!history || history.length === 0) {
    return '<p class="empty">暂无变更记录</p>';
  }
  
  const sorted = [...history].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  
  return sorted.map((item, index) => {
    const isCreate = item.action === 'create';
    const actionText = isCreate ? '创建' : '修改';
    const actionIcon = isCreate ? '➕' : '✏️';
    
    let changesHtml = '';
    if (item.changes) {
      const changes = [];
      if (item.changes.description !== undefined) {
        const oldVal = item.oldValues && item.oldValues.description ? item.oldValues.description : null;
        const newVal = item.changes.description;
        if (oldVal !== null) {
          changes.push(`<div class="change-item"><span class="change-label">描述:</span> <span class="change-old">${escapeHtml(oldVal)}</span> → <span class="change-new">${escapeHtml(newVal)}</span></div>`);
        } else {
          changes.push(`<div class="change-item"><span class="change-label">描述:</span> <span class="change-new">${escapeHtml(newVal)}</span></div>`);
        }
      }
      if (item.changes.amount !== undefined) {
        const oldVal = item.oldValues && item.oldValues.amount !== undefined ? item.oldValues.amount : null;
        const newVal = item.changes.amount;
        if (oldVal !== null) {
          changes.push(`<div class="change-item"><span class="change-label">金额:</span> <span class="change-old">¥${oldVal.toFixed(2)}</span> → <span class="change-new">¥${newVal.toFixed(2)}</span></div>`);
        } else {
          changes.push(`<div class="change-item"><span class="change-label">金额:</span> <span class="change-new">¥${newVal.toFixed(2)}</span></div>`);
        }
      }
      if (item.changes.category !== undefined) {
        const oldVal = item.oldValues && item.oldValues.category ? item.oldValues.category : null;
        const newVal = item.changes.category;
        if (oldVal !== null) {
          changes.push(`<div class="change-item"><span class="change-label">分类:</span> <span class="change-old">${escapeHtml(oldVal)}</span> → <span class="change-new">${escapeHtml(newVal)}</span></div>`);
        } else {
          changes.push(`<div class="change-item"><span class="change-label">分类:</span> <span class="change-new">${escapeHtml(newVal)}</span></div>`);
        }
      }
      if (item.changes.dayId !== undefined) {
        const dayMap = {};
        if (currentActivityType.supportsDays) {
          (currentActivity.days || []).forEach(d => {
            dayMap[d.id] = d;
          });
        }
        const oldVal = item.oldValues && item.oldValues.dayId ? (dayMap[item.oldValues.dayId]?.name || '未分类') : '未分类';
        const newVal = item.changes.dayId ? (dayMap[item.changes.dayId]?.name || '未分类') : '未分类';
        changes.push(`<div class="change-item"><span class="change-label">所属日期:</span> <span class="change-old">${escapeHtml(oldVal)}</span> → <span class="change-new">${escapeHtml(newVal)}</span></div>`);
      }
      if (item.changes.notes !== undefined) {
        const oldNotes = item.oldValues && item.oldValues.notes ? item.oldValues.notes : {};
        const newNotes = item.changes.notes;
        
        if (oldNotes.invoiceNo !== newNotes.invoiceNo) {
          changes.push(`<div class="change-item"><span class="change-label">发票号:</span> <span class="change-old">${escapeHtml(oldNotes.invoiceNo || '无')}</span> → <span class="change-new">${escapeHtml(newNotes.invoiceNo || '无')}</span></div>`);
        }
        if (oldNotes.location !== newNotes.location) {
          changes.push(`<div class="change-item"><span class="change-label">消费地点:</span> <span class="change-old">${escapeHtml(oldNotes.location || '无')}</span> → <span class="change-new">${escapeHtml(newNotes.location || '无')}</span></div>`);
        }
        if (oldNotes.remark !== newNotes.remark) {
          changes.push(`<div class="change-item"><span class="change-label">备注:</span> <span class="change-old">${escapeHtml(oldNotes.remark || '无')}</span> → <span class="change-new">${escapeHtml(newNotes.remark || '无')}</span></div>`);
        }
      }
      if (item.changes.participantIds !== undefined) {
        const oldIds = item.oldValues && item.oldValues.participantIds ? item.oldValues.participantIds : [];
        const newIds = item.changes.participantIds || [];
        const memberMap = {};
        (currentActivity.members || []).forEach(m => {
          memberMap[m.id] = m.name;
        });
        const oldNames = oldIds.map(id => memberMap[id] || id).join('、');
        const newNames = newIds.map(id => memberMap[id] || id).join('、');
        changes.push(`<div class="change-item"><span class="change-label">参与分摊:</span> <span class="change-old">${oldNames || '无'}</span> → <span class="change-new">${newNames || '无'}</span></div>`);
      }
      changesHtml = changes.join('');
    }
    
    return `
      <div class="timeline-item ${index === 0 ? 'latest' : ''}">
        <div class="timeline-dot">${actionIcon}</div>
        <div class="timeline-content">
          <div class="timeline-header">
            <span class="timeline-action">${actionText}</span>
            <span class="timeline-time">${formatDateTime(item.timestamp)}</span>
          </div>
          <div class="timeline-user">操作人: ${escapeHtml(item.memberName)}</div>
          ${changesHtml ? `<div class="timeline-changes">${changesHtml}</div>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function formatDateTime(dateStr) {
  const date = new Date(dateStr);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
}

function closeExpenseDetailModal() {
  document.getElementById('expenseDetailModal').style.display = 'none';
  currentExpenseId = null;
}

function showEditExpenseModal() {
  if (!currentExpenseId) return;
  
  const expense = currentActivity.expenses.find(e => e.id === currentExpenseId);
  if (!expense) return;
  
  closeExpenseDetailModal();
  
  const modal = document.getElementById('editExpenseModal');
  modal.style.display = 'flex';
  
  document.getElementById('editExpenseDesc').value = expense.description;
  document.getElementById('editExpenseAmount').value = expense.amount;
  document.getElementById('editExpenseCategory').value = expense.category || '其他';
  
  if (currentActivityType.supportsDays) {
    document.getElementById('editDaySelectGroup').style.display = 'block';
    populateEditDaySelect();
    document.getElementById('editExpenseDay').value = expense.dayId || '';
  } else {
    document.getElementById('editDaySelectGroup').style.display = 'none';
  }
  
  const notes = expense.notes || {};
  document.getElementById('editExpenseInvoiceNo').value = notes.invoiceNo || '';
  document.getElementById('editExpenseLocation').value = notes.location || '';
  document.getElementById('editExpenseRemark').value = notes.remark || '';
  
  setEditParticipants(expense.participantIds || currentActivity.members.map(m => m.id));
}

function populateEditDaySelect() {
  const select = document.getElementById('editExpenseDay');
  const days = currentActivity.days || [];
  
  const options = ['<option value="">不分类</option>'];
  days.forEach(day => {
    options.push(`<option value="${day.id}">${escapeHtml(day.name)}</option>`);
  });
  
  select.innerHTML = options.join('');
}

function closeEditExpenseModal() {
  document.getElementById('editExpenseModal').style.display = 'none';
}

document.getElementById('editExpenseForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  
  if (!currentExpenseId) return;
  
  const description = document.getElementById('editExpenseDesc').value.trim();
  const amount = parseFloat(document.getElementById('editExpenseAmount').value);
  const category = document.getElementById('editExpenseCategory').value;
  const dayId = document.getElementById('editExpenseDay').value || null;
  const invoiceNo = document.getElementById('editExpenseInvoiceNo').value.trim();
  const location = document.getElementById('editExpenseLocation').value.trim();
  const remark = document.getElementById('editExpenseRemark').value.trim();
  const participantIds = getSelectedParticipantIds('editExpenseParticipants');
  
  if (!description || isNaN(amount) || amount <= 0) {
    showToast('请填写完整信息', 'error');
    return;
  }
  
  if (participantIds.length === 0) {
    showToast('请至少选择一位参与分摊的成员', 'error');
    return;
  }
  
  try {
    const res = await fetch(`/api/activities/${currentInviteCode}/expenses/${currentExpenseId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memberId,
        description,
        amount,
        category,
        dayId,
        notes: {
          invoiceNo,
          location,
          remark
        },
        participantIds
      })
    });
    
    const data = await res.json();
    
    if (!res.ok) {
      showToast(data.error || '更新失败', 'error');
      return;
    }
    
    closeEditExpenseModal();
    loadActivity();
    showUndoToast('已修改支出，点击撤销', 'update_expense');
    
    setTimeout(() => {
      showExpenseDetail(currentExpenseId);
    }, 300);
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
});

let shareCardImageDataUrl = '';
let shareCardQrCodeUrl = '';

function showShareCard() {
  if (!currentActivity) {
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
    const qrRes = await fetch(`/api/activities/${currentInviteCode}/qrcode`);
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
  const creator = currentActivity.members.find(m => m.isCreator);
  
  document.getElementById('shareCardTitle').textContent = currentActivity.name;
  document.getElementById('shareCardInviteCode').textContent = currentActivity.inviteCode;
  document.getElementById('shareCardCreator').textContent = creator ? creator.name : '创建者';

  const avatarEl = document.getElementById('shareCardAvatar');
  if (creator && creator.name) {
    const firstChar = creator.name.charAt(0);
    avatarEl.textContent = firstChar;
  } else {
    avatarEl.textContent = '👤';
  }

  const totalAmount = currentActivity.expenses.reduce((sum, e) => sum + e.amount, 0);
  const memberCount = currentActivity.members.length;
  const members = currentActivity.members;
  const expenses = currentActivity.expenses;
  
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
  
  const shareValues = Object.values(memberShares);
  const minShare = shareValues.length > 0 ? Math.min(...shareValues) : 0;
  const maxShare = shareValues.length > 0 ? Math.max(...shareValues) : 0;

  document.getElementById('shareCardTotal').textContent = `¥${totalAmount.toFixed(2)}`;
  
  const perPersonEl = document.getElementById('shareCardPerPerson');
  if (hasPartialParticipation && minShare !== maxShare) {
    perPersonEl.textContent = `¥${minShare.toFixed(2)} ~ ¥${maxShare.toFixed(2)}`;
  } else {
    const perPerson = memberCount > 0 ? totalAmount / memberCount : 0;
    perPersonEl.textContent = `¥${perPerson.toFixed(2)}`;
  }
  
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
  const title = `${currentActivity.name} - 多场景AA制分账`;
  const summary = '快来加入活动，一起轻松AA！';
  
  const qqShareUrl = `http://connect.qq.com/widget/shareqq/index.html?url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(title)}&summary=${encodeURIComponent(summary)}&desc=${encodeURIComponent(summary)}`;
  
  window.open(qqShareUrl, '_blank', 'width=600,height=500');
}

function shareToWeibo() {
  if (!shareCardImageDataUrl) {
    showToast('分享卡片生成中，请稍候', 'error');
    return;
  }

  const shareUrl = shareCardQrCodeUrl || window.location.href;
  const title = `${currentActivity.name} - 多场景AA制分账工具`;
  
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
  link.download = `${currentActivity.name || '活动分享'}_卡片.png`;
  link.href = shareCardImageDataUrl;
  link.click();
  showToast('图片已保存', 'success');
}

function isWeChatBrowser() {
  const ua = navigator.userAgent.toLowerCase();
  return ua.match(/MicroMessenger/i) && ua.match(/MicroMessenger/i)[0] === 'micromessenger';
}

function editMemberName(memberId) {
  const member = currentActivity.members.find(m => m.id === memberId);
  if (!member) return;
  
  editingMemberId = memberId;
  document.getElementById('editMemberName').value = member.name;
  document.getElementById('editMemberModal').style.display = 'flex';
  document.getElementById('editMemberName').focus();
}

function closeEditMemberModal() {
  document.getElementById('editMemberModal').style.display = 'none';
  editingMemberId = null;
}

async function saveMemberName() {
  if (!editingMemberId) return;
  
  const newName = document.getElementById('editMemberName').value.trim();
  if (!newName) {
    showToast('请输入昵称', 'error');
    return;
  }
  
  try {
    const res = await fetch(`/api/activities/${currentInviteCode}/members/${editingMemberId}/name`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newName, operatorMemberId: memberId })
    });
    
    const data = await res.json();
    
    if (!res.ok) {
      showToast(data.error || '修改失败', 'error');
      return;
    }
    
    showToast('修改成功', 'success');
    closeEditMemberModal();
    
    await loadActivity();
  } catch (err) {
    console.error(err);
    showToast('修改失败，请稍后重试', 'error');
  }
}

async function removeMember(targetMemberId) {
  const member = currentActivity.members.find(m => m.id === targetMemberId);
  if (!member) return;
  
  const expenseCount = currentActivity.expenses.filter(e => e.memberId === targetMemberId).length;
  let confirmMsg = `确定要移除成员「${member.name}」吗？`;
  if (expenseCount > 0) {
    confirmMsg += `\n\n该成员有 ${expenseCount} 条消费记录，移除后消费记录将保留并标记为"已退出"，结算会自动重新计算。`;
  }
  
  if (!confirm(confirmMsg)) return;
  
  try {
    const res = await fetch(`/api/activities/${currentInviteCode}/members/${targetMemberId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operatorMemberId: memberId })
    });
    
    const data = await res.json();
    
    if (!res.ok) {
      showToast(data.error || '移除失败', 'error');
      return;
    }
    
    loadActivity();
    showUndoToast('已移除成员，点击撤销', 'remove_member');
  } catch (err) {
    console.error(err);
    showToast('移除失败，请稍后重试', 'error');
  }
}

loadActivity();
