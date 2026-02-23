// components/CertBatchGenerator.jsx
import React, { useState, useRef } from "react";
import * as XLSX from "xlsx/xlsx.mjs";
import JSZip from "jszip";
import { saveAs } from "file-saver";

export default function CertBatchGenerator() {
  const [bgDataUrl, setBgDataUrl] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sendingEmails, setSendingEmails] = useState(false);

  const [nameX, setNameX] = useState(0);
  const [nameY, setNameY] = useState(300);
  const [fontSize, setFontSize] = useState(24);
  const [fontName, setFontName] = useState("times");
  const [fontStyle, setFontStyle] = useState("normal");
  const [processingCron, setProcessingCron] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState("message1");
  const bgImgRef = useRef(null);

  // Predefined email messages
  const messages = {
    message1: {
      name: "Default Certificate Message",
      subject: "Certificate of Appreciation - Gryphon Academy Training",
      html: (name) => `
        <div style="font-family: sans-serif; padding: 0; margin: 0; max-width: 600px;">
          <p>Dear <strong>${name}</strong>,</p>
          
          <p>We are thrilled to present you with your <strong>digital certificate</strong> in recognition of your successful completion of the training program at <strong>Gryphon Academy</strong>. This certificate is a testament to your skills and expertise, which you have diligently cultivated during your time with us.</p>
          
          <p>We believe that this accomplishment will serve as a stepping stone toward a brighter and more promising future in your chosen field. The skills you've gained will not only open doors to new opportunities but also empower you to stand out in a competitive job market.</p>
          
          <p>Wishing you all the best in your future endeavors!</p>
          
          <p style="margin-top: 30px;">
            Warm regards,<br>
            <strong>Gryphon Academy Team</strong>
          </p>
          
          <hr style="margin-top: 30px; border: none; border-top: 1px solid #eee;">
          <p style="font-size: 12px; color: #666;">Please find your certificate attached to this email.</p>
        </div>
      `,
    },
    message2: {
      name: "Congratulations Message",
      subject: "Congratulations on Your Achievement! - Gryphon Academy",
      html: (name) => `
        <div style="font-family: sans-serif; padding: 0; margin: 0; max-width: 600px;">
          <p>Hi <strong>${name}</strong>,</p>
          
          <p>🎉 Congratulations! You've successfully completed your training at Gryphon Academy!</p>
          
          <p>Your dedication and hard work have paid off. We're proud to recognize your achievement with this certificate of completion.</p>
          
          <p>This is just the beginning of your journey. Use the skills you've learned to make an impact in your career.</p>
          
          <p style="margin-top: 30px;">
            Best wishes,<br>
            <strong>Gryphon Academy Team</strong>
          </p>
          
          <hr style="margin-top: 30px; border: none; border-top: 1px solid #eee;">
          <p style="font-size: 12px; color: #666;">Your certificate is attached. Download and share your achievement!</p>
        </div>
      `,
    },
  };

  const handleBgUpload = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = (ev) => setBgDataUrl(ev.target.result);
    reader.readAsDataURL(f);
  };

  const handleExcelUpload = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const data = ev.target.result;
      const workbook = XLSX.read(data, { type: "binary" });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      const json = XLSX.utils.sheet_to_json(sheet, { defval: "" });

      const normalized = json.map((r) => {
        const keys = Object.keys(r);
        const nameKey = keys.find((k) => /name/i.test(k)) || keys[0];
        const emailKey = keys.find((k) => /email/i.test(k)) || keys[1] || "";
        return {
          raw: r,
          name: String(r[nameKey] ?? "").trim(),
          email: String(r[emailKey] ?? "").trim(),
        };
      });
      setRows(normalized);
    };
    if (f.name.endsWith(".csv")) reader.readAsText(f);
    else reader.readAsBinaryString(f);
  };

  const generatePdfForRow = async (row) => {
    const { jsPDF } = await import("jspdf");

    const pdf = new jsPDF({
      orientation: "landscape",
      unit: "pt",
      format: "a4",
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    const loadImgEl = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });

    if (!bgDataUrl) throw new Error("Background not loaded");
    const imgEl = await loadImgEl(bgDataUrl);
    const imgType = bgDataUrl.startsWith("data:image/png") ? "PNG" : "JPEG";

    pdf.addImage(imgEl, imgType, 0, 0, pageWidth, pageHeight);

    try {
      pdf.setFont(fontName, fontStyle);
    } catch {
      if (pdf.setFontType) pdf.setFontType(fontStyle || "normal");
    }
    pdf.setFontSize(Number(fontSize) || 24);
    pdf.setTextColor(0, 0, 0);

    const text = row.name || "N/A";
    const textWidth = pdf.getTextWidth(text);
    const centerX = pageWidth / 2 - textWidth / 2;

    const userX = Number(nameX);
    const userY = Number(nameY);

    const finalX = userX ? userX : centerX;
    const finalY = userY ? userY : pageHeight / 2;

    pdf.text(text, finalX, finalY);

    return pdf.output("arraybuffer");
  };

  const generateAll = async () => {
    if (!bgDataUrl) {
      alert("Upload background template image first");
      return;
    }
    if (!rows || rows.length === 0) {
      alert("Upload Excel file with student rows first");
      return;
    }

    setLoading(true);
    try {
      const zip = new JSZip();
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const nameSafe = (row.name || `student_${i + 1}`).replace(
          /[^\w\s.-]/g,
          "",
        );
        try {
          const ab = await generatePdfForRow(row);
          zip.file(`${nameSafe}.pdf`, ab);
        } catch (e) {
          console.error("pdf gen error for row", row, e);
        }
      }
      const content = await zip.generateAsync({ type: "blob" });
      saveAs(content, "certificates.zip");
    } catch (err) {
      console.error(err);
      alert("Failed to generate PDFs. See console.");
    } finally {
      setLoading(false);
    }
  };

  const sendEmailsWithCerts = async () => {
    if (!rows || rows.length === 0) {
      alert("No data to send");
      return;
    }

    setSendingEmails(true);
    let sent = 0;
    let failed = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row.email) {
        console.warn(`Row ${i}: No email found`);
        failed++;
        continue;
      }

      try {
        const pdfBuffer = await generatePdfForRow(row);
        const pdfBlob = new Blob([pdfBuffer], { type: "application/pdf" });

        const formData = new FormData();
        formData.append("pdf", pdfBlob, `${row.name}_Certificate.pdf`);
        formData.append("email", row.email);
        formData.append("name", row.name);
        formData.append("messageKey", selectedMessage);

        const response = await fetch("/api/send-certificate", {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          console.error(`Failed to queue email for ${row.email}`);
          failed++;
        } else {
          sent++;
        }
      } catch (err) {
        console.error(`Error processing ${row.email}:`, err);
        failed++;
      }
    }

    setSendingEmails(false);
    alert(`Queued: ${sent} | Failed: ${failed}`);
  };

  const triggerCronManually = async () => {
    setProcessingCron(true);
    try {
      const response = await fetch("/api/cron/process-certificates", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${process.env.NEXT_PUBLIC_CRON_SECRET}`,
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        alert(`Error: ${errorData.error || response.statusText}`);
        return;
      }

      const data = await response.json();
      alert(
        `✅ Cron Executed!\n\nProcessed: ${data.processed} certificates\nFailed: ${data.failed}\n\nMessage: ${data.message}`,
      );
    } catch (err) {
      console.error("Cron trigger error:", err);
      alert(`❌ Error triggering cron: ${err.message}`);
    } finally {
      setProcessingCron(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-6 bg-white rounded shadow">
      <h3 className="text-xl font-semibold mb-4">
        Batch Certificate Generator (A4)
      </h3>

      <div className="mb-4">
        <label className="block font-medium mb-1">
          1) Upload certificate background
        </label>
        <input type="file" accept="image/*" onChange={handleBgUpload} />
        {bgDataUrl && (
          <div className="mt-3">
            <img
              ref={bgImgRef}
              src={bgDataUrl}
              alt="template"
              style={{ maxWidth: "100%", border: "1px solid #e5e7eb" }}
            />
          </div>
        )}
      </div>

      <div className="mb-4">
        <label className="block font-medium mb-1">
          2) Upload Excel (.xlsx or .csv)
        </label>
        <input
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleExcelUpload}
        />
        <p className="text-sm text-gray-500 mt-2">Rows: {rows?.length ?? 0}</p>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm">Name X (pts)</label>
          <input
            value={nameX}
            onChange={(e) => setNameX(e.target.value)}
            className="w-full border p-2 rounded"
          />
          <p className="text-xs text-gray-400">Leave 0 to center</p>
        </div>
        <div>
          <label className="block text-sm">Name Y (pts)</label>
          <input
            value={nameY}
            onChange={(e) => setNameY(e.target.value)}
            className="w-full border p-2 rounded"
          />
          <p className="text-xs text-gray-400">Max ~595</p>
        </div>
        <div>
          <label className="block text-sm">Font size</label>
          <input
            value={fontSize}
            onChange={(e) => setFontSize(e.target.value)}
            className="w-full border p-2 rounded"
          />
        </div>
        <div>
          <label className="block text-sm">Font</label>
          <input
            value={fontName}
            onChange={(e) => setFontName(e.target.value)}
            className="w-full border p-2 rounded"
          />
        </div>
      </div>

      <div className="mb-4">
        <label className="block text-sm font-medium mb-2">
          Email Message Template
        </label>
        <select
          value={selectedMessage}
          onChange={(e) => setSelectedMessage(e.target.value)}
          className="w-full border p-2 rounded"
        >
          {Object.entries(messages).map(([key, msg]) => (
            <option key={key} value={key}>
              {msg.name}
            </option>
          ))}
        </select>
        <p className="text-xs text-gray-500 mt-2">
          Selected: {messages[selectedMessage].name}
        </p>
      </div>

      <div className="flex gap-3">
        <button
          onClick={generateAll}
          disabled={loading}
          className="bg-indigo-600 text-white px-4 py-2 rounded disabled:opacity-50"
        >
          {loading ? "Generating..." : "Generate & Download ZIP"}
        </button>
        <button
          onClick={sendEmailsWithCerts}
          disabled={sendingEmails}
          className="bg-green-600 text-white px-4 py-2 rounded disabled:opacity-50"
        >
          {sendingEmails ? "Queueing..." : "Queue Emails"}
        </button>
        <button
          onClick={triggerCronManually}
          disabled={processingCron}
          className="bg-orange-600 text-white px-4 py-2 rounded disabled:opacity-50"
        >
          {processingCron ? "Processing..." : "🧪 Test Cron"}
        </button>
      </div>

      <div className="mt-4 text-sm text-gray-500">
        Note: This forces the output to A4 Landscape (842pt x 595pt). Queue
        emails to send via background job.
      </div>
    </div>
  );
}
