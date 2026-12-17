import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { ProviderPassportSummary, ProviderPublic } from '../types';

export async function downloadSkillPassportPdf(
  provider: ProviderPublic,
  passport: ProviderPassportSummary,
  profileUrl: string
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const qrDataUrl = await QRCode.toDataURL(profileUrl, {
    width: 240,
    margin: 1,
    color: { dark: '#0f172a', light: '#ffffff' },
  });

  // Header band
  doc.setFillColor(29, 78, 216); // blue-700
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('Service Company · Worker Skill Passport', 14, 15);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Verified Local Professional Profile · Generated ${new Date().toLocaleDateString('en-IN')}`, 14, 24);

  // QR Code top right inside card area
  doc.addImage(qrDataUrl, 'PNG', 158, 40, 36, 36);
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(7.5);
  doc.text('Scan to view live profile', 158, 80);

  // Provider Overview
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(provider.fullName, 14, 48);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  doc.text(
    `${provider.businessType || 'Service Specialist'} · ${(provider.cities || []).join(', ') || 'India'}`,
    14,
    55
  );
  doc.text(
    `Rating: ${passport.averageRating.toFixed(1)} / 5 (${passport.totalReviews} reviews) · ${passport.yearsOnPlatform} yrs on platform`,
    14,
    62
  );
  doc.text(
    `Categories: ${provider.categories.join(', ')}`,
    14,
    69,
    { maxWidth: 138 }
  );

  // Metrics Box
  let y = 88;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, y, 182, 26, 2, 2, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Verified Service Metrics', 18, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const metricsRow = [
    passport.visibility.showCompletedJobs ? `Completed Jobs: ${passport.totalCompletedJobs}` : null,
    passport.visibility.showRepeatCustomers ? `Repeat Customers: ${passport.repeatCustomersCount}` : null,
    passport.visibility.showResponseTime ? `Avg Response: ~${passport.responseTimeMins} mins` : null,
    `Neighbour Recs: ${passport.recommendationsCount}`,
  ].filter(Boolean);
  doc.text(metricsRow.join('   |   '), 18, y + 17, { maxWidth: 174 });

  y += 35;

  // Jobs by category breakdown
  if (passport.visibility.showCategoryBreakdown && passport.jobsByCategory.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Completed Jobs by Category', 14, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    for (const item of passport.jobsByCategory.slice(0, 6)) {
      doc.text(`• ${item.categoryName}: ${item.count} job(s)`, 18, y);
      y += 5.5;
    }
    y += 4;
  }

  // Certificates
  if (passport.visibility.showCertificates) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Skills & Certificates', 14, y);
    y += 6;

    const certs = passport.certificates;
    if (certs.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.text('No certificates uploaded yet.', 18, y);
      y += 8;
    } else {
      for (const cert of certs) {
        if (y > 265) {
          doc.addPage();
          y = 20;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(15, 23, 42);
        doc.text(`${cert.name} (${cert.year})`, 18, y);
        y += 4.5;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.8);
        doc.setTextColor(71, 85, 105);
        let statusLine = '';
        if (cert.certificateType === 'Skill India / NSDC / PMKVY') {
          statusLine =
            cert.verificationStatus === 'Verified by Admin'
              ? 'Skill India certificate (verified by Service Company admin)'
              : 'Skill India / NSDC / PMKVY (Self-declared)';
        } else {
          statusLine =
            cert.verificationStatus === 'Verified by Admin'
              ? 'Verified by Service Company admin'
              : cert.verificationStatus;
        }
        const certNoText = cert.certificateNumber ? ` · Cert #: ${cert.certificateNumber}` : '';
        doc.text(`Issuer: ${cert.issuer}${certNoText} · Status: ${statusLine}`, 20, y, { maxWidth: 170 });
        y += 7;
      }
    }
  }

  // Footer note
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Profile Link: ${profileUrl}`,
    14,
    280,
    { maxWidth: 182 }
  );
  doc.text(
    'Note: Certificate verification indicates document review by a Service Company admin.',
    14,
    285,
    { maxWidth: 182 }
  );

  const safeSlug = provider.fullName.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || provider.uid;
  doc.save(`Skill_Passport_${safeSlug}.pdf`);
}
