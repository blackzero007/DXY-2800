let activityTypes = [];
let selectedType = 'dinner';

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = 'toast show ' + type;
  setTimeout(() => {
    toast.className = 'toast';
  }, 3000);
}

function getUrlParam(name) {
  const params = new URLSearchParams(window.location.search);
  return params.get(name);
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

function removeFromActivityHistory(inviteCode) {
  try {
    let history = getActivityHistory();
    history = history.filter(item => item.code !== inviteCode);
    localStorage.setItem('activityHistory', JSON.stringify(history));
  } catch (e) {
    console.error('移除活动历史失败:', e);
  }
}

async function fetchActivityInfo(inviteCode) {
  try {
    const res = await fetch(`/api/activities/${inviteCode}`);
    if (res.ok) {
      const data = await res.json();
      return {
        name: data.name,
        type: data.type
      };
    }
  } catch (e) {
    console.error('获取活动信息失败:', e);
  }
  return null;
}

async function loadActivityTypes() {
  try {
    const res = await fetch('/api/activity-types');
    const data = await res.json();
    if (res.ok) {
      activityTypes = data;
      renderActivityTypes();
      renderTypeSelect();
      updateExtraFields();
      renderRecentList();
    }
  } catch (err) {
    console.error('加载活动类型失败:', err);
  }
}

function getActivityTypeInfo(type) {
  return activityTypes.find(t => t.type === type) || {};
}

function formatRecentTime(timestamp) {
  if (!timestamp) return '';
  const now = Date.now();
  const diff = now - timestamp;
  
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return Math.floor(diff / 60000) + '分钟前';
  if (diff < 86400000) return Math.floor(diff / 3600000) + '小时前';
  if (diff < 86400000 * 7) return Math.floor(diff / 86400000) + '天前';
  
  const date = new Date(timestamp);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

async function renderRecentList() {
  const recentSection = document.getElementById('recentSection');
  const recentList = document.getElementById('recentList');
  if (!recentSection || !recentList) return;

  const history = getActivityHistory();
  const recentItems = history.slice(0, 6);

  if (recentItems.length === 0) {
    recentSection.style.display = 'none';
    return;
  }

  recentSection.style.display = 'block';

  const itemsWithInfo = await Promise.all(recentItems.map(async (item) => {
    const typeInfo = getActivityTypeInfo(item.type);
    let name = item.name;
    let typeIcon = item.typeIcon || typeInfo.icon || '📋';
    let typeName = item.typeName || typeInfo.name || '活动';

    if (!name) {
      const info = await fetchActivityInfo(item.code);
      if (info) {
        name = info.name;
        const newTypeInfo = getActivityTypeInfo(info.type);
        typeIcon = newTypeInfo.icon || typeIcon;
        typeName = newTypeInfo.name || typeName;
        addToActivityHistory(item.code, {
          name: info.name,
          type: info.type,
          typeIcon: newTypeInfo.icon,
          typeName: newTypeInfo.name
        });
      }
    }

    return {
      ...item,
      name: name || '未命名活动',
      typeIcon,
      typeName
    };
  }));

  recentList.innerHTML = itemsWithInfo.map(item => `
    <div class="recent-item" onclick="quickJoinActivity('${item.code}')" title="${escapeHtml(item.name)}">
      <div class="recent-item-icon">${item.typeIcon}</div>
      <div class="recent-item-info">
        <div class="recent-item-name">${escapeHtml(item.name)}</div>
        <div class="recent-item-meta">
          <span class="recent-item-code">${item.code}</span>
          <span class="recent-item-time">${formatRecentTime(item.lastVisited)}</span>
        </div>
      </div>
      <span class="recent-item-arrow">→</span>
    </div>
  `).join('');
}

async function quickJoinActivity(inviteCode) {
  const activityMemberInfo = getActivityMemberInfo(inviteCode);
  
  if (activityMemberInfo && activityMemberInfo.memberId && activityMemberInfo.memberName) {
    localStorage.setItem('memberId', activityMemberInfo.memberId);
    localStorage.setItem('memberName', activityMemberInfo.memberName);
    autoJoinActivity(inviteCode, activityMemberInfo.memberName);
  } else {
    document.getElementById('inviteCode').value = inviteCode;
    const joinNameInput = document.getElementById('joinName');
    const savedName = localStorage.getItem('memberName');
    if (savedName) {
      joinNameInput.value = savedName;
    }
    joinNameInput.focus();
    
    const joinCard = document.querySelector('.card:nth-child(3)');
    if (joinCard) {
      joinCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      joinCard.style.animation = 'pulse 2s ease-in-out';
    }
  }
}

function renderActivityTypes() {
  const grid = document.getElementById('activityTypesGrid');
  if (!grid) return;

  grid.innerHTML = activityTypes.map(type => `
    <div class="activity-type-card ${type.type === selectedType ? 'active' : ''}" 
         data-type="${type.type}"
         style="--theme-color: ${type.themeColor}">
      <div class="activity-type-icon">${type.icon}</div>
      <div class="activity-type-info">
        <h3>${type.name}</h3>
        <p>${type.description}</p>
      </div>
    </div>
  `).join('');

  grid.querySelectorAll('.activity-type-card').forEach(card => {
    card.addEventListener('click', () => {
      selectedType = card.dataset.type;
      renderActivityTypes();
      document.getElementById('createActivityType').value = selectedType;
      updateExtraFields();
      updateCreateButtonStyle();
    });
  });
}

function renderTypeSelect() {
  const select = document.getElementById('createActivityType');
  if (!select) return;

  select.innerHTML = activityTypes.map(type =>
    `<option value="${type.type}" ${type.type === selectedType ? 'selected' : ''}>
      ${type.icon} ${type.name}
    </option>`
  ).join('');

  select.addEventListener('change', (e) => {
    selectedType = e.target.value;
    renderActivityTypes();
    updateExtraFields();
    updateCreateButtonStyle();
  });
}

function updateExtraFields() {
  const container = document.getElementById('extraFieldsContainer');
  if (!container) return;

  const type = activityTypes.find(t => t.type === selectedType);
  if (!type || !type.fields || type.fields.length === 0) {
    container.innerHTML = '';
    return;
  }

  container.innerHTML = type.fields.map(field => `
    <div class="form-group">
      <label for="extra_${field.name}">${field.label}${field.required ? '' : ' (选填)'}</label>
      <input type="${field.type || 'text'}" 
             id="extra_${field.name}" 
             name="${field.name}"
             placeholder="${field.placeholder || ''}"
             ${field.required ? 'required' : ''}>
    </div>
  `).join('');
}

function updateCreateButtonStyle() {
  const type = activityTypes.find(t => t.type === selectedType);
  const btn = document.getElementById('createBtn');
  if (type && btn) {
    btn.style.background = type.gradient;
  }
}

function getExtraFieldsValues() {
  const type = activityTypes.find(t => t.type === selectedType);
  if (!type || !type.fields || type.fields.length === 0) {
    return {};
  }

  const values = {};
  type.fields.forEach(field => {
    const el = document.getElementById(`extra_${field.name}`);
    if (el && el.value) {
      values[field.name] = el.value.trim();
    }
  });
  return values;
}

async function autoJoinActivity(inviteCode, memberName) {
  const scanNotice = document.getElementById('scanNotice');
  if (scanNotice) {
    scanNotice.className = 'scan-notice loading';
    scanNotice.innerHTML = `
      <span class="scan-icon">⏳</span>
      <div class="scan-text">
        <strong>正在加入活动...</strong>
        <p>以 "${escapeHtml(memberName)}" 的身份自动加入</p>
      </div>
    `;
    scanNotice.style.display = 'flex';
  }

  try {
    const res = await fetch(`/api/activities/${inviteCode}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberName })
    });

    const data = await res.json();

    if (!res.ok) {
      showManualJoinUI(inviteCode, memberName, data.error || '加入失败');
      return;
    }

    localStorage.setItem('memberId', data.member.id);
    localStorage.setItem('memberName', data.member.name);
    
    const activityInfo = await fetchActivityInfo(inviteCode);
    if (activityInfo) {
      const typeInfo = getActivityTypeInfo(activityInfo.type);
      addToActivityHistory(inviteCode, {
        name: activityInfo.name,
        type: activityInfo.type,
        typeIcon: typeInfo.icon,
        typeName: typeInfo.name
      });
    } else {
      addToActivityHistory(inviteCode);
    }

    if (scanNotice) {
      scanNotice.className = 'scan-notice success';
      scanNotice.innerHTML = `
        <span class="scan-icon">✅</span>
        <div class="scan-text">
          <strong>加入成功！</strong>
          <p>正在跳转活动详情页...</p>
        </div>
      `;
    }

    showToast(data.isNew ? '加入成功！' : '欢迎回来！', 'success');
    setTimeout(() => {
      window.location.href = `/activity.html?code=${inviteCode}`;
    }, 600);
  } catch (err) {
    showManualJoinUI(inviteCode, memberName, '网络错误，请稍后重试');
    console.error(err);
  }
}

function showManualJoinUI(inviteCode, memberName, errorMsg) {
  const scanNotice = document.getElementById('scanNotice');
  if (scanNotice) {
    scanNotice.className = 'scan-notice';
    scanNotice.innerHTML = `
      <span class="scan-icon">📱</span>
      <div class="scan-text">
        <strong>扫码加入活动</strong>
        <p>邀请码已自动填入，请在下方输入你的姓名，点击"加入活动"即可</p>
      </div>
    `;
    scanNotice.style.display = 'flex';
  }

  document.getElementById('inviteCode').value = inviteCode.toUpperCase();
  const joinNameInput = document.getElementById('joinName');
  if (memberName) {
    joinNameInput.value = memberName;
  }

  if (errorMsg) {
    showToast(errorMsg, 'error');
  }

  setTimeout(() => {
    joinNameInput.focus();
    if (joinNameInput.value) {
      joinNameInput.select();
    }

    const joinCard = document.querySelector('.card:nth-child(3)');
    if (joinCard) {
      joinCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      joinCard.style.animation = 'pulse 2s ease-in-out';
    }
  }, 300);
}

function initFromUrl() {
  const code = getUrlParam('code');
  if (code && code.length === 6) {
    const inviteCode = code.toUpperCase();
    const savedName = localStorage.getItem('memberName');

    if (savedName) {
      autoJoinActivity(inviteCode, savedName);
    } else {
      showManualJoinUI(inviteCode, '');
    }
  }
}

document.getElementById('createForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const name = document.getElementById('activityName').value.trim();
  const creatorName = document.getElementById('creatorName').value.trim();
  const extraFields = getExtraFieldsValues();

  if (!name || !creatorName) {
    showToast('请填写完整信息', 'error');
    return;
  }

  try {
    const res = await fetch('/api/activities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        type: selectedType,
        name, 
        creatorName,
        extraFields 
      })
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '创建失败', 'error');
      return;
    }

    const member = data.members[0];
    localStorage.setItem('memberId', member.id);
    localStorage.setItem('memberName', member.name);
    
    const typeInfo = getActivityTypeInfo(selectedType);
    addToActivityHistory(data.inviteCode, {
      name: name,
      type: selectedType,
      typeIcon: typeInfo.icon,
      typeName: typeInfo.name
    });

    showToast('活动创建成功！', 'success');
    setTimeout(() => {
      window.location.href = `/activity.html?code=${data.inviteCode}&created=1`;
    }, 800);
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
});

document.getElementById('joinForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const inviteCode = document.getElementById('inviteCode').value.trim().toUpperCase();
  const memberName = document.getElementById('joinName').value.trim();

  if (!inviteCode || !memberName) {
    showToast('请填写完整信息', 'error');
    return;
  }

  if (inviteCode.length !== 6) {
    showToast('邀请码为6位', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/activities/${inviteCode}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberName })
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '加入失败', 'error');
      return;
    }

    localStorage.setItem('memberId', data.member.id);
    localStorage.setItem('memberName', data.member.name);
    
    const activityInfo = await fetchActivityInfo(inviteCode);
    if (activityInfo) {
      const typeInfo = getActivityTypeInfo(activityInfo.type);
      addToActivityHistory(inviteCode, {
        name: activityInfo.name,
        type: activityInfo.type,
        typeIcon: typeInfo.icon,
        typeName: typeInfo.name
      });
    } else {
      addToActivityHistory(inviteCode);
    }

    showToast(data.isNew ? '加入成功！' : '欢迎回来！', 'success');
    setTimeout(() => {
      window.location.href = `/activity.html?code=${inviteCode}`;
    }, 800);
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
});

document.getElementById('inviteCode').addEventListener('input', (e) => {
  e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
});

let globalReminderCheckInterval = null;
let globalLastReminderDates = {};

function startGlobalReminderCheck() {
  if (globalReminderCheckInterval) {
    clearInterval(globalReminderCheckInterval);
  }
  
  checkGlobalReminders();
  globalReminderCheckInterval = setInterval(checkGlobalReminders, 60000);
}

function stopGlobalReminderCheck() {
  if (globalReminderCheckInterval) {
    clearInterval(globalReminderCheckInterval);
    globalReminderCheckInterval = null;
  }
}

async function checkGlobalReminders() {
  const memberId = localStorage.getItem('memberId');
  if (!memberId) return;
  
  try {
    const res = await fetch(`/api/reminders/pending?memberId=${memberId}`);
    if (!res.ok) return;
    
    const reminders = await res.json();
    if (!reminders || reminders.length === 0) return;
    
    const today = new Date().toDateString();
    
    for (const reminder of reminders) {
      const lastReminded = globalLastReminderDates[reminder.inviteCode];
      if (lastReminded === today) continue;
      
      if (reminder.remindExpense || reminder.remindPayment) {
        let title = '';
        let body = '';
        
        if (reminder.remindExpense && reminder.remindPayment) {
          title = '🔔 催款提醒';
          body = `「${reminder.name}」您还未填写消费记录，且需付款 ¥${reminder.needsToPayAmount.toFixed(2)}，请尽快处理！`;
        } else if (reminder.remindExpense) {
          title = '📝 消费记录提醒';
          body = `「${reminder.name}」您还未填写消费记录，请尽快补充您的消费信息！`;
        } else if (reminder.remindPayment) {
          title = '💰 付款提醒';
          body = `「${reminder.name}」您需付款 ¥${reminder.needsToPayAmount.toFixed(2)}，请尽快转账！`;
        }
        
        if (title && body) {
          sendGlobalNotification(title, body, reminder.inviteCode);
          globalLastReminderDates[reminder.inviteCode] = today;
          acknowledgeGlobalReminder(reminder.inviteCode, memberId);
        }
      }
    }
  } catch (err) {
    console.error('检查全局提醒失败:', err);
  }
}

function sendGlobalNotification(title, body, inviteCode) {
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return;
  }
  
  try {
    const notification = new Notification(title, {
      body: body,
      icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">🔔</text></svg>',
      badge: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">💰</text></svg>',
      tag: `global_reminder_${inviteCode}`,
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
    console.error('发送全局通知失败:', err);
  }
}

async function acknowledgeGlobalReminder(inviteCode, memberId) {
  try {
    await fetch(`/api/reminders/${inviteCode}/acknowledge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberId })
    });
  } catch (err) {
    console.error('确认全局提醒失败:', err);
  }
}

if (localStorage.getItem('memberId')) {
  startGlobalReminderCheck();
}

loadActivityTypes();
initFromUrl();
