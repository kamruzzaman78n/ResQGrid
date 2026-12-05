import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(process.cwd(), 'data');
const dbPath = path.resolve(process.env.RESQGRID_DB_PATH || path.join(dataDir, 'resqgrid.db'));
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function runInTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function initDatabase(): void {
  db.exec(`
    -- 1. users
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('super_admin', 'disaster_authority', 'volunteer', 'general_user', 'relief_organization')) DEFAULT 'general_user',
      phone TEXT,
      region TEXT,
      is_verified INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

    -- 2. organizations
    CREATE TABLE IF NOT EXISTS organizations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      registration_number TEXT NOT NULL UNIQUE,
      org_type TEXT NOT NULL CHECK(org_type IN ('ngo', 'medical', 'logistics', 'municipal', 'international')) DEFAULT 'ngo',
      contact_email TEXT NOT NULL,
      verification_status TEXT NOT NULL CHECK(verification_status IN ('pending', 'verified', 'rejected')) DEFAULT 'pending',
      verified_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      description TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 3. disasters
    CREATE TABLE IF NOT EXISTS disasters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('Flood', 'Cyclone', 'Earthquake', 'Landslide', 'Fire', 'Storm', 'Other')),
      severity TEXT NOT NULL CHECK(severity IN ('Low', 'Moderate', 'High', 'Critical')) DEFAULT 'Moderate',
      status TEXT NOT NULL CHECK(status IN ('Monitoring', 'Active', 'Contained', 'Resolved')) DEFAULT 'Active',
      description TEXT NOT NULL,
      affected_population INTEGER NOT NULL DEFAULT 0,
      center_lat REAL NOT NULL,
      center_lng REAL NOT NULL,
      started_at TEXT NOT NULL,
      created_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_disasters_status ON disasters(status);

    -- 4. disaster_areas
    CREATE TABLE IF NOT EXISTS disaster_areas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      disaster_id INTEGER NOT NULL REFERENCES disasters(id) ON DELETE CASCADE,
      area_name TEXT NOT NULL,
      region_code TEXT NOT NULL,
      risk_level TEXT NOT NULL CHECK(risk_level IN ('Low', 'Moderate', 'High', 'Critical')) DEFAULT 'Moderate',
      estimated_affected INTEGER NOT NULL DEFAULT 0,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      radius_km REAL NOT NULL DEFAULT 5.0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 5. incidents
    CREATE TABLE IF NOT EXISTS incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('Flood', 'Cyclone', 'Earthquake', 'Landslide', 'Fire', 'Storm', 'Other')),
      location_name TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      image_data TEXT,
      incident_time TEXT NOT NULL,
      assistance_needed TEXT,
      status TEXT NOT NULL CHECK(status IN ('Pending', 'Under Review', 'Verified', 'Assigned', 'In Progress', 'Resolved', 'Rejected')) DEFAULT 'Pending',
      priority TEXT NOT NULL CHECK(priority IN ('Low', 'Medium', 'High', 'Critical')) DEFAULT 'Medium',
      reported_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      disaster_id INTEGER NULL REFERENCES disasters(id) ON DELETE SET NULL,
      verified_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      ai_classification_json TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status);

    -- 6. incident_updates
    CREATE TABLE IF NOT EXISTS incident_updates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      incident_id INTEGER NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
      updated_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      previous_status TEXT NOT NULL,
      new_status TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 7. shelters
    CREATE TABLE IF NOT EXISTS shelters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      location_name TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      total_capacity INTEGER NOT NULL CHECK(total_capacity > 0),
      current_occupancy INTEGER NOT NULL DEFAULT 0 CHECK(current_occupancy >= 0),
      food_available INTEGER NOT NULL DEFAULT 1,
      water_available INTEGER NOT NULL DEFAULT 1,
      medical_support INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('Open', 'Near Capacity', 'Full', 'Standby', 'Closed')) DEFAULT 'Open',
      managed_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 8. shelter_occupancy
    CREATE TABLE IF NOT EXISTS shelter_occupancy (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shelter_id INTEGER NOT NULL REFERENCES shelters(id) ON DELETE CASCADE,
      recorded_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      occupancy_count INTEGER NOT NULL,
      notes TEXT,
      recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 9. volunteers
    CREATE TABLE IF NOT EXISTS volunteers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      skills_json TEXT NOT NULL DEFAULT '[]',
      availability_status TEXT NOT NULL CHECK(availability_status IN ('Available', 'Deployed', 'Unavailable')) DEFAULT 'Available',
      approx_lat REAL,
      approx_lng REAL,
      region_zone TEXT,
      completed_tasks_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 10. volunteer_tasks
    CREATE TABLE IF NOT EXISTS volunteer_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      volunteer_id INTEGER NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
      incident_id INTEGER NULL REFERENCES incidents(id) ON DELETE SET NULL,
      disaster_id INTEGER NULL REFERENCES disasters(id) ON DELETE SET NULL,
      assigned_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      location_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Assigned', 'Accepted', 'Declined', 'In Progress', 'Completed', 'Verified')) DEFAULT 'Assigned',
      progress_percent INTEGER NOT NULL DEFAULT 0 CHECK(progress_percent >= 0 AND progress_percent <= 100),
      notes TEXT,
      assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );

    -- 11. resources
    CREATE TABLE IF NOT EXISTS resources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL CHECK(category IN ('Food', 'Drinking Water', 'Medicine', 'Clothing', 'Hygiene Kits', 'Emergency Supplies')),
      unit TEXT NOT NULL,
      min_threshold INTEGER NOT NULL DEFAULT 100,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 12. inventory
    CREATE TABLE IF NOT EXISTS inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      resource_id INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
      organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      quantity_available INTEGER NOT NULL DEFAULT 0 CHECK(quantity_available >= 0),
      warehouse_location TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(resource_id, organization_id)
    );

    -- 13. resource_requests
    CREATE TABLE IF NOT EXISTS resource_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requester_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      disaster_id INTEGER NULL REFERENCES disasters(id) ON DELETE SET NULL,
      shelter_id INTEGER NULL REFERENCES shelters(id) ON DELETE SET NULL,
      resource_id INTEGER NOT NULL REFERENCES resources(id) ON DELETE RESTRICT,
      quantity_requested INTEGER NOT NULL CHECK(quantity_requested > 0),
      urgency TEXT NOT NULL CHECK(urgency IN ('Standard', 'Elevated', 'Urgent', 'Critical')) DEFAULT 'Elevated',
      status TEXT NOT NULL CHECK(status IN ('Pending', 'Approved', 'Allocated', 'Delivered', 'Rejected')) DEFAULT 'Pending',
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 14. resource_allocations
    CREATE TABLE IF NOT EXISTS resource_allocations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL UNIQUE REFERENCES resource_requests(id) ON DELETE CASCADE,
      inventory_id INTEGER NOT NULL REFERENCES inventory(id) ON DELETE RESTRICT,
      allocated_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      quantity_allocated INTEGER NOT NULL CHECK(quantity_allocated > 0),
      destination_name TEXT NOT NULL,
      distribution_status TEXT NOT NULL CHECK(distribution_status IN ('Scheduled', 'In Transit', 'Delivered')) DEFAULT 'Scheduled',
      distributed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 15. simulations
    CREATE TABLE IF NOT EXISTS simulations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      disaster_type TEXT NOT NULL CHECK(disaster_type IN ('Flood', 'Cyclone', 'Earthquake', 'Landslide', 'Fire', 'Storm', 'Other')),
      parameters_json TEXT NOT NULL,
      created_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      is_hypothetical INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 16. simulation_results
    CREATE TABLE IF NOT EXISTS simulation_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      simulation_id INTEGER NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
      results_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 17. risk_assessments
    CREATE TABLE IF NOT EXISTS risk_assessments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      region_name TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      disaster_category TEXT NOT NULL CHECK(disaster_category IN ('Flood', 'Cyclone', 'Earthquake', 'Landslide', 'Fire', 'Storm', 'Other')),
      risk_score REAL NOT NULL,
      risk_category TEXT NOT NULL CHECK(risk_category IN ('Low', 'Moderate', 'High', 'Critical')),
      factors_json TEXT NOT NULL,
      recommendations_json TEXT NOT NULL,
      assessed_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 18. notifications
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NULL REFERENCES users(id) ON DELETE CASCADE,
      target_role TEXT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'system',
      severity TEXT NOT NULL CHECK(severity IN ('info', 'warning', 'critical', 'success')) DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_notif_target ON notifications(user_id, target_role, is_read);

    -- 19. audit_logs
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details_json TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);

    -- 20. Optional donation campaigns linked to relief organizations
    CREATE TABLE IF NOT EXISTS donation_campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      target_amount INTEGER NOT NULL DEFAULT 10000,
      raised_amount INTEGER NOT NULL DEFAULT 0,
      category TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Active', 'Completed', 'Paused')) DEFAULT 'Active',
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 21. Hospital ratings & community service reviews
    CREATE TABLE IF NOT EXISTS hospital_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hospital_id TEXT NOT NULL,
      hospital_name TEXT NOT NULL,
      reviewer_name TEXT NOT NULL,
      user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      overall_rating INTEGER NOT NULL CHECK(overall_rating BETWEEN 1 AND 5),
      treatment_quality_rating INTEGER NOT NULL DEFAULT 5 CHECK(treatment_quality_rating BETWEEN 1 AND 5),
      emergency_speed_rating INTEGER NOT NULL CHECK(emergency_speed_rating BETWEEN 1 AND 5),
      doctor_care_rating INTEGER NOT NULL CHECK(doctor_care_rating BETWEEN 1 AND 5),
      cleanliness_rating INTEGER NOT NULL CHECK(cleanliness_rating BETWEEN 1 AND 5),
      service_tag TEXT,
      comment TEXT NOT NULL,
      is_seed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_hospital_reviews_hid ON hospital_reviews(hospital_id);
  `);

  ensureHospitalReviewColumns();
  seedDemoDataIfEmpty();
  seedHospitalReviewsIfEmpty();
}

function ensureHospitalReviewColumns(): void {
  const cols = db.prepare('PRAGMA table_info(hospital_reviews)').all() as Array<{ name: string }>;
  const hasTreatmentCol = cols.some((c) => c.name === 'treatment_quality_rating');
  if (!hasTreatmentCol) {
    db.exec(
      `ALTER TABLE hospital_reviews ADD COLUMN treatment_quality_rating INTEGER NOT NULL DEFAULT 5 CHECK(treatment_quality_rating BETWEEN 1 AND 5);`
    );
    db.exec(`UPDATE hospital_reviews SET treatment_quality_rating = overall_rating;`);
  }
}

function seedDemoDataIfEmpty(): void {
  const existingDisasters = db.prepare('SELECT COUNT(*) as count FROM disasters').get() as { count: number };
  if (existingDisasters.count > 0) return;

  runInTransaction(() => {
    // Seed clearly labeled [Demo Sample] Disasters
    const insertDisaster = db.prepare(`
      INSERT INTO disasters (title, category, severity, status, description, affected_population, center_lat, center_lng, started_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const d1 = insertDisaster.run(
      '[Demo Sample] Coastal Delta Surge & Flash Flood',
      'Flood',
      'High',
      'Active',
      'Sample demonstration scenario modeling high-tide river basin overflow across low-lying coastal wards. Operational teams monitor drainage pumps and evacuation routes.',
      14200,
      22.3569,
      91.7832,
      '2026-12-01 06:30:00'
    ).lastInsertRowid;

    const d2 = insertDisaster.run(
      '[Demo Sample] Northern Ridge Landslide Watch',
      'Landslide',
      'Moderate',
      'Monitoring',
      'Sample demonstration scenario tracking saturated hillside roads and rural access corridors following sustained monsoon rainfall.',
      4850,
      24.8949,
      91.8687,
      '2026-12-02 14:15:00'
    ).lastInsertRowid;

    const d3 = insertDisaster.run(
      '[Demo Sample] Bay Maritime Cyclone Corridor',
      'Cyclone',
      'Critical',
      'Active',
      'Sample demonstration scenario modeling coastal wind gusts, shelter staging, and pre-positioned medical supply distribution.',
      28400,
      21.4272,
      92.0058,
      '2026-12-03 03:00:00'
    ).lastInsertRowid;

    // Seed Disaster Areas
    const insertArea = db.prepare(`
      INSERT INTO disaster_areas (disaster_id, area_name, region_code, risk_level, estimated_affected, lat, lng, radius_km)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertArea.run(d1, 'Halishahar Coastal Ward', 'CTG-04', 'High', 8400, 22.331, 91.771, 4.5);
    insertArea.run(d1, 'Patenga Port Belt', 'CTG-09', 'Moderate', 5800, 22.256, 91.792, 5.2);
    insertArea.run(d2, 'Jaintiapur Foothills', 'SYL-02', 'Moderate', 4850, 25.134, 92.119, 6.0);
    insertArea.run(d3, 'Teknaf Peninsula Zone', 'CXB-01', 'Critical', 19200, 20.864, 92.297, 8.5);
    insertArea.run(d3, 'Maheshkhali Channel', 'CXB-03', 'High', 9200, 21.531, 91.954, 5.5);

    // Seed Shelters
    const insertShelter = db.prepare(`
      INSERT INTO shelters (name, location_name, lat, lng, total_capacity, current_occupancy, food_available, water_available, medical_support, status, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const s1 = insertShelter.run('Port City Civic Shelter (Demo)', 'Agrabad Commercial District', 22.3245, 91.8122, 650, 410, 1, 1, 1, 'Open').lastInsertRowid;
    const s2 = insertShelter.run('Bayview Secondary School Center (Demo)', 'Kolatoli Link Road', 21.4142, 91.9844, 500, 465, 1, 1, 1, 'Near Capacity').lastInsertRowid;
    const s3 = insertShelter.run('North Ridge Community Hub (Demo)', 'Amberkhana Sector 3', 24.9041, 91.8692, 320, 110, 1, 1, 0, 'Open').lastInsertRowid;
    insertShelter.run('Riverfront Resilience Hall (Demo)', 'Motijheel East Perimeter', 23.733, 90.417, 800, 240, 1, 1, 1, 'Open');

    // Seed Incidents
    const insertIncident = db.prepare(`
      INSERT INTO incidents (title, description, category, location_name, lat, lng, incident_time, assistance_needed, status, priority, disaster_id, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    insertIncident.run(
      '[Demo Sample] Feeder Road Submersion Near Dockyard',
      'Surface drainage overflow blocking ambulance corridor; 40 households requesting potable water and sandbags.',
      'Flood',
      'Bandar Tila Junction',
      22.2921,
      91.7864,
      '2026-12-03 08:20:00',
      'Potable water crates and inflatable transit boats',
      'Verified',
      'High',
      d1
    );
    insertIncident.run(
      '[Demo Sample] Backup Generator Fuel Depletion at Coastal Clinic',
      'Primary grid interruption lasting 9 hours; clinic refrigeration for vaccines requires fuel resupply.',
      'Cyclone',
      'Marine Drive Health Post',
      21.3911,
      91.9912,
      '2026-12-03 11:05:00',
      'Solar battery pack or 200L diesel fuel allocation',
      'In Progress',
      'Critical',
      d3
    );
    insertIncident.run(
      '[Demo Sample] Culvert Embankment Soil Shift',
      'Minor embankment cracking observed on hillside feeder lane; traffic diverted pending engineering inspection.',
      'Landslide',
      'Tamabil Highway Mile 14',
      25.0912,
      92.0431,
      '2026-12-03 14:40:00',
      'Civil engineering assessment and warning signage',
      'Under Review',
      'Medium',
      d2
    );

    // Seed Demo Relief Organizations & Resource Catalog & Inventory
    const insertOrg = db.prepare(`
      INSERT INTO organizations (name, registration_number, org_type, contact_email, verification_status, description, is_demo)
      VALUES (?, ?, ?, ?, 'verified', ?, 1)
    `);
    const org1 = insertOrg.run('Coastal Relief Logistics Network (Demo)', 'DEMO-ORG-2026-01', 'logistics', 'logistics-demo@resqgrid.example', 'Sample verified humanitarian logistics hub managing regional emergency caches.').lastInsertRowid;
    const org2 = insertOrg.run('Meridian Field Medical Corps (Demo)', 'DEMO-ORG-2026-02', 'medical', 'medical-demo@resqgrid.example', 'Sample verified medical aid provider maintaining trauma kits and water purification tablets.').lastInsertRowid;

    const insertResource = db.prepare(`
      INSERT INTO resources (name, category, unit, min_threshold, description)
      VALUES (?, ?, ?, ?, ?)
    `);
    const rFood = insertResource.run('Emergency High-Energy Ration Packs', 'Food', 'packs', 500, 'Ready-to-eat 24-hour family food rations').lastInsertRowid;
    const rWater = insertResource.run('Purified Drinking Water Jerrycans (20L)', 'Drinking Water', 'units', 350, 'Sealed 20-liter potable drinking water containers').lastInsertRowid;
    const rMed = insertResource.run('Trauma & Primary Triage Medical Kits', 'Medicine', 'kits', 120, 'WHO-compliant emergency first-aid and trauma kits').lastInsertRowid;
    const rHyg = insertResource.run('Family Hygiene & Sanitation Kits', 'Hygiene Kits', 'kits', 250, 'Soap, disinfectant, oral rehydration, and sanitation supplies').lastInsertRowid;
    const rCloth = insertResource.run('Thermal Blankets & Weatherproof Tarps', 'Clothing', 'units', 300, 'All-weather emergency shelter blankets and tarpaulins').lastInsertRowid;
    const rSupp = insertResource.run('Portable Solar Lantern & Charger Units', 'Emergency Supplies', 'units', 150, 'Waterproof solar emergency lighting and USB power banks').lastInsertRowid;

    const insertInv = db.prepare(`
      INSERT INTO inventory (resource_id, organization_id, quantity_available, warehouse_location, lat, lng)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertInv.run(rFood, org1, 2400, 'Port Logistics Depot A', 22.339, 91.805);
    insertInv.run(rWater, org1, 1450, 'Port Logistics Depot A', 22.339, 91.805);
    insertInv.run(rCloth, org1, 880, 'Bay Staging Warehouse', 21.438, 91.998);
    insertInv.run(rSupp, org1, 210, 'Bay Staging Warehouse', 21.438, 91.998);
    insertInv.run(rMed, org2, 340, 'Central Medical Cold Hub', 23.748, 90.394);
    insertInv.run(rHyg, org2, 190, 'Central Medical Cold Hub', 23.748, 90.394); // Intentionally near threshold to demonstrate low-stock alerts

    // Seed Sample Resource Request
    db.prepare(`
      INSERT INTO resource_requests (disaster_id, shelter_id, resource_id, quantity_requested, urgency, status, notes)
      VALUES (?, ?, ?, ?, 'Urgent', 'Pending', '[Demo Sample] Shelter replenishment request for drinking water reserve.')
    `).run(d1, s1, rWater, 200);
    db.prepare(`
      INSERT INTO resource_requests (disaster_id, shelter_id, resource_id, quantity_requested, urgency, status, notes)
      VALUES (?, ?, ?, ?, 'Critical', 'Pending', '[Demo Sample] Bayview shelter requesting trauma kits and hygiene replenishment.')
    `).run(d3, s2, rHyg, 120);

    // Seed Risk Assessments (Transparent rule-based baseline)
    const insertRisk = db.prepare(`
      INSERT INTO risk_assessments (region_name, lat, lng, disaster_category, risk_score, risk_category, factors_json, recommendations_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertRisk.run(
      'Coastal Ward Cluster 4 (Demo)',
      22.331,
      91.771,
      'Flood',
      78.5,
      'High',
      JSON.stringify({ historicalFrequency: 82, verifiedIncidentsWeight: 70, weatherSeverity: 80, populationExposure: 82 }),
      JSON.stringify([
        'Pre-position 48-hour potable water reserves at Port City Civic Shelter.',
        'Clear primary storm drain outfalls prior to peak tidal window.',
        'Stage mobile medical triage teams along elevated arterial roads.'
      ])
    );
    insertRisk.run(
      'Teknaf Coastal Corridor (Demo)',
      20.864,
      92.297,
      'Cyclone',
      86.0,
      'Critical',
      JSON.stringify({ historicalFrequency: 88, verifiedIncidentsWeight: 78, weatherSeverity: 92, populationExposure: 86 }),
      JSON.stringify([
        'Verify structural readiness and generator fuel reserves for Category 3+ winds.',
        'Issue early evacuation advisories for coastal fishing settlements.',
        'Increase trauma kit allocation by 25% ahead of landfall window.'
      ])
    );
    insertRisk.run(
      'Jaintiapur Foothill Basin (Demo)',
      25.134,
      92.119,
      'Landslide',
      54.0,
      'Moderate',
      JSON.stringify({ historicalFrequency: 50, verifiedIncidentsWeight: 48, weatherSeverity: 64, populationExposure: 54 }),
      JSON.stringify([
        'Monitor hillside culvert saturation every 6 hours during continuous rain.',
        'Maintain alternate rural supply route clearance.'
      ])
    );

    // Seed Hypothetical Simulation Sample
    const simId = db.prepare(`
      INSERT INTO simulations (name, disaster_type, parameters_json, is_hypothetical)
      VALUES (?, 'Flood', ?, 1)
    `).run(
      '[Hypothetical Demo] 25,000-Resident Coastal Flood Stress Test',
      JSON.stringify({
        disasterType: 'Flood',
        affectedPopulation: 25000,
        affectedAreas: 4,
        shelterCapacity: 8500,
        availableFood: 42000,
        availableWater: 58000,
        availableMedicine: 1100,
        volunteerAvailability: 140
      })
    ).lastInsertRowid;

    db.prepare(`
      INSERT INTO simulation_results (simulation_id, results_json)
      VALUES (?, ?)
    `).run(
      simId,
      JSON.stringify({
        isHypothetical: true,
        estimatedDisplaced: 10000,
        shelterCapacityGap: 1500,
        requiredFood72h: 75000,
        foodShortage: 33000,
        requiredWater72h: 100000,
        waterShortage: 42000,
        requiredMedicineKits: 1500,
        medicineShortage: 400,
        requiredVolunteers: 200,
        volunteerGap: 60,
        distributionProposal: [
          'Open 2 auxiliary municipal school shelters to close the 1,500-person shelter gap.',
          'Dispatch 33,000 additional ration packs and 42,000L potable water from neighboring inland hubs.',
          'Mobilize 60 reserve logistics & medical volunteers across 4 affected wards.'
        ]
      })
    );

    // Seed System Notifications
    const insertNotif = db.prepare(`
      INSERT INTO notifications (user_id, target_role, title, message, category, severity)
      VALUES (NULL, ?, ?, ?, ?, ?)
    `);
    insertNotif.run('all', 'Demo Environment Active', 'Sample disaster events, shelters, and resource caches are labeled [Demo Sample] for interactive evaluation.', 'system', 'info');
    insertNotif.run('disaster_authority', 'Pending Verification Queue', 'Two sample resource requests await Disaster Authority review and allocation.', 'resource', 'warning');

    // Seed Donation Campaign
    db.prepare(`
      INSERT INTO donation_campaigns (organization_id, title, target_amount, raised_amount, category, status, description)
      VALUES (?, '[Demo Sample] Coastal Clean Water & Triage Fund', 50000, 31400, 'Drinking Water', 'Active', 'Supporting emergency potable water purification and mobile clinic power reserves.')
    `).run(org1);
  });
}

function seedHospitalReviewsIfEmpty(): void {
  const existing = db.prepare('SELECT COUNT(*) as count FROM hospital_reviews').get() as { count: number };
  if (existing.count > 0) return;

  const insert = db.prepare(`
    INSERT INTO hospital_reviews (
      hospital_id, hospital_name, reviewer_name, overall_rating,
      treatment_quality_rating, emergency_speed_rating, doctor_care_rating, cleanliness_rating,
      service_tag, comment, is_seed
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const seeds: Array<[string, string, string, number, number, number, number, number, string, string]> = [
    [
      'gov-dmch',
      'ঢাকা মেডিকেল কলেজ হাসপাতাল (DMCH)',
      'মাহমুদুল হাসান (নমুনা রিভিউ)',
      4,
      5,
      4,
      5,
      3,
      'সাশ্রয়ী ও উন্নত সরকারি চিকিৎসা',
      'সড়ক দুর্ঘটনার পর রাত ২টায় জরুরি বিভাগে নিয়ে যাওয়া হয়েছিল—চিকিৎসকদের দ্রুত সাড়া, অভিজ্ঞ সার্জন ও সাশ্রয়ী চিকিৎসা ব্যবস্থা খুব ভালো ছিল, তবে রোগীর চাপ অনেক বেশি।',
    ],
    [
      'gov-nitor',
      'জাতীয় অর্থোপেডিক হাসপাতাল ও পুনর্বাসন প্রতিষ্ঠান (পঙ্গু হাসপাতাল / NITOR)',
      'তানভীর আহমেদ (নমুনা রিভিউ)',
      5,
      5,
      5,
      5,
      4,
      'দ্রুত ট্রমা ও হাড়ভাঙা চিকিৎসা',
      'মোটরসাইকেল দুর্ঘটনায় পা ভেঙে যাওয়ার পর ২৪/৭ ট্রমা ইউনিটে তাৎক্ষণিক জরুরি অপারেশন ও প্লাস্টার সেবা পাওয়া গেছে।',
    ],
    [
      'gov-kurmitola',
      'কুর্মিটোলা জেনারেল হাসপাতাল',
      'সাবিহা আক্তার (নমুনা রিভিউ)',
      5,
      5,
      4,
      5,
      5,
      'উন্নত ও ভালো চিকিৎসা ব্যবস্থা',
      'সরকারি হাসপাতাল হিসেবে পরিবেশ অত্যন্ত পরিষ্কার ও গোছানো; জরুরি বিভাগে দ্রুত টিকিট ও মানসম্মত চিকিৎসা পাওয়া গেছে।',
    ],
    [
      'gov-cmch',
      'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল (CMCH)',
      'রাশেদুল করিম (নমুনা রিভিউ)',
      4,
      5,
      4,
      4,
      3,
      'বিভাগীয় ট্রমা ও বার্ন সেবা',
      'চট্টগ্রাম অঞ্চলের বড় যেকোনো দুর্ঘটনা বা দুর্যোগে বিশেষজ্ঞ চিকিৎসক, সার্জারি ও জরুরি ওয়ার্ড সার্বক্ষণিক সচল থাকে।',
    ],
    [
      'gov-somch',
      'সিলেট এম.এ.জি. ওসমানী মেডিকেল কলেজ হাসপাতাল',
      'ফারহান চৌধুরী (নমুনা রিভিউ)',
      4,
      4,
      4,
      4,
      3,
      'বন্যাকালীন জরুরি সেবা',
      'সিলেটের বন্যার সময় পানিবাহিত রোগ ও জরুরি বিভাগে রাতদিন চিকিৎসা সেবা চালু ছিল।',
    ],
    [
      'prv-square',
      'স্কয়ার হাসপাতাল (Square Hospital)',
      'নাফিস ইকবাল (নমুনা রিভিউ)',
      5,
      5,
      5,
      5,
      5,
      'উন্নত ও ভালো চিকিৎসা ব্যবস্থা',
      '১০৬১৬ হটলাইনে কল করার ১৫ মিনিটের মধ্যেই অ্যাম্বুলেন্স পৌঁছে যায়; ট্রমা, সার্জারি ও কার্ডিয়াক চিকিৎসা ব্যবস্থা অত্যন্ত আধুনিক।',
    ],
    [
      'prv-evercare-dhaka',
      'এভারকেয়ার হাসপাতাল ঢাকা (Evercare Dhaka)',
      'ডা. সুমাইয়া ইসলাম (নমুনা রিভিউ)',
      5,
      5,
      5,
      5,
      5,
      'আধুনিক জরুরি ও ট্রমা কেয়ার',
      'ইমার্জেন্সি টিম, বিশেষজ্ঞ সার্জন ও ক্রিটিক্যাল কেয়ারের চিকিৎসা ব্যবস্থা চমৎকার, যদিও খরচ তুলনামূলক বেশি।',
    ],
    [
      'prv-united',
      'ইউনাইটেড হাসপাতাল (United Hospital)',
      'কামরুল ইসলাম (নমুনা রিভিউ)',
      5,
      5,
      5,
      5,
      5,
      '২৪/৭ অ্যাম্বুলেন্স ও কার্ডিয়াক',
      'জরুরি মোবাইল নম্বরে দ্রুত রেসপন্স এবং ইমার্জেন্সি ডিসপ্যাচ ও চিকিৎসা ব্যবস্থা খুব নির্ভরযোগ্য।',
    ],
    [
      'prv-evercare-ctg',
      'এভারকেয়ার হাসপাতাল চট্টগ্রাম',
      'সাইফুল ইসলাম (নমুনা রিভিউ)',
      5,
      5,
      5,
      5,
      5,
      'চট্টগ্রামে দ্রুত ইমার্জেন্সি',
      'অ্যাম্বুলেন্স সার্ভিস ও ইমার্জেন্সি ওয়ার্ডের চিকিৎসা ব্যবস্থা ও পরিচ্ছন্নতা খুবই ভালো।',
    ],
    [
      'prv-mount-adora-akhalia',
      'মাউন্ট এডোরা হাসপাতাল (আখালিয়া, সিলেট)',
      'তাসনিম জাহান (নমুনা রিভিউ)',
      4,
      5,
      4,
      5,
      4,
      'সিলেটে দ্রুত অ্যাম্বুলেন্স',
      'সিলেটে জরুরি অ্যাম্বুলেন্স ও ২৪ ঘণ্টা ডাক্তার পাওয়া যায়, চিকিৎসা সেবাও আন্তরিক।',
    ],
  ];

  runInTransaction(() => {
    for (const s of seeds) {
      insert.run(...s);
    }
  });
}
