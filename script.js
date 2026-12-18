/**
 * Academic Calculator — Simple, Independent, Accurate
 * Preserves ALL internal, external/semester, grade, SGPA and CGPA calculation rules.
 */

/* ==========================================================================
   1. PURE CALCULATION ENGINE (UNCHANGED RULES)
   ========================================================================== */
const CalcEngine = (function () {
  'use strict';

  const INTERNAL_EXAM_LIMITS = {
    fa1: 10, fa2: 20, cla1a: 10, cla1b: 10, cla2a: 10, cla2b: 10,
    fa3: 10, fa4: 20, cla3a: 10, cla3b: 10, cla4a: 10, cla4b: 10,
    cla5: 10
  };

  const INTERNAL_LAB_LIMITS = {
    cla1: 10, cla2: 10, cla3: 10, cla4: 10, cla5: 20
  };

  const STANDARD_REGS = ['R16', 'R19', 'R20'];

  const SEMESTER_LIST = [
    { key: '1-1', year: 1, sem: 1, label: '1st Year – Semester 1 (1-1)' },
    { key: '1-2', year: 1, sem: 2, label: '1st Year – Semester 2 (1-2)' },
    { key: '2-1', year: 2, sem: 1, label: '2nd Year – Semester 1 (2-1)' },
    { key: '2-2', year: 2, sem: 2, label: '2nd Year – Semester 2 (2-2)' },
    { key: '3-1', year: 3, sem: 1, label: '3rd Year – Semester 1 (3-1)' },
    { key: '3-2', year: 3, sem: 2, label: '3rd Year – Semester 2 (3-2)' },
    { key: '4-1', year: 4, sem: 1, label: '4th Year – Semester 1 (4-1)' },
    { key: '4-2', year: 4, sem: 2, label: '4th Year – Semester 2 (4-2)' }
  ];

  function round(v, d = 2) {
    const f = Math.pow(10, d);
    return Math.round((v + Number.EPSILON) * f) / f;
  }

  function numOrNull(v) {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function numOrZero(v) {
    const n = numOrNull(v);
    return n !== null && n >= 0 ? n : 0;
  }

  function fmtCredits(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '0';
    return Number.isInteger(n) ? String(n) : String(round(n, 2));
  }

  function getTypeMeta(type) {
    if (type === 'lab') return { type: 'lab', label: 'Lab-only', hasSemExam: false, hasExternalLab: true, cls: 'tb-lab' };
    if (type === 'combined') return { type: 'combined', label: 'Combined', hasSemExam: true, hasExternalLab: true, cls: 'tb-combined' };
    return { type: 'theory', label: 'Theory', hasSemExam: true, hasExternalLab: false, cls: 'tb-theory' };
  }

  function getCompletedCount(year, sem) {
    const y = Math.min(4, Math.max(1, Number(year) || 1));
    const s = Math.min(2, Math.max(1, Number(sem) || 1));
    return (y - 1) * 2 + s;
  }

  /**
   * Internal Marks Calculation (max 60).
   */
  function calculateInternal(subject) {
    const meta = getTypeMeta(subject.type);
    const data = subject.internal || {};

    if (!meta.hasSemExam) {
      // Lab-only: CLA1..4 (/10 each) + CLA5 (/20) = 60. NOT divided by 2.
      const keys = ['cla1', 'cla2', 'cla3', 'cla4', 'cla5'];
      const hasAny = keys.some((k) => numOrNull(data[k]) !== null);
      const total = round(numOrZero(data.cla1) + numOrZero(data.cla2) + numOrZero(data.cla3) + numOrZero(data.cla4) + numOrZero(data.cla5), 2);
      return { isLabOnly: true, total, hasAny };
    }

    // Theory / Combined: Module 1 (25) + Module 2 (25) + CLA5 (10) = 60
    const keys = Object.keys(INTERNAL_EXAM_LIMITS);
    const hasAny = keys.some((k) => numOrNull(data[k]) !== null);

    const m1Raw = numOrZero(data.fa1) + numOrZero(data.fa2)
      + (numOrZero(data.cla1a) + numOrZero(data.cla1b)) / 2
      + (numOrZero(data.cla2a) + numOrZero(data.cla2b)) / 2;
    const m1Final = m1Raw / 2;

    const m2Raw = numOrZero(data.fa3) + numOrZero(data.fa4)
      + (numOrZero(data.cla3a) + numOrZero(data.cla3b)) / 2
      + (numOrZero(data.cla4a) + numOrZero(data.cla4b)) / 2;
    const m2Final = m2Raw / 2;

    const cla5 = numOrZero(data.cla5);
    const total = round(m1Final + m2Final + cla5, 2);

    return {
      isLabOnly: false,
      module1: round(m1Final, 2),
      module2: round(m2Final, 2),
      cla5: round(cla5, 2),
      total,
      hasAny
    };
  }

  /**
   * Resolve effective Internal Marks for External & Semester Calculator:
   * - If user typed a direct override (`internalDirect`), use that.
   * - Else if Internal Marks assessments have been entered, use the calculated score.
   * - Else 0.
   */
  function getEffectiveInternal(subject) {
    const direct = numOrNull(subject.internalDirect);
    if (direct !== null) return Math.min(60, Math.max(0, direct));
    const calc = calculateInternal(subject);
    return calc.hasAny ? calc.total : null;
  }

  /**
   * Final Marks Calculation (out of 100).
   */
  function calculateFinalMarks(subject) {
    const meta = getTypeMeta(subject.type);
    const effInt = getEffectiveInternal(subject);
    const internal = effInt !== null ? effInt : 0;

    const semRaw = numOrNull(subject.semesterMarks);
    const extRaw = numOrNull(subject.externalMarks);

    let convSem = 0;
    let convExt = 0;

    if (meta.hasSemExam && meta.hasExternalLab) {
      // Combined: Sem /80 * 25 + Ext /40 * 15 + Int = 100
      convSem = semRaw !== null ? (Math.min(80, Math.max(0, semRaw)) / 80) * 25 : 0;
      convExt = extRaw !== null ? (Math.min(40, Math.max(0, extRaw)) / 40) * 15 : 0;
    } else if (meta.hasSemExam && !meta.hasExternalLab) {
      // Theory: Sem / 2 + Int = 100
      convSem = semRaw !== null ? Math.min(80, Math.max(0, semRaw)) / 2 : 0;
    } else {
      // Lab-only: Ext direct + Int = 100
      convExt = extRaw !== null ? Math.min(40, Math.max(0, extRaw)) : 0;
    }

    const total = round(internal + convSem + convExt, 2);
    const percentage = round((total / 100) * 100, 2);
    const hasAnyMarks = effInt !== null || (meta.hasSemExam && semRaw !== null) || (meta.hasExternalLab && extRaw !== null);

    return {
      meta,
      internal: round(internal, 2),
      internalDisplay: effInt,
      convSem: round(convSem, 2),
      convExt: round(convExt, 2),
      total,
      percentage,
      hasAnyMarks
    };
  }

  function getStandardGrade(percentage) {
    if (percentage >= 90) return { grade: 'O', category: 'Outstanding', points: 10, css: 'g-o' };
    if (percentage >= 80) return { grade: 'S', category: 'Excellent', points: 9, css: 'g-s' };
    if (percentage >= 70) return { grade: 'A', category: 'Very Good', points: 8, css: 'g-a' };
    if (percentage >= 60) return { grade: 'B', category: 'Good', points: 7, css: 'g-b' };
    if (percentage >= 50) return { grade: 'C', category: 'Fair', points: 6, css: 'g-c' };
    return { grade: 'F', category: 'Fail', points: 0, css: 'g-f' };
  }

  function getR22GradeFromGP(gp) {
    const p = numOrNull(gp);
    if (p === null) return { grade: '—', category: 'Enter grade point', points: null, css: 'g-na' };
    if (p >= 9.5) return { grade: 'O', category: 'Outstanding', points: round(p, 2), css: 'g-o' };
    if (p >= 8.5) return { grade: 'S', category: 'Excellent', points: round(p, 2), css: 'g-s' };
    if (p >= 7.0) return { grade: 'A', category: 'Very Good', points: round(p, 2), css: 'g-a' };
    if (p >= 6.0) return { grade: 'B', category: 'Good', points: round(p, 2), css: 'g-b' };
    if (p >= 5.0) return { grade: 'C', category: 'Fair', points: round(p, 2), css: 'g-c' };
    if (p >= 4.0) return { grade: 'M', category: 'Marginal', points: round(p, 2), css: 'g-m' };
    return { grade: 'F', category: 'Below Marginal', points: round(p, 2), css: 'g-f' };
  }

  function computeExternalSummary(subjects, regulation) {
    const list = Array.isArray(subjects) ? subjects : [];
    const rows = list.map((s) => {
      const credits = Number(s.credits) > 0 ? Number(s.credits) : 0;
      const fin = calculateFinalMarks(s);
      const gradeInfo = STANDARD_REGS.includes(regulation)
        ? (fin.hasAnyMarks ? getStandardGrade(fin.percentage) : { grade: '—', category: '—', points: null, css: 'g-na' })
        : getR22GradeFromGP(s.r22GradePoint);
      const weighted = gradeInfo.points !== null ? round(credits * gradeInfo.points, 2) : null;
      return { subject: s, credits, fin, gradeInfo, weighted };
    });

    const totalCredits = round(rows.reduce((sum, r) => sum + r.credits, 0), 2);
    const totalObtained = round(rows.reduce((sum, r) => sum + r.fin.total, 0), 2);
    const totalMax = rows.length * 100;
    const overallPct = totalMax > 0 ? round((totalObtained / totalMax) * 100, 2) : 0;

    let wSum = 0;
    let gCredits = 0;
    rows.forEach((r) => {
      if (r.gradeInfo.points !== null && r.credits > 0) {
        wSum += r.credits * r.gradeInfo.points;
        gCredits += r.credits;
      }
    });
    const sgpa = gCredits > 0 ? round(wSum / gCredits, 2) : null;

    return { rows, totalCredits, totalObtained, totalMax, overallPct, sgpa, gradedCredits: round(gCredits, 2) };
  }

  /**
   * CGPA Method 1: Average of completed semester SGPAs.
   */
  function calculateCgpaMethod1(semesters, requiredCount) {
    const req = Math.min(8, Math.max(1, Number(requiredCount) || 1));
    const valid = (Array.isArray(semesters) ? semesters : [])
      .slice(0, req)
      .map((e) => numOrNull(e.sgpa))
      .filter((v) => v !== null && v >= 0 && v <= 10);

    if (valid.length === 0) return { count: 0, requiredCount: req, cgpa: null };
    const sum = valid.reduce((a, b) => a + b, 0);
    return { count: valid.length, requiredCount: req, cgpa: round(sum / valid.length, 2), exact: round(sum / valid.length, 3) };
  }

  /**
   * CGPA Method 2: (Previous CGPA + Current SGPA) / 2.
   * Uses ONLY Previous CGPA and Current SGPA.
   */
  function calculateCgpaMethod2(prevCgpaRaw, currentSgpaRaw) {
    const prev = numOrNull(prevCgpaRaw);
    const cur = numOrNull(currentSgpaRaw);

    if (prev !== null && cur !== null) {
      return { prev, cur, cgpa: round((prev + cur) / 2, 2) };
    }
    return { prev, cur, cgpa: null };
  }

  return {
    INTERNAL_EXAM_LIMITS,
    INTERNAL_LAB_LIMITS,
    STANDARD_REGS,
    SEMESTER_LIST,
    round,
    numOrNull,
    fmtCredits,
    getTypeMeta,
    getCompletedCount,
    calculateInternal,
    getEffectiveInternal,
    calculateFinalMarks,
    getStandardGrade,
    getR22GradeFromGP,
    computeExternalSummary,
    calculateCgpaMethod1,
    calculateCgpaMethod2
  };
})();

if (typeof module === 'object' && module.exports) {
  module.exports = CalcEngine;
}

/* ==========================================================================
   2. OPTIONAL SYLLABUS PDF EXTRACTION (PDF.js)
   ========================================================================== */
const PdfHelper = (function () {
  const WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const IGNORE = [
    /^(s\.?\s*no\.?|sl\.?\s*no\.?)\b.*\b(subject|course|title|credit)/i,
    /\b(total\s+credits?|grand\s+total|total\s+marks?)\b/i,
    /^total\b/i, /^page\s+\d+/i,
    /\b(university|institute|college|department\s+of|regulation|syllabus|text\s*books?|reference)\b/i
  ];
  const LAB_RE = /\b(lab|laboratory|practical|workshop|studio|project|internship|seminar|viva)\b/i;
  const COMB_RE = /\b(with\s+lab|integrated|\+\s*lab|theory\s*(and|&)\s*(lab|practical))\b/i;

  function inferType(name) {
    if (COMB_RE.test(name)) return 'combined';
    if (LAB_RE.test(name)) return 'lab';
    return 'theory';
  }

  function cleanName(raw) {
    return String(raw || '')
      .replace(/^\d{1,2}\s*[.)\]:-]\s+/, '')
      .replace(/\s+\d\s*[-–/]\s*\d\s*[-–/]\s*\d(\s*[-–/]\s*\d(?:\.\d)?)?\s*$/, '')
      .replace(/\s+\d+(?:\.\d+)?\s*(?:credits?|cr\.?)\s*$/i, '')
      .replace(/^[\s\-–—:|,;.)]+|[\s\-–—:|,;.(]+$/g, '')
      .trim();
  }

  function validName(n) {
    if (!n || n.length < 3 || n.length > 100) return false;
    const letters = (n.match(/[A-Za-z]/g) || []).length;
    const digits = (n.match(/\d/g) || []).length;
    return letters >= 3 && digits <= letters;
  }

  function parseLine(rawLine) {
    const line = String(rawLine || '').replace(/\s+/g, ' ').trim();
    if (line.length < 5 || IGNORE.some((r) => r.test(line))) return null;
    const codeRe = /(?:^\d{1,2}\s*[.)]?\s+)?([A-Z]{2,5}\s*[-–]?\s*\d{2,4}[A-Z]{0,2}|\d{2}[A-Z]{2,4}\d{2,4}[A-Z]?)\s+/;

    const exp = line.match(/^(.+?)\s*[-–:|,(]?\s*(\d+(?:\.\d{1,2})?)\s*(?:credits?|cr\.?)\)?/i);
    if (exp) {
      const name = cleanName(exp[1].replace(codeRe, ''));
      const credits = parseFloat(exp[2]);
      if (validName(name) && credits >= 0.5 && credits <= 15) return { name, credits };
    }

    if (line.includes(',') || line.includes('|') || line.includes('\t')) {
      const parts = line.split(/[,|\t]+/).map((p) => p.trim()).filter(Boolean);
      for (let i = parts.length - 1; i >= 1; i -= 1) {
        if (/^\d+(?:\.\d{1,2})?$/.test(parts[i])) {
          const credits = parseFloat(parts[i]);
          if (credits >= 0.5 && credits <= 15) {
            const name = cleanName(parts[0].replace(codeRe, ''));
            if (validName(name)) return { name, credits };
          }
        }
      }
    }

    const ltpc = line.match(/^(.+?)\s+(\d)\s*[-–/]\s*(\d)\s*[-–/]\s*(\d)\s*[-–/]\s*(\d+(?:\.\d{1,2})?)/);
    if (ltpc) {
      const name = cleanName(ltpc[1].replace(codeRe, ''));
      const credits = parseFloat(ltpc[5]);
      if (validName(name) && credits >= 0.5 && credits <= 15) return { name, credits };
    }

    const coded = line.match(/^(?:\d{1,2}\s*[.)]?\s+)?(?:[A-Z]{2,5}\s*[-–]?\s*\d{2,4}[A-Z]{0,2}|\d{2}[A-Z]{2,4}\d{2,4}[A-Z]?)\s+(.+?)\s+((?:\d+(?:\.\d{1,2})?\s*){1,8})$/);
    if (coded) {
      const name = cleanName(coded[1]);
      const nums = coded[2].trim().split(/\s+/).map(Number).filter(Number.isFinite);
      if (validName(name) && nums.length > 0) {
        const credits = (nums.length >= 4 && nums[3] >= 0.5 && nums[3] <= 15) ? nums[3] : nums[nums.length - 1];
        if (credits >= 0.5 && credits <= 15) return { name, credits };
      }
    }

    const plain = line.match(/^(.+?)\s+(\d+(?:\.\d{1,2})?)$/);
    if (plain) {
      const name = cleanName(plain[1].replace(codeRe, ''));
      const credits = parseFloat(plain[2]);
      if (validName(name) && credits >= 0.5 && credits <= 12) return { name, credits };
    }

    return null;
  }

  function parseText(input) {
    const lines = Array.isArray(input) ? input : String(input || '').split(/\r?\n/);
    const seen = new Set();
    const out = [];
    lines.forEach((line) => {
      const p = parseLine(line);
      if (!p) return;
      const key = p.name.toLowerCase().replace(/[^a-z0-9]+/g, '');
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push({ name: p.name, credits: p.credits, type: inferType(p.name) });
    });
    return out;
  }

  async function extractPdf(file) {
    if (typeof pdfjsLib === 'undefined') throw new Error('PDF reader unavailable. Add subjects manually or paste them.');
    if (pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) pdfjsLib.GlobalWorkerOptions.workerSrc = WORKER;
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const lines = [];
    for (let p = 1; p <= pdf.numPages; p += 1) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent({ normalizeWhitespace: true });
      const items = (tc.items || []).map((it) => ({
        s: String(it.str || '').trim(),
        x: (it.transform && it.transform[4]) || 0,
        y: (it.transform && it.transform[5]) || 0
      })).filter((t) => t.s);
      items.sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));
      const rows = [];
      items.forEach((t) => {
        const last = rows[rows.length - 1];
        if (!last || Math.abs(last.y - t.y) > 4.5) rows.push({ y: t.y, parts: [t] });
        else last.parts.push(t);
      });
      rows.forEach((r) => {
        r.parts.sort((a, b) => a.x - b.x);
        lines.push(r.parts.map((x) => x.s).join(' '));
      });
    }
    return parseText(lines);
  }

  return { parseText, extractPdf };
})();

/* ==========================================================================
   3. SIMPLE, CLEAN UI CONTROLLER
   ========================================================================== */
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  (function () {
    'use strict';

    const LEGACY_STORE_KEY = 'academic_calc_simple_v1';

    const STORAGE_KEYS = {
      subjects: 'acad_calc_subjects_v2',
      session: 'acad_calc_session_v2',
      cgpa: 'acad_calc_cgpa_v2',
      results: 'acad_calc_results_v2'
    };

    /**
     * Deduplicate subjects by id AND normalized (name + type) so restoring saved data
     * never creates duplicate rows.
     */
    function deduplicateSubjects(rawList) {
      if (!Array.isArray(rawList)) return [];
      const seenIds = new Set();
      const seenKeys = new Set();
      const out = [];
      for (let i = 0; i < rawList.length; i += 1) {
        const s = newSubject(rawList[i]);
        if (!s.name) continue;
        const normKey = `${s.type}::${s.name.toLowerCase().replace(/\s+/g, ' ').trim()}`;
        if (seenIds.has(s.id) || seenKeys.has(normKey)) continue;
        seenIds.add(s.id);
        seenKeys.add(normKey);
        out.push(s);
      }
      return out;
    }

    function readJsonKey(key) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    }

    function writeJsonKey(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (_) {
        // Storage unavailable or quota exceeded
      }
    }

    function computeResultsSnapshot(curState) {
      const extSum = CalcEngine.computeExternalSummary(curState.subjects, curState.regulation);
      let intSum = 0;
      curState.subjects.forEach((s) => { intSum += CalcEngine.calculateInternal(s).total; });
      const intAvg = curState.subjects.length > 0 ? CalcEngine.round(intSum / curState.subjects.length, 2) : null;

      let cgpaValue = null;
      if (curState.cgpa.method === 'method1') {
        const semKey = curState.currentSemesterKey || curState.cgpa.m1SemKey;
        const semMeta = CalcEngine.SEMESTER_LIST.find((x) => x.key === semKey);
        if (semMeta) {
          const req = CalcEngine.getCompletedCount(semMeta.year, semMeta.sem);
          const eff = CalcEngine.SEMESTER_LIST.slice(0, req).map((s, idx) => {
            const entry = curState.cgpa.m1Sems[idx] || { key: s.key, sgpa: '', manual: false };
            if (s.key === curState.currentSemesterKey && extSum.sgpa !== null && !entry.manual) {
              return { key: s.key, sgpa: extSum.sgpa.toFixed(2) };
            }
            return { key: s.key, sgpa: entry.sgpa };
          });
          cgpaValue = CalcEngine.calculateCgpaMethod1(eff, req).cgpa;
        }
      } else if (curState.cgpa.method === 'method2') {
        const curSgpa = extSum.sgpa !== null ? extSum.sgpa.toFixed(2) : curState.cgpa.m2CurrentSgpa;
        cgpaValue = CalcEngine.calculateCgpaMethod2(curState.cgpa.m2PrevCgpa, curSgpa).cgpa;
      }

      return {
        updatedAt: new Date().toISOString(),
        subjectCount: curState.subjects.length,
        internalAverage: intAvg,
        totalCredits: extSum.totalCredits,
        totalMarks: extSum.totalObtained,
        overallPercentage: extSum.overallPct,
        sgpa: extSum.sgpa,
        cgpa: cgpaValue
      };
    }

    const StorageStore = {
      saveAll(curState) {
        writeJsonKey(STORAGE_KEYS.subjects, curState.subjects);
        writeJsonKey(STORAGE_KEYS.session, {
          view: curState.view,
          regulation: curState.regulation,
          currentSemesterKey: curState.currentSemesterKey,
          extStep: curState.extStep,
          extConfirmMsg
        });
        writeJsonKey(STORAGE_KEYS.cgpa, curState.cgpa);
        writeJsonKey(STORAGE_KEYS.results, computeResultsSnapshot(curState));
      },
      loadAll() {
        const savedSubjects = readJsonKey(STORAGE_KEYS.subjects);
        const savedSession = readJsonKey(STORAGE_KEYS.session);
        const savedCgpa = readJsonKey(STORAGE_KEYS.cgpa);

        const hasV2 = savedSubjects !== null || savedSession !== null || savedCgpa !== null;
        if (hasV2) {
          return {
            found: true,
            subjects: savedSubjects,
            session: savedSession,
            cgpa: savedCgpa
          };
        }

        // Safely migrate legacy single-key format if present
        const legacy = readJsonKey(LEGACY_STORE_KEY);
        if (legacy && typeof legacy === 'object') {
          return {
            found: true,
            subjects: Array.isArray(legacy.subjects) ? legacy.subjects : [],
            session: {
              view: legacy.view || 'home',
              regulation: legacy.regulation || 'R20',
              currentSemesterKey: legacy.currentSemesterKey || null,
              extStep: Number(legacy.extStep) || 1,
              extConfirmMsg: ''
            },
            cgpa: legacy.cgpa || null,
            migrated: true
          };
        }

        return { found: false };
      },
      clearAll() {
        try {
          Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
          localStorage.removeItem(LEGACY_STORE_KEY);
        } catch (_) {}
      }
    };

    const EXT_STEPS = {
      1: {
        type: 'combined',
        badge: 'Step 1 of 3',
        heading: 'Subjects with Internal, Semester & External',
        criteria: ['Internal examinations', 'Semester examinations', 'External laboratory examinations'],
        placeholder: 'e.g. Data Structures with Lab',
        creditPlaceholder: 'e.g. 4',
        confirmLabel: 'Step 1 (Internal + Semester + External)'
      },
      2: {
        type: 'lab',
        badge: 'Step 2 of 3',
        heading: 'Subjects with Internal & External Only',
        criteria: ['Internal examinations', 'External laboratory examinations', 'No semester examination'],
        placeholder: 'e.g. Database Systems Lab',
        creditPlaceholder: 'e.g. 1.5',
        confirmLabel: 'Step 2 (Internal + External Only)'
      },
      3: {
        type: 'theory',
        badge: 'Step 3 of 3',
        heading: 'Subjects with Internal & Semester Only',
        criteria: ['Internal examinations', 'Semester examinations', 'No external laboratory examination'],
        placeholder: 'e.g. Operating Systems',
        creditPlaceholder: 'e.g. 3',
        confirmLabel: 'Step 3 (Internal + Semester Only)'
      }
    };

    function defaultState() {
      return {
        view: 'home',
        regulation: 'R20',
        currentSemesterKey: null, // Never preselect a semester — student selects manually
        extStep: 1, // 1=Combined, 2=Internal+External, 3=Internal+Semester, 4=All Confirmed & Locked
        subjects: [],
        cgpa: {
          method: null, // Do NOT auto-select
          m1SemKey: null, // Used only when opening Method 1 independently without External semester
          m1Sems: CalcEngine.SEMESTER_LIST.map((s) => ({ key: s.key, sgpa: '', manual: false })),
          m2PrevCgpa: '',
          m2CurrentSgpa: ''
        }
      };
    }

    let state = defaultState();
    let historyStack = ['home'];
    let uid = 1;
    let isHydrating = false;
    let extConfirmMsg = '';

    const $ = (id) => document.getElementById(id);
    const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    function newSubject(raw) {
      return {
        id: raw.id || `s_${Date.now()}_${uid++}`,
        name: String(raw.name || '').trim(),
        credits: Number(raw.credits) > 0 ? Number(raw.credits) : 3,
        type: ['theory', 'lab', 'combined'].includes(raw.type) ? raw.type : 'theory',
        internal: raw.internal && typeof raw.internal === 'object' ? { ...raw.internal } : {},
        internalDirect: raw.internalDirect !== undefined ? raw.internalDirect : '',
        semesterMarks: raw.semesterMarks !== undefined ? raw.semesterMarks : '',
        externalMarks: raw.externalMarks !== undefined ? raw.externalMarks : '',
        r22GradePoint: raw.r22GradePoint !== undefined ? raw.r22GradePoint : ''
      };
    }

    function save() {
      // Never overwrite saved browser data while hydrating initial state
      if (isHydrating) return;
      // Save immediately and synchronously to separate organized localStorage keys
      StorageStore.saveAll(state);
    }

    function toast(msg, cls = '') {
      const el = document.createElement('div');
      el.className = `toast ${cls}`;
      el.textContent = msg;
      $('toastWrap').appendChild(el);
      setTimeout(() => el.remove(), 2800);
    }

    function clampInput(input, max) {
      const raw = input.value;
      if (raw === '') {
        input.classList.add('is-missing');
        input.classList.remove('is-error');
        return '';
      }
      const n = parseFloat(raw);
      if (!Number.isFinite(n)) { input.value = ''; return ''; }
      if (n < 0) {
        input.value = '0';
        input.classList.add('is-error');
        setTimeout(() => input.classList.remove('is-error'), 300);
        toast('Minimum mark is 0.', 'warn');
        return 0;
      }
      if (n > max) {
        input.value = String(max);
        input.classList.add('is-error');
        setTimeout(() => input.classList.remove('is-error'), 300);
        toast(`Maximum allowed is ${max}.`, 'warn');
        return max;
      }
      input.classList.remove('is-missing', 'is-error');
      return raw;
    }

    /* ---------------- NAVIGATION ---------------- */
    const TITLES = {
      home: 'Academic Calculator',
      internal: 'Internal Marks Calculator',
      external: 'External & Semester Calculator',
      cgpa: 'CGPA Calculator'
    };

    function openView(view, push = true) {
      if (!TITLES[view]) return;
      if (push && state.view !== view) historyStack.push(view);
      state.view = view;

      document.querySelectorAll('.view').forEach((v) => v.classList.toggle('is-active', v.id === `view-${view}`));
      $('topnav').classList.toggle('is-hidden', view === 'home');
      $('topnavTitle').textContent = TITLES[view];
      $('navResultsBtn').classList.toggle('is-hidden', view === 'home');

      if (view === 'internal') renderInternalPage();
      if (view === 'external') renderExternalPage();
      if (view === 'cgpa') renderCgpaPage();

      window.scrollTo({ top: 0, behavior: 'smooth' });
      save();
    }

    function goBack() {
      if (historyStack.length > 1) {
        historyStack.pop();
        openView(historyStack[historyStack.length - 1], false);
      } else {
        openView('home', false);
      }
    }

    function scrollToResults() {
      if (state.view === 'external' && (!state.currentSemesterKey || state.extStep <= 3)) {
        toast(!state.currentSemesterKey
          ? 'Please select your current semester first.'
          : 'Confirm all 3 subject steps to view your marks and SGPA results.', 'warn');
        return;
      }
      const targetId = state.view === 'internal'
        ? 'internalResultsSection'
        : (state.view === 'external' ? 'externalResultsSection' : 'cgpaResultsSection');
      const el = $(targetId);
      if (el && !el.classList.contains('is-hidden')) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (state.view === 'cgpa') {
        toast('Select a CGPA method and enter values first.', 'warn');
      }
    }

    /* ---------------- INTERNAL MARKS PAGE ---------------- */
    function numCell(s, key, max, extra = '') {
      const val = s.internal[key] !== undefined ? s.internal[key] : '';
      return `<td class="text-center ${extra}"><input type="number" class="cell-num ${val === '' ? 'is-missing' : ''}" data-int-key="${key}" data-max="${max}" min="0" max="${max}" step="0.5" value="${esc(val)}" placeholder="—"></td>`;
    }

    function renderInternalResults() {
      const body = $('intResultsBody');
      if (state.subjects.length === 0) {
        body.innerHTML = '<tr><td colspan="3" class="text-center" style="padding:20px;color:var(--muted);">Add subjects above to see your internal marks.</td></tr>';
        $('intAvgPill').textContent = 'Average: — / 60';
        return;
      }

      let sum = 0;
      body.innerHTML = state.subjects.map((s) => {
        const meta = CalcEngine.getTypeMeta(s.type);
        const it = CalcEngine.calculateInternal(s);
        sum += it.total;
        return `
          <tr>
            <td><strong>${esc(s.name)}</strong></td>
            <td><span class="type-badge ${meta.cls}">${meta.label}</span></td>
            <td class="text-right mono"><strong style="color:var(--green-dark)">${it.total.toFixed(2)} / 60</strong></td>
          </tr>
        `;
      }).join('');

      $('intAvgPill').textContent = `Average: ${(sum / state.subjects.length).toFixed(2)} / 60`;
    }

    function renderInternalPage() {
      const examSubj = state.subjects.filter((s) => CalcEngine.getTypeMeta(s.type).hasSemExam);
      const labSubj = state.subjects.filter((s) => !CalcEngine.getTypeMeta(s.type).hasSemExam);

      $('intExamEmpty').classList.toggle('is-hidden', examSubj.length > 0);
      $('intExamBody').innerHTML = examSubj.map((s) => {
        const it = CalcEngine.calculateInternal(s);
        return `
          <tr data-id="${esc(s.id)}">
            <td class="sticky-col subj-col">${esc(s.name)}</td>
            ${numCell(s, 'fa1', 10, 'b-left-a')}
            ${numCell(s, 'fa2', 20)}
            ${numCell(s, 'cla1a', 10)}
            ${numCell(s, 'cla1b', 10)}
            ${numCell(s, 'cla2a', 10)}
            ${numCell(s, 'cla2b', 10, 'b-right-a')}
            ${numCell(s, 'fa3', 10, 'b-left-b')}
            ${numCell(s, 'fa4', 20)}
            ${numCell(s, 'cla3a', 10)}
            ${numCell(s, 'cla3b', 10)}
            ${numCell(s, 'cla4a', 10)}
            ${numCell(s, 'cla4b', 10, 'b-right-b')}
            ${numCell(s, 'cla5', 10, 'b-cla5')}
            <td class="total-cell" data-role="int-total">${it.total.toFixed(2)}</td>
            <td class="act-col"><button type="button" class="del-btn" data-del="${esc(s.id)}" title="Delete">&times;</button></td>
          </tr>
        `;
      }).join('');

      $('intLabEmpty').classList.toggle('is-hidden', labSubj.length > 0);
      $('intLabBody').innerHTML = labSubj.map((s) => {
        const it = CalcEngine.calculateInternal(s);
        return `
          <tr data-id="${esc(s.id)}">
            <td class="sticky-col subj-col">${esc(s.name)}</td>
            ${numCell(s, 'cla1', 10, 'b-left-a')}
            ${numCell(s, 'cla2', 10)}
            ${numCell(s, 'cla3', 10)}
            ${numCell(s, 'cla4', 10, 'b-right-a')}
            ${numCell(s, 'cla5', 20, 'b-cla5')}
            <td class="total-cell" data-role="int-total">${it.total.toFixed(2)}</td>
            <td class="act-col"><button type="button" class="del-btn" data-del="${esc(s.id)}" title="Delete">&times;</button></td>
          </tr>
        `;
      }).join('');

      renderInternalResults();
    }

    function handleInternalInput(e) {
      const inp = e.target;
      if (!inp.matches('input[data-int-key]')) return;
      const tr = inp.closest('tr');
      const s = state.subjects.find((x) => x.id === tr.dataset.id);
      if (!s) return;
      s.internal[inp.dataset.intKey] = clampInput(inp, Number(inp.dataset.max));
      // Clear manual direct override so External Calculator reflects updated internal assessments
      s.internalDirect = '';
      tr.querySelector('[data-role="int-total"]').textContent = CalcEngine.calculateInternal(s).total.toFixed(2);
      renderInternalResults();
      save();
    }

    /* ---------------- EXTERNAL & SEMESTER + SGPA PAGE ---------------- */
    function renderExternalResults(summary) {
      const isR22 = state.regulation === 'R22';
      $('extR22Panel').classList.toggle('is-hidden', !isR22);

      const semMeta = CalcEngine.SEMESTER_LIST.find((x) => x.key === state.currentSemesterKey);
      const sgpaLabel = $('resSgpaLabel');
      if (sgpaLabel) sgpaLabel.textContent = semMeta ? `Your SGPA (${semMeta.key})` : 'Your SGPA';
      $('resSgpaValue').textContent = summary.sgpa !== null ? summary.sgpa.toFixed(2) : '—';
      $('resTotalCredits').textContent = CalcEngine.fmtCredits(summary.totalCredits);
      $('resTotalMarks').textContent = `${summary.totalObtained.toFixed(2)} / ${summary.totalMax}`;
      $('resOverallPct').textContent = `${summary.overallPct.toFixed(2)}%`;

      const body = $('extResultsBody');
      if (summary.rows.length === 0) {
        body.innerHTML = '<tr><td colspan="7" class="text-center" style="padding:20px;color:var(--muted);">No subjects added yet.</td></tr>';
        return;
      }

      body.innerHTML = summary.rows.map((r) => {
        const g = r.gradeInfo;
        const gpCell = isR22
          ? `<input type="number" class="cell-num ${r.subject.r22GradePoint === '' ? 'is-missing' : ''}" data-r22-gp="${esc(r.subject.id)}" min="0" max="10" step="0.01" value="${esc(r.subject.r22GradePoint)}" placeholder="0–10">`
          : `<strong class="mono">${g.points !== null ? g.points : '—'}</strong>`;
        return `
          <tr>
            <td><strong>${esc(r.subject.name)}</strong></td>
            <td class="text-center mono">${CalcEngine.fmtCredits(r.credits)}</td>
            <td class="text-right mono"><strong>${r.fin.total.toFixed(2)} / 100</strong></td>
            <td class="text-right mono">${r.fin.percentage.toFixed(2)}%</td>
            <td class="text-center"><span class="grade-badge ${g.css}">${esc(g.grade)}</span></td>
            <td>${esc(g.category)}</td>
            <td class="text-center">${gpCell}</td>
          </tr>
        `;
      }).join('');
    }

    function renderExternalPage() {
      const semSelectCard = $('extSemSelectCard');
      const selectedSemBar = $('extSelectedSemBar');
      const wizardContainer = $('extWizardContainer');
      const marksSection = $('extMarksSection');

      // Gate: Student must manually select their current semester first (no preselection!)
      if (!state.currentSemesterKey) {
        semSelectCard.classList.remove('is-hidden');
        selectedSemBar.classList.add('is-hidden');
        wizardContainer.classList.add('is-hidden');
        marksSection.classList.add('is-hidden');
        return;
      }

      const semMeta = CalcEngine.SEMESTER_LIST.find((x) => x.key === state.currentSemesterKey);
      semSelectCard.classList.add('is-hidden');
      selectedSemBar.classList.remove('is-hidden');
      $('extSelectedSemLabel').textContent = semMeta ? semMeta.label : state.currentSemesterKey;

      const step = Math.min(4, Math.max(1, Number(state.extStep) || 1));
      state.extStep = step;

      if (step <= 3) {
        wizardContainer.classList.remove('is-hidden');
        marksSection.classList.add('is-hidden');

        const cfg = EXT_STEPS[step];

        // Update progress stepper indicators (1, 2, 3)
        [1, 2, 3].forEach((n) => {
          const el = $(`wizStep${n}Indicator`);
          const numEl = el.querySelector('.wiz-num');
          el.classList.toggle('is-active', n === step);
          el.classList.toggle('is-done', n < step);
          numEl.textContent = n < step ? '✓' : String(n);
        });
        document.querySelectorAll('.wizard-stepper .wiz-line').forEach((line, idx) => {
          line.classList.toggle('is-done', idx + 1 < step);
        });

        // Show confirmation feedback banner after locking previous step
        const banner = $('wizConfirmBanner');
        if (extConfirmMsg) {
          banner.textContent = extConfirmMsg;
          banner.classList.remove('is-hidden');
        } else {
          banner.classList.add('is-hidden');
        }

        $('wizStepBadge').textContent = cfg.badge;
        $('wizHeading').textContent = cfg.heading;
        $('wizCriteriaList').innerHTML = cfg.criteria.map((item) => `<li>${esc(item)}</li>`).join('');
        $('extSubjName').placeholder = cfg.placeholder;
        $('extSubjCredits').placeholder = cfg.creditPlaceholder;

        const stepSubjects = state.subjects.filter((s) => s.type === cfg.type);
        $('wizTableWrap').classList.toggle('is-hidden', stepSubjects.length === 0);
        $('wizEmptyMsg').classList.toggle('is-hidden', stepSubjects.length > 0);

        $('wizSubjectsBody').innerHTML = stepSubjects.map((s, idx) => `
          <tr data-id="${esc(s.id)}">
            <td class="text-center mono">${idx + 1}</td>
            <td><input type="text" class="tbl-name-input" data-wiz-field="name" value="${esc(s.name)}" aria-label="Subject name"></td>
            <td class="text-center"><input type="number" class="tbl-credit-input" data-wiz-field="credits" min="0.5" max="20" step="0.5" value="${esc(s.credits)}" aria-label="Credits"></td>
            <td class="act-col"><button type="button" class="del-btn" data-del="${esc(s.id)}" title="Delete">&times;</button></td>
          </tr>
        `).join('');

        $('wizFooterHint').textContent = step === 3
          ? 'Confirming this final step locks all three categories and opens the Marks Entry table.'
          : 'You can edit or delete subjects in this step before confirming. Once confirmed, this category is locked.';
        return;
      }

      // All 3 categories confirmed & locked -> show single combined Marks Entry table + SGPA Results
      wizardContainer.classList.add('is-hidden');
      marksSection.classList.remove('is-hidden');

      const summary = CalcEngine.computeExternalSummary(state.subjects, state.regulation);
      // Order cleanly: Combined -> Internal+External (lab) -> Internal+Semester (theory)
      const orderRank = { combined: 0, lab: 1, theory: 2 };
      const orderedRows = [...summary.rows].sort((a, b) => (orderRank[a.subject.type] ?? 9) - (orderRank[b.subject.type] ?? 9));

      $('extMarksBody').innerHTML = orderedRows.map((r) => {
        const s = r.subject;
        const intVal = s.internalDirect !== '' ? s.internalDirect : (r.fin.internalDisplay !== null ? r.fin.internalDisplay : '');

        const semCell = r.fin.meta.hasSemExam
          ? `<input type="number" class="cell-num cell-num-wide ${s.semesterMarks === '' ? 'is-missing' : ''}" data-ext-field="semesterMarks" data-max="80" min="0" max="80" step="0.5" value="${esc(s.semesterMarks)}" placeholder="0–80">`
          : '<span class="na-dash">—</span>';

        const labCell = r.fin.meta.hasExternalLab
          ? `<input type="number" class="cell-num cell-num-wide ${s.externalMarks === '' ? 'is-missing' : ''}" data-ext-field="externalMarks" data-max="40" min="0" max="40" step="0.5" value="${esc(s.externalMarks)}" placeholder="0–40">`
          : '<span class="na-dash">—</span>';

        return `
          <tr data-id="${esc(s.id)}">
            <td class="sticky-col subj-col">${esc(s.name)}</td>
            <td class="text-center"><span class="type-badge ${r.fin.meta.cls}">${r.fin.meta.label}</span></td>
            <td class="text-center mono"><strong>${CalcEngine.fmtCredits(r.credits)}</strong></td>
            <td class="text-center">
              <input type="number" class="cell-num cell-num-wide ${intVal === '' ? 'is-missing' : ''}" data-ext-field="internalDirect" data-max="60" min="0" max="60" step="0.5" value="${esc(intVal)}" placeholder="0–60">
            </td>
            <td class="text-center">${semCell}</td>
            <td class="text-center">${labCell}</td>
            <td class="total-cell" data-role="ext-final">${r.fin.total.toFixed(2)}</td>
          </tr>
        `;
      }).join('');

      renderExternalResults({ ...summary, rows: orderedRows });
    }

    /* ---------------- INDEPENDENT CGPA PAGE ---------------- */
    function getCalculatedExternalSgpa() {
      if (state.subjects.length === 0) return null;
      const sum = CalcEngine.computeExternalSummary(state.subjects, state.regulation);
      return sum.sgpa;
    }

    function getActiveM1SemesterKey() {
      return state.currentSemesterKey || state.cgpa.m1SemKey || null;
    }

    function updateCgpaResult() {
      const method = state.cgpa.method;
      const card = $('cgpaResultsSection');

      if (!method) {
        card.classList.add('is-hidden');
        return;
      }

      if (method === 'method1') {
        const semKey = getActiveM1SemesterKey();
        if (!semKey) {
          card.classList.add('is-hidden');
          return;
        }
        const semMeta = CalcEngine.SEMESTER_LIST.find((s) => s.key === semKey);
        const req = semMeta ? CalcEngine.getCompletedCount(semMeta.year, semMeta.sem) : 1;
        const extSgpa = getCalculatedExternalSgpa();
        const effectiveSems = CalcEngine.SEMESTER_LIST.slice(0, req).map((s, idx) => {
          const entry = state.cgpa.m1Sems[idx] || { key: s.key, sgpa: '', manual: false };
          if (s.key === state.currentSemesterKey && extSgpa !== null && !entry.manual) {
            return { key: s.key, sgpa: extSgpa.toFixed(2) };
          }
          return { key: s.key, sgpa: entry.sgpa };
        });

        const res = CalcEngine.calculateCgpaMethod1(effectiveSems, req);
        card.classList.remove('is-hidden');
        $('cgpaResultMethodLabel').textContent = 'CGPA (Method 1 – All Semester SGPAs)';
        $('cgpaResultValue').textContent = res.cgpa !== null ? res.cgpa.toFixed(2) : '—';
        $('cgpaResultMeta').innerHTML = `
          <span>Semester: <strong>${semKey}</strong></span>
          <span>Semesters entered: <strong>${res.count} / ${res.requiredCount}</strong></span>
        `;
      } else {
        const extSgpa = getCalculatedExternalSgpa();
        const curSgpa = extSgpa !== null ? extSgpa.toFixed(2) : state.cgpa.m2CurrentSgpa;
        const res = CalcEngine.calculateCgpaMethod2(state.cgpa.m2PrevCgpa, curSgpa);
        card.classList.remove('is-hidden');
        $('cgpaResultMethodLabel').textContent = 'Updated CGPA (Method 2 – Previous CGPA)';
        $('cgpaResultValue').textContent = res.cgpa !== null ? res.cgpa.toFixed(2) : '—';
        const parts = [];
        if (state.currentSemesterKey && extSgpa !== null) parts.push(`<span>Semester: <strong>${esc(state.currentSemesterKey)}</strong></span>`);
        parts.push(`<span>Previous CGPA: <strong>${res.prev !== null ? res.prev.toFixed(2) : '—'}</strong></span>`);
        parts.push(`<span>Current SGPA: <strong>${res.cur !== null ? res.cur.toFixed(2) : '—'}</strong></span>`);
        $('cgpaResultMeta').innerHTML = parts.join('');
      }
    }

    function renderCgpaPage() {
      const method = state.cgpa.method;
      const extSgpa = getCalculatedExternalSgpa();

      document.querySelectorAll('.method-card').forEach((c) => {
        const active = c.dataset.method === method;
        c.classList.toggle('is-active', active);
        c.setAttribute('aria-selected', String(active));
      });

      $('cgpaMethod1Card').classList.toggle('is-hidden', method !== 'method1');
      $('cgpaMethod2Card').classList.toggle('is-hidden', method !== 'method2');

      // Method 1: Show semester dropdown only if not already chosen in External Calculator
      const activeSemKey = getActiveM1SemesterKey();
      const hasExternalSem = Boolean(state.currentSemesterKey);
      $('m1SemSelectWrap').classList.toggle('is-hidden', hasExternalSem);
      if (!hasExternalSem) $('m1SemSelect').value = state.cgpa.m1SemKey || '';

      const semMeta = CalcEngine.SEMESTER_LIST.find((s) => s.key === activeSemKey);
      const noteEl = $('m1SelectedSemNote');
      if (hasExternalSem && semMeta) {
        noteEl.textContent = `Current Semester: ${semMeta.label}`;
        noteEl.classList.remove('is-hidden');
      } else {
        noteEl.classList.add('is-hidden');
      }

      if (!semMeta) {
        $('m1TableWrap').classList.add('is-hidden');
        $('m1NeedSemMsg').classList.remove('is-hidden');
      } else {
        $('m1TableWrap').classList.remove('is-hidden');
        $('m1NeedSemMsg').classList.add('is-hidden');

        const req = CalcEngine.getCompletedCount(semMeta.year, semMeta.sem);
        $('m1SemBody').innerHTML = CalcEngine.SEMESTER_LIST.slice(0, req).map((s, idx) => {
          const entry = state.cgpa.m1Sems[idx] || { key: s.key, sgpa: '', manual: false };
          const isAutoCurrent = s.key === state.currentSemesterKey && extSgpa !== null && !entry.manual;
          const val = isAutoCurrent ? extSgpa.toFixed(2) : (entry.sgpa || '');
          const labelExtra = isAutoCurrent ? ' <span class="type-badge tb-theory">From External Calculator</span>' : '';
          return `
            <tr data-m1-idx="${idx}">
              <td><strong>${s.key}</strong> &ndash; ${s.label.split('(')[0].trim()}${labelExtra}</td>
              <td class="text-center">
                <input type="number" class="cell-num cell-num-wide ${val === '' ? 'is-missing' : ''}" data-m1-sgpa min="0" max="10" step="0.01" value="${esc(val)}" placeholder="0–10" aria-label="${s.key} SGPA">
              </td>
            </tr>
          `;
        }).join('');
      }

      // Method 2: ONLY Previous CGPA (plus Current SGPA input only when independent)
      $('m2PrevCgpa').value = state.cgpa.m2PrevCgpa || '';
      if (extSgpa !== null) {
        $('m2AutoSgpaBox').classList.remove('is-hidden');
        $('m2ManualSgpaWrap').classList.add('is-hidden');
        $('m2AutoSgpaLabel').textContent = state.currentSemesterKey
          ? `Current SGPA (${state.currentSemesterKey})`
          : 'Current SGPA (from External Calculator)';
        $('m2AutoSgpaVal').textContent = extSgpa.toFixed(2);
      } else {
        $('m2AutoSgpaBox').classList.add('is-hidden');
        $('m2ManualSgpaWrap').classList.remove('is-hidden');
        $('m2CurrentSgpa').value = state.cgpa.m2CurrentSgpa || '';
      }

      updateCgpaResult();
    }

    /* ---------------- PDF / EXCEL EXPORTS ---------------- */
    function exportPdf() {
      const summary = CalcEngine.computeExternalSummary(state.subjects, state.regulation);
      if (summary.rows.length === 0) { toast('Add subjects first.', 'warn'); return; }
      if (!window.jspdf || !window.jspdf.jsPDF) { toast('PDF library unavailable. Use Print instead.', 'err'); return; }
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.text('Academic Results Summary', 40, 46);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.text(`Regulation: ${state.regulation}   |   SGPA: ${summary.sgpa !== null ? summary.sgpa.toFixed(2) : '—'}   |   Total Credits: ${CalcEngine.fmtCredits(summary.totalCredits)}   |   Overall: ${summary.overallPct.toFixed(2)}%`, 40, 68);

      doc.autoTable({
        startY: 90,
        head: [['Subject Name', 'Credits', 'Final /100', 'Percentage', 'Grade', 'Category', 'GP']],
        body: summary.rows.map((r) => [
          r.subject.name, CalcEngine.fmtCredits(r.credits), r.fin.total.toFixed(2),
          `${r.fin.percentage.toFixed(2)}%`, r.gradeInfo.grade, r.gradeInfo.category,
          r.gradeInfo.points !== null ? String(r.gradeInfo.points) : '—'
        ]),
        theme: 'grid',
        headStyles: { fillColor: [29, 78, 216] }
      });
      doc.save('Academic_Results.pdf');
      toast('Downloaded Academic_Results.pdf', 'ok');
    }

    function exportExcel() {
      const summary = CalcEngine.computeExternalSummary(state.subjects, state.regulation);
      if (summary.rows.length === 0) { toast('Add subjects first.', 'warn'); return; }
      if (typeof window.XLSX === 'undefined') {
        const rows = [['Subject', 'Credits', 'Final/100', 'Percentage', 'Grade', 'Category', 'GP']];
        summary.rows.forEach((r) => rows.push([r.subject.name, r.credits, r.fin.total, r.fin.percentage, r.gradeInfo.grade, r.gradeInfo.category, r.gradeInfo.points ?? '']));
        const blob = new Blob([rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'Academic_Results.csv';
        a.click();
        toast('Exported CSV file.', 'ok');
        return;
      }
      const XLSX = window.XLSX;
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet([
        ['Regulation', state.regulation, 'SGPA', summary.sgpa ?? '—', 'Total Credits', summary.totalCredits],
        [],
        ['Subject Name', 'Credits', 'Final Marks /100', 'Percentage %', 'Grade', 'Category', 'Grade Points'],
        ...summary.rows.map((r) => [r.subject.name, r.credits, r.fin.total, r.fin.percentage, r.gradeInfo.grade, r.gradeInfo.category, r.gradeInfo.points ?? '—'])
      ]);
      XLSX.utils.book_append_sheet(wb, ws, 'Results');
      XLSX.writeFile(wb, 'Academic_Results.xlsx');
      toast('Exported Academic_Results.xlsx', 'ok');
    }

    async function handlePdfUpload(file) {
      if (!file) return;
      try {
        toast('Reading syllabus PDF…');
        const extracted = await PdfHelper.extractPdf(file);
        if (extracted.length === 0) {
          toast('No subjects detected in PDF. You can add them manually.', 'warn');
          return;
        }
        const addList = state.view === 'external' && state.extStep <= 3
          ? extracted.map((x) => newSubject({ ...x, type: EXT_STEPS[state.extStep].type }))
          : extracted.map(newSubject);
        state.subjects.push(...addList);
        save();
        if (state.view === 'internal') renderInternalPage();
        if (state.view === 'external') renderExternalPage();
        toast(`Added ${addList.length} subject(s) from PDF.`, 'ok');
      } catch (err) {
        toast(err.message || 'Could not read PDF.', 'err');
      }
    }

    /* ---------------- EVENTS ---------------- */
    function bindEvents() {
      // Open cards/buttons
      document.addEventListener('click', (e) => {
        const opener = e.target.closest('[data-open]');
        if (opener) { openView(opener.dataset.open); return; }

        const modalBtn = e.target.closest('[data-open-modal]');
        if (modalBtn) { $(modalBtn.dataset.openModal).classList.remove('is-hidden'); return; }

        const closeBtn = e.target.closest('[data-close-modal]');
        if (closeBtn) { $(closeBtn.dataset.closeModal).classList.add('is-hidden'); return; }

        const delBtn = e.target.closest('[data-del]');
        if (delBtn) {
          if (state.view === 'external') {
            if (state.extStep > 3) return;
            const target = state.subjects.find((s) => s.id === delBtn.dataset.del);
            if (!target || target.type !== EXT_STEPS[state.extStep].type) return;
          }
          state.subjects = state.subjects.filter((s) => s.id !== delBtn.dataset.del);
          save();
          if (state.view === 'internal') renderInternalPage();
          if (state.view === 'external') renderExternalPage();
          toast('Subject removed.');
          return;
        }

        const methodBtn = e.target.closest('[data-method]');
        if (methodBtn) {
          state.cgpa.method = methodBtn.dataset.method;
          renderCgpaPage();
          save();
        }
      });

      document.addEventListener('keydown', (e) => {
        if (e.target.matches('input[type="number"]') && ['e', 'E', '+', '-'].includes(e.key)) e.preventDefault();
        if (e.key === 'Escape') document.querySelectorAll('.modal-backdrop:not(.is-hidden)').forEach((m) => m.classList.add('is-hidden'));
        if (e.target.matches('.home-card') && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          openView(e.target.dataset.open);
        }
      });

      // Top navigation
      $('navHomeBtn').addEventListener('click', () => openView('home'));
      $('navBackBtn').addEventListener('click', goBack);
      $('navResultsBtn').addEventListener('click', scrollToResults);
      $('navResetBtn').addEventListener('click', () => $('resetModal').classList.remove('is-hidden'));

      // Optional PDF upload inputs
      $('pdfInputInternal').addEventListener('change', (e) => { handlePdfUpload(e.target.files[0]); e.target.value = ''; });
      $('pdfInputExternal').addEventListener('change', (e) => { handlePdfUpload(e.target.files[0]); e.target.value = ''; });

      // Paste Subjects Modal
      $('parsePasteBtn').addEventListener('click', () => {
        const raw = $('pasteTextarea').value.trim();
        const err = $('pasteError');
        if (!raw) { err.textContent = 'Please paste at least one line.'; err.classList.remove('is-hidden'); return; }
        const list = PdfHelper.parseText(raw);
        if (list.length === 0) { err.textContent = 'Could not read subjects. Try: "Data Structures 4".'; err.classList.remove('is-hidden'); return; }
        err.classList.add('is-hidden');
        const addList = state.view === 'external' && state.extStep <= 3
          ? list.map((x) => newSubject({ ...x, type: EXT_STEPS[state.extStep].type }))
          : list.map(newSubject);
        state.subjects.push(...addList);
        $('pasteTextarea').value = '';
        $('pasteModal').classList.add('is-hidden');
        save();
        if (state.view === 'internal') renderInternalPage();
        if (state.view === 'external') renderExternalPage();
        toast(`Added ${addList.length} subject(s).`, 'ok');
      });

      // Reset modal
      $('resetMarksOnlyBtn').addEventListener('click', () => {
        state.subjects.forEach((s) => { s.internal = {}; s.internalDirect = ''; s.semesterMarks = ''; s.externalMarks = ''; s.r22GradePoint = ''; });
        state.cgpa.m1Sems = CalcEngine.SEMESTER_LIST.map((s) => ({ key: s.key, sgpa: '', manual: false }));
        state.cgpa.m2PrevCgpa = '';
        state.cgpa.m2CurrentSgpa = '';
        $('resetModal').classList.add('is-hidden');
        openView(state.view, false);
        save();
        toast('All marks cleared. Subjects kept.');
      });
      $('resetAllBtn').addEventListener('click', () => {
        StorageStore.clearAll();
        state = defaultState();
        extConfirmMsg = '';
        $('resetModal').classList.add('is-hidden');
        historyStack = ['home'];
        openView('home', false);
        toast('All saved academic data on this device has been reset.', 'ok');
      });

      // Internal page add subject & inputs
      $('intAddSubjectForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = $('intSubjName').value.trim();
        if (!name) { $('intAddError').textContent = 'Please enter a subject name.'; $('intAddError').classList.remove('is-hidden'); return; }
        $('intAddError').classList.add('is-hidden');
        state.subjects.push(newSubject({ name, type: $('intSubjType').value }));
        $('intSubjName').value = '';
        $('intSubjName').focus();
        renderInternalPage();
        save();
      });
      $('intExamBody').addEventListener('input', handleInternalInput);
      $('intLabBody').addEventListener('input', handleInternalInput);

      // External page sequential 3-step subject entry & Enter-key navigation
      function addExtWizardSubject() {
        if (state.extStep > 3) return;
        const cfg = EXT_STEPS[state.extStep];
        const nameInput = $('extSubjName');
        const creditsInput = $('extSubjCredits');
        const name = nameInput.value.trim();
        const credits = parseFloat(creditsInput.value);
        const err = $('extAddError');

        if (!name) {
          err.textContent = 'Please enter a subject name.';
          err.classList.remove('is-hidden');
          nameInput.focus();
          return;
        }
        if (!Number.isFinite(credits) || credits <= 0 || credits > 20) {
          err.textContent = 'Enter valid credits (e.g. 3 or 4).';
          err.classList.remove('is-hidden');
          creditsInput.focus();
          return;
        }

        err.classList.add('is-hidden');
        state.subjects.push(newSubject({ name, credits, type: cfg.type }));
        nameInput.value = '';
        creditsInput.value = '';
        renderExternalPage();
        save();
        nameInput.focus();
      }

      $('extAddSubjectForm').addEventListener('submit', (e) => {
        e.preventDefault();
        addExtWizardSubject();
      });

      // Enter in Subject Name -> move cursor directly to Credits field
      $('extSubjName').addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const err = $('extAddError');
        if (!e.target.value.trim()) {
          err.textContent = 'Please enter a subject name.';
          err.classList.remove('is-hidden');
          return;
        }
        err.classList.add('is-hidden');
        const creditsInput = $('extSubjCredits');
        creditsInput.focus();
        creditsInput.select();
      });

      // Enter in Credits -> add subject, clear inputs, and focus new Subject Name field
      $('extSubjCredits').addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        addExtWizardSubject();
      });

      // Edit subjects within the currently active step only
      $('wizSubjectsBody').addEventListener('input', (e) => {
        if (state.extStep > 3) return;
        const tr = e.target.closest('tr');
        if (!tr) return;
        const s = state.subjects.find((x) => x.id === tr.dataset.id && x.type === EXT_STEPS[state.extStep].type);
        if (!s) return;
        if (e.target.dataset.wizField === 'name') s.name = e.target.value;
        if (e.target.dataset.wizField === 'credits') {
          const c = parseFloat(e.target.value);
          s.credits = Number.isFinite(c) && c > 0 ? c : 0;
        }
        save();
      });

      // Smooth Enter-key navigation when editing existing rows in the active step
      $('wizSubjectsBody').addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const tr = e.target.closest('tr');
        if (!tr) return;
        if (e.target.dataset.wizField === 'name') {
          const cred = tr.querySelector('input[data-wiz-field="credits"]');
          if (cred) { cred.focus(); cred.select(); }
        } else if (e.target.dataset.wizField === 'credits') {
          $('extSubjName').focus();
        }
      });

      // Permanently confirm & lock current step (one-way)
      $('wizConfirmBtn').addEventListener('click', () => {
        if (state.extStep > 3) return;
        const cfg = EXT_STEPS[state.extStep];
        const stepSubjects = state.subjects.filter((s) => s.type === cfg.type);
        const invalid = stepSubjects.find((s) => !s.name.trim() || !(Number(s.credits) > 0));
        if (invalid) {
          toast('Ensure every subject in this step has a valid name and credits greater than 0.', 'warn');
          return;
        }
        if (state.extStep === 3 && state.subjects.length === 0) {
          toast('Please add at least one subject before proceeding to marks entry.', 'warn');
          return;
        }

        const count = stepSubjects.length;
        state.extStep += 1;

        if (state.extStep <= 3) {
          extConfirmMsg = `${cfg.confirmLabel} confirmed and locked (${count} subject${count === 1 ? '' : 's'}). Now enter ${EXT_STEPS[state.extStep].badge}.`;
          toast(`${cfg.badge} confirmed and locked! Moving to ${EXT_STEPS[state.extStep].badge}.`, 'ok');
        } else {
          extConfirmMsg = '';
          toast('All 3 subject categories confirmed! Opening Marks Entry table.', 'ok');
        }

        renderExternalPage();
        save();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (state.extStep <= 3) {
          $('extAddError').classList.add('is-hidden');
          $('extSubjName').focus();
        }
      });

      $('extMarksBody').addEventListener('input', (e) => {
        const tr = e.target.closest('tr');
        if (!tr) return;
        const s = state.subjects.find((x) => x.id === tr.dataset.id);
        if (!s || !e.target.dataset.extField) return;
        s[e.target.dataset.extField] = clampInput(e.target, Number(e.target.dataset.max));

        tr.querySelector('[data-role="ext-final"]').textContent = CalcEngine.calculateFinalMarks(s).total.toFixed(2);
        const summary = CalcEngine.computeExternalSummary(state.subjects, state.regulation);
        const orderRank = { combined: 0, lab: 1, theory: 2 };
        const orderedRows = [...summary.rows].sort((a, b) => (orderRank[a.subject.type] ?? 9) - (orderRank[b.subject.type] ?? 9));
        renderExternalResults({ ...summary, rows: orderedRows });
        save();
      });

      $('extResultsBody').addEventListener('input', (e) => {
        const id = e.target.dataset.r22Gp;
        if (!id) return;
        const s = state.subjects.find((x) => x.id === id);
        if (!s) return;
        s.r22GradePoint = clampInput(e.target, 10);
        const sum = CalcEngine.computeExternalSummary(state.subjects, state.regulation);
        $('resSgpaValue').textContent = sum.sgpa !== null ? sum.sgpa.toFixed(2) : '—';
        const row = sum.rows.find((r) => r.subject.id === id);
        if (row) {
          const tr = e.target.closest('tr');
          tr.children[4].innerHTML = `<span class="grade-badge ${row.gradeInfo.css}">${esc(row.gradeInfo.grade)}</span>`;
          tr.children[5].textContent = row.gradeInfo.category;
        }
        save();
      });

      // Semester selection before External Marks Entry (no preselection)
      $('extSemOptionGrid').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-select-sem]');
        if (!btn) return;
        const semKey = btn.dataset.selectSem;
        state.currentSemesterKey = semKey;
        state.cgpa.m1SemKey = semKey;
        renderExternalPage();
        save();
        toast(`Selected semester: ${semKey}`, 'ok');
        if (state.extStep <= 3 && $('extSubjName')) $('extSubjName').focus();
      });

      // Optional jump from External SGPA → CGPA (passes current SGPA automatically)
      $('goToCgpaFromSgpaBtn').addEventListener('click', () => {
        const sum = CalcEngine.computeExternalSummary(state.subjects, state.regulation);
        if (sum.sgpa !== null) {
          const sgpaStr = sum.sgpa.toFixed(2);
          state.cgpa.m2CurrentSgpa = sgpaStr;
          const semMeta = CalcEngine.SEMESTER_LIST.find((s) => s.key === state.currentSemesterKey);
          if (semMeta) {
            const idx = CalcEngine.getCompletedCount(semMeta.year, semMeta.sem) - 1;
            if (state.cgpa.m1Sems[idx]) {
              state.cgpa.m1Sems[idx].sgpa = sgpaStr;
              state.cgpa.m1Sems[idx].manual = false;
            }
          }
          toast(`Current SGPA (${sgpaStr}) carried over to CGPA Calculator.`, 'ok');
        }
        openView('cgpa');
      });

      // Exports
      $('exportPdfBtn').addEventListener('click', exportPdf);
      $('exportExcelBtn').addEventListener('click', exportExcel);
      $('printBtn').addEventListener('click', () => window.print());

      // Independent CGPA controls
      $('m1SemSelect').addEventListener('change', (e) => {
        state.cgpa.m1SemKey = e.target.value || null;
        renderCgpaPage();
        save();
      });
      $('m1SemBody').addEventListener('input', (e) => {
        if (!e.target.matches('input[data-m1-sgpa]')) return;
        const idx = Number(e.target.closest('tr').dataset.m1Idx);
        if (!state.cgpa.m1Sems[idx]) state.cgpa.m1Sems[idx] = { key: CalcEngine.SEMESTER_LIST[idx].key, sgpa: '', manual: true };
        state.cgpa.m1Sems[idx].sgpa = clampInput(e.target, 10);
        state.cgpa.m1Sems[idx].manual = true;
        updateCgpaResult();
        save();
      });

      $('m2PrevCgpa').addEventListener('input', (e) => { state.cgpa.m2PrevCgpa = clampInput(e.target, 10); updateCgpaResult(); save(); });
      $('m2CurrentSgpa').addEventListener('input', (e) => { state.cgpa.m2CurrentSgpa = clampInput(e.target, 10); updateCgpaResult(); save(); });
    }

    function init() {
      isHydrating = true;
      const loaded = StorageStore.loadAll();

      if (loaded.found) {
        const defaults = defaultState();
        const sess = loaded.session && typeof loaded.session === 'object' ? loaded.session : {};
        const cg = loaded.cgpa && typeof loaded.cgpa === 'object' ? loaded.cgpa : {};

        state = {
          view: ['home', 'internal', 'external', 'cgpa'].includes(sess.view) ? sess.view : defaults.view,
          regulation: typeof sess.regulation === 'string' && sess.regulation ? sess.regulation : defaults.regulation,
          currentSemesterKey: typeof sess.currentSemesterKey === 'string' && sess.currentSemesterKey ? sess.currentSemesterKey : null,
          extStep: Math.min(4, Math.max(1, Number(sess.extStep) || 1)),
          subjects: deduplicateSubjects(loaded.subjects),
          cgpa: {
            method: ['method1', 'method2'].includes(cg.method) ? cg.method : null,
            m1SemKey: typeof cg.m1SemKey === 'string' && cg.m1SemKey ? cg.m1SemKey : null,
            m1Sems: Array.isArray(cg.m1Sems) && cg.m1Sems.length > 0
              ? CalcEngine.SEMESTER_LIST.map((sem, idx) => {
                  const found = cg.m1Sems.find((x) => x && x.key === sem.key) || cg.m1Sems[idx];
                  return {
                    key: sem.key,
                    sgpa: found && found.sgpa !== undefined ? found.sgpa : '',
                    manual: Boolean(found && found.manual)
                  };
                })
              : defaults.cgpa.m1Sems,
            m2PrevCgpa: cg.m2PrevCgpa !== undefined ? cg.m2PrevCgpa : '',
            m2CurrentSgpa: cg.m2CurrentSgpa !== undefined ? cg.m2CurrentSgpa : ''
          }
        };
        extConfirmMsg = typeof sess.extConfirmMsg === 'string' ? sess.extConfirmMsg : '';
      }

      bindEvents();
      // Restore the student's last active view (and all saved data) without overwriting storage
      const startView = loaded.found && state.view ? state.view : 'home';
      historyStack = startView === 'home' ? ['home'] : ['home', startView];
      openView(startView, false);
      isHydrating = false;

      // Persist immediately after migrating legacy data so new organized keys are populated
      if (loaded.migrated) {
        StorageStore.saveAll(state);
      }

      // Extra safety flush when closing/reloading tab or browser
      window.addEventListener('beforeunload', () => {
        if (!isHydrating) StorageStore.saveAll(state);
      });
      window.addEventListener('pagehide', () => {
        if (!isHydrating) StorageStore.saveAll(state);
      });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  })();
}
