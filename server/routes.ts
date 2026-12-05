import type { Express, Response } from 'express';
import { db, runInTransaction } from './db.ts';
import {
  type AuthedRequest,
  type UserRole,
  createRateLimiter,
  hashPassword,
  logAudit,
  optionalAuth,
  requireAuth,
  requireRole,
  signToken,
  verifyPassword,
} from './auth.ts';
import {
  analyzeHistoricalDataWithAI,
  analyzeRiskWithAI,
  askEmergencyFirstAidGemini,
  classifyIncidentWithAI,
  estimateResourceDemandWithAI,
  generateRecommendationsWithAI,
  summarizeReportsWithAI,
} from './ai.ts';
import { computeHypotheticalSimulation, computeRuleBasedRisk } from './simulation.ts';
import { createProjectZipBuffer } from './zip.ts';

const VALID_CATEGORIES = ['Flood', 'Cyclone', 'Earthquake', 'Landslide', 'Fire', 'Storm', 'Other'];
const VALID_ROLES: UserRole[] = [
  'super_admin',
  'disaster_authority',
  'volunteer',
  'general_user',
  'relief_organization',
];

function createNotification(
  userId: number | null,
  targetRole: string | null,
  title: string,
  message: string,
  category: string,
  severity: 'info' | 'warning' | 'critical' | 'success' = 'info'
) {
  db.prepare(
    `INSERT INTO notifications (user_id, target_role, title, message, category, severity)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(userId, targetRole, title, message, category, severity);
}

function validateImageData(imageData: unknown): string | null {
  if (!imageData || typeof imageData !== 'string') return null;
  const trimmed = imageData.trim();
  if (!trimmed) return null;
  if (trimmed.length > 2_800_000) {
    throw new Error('Image attachment exceeds 2MB size limit.');
  }
  if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    throw new Error('Invalid image format. Only PNG, JPEG, or WEBP attachments are allowed.');
  }
  return trimmed;
}

function computeShelterStatus(occupancy: number, total: number, requestedStatus?: string): string {
  if (requestedStatus === 'Closed' || requestedStatus === 'Standby') return requestedStatus;
  if (occupancy >= total) return 'Full';
  if (occupancy / total >= 0.85) return 'Near Capacity';
  return 'Open';
}

export function registerApiRoutes(app: Express): void {
  const authLimiter = createRateLimiter('auth', 25, 60_000);
  const aiLimiter = createRateLimiter('ai', 15, 60_000);
  const publicAiLimiter = createRateLimiter('public_ai', 12, 60_000);
  const zipLimiter = createRateLimiter('zip_download', 10, 60_000);
  const reviewLimiter = createRateLimiter('hospital_review', 15, 60_000);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'ResQGrid API', timestamp: new Date().toISOString() });
  });

  app.get('/api/project/download-zip', zipLimiter, (req, res) => {
    try {
      const zipBuffer = createProjectZipBuffer(process.cwd());
      logAudit(null, 'PROJECT_ZIP_DOWNLOADED', 'project', null, { bytes: zipBuffer.length }, req.ip);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="resqgrid-full-project.zip"');
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.send(zipBuffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'প্রজেক্ট জিপ ফাইল তৈরি করা যায়নি।',
      });
    }
  });

  // ==========================================
  // PUBLIC OVERVIEW (NON-PII)
  // ==========================================
  app.get('/api/public/overview', (_req, res) => {
    const disasters = db
      .prepare(
        `SELECT id, title, category, severity, status, description, affected_population, center_lat, center_lng, started_at, is_demo
         FROM disasters ORDER BY id DESC`
      )
      .all();

    const areas = db
      .prepare(
        `SELECT id, disaster_id, area_name, region_code, risk_level, estimated_affected, lat, lng, radius_km
         FROM disaster_areas ORDER BY id DESC`
      )
      .all();

    // Public view shows Verified / Assigned / In Progress / Resolved incidents without reporter PII
    const publicIncidents = db
      .prepare(
        `SELECT id, title, description, category, location_name, lat, lng, incident_time, assistance_needed, status, priority, disaster_id, is_demo, created_at
         FROM incidents
         WHERE status IN ('Verified', 'Assigned', 'In Progress', 'Resolved')
         ORDER BY id DESC LIMIT 40`
      )
      .all();

    const shelters = db
      .prepare(
        `SELECT id, name, location_name, lat, lng, total_capacity, current_occupancy, food_available, water_available, medical_support, status, is_demo
         FROM shelters ORDER BY id DESC`
      )
      .all();

    // Resource distribution hubs (only verified organizations, no personal contact details)
    const resourceHubs = db
      .prepare(
        `SELECT i.id, r.name as resource_name, r.category, r.unit, i.quantity_available, i.warehouse_location, i.lat, i.lng, o.name as organization_name
         FROM inventory i
         JOIN resources r ON r.id = i.resource_id
         JOIN organizations o ON o.id = i.organization_id
         WHERE o.verification_status = 'verified' AND i.quantity_available > 0`
      )
      .all();

    // Aggregated/anonymized regional volunteer coverage zones (never exact home coordinates or PII)
    const volunteerZones = db
      .prepare(
        `SELECT region_zone, COUNT(*) as active_count,
                ROUND(AVG(approx_lat), 2) as zone_lat,
                ROUND(AVG(approx_lng), 2) as zone_lng
         FROM volunteers
         WHERE availability_status = 'Available' AND approx_lat IS NOT NULL AND approx_lng IS NOT NULL
         GROUP BY region_zone`
      )
      .all();

    const riskAssessments = db
      .prepare(
        `SELECT id, region_name, lat, lng, disaster_category, risk_score, risk_category, factors_json, recommendations_json, created_at
         FROM risk_assessments ORDER BY id DESC LIMIT 12`
      )
      .all()
      .map((r: Record<string, unknown>) => ({
        ...r,
        factors: JSON.parse(String(r.factors_json || '{}')),
        recommendations: JSON.parse(String(r.recommendations_json || '[]')),
      }));

    const campaigns = db
      .prepare(
        `SELECT dc.id, dc.title, dc.target_amount, dc.raised_amount, dc.category, dc.status, dc.description, o.name as organization_name
         FROM donation_campaigns dc
         JOIN organizations o ON o.id = dc.organization_id
         WHERE dc.status = 'Active' AND o.verification_status = 'verified'
         ORDER BY dc.id DESC`
      )
      .all();

    const counts = {
      activeDisasters: (db.prepare("SELECT COUNT(*) as c FROM disasters WHERE status IN ('Active', 'Monitoring')").get() as { c: number }).c,
      verifiedIncidents: (db.prepare("SELECT COUNT(*) as c FROM incidents WHERE status IN ('Verified', 'Assigned', 'In Progress')").get() as { c: number }).c,
      openShelters: (db.prepare("SELECT COUNT(*) as c FROM shelters WHERE status IN ('Open', 'Near Capacity')").get() as { c: number }).c,
      availableBeds: (db.prepare("SELECT COALESCE(SUM(total_capacity - current_occupancy), 0) as c FROM shelters WHERE status IN ('Open', 'Near Capacity')").get() as { c: number }).c,
      availableVolunteers: (db.prepare("SELECT COUNT(*) as c FROM volunteers WHERE availability_status = 'Available'").get() as { c: number }).c,
      verifiedOrganizations: (db.prepare("SELECT COUNT(*) as c FROM organizations WHERE verification_status = 'verified'").get() as { c: number }).c,
      totalResourceUnits: (db.prepare("SELECT COALESCE(SUM(quantity_available), 0) as c FROM inventory").get() as { c: number }).c,
    };

    res.json({
      counts,
      disasters,
      areas,
      incidents: publicIncidents,
      shelters,
      resourceHubs,
      volunteerZones,
      riskAssessments,
      campaigns,
    });
  });

  // Public contact message submission
  app.post('/api/contact', authLimiter, (req, res) => {
    const { name, email, subject, message } = req.body || {};
    if (!name || !email || !message || typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ error: 'Please provide a valid name, email address, and message.' });
      return;
    }
    createNotification(
      null,
      'super_admin',
      `Contact Inquiry: ${String(subject || 'General').slice(0, 80)}`,
      `From ${String(name).slice(0, 80)} (${String(email).slice(0, 120)}): ${String(message).slice(0, 400)}`,
      'contact',
      'info'
    );
    logAudit(null, 'CONTACT_SUBMISSION', 'contact', null, { email: String(email).slice(0, 120) }, req.ip);
    res.status(201).json({ ok: true, message: 'Message delivered to emergency platform coordinators.' });
  });

  // ==========================================
  // HOSPITAL RATINGS & REVIEWS
  // ==========================================
  app.get('/api/hospitals/reviews', (req, res) => {
    const rawHospitalId = typeof req.query.hospitalId === 'string' ? req.query.hospitalId.trim().slice(0, 120) : '';

    const summaries = db
      .prepare(
        `SELECT hospital_id,
                MAX(hospital_name) as hospital_name,
                COUNT(*) as review_count,
                ROUND(AVG(overall_rating), 2) as avg_overall,
                ROUND(AVG(treatment_quality_rating), 2) as avg_treatment_quality,
                ROUND(AVG(emergency_speed_rating), 2) as avg_emergency_speed,
                ROUND(AVG(doctor_care_rating), 2) as avg_doctor_care,
                ROUND(AVG(cleanliness_rating), 2) as avg_cleanliness
         FROM hospital_reviews
         GROUP BY hospital_id
         ORDER BY avg_overall DESC, avg_treatment_quality DESC, review_count DESC`
      )
      .all();

    const reviews = rawHospitalId
      ? db
          .prepare(
            `SELECT id, hospital_id, hospital_name, reviewer_name, overall_rating,
                    treatment_quality_rating, emergency_speed_rating, doctor_care_rating, cleanliness_rating,
                    service_tag, comment, is_seed, created_at
             FROM hospital_reviews
             WHERE hospital_id = ?
             ORDER BY id DESC LIMIT 100`
          )
          .all(rawHospitalId)
      : db
          .prepare(
            `SELECT id, hospital_id, hospital_name, reviewer_name, overall_rating,
                    treatment_quality_rating, emergency_speed_rating, doctor_care_rating, cleanliness_rating,
                    service_tag, comment, is_seed, created_at
             FROM hospital_reviews
             ORDER BY id DESC LIMIT 150`
          )
          .all();

    res.json({ summaries, reviews });
  });

  app.post('/api/hospitals/reviews', reviewLimiter, optionalAuth, (req: AuthedRequest, res) => {
    const {
      hospitalId,
      hospitalName,
      reviewerName,
      overallRating,
      treatmentQualityRating,
      emergencySpeedRating,
      doctorCareRating,
      cleanlinessRating,
      serviceTag,
      comment,
    } = req.body || {};

    if (typeof hospitalId !== 'string' || hospitalId.trim().length < 2 || hospitalId.trim().length > 120) {
      res.status(400).json({ error: 'সঠিক হাসপাতাল আইডি নির্বাচন করুন।' });
      return;
    }
    if (typeof hospitalName !== 'string' || hospitalName.trim().length < 2 || hospitalName.trim().length > 200) {
      res.status(400).json({ error: 'হাসপাতালের নাম সঠিক নয়।' });
      return;
    }

    const effectiveName = (typeof reviewerName === 'string' && reviewerName.trim()) || req.user?.full_name || '';
    if (effectiveName.length < 2 || effectiveName.length > 80) {
      res.status(400).json({ error: 'আপনার নাম কমপক্ষে ২ থেকে ৮০ অক্ষরের মধ্যে লিখুন।' });
      return;
    }

    const toStar = (val: unknown) => {
      const n = Number(val);
      return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
    };

    const overall = toStar(overallRating);
    const treatment = toStar(treatmentQualityRating ?? overallRating);
    const emergency = toStar(emergencySpeedRating ?? overallRating);
    const doctor = toStar(doctorCareRating ?? overallRating);
    const clean = toStar(cleanlinessRating ?? overallRating);

    if (!overall || !treatment || !emergency || !doctor || !clean) {
      res.status(400).json({ error: 'সবগুলো রেটিং ১ থেকে ৫ তারকার মধ্যে পূর্ণসংখ্যা হতে হবে।' });
      return;
    }

    if (typeof comment !== 'string' || comment.trim().length < 5 || comment.trim().length > 600) {
      res.status(400).json({ error: 'আপনার অভিজ্ঞতা ও মন্তব্য কমপক্ষে ৫ থেকে ৬০০ অক্ষরের মধ্যে লিখুন।' });
      return;
    }

    const cleanTag =
      typeof serviceTag === 'string' && serviceTag.trim().length > 0 ? serviceTag.trim().slice(0, 80) : null;

    const ins = db
      .prepare(
        `INSERT INTO hospital_reviews (
           hospital_id, hospital_name, reviewer_name, user_id,
           overall_rating, treatment_quality_rating, emergency_speed_rating, doctor_care_rating, cleanliness_rating,
           service_tag, comment, is_seed
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
      )
      .run(
        hospitalId.trim(),
        hospitalName.trim(),
        effectiveName.slice(0, 80),
        req.user?.id ?? null,
        overall,
        treatment,
        emergency,
        doctor,
        clean,
        cleanTag,
        comment.trim()
      );

    const created = db
      .prepare(
        `SELECT id, hospital_id, hospital_name, reviewer_name, overall_rating,
                treatment_quality_rating, emergency_speed_rating, doctor_care_rating, cleanliness_rating,
                service_tag, comment, is_seed, created_at
         FROM hospital_reviews WHERE id = ?`
      )
      .get(Number(ins.lastInsertRowid));

    const summary = db
      .prepare(
        `SELECT hospital_id,
                MAX(hospital_name) as hospital_name,
                COUNT(*) as review_count,
                ROUND(AVG(overall_rating), 2) as avg_overall,
                ROUND(AVG(treatment_quality_rating), 2) as avg_treatment_quality,
                ROUND(AVG(emergency_speed_rating), 2) as avg_emergency_speed,
                ROUND(AVG(doctor_care_rating), 2) as avg_doctor_care,
                ROUND(AVG(cleanliness_rating), 2) as avg_cleanliness
         FROM hospital_reviews
         WHERE hospital_id = ?
         GROUP BY hospital_id`
      )
      .get(hospitalId.trim());

    logAudit(req.user?.id ?? null, 'HOSPITAL_REVIEW_SUBMITTED', 'hospital_review', Number(ins.lastInsertRowid), {
      hospitalId: hospitalId.trim(),
      overall,
      treatment,
    }, req.ip);

    res.status(201).json({ review: created, summary });
  });

  // ==========================================
  // MODULE 1: AUTHENTICATION & USER MANAGEMENT
  // ==========================================
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    const adminCount = (
      db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'super_admin'").get() as { c: number }
    ).c;
    const passcodeConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    res.json({
      adminClaimed: adminCount > 0,
      passcodeConfigured,
    });
  });

  app.post('/api/auth/claim-admin', authLimiter, (req, res) => {
    const { fullName, email, password, adminPasscode } = req.body || {};
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (envPasscode) {
      if (!adminPasscode || adminPasscode !== envPasscode) {
        res.status(403).json({ error: 'Invalid server ADMIN_PASSCODE.' });
        return;
      }
    }

    const existingAdmin = db
      .prepare("SELECT id FROM users WHERE role = 'super_admin' LIMIT 1")
      .get() as { id: number } | undefined;

    if (existingAdmin && !envPasscode) {
      res.status(409).json({ error: 'Super Admin has already been claimed. Please sign in.' });
      return;
    }

    if (!fullName || !email || !password || String(password).length < 8) {
      res.status(400).json({ error: 'Provide full name, valid email, and a password of at least 8 characters.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existingEmail = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(normalizedEmail) as { id: number } | undefined;

    if (existingEmail) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const hash = hashPassword(String(password));
    const result = db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, role, is_verified, is_active)
         VALUES (?, ?, ?, 'super_admin', 1, 1)`
      )
      .run(String(fullName).trim(), normalizedEmail, hash);

    const userId = Number(result.lastInsertRowid);
    const user = db
      .prepare('SELECT id, full_name, email, role, is_verified, is_active, phone, region FROM users WHERE id = ?')
      .get(userId);
    const token = signToken(userId, 'super_admin');
    logAudit(userId, 'ADMIN_CLAIMED', 'user', userId, { email: normalizedEmail }, req.ip);
    res.status(201).json({ token, user });
  });

  app.post('/api/auth/register', authLimiter, (req, res) => {
    const {
      fullName,
      email,
      password,
      role,
      phone,
      region,
      skills,
      organizationName,
      registrationNumber,
      orgType,
    } = req.body || {};

    if (!fullName || !email || !password || String(password).length < 8) {
      res.status(400).json({ error: 'Full name, email, and a password (min 8 chars) are required.' });
      return;
    }

    const requestedRole: UserRole = VALID_ROLES.includes(role) && role !== 'super_admin'
      ? role
      : 'general_user';

    if (requestedRole === 'relief_organization' && (!organizationName || !registrationNumber)) {
      res.status(400).json({ error: 'Organization name and registration number are required for Relief Organizations.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email is already registered.' });
      return;
    }

    const isVerified = requestedRole === 'general_user' || requestedRole === 'volunteer' ? 1 : 0;
    const hash = hashPassword(String(password));

    try {
      const created = runInTransaction(() => {
        const userRes = db
          .prepare(
            `INSERT INTO users (full_name, email, password_hash, role, phone, region, is_verified, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
          )
          .run(
            String(fullName).trim(),
            normalizedEmail,
            hash,
            requestedRole,
            phone ? String(phone).trim() : null,
            region ? String(region).trim() : null,
            isVerified
          );
        const userId = Number(userRes.lastInsertRowid);

        if (requestedRole === 'volunteer') {
          const parsedSkills = Array.isArray(skills)
            ? skills.map((s) => String(s).trim()).filter(Boolean)
            : String(skills || 'First Aid, Logistics')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);

          db.prepare(
            `INSERT INTO volunteers (user_id, skills_json, availability_status, approx_lat, approx_lng, region_zone)
             VALUES (?, ?, 'Available', 23.75, 90.4, ?)`
          ).run(userId, JSON.stringify(parsedSkills), region ? String(region).trim() : 'Central Zone');
        }

        if (requestedRole === 'relief_organization') {
          db.prepare(
            `INSERT INTO organizations (user_id, name, registration_number, org_type, contact_email, verification_status, description)
             VALUES (?, ?, ?, ?, ?, 'pending', ?)`
          ).run(
            userId,
            String(organizationName).trim(),
            String(registrationNumber).trim(),
            ['ngo', 'medical', 'logistics', 'municipal', 'international'].includes(orgType) ? orgType : 'ngo',
            normalizedEmail,
            `Registered by ${String(fullName).trim()}`
          );
        }

        if (requestedRole === 'disaster_authority' || requestedRole === 'relief_organization') {
          createNotification(
            null,
            'super_admin',
            'New Account Verification Request',
            `${String(fullName).trim()} registered as ${requestedRole.replace('_', ' ')} and requires verification.`,
            'verification',
            'warning'
          );
        }

        return userId;
      });

      const user = db
        .prepare('SELECT id, full_name, email, role, is_verified, is_active, phone, region FROM users WHERE id = ?')
        .get(created);
      const token = signToken(created, requestedRole);
      logAudit(created, 'USER_REGISTERED', 'user', created, { role: requestedRole }, req.ip);
      res.status(201).json({ token, user });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/auth/login', authLimiter, (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const row = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(normalizedEmail) as
      | (Record<string, unknown> & { id: number; password_hash: string; role: UserRole; is_active: number })
      | undefined;

    if (!row || !row.is_active || !verifyPassword(String(password), row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signToken(row.id, row.role);
    const user = {
      id: row.id,
      full_name: row.full_name,
      email: row.email,
      role: row.role,
      is_verified: row.is_verified,
      is_active: row.is_active,
      phone: row.phone,
      region: row.region,
    };
    logAudit(row.id, 'USER_LOGIN', 'user', row.id, { role: row.role }, req.ip);
    res.json({ token, user });
  });

  app.post('/api/auth/logout', optionalAuth, (req: AuthedRequest, res) => {
    if (req.user) {
      logAudit(req.user.id, 'USER_LOGOUT', 'user', req.user.id, {}, req.ip);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  app.put('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
    const { fullName, phone, region } = req.body || {};
    if (!fullName || String(fullName).trim().length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    db.prepare(
      `UPDATE users SET full_name = ?, phone = ?, region = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(String(fullName).trim(), phone ? String(phone).trim() : null, region ? String(region).trim() : null, req.user!.id);

    const updated = db
      .prepare('SELECT id, full_name, email, role, is_verified, is_active, phone, region FROM users WHERE id = ?')
      .get(req.user!.id);
    logAudit(req.user!.id, 'PROFILE_UPDATED', 'user', req.user!.id, {}, req.ip);
    res.json({ user: updated });
  });

  app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 8) {
      res.status(400).json({ error: 'Current password and new password (min 8 chars) are required.' });
      return;
    }
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as { password_hash: string };
    if (!verifyPassword(String(currentPassword), row.password_hash)) {
      res.status(403).json({ error: 'Current password is incorrect.' });
      return;
    }
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
      hashPassword(String(newPassword)),
      req.user!.id
    );
    logAudit(req.user!.id, 'PASSWORD_CHANGED', 'user', req.user!.id, {}, req.ip);
    res.json({ ok: true });
  });

  // ==========================================
  // SUPER ADMIN MODULE
  // ==========================================
  app.get('/api/admin/overview', requireAuth, requireRole('super_admin'), (_req, res) => {
    const users = db
      .prepare('SELECT id, full_name, email, role, phone, region, is_verified, is_active, created_at FROM users ORDER BY id DESC')
      .all();
    const organizations = db
      .prepare('SELECT * FROM organizations ORDER BY id DESC')
      .all();
    const auditLogs = db
      .prepare(
        `SELECT a.*, u.full_name as actor_name, u.email as actor_email
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.user_id
         ORDER BY a.id DESC LIMIT 80`
      )
      .all();

    const stats = {
      totalUsers: users.length,
      activeDisasters: (db.prepare("SELECT COUNT(*) as c FROM disasters WHERE status IN ('Active', 'Monitoring')").get() as { c: number }).c,
      verifiedIncidents: (db.prepare("SELECT COUNT(*) as c FROM incidents WHERE status IN ('Verified', 'Assigned', 'In Progress')").get() as { c: number }).c,
      availableShelters: (db.prepare("SELECT COUNT(*) as c FROM shelters WHERE status IN ('Open', 'Near Capacity')").get() as { c: number }).c,
      registeredVolunteers: (db.prepare('SELECT COUNT(*) as c FROM volunteers').get() as { c: number }).c,
      activeOrganizations: (db.prepare("SELECT COUNT(*) as c FROM organizations WHERE verification_status = 'verified'").get() as { c: number }).c,
      totalInventoryUnits: (db.prepare('SELECT COALESCE(SUM(quantity_available), 0) as c FROM inventory').get() as { c: number }).c,
    };

    res.json({ stats, users, organizations, auditLogs });
  });

  app.patch('/api/admin/users/:id/verify', requireAuth, requireRole('super_admin'), (req: AuthedRequest, res) => {
    const targetId = Number(req.params.id);
    const { isVerified, isActive } = req.body || {};
    const target = db.prepare('SELECT id, role, full_name FROM users WHERE id = ?').get(targetId) as
      | { id: number; role: string; full_name: string }
      | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    db.prepare(
      `UPDATE users
       SET is_verified = COALESCE(?, is_verified),
           is_active = COALESCE(?, is_active),
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      typeof isVerified === 'boolean' ? (isVerified ? 1 : 0) : null,
      typeof isActive === 'boolean' ? (isActive ? 1 : 0) : null,
      targetId
    );

    if (typeof isVerified === 'boolean') {
      createNotification(
        targetId,
        null,
        isVerified ? 'Account Verified' : 'Account Verification Updated',
        isVerified
          ? 'Your authority credentials have been verified by the Super Admin.'
          : 'Your account verification status was set to pending.',
        'verification',
        isVerified ? 'success' : 'warning'
      );
    }

    logAudit(req.user!.id, 'ADMIN_USER_UPDATE', 'user', targetId, { isVerified, isActive }, req.ip);
    res.json({ ok: true });
  });

  app.patch('/api/admin/organizations/:id/verify', requireAuth, requireRole('super_admin'), (req: AuthedRequest, res) => {
    const orgId = Number(req.params.id);
    const { status } = req.body || {};
    if (!['verified', 'rejected', 'pending'].includes(status)) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }
    const org = db.prepare('SELECT id, user_id, name FROM organizations WHERE id = ?').get(orgId) as
      | { id: number; user_id: number | null; name: string }
      | undefined;
    if (!org) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }

    runInTransaction(() => {
      db.prepare(
        `UPDATE organizations SET verification_status = ?, verified_by = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(status, req.user!.id, orgId);

      if (org.user_id) {
        db.prepare(`UPDATE users SET is_verified = ?, updated_at = datetime('now') WHERE id = ?`).run(
          status === 'verified' ? 1 : 0,
          org.user_id
        );
        createNotification(
          org.user_id,
          null,
          `Organization ${status === 'verified' ? 'Verified' : 'Status Updated'}`,
          `${org.name} verification status is now: ${status}.`,
          'verification',
          status === 'verified' ? 'success' : 'warning'
        );
      }
    });

    logAudit(req.user!.id, 'ORG_VERIFICATION', 'organization', orgId, { status }, req.ip);
    res.json({ ok: true });
  });

  // ==========================================
  // MODULE 2: DISASTER MANAGEMENT
  // ==========================================
  app.get('/api/disasters', (_req, res) => {
    const disasters = db.prepare('SELECT * FROM disasters ORDER BY id DESC').all();
    const areas = db.prepare('SELECT * FROM disaster_areas ORDER BY id DESC').all();
    res.json({ disasters, areas });
  });

  app.post(
    '/api/disasters',
    requireAuth,
    requireRole('super_admin', 'disaster_authority'),
    (req: AuthedRequest, res) => {
      if (req.user!.role === 'disaster_authority' && !req.user!.is_verified) {
        res.status(403).json({ error: 'Authority account requires Super Admin verification before creating disasters.' });
        return;
      }
      const { title, category, severity, status, description, affectedPopulation, centerLat, centerLng, startedAt, areaName, regionCode } =
        req.body || {};

      if (!title || !VALID_CATEGORIES.includes(category) || !description) {
        res.status(400).json({ error: 'Title, valid disaster category, and description are required.' });
        return;
      }

      const lat = Number(centerLat) || 23.75;
      const lng = Number(centerLng) || 90.4;
      const pop = Math.max(0, Number(affectedPopulation) || 0);
      const sev = ['Low', 'Moderate', 'High', 'Critical'].includes(severity) ? severity : 'Moderate';
      const st = ['Monitoring', 'Active', 'Contained', 'Resolved'].includes(status) ? status : 'Active';

      const disasterId = runInTransaction(() => {
        const resInsert = db
          .prepare(
            `INSERT INTO disasters (title, category, severity, status, description, affected_population, center_lat, center_lng, started_at, created_by, is_demo)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
          )
          .run(
            String(title).trim(),
            category,
            sev,
            st,
            String(description).trim(),
            pop,
            lat,
            lng,
            startedAt ? String(startedAt) : new Date().toISOString().slice(0, 19).replace('T', ' '),
            req.user!.id
          );
        const newId = Number(resInsert.lastInsertRowid);

        if (areaName) {
          db.prepare(
            `INSERT INTO disaster_areas (disaster_id, area_name, region_code, risk_level, estimated_affected, lat, lng, radius_km)
             VALUES (?, ?, ?, ?, ?, ?, ?, 6.0)`
          ).run(newId, String(areaName).trim(), String(regionCode || 'REG-01').trim(), sev, pop, lat, lng);
        }

        createNotification(
          null,
          'all',
          `Disaster Alert: ${String(title).trim()}`,
          `${category} (${sev} severity) logged in operational monitoring.`,
          'disaster',
          sev === 'Critical' || sev === 'High' ? 'critical' : 'warning'
        );

        return newId;
      });

      logAudit(req.user!.id, 'DISASTER_CREATED', 'disaster', disasterId, { title, category, sev }, req.ip);
      res.status(201).json({ id: disasterId });
    }
  );

  app.patch(
    '/api/disasters/:id',
    requireAuth,
    requireRole('super_admin', 'disaster_authority'),
    (req: AuthedRequest, res) => {
      const id = Number(req.params.id);
      const { status, severity, affectedPopulation, description } = req.body || {};
      const existing = db.prepare('SELECT id FROM disasters WHERE id = ?').get(id);
      if (!existing) {
        res.status(404).json({ error: 'Disaster record not found.' });
        return;
      }
      db.prepare(
        `UPDATE disasters
         SET status = COALESCE(?, status),
             severity = COALESCE(?, severity),
             affected_population = COALESCE(?, affected_population),
             description = COALESCE(?, description),
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        ['Monitoring', 'Active', 'Contained', 'Resolved'].includes(status) ? status : null,
        ['Low', 'Moderate', 'High', 'Critical'].includes(severity) ? severity : null,
        typeof affectedPopulation === 'number' ? Math.max(0, affectedPopulation) : null,
        description ? String(description).trim() : null,
        id
      );
      logAudit(req.user!.id, 'DISASTER_UPDATED', 'disaster', id, { status, severity }, req.ip);
      res.json({ ok: true });
    }
  );

  // ==========================================
  // MODULE 3: INCIDENT REPORTING
  // ==========================================
  app.get('/api/incidents', requireAuth, (req: AuthedRequest, res) => {
    const role = req.user!.role;
    if (role === 'super_admin' || role === 'disaster_authority' || role === 'relief_organization') {
      const rows = db
        .prepare(
          `SELECT i.*, u.full_name as reporter_name
           FROM incidents i
           LEFT JOIN users u ON u.id = i.reported_by
           ORDER BY i.id DESC`
        )
        .all();
      res.json({ incidents: rows });
      return;
    }

    if (role === 'volunteer') {
      const rows = db
        .prepare(
          `SELECT id, title, description, category, location_name, lat, lng, incident_time, assistance_needed, status, priority, disaster_id, is_demo, created_at
           FROM incidents
           WHERE status IN ('Verified', 'Assigned', 'In Progress', 'Resolved') OR reported_by = ?
           ORDER BY id DESC`
        )
        .all(req.user!.id);
      res.json({ incidents: rows });
      return;
    }

    // General user sees their own reports + verified public incidents (without reporter PII)
    const rows = db
      .prepare(
        `SELECT id, title, description, category, location_name, lat, lng, image_data, incident_time, assistance_needed, status, priority, disaster_id, reported_by, is_demo, created_at
         FROM incidents
         WHERE reported_by = ? OR status IN ('Verified', 'Assigned', 'In Progress', 'Resolved')
         ORDER BY id DESC`
      )
      .all(req.user!.id);
    res.json({ incidents: rows });
  });

  app.post('/api/incidents', requireAuth, (req: AuthedRequest, res) => {
    const {
      title,
      description,
      category,
      locationName,
      lat,
      lng,
      imageData,
      incidentTime,
      assistanceNeeded,
      priority,
      disasterId,
    } = req.body || {};

    if (!title || !description || !VALID_CATEGORIES.includes(category) || !locationName) {
      res.status(400).json({ error: 'Title, description, category, and location name are required.' });
      return;
    }

    let safeImage: string | null = null;
    try {
      safeImage = validateImageData(imageData);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
      return;
    }

    const parsedLat = Number(lat);
    const parsedLng = Number(lng);
    if (Number.isNaN(parsedLat) || Number.isNaN(parsedLng)) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }

    // Check potential nearby duplicate incidents (within ~0.04 deg and same category)
    const potentialDuplicates = db
      .prepare(
        `SELECT id, title, location_name, status
         FROM incidents
         WHERE category = ? AND status NOT IN ('Resolved', 'Rejected')
           AND ABS(lat - ?) < 0.04 AND ABS(lng - ?) < 0.04
         LIMIT 3`
      )
      .all(category, parsedLat, parsedLng);

    const prio = ['Low', 'Medium', 'High', 'Critical'].includes(priority) ? priority : 'Medium';

    const newId = runInTransaction(() => {
      const insertRes = db
        .prepare(
          `INSERT INTO incidents (title, description, category, location_name, lat, lng, image_data, incident_time, assistance_needed, status, priority, reported_by, disaster_id, is_demo)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, 0)`
        )
        .run(
          String(title).trim(),
          String(description).trim(),
          category,
          String(locationName).trim(),
          parsedLat,
          parsedLng,
          safeImage,
          incidentTime ? String(incidentTime) : new Date().toISOString().slice(0, 19).replace('T', ' '),
          assistanceNeeded ? String(assistanceNeeded).trim() : null,
          prio,
          req.user!.id,
          disasterId ? Number(disasterId) : null
        );
      const incId = Number(insertRes.lastInsertRowid);

      db.prepare(
        `INSERT INTO incident_updates (incident_id, updated_by, previous_status, new_status, notes)
         VALUES (?, ?, 'New', 'Pending', 'Incident submitted by user')`
      ).run(incId, req.user!.id);

      createNotification(
        null,
        'disaster_authority',
        `New Incident Report: ${String(title).trim()}`,
        `${category} reported at ${String(locationName).trim()} (${prio} priority).`,
        'incident',
        prio === 'Critical' || prio === 'High' ? 'warning' : 'info'
      );

      return incId;
    });

    logAudit(req.user!.id, 'INCIDENT_SUBMITTED', 'incident', newId, { category, locationName }, req.ip);
    res.status(201).json({ id: newId, potentialDuplicates });
  });

  app.patch(
    '/api/incidents/:id/status',
    requireAuth,
    requireRole('super_admin', 'disaster_authority'),
    (req: AuthedRequest, res) => {
      if (req.user!.role === 'disaster_authority' && !req.user!.is_verified) {
        res.status(403).json({ error: 'Account pending Super Admin verification.' });
        return;
      }
      const id = Number(req.params.id);
      const { status, priority, notes } = req.body || {};
      const validStatuses = ['Pending', 'Under Review', 'Verified', 'Assigned', 'In Progress', 'Resolved', 'Rejected'];
      if (!validStatuses.includes(status)) {
        res.status(400).json({ error: 'Invalid incident status.' });
        return;
      }

      const existing = db.prepare('SELECT id, status, reported_by, title FROM incidents WHERE id = ?').get(id) as
        | { id: number; status: string; reported_by: number | null; title: string }
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Incident not found.' });
        return;
      }

      runInTransaction(() => {
        db.prepare(
          `UPDATE incidents
           SET status = ?,
               priority = COALESCE(?, priority),
               verified_by = CASE WHEN ? IN ('Verified', 'Assigned', 'In Progress') THEN ? ELSE verified_by END,
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          status,
          ['Low', 'Medium', 'High', 'Critical'].includes(priority) ? priority : null,
          status,
          req.user!.id,
          id
        );

        db.prepare(
          `INSERT INTO incident_updates (incident_id, updated_by, previous_status, new_status, notes)
           VALUES (?, ?, ?, ?, ?)`
        ).run(id, req.user!.id, existing.status, status, notes ? String(notes).trim() : null);

        if (existing.reported_by) {
          createNotification(
            existing.reported_by,
            null,
            `Report Status: ${status}`,
            `Your incident "${existing.title}" moved from ${existing.status} to ${status}.`,
            'incident',
            status === 'Verified' || status === 'Resolved' ? 'success' : 'info'
          );
        }
      });

      logAudit(req.user!.id, 'INCIDENT_STATUS_CHANGED', 'incident', id, { from: existing.status, to: status }, req.ip);
      res.json({ ok: true });
    }
  );

  // ==========================================
  // MODULE 9: SHELTER MANAGEMENT
  // ==========================================
  app.get('/api/shelters', (_req, res) => {
    const shelters = db.prepare('SELECT * FROM shelters ORDER BY id DESC').all();
    res.json({ shelters });
  });

  app.post(
    '/api/shelters',
    requireAuth,
    requireRole('super_admin', 'disaster_authority'),
    (req: AuthedRequest, res) => {
      if (req.user!.role === 'disaster_authority' && !req.user!.is_verified) {
        res.status(403).json({ error: 'Authority account requires Super Admin verification.' });
        return;
      }
      const { name, locationName, lat, lng, totalCapacity, currentOccupancy, foodAvailable, waterAvailable, medicalSupport } =
        req.body || {};
      const cap = Number(totalCapacity);
      const occ = Math.max(0, Number(currentOccupancy) || 0);
      if (!name || !locationName || Number.isNaN(cap) || cap <= 0 || occ > cap) {
        res.status(400).json({ error: 'Valid shelter name, location, and capacity (>= occupancy) are required.' });
        return;
      }

      const status = computeShelterStatus(occ, cap);
      const id = runInTransaction(() => {
        const ins = db
          .prepare(
            `INSERT INTO shelters (name, location_name, lat, lng, total_capacity, current_occupancy, food_available, water_available, medical_support, status, managed_by, is_demo)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
          )
          .run(
            String(name).trim(),
            String(locationName).trim(),
            Number(lat) || 23.75,
            Number(lng) || 90.4,
            cap,
            occ,
            foodAvailable ? 1 : 0,
            waterAvailable ? 1 : 0,
            medicalSupport ? 1 : 0,
            status,
            req.user!.id
          );
        const sId = Number(ins.lastInsertRowid);
        db.prepare(
          `INSERT INTO shelter_occupancy (shelter_id, recorded_by, occupancy_count, notes) VALUES (?, ?, ?, 'Initial shelter setup')`
        ).run(sId, req.user!.id, occ);
        return sId;
      });

      logAudit(req.user!.id, 'SHELTER_CREATED', 'shelter', id, { name, totalCapacity: cap }, req.ip);
      res.status(201).json({ id });
    }
  );

  app.patch(
    '/api/shelters/:id',
    requireAuth,
    requireRole('super_admin', 'disaster_authority'),
    (req: AuthedRequest, res) => {
      const id = Number(req.params.id);
      const existing = db.prepare('SELECT * FROM shelters WHERE id = ?').get(id) as
        | { id: number; total_capacity: number; current_occupancy: number; name: string }
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Shelter not found.' });
        return;
      }

      const { totalCapacity, currentOccupancy, foodAvailable, waterAvailable, medicalSupport, status, notes } = req.body || {};
      const nextCap = typeof totalCapacity === 'number' && totalCapacity > 0 ? totalCapacity : existing.total_capacity;
      const nextOcc =
        typeof currentOccupancy === 'number' && currentOccupancy >= 0
          ? currentOccupancy
          : existing.current_occupancy;

      if (nextOcc > nextCap) {
        res.status(400).json({ error: 'Occupancy cannot exceed total shelter capacity.' });
        return;
      }

      const computedStatus = computeShelterStatus(nextOcc, nextCap, status);

      runInTransaction(() => {
        db.prepare(
          `UPDATE shelters
           SET total_capacity = ?,
               current_occupancy = ?,
               food_available = COALESCE(?, food_available),
               water_available = COALESCE(?, water_available),
               medical_support = COALESCE(?, medical_support),
               status = ?,
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          nextCap,
          nextOcc,
          typeof foodAvailable === 'boolean' ? (foodAvailable ? 1 : 0) : null,
          typeof waterAvailable === 'boolean' ? (waterAvailable ? 1 : 0) : null,
          typeof medicalSupport === 'boolean' ? (medicalSupport ? 1 : 0) : null,
          computedStatus,
          id
        );

        db.prepare(
          `INSERT INTO shelter_occupancy (shelter_id, recorded_by, occupancy_count, notes) VALUES (?, ?, ?, ?)`
        ).run(id, req.user!.id, nextOcc, notes ? String(notes).trim() : `Status updated to ${computedStatus}`);

        if (computedStatus === 'Full' || computedStatus === 'Near Capacity') {
          createNotification(
            null,
            'disaster_authority',
            `Shelter ${computedStatus}: ${existing.name}`,
            `Occupancy is ${nextOcc}/${nextCap} (${Math.round((nextOcc / nextCap) * 100)}%).`,
            'shelter',
            computedStatus === 'Full' ? 'critical' : 'warning'
          );
        }
      });

      logAudit(req.user!.id, 'SHELTER_UPDATED', 'shelter', id, { nextOcc, nextCap, computedStatus }, req.ip);
      res.json({ ok: true, status: computedStatus });
    }
  );

  // ==========================================
  // MODULE 10: VOLUNTEER COORDINATION
  // ==========================================
  app.get(
    '/api/volunteers',
    requireAuth,
    requireRole('super_admin', 'disaster_authority', 'volunteer'),
    (req: AuthedRequest, res) => {
      if (req.user!.role === 'volunteer') {
        const profile = db
          .prepare(
            `SELECT v.*, u.full_name, u.region
             FROM volunteers v JOIN users u ON u.id = v.user_id
             WHERE v.user_id = ?`
          )
          .get(req.user!.id) as Record<string, unknown> | undefined;
        const tasks = profile
          ? db
              .prepare('SELECT * FROM volunteer_tasks WHERE volunteer_id = ? ORDER BY id DESC')
              .all(Number(profile.id))
          : [];
        res.json({
          profile: profile ? { ...profile, skills: JSON.parse(String(profile.skills_json || '[]')) } : null,
          tasks,
        });
        return;
      }

      // Authority & Admin can view volunteers for task assignment (without leaking personal phone publicly)
      const volunteers = db
        .prepare(
          `SELECT v.id, v.user_id, u.full_name, u.region, v.skills_json, v.availability_status, v.region_zone, v.completed_tasks_count
           FROM volunteers v
           JOIN users u ON u.id = v.user_id
           ORDER BY v.id DESC`
        )
        .all()
        .map((v: Record<string, unknown>) => ({
          ...v,
          skills: JSON.parse(String(v.skills_json || '[]')),
        }));

      const tasks = db
        .prepare(
          `SELECT vt.*, u.full_name as volunteer_name
           FROM volunteer_tasks vt
           JOIN volunteers v ON v.id = vt.volunteer_id
           JOIN users u ON u.id = v.user_id
           ORDER BY vt.id DESC`
        )
        .all();

      res.json({ volunteers, tasks });
    }
  );

  app.put('/api/volunteers/me', requireAuth, requireRole('volunteer'), (req: AuthedRequest, res) => {
    const { skills, availabilityStatus, regionZone } = req.body || {};
    const validAvail = ['Available', 'Deployed', 'Unavailable'];
    if (availabilityStatus && !validAvail.includes(availabilityStatus)) {
      res.status(400).json({ error: 'Invalid availability status.' });
      return;
    }

    const skillsArray = Array.isArray(skills)
      ? skills.map((s) => String(s).trim()).filter(Boolean)
      : undefined;

    db.prepare(
      `UPDATE volunteers
       SET skills_json = COALESCE(?, skills_json),
           availability_status = COALESCE(?, availability_status),
           region_zone = COALESCE(?, region_zone),
           updated_at = datetime('now')
       WHERE user_id = ?`
    ).run(
      skillsArray ? JSON.stringify(skillsArray) : null,
      availabilityStatus || null,
      regionZone ? String(regionZone).trim() : null,
      req.user!.id
    );

    logAudit(req.user!.id, 'VOLUNTEER_PROFILE_UPDATED', 'volunteer', req.user!.id, { availabilityStatus }, req.ip);
    res.json({ ok: true });
  });

  app.post(
    '/api/volunteers/tasks',
    requireAuth,
    requireRole('super_admin', 'disaster_authority'),
    (req: AuthedRequest, res) => {
      if (req.user!.role === 'disaster_authority' && !req.user!.is_verified) {
        res.status(403).json({ error: 'Authority verification required to assign volunteer tasks.' });
        return;
      }
      const { volunteerId, incidentId, disasterId, title, description, locationName } = req.body || {};
      if (!volunteerId || !title || !description || !locationName) {
        res.status(400).json({ error: 'Volunteer, title, description, and location are required.' });
        return;
      }
      const vol = db.prepare('SELECT id, user_id FROM volunteers WHERE id = ?').get(Number(volunteerId)) as
        | { id: number; user_id: number }
        | undefined;
      if (!vol) {
        res.status(404).json({ error: 'Volunteer record not found.' });
        return;
      }

      const taskId = runInTransaction(() => {
        const ins = db
          .prepare(
            `INSERT INTO volunteer_tasks (volunteer_id, incident_id, disaster_id, assigned_by, title, description, location_name, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'Assigned')`
          )
          .run(
            vol.id,
            incidentId ? Number(incidentId) : null,
            disasterId ? Number(disasterId) : null,
            req.user!.id,
            String(title).trim(),
            String(description).trim(),
            String(locationName).trim()
          );

        createNotification(
          vol.user_id,
          null,
          'New Task Assignment',
          `Assigned: ${String(title).trim()} at ${String(locationName).trim()}.`,
          'volunteer',
          'info'
        );
        return Number(ins.lastInsertRowid);
      });

      logAudit(req.user!.id, 'VOLUNTEER_TASK_ASSIGNED', 'volunteer_task', taskId, { volunteerId }, req.ip);
      res.status(201).json({ id: taskId });
    }
  );

  app.patch('/api/volunteers/tasks/:id', requireAuth, (req: AuthedRequest, res) => {
    const taskId = Number(req.params.id);
    const { status, progressPercent, notes } = req.body || {};
    const task = db
      .prepare(
        `SELECT vt.*, v.user_id as vol_user_id
         FROM volunteer_tasks vt
         JOIN volunteers v ON v.id = vt.volunteer_id
         WHERE vt.id = ?`
      )
      .get(taskId) as (Record<string, unknown> & { id: number; volunteer_id: number; vol_user_id: number; status: string }) | undefined;

    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const isAuthority = req.user!.role === 'super_admin' || req.user!.role === 'disaster_authority';
    const isOwnerVolunteer = req.user!.role === 'volunteer' && task.vol_user_id === req.user!.id;

    if (!isAuthority && !isOwnerVolunteer) {
      res.status(403).json({ error: 'Not authorized to update this task.' });
      return;
    }

    const validStatuses = ['Assigned', 'Accepted', 'Declined', 'In Progress', 'Completed', 'Verified'];
    if (status && !validStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid task status.' });
      return;
    }
    if (status === 'Verified' && !isAuthority) {
      res.status(403).json({ error: 'Only Disaster Authorities can verify task completion.' });
      return;
    }

    const prog =
      typeof progressPercent === 'number'
        ? Math.max(0, Math.min(100, Math.round(progressPercent)))
        : status === 'Completed' || status === 'Verified'
          ? 100
          : null;

    runInTransaction(() => {
      db.prepare(
        `UPDATE volunteer_tasks
         SET status = COALESCE(?, status),
             progress_percent = COALESCE(?, progress_percent),
             notes = COALESCE(?, notes),
             completed_at = CASE WHEN ? IN ('Completed', 'Verified') THEN datetime('now') ELSE completed_at END,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(status || null, prog, notes ? String(notes).trim() : null, status || '', taskId);

      if (status === 'Accepted' || status === 'In Progress') {
        db.prepare(`UPDATE volunteers SET availability_status = 'Deployed' WHERE id = ?`).run(task.volunteer_id);
      } else if (status === 'Completed' || status === 'Verified') {
        db.prepare(
          `UPDATE volunteers
           SET availability_status = 'Available',
               completed_tasks_count = (SELECT COUNT(*) FROM volunteer_tasks WHERE volunteer_id = ? AND status IN ('Completed', 'Verified'))
           WHERE id = ?`
        ).run(task.volunteer_id, task.volunteer_id);
      }

      createNotification(
        null,
        'disaster_authority',
        `Volunteer Task Update: ${status || 'Progress'}`,
        `Task #${taskId} updated by ${req.user!.full_name}.`,
        'volunteer',
        'info'
      );
    });

    logAudit(req.user!.id, 'VOLUNTEER_TASK_UPDATED', 'volunteer_task', taskId, { status, prog }, req.ip);
    res.json({ ok: true });
  });

  // ==========================================
  // MODULE 8: SMART RESOURCE MANAGEMENT
  // ==========================================
  app.get('/api/resources/overview', requireAuth, (req: AuthedRequest, res) => {
    const resources = db.prepare('SELECT * FROM resources ORDER BY category, name').all();
    const inventory = db
      .prepare(
        `SELECT i.*, r.name as resource_name, r.category, r.unit, r.min_threshold, o.name as organization_name, o.user_id as org_user_id
         FROM inventory i
         JOIN resources r ON r.id = i.resource_id
         JOIN organizations o ON o.id = i.organization_id
         ORDER BY i.id DESC`
      )
      .all();

    const requests = db
      .prepare(
        `SELECT rr.*, r.name as resource_name, r.category, r.unit, u.full_name as requester_name, s.name as shelter_name, d.title as disaster_title
         FROM resource_requests rr
         JOIN resources r ON r.id = rr.resource_id
         LEFT JOIN users u ON u.id = rr.requester_id
         LEFT JOIN shelters s ON s.id = rr.shelter_id
         LEFT JOIN disasters d ON d.id = rr.disaster_id
         ORDER BY rr.id DESC`
      )
      .all();

    const allocations = db
      .prepare(
        `SELECT ra.*, r.name as resource_name, r.unit, o.name as source_organization, u.full_name as allocated_by_name
         FROM resource_allocations ra
         JOIN resource_requests rr ON rr.id = ra.request_id
         JOIN resources r ON r.id = rr.resource_id
         JOIN inventory i ON i.id = ra.inventory_id
         JOIN organizations o ON o.id = i.organization_id
         LEFT JOIN users u ON u.id = ra.allocated_by
         ORDER BY ra.id DESC`
      )
      .all();

    let myOrganization = null;
    let campaigns: unknown[] = [];
    if (req.user!.role === 'relief_organization') {
      myOrganization = db.prepare('SELECT * FROM organizations WHERE user_id = ?').get(req.user!.id) || null;
      if (myOrganization) {
        campaigns = db
          .prepare('SELECT * FROM donation_campaigns WHERE organization_id = ? ORDER BY id DESC')
          .all((myOrganization as { id: number }).id);
      }
    } else {
      campaigns = db
        .prepare(
          `SELECT dc.*, o.name as organization_name
           FROM donation_campaigns dc
           JOIN organizations o ON o.id = dc.organization_id
           ORDER BY dc.id DESC`
        )
        .all();
    }

    res.json({ resources, inventory, requests, allocations, myOrganization, campaigns });
  });

  app.post(
    '/api/resources/inventory',
    requireAuth,
    requireRole('relief_organization', 'super_admin'),
    (req: AuthedRequest, res) => {
      const { resourceId, newResourceName, newResourceCategory, newResourceUnit, quantityAvailable, warehouseLocation, lat, lng } =
        req.body || {};

      let org = db.prepare('SELECT id, verification_status, name FROM organizations WHERE user_id = ?').get(req.user!.id) as
        | { id: number; verification_status: string; name: string }
        | undefined;

      if (req.user!.role === 'relief_organization') {
        if (!org) {
          res.status(404).json({ error: 'Relief organization profile not found.' });
          return;
        }
        if (org.verification_status !== 'verified') {
          res.status(403).json({ error: 'Your organization awaits Super Admin verification before modifying inventory.' });
          return;
        }
      } else {
        org = db.prepare("SELECT id, verification_status, name FROM organizations WHERE verification_status = 'verified' LIMIT 1").get() as
          | { id: number; verification_status: string; name: string }
          | undefined;
        if (!org) {
          res.status(400).json({ error: 'No verified organization available for inventory assignment.' });
          return;
        }
      }

      const qty = Number(quantityAvailable);
      if (Number.isNaN(qty) || qty < 0 || !warehouseLocation) {
        res.status(400).json({ error: 'Valid non-negative quantity and warehouse location are required.' });
        return;
      }

      const invId = runInTransaction(() => {
        let resolvedResourceId = resourceId ? Number(resourceId) : 0;
        if (!resolvedResourceId && newResourceName && newResourceCategory && newResourceUnit) {
          const existingRes = db
            .prepare('SELECT id FROM resources WHERE name = ?')
            .get(String(newResourceName).trim()) as { id: number } | undefined;
          if (existingRes) {
            resolvedResourceId = existingRes.id;
          } else {
            const rIns = db
              .prepare(
                `INSERT INTO resources (name, category, unit, min_threshold, description)
                 VALUES (?, ?, ?, 100, 'Registered by relief organization')`
              )
              .run(String(newResourceName).trim(), newResourceCategory, String(newResourceUnit).trim());
            resolvedResourceId = Number(rIns.lastInsertRowid);
          }
        }

        if (!resolvedResourceId) {
          throw new Error('Select an existing resource or provide details for a new resource item.');
        }

        const existingInv = db
          .prepare('SELECT id, quantity_available FROM inventory WHERE resource_id = ? AND organization_id = ?')
          .get(resolvedResourceId, org!.id) as { id: number; quantity_available: number } | undefined;

        if (existingInv) {
          db.prepare(
            `UPDATE inventory SET quantity_available = ?, warehouse_location = ?, updated_at = datetime('now') WHERE id = ?`
          ).run(qty, String(warehouseLocation).trim(), existingInv.id);
          return existingInv.id;
        } else {
          const ins = db
            .prepare(
              `INSERT INTO inventory (resource_id, organization_id, quantity_available, warehouse_location, lat, lng)
               VALUES (?, ?, ?, ?, ?, ?)`
            )
            .run(
              resolvedResourceId,
              org!.id,
              qty,
              String(warehouseLocation).trim(),
              Number(lat) || 23.75,
              Number(lng) || 90.4
            );
          return Number(ins.lastInsertRowid);
        }
      });

      logAudit(req.user!.id, 'INVENTORY_UPSERTED', 'inventory', invId, { qty }, req.ip);
      res.status(201).json({ id: invId });
    }
  );

  app.post('/api/resources/requests', requireAuth, (req: AuthedRequest, res) => {
    const { resourceId, disasterId, shelterId, quantityRequested, urgency, notes } = req.body || {};
    const qty = Number(quantityRequested);
    if (!resourceId || Number.isNaN(qty) || qty <= 0) {
      res.status(400).json({ error: 'Resource and positive quantity are required.' });
      return;
    }

    const urg = ['Standard', 'Elevated', 'Urgent', 'Critical'].includes(urgency) ? urgency : 'Elevated';
    const ins = db
      .prepare(
        `INSERT INTO resource_requests (requester_id, disaster_id, shelter_id, resource_id, quantity_requested, urgency, status, notes)
         VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?)`
      )
      .run(
        req.user!.id,
        disasterId ? Number(disasterId) : null,
        shelterId ? Number(shelterId) : null,
        Number(resourceId),
        qty,
        urg,
        notes ? String(notes).trim() : null
      );

    createNotification(
      null,
      'disaster_authority',
      'New Resource Assistance Request',
      `${qty} units requested (${urg} urgency) by ${req.user!.full_name}.`,
      'resource',
      urg === 'Critical' ? 'critical' : 'warning'
    );

    logAudit(req.user!.id, 'RESOURCE_REQUEST_CREATED', 'resource_request', Number(ins.lastInsertRowid), { qty, urg }, req.ip);
    res.status(201).json({ id: Number(ins.lastInsertRowid) });
  });

  // Transactional allocation preventing negative inventory & duplicate allocation
  app.post(
    '/api/resources/allocate',
    requireAuth,
    requireRole('super_admin', 'disaster_authority', 'relief_organization'),
    (req: AuthedRequest, res) => {
      if ((req.user!.role === 'disaster_authority' || req.user!.role === 'relief_organization') && !req.user!.is_verified) {
        res.status(403).json({ error: 'Account requires Super Admin verification before allocating supplies.' });
        return;
      }

      const { requestId, inventoryId, quantityAllocated, destinationName } = req.body || {};
      const reqId = Number(requestId);
      const invId = Number(inventoryId);
      const qty = Number(quantityAllocated);

      if (!reqId || !invId || Number.isNaN(qty) || qty <= 0 || !destinationName) {
        res.status(400).json({ error: 'Request ID, Inventory ID, positive quantity, and destination are required.' });
        return;
      }

      try {
        const allocationId = runInTransaction(() => {
          const requestRow = db
            .prepare('SELECT id, status, requester_id, resource_id FROM resource_requests WHERE id = ?')
            .get(reqId) as { id: number; status: string; requester_id: number | null; resource_id: number } | undefined;

          if (!requestRow) {
            throw new Error('Resource request not found.');
          }
          if (requestRow.status === 'Allocated' || requestRow.status === 'Delivered') {
            throw new Error('Duplicate allocation prevented: this request has already been allocated.');
          }

          const existingAlloc = db
            .prepare('SELECT id FROM resource_allocations WHERE request_id = ?')
            .get(reqId);
          if (existingAlloc) {
            throw new Error('Duplicate allocation prevented: an allocation already exists for this request.');
          }

          const invRow = db
            .prepare(
              `SELECT i.id, i.quantity_available, i.resource_id, r.name as resource_name, r.min_threshold
               FROM inventory i JOIN resources r ON r.id = i.resource_id
               WHERE i.id = ?`
            )
            .get(invId) as
            | { id: number; quantity_available: number; resource_id: number; resource_name: string; min_threshold: number }
            | undefined;

          if (!invRow) {
            throw new Error('Selected inventory record not found.');
          }
          if (invRow.resource_id !== requestRow.resource_id) {
            throw new Error('Selected inventory resource does not match the requested resource type.');
          }
          if (invRow.quantity_available < qty) {
            throw new Error(
              `Insufficient inventory: only ${invRow.quantity_available} units available at this warehouse.`
            );
          }

          const remaining = invRow.quantity_available - qty;
          db.prepare(`UPDATE inventory SET quantity_available = ?, updated_at = datetime('now') WHERE id = ?`).run(
            remaining,
            invId
          );

          const allocIns = db
            .prepare(
              `INSERT INTO resource_allocations (request_id, inventory_id, allocated_by, quantity_allocated, destination_name, distribution_status)
               VALUES (?, ?, ?, ?, ?, 'Scheduled')`
            )
            .run(reqId, invId, req.user!.id, qty, String(destinationName).trim());

          db.prepare(`UPDATE resource_requests SET status = 'Allocated', updated_at = datetime('now') WHERE id = ?`).run(reqId);

          if (remaining <= invRow.min_threshold) {
            createNotification(
              null,
              'relief_organization',
              `Low Stock Alert: ${invRow.resource_name}`,
              `Remaining stock fell to ${remaining} units (threshold: ${invRow.min_threshold}).`,
              'inventory',
              'warning'
            );
          }

          if (requestRow.requester_id) {
            createNotification(
              requestRow.requester_id,
              null,
              'Resource Request Allocated',
              `${qty} units of ${invRow.resource_name} scheduled for ${String(destinationName).trim()}.`,
              'resource',
              'success'
            );
          }

          return Number(allocIns.lastInsertRowid);
        });

        logAudit(req.user!.id, 'RESOURCE_ALLOCATED', 'resource_allocation', allocationId, { reqId, invId, qty }, req.ip);
        res.status(201).json({ id: allocationId });
      } catch (err) {
        res.status(409).json({ error: (err as Error).message });
      }
    }
  );

  app.patch(
    '/api/resources/allocations/:id',
    requireAuth,
    requireRole('super_admin', 'disaster_authority', 'relief_organization'),
    (req: AuthedRequest, res) => {
      const id = Number(req.params.id);
      const { distributionStatus } = req.body || {};
      if (!['Scheduled', 'In Transit', 'Delivered'].includes(distributionStatus)) {
        res.status(400).json({ error: 'Invalid distribution status.' });
        return;
      }
      const alloc = db.prepare('SELECT id, request_id FROM resource_allocations WHERE id = ?').get(id) as
        | { id: number; request_id: number }
        | undefined;
      if (!alloc) {
        res.status(404).json({ error: 'Allocation not found.' });
        return;
      }

      runInTransaction(() => {
        db.prepare(
          `UPDATE resource_allocations
           SET distribution_status = ?,
               distributed_at = CASE WHEN ? = 'Delivered' THEN datetime('now') ELSE distributed_at END
           WHERE id = ?`
        ).run(distributionStatus, distributionStatus, id);

        if (distributionStatus === 'Delivered') {
          db.prepare(`UPDATE resource_requests SET status = 'Delivered', updated_at = datetime('now') WHERE id = ?`).run(
            alloc.request_id
          );
        }
      });

      logAudit(req.user!.id, 'ALLOCATION_UPDATED', 'resource_allocation', id, { distributionStatus }, req.ip);
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/resources/campaigns',
    requireAuth,
    requireRole('relief_organization', 'super_admin'),
    (req: AuthedRequest, res) => {
      const { title, targetAmount, category, description } = req.body || {};
      const org = db.prepare('SELECT id, verification_status FROM organizations WHERE user_id = ?').get(req.user!.id) as
        | { id: number; verification_status: string }
        | undefined;
      if (!org || org.verification_status !== 'verified') {
        res.status(403).json({ error: 'Verified Relief Organization profile required to launch campaigns.' });
        return;
      }
      if (!title || !targetAmount || Number(targetAmount) <= 0) {
        res.status(400).json({ error: 'Campaign title and positive target amount are required.' });
        return;
      }
      const ins = db
        .prepare(
          `INSERT INTO donation_campaigns (organization_id, title, target_amount, raised_amount, category, status, description)
           VALUES (?, ?, ?, 0, ?, 'Active', ?)`
        )
        .run(org.id, String(title).trim(), Number(targetAmount), String(category || 'Emergency Supplies'), String(description || '').trim());

      logAudit(req.user!.id, 'CAMPAIGN_CREATED', 'donation_campaign', Number(ins.lastInsertRowid), { title }, req.ip);
      res.status(201).json({ id: Number(ins.lastInsertRowid) });
    }
  );

  // ==========================================
  // MODULE 6 & 7: RISK ANALYSIS & SIMULATION LAB
  // ==========================================
  app.get('/api/risk-assessments', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM risk_assessments ORDER BY id DESC')
      .all()
      .map((r: Record<string, unknown>) => ({
        ...r,
        factors: JSON.parse(String(r.factors_json || '{}')),
        recommendations: JSON.parse(String(r.recommendations_json || '[]')),
      }));
    res.json({ assessments: rows });
  });

  app.post(
    '/api/risk-assessments',
    requireAuth,
    requireRole('super_admin', 'disaster_authority'),
    (req: AuthedRequest, res) => {
      const {
        regionName,
        lat,
        lng,
        disasterCategory,
        historicalEventsCount,
        verifiedIncidentsCount,
        weatherSeverityIndex,
        geographicVulnerability,
        exposedPopulation,
      } = req.body || {};

      if (!regionName || !VALID_CATEGORIES.includes(disasterCategory)) {
        res.status(400).json({ error: 'Region name and valid disaster category are required.' });
        return;
      }

      const calc = computeRuleBasedRisk({
        historicalEventsCount: Number(historicalEventsCount) || 1,
        verifiedIncidentsCount: Number(verifiedIncidentsCount) || 1,
        weatherSeverityIndex: Number(weatherSeverityIndex) || 50,
        geographicVulnerability: Number(geographicVulnerability) || 50,
        exposedPopulation: Number(exposedPopulation) || 5000,
      });

      const ins = db
        .prepare(
          `INSERT INTO risk_assessments (region_name, lat, lng, disaster_category, risk_score, risk_category, factors_json, recommendations_json, assessed_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          String(regionName).trim(),
          Number(lat) || 23.75,
          Number(lng) || 90.4,
          disasterCategory,
          calc.riskScore,
          calc.riskCategory,
          JSON.stringify(calc.factors),
          JSON.stringify(calc.recommendations),
          req.user!.id
        );

      logAudit(req.user!.id, 'RISK_ASSESSMENT_CREATED', 'risk_assessment', Number(ins.lastInsertRowid), { regionName, riskScore: calc.riskScore }, req.ip);
      res.status(201).json({ id: Number(ins.lastInsertRowid), ...calc });
    }
  );

  app.get('/api/simulations', requireAuth, (_req, res) => {
    const rows = db
      .prepare(
        `SELECT s.*, sr.results_json
         FROM simulations s
         LEFT JOIN simulation_results sr ON sr.simulation_id = s.id
         ORDER BY s.id DESC`
      )
      .all()
      .map((row: Record<string, unknown>) => ({
        ...row,
        parameters: JSON.parse(String(row.parameters_json || '{}')),
        results: JSON.parse(String(row.results_json || '{}')),
      }));
    res.json({ simulations: rows });
  });

  app.post(
    '/api/simulations/run',
    requireAuth,
    requireRole('super_admin', 'disaster_authority'),
    (req: AuthedRequest, res) => {
      const {
        name,
        disasterType,
        affectedPopulation,
        affectedAreas,
        shelterCapacity,
        availableFood,
        availableWater,
        availableMedicine,
        volunteerAvailability,
      } = req.body || {};

      if (!name || !VALID_CATEGORIES.includes(disasterType) || Number(affectedPopulation) <= 0) {
        res.status(400).json({ error: 'Scenario name, disaster type, and positive affected population are required.' });
        return;
      }

      const params = {
        name: String(name).trim(),
        disasterType,
        affectedPopulation: Math.max(100, Number(affectedPopulation)),
        affectedAreas: Math.max(1, Number(affectedAreas) || 1),
        shelterCapacity: Math.max(0, Number(shelterCapacity) || 0),
        availableFood: Math.max(0, Number(availableFood) || 0),
        availableWater: Math.max(0, Number(availableWater) || 0),
        availableMedicine: Math.max(0, Number(availableMedicine) || 0),
        volunteerAvailability: Math.max(0, Number(volunteerAvailability) || 0),
      };

      const results = computeHypotheticalSimulation(params);

      const simId = runInTransaction(() => {
        const simIns = db
          .prepare(
            `INSERT INTO simulations (name, disaster_type, parameters_json, created_by, is_hypothetical)
             VALUES (?, ?, ?, ?, 1)`
          )
          .run(params.name, params.disasterType, JSON.stringify(params), req.user!.id);
        const sId = Number(simIns.lastInsertRowid);
        db.prepare(`INSERT INTO simulation_results (simulation_id, results_json) VALUES (?, ?)`).run(
          sId,
          JSON.stringify(results)
        );
        return sId;
      });

      logAudit(req.user!.id, 'SIMULATION_EXECUTED', 'simulation', simId, { name: params.name }, req.ip);
      res.status(201).json({ id: simId, isHypothetical: true, parameters: params, results });
    }
  );

  // ==========================================
  // MODULE 4: AI INTELLIGENCE CENTER (GEMINI)
  // ==========================================
  const handleAiError = (res: Response, err: unknown) => {
    const e = err as Error & { statusCode?: number; status?: number };
    const code = e.statusCode || e.status || 500;
    res.status(code >= 400 && code < 600 ? code : 500).json({
      error: e.message || 'AI analysis request failed.',
    });
  };

  // Public emergency first-aid & survival Q&A powered by Gemini
  app.post('/api/ai/first-aid-ask', publicAiLimiter, async (req, res) => {
    try {
      const { question, situation } = req.body || {};
      if (typeof question !== 'string' || question.trim().length < 3) {
        res.status(400).json({ error: 'অনুগ্রহ করে আপনার জরুরি প্রশ্ন বা সমস্যা কমপক্ষে ৩ অক্ষরে লিখুন।' });
        return;
      }
      if (question.trim().length > 1000) {
        res.status(400).json({ error: 'প্রশ্ন সর্বোচ্চ ১০০০ অক্ষরের মধ্যে হতে হবে।' });
        return;
      }
      const safeSituation =
        typeof situation === 'string' && situation.trim().length > 0
          ? situation.trim().slice(0, 300)
          : undefined;
      const data = await askEmergencyFirstAidGemini({
        question: question.trim(),
        situation: safeSituation,
      });
      logAudit(null, 'PUBLIC_FIRST_AID_GEMINI', 'ai', null, { length: question.trim().length }, req.ip);
      res.json(data);
    } catch (err) {
      handleAiError(res, err);
    }
  });

  app.post('/api/ai/classify-incident', requireAuth, aiLimiter, async (req: AuthedRequest, res) => {
    try {
      const { title, description, locationName, assistanceNeeded } = req.body || {};
      if (!title || !description) {
        res.status(400).json({ error: 'Incident title and description are required for AI classification.' });
        return;
      }
      const recent = db
        .prepare('SELECT id, title, location_name, category FROM incidents ORDER BY id DESC LIMIT 12')
        .all() as Array<{ id: number; title: string; location_name: string; category: string }>;
      const data = await classifyIncidentWithAI({
        title: String(title),
        description: String(description),
        locationName: String(locationName || 'Unspecified'),
        assistanceNeeded: assistanceNeeded ? String(assistanceNeeded) : undefined,
        existingIncidents: recent,
      });
      logAudit(req.user!.id, 'AI_CLASSIFY_INCIDENT', 'ai', null, { title }, req.ip);
      res.json(data);
    } catch (err) {
      handleAiError(res, err);
    }
  });

  app.post(
    '/api/ai/summarize-reports',
    requireAuth,
    requireRole('super_admin', 'disaster_authority', 'relief_organization'),
    aiLimiter,
    async (req: AuthedRequest, res) => {
      try {
        const reports = db
          .prepare('SELECT id, title, category, status, priority, location_name, description FROM incidents ORDER BY id DESC LIMIT 20')
          .all() as Array<{
          id: number;
          title: string;
          category: string;
          status: string;
          priority: string;
          location_name: string;
          description: string;
        }>;
        const data = await summarizeReportsWithAI(reports);
        logAudit(req.user!.id, 'AI_SUMMARIZE_REPORTS', 'ai', null, { count: reports.length }, req.ip);
        res.json(data);
      } catch (err) {
        handleAiError(res, err);
      }
    }
  );

  app.post(
    '/api/ai/analyze-risk',
    requireAuth,
    requireRole('super_admin', 'disaster_authority'),
    aiLimiter,
    async (req: AuthedRequest, res) => {
      try {
        const { regionName, disasterCategory, ruleBasedScore, ruleBasedCategory, factors } = req.body || {};
        if (!regionName || !disasterCategory) {
          res.status(400).json({ error: 'Region name and disaster category are required.' });
          return;
        }
        const data = await analyzeRiskWithAI({
          regionName: String(regionName),
          disasterCategory: String(disasterCategory),
          ruleBasedScore: Number(ruleBasedScore) || 50,
          ruleBasedCategory: String(ruleBasedCategory || 'Moderate'),
          factors: factors || {},
        });
        logAudit(req.user!.id, 'AI_ANALYZE_RISK', 'ai', null, { regionName }, req.ip);
        res.json(data);
      } catch (err) {
        handleAiError(res, err);
      }
    }
  );

  app.post(
    '/api/ai/estimate-demand',
    requireAuth,
    requireRole('super_admin', 'disaster_authority', 'relief_organization'),
    aiLimiter,
    async (req: AuthedRequest, res) => {
      try {
        const { disasterType, affectedPopulation, affectedAreas, durationHours } = req.body || {};
        const inv = db
          .prepare(
            `SELECT r.name, r.category, SUM(i.quantity_available) as quantity, r.unit
             FROM inventory i JOIN resources r ON r.id = i.resource_id
             GROUP BY r.id`
          )
          .all() as Array<{ name: string; category: string; quantity: number; unit: string }>;

        const data = await estimateResourceDemandWithAI({
          disasterType: String(disasterType || 'Flood'),
          affectedPopulation: Number(affectedPopulation) || 5000,
          affectedAreas: Number(affectedAreas) || 2,
          durationHours: Number(durationHours) || 72,
          currentInventorySummary: inv,
        });
        logAudit(req.user!.id, 'AI_ESTIMATE_DEMAND', 'ai', null, { disasterType, affectedPopulation }, req.ip);
        res.json(data);
      } catch (err) {
        handleAiError(res, err);
      }
    }
  );

  app.post(
    '/api/ai/recommendations',
    requireAuth,
    requireRole('super_admin', 'disaster_authority', 'relief_organization'),
    aiLimiter,
    async (req: AuthedRequest, res) => {
      try {
        const { focusQuestion } = req.body || {};
        const activeDisasters = (db.prepare("SELECT COUNT(*) as c FROM disasters WHERE status = 'Active'").get() as { c: number }).c;
        const openIncidents = (db.prepare("SELECT COUNT(*) as c FROM incidents WHERE status IN ('Pending', 'Under Review', 'Verified')").get() as { c: number }).c;
        const capAgg = db.prepare('SELECT COALESCE(SUM(total_capacity), 1) as cap, COALESCE(SUM(current_occupancy), 0) as occ FROM shelters').get() as {
          cap: number;
          occ: number;
        };
        const lowStock = (
          db
            .prepare(
              `SELECT r.name FROM inventory i JOIN resources r ON r.id = i.resource_id WHERE i.quantity_available <= r.min_threshold`
            )
            .all() as Array<{ name: string }>
        ).map((x) => x.name);

        const data = await generateRecommendationsWithAI({
          activeDisasters,
          openIncidents,
          shelterUtilizationPercent: Math.round((capAgg.occ / capAgg.cap) * 100),
          lowStockItems: lowStock,
          focusQuestion: String(focusQuestion || 'Optimize immediate response readiness and resource staging.'),
        });
        logAudit(req.user!.id, 'AI_RECOMMENDATIONS', 'ai', null, {}, req.ip);
        res.json(data);
      } catch (err) {
        handleAiError(res, err);
      }
    }
  );

  app.post(
    '/api/ai/historical-analysis',
    requireAuth,
    requireRole('super_admin', 'disaster_authority'),
    aiLimiter,
    async (req: AuthedRequest, res) => {
      try {
        const disasters = db
          .prepare('SELECT category, severity, affected_population, started_at FROM disasters ORDER BY id DESC LIMIT 20')
          .all() as Array<{ category: string; severity: string; affected_population: number; started_at: string }>;
        const incidents = db
          .prepare('SELECT category, priority, status, incident_time FROM incidents ORDER BY id DESC LIMIT 30')
          .all() as Array<{ category: string; priority: string; status: string; incident_time: string }>;
        const riskAssessments = db
          .prepare('SELECT region_name, disaster_category, risk_score FROM risk_assessments ORDER BY id DESC LIMIT 15')
          .all() as Array<{ region_name: string; disaster_category: string; risk_score: number }>;

        const data = await analyzeHistoricalDataWithAI({ disasters, incidents, riskAssessments });
        logAudit(req.user!.id, 'AI_HISTORICAL_ANALYSIS', 'ai', null, {}, req.ip);
        res.json(data);
      } catch (err) {
        handleAiError(res, err);
      }
    }
  );

  // ==========================================
  // MODULE 11: NOTIFICATIONS
  // ==========================================
  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT * FROM notifications
         WHERE user_id = ? OR target_role = ? OR target_role = 'all'
         ORDER BY id DESC LIMIT 40`
      )
      .all(req.user!.id, req.user!.role);
    res.json({ notifications: rows });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ?`).run(Number(req.params.id));
    res.json({ ok: true });
  });

  app.post(
    '/api/notifications/broadcast',
    requireAuth,
    requireRole('super_admin', 'disaster_authority'),
    (req: AuthedRequest, res) => {
      const { targetRole, title, message, severity } = req.body || {};
      if (!title || !message) {
        res.status(400).json({ error: 'Announcement title and message are required.' });
        return;
      }
      createNotification(
        null,
        targetRole || 'all',
        String(title).trim(),
        String(message).trim(),
        'announcement',
        ['info', 'warning', 'critical', 'success'].includes(severity) ? severity : 'info'
      );
      logAudit(req.user!.id, 'ANNOUNCEMENT_BROADCAST', 'notification', null, { targetRole, title }, req.ip);
      res.status(201).json({ ok: true });
    }
  );

  // ==========================================
  // MODULE 12: ANALYTICS & REPORTING
  // ==========================================
  app.get('/api/analytics/summary', requireAuth, (_req, res) => {
    const disastersByCategory = db
      .prepare('SELECT category, COUNT(*) as count, COALESCE(SUM(affected_population), 0) as affected FROM disasters GROUP BY category')
      .all();
    const incidentsByStatus = db
      .prepare('SELECT status, COUNT(*) as count FROM incidents GROUP BY status')
      .all();
    const shelterUtilization = db
      .prepare('SELECT name, total_capacity, current_occupancy, status FROM shelters ORDER BY id ASC')
      .all();
    const inventoryByCategory = db
      .prepare(
        `SELECT r.category, COALESCE(SUM(i.quantity_available), 0) as available, COALESCE(SUM(r.min_threshold), 0) as threshold
         FROM resources r LEFT JOIN inventory i ON i.resource_id = r.id
         GROUP BY r.category`
      )
      .all();
    const volunteerStats = db
      .prepare('SELECT availability_status, COUNT(*) as count FROM volunteers GROUP BY availability_status')
      .all();

    res.json({
      disastersByCategory,
      incidentsByStatus,
      shelterUtilization,
      inventoryByCategory,
      volunteerStats,
    });
  });
}
