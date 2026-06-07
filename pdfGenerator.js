const PDFDocument = require('pdfkit');
const { calculateSettlement } = require('./settlement');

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

function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : { r: 0, g: 0, b: 0 };
}

function generateSettlementPDF(dinner) {
  return new Promise((resolve, reject) => {
    try {
      const settlement = calculateSettlement(dinner);
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 40, bottom: 40, left: 40, right: 40 },
        info: {
          Title: `${dinner.name} - 结算报表`,
          Author: '聚餐AA制分账工具',
          Subject: '聚餐结算报表'
        }
      });

      const chunks = [];
      doc.on('data', chunk => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width - 80;
      let y = 40;

      doc.rect(0, 0, doc.page.width, 100)
         .fill('#667eea');

      doc.fillColor('#ffffff')
         .fontSize(24)
         .font('Helvetica-Bold')
         .text('📊 聚餐结算报表', 40, 35, { width: pageWidth, align: 'left' });

      doc.fontSize(14)
         .font('Helvetica')
         .text(dinner.name, 40, 65, { width: pageWidth, align: 'left' });

      y = 120;

      doc.fillColor('#333333')
         .fontSize(12)
         .font('Helvetica');

      const inviteText = `邀请码: ${dinner.inviteCode}`;
      const dateText = `生成时间: ${new Date().toLocaleString('zh-CN')}`;
      doc.text(inviteText, 40, y, { width: pageWidth / 2 });
      doc.text(dateText, 40 + pageWidth / 2, y, { width: pageWidth / 2, align: 'right' });
      y += 25;

      const summaryY = y;
      const summaryWidth = (pageWidth - 20) / 3;
      const summaryHeight = 70;

      const summaryItems = [
        { label: '总金额', value: `¥${settlement.totalAmount.toFixed(2)}`, color: '#667eea' },
        { label: '人均金额', value: `¥${settlement.perPerson.toFixed(2)}`, color: '#f093fb' },
        { label: '参与人数', value: `${settlement.memberCount} 人`, color: '#4facfe' }
      ];

      summaryItems.forEach((item, index) => {
        const x = 40 + index * (summaryWidth + 10);
        doc.rect(x, y, summaryWidth, summaryHeight, 10)
           .fill(item.color + '20');
        doc.fillColor(item.color)
           .fontSize(11)
           .font('Helvetica')
           .text(item.label, x, y + 15, { width: summaryWidth, align: 'center' });
        doc.fillColor('#333333')
           .fontSize(20)
           .font('Helvetica-Bold')
           .text(item.value, x, y + 35, { width: summaryWidth, align: 'center' });
      });
      y += summaryHeight + 25;

      doc.fillColor('#333333')
         .fontSize(16)
         .font('Helvetica-Bold')
         .text('📈 消费分类统计', 40, y);
      y += 25;

      if (settlement.categoryStats && settlement.categoryStats.length > 0) {
        const barMaxWidth = pageWidth * 0.6;
        const barHeight = 20;
        const barGap = 12;

        const maxAmount = Math.max(...settlement.categoryStats.map(s => s.amount));

        settlement.categoryStats.forEach((stat, index) => {
          const icon = CATEGORY_ICONS[stat.category] || '📦';
          const color = CATEGORY_COLORS[stat.category] || '#ccc';
          const rgb = hexToRgb(color);

          const barWidth = (stat.amount / maxAmount) * barMaxWidth;

          doc.fillColor('#333333')
             .fontSize(11)
             .font('Helvetica')
             .text(`${icon} ${stat.category}`, 40, y + 3, { width: 90 });

          doc.rect(135, y, barMaxWidth, barHeight)
             .fill('#f0f0f0');

          doc.rect(135, y, barWidth, barHeight)
             .fill(color);

          doc.fillColor('#ffffff')
             .fontSize(10)
             .font('Helvetica-Bold');
          if (barWidth > 60) {
            doc.text(`¥${stat.amount.toFixed(2)}`, 135, y + 5, { width: barWidth, align: 'center' });
          }

          doc.fillColor('#666666')
             .fontSize(10)
             .font('Helvetica')
             .text(`${stat.percentage.toFixed(1)}% · ${stat.count}笔`, 140 + barMaxWidth, y + 4);

          y += barHeight + barGap;
        });
      } else {
        doc.fillColor('#999999')
           .fontSize(12)
           .font('Helvetica')
           .text('暂无分类数据', 40, y);
        y += 20;
      }
      y += 10;

      if (y > 650) {
        doc.addPage();
        y = 40;
      }

      doc.fillColor('#333333')
         .fontSize(16)
         .font('Helvetica-Bold')
         .text('💰 支出明细', 40, y);
      y += 25;

      doc.fillColor('#667eea')
         .fontSize(11)
         .font('Helvetica-Bold');
      doc.text('项目', 40, y, { width: pageWidth * 0.35 });
      doc.text('分类', 40 + pageWidth * 0.35, y, { width: pageWidth * 0.2 });
      doc.text('垫付人', 40 + pageWidth * 0.55, y, { width: pageWidth * 0.2 });
      doc.text('金额', 40 + pageWidth * 0.75, y, { width: pageWidth * 0.25, align: 'right' });
      y += 5;

      doc.moveTo(40, y).lineTo(40 + pageWidth, y).stroke('#e0e0e0');
      y += 10;

      const sortedExpenses = [...dinner.expenses].sort((a, b) =>
        new Date(b.createdAt) - new Date(a.createdAt)
      );

      doc.fontSize(10)
         .font('Helvetica');

      sortedExpenses.forEach((expense, index) => {
        if (y > 780) {
          doc.addPage();
          y = 40;
        }

        const category = expense.category || '其他';
        const icon = CATEGORY_ICONS[category] || '📦';

        doc.fillColor('#333333')
           .text(expense.description, 40, y + 3, { width: pageWidth * 0.35 });

        doc.fillColor(CATEGORY_COLORS[category] || '#666')
           .text(`${icon} ${category}`, 40 + pageWidth * 0.35, y + 3, { width: pageWidth * 0.2 });

        doc.fillColor('#666666')
           .text(expense.memberName, 40 + pageWidth * 0.55, y + 3, { width: pageWidth * 0.2 });

        doc.fillColor('#333333')
           .font('Helvetica-Bold')
           .text(`¥${expense.amount.toFixed(2)}`, 40 + pageWidth * 0.75, y + 3, { width: pageWidth * 0.25, align: 'right' });

        doc.font('Helvetica');

        y += 22;

        if (index < sortedExpenses.length - 1) {
          doc.moveTo(40, y - 2).lineTo(40 + pageWidth, y - 2).stroke('#f0f0f0');
        }
      });

      const totalAmount = dinner.expenses.reduce((sum, e) => sum + e.amount, 0);
      doc.moveTo(40, y).lineTo(40 + pageWidth, y).stroke('#667eea');
      y += 8;
      doc.fillColor('#333333')
         .fontSize(12)
         .font('Helvetica-Bold')
         .text(`合计: ¥${totalAmount.toFixed(2)}`, 40, y, { width: pageWidth, align: 'right' });
      y += 25;

      if (y > 650) {
        doc.addPage();
        y = 40;
      }

      doc.fillColor('#333333')
         .fontSize(16)
         .font('Helvetica-Bold')
         .text('👤 个人明细', 40, y);
      y += 25;

      settlement.balances.forEach(balance => {
        if (y > 780) {
          doc.addPage();
          y = 40;
        }

        const isPositive = balance.balance > 0.01;
        const isNegative = balance.balance < -0.01;
        const balanceColor = isPositive ? '#22c55e' : (isNegative ? '#ef4444' : '#666666');
        const balanceText = isPositive
          ? `+¥${balance.balance.toFixed(2)} (应收)`
          : (isNegative
            ? `-¥${Math.abs(balance.balance).toFixed(2)} (应付)`
            : `¥0.00`);

        doc.rect(40, y, pageWidth, 50, 8)
           .fill('#f9fafb');

        doc.fillColor('#333333')
           .fontSize(13)
           .font('Helvetica-Bold')
           .text(balance.memberName, 55, y + 10);

        doc.fillColor('#666666')
           .fontSize(10)
           .font('Helvetica')
           .text(`已垫付: ¥${balance.paid.toFixed(2)}`, 55, y + 28);

        doc.fillColor(balanceColor)
           .fontSize(14)
           .font('Helvetica-Bold')
           .text(balanceText, 40, y + 15, { width: pageWidth - 30, align: 'right' });

        y += 60;
      });
      y += 10;

      if (y > 650) {
        doc.addPage();
        y = 40;
      }

      doc.fillColor('#333333')
         .fontSize(16)
         .font('Helvetica-Bold')
         .text('💸 转账方案', 40, y);
      y += 25;

      if (settlement.transfers.length === 0) {
        doc.fillColor('#999999')
           .fontSize(12)
           .font('Helvetica')
           .text('暂无转账需求，账目已平', 40, y);
      } else {
        settlement.transfers.forEach((transfer, index) => {
          if (y > 780) {
            doc.addPage();
            y = 40;
          }

          doc.rect(40, y, pageWidth, 45, 8)
             .fill('#fef3c7');

          doc.fillColor('#333333')
             .fontSize(12)
             .font('Helvetica');

          const fromText = transfer.from;
          const arrowText = '  →  ';
          const toText = transfer.to;
          const amountText = `¥${transfer.amount.toFixed(2)}`;

          doc.fontSize(12)
             .fillColor('#ef4444')
             .font('Helvetica-Bold')
             .text(fromText, 55, y + 15, { width: pageWidth * 0.3 });

          doc.fillColor('#666666')
             .font('Helvetica')
             .text('→', 40 + pageWidth * 0.35, y + 15, { width: 40, align: 'center' });

          doc.fillColor('#22c55e')
             .font('Helvetica-Bold')
             .text(toText, 40 + pageWidth * 0.45, y + 15, { width: pageWidth * 0.3 });

          doc.fillColor('#f59e0b')
             .fontSize(14)
             .font('Helvetica-Bold')
             .text(amountText, 40, y + 15, { width: pageWidth - 30, align: 'right' });

          y += 55;
        });
      }
      y += 20;

      doc.moveTo(40, doc.page.height - 80)
         .lineTo(40 + pageWidth, doc.page.height - 80)
         .stroke('#e0e0e0');

      doc.fillColor('#999999')
         .fontSize(10)
         .font('Helvetica')
         .text('由 聚餐AA制分账工具 生成', 40, doc.page.height - 65, { width: pageWidth, align: 'center' });
      doc.text(`邀请码: ${dinner.inviteCode}`, 40, doc.page.height - 50, { width: pageWidth, align: 'center' });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = { generateSettlementPDF };
