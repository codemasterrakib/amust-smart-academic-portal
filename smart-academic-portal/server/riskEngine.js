/**
 * Smart Academic Analytics - Weighted Risk Scoring Engine
 * Evaluates student dropout/probation risk with explainable factors.
 *
 * Weight Breakdown:
 * - Attendance Ratio:      30% (max 30 points)
 * - Current GPA & Drop:    30% (max 30 points)
 * - Assignment Delays:     20% (max 20 points)
 * - Prerequisite Failures: 20% (max 20 points)
 */

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function evaluateStudentRisk(student) {
  const attendance = clamp(Number(student.attendance) || 0, 0, 100);
  const currentGpa = clamp(Number(student.currentGpa) || 0, 0, 4.0);
  const previousGpa = clamp(
    student.previousGpa !== undefined ? Number(student.previousGpa) : currentGpa,
    0,
    4.0
  );
  const assignmentDelays = Math.max(0, Number(student.assignmentDelays) || 0);
  const prereqFailures = Math.max(0, Number(student.prereqFailures) || 0);

  const reasons = [];

  // 1. Attendance Component (30% weight -> 0 to 30 pts)
  // Full risk (30 pts) if attendance <= 40%, 0 pts if attendance >= 90%
  let attendanceRisk = 0;
  if (attendance < 90) {
    attendanceRisk = ((90 - attendance) / 50) * 30;
    attendanceRisk = clamp(attendanceRisk, 0, 30);
  }
  if (attendance < 60) {
    reasons.push(`Critical attendance (${attendance}%)`);
  } else if (attendance < 75) {
    reasons.push(`Below-threshold attendance (${attendance}%)`);
  }

  // 2. GPA & GPA Drop Component (30% weight -> 0 to 30 pts)
  // Sub-weight: Current GPA (up to 18 pts) + GPA Drop from previous semester (up to 12 pts)
  let currentGpaRisk = 0;
  if (currentGpa < 3.5) {
    currentGpaRisk = ((3.5 - currentGpa) / 2.0) * 18;
    currentGpaRisk = clamp(currentGpaRisk, 0, 18);
  }

  const gpaDrop = Number((previousGpa - currentGpa).toFixed(2));
  let gpaDropRisk = 0;
  if (gpaDrop > 0) {
    gpaDropRisk = (gpaDrop / 1.0) * 12;
    gpaDropRisk = clamp(gpaDropRisk, 0, 12);
  }

  const gpaRisk = currentGpaRisk + gpaDropRisk;

  if (currentGpa < 2.0) {
    reasons.push(`Probationary GPA (${currentGpa.toFixed(2)})`);
  } else if (currentGpa < 2.5) {
    reasons.push(`Low current GPA (${currentGpa.toFixed(2)})`);
  }

  if (gpaDrop >= 0.7) {
    reasons.push(`Sharp GPA drop (-${gpaDrop.toFixed(2)})`);
  } else if (gpaDrop >= 0.35) {
    reasons.push(`Notable GPA decline (-${gpaDrop.toFixed(2)})`);
  }

  // 3. Assignment Delays Component (20% weight -> 0 to 20 pts)
  // 4 points per late/missed assignment, capped at 20 pts (5+ delays = max risk)
  const delayRisk = clamp(assignmentDelays * 4, 0, 20);
  if (assignmentDelays >= 4) {
    reasons.push(`Severe assignment delays (${assignmentDelays} late/missed)`);
  } else if (assignmentDelays >= 2) {
    reasons.push(`Repeated assignment delays (${assignmentDelays} late/missed)`);
  }

  // 4. Prerequisite Failures Component (20% weight -> 0 to 20 pts)
  // 10 points per failed prerequisite course, capped at 20 pts (2+ failures = max risk)
  const prereqRisk = clamp(prereqFailures * 10, 0, 20);
  if (prereqFailures >= 2) {
    reasons.push(`Multiple prerequisite failures (${prereqFailures} courses)`);
  } else if (prereqFailures === 1) {
    reasons.push(`Failed prerequisite course (${prereqFailures} course)`);
  }

  // Total Weighted Risk Score (0 - 100)
  const riskScore = Math.round(
    clamp(attendanceRisk + gpaRisk + delayRisk + prereqRisk, 0, 100)
  );

  // Risk Tier Classification
  let riskTier = "Low";
  if (riskScore >= 60) {
    riskTier = "High Probation Risk";
  } else if (riskScore >= 30) {
    riskTier = "Moderate";
  }

  if (reasons.length === 0) {
    reasons.push("On track across all academic indicators");
  }

  // Generate or preserve historical trend for frontend charts
  const history =
    Array.isArray(student.history) && student.history.length > 0
      ? student.history
      : generateDefaultHistory(previousGpa, currentGpa, attendance);

  return {
    id: student.id || `STU-${Math.floor(1000 + Math.random() * 9000)}`,
    name: student.name || "Unknown Student",
    email: student.email || "",
    department: student.department || "Computer Science",
    semester: Number(student.semester) || 4,
    attendance,
    currentGpa: Number(currentGpa.toFixed(2)),
    previousGpa: Number(previousGpa.toFixed(2)),
    gpaDrop,
    assignmentDelays,
    prereqFailures,
    riskScore,
    riskTier,
    reasons,
    factorBreakdown: {
      attendance: Math.round(attendanceRisk),
      gpa: Math.round(gpaRisk),
      delays: Math.round(delayRisk),
      prereqs: Math.round(prereqRisk),
    },
    history,
  };
}

/**
 * Generates a realistic 4-semester trajectory if CSV rows don't include history.
 */
function generateDefaultHistory(previousGpa, currentGpa, currentAttendance) {
  const sem1Gpa = clamp(previousGpa + 0.15, 1.5, 4.0);
  const sem2Gpa = clamp(previousGpa + 0.05, 1.5, 4.0);
  return [
    {
      semester: "Sem 1",
      gpa: Number(sem1Gpa.toFixed(2)),
      attendance: clamp(currentAttendance + 12, 40, 100),
    },
    {
      semester: "Sem 2",
      gpa: Number(sem2Gpa.toFixed(2)),
      attendance: clamp(currentAttendance + 8, 40, 100),
    },
    {
      semester: "Sem 3",
      gpa: Number(previousGpa.toFixed(2)),
      attendance: clamp(currentAttendance + 4, 40, 100),
    },
    {
      semester: "Current",
      gpa: Number(currentGpa.toFixed(2)),
      attendance: currentAttendance,
    },
  ];
}

module.exports = { evaluateStudentRisk };