import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function exportHistoryPdf(historyItems) {
  const doc = new jsPDF();
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text('MediCheck — Scan History Report', 14, 16);

  doc.setTextColor(71, 85, 105);
  doc.setFontSize(9);
  doc.text(
    `Generated: ${new Date().toLocaleString('en-IN')} | Indicative check, not a lab test. Consult a pharmacist or doctor.`,
    14,
    34
  );

  const rows = historyItems.map((item) => [
    new Date(item.createdAt).toLocaleDateString('en-IN'),
    item.medicineName || 'Unknown',
    item.batchNo || '—',
    `${item.trustScore}/100`,
    item.verdict,
    (item.topReason || '').slice(0, 62),
  ]);

  autoTable(doc, {
    startY: 40,
    head: [['Date', 'Medicine', 'Batch', 'Score', 'Status', 'Key Reason']],
    body: rows,
    headStyles: { fillColor: [15, 118, 110], fontSize: 9 },
    styles: { fontSize: 8, cellPadding: 2.5 },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 4) {
        const val = data.cell.raw;
        if (val === 'RED') data.cell.styles.textColor = [185, 28, 28];
        else if (val === 'YELLOW') data.cell.styles.textColor = [161, 98, 7];
        else if (val === 'GREEN') data.cell.styles.textColor = [21, 128, 61];
      }
    },
  });

  doc.save(`medicheck-history-${new Date().toISOString().slice(0, 10)}.pdf`);
}
