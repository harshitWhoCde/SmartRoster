import { connectDB, disconnectDB } from '../config/db.js';
import {
  Assignment,
  Brand,
  Conflict,
  Employee,
  Holiday,
  Leave,
  Pod,
  Process,
  Roster,
  RosterAuditLog,
  User,
  WorkingRule,
} from '../models/index.js';
import { hashPassword } from '../services/authService.js';
import { generateMonthlyRoster } from '../services/roster/rosterGenerator.js';
import {
  AVAILABILITY_STATUSES,
  HOLIDAY_SCOPES,
  HOLIDAY_TYPES,
  LEAVE_STATUSES,
  LEAVE_TYPES,
  OPERATING_PATTERNS,
  ROLES,
} from '../utils/constants.js';

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'DemoPass123!';

const EMPLOYEE_SEED_DATA = [
  // Pod Alpha (6)
  { code: 'EMP001', name: 'Rahul Sharma', email: 'rahul.sharma@smartroster.local', pod: 0, skills: ['CS', 'ACC', 'RET'], offs: [0], designation: 'Senior Brand Specialist' },
  { code: 'EMP002', name: 'Aarav Mehta', email: 'aarav.mehta@smartroster.local', pod: 0, skills: ['CS', 'ACC'], offs: [0], designation: 'Pod Lead - Alpha' },
  { code: 'EMP003', name: 'Sneha Nair', email: 'sneha.nair@smartroster.local', pod: 0, skills: ['CS', 'RET'], offs: [0], designation: 'Brand Specialist' },
  { code: 'EMP004', name: 'Vikram Joshi', email: 'vikram.joshi@smartroster.local', pod: 0, skills: ['CS', 'NDR'], offs: [2], designation: 'Operations Executive' },
  { code: 'EMP005', name: 'Kavya Iyer', email: 'kavya.iyer@smartroster.local', pod: 0, skills: ['CS', 'ACC'], offs: [0], designation: 'Customer Specialist' },
  { code: 'EMP006', name: 'Rohan Verma', email: 'rohan.verma@smartroster.local', pod: 0, skills: ['CS', 'RET'], offs: [3], designation: 'Customer Specialist' },

  // Pod Beta (6)
  { code: 'EMP007', name: 'Ananya Gupta', email: 'ananya.gupta@smartroster.local', pod: 1, skills: ['CS', 'ACC', 'RET'], offs: [0], designation: 'Pod Lead - Beta' },
  { code: 'EMP008', name: 'Karan Malhotra', email: 'karan.malhotra@smartroster.local', pod: 1, skills: ['CS', 'NDR'], offs: [0], designation: 'Operations Executive' },
  { code: 'EMP009', name: 'Neha Kapoor', email: 'neha.kapoor@smartroster.local', pod: 1, skills: ['CS'], offs: [0], designation: 'CS Specialist' },
  { code: 'EMP010', name: 'Amit Patel', email: 'amit.patel@smartroster.local', pod: 1, skills: ['ACC'], offs: [0], designation: 'ACC Specialist' },
  { code: 'EMP011', name: 'Priya Singh', email: 'priya.singh@smartroster.local', pod: 1, skills: ['NDR'], offs: [0], designation: 'NDR Specialist' },
  { code: 'EMP012', name: 'Devansh Kulkarni', email: 'devansh.k@smartroster.local', pod: 1, skills: ['CS', 'RET'], offs: [0], designation: 'CS Specialist' },

  // Pod Gamma (6)
  { code: 'EMP013', name: 'Meera Krishnan', email: 'meera.k@smartroster.local', pod: 2, skills: ['CS', 'ACC'], offs: [0], designation: 'Pod Lead - Gamma' },
  { code: 'EMP014', name: 'Siddharth Rao', email: 'siddharth.rao@smartroster.local', pod: 2, skills: ['NDR', 'RET'], offs: [0], designation: 'NDR Executive' },
  { code: 'EMP015', name: 'Pooja Deshmukh', email: 'pooja.d@smartroster.local', pod: 2, skills: ['CS', 'ACC'], offs: [4], designation: 'Cross-Brand Specialist' },
  { code: 'EMP016', name: 'Arjun Menon', email: 'arjun.menon@smartroster.local', pod: 2, skills: ['CS', 'RET'], offs: [1], designation: 'Cross-Brand Backup' },
  { code: 'EMP017', name: 'Divya Bansal', email: 'divya.bansal@smartroster.local', pod: 2, skills: ['ACC', 'RET'], offs: [0], designation: 'Retention Associate' },
  { code: 'EMP018', name: 'Nikhil Sinha', email: 'nikhil.sinha@smartroster.local', pod: 2, skills: ['CS', 'NDR'], offs: [5], designation: 'Support Associate' },

  // Pod Delta (6)
  { code: 'EMP019', name: 'Ishita Chatterjee', email: 'ishita.c@smartroster.local', pod: 3, skills: ['CS', 'RET', 'NDR'], offs: [0], designation: 'Pod Lead - Delta' },
  { code: 'EMP020', name: 'Manish Tiwari', email: 'manish.tiwari@smartroster.local', pod: 3, skills: ['CS', 'ACC'], offs: [0], designation: 'Support Associate' },
  { code: 'EMP021', name: 'Ritu Agarwal', email: 'ritu.agarwal@smartroster.local', pod: 3, skills: ['ACC', 'RET'], offs: [2], designation: 'ACC Associate' },
  { code: 'EMP022', name: 'Varun Khanna', email: 'varun.khanna@smartroster.local', pod: 3, skills: ['NDR'], offs: [0], designation: 'NDR Associate' },
  { code: 'EMP023', name: 'Tanvi Saxena', email: 'tanvi.saxena@smartroster.local', pod: 3, skills: ['CS'], offs: [6], designation: 'Support Associate' },
  { code: 'EMP024', name: 'Aditya Reddy', email: 'aditya.reddy@smartroster.local', pod: 3, skills: ['CS', 'ACC'], offs: [0], designation: 'Support Associate' },

  // Pod Epsilon (6)
  { code: 'EMP025', name: 'Swati Mishra', email: 'swati.mishra@smartroster.local', pod: 4, skills: ['CS', 'ACC', 'NDR'], offs: [0], designation: 'Pod Lead - Epsilon' },
  { code: 'EMP026', name: 'Harshvardhan Roy', email: 'harsh.roy@smartroster.local', pod: 4, skills: ['CS', 'RET'], offs: [0], designation: 'Backup Specialist' },
  { code: 'EMP027', name: 'Simran Kaur', email: 'simran.kaur@smartroster.local', pod: 4, skills: ['ACC', 'NDR'], offs: [3], designation: 'Operations Executive' },
  { code: 'EMP028', name: 'Pranav Gokhale', email: 'pranav.g@smartroster.local', pod: 4, skills: ['CS', 'NDR'], offs: [0], designation: 'Operations Executive' },
  { code: 'EMP029', name: 'Anjali Bose', email: 'anjali.bose@smartroster.local', pod: 4, skills: ['RET', 'CS'], offs: [4], designation: 'Retention Specialist' },
  { code: 'EMP030', name: 'Kunal Sengupta', email: 'kunal.s@smartroster.local', pod: 4, skills: ['CS', 'ACC', 'RET'], offs: [1], designation: 'Float Specialist' },
];

async function runSeed() {
  try {
    await connectDB();
    console.log('Clearing existing collections for deterministic seed...');

    await Promise.all([
      User.deleteMany({}),
      Employee.deleteMany({}),
      Pod.deleteMany({}),
      Brand.deleteMany({}),
      Process.deleteMany({}),
      Assignment.deleteMany({}),
      WorkingRule.deleteMany({}),
      Leave.deleteMany({}),
      Holiday.deleteMany({}),
      Roster.deleteMany({}),
      Conflict.deleteMany({}),
      RosterAuditLog.deleteMany({}),
    ]);

    // 1. Create 5 Pods
    const podDefs = [
      { podName: 'Pod Alpha', podCode: 'POD-A', description: 'Apparel & Footwear Operations' },
      { podName: 'Pod Beta', podCode: 'POD-B', description: 'Personal Care & Beauty Operations' },
      { podName: 'Pod Gamma', podCode: 'POD-C', description: 'Electronics & Wearables Operations' },
      { podName: 'Pod Delta', podCode: 'POD-D', description: 'Eyewear & Lifestyle Operations' },
      { podName: 'Pod Epsilon', podCode: 'POD-E', description: 'Cross-Brand Float & Retention Pool' },
    ];
    const pods = await Pod.insertMany(podDefs);

    // 2. Create 30 Employees
    const joiningDate = new Date(Date.UTC(2025, 0, 10));
    const employeeDocs = await Employee.insertMany(
      EMPLOYEE_SEED_DATA.map((e) => ({
        employeeCode: e.code,
        fullName: e.name,
        email: e.email,
        phone: '+91-9800000000',
        podId: pods[e.pod]._id,
        designation: e.designation,
        skills: e.skills,
        availabilityStatus: AVAILABILITY_STATUSES.AVAILABLE,
        defaultWeeklyOffs: e.offs,
        preferences: {
          preferredWeeklyOffs: e.offs,
          maxConsecutiveWorkingDays: 6,
          preferredShift: '09:00-18:00',
        },
        isActive: true,
        joiningDate,
      }))
    );

    const empByCode = new Map(employeeDocs.map((e) => [e.employeeCode, e]));

    // Link Pod Leads & employeeIds on Pods
    const podLeadCodes = ['EMP002', 'EMP007', 'EMP013', 'EMP019', 'EMP025'];
    for (let i = 0; i < pods.length; i += 1) {
      const podEmployees = employeeDocs.filter(
        (e) => String(e.podId) === String(pods[i]._id)
      );
      await Pod.findByIdAndUpdate(pods[i]._id, {
        podLeadId: empByCode.get(podLeadCodes[i])._id,
        employeeIds: podEmployees.map((e) => e._id),
      });
    }

    // 3. Create Users (Admin, Pod Lead, Employee demo logins)
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    const adminUser = await User.create({
      name: 'Operations Admin',
      email: 'admin@smartroster.local',
      passwordHash,
      role: ROLES.ADMIN,
      isActive: true,
    });

    await User.insertMany([
      {
        name: 'Aarav Mehta (Pod Lead)',
        email: 'podlead.alpha@smartroster.local',
        passwordHash,
        role: ROLES.POD_LEAD,
        employeeId: empByCode.get('EMP002')._id,
        isActive: true,
      },
      {
        name: 'Rahul Sharma',
        email: 'rahul.sharma@smartroster.local',
        passwordHash,
        role: ROLES.EMPLOYEE,
        employeeId: empByCode.get('EMP001')._id,
        isActive: true,
      },
    ]);

    // 4. Create 4 Core Processes
    const processes = await Process.insertMany([
      { processName: 'Customer Support', processCode: 'CS', defaultMinimumStaff: 1, description: 'Inbound ticket & chat support' },
      { processName: 'Abandoned Cart Conversion', processCode: 'ACC', defaultMinimumStaff: 1, description: 'Outbound checkout recovery' },
      { processName: 'Retention', processCode: 'RET', defaultMinimumStaff: 1, description: 'Repeat customer & loyalty outreach' },
      { processName: 'Non-Delivery Report Management', processCode: 'NDR', defaultMinimumStaff: 1, description: 'Courier exception & re-attempt handling' },
    ]);
    const procByCode = new Map(processes.map((p) => [p.processCode, p]));

    // 5. Create 10 Brands (8 single-resource ~80%, 2 multi-resource ~20%)
    const brands = await Brand.insertMany([
      { brandName: 'Nike', brandCode: 'NIKE', description: 'Single-resource multi-process flagship brand' },
      { brandName: 'Puma', brandCode: 'PUMA', description: 'Single-resource sportswear brand' },
      { brandName: 'Zara', brandCode: 'ZARA', description: 'Single-resource apparel brand' },
      { brandName: 'Boat', brandCode: 'BOAT', description: 'Single-resource audio & wearables brand' },
      { brandName: 'Nykaa', brandCode: 'NYKAA', description: 'Single-resource beauty brand' },
      { brandName: 'Lenskart', brandCode: 'LENSKART', description: 'Single-resource eyewear brand' },
      { brandName: 'Sugar', brandCode: 'SUGAR', description: 'Single-resource cosmetics brand' },
      { brandName: 'Noise', brandCode: 'NOISE', description: 'Single-resource smartwatch brand (Mon peak staffing gap demo)' },
      { brandName: 'Mamaearth', brandCode: 'MAMAEARTH', description: 'Multi-resource distinct-process brand' },
      { brandName: 'Adidas', brandCode: 'ADIDAS', description: 'Multi-resource shared-CS & NDR brand' },
    ]);
    const brandByCode = new Map(brands.map((b) => [b.brandCode, b]));

    const assignStart = new Date(Date.UTC(2025, 0, 1));
    const now = new Date();
    const targetMonth = now.getUTCMonth() + 1;
    const targetYear = now.getUTCFullYear();
    const ruleStart = new Date(Date.UTC(targetYear, targetMonth - 1, 1));

    // 6. Assignments covering Cases 1, 2, 3, 4, 5
    const assignmentInputs = [
      // CASE 1: Nike (Single employee Rahul handling CS, ACC, RET)
      { emp: 'EMP001', brand: 'NIKE', proc: 'CS', pct: 50, prio: 1, primary: true },
      { emp: 'EMP001', brand: 'NIKE', proc: 'ACC', pct: 25, prio: 1, primary: true },
      { emp: 'EMP001', brand: 'NIKE', proc: 'RET', pct: 25, prio: 1, primary: true },

      // Remaining 7 single-resource brands (80% total)
      { emp: 'EMP003', brand: 'PUMA', proc: 'CS', pct: 100, prio: 1, primary: true },
      { emp: 'EMP004', brand: 'ZARA', proc: 'CS', pct: 100, prio: 1, primary: true },
      { emp: 'EMP005', brand: 'BOAT', proc: 'CS', pct: 100, prio: 1, primary: true },
      { emp: 'EMP006', brand: 'NYKAA', proc: 'CS', pct: 100, prio: 1, primary: true },
      { emp: 'EMP020', brand: 'LENSKART', proc: 'CS', pct: 100, prio: 1, primary: true },
      { emp: 'EMP021', brand: 'SUGAR', proc: 'ACC', pct: 100, prio: 1, primary: true },
      // CASE 5: Noise CS has 1 primary (EMP008) while Mondays require 2 -> insufficient staffing gap
      { emp: 'EMP008', brand: 'NOISE', proc: 'CS', pct: 100, prio: 1, primary: true },

      // CASE 2: Mamaearth (3 distinct specialists: Rahul/Neha -> CS, Amit -> ACC, Priya -> NDR)
      { emp: 'EMP009', brand: 'MAMAEARTH', proc: 'CS', pct: 100, prio: 1, primary: true },
      { emp: 'EMP010', brand: 'MAMAEARTH', proc: 'ACC', pct: 100, prio: 1, primary: true },
      { emp: 'EMP011', brand: 'MAMAEARTH', proc: 'NDR', pct: 100, prio: 1, primary: true },

      // CASE 3: Adidas (2 employees sharing CS + 1 on NDR)
      { emp: 'EMP012', brand: 'ADIDAS', proc: 'CS', pct: 100, prio: 1, primary: true },
      { emp: 'EMP013', brand: 'ADIDAS', proc: 'CS', pct: 100, prio: 2, primary: false },
      { emp: 'EMP014', brand: 'ADIDAS', proc: 'NDR', pct: 100, prio: 1, primary: true },

      // CASE 4: Cross-brand employees (EMP015 works Puma ACC + Boat ACC with compatible non-overlapping shifts)
      { emp: 'EMP015', brand: 'PUMA', proc: 'ACC', pct: 50, prio: 1, primary: true },
      { emp: 'EMP015', brand: 'BOAT', proc: 'ACC', pct: 50, prio: 2, primary: false },
      { emp: 'EMP016', brand: 'ZARA', proc: 'RET', pct: 50, prio: 1, primary: true },
      { emp: 'EMP016', brand: 'NYKAA', proc: 'RET', pct: 50, prio: 2, primary: false },
      // Backups for shared processes
      { emp: 'EMP026', brand: 'ADIDAS', proc: 'CS', pct: 50, prio: 3, primary: false },
      { emp: 'EMP030', brand: 'PUMA', proc: 'CS', pct: 50, prio: 2, primary: false },
    ];

    await Assignment.insertMany(
      assignmentInputs.map((a) => ({
        employeeId: empByCode.get(a.emp)._id,
        brandId: brandByCode.get(a.brand)._id,
        processId: procByCode.get(a.proc)._id,
        allocationPercentage: a.pct,
        priority: a.prio,
        isPrimary: a.primary,
        startDate: assignStart,
        endDate: null,
        isActive: true,
      }))
    );

    // 7. Working Rules (all 4 operating patterns + weekday staffing variance)
    await WorkingRule.insertMany([
      // Nike operates 7 days a week across Rahul's 3 partitioned daily process blocks
      {
        brandId: brandByCode.get('NIKE')._id,
        processId: procByCode.get('CS')._id,
        operatingPattern: OPERATING_PATTERNS.EVERY_DAY,
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        includeSundays: true,
        includePublicHolidays: true,
        minimumStaffRequired: 1,
        shiftStartTime: '09:00',
        shiftEndTime: '13:00',
        effectiveFrom: ruleStart,
      },
      {
        brandId: brandByCode.get('NIKE')._id,
        processId: procByCode.get('ACC')._id,
        operatingPattern: OPERATING_PATTERNS.EVERY_DAY,
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        includeSundays: true,
        includePublicHolidays: true,
        minimumStaffRequired: 1,
        shiftStartTime: '13:00',
        shiftEndTime: '16:00',
        effectiveFrom: ruleStart,
      },
      {
        brandId: brandByCode.get('NIKE')._id,
        processId: procByCode.get('RET')._id,
        operatingPattern: OPERATING_PATTERNS.EVERY_DAY,
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        includeSundays: true,
        includePublicHolidays: true,
        minimumStaffRequired: 1,
        shiftStartTime: '16:00',
        shiftEndTime: '18:00',
        effectiveFrom: ruleStart,
      },
      // Adidas CS: Mon-Sat, Sun & Public Holidays off, 2 staff Mon-Fri & 1 on Saturday
      {
        brandId: brandByCode.get('ADIDAS')._id,
        processId: procByCode.get('CS')._id,
        operatingPattern: OPERATING_PATTERNS.CUSTOM,
        workingDays: [1, 2, 3, 4, 5, 6],
        includeSundays: false,
        includePublicHolidays: false,
        minimumStaffRequired: 2,
        requiredStaffByDay: { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 1 },
        shiftStartTime: '09:00',
        shiftEndTime: '18:00',
        effectiveFrom: ruleStart,
      },
      {
        brandId: brandByCode.get('ADIDAS')._id,
        processId: procByCode.get('NDR')._id,
        operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
        workingDays: [1, 2, 3, 4, 5],
        includeSundays: false,
        includePublicHolidays: false,
        minimumStaffRequired: 1,
        shiftStartTime: '10:00',
        shiftEndTime: '19:00',
        effectiveFrom: ruleStart,
      },
      // Mamaearth: CS & ACC Mon-Sat except holidays, NDR weekdays except holidays
      {
        brandId: brandByCode.get('MAMAEARTH')._id,
        processId: procByCode.get('CS')._id,
        operatingPattern: OPERATING_PATTERNS.EVERY_DAY_EXCEPT_PUBLIC_HOLIDAYS,
        workingDays: [1, 2, 3, 4, 5, 6],
        includeSundays: false,
        includePublicHolidays: false,
        minimumStaffRequired: 1,
        shiftStartTime: '09:00',
        shiftEndTime: '18:00',
        effectiveFrom: ruleStart,
      },
      {
        brandId: brandByCode.get('MAMAEARTH')._id,
        processId: procByCode.get('ACC')._id,
        operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
        workingDays: [1, 2, 3, 4, 5],
        includeSundays: false,
        includePublicHolidays: false,
        minimumStaffRequired: 1,
        shiftStartTime: '09:00',
        shiftEndTime: '18:00',
        effectiveFrom: ruleStart,
      },
      {
        brandId: brandByCode.get('MAMAEARTH')._id,
        processId: procByCode.get('NDR')._id,
        operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
        workingDays: [1, 2, 3, 4, 5],
        includeSundays: false,
        includePublicHolidays: false,
        minimumStaffRequired: 1,
        shiftStartTime: '09:00',
        shiftEndTime: '18:00',
        effectiveFrom: ruleStart,
      },
      // Cross-brand non-overlapping shifts for Puma/Boat/Zara/Nykaa/Noise
      {
        brandId: brandByCode.get('PUMA')._id,
        processId: procByCode.get('CS')._id,
        operatingPattern: OPERATING_PATTERNS.EVERY_DAY_EXCEPT_PUBLIC_HOLIDAYS,
        workingDays: [1, 2, 3, 4, 5, 6],
        includeSundays: false,
        includePublicHolidays: false,
        minimumStaffRequired: 1,
        shiftStartTime: '09:00',
        shiftEndTime: '18:00',
        effectiveFrom: ruleStart,
      },
      {
        brandId: brandByCode.get('PUMA')._id,
        processId: procByCode.get('ACC')._id,
        operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
        workingDays: [1, 2, 3, 4, 5],
        includeSundays: false,
        includePublicHolidays: false,
        minimumStaffRequired: 1,
        shiftStartTime: '09:00',
        shiftEndTime: '13:00',
        effectiveFrom: ruleStart,
      },
      {
        brandId: brandByCode.get('BOAT')._id,
        processId: procByCode.get('ACC')._id,
        operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
        workingDays: [1, 2, 3, 4, 5],
        includeSundays: false,
        includePublicHolidays: false,
        minimumStaffRequired: 1,
        shiftStartTime: '14:00',
        shiftEndTime: '18:00',
        effectiveFrom: ruleStart,
      },
      {
        brandId: brandByCode.get('BOAT')._id,
        processId: procByCode.get('CS')._id,
        operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
        workingDays: [1, 2, 3, 4, 5],
        includeSundays: false,
        includePublicHolidays: false,
        minimumStaffRequired: 1,
        shiftStartTime: '09:00',
        shiftEndTime: '18:00',
        effectiveFrom: ruleStart,
      },
      {
        brandId: brandByCode.get('ZARA')._id,
        processId: procByCode.get('CS')._id,
        operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
        workingDays: [1, 2, 3, 4, 5],
        includeSundays: false,
        includePublicHolidays: false,
        minimumStaffRequired: 1,
        shiftStartTime: '09:00',
        shiftEndTime: '18:00',
        effectiveFrom: ruleStart,
      },
      {
        brandId: brandByCode.get('NYKAA')._id,
        processId: procByCode.get('CS')._id,
        operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
        workingDays: [1, 2, 3, 4, 5],
        includeSundays: false,
        includePublicHolidays: false,
        minimumStaffRequired: 1,
        shiftStartTime: '09:00',
        shiftEndTime: '18:00',
        effectiveFrom: ruleStart,
      },
      {
        brandId: brandByCode.get('LENSKART')._id,
        processId: procByCode.get('CS')._id,
        operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
        workingDays: [1, 2, 3, 4, 5],
        includeSundays: false,
        includePublicHolidays: false,
        minimumStaffRequired: 1,
        shiftStartTime: '09:00',
        shiftEndTime: '18:00',
        effectiveFrom: ruleStart,
      },
      {
        brandId: brandByCode.get('SUGAR')._id,
        processId: procByCode.get('ACC')._id,
        operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
        workingDays: [1, 2, 3, 4, 5],
        includeSundays: false,
        includePublicHolidays: false,
        minimumStaffRequired: 1,
        shiftStartTime: '09:00',
        shiftEndTime: '18:00',
        effectiveFrom: ruleStart,
      },
      // Noise requires 2 staff on Monday (day 1) while only 1 employee is assigned -> Insufficient Staffing Case 5
      {
        brandId: brandByCode.get('NOISE')._id,
        processId: procByCode.get('CS')._id,
        operatingPattern: OPERATING_PATTERNS.CUSTOM,
        workingDays: [1, 2, 3, 4, 5],
        includeSundays: false,
        includePublicHolidays: false,
        minimumStaffRequired: 1,
        requiredStaffByDay: { 1: 2 },
        shiftStartTime: '09:00',
        shiftEndTime: '18:00',
        effectiveFrom: ruleStart,
      },
    ]);

    // 8. Public Holidays in current target month
    await Holiday.insertMany([
      {
        holidayName: 'Mid-Month Operations Holiday',
        date: new Date(Date.UTC(targetYear, targetMonth - 1, 12)),
        holidayType: HOLIDAY_TYPES.COMPANY,
        description: 'Company-wide wellness day (7-day brands still operate)',
        applicableTo: { scope: HOLIDAY_SCOPES.ALL, brandIds: [], podIds: [] },
      },
      {
        holidayName: 'Monthly Regional Holiday',
        date: new Date(Date.UTC(targetYear, targetMonth - 1, 25)),
        holidayType: HOLIDAY_TYPES.NATIONAL,
        description: 'National holiday observed by non-holiday brands',
        applicableTo: { scope: HOLIDAY_SCOPES.ALL, brandIds: [], podIds: [] },
      },
    ]);

    // 9. Approved & Pending Leaves
    await Leave.insertMany([
      // Approved leave for Rahul on day 15 -> triggers Case 1 (Nike single-employee gap + backup suggestion)
      {
        employeeId: empByCode.get('EMP001')._id,
        leaveType: LEAVE_TYPES.PLANNED_LEAVE,
        startDate: new Date(Date.UTC(targetYear, targetMonth - 1, 15)),
        endDate: new Date(Date.UTC(targetYear, targetMonth - 1, 15)),
        reason: 'Planned personal leave',
        status: LEAVE_STATUSES.APPROVED,
        approvedBy: adminUser._id,
        reviewedAt: new Date(),
      },
      // Approved leave for Neha (Mamaearth CS) on day 18 -> triggers Case 2 (CS gap, ACC/NDR unaffected)
      {
        employeeId: empByCode.get('EMP009')._id,
        leaveType: LEAVE_TYPES.SICK_LEAVE,
        startDate: new Date(Date.UTC(targetYear, targetMonth - 1, 18)),
        endDate: new Date(Date.UTC(targetYear, targetMonth - 1, 18)),
        reason: 'Medical appointment',
        status: LEAVE_STATUSES.APPROVED,
        approvedBy: adminUser._id,
        reviewedAt: new Date(),
      },
      // Approved Comp-Off for Devansh (Adidas CS) on day 10 -> Case 3 shared coverage handles it
      {
        employeeId: empByCode.get('EMP012')._id,
        leaveType: LEAVE_TYPES.COMP_OFF,
        startDate: new Date(Date.UTC(targetYear, targetMonth - 1, 10)),
        endDate: new Date(Date.UTC(targetYear, targetMonth - 1, 10)),
        reason: 'Comp-off for weekend coverage',
        status: LEAVE_STATUSES.APPROVED,
        approvedBy: adminUser._id,
        reviewedAt: new Date(),
      },
      // Pending leave requests (must NOT block roster generation)
      {
        employeeId: empByCode.get('EMP003')._id,
        leaveType: LEAVE_TYPES.PLANNED_LEAVE,
        startDate: new Date(Date.UTC(targetYear, targetMonth - 1, 22)),
        endDate: new Date(Date.UTC(targetYear, targetMonth - 1, 22)),
        reason: 'Pending family function (should not block draft)',
        status: LEAVE_STATUSES.PENDING,
      },
    ]);

    // 10. Generate initial draft roster for the current month
    const genResult = await generateMonthlyRoster({
      month: targetMonth,
      year: targetYear,
      regenerate: true,
      preserveManualEdits: false,
      generatedBy: adminUser._id,
    });

    console.log(
      `Seed completed: 30 employees, 5 pods, 4 processes, 10 brands, and ${targetMonth}/${targetYear} draft roster (${genResult.summary.coveragePercentage}% coverage, ${genResult.conflictsCount} conflicts).`
    );
  } catch (error) {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

runSeed();
