let allActivities = [];
let filteredActivities = [];
let selectedCodes = new Set();
let activityTypes = [];

const memberId = localStorage.getItem('memberId');
const memberName = localStorage.getItem('memberName');

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = 'toast show ' + type;
  setTimeout(() => {
    toast.className = 'toast';
  }, 3000);
}

function goBack() {
  window.location.href = '/';
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(text));
  return div.innerHTML;
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`;
}

function formatDateFull(dateStr) {
  const date = new Date(dateStr);
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

async function loadActivityTypes() {
  try {
    const res = await fetch('/api/activity-types');
    const data = await res.json();
    if (res.ok) {
      activityTypes = data;
      renderTypeFilter();
    }
  } catch (err) {
    console.error('加载活动类型失败:', err);
  }
}

function renderTypeFilter() {
  const select = document.getElementById('activityTypeFilter');
  if (!select) return;

  const options = ['<option value="all">全部类型</option>'];
  activityTypes.forEach(type => {
    options.push(`<option value="${type.type}">${type.icon} ${type.name}</option>`);
  });
  select.innerHTML = options.join('');
}

async function loadActivities() {
  const historyCodes = getActivityHistory();

  if (historyCodes.length === 0) {
    allActivities = [];
    applyFiltersAndSort();
    return;
  }

  try {
    const res = await fetch('/api/activities/batch/get', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inviteCodes: historyCodes })
    });
    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '加载失败', 'error');
      return;
    }

    allActivities = data;
    applyFiltersAndSort();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function getActivityHistory() {
  try {
    const raw = localStorage.getItem('activityHistory') || '[]';
    const history = JSON.parse(raw);
    return history.map(item => {
      if (typeof item === 'string') {
        return item;
      }
      return item.code;
    });
  } catch (e) {
    return [];
  }
}

function removeFromActivityHistory(inviteCodes) {
  try {
    const raw = localStorage.getItem('activityHistory') || '[]';
    let history = JSON.parse(raw);
    const codesToRemove = Array.isArray(inviteCodes) ? inviteCodes : [inviteCodes];
    history = history.filter(item => {
      const code = typeof item === 'string' ? item : item.code;
      return !codesToRemove.includes(code);
    });
    localStorage.setItem('activityHistory', JSON.stringify(history));
  } catch (e) {
    console.error('移除活动历史失败:', e);
  }
}

function applyFiltersAndSort() {
  let result = [...allActivities];

  const searchName = document.getElementById('searchName').value.trim().toLowerCase();
  if (searchName) {
    result = result.filter(a => a.name.toLowerCase().includes(searchName));
  }

  const typeFilter = document.getElementById('activityTypeFilter').value;
  if (typeFilter !== 'all') {
    result = result.filter(a => a.type === typeFilter);
  }

  const statusFilter = document.getElementById('statusFilter').value;
  if (statusFilter === 'active') {
    result = result.filter(a => !a.archived);
  } else if (statusFilter === 'archived') {
    result = result.filter(a => a.archived);
  }

  const startDate = document.getElementById('startDate').value;
  if (startDate) {
    result = result.filter(a => new Date(a.createdAt) >= new Date(startDate));
  }

  const endDate = document.getElementById('endDate').value;
  if (endDate) {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    result = result.filter(a => new Date(a.createdAt) <= end);
  }

  const minAmount = parseFloat(document.getElementById('minAmount').value);
  if (!isNaN(minAmount) && minAmount > 0) {
    result = result.filter(a => a.totalAmount >= minAmount);
  }

  const maxAmount = parseFloat(document.getElementById('maxAmount').value);
  if (!isNaN(maxAmount) && maxAmount > 0) {
    result = result.filter(a => a.totalAmount <= maxAmount);
  }

  const sortBy = document.getElementById('sortBy').value;
  const [field, order] = sortBy.split('_');
  result.sort((a, b) => {
    let valA, valB;
    if (field === 'name') {
      valA = a.name.toLowerCase();
      valB = b.name.toLowerCase();
    } else if (field === 'createdAt') {
      valA = new Date(a.createdAt).getTime();
      valB = new Date(b.createdAt).getTime();
    } else if (field === 'totalAmount') {
      valA = a.totalAmount;
      valB = b.totalAmount;
    } else if (field === 'memberCount') {
      valA = a.memberCount;
      valB = b.memberCount;
    }

    if (order === 'asc') {
      return valA > valB ? 1 : -1;
    } else {
      return valA < valB ? 1 : -1;
    }
  });

  filteredActivities = result;
  renderActivityList();
  updateSelectionUI();
}

function renderActivityList() {
  const listEl = document.getElementById('activityList');
  const countEl = document.getElementById('activityCount');

  countEl.textContent = filteredActivities.length;

  if (filteredActivities.length === 0) {
    listEl.innerHTML = '<p class="empty">暂无符合条件的活动记录</p>';
    return;
  }

  listEl.innerHTML = filteredActivities.map(activity => {
    const isSelected = selectedCodes.has(activity.inviteCode);
    const typeInfo = activityTypes.find(t => t.type === activity.type) || {};

    return `
      <div class="history-item ${activity.archived ? 'archived' : ''} ${isSelected ? 'selected' : ''}" 
           data-code="${activity.inviteCode}">
        <label class="history-checkbox" onclick="event.stopPropagation()">
          <input type="checkbox" ${isSelected ? 'checked' : ''} 
                 onchange="toggleSelect('${activity.inviteCode}')">
        </label>
        
        <div class="history-main" onclick="openActivity('${activity.inviteCode}')">
          <div class="history-icon" style="background: ${activity.gradient || typeInfo.gradient || '#ccc'}">
            ${activity.typeIcon || typeInfo.icon || '📋'}
          </div>
          
          <div class="history-info">
            <div class="history-title">
              <span class="history-name">${escapeHtml(activity.name)}</span>
              ${activity.archived ? '<span class="archived-badge">已归档</span>' : ''}
            </div>
            <div class="history-meta">
              <span class="history-type">${activity.typeName || typeInfo.name || '活动'}</span>
              <span class="dot">·</span>
              <span>👥 ${activity.memberCount}人</span>
              <span class="dot">·</span>
              <span>💰 ${activity.expenseCount}笔支出</span>
            </div>
            <div class="history-date">创建于 ${formatDateFull(activity.createdAt)}</div>
          </div>
          
          <div class="history-amount">
            <div class="amount-label">总金额</div>
            <div class="amount-value">¥${activity.totalAmount.toFixed(2)}</div>
            ${activity.userPaid !== undefined ? `<div class="amount-sub">我垫付 ¥${activity.userPaid.toFixed(2)}</div>` : ''}
          </div>
        </div>
        
        <div class="history-actions" onclick="event.stopPropagation()">
          ${activity.archived 
            ? `<button class="action-btn" onclick="unarchiveActivity('${activity.inviteCode}')" title="取消归档">📂 取消归档</button>`
            : `<button class="action-btn" onclick="archiveActivity('${activity.inviteCode}')" title="归档">📦 归档</button>`
          }
          <button class="action-btn danger" onclick="deleteActivity('${activity.inviteCode}')" title="删除">🗑️ 删除</button>
        </div>
      </div>
    `;
  }).join('');
}

function openActivity(inviteCode) {
  window.location.href = `/activity.html?code=${inviteCode}`;
}

function toggleSelect(inviteCode) {
  if (selectedCodes.has(inviteCode)) {
    selectedCodes.delete(inviteCode);
  } else {
    selectedCodes.add(inviteCode);
  }
  updateSelectionUI();
  renderActivityList();
}

function toggleSelectAll() {
  const selectAllEl = document.getElementById('selectAll');
  if (selectAllEl.checked) {
    filteredActivities.forEach(a => selectedCodes.add(a.inviteCode));
  } else {
    selectedCodes.clear();
  }
  updateSelectionUI();
  renderActivityList();
}

function updateSelectionUI() {
  const count = selectedCodes.size;
  document.getElementById('selectedCount').textContent = `已选 ${count} 项`;
  
  const selectAllEl = document.getElementById('selectAll');
  if (filteredActivities.length > 0 && count === filteredActivities.length) {
    selectAllEl.checked = true;
    selectAllEl.indeterminate = false;
  } else if (count === 0) {
    selectAllEl.checked = false;
    selectAllEl.indeterminate = false;
  } else {
    selectAllEl.checked = false;
    selectAllEl.indeterminate = true;
  }

  const hasSelected = count > 0;
  const hasActive = Array.from(selectedCodes).some(code => {
    const activity = allActivities.find(a => a.inviteCode === code);
    return activity && !activity.archived;
  });
  const hasArchived = Array.from(selectedCodes).some(code => {
    const activity = allActivities.find(a => a.inviteCode === code);
    return activity && activity.archived;
  });

  document.getElementById('batchArchiveBtn').disabled = !hasActive;
  document.getElementById('batchUnarchiveBtn').disabled = !hasArchived;
  document.getElementById('batchDeleteBtn').disabled = !hasSelected;
}

async function archiveActivity(inviteCode) {
  if (!confirm('确定要归档这个活动吗？归档后活动将不会出现在默认列表中。')) return;

  try {
    const res = await fetch(`/api/activities/${inviteCode}/archive`, {
      method: 'POST'
    });
    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '归档失败', 'error');
      return;
    }

    showToast('已归档', 'success');
    loadActivities();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

async function unarchiveActivity(inviteCode) {
  if (!confirm('确定要取消归档这个活动吗？')) return;

  try {
    const res = await fetch(`/api/activities/${inviteCode}/unarchive`, {
      method: 'POST'
    });
    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '取消归档失败', 'error');
      return;
    }

    showToast('已取消归档', 'success');
    loadActivities();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

async function deleteActivity(inviteCode) {
  if (!confirm('确定要删除这个活动吗？此操作不可恢复，所有相关数据将被永久删除！')) return;

  try {
    const res = await fetch('/api/activities/batch/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inviteCodes: [inviteCode] })
    });
    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '删除失败', 'error');
      return;
    }

    showToast('已删除', 'success');
    selectedCodes.delete(inviteCode);
    removeFromActivityHistory(inviteCode);
    loadActivities();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

async function batchArchive() {
  const codesToArchive = Array.from(selectedCodes).filter(code => {
    const activity = allActivities.find(a => a.inviteCode === code);
    return activity && !activity.archived;
  });

  if (codesToArchive.length === 0) {
    showToast('请选择要归档的活动', 'error');
    return;
  }

  if (!confirm(`确定要归档选中的 ${codesToArchive.length} 个活动吗？`)) return;

  try {
    const res = await fetch('/api/activities/batch/archive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inviteCodes: codesToArchive })
    });
    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '批量归档失败', 'error');
      return;
    }

    showToast(`成功归档 ${data.count} 个活动`, 'success');
    selectedCodes.clear();
    loadActivities();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

async function batchUnarchive() {
  const codesToUnarchive = Array.from(selectedCodes).filter(code => {
    const activity = allActivities.find(a => a.inviteCode === code);
    return activity && activity.archived;
  });

  if (codesToUnarchive.length === 0) {
    showToast('请选择要取消归档的活动', 'error');
    return;
  }

  if (!confirm(`确定要取消归档选中的 ${codesToUnarchive.length} 个活动吗？`)) return;

  try {
    let successCount = 0;
    for (const code of codesToUnarchive) {
      const res = await fetch(`/api/activities/${code}/unarchive`, {
        method: 'POST'
      });
      if (res.ok) successCount++;
    }

    showToast(`成功取消归档 ${successCount} 个活动`, 'success');
    selectedCodes.clear();
    loadActivities();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

async function batchDelete() {
  if (selectedCodes.size === 0) {
    showToast('请选择要删除的活动', 'error');
    return;
  }

  if (!confirm(`确定要删除选中的 ${selectedCodes.size} 个活动吗？此操作不可恢复！`)) return;

  try {
    const res = await fetch('/api/activities/batch/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inviteCodes: Array.from(selectedCodes) })
    });
    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '批量删除失败', 'error');
      return;
    }

    showToast(`成功删除 ${data.count} 个活动`, 'success');
    removeFromActivityHistory(Array.from(selectedCodes));
    selectedCodes.clear();
    loadActivities();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function resetFilters() {
  document.getElementById('searchName').value = '';
  document.getElementById('activityTypeFilter').value = 'all';
  document.getElementById('statusFilter').value = 'all';
  document.getElementById('startDate').value = '';
  document.getElementById('endDate').value = '';
  document.getElementById('minAmount').value = '';
  document.getElementById('maxAmount').value = '';
  document.getElementById('sortBy').value = 'createdAt_desc';
  applyFiltersAndSort();
}

function bindFilterEvents() {
  const filterInputs = [
    'searchName', 'activityTypeFilter', 'statusFilter',
    'startDate', 'endDate', 'minAmount', 'maxAmount', 'sortBy'
  ];

  filterInputs.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      const eventType = (el.tagName === 'SELECT' || id === 'sortBy') ? 'change' : 'input';
      el.addEventListener(eventType, () => {
        applyFiltersAndSort();
      });
    }
  });
}

loadActivityTypes();
loadActivities();
bindFilterEvents();
