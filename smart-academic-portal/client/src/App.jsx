const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
import React, { useEffect, useMemo, useRef, useState } from "react";
import ReactApexChart from "react-apexcharts";
import jsPDF from "jspdf";
import {
  Activity,
  AlertTriangle,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  ImagePlus,
  Moon,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Sun,
  Upload,
  Users,
} from "lucide-react";
import InterventionModal from "./components/InterventionModal";

const UNIVERSITY_NAME = "Ahsania Mission University of Science & Technology";
const UNIVERSITY_SHORT = "AMUST";
const DEFAULT_LOGO_PATH = "/amust-logo.png";
const LOGO_STORAGE_KEY = "amust_portal_logo_v1";

const TIER_BADGE = {
  "High Probation Risk":
    "bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300",
  Moderate:
    "bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300",
  Low: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300",
};

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [activeTab, setActiveTab] = useState("dashboard"); // "dashboard" | "interventions"
  const [students, setStudents] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    highRisk: 0,
    moderateRisk: 0,
    lowRisk: 0,
    avgRiskScore: 0,
  });
  const [interventions, setInterventions] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [modalStudent, setModalStudent] = useState(null);

  const [logoSrc, setLogoSrc] = useState(() => {
    try {
      return localStorage.getItem(LOGO_STORAGE_KEY) || DEFAULT_LOGO_PATH;
    } catch {
      return DEFAULT_LOGO_PATH;
    }
  });
  const [logoBroken, setLogoBroken] = useState(false);

  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState("All");
  const [deptFilter, setDeptFilter] = useState("All");
  const [uploadStatus, setUploadStatus] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const fileInputRef = useRef(null);
  const logoInputRef = useRef(null);
  const reportRef = useRef(null);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  const fetchStudents = async () => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (tierFilter !== "All") params.set("tier", tierFilter);
    if (deptFilter !== "All") params.set("department", deptFilter);

    const res = await fetch(`${API_BASE}/api/students?${params.toString()}`);
    const data = await res.json();
    setSummary(data.summary);
    setStudents(data.students || []);
    setSelectedStudent((prev) => {
      if (!data.students?.length) return null;
      const match = data.students.find((s) => s.id === prev?.id);
      return match || data.students[0];
    });
  };

  const fetchInterventions = async () => {
    const res = await fetch(`${API_BASE}/api/interventions`);
    const data = await res.json();
    setInterventions(data.interventions || []);
  };

  useEffect(() => {
    fetchStudents();
  }, [search, tierFilter, deptFilter]);

  useEffect(() => {
    fetchInterventions();
  }, []);

  const departments = useMemo(() => {
    const set = new Set(students.map((s) => s.department));
    return ["All", ...Array.from(set)];
  }, [students]);

  const handleLogoUpload = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      setLogoSrc(result);
      setLogoBroken(false);
      try {
        localStorage.setItem(LOGO_STORAGE_KEY, result);
      } catch {
        // Ignore storage quota errors for very large images
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResetLogo = () => {
    try {
      localStorage.removeItem(LOGO_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setLogoSrc(DEFAULT_LOGO_PATH);
    setLogoBroken(false);
  };

  const handleCsvUpload = async (file) => {
    if (!file) return;
    setUploadStatus("Uploading & evaluating risk scores...");
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch(`${API_BASE}/api/students/upload?mode=merge`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");

      setUploadStatus(data.message);
      await fetchStudents();
    } catch (err) {
      setUploadStatus(`Error: ${err.message}`);
    }
  };

  const handleStatusChange = async (id, status) => {
    await fetch(`${API_BASE}/api/interventions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    fetchInterventions();
  };

  const getDataUrlFromLogo = async () => {
    if (!logoSrc || logoBroken) return null;
    if (logoSrc.startsWith("data:image/")) {
      return {
        dataUrl: logoSrc,
        format: logoSrc.includes("png") ? "PNG" : "JPEG",
      };
    }
    try {
      const res = await fetch(logoSrc);
      if (!res.ok) return null;
      const blob = await res.blob();
      const format = blob.type.includes("png") ? "PNG" : "JPEG";
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      return { dataUrl, format };
    } catch {
      return null;
    }
  };

  const handleExportPdf = async () => {
    setIsExporting(true);
    try {
      const doc = new jsPDF("p", "mm", "a4");
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 14;
      let y = 16;

      const ensureSpace = (needed = 10) => {
        if (y + needed > pageHeight - 16) {
          doc.addPage();
          y = 18;
        }
      };

      // Official University Banner
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, pageWidth, 34, "F");
      doc.setFillColor(79, 70, 229);
      doc.rect(0, 34, pageWidth, 2, "F");

      const logoAsset = await getDataUrlFromLogo();
      let textStartX = margin;
      if (logoAsset?.dataUrl) {
        try {
          doc.setFillColor(255, 255, 255);
          doc.roundedRect(margin, 6, 22, 22, 3, 3, "F");
          doc.addImage(
            logoAsset.dataUrl,
            logoAsset.format,
            margin + 1.5,
            7.5,
            19,
            19
          );
          textStartX = margin + 26;
        } catch {
          textStartX = margin;
        }
      }

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text(UNIVERSITY_NAME, textStartX, 14);

      doc.setFontSize(9.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(199, 210, 254);
      doc.text(
        "Smart Academic Analytics & Early Dropout Intervention Audit Report",
        textStartX,
        21
      );

      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `Generated: ${new Date().toLocaleString()}  |  Filters: Tier=${tierFilter}, Dept=${deptFilter}`,
        textStartX,
        28
      );

      y = 46;
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");
      doc.text("Executive Risk Summary", margin, y);
      y += 6;

      const kpis = [
        { label: "Total Students", value: String(summary.total) },
        { label: "High Probation Risk", value: String(summary.highRisk) },
        { label: "Moderate Risk", value: String(summary.moderateRisk) },
        { label: "Low Risk", value: String(summary.lowRisk) },
        { label: "Avg Risk Score", value: `${summary.avgRiskScore}/100` },
      ];
      const boxW = (pageWidth - margin * 2 - 4 * 3) / 5;
      kpis.forEach((k, idx) => {
        const x = margin + idx * (boxW + 3);
        doc.setDrawColor(203, 213, 225);
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(x, y, boxW, 18, 2, 2, "FD");
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(k.label, x + 2.5, y + 6);
        doc.setFontSize(12);
        doc.setTextColor(15, 23, 42);
        doc.setFont("helvetica", "bold");
        doc.text(k.value, x + 2.5, y + 14);
        doc.setFont("helvetica", "normal");
      });

      y += 28;
      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");
      doc.text(`Student Risk Evaluations (${students.length})`, margin, y);
      y += 6;

      const drawTableHeader = () => {
        doc.setFillColor(226, 232, 240);
        doc.rect(margin, y, pageWidth - margin * 2, 7.5, "F");
        doc.setFontSize(8);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(15, 23, 42);
        doc.text("ID / Name", margin + 2, y + 5);
        doc.text("Dept", margin + 56, y + 5);
        doc.text("GPA", margin + 88, y + 5);
        doc.text("Att %", margin + 102, y + 5);
        doc.text("Risk", margin + 116, y + 5);
        doc.text("Key Reasons", margin + 134, y + 5);
        y += 9;
        doc.setFont("helvetica", "normal");
      };

      drawTableHeader();

      students.forEach((s, index) => {
        const reasonText = (s.reasons || []).join("; ");
        const wrappedReasons = doc.splitTextToSize(reasonText, 48);
        const rowHeight = Math.max(8, wrappedReasons.length * 4 + 3);

        if (y + rowHeight > pageHeight - 16) {
          doc.addPage();
          y = 18;
          drawTableHeader();
        }

        if (index % 2 === 0) {
          doc.setFillColor(248, 250, 252);
          doc.rect(margin, y - 1.5, pageWidth - margin * 2, rowHeight, "F");
        }

        doc.setFontSize(7.5);
        doc.setTextColor(15, 23, 42);
        const nameLines = doc.splitTextToSize(`${s.id} - ${s.name}`, 52);
        doc.text(nameLines, margin + 2, y + 3);
        doc.text(doc.splitTextToSize(s.department || "", 30), margin + 56, y + 3);
        doc.text(Number(s.currentGpa || 0).toFixed(2), margin + 88, y + 3);
        doc.text(`${s.attendance}%`, margin + 102, y + 3);

        if (s.riskTier === "High Probation Risk") {
          doc.setTextColor(190, 18, 60);
        } else if (s.riskTier === "Moderate") {
          doc.setTextColor(180, 83, 9);
        } else {
          doc.setTextColor(4, 120, 87);
        }
        doc.setFont("helvetica", "bold");
        doc.text(`${s.riskScore}`, margin + 116, y + 3);
        doc.setFont("helvetica", "normal");

        doc.setTextColor(51, 65, 85);
        doc.text(wrappedReasons, margin + 134, y + 3);

        y += rowHeight;
      });

      ensureSpace(24);
      y += 6;
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");
      doc.text(`Scheduled Counseling Interventions (${interventions.length})`, margin, y);
      y += 6;

      if (interventions.length === 0) {
        doc.setFontSize(8.5);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(100, 116, 139);
        doc.text("No counseling sessions scheduled.", margin, y + 4);
      } else {
        interventions.forEach((item) => {
          const line = `${item.studentId} (${item.studentName}) | Advisor: ${item.advisorName} | ${item.date} ${item.time} | Status: ${item.status}`;
          const wrapped = doc.splitTextToSize(line, pageWidth - margin * 2);
          ensureSpace(wrapped.length * 4.5 + 4);
          doc.setFontSize(8);
          doc.setFont("helvetica", "normal");
          doc.setTextColor(30, 41, 59);
          doc.text(wrapped, margin, y + 3);
          y += wrapped.length * 4.5 + 2;
        });
      }

      doc.save(
        `${UNIVERSITY_SHORT.toLowerCase()}-risk-audit-${new Date()
          .toISOString()
          .slice(0, 10)}.pdf`
      );
    } catch (err) {
      console.error("PDF export failed:", err);
      alert(`PDF export failed: ${err.message}`);
    } finally {
      setIsExporting(false);
    }
  };

  // ApexCharts: Risk Distribution Donut
  const donutOptions = {
    chart: { type: "donut", background: "transparent" },
    theme: { mode: darkMode ? "dark" : "light" },
    labels: ["High Probation Risk", "Moderate", "Low"],
    colors: ["#f43f5e", "#f59e0b", "#10b981"],
    legend: { position: "bottom" },
    dataLabels: { enabled: true },
    stroke: { width: 0 },
  };
  const donutSeries = [summary.highRisk, summary.moderateRisk, summary.lowRisk];

  // ApexCharts: Selected Student Trajectory
  const history = selectedStudent?.history || [];
  const trajectoryOptions = {
    chart: {
      type: "area",
      background: "transparent",
      toolbar: { show: false },
    },
    theme: { mode: darkMode ? "dark" : "light" },
    stroke: { curve: "smooth", width: 3 },
    colors: ["#6366f1", "#06b6d4"],
    xaxis: { categories: history.map((h) => h.semester) },
    yaxis: [
      { title: { text: "GPA (0-4)" }, min: 0, max: 4 },
      { opposite: true, title: { text: "Attendance %" }, min: 0, max: 100 },
    ],
    fill: { type: "gradient", gradient: { opacityFrom: 0.38, opacityTo: 0.04 } },
  };
  const trajectorySeries = [
    { name: "GPA", data: history.map((h) => h.gpa) },
    { name: "Attendance %", data: history.map((h) => h.attendance) },
  ];

  const breakdown = selectedStudent?.factorBreakdown || {
    attendance: 0,
    gpa: 0,
    delays: 0,
    prereqs: 0,
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-100/70 via-slate-50 to-slate-100 text-slate-900 transition-colors dark:from-indigo-950/60 dark:via-slate-950 dark:to-slate-950 dark:text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-3.5">
            <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-indigo-500/30 bg-white p-1 shadow-lg shadow-indigo-600/15 dark:bg-slate-950">
              {!logoBroken ? (
                <img
                  src={logoSrc}
                  alt={`${UNIVERSITY_SHORT} Logo`}
                  onError={() => setLogoBroken(true)}
                  className="h-full w-full object-contain"
                />
              ) : (
                <Building2 className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
              )}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-indigo-600/15 px-2 py-0.5 text-[11px] font-bold tracking-wider text-indigo-700 dark:text-indigo-300">
                  {UNIVERSITY_SHORT}
                </span>
                <span className="hidden text-xs font-medium text-slate-500 dark:text-slate-400 md:inline">
                  {UNIVERSITY_NAME}
                </span>
              </div>
              <h1 className="text-base font-bold tracking-tight sm:text-lg">
                Smart Academic Analytics & Dropout Portal
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setActiveTab("dashboard")}
              className={`rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                activeTab === "dashboard"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/25"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              Analytics
            </button>
            <button
              onClick={() => setActiveTab("interventions")}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                activeTab === "interventions"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/25"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <CalendarCheck className="h-4 w-4" />
              Interventions ({interventions.length})
            </button>

            <button
              onClick={() => logoInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              title="Upload your university logo"
            >
              <ImagePlus className="h-4 w-4 text-indigo-500" />
              Logo
            </button>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleLogoUpload(e.target.files?.[0])}
            />

            {logoSrc !== DEFAULT_LOGO_PATH && (
              <button
                onClick={handleResetLogo}
                className="rounded-xl border border-slate-300 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Reset to /amust-logo.png"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}

            <button
              onClick={handleExportPdf}
              disabled={isExporting}
              className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <Download className="h-4 w-4" />
              {isExporting ? "Exporting..." : "Export PDF"}
            </button>

            <button
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle theme"
              className="rounded-xl border border-slate-300 bg-white p-2 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main ref={reportRef} className="mx-auto max-w-7xl space-y-6 px-6 py-6">
        {/* Institutional Hero Strip */}
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-indigo-500/20 bg-gradient-to-r from-indigo-600 via-indigo-700 to-slate-900 p-6 text-white shadow-xl shadow-indigo-950/20 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/95 p-1.5 shadow-md">
              {!logoBroken ? (
                <img
                  src={logoSrc}
                  alt={UNIVERSITY_NAME}
                  onError={() => setLogoBroken(true)}
                  className="h-full w-full object-contain"
                />
              ) : (
                <Sparkles className="h-7 w-7 text-indigo-600" />
              )}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-indigo-200">
                Faculty Intelligence Suite • {UNIVERSITY_SHORT}
              </p>
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                {UNIVERSITY_NAME}
              </h2>
              <p className="mt-0.5 text-xs text-indigo-100/90 sm:text-sm">
                Explainable weighted dropout scoring, real-time CSV enrollment intake, and advisor mentoring tracker.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-start rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 backdrop-blur-md md:self-center">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-indigo-200">
                Cohort Risk Index
              </div>
              <div className="text-xl font-bold">{summary.avgRiskScore} / 100</div>
            </div>
          </div>
        </section>

        {activeTab === "dashboard" ? (
          <>
            {/* KPI Cards */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                title="Total Students"
                value={summary.total}
                subtitle={`Avg Risk: ${summary.avgRiskScore}/100`}
                icon={<Users className="h-5 w-5 text-indigo-500" />}
              />
              <KpiCard
                title="High Probation Risk"
                value={summary.highRisk}
                subtitle="Score >= 60 (Immediate action)"
                icon={<ShieldAlert className="h-5 w-5 text-rose-500" />}
                accent="rose"
              />
              <KpiCard
                title="Moderate Risk"
                value={summary.moderateRisk}
                subtitle="Score 30-59 (Monitor)"
                icon={<AlertTriangle className="h-5 w-5 text-amber-500" />}
                accent="amber"
              />
              <KpiCard
                title="Low Risk"
                value={summary.lowRisk}
                subtitle="Score < 30 (On track)"
                icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}
                accent="emerald"
              />
            </section>

            {/* Charts + CSV Upload */}
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="rounded-3xl border border-slate-200/90 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 lg:col-span-4">
                <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Risk Tier Distribution
                </h2>
                <ReactApexChart
                  options={donutOptions}
                  series={donutSeries}
                  type="donut"
                  height={270}
                />
              </div>

              <div className="rounded-3xl border border-slate-200/90 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 lg:col-span-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Student Trajectory
                    </h2>
                    <p className="text-sm font-semibold">
                      {selectedStudent
                        ? `${selectedStudent.name} (${selectedStudent.id})`
                        : "Select a student"}
                    </p>
                  </div>
                  {selectedStudent && (
                    <span className="rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-bold text-indigo-600 dark:text-indigo-300">
                      Risk {selectedStudent.riskScore}/100
                    </span>
                  )}
                </div>
                <ReactApexChart
                  options={trajectoryOptions}
                  series={trajectorySeries}
                  type="area"
                  height={225}
                />
                {selectedStudent && (
                  <div className="mt-2 grid grid-cols-4 gap-2 border-t border-slate-200/80 pt-3 text-center text-[11px] dark:border-slate-800">
                    <FactorPill label="Att (30%)" value={breakdown.attendance} max={30} />
                    <FactorPill label="GPA (30%)" value={breakdown.gpa} max={30} />
                    <FactorPill label="Delay (20%)" value={breakdown.delays} max={20} />
                    <FactorPill label="Prereq (20%)" value={breakdown.prereqs} max={20} />
                  </div>
                )}
              </div>

              {/* Batch CSV Pipeline */}
              <div className="flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 lg:col-span-3">
                <div>
                  <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <FileSpreadsheet className="h-4 w-4 text-indigo-500" />
                    Batch CSV Pipeline
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Upload grades & attendance to recalculate risk scores live.
                  </p>

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      handleCsvUpload(e.dataTransfer.files?.[0]);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition ${
                      isDragging
                        ? "border-indigo-500 bg-indigo-500/10"
                        : "border-slate-300 hover:border-indigo-400 dark:border-slate-700"
                    }`}
                  >
                    <Upload className="h-6 w-6 text-indigo-500" />
                    <span className="mt-2 text-xs font-semibold">
                      Drop CSV here or click to browse
                    </span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv"
                      className="hidden"
                      onChange={(e) => handleCsvUpload(e.target.files?.[0])}
                    />
                  </div>
                </div>

                {uploadStatus && (
                  <p className="mt-3 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {uploadStatus}
                  </p>
                )}
              </div>
            </section>

            {/* Filters + Table */}
            <section className="rounded-3xl border border-slate-200/90 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="relative min-w-[240px] flex-1 sm:max-w-sm">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search student, ID, or department..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <select
                    value={tierFilter}
                    onChange={(e) => setTierFilter(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="All">All Risk Tiers</option>
                    <option value="High Probation Risk">High Probation Risk</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Low">Low</option>
                  </select>

                  <select
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d === "All" ? "All Departments" : d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-3 pr-4">Student</th>
                      <th className="py-3 pr-4">Department</th>
                      <th className="py-3 pr-4">GPA</th>
                      <th className="py-3 pr-4">Attendance</th>
                      <th className="py-3 pr-4">Risk Score</th>
                      <th className="py-3 pr-4">Explainable Reasons</th>
                      <th className="py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {students.map((s) => (
                      <tr
                        key={s.id}
                        onClick={() => setSelectedStudent(s)}
                        className={`cursor-pointer transition hover:bg-indigo-500/5 ${
                          selectedStudent?.id === s.id
                            ? "bg-indigo-500/10"
                            : ""
                        }`}
                      >
                        <td className="py-3.5 pr-4">
                          <div className="font-semibold">{s.name}</div>
                          <div className="text-xs text-slate-500">{s.id}</div>
                        </td>
                        <td className="py-3.5 pr-4 text-slate-600 dark:text-slate-300">
                          {s.department}
                        </td>
                        <td className="py-3.5 pr-4 font-medium">
                          {s.currentGpa.toFixed(2)}
                          {s.gpaDrop > 0 && (
                            <span className="ml-1.5 text-xs text-rose-500">
                              (-{s.gpaDrop.toFixed(2)})
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 pr-4">{s.attendance}%</td>
                        <td className="py-3.5 pr-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              TIER_BADGE[s.riskTier] || ""
                            }`}
                          >
                            <Activity className="h-3 w-3" />
                            {s.riskScore} • {s.riskTier}
                          </span>
                        </td>
                        <td className="max-w-xs py-3.5 pr-4 text-xs text-slate-500 dark:text-slate-400">
                          {s.reasons.join(" • ")}
                        </td>
                        <td
                          className="py-3.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() => setModalStudent(s)}
                            className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-indigo-500"
                          >
                            Schedule Mentoring
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : (
          /* Interventions View */
          <section className="rounded-3xl border border-slate-200/90 bg-white/90 p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <h2 className="text-lg font-semibold">Scheduled Counseling Interventions</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Track 1-on-1 faculty mentoring sessions and follow-up outcomes at {UNIVERSITY_SHORT}.
            </p>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800">
                    <th className="py-3 pr-4">Student</th>
                    <th className="py-3 pr-4">Advisor</th>
                    <th className="py-3 pr-4">Schedule</th>
                    <th className="py-3 pr-4">Notes</th>
                    <th className="py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {interventions.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3.5 pr-4">
                        <div className="font-semibold">{item.studentName}</div>
                        <div className="text-xs text-slate-500">{item.studentId}</div>
                      </td>
                      <td className="py-3.5 pr-4">{item.advisorName}</td>
                      <td className="py-3.5 pr-4">
                        {item.date} at {item.time}
                      </td>
                      <td className="max-w-md py-3.5 pr-4 text-xs text-slate-500">
                        {item.notes}
                      </td>
                      <td className="py-3.5 text-right">
                        <select
                          value={item.status}
                          onChange={(e) => handleStatusChange(item.id, e.target.value)}
                          className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                        >
                          <option value="Scheduled">Scheduled</option>
                          <option value="Completed">Completed</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {modalStudent && (
        <InterventionModal
          student={modalStudent}
          onClose={() => setModalStudent(null)}
          onSaved={() => fetchInterventions()}
        />
      )}
    </div>
  );
}

function KpiCard({ title, value, subtitle, icon, accent }) {
  const borderAccent = {
    rose: "border-l-4 border-l-rose-500",
    amber: "border-l-4 border-l-amber-500",
    emerald: "border-l-4 border-l-emerald-500",
  };

  return (
    <div
      className={`rounded-2xl border border-slate-200/90 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 ${
        accent ? borderAccent[accent] : ""
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {title}
        </span>
        {icon}
      </div>
      <div className="mt-2 text-3xl font-bold">{value}</div>
      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{subtitle}</div>
    </div>
  );
}

function FactorPill({ label, value, max }) {
  return (
    <div className="rounded-xl bg-slate-100/80 px-2 py-1.5 dark:bg-slate-800/80">
      <div className="text-[10px] text-slate-500 dark:text-slate-400">{label}</div>
      <div className="font-bold text-slate-800 dark:text-slate-100">
        {value}/{max}
      </div>
    </div>
  );
}
