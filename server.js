const express = require('express');
const cors = require('cors');
const path = require('path');
const QRCode = require('qrcode');
const store = require('./store');
const { calculateSettlement } = require('./settlement');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/dinners', (req, res) => {
  try {
    const { name, creatorName } = req.body;

    if (!name || !creatorName) {
      return res.status(400).json({ error: '聚餐名称和创建者姓名不能为空' });
    }

    const dinner = store.createDinner(name.trim(), creatorName.trim());
    res.json(dinner);
  } catch (err) {
    console.error('创建聚餐失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/dinners/:inviteCode', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const dinner = store.getDinner(inviteCode.toUpperCase());

    if (!dinner) {
      return res.status(404).json({ error: '聚餐不存在，请检查邀请码' });
    }

    res.json(dinner);
  } catch (err) {
    console.error('获取聚餐信息失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/dinners/:inviteCode/qrcode', async (req, res) => {
  try {
    const { inviteCode } = req.params;
    const dinner = store.getDinner(inviteCode.toUpperCase());

    if (!dinner) {
      return res.status(404).json({ error: '聚餐不存在' });
    }

    const protocol = req.protocol;
    const host = req.get('host');
    const inviteUrl = `${protocol}://${host}/?code=${inviteCode.toUpperCase()}`;

    const qrDataUrl = await QRCode.toDataURL(inviteUrl, {
      width: 300,
      margin: 2,
      color: {
        dark: '#333333',
        light: '#ffffff'
      }
    });

    res.json({ qrCode: qrDataUrl, inviteUrl });
  } catch (err) {
    console.error('生成二维码失败:', err);
    res.status(500).json({ error: '生成二维码失败' });
  }
});

app.post('/api/dinners/:inviteCode/join', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const { memberName } = req.body;

    if (!memberName) {
      return res.status(400).json({ error: '姓名不能为空' });
    }

    const result = store.joinDinner(inviteCode.toUpperCase(), memberName.trim());

    if (!result) {
      return res.status(404).json({ error: '聚餐不存在，请检查邀请码' });
    }

    res.json(result);
  } catch (err) {
    console.error('加入聚餐失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.post('/api/dinners/:inviteCode/expenses', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const { memberId, description, amount } = req.body;

    if (!memberId || !description || amount === undefined || amount === null) {
      return res.status(400).json({ error: '成员ID、描述和金额不能为空' });
    }

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ error: '金额必须是有效的正数' });
    }

    const expense = store.addExpense(
      inviteCode.toUpperCase(),
      memberId,
      description.trim(),
      numAmount
    );

    if (!expense) {
      return res.status(404).json({ error: '聚餐或成员不存在' });
    }

    res.json(expense);
  } catch (err) {
    console.error('添加支出失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.delete('/api/dinners/:inviteCode/expenses/:expenseId', (req, res) => {
  try {
    const { inviteCode, expenseId } = req.params;
    const success = store.deleteExpense(inviteCode.toUpperCase(), expenseId);

    if (!success) {
      return res.status(404).json({ error: '支出记录不存在' });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('删除支出失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/dinners/:inviteCode/settlement', (req, res) => {
  try {
    const { inviteCode } = req.params;
    const dinner = store.getDinner(inviteCode.toUpperCase());

    if (!dinner) {
      return res.status(404).json({ error: '聚餐不存在' });
    }

    const settlement = calculateSettlement(dinner);
    res.json(settlement);
  } catch (err) {
    console.error('计算结算失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`聚餐分账工具服务已启动: http://localhost:${PORT}`);
});
