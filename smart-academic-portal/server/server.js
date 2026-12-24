import express from "express";
import cors from "cors";
import multer from "multer";
import csv from "csv-parser";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { supabase } from "./db.js";
import riskEngine from "./riskEngine.js";

const { evaluateStudentRisk } = riskEngine;

function summarizeCohort(list = []) {
  const total = list.length;
  const highRisk = list.filter((s) => s.riskTier === "High Probation Risk").length;
  const moderateRisk = list.filter((s) => s.riskTier === "Moderate").length;
  const lowRisk = list.filter((s) => s.riskTier === "Low").length;
  const avgRiskScore = total
    ? Math.round(
        list.reduce((sum, s) => sum + Number(s.riskScore || 0), 0) / total
      )
    : 0;
  return { total, highRisk, moderateRisk, lowRisk, avgRiskScore };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const uploadDir = path.join(__dirname, "uploads");
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({ dest: uploadDir });

const seedStudents = [
  {
    id: "CS-2025-101",
    name: "Mehedi Hasan",
    department: "CSE",
    currentGpa: 1.85,
    gpaDrop: 0.95,
    attendance: 48,
    assignmentDelays: 6,
    prereqFailures: 2,
    history: [
      { semester: "Sem 1", gpa: 2.95, attendance: 60 },
      { semester: "Sem 2", gpa: 2.85, attendance: 56 },
      { semester: "Sem 3", gpa: 2.8, attendance: 52 },
      { semester: "Current", gpa: 1.85, attendance: 48 },
    ],
  },
  {
    id: "CS-2025-102",
    name: "Nusrat Jahan",
    department: "CSE",
    currentGpa: 3.65,
    gpaDrop: 0.05,
    attendance: 92,
    assignmentDelays: 0,
    prereqFailures: 0,
    history: [
      { semester: "Sem 1", gpa: 3.6, attendance: 90 },
      { semester: "Sem 2", gpa: 3.68, attendance: 91 },
      { semester: "Sem 3", gpa: 3.7, attendance: 93 },
      { semester: "Current", gpa: 3.65, attendance: 92 },
    ],
  },
  {
    id: "EEE-2025-204",
    name: "Tanvir Ahmed",
    department: "EEE",
    currentGpa: 2.45,
    gpaDrop: 0.45,
    attendance: 70,
    assignmentDelays: 3,
    prereqFailures: 1,
    history: [
      { semester: "Sem 1", gpa: 3.0, attendance: 80 },
      { semester: "Sem 2", gpa: 2.9, attendance: 76 },
      { semester: "Sem 3", gpa: 2.75, attendance: 72 },
      { semester: "Current", gpa: 2.45, attendance: 70 },
    ],
  },
].map((s) => ({ ...s, ...evaluateStudentRisk(s) }));

let memoryStudents = [...seedStudents];
let memoryInterventions = [
  {
    id: "INT-1001",
    studentId: "CS-2025-101",
    studentName: "Mehedi Hasan",
    advisorName: "Dr. Rahman",
    date: "2026-12-28",
    time: "11:00",
    notes: "Attendance recovery & GPA probation review.",
    status: "Scheduled",
  },
];

function toDbStudent(s) {
  const evaluated = { ...s, ...evaluateStudentRisk(s) };
  return {
    id: evaluated.id,
    name: evaluated.name,
    department: evaluated.department || "CSE",
    current_gpa: Number(evaluated.currentGpa ?? 0),
    gpa_drop: Number(evaluated.gpaDrop ?? 0),
    attendance: Number(evaluated.attendance ?? 0),
    assignment_delays: Number(evaluated.assignmentDelays ?? 0),
    prereq_failures: Number(evaluated.prereqFailures ?? 0),
    risk_score: evaluated.riskScore,
    risk_tier: evaluated.riskTier,
    reasons: evaluated.reasons || [],
    factor_breakdown: evaluated.factorBreakdown || {},
    history: evaluated.history || [],
    updated_at: new Date().toISOString(),
  };
}

function fromDbStudent(row) {
  const base = {
    id: row.id,
    name: row.name,
    department: row.department,
    currentGpa: Number(row.current_gpa ?? 0),
    gpaDrop: Number(row.gpa_drop ?? 0),
    attendance: Number(row.attendance ?? 0),
    assignmentDelays: Number(row.assignment_delays ?? 0),
    prereqFailures: Number(row.prereq_failures ?? 0),
    history: Array.isArray(row.history) ? row.history : [],
  };
  return { ...base, ...evaluateStudentRisk(base) };
}

function toDbIntervention(item) {
  return {
    id: item.id,
    student_id: item.studentId,
    student_name: item.studentName,
    advisor_name: item.advisorName,
    date: item.date,
    time: item.time,
    notes: item.notes || "",
    status: item.status || "Scheduled",
  };
}

function fromDbIntervention(row) {
  return {
    id: row.id,
    studentId: row.student_id,
    studentName: row.student_name,
    advisorName: row.advisor_name,
    date: row.date,
    time: row.time,
    notes: row.notes || "",
    status: row.status || "Scheduled",
  };
}

async function getAllStudents() {
  if (!supabase) return memoryStudents;
  const { data, error } = await supabase
    .from("students")
    .select("*")
    .order("id", { ascending: true });

  if (error) {
    console.error("Supabase getAllStudents error:", error.message);
    return memoryStudents;
  }

  if (!data || data.length === 0) {
    const seedRows = seedStudents.map(toDbStudent);
    const { error: seedErr } = await supabase
      .from("students")
      .upsert(seedRows, { onConflict: "id" });
    if (!seedErr) {
      const { data: seeded } = await supabase
        .from("students")
        .select("*")
        .order("id", { ascending: true });
      if (seeded?.length) return seeded.map(fromDbStudent);
    }
    return memoryStudents;
  }

  return data.map(fromDbStudent);
}

app.get("/api/students", async (req, res) => {
  const { search = "", tier = "All", department = "All" } = req.query;
  const all = await getAllStudents();

  const filtered = all.filter((s) => {
    const q = String(search).toLowerCase();
    const matchesSearch =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.id.toLowerCase().includes(q) ||
      s.department.toLowerCase().includes(q);
    const matchesTier = tier === "All" || s.riskTier === tier;
    const matchesDept = department === "All" || s.department === department;
    return matchesSearch && matchesTier && matchesDept;
  });

  res.json({
    summary: summarizeCohort(filtered),
    students: filtered,
    storage: supabase ? "supabase" : "memory",
  });
});

app.post("/api/students/upload", upload.single("file"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "CSV file is required." });
  }

  const mode = req.query.mode === "replace" ? "replace" : "merge";
  const rows = [];

  fs.createReadStream(req.file.path)
    .pipe(csv())
    .on("data", (row) => rows.push(row))
    .on("end", async () => {
      fs.unlink(req.file.path, () => {});

      const parsed = rows
        .filter((r) => r.id && r.name)
        .map((r) => {
          const currentGpa = Number(r.currentGpa ?? r.gpa ?? 0);
          const gpaDrop = Number(r.gpaDrop ?? 0);
          const attendance = Number(r.attendance ?? 0);
          const assignmentDelays = Number(r.assignmentDelays ?? 0);
          const prereqFailures = Number(r.prereqFailures ?? 0);
          const base = {
            id: String(r.id).trim(),
            name: String(r.name).trim(),
            department: String(r.department || "CSE").trim(),
            currentGpa,
            gpaDrop,
            attendance,
            assignmentDelays,
            prereqFailures,
            history: [
              {
                semester: "Prev",
                gpa: Math.min(4, currentGpa + gpaDrop),
                attendance: Math.min(100, attendance + 5),
              },
              { semester: "Current", gpa: currentGpa, attendance },
            ],
          };
          return { ...base, ...evaluateStudentRisk(base) };
        });

      if (!parsed.length) {
        return res.status(400).json({ error: "No valid student rows in CSV." });
      }

      if (supabase) {
        if (mode === "replace") {
          await supabase.from("students").delete().neq("id", "");
        }
        const { error } = await supabase
          .from("students")
          .upsert(parsed.map(toDbStudent), { onConflict: "id" });

        if (error) {
          return res.status(500).json({ error: error.message });
        }
      } else {
        if (mode === "replace") {
          memoryStudents = parsed;
        } else {
          const map = new Map(memoryStudents.map((s) => [s.id, s]));
          parsed.forEach((s) => map.set(s.id, { ...map.get(s.id), ...s }));
          memoryStudents = Array.from(map.values());
        }
      }

      res.json({
        message: `Processed ${parsed.length} records (${mode} mode).`,
        count: parsed.length,
      });
    })
    .on("error", (err) => {
      fs.unlink(req.file.path, () => {});
      res.status(500).json({ error: err.message });
    });
});

app.get("/api/interventions", async (_req, res) => {
  if (!supabase) return res.json({ interventions: memoryInterventions });

  const { data, error } = await supabase
    .from("interventions")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Supabase getInterventions error:", error.message);
    return res.json({ interventions: memoryInterventions });
  }

  res.json({ interventions: (data || []).map(fromDbIntervention) });
});

app.post("/api/interventions", async (req, res) => {
  const { studentId, studentName, advisorName, date, time, notes } = req.body;
  if (!studentId || !advisorName || !date || !time) {
    return res.status(400).json({ error: "Missing required fields." });
  }

  const item = {
    id: `INT-${Date.now()}`,
    studentId,
    studentName: studentName || studentId,
    advisorName,
    date,
    time,
    notes: notes || "",
    status: "Scheduled",
  };

  if (supabase) {
    const { error } = await supabase
      .from("interventions")
      .insert(toDbIntervention(item));
    if (error) return res.status(500).json({ error: error.message });
  } else {
    memoryInterventions.unshift(item);
  }

  res.status(201).json({ intervention: item });
});

app.patch("/api/interventions/:id", async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (supabase) {
    const { data, error } = await supabase
      .from("interventions")
      .update({ status })
      .eq("id", id)
      .select()
      .single();

    if (error) return res.status(404).json({ error: error.message });
    return res.json({ intervention: fromDbIntervention(data) });
  }

  const idx = memoryInterventions.findIndex((i) => i.id === id);
  if (idx === -1) return res.status(404).json({ error: "Not found." });
  memoryInterventions[idx].status = status;
  res.json({ intervention: memoryInterventions[idx] });
});

app.listen(PORT, () => {
  console.log(
    `Server running on http://localhost:${PORT} (storage: ${supabase ? "supabase" : "memory"})`
  );
});