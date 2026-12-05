-- ResQGrid Relational Database Schema (MySQL 8.0+)
-- Intelligence. Coordination. Resilience.

CREATE DATABASE IF NOT EXISTS resqgrid CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE resqgrid;

-- 1. users
CREATE TABLE users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('super_admin', 'disaster_authority', 'volunteer', 'general_user', 'relief_organization') NOT NULL DEFAULT 'general_user',
  phone VARCHAR(40) NULL,
  region VARCHAR(120) NULL,
  is_verified TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role (role),
  INDEX idx_users_verified (is_verified)
) ENGINE=InnoDB;

-- 2. organizations
CREATE TABLE organizations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  name VARCHAR(160) NOT NULL,
  registration_number VARCHAR(80) NOT NULL UNIQUE,
  org_type ENUM('ngo', 'medical', 'logistics', 'municipal', 'international') NOT NULL DEFAULT 'ngo',
  contact_email VARCHAR(190) NOT NULL,
  verification_status ENUM('pending', 'verified', 'rejected') NOT NULL DEFAULT 'pending',
  verified_by BIGINT UNSIGNED NULL,
  description TEXT NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_org_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_org_verifier FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_org_status (verification_status)
) ENGINE=InnoDB;

-- 3. disasters
CREATE TABLE disasters (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  category ENUM('Flood', 'Cyclone', 'Earthquake', 'Landslide', 'Fire', 'Storm', 'Other') NOT NULL,
  severity ENUM('Low', 'Moderate', 'High', 'Critical') NOT NULL DEFAULT 'Moderate',
  status ENUM('Monitoring', 'Active', 'Contained', 'Resolved') NOT NULL DEFAULT 'Active',
  description TEXT NOT NULL,
  affected_population INT UNSIGNED NOT NULL DEFAULT 0,
  center_lat DECIMAL(10, 7) NOT NULL,
  center_lng DECIMAL(10, 7) NOT NULL,
  started_at DATETIME NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_disaster_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_disaster_status (status),
  INDEX idx_disaster_category (category)
) ENGINE=InnoDB;

-- 4. disaster_areas
CREATE TABLE disaster_areas (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  disaster_id BIGINT UNSIGNED NOT NULL,
  area_name VARCHAR(150) NOT NULL,
  region_code VARCHAR(40) NOT NULL,
  risk_level ENUM('Low', 'Moderate', 'High', 'Critical') NOT NULL DEFAULT 'Moderate',
  estimated_affected INT UNSIGNED NOT NULL DEFAULT 0,
  lat DECIMAL(10, 7) NOT NULL,
  lng DECIMAL(10, 7) NOT NULL,
  radius_km DECIMAL(6, 2) NOT NULL DEFAULT 5.00,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_area_disaster FOREIGN KEY (disaster_id) REFERENCES disasters(id) ON DELETE CASCADE,
  INDEX idx_area_disaster (disaster_id)
) ENGINE=InnoDB;

-- 5. incidents
CREATE TABLE incidents (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  category ENUM('Flood', 'Cyclone', 'Earthquake', 'Landslide', 'Fire', 'Storm', 'Other') NOT NULL,
  location_name VARCHAR(180) NOT NULL,
  lat DECIMAL(10, 7) NOT NULL,
  lng DECIMAL(10, 7) NOT NULL,
  image_data MEDIUMTEXT NULL,
  incident_time DATETIME NOT NULL,
  assistance_needed VARCHAR(255) NULL,
  status ENUM('Pending', 'Under Review', 'Verified', 'Assigned', 'In Progress', 'Resolved', 'Rejected') NOT NULL DEFAULT 'Pending',
  priority ENUM('Low', 'Medium', 'High', 'Critical') NOT NULL DEFAULT 'Medium',
  reported_by BIGINT UNSIGNED NULL,
  disaster_id BIGINT UNSIGNED NULL,
  verified_by BIGINT UNSIGNED NULL,
  ai_classification_json JSON NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_inc_reporter FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_inc_disaster FOREIGN KEY (disaster_id) REFERENCES disasters(id) ON DELETE SET NULL,
  CONSTRAINT fk_inc_verifier FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_inc_status (status),
  INDEX idx_inc_category (category)
) ENGINE=InnoDB;

-- 6. incident_updates
CREATE TABLE incident_updates (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  incident_id BIGINT UNSIGNED NOT NULL,
  updated_by BIGINT UNSIGNED NULL,
  previous_status VARCHAR(40) NOT NULL,
  new_status VARCHAR(40) NOT NULL,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_inc_upd_incident FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
  CONSTRAINT fk_inc_upd_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 7. shelters
CREATE TABLE shelters (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  location_name VARCHAR(180) NOT NULL,
  lat DECIMAL(10, 7) NOT NULL,
  lng DECIMAL(10, 7) NOT NULL,
  total_capacity INT UNSIGNED NOT NULL,
  current_occupancy INT UNSIGNED NOT NULL DEFAULT 0,
  food_available TINYINT(1) NOT NULL DEFAULT 1,
  water_available TINYINT(1) NOT NULL DEFAULT 1,
  medical_support TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('Open', 'Near Capacity', 'Full', 'Standby', 'Closed') NOT NULL DEFAULT 'Open',
  managed_by BIGINT UNSIGNED NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_shelter_manager FOREIGN KEY (managed_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_shelter_status (status)
) ENGINE=InnoDB;

-- 8. shelter_occupancy
CREATE TABLE shelter_occupancy (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  shelter_id BIGINT UNSIGNED NOT NULL,
  recorded_by BIGINT UNSIGNED NULL,
  occupancy_count INT UNSIGNED NOT NULL,
  notes VARCHAR(255) NULL,
  recorded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_occ_shelter FOREIGN KEY (shelter_id) REFERENCES shelters(id) ON DELETE CASCADE,
  CONSTRAINT fk_occ_user FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 9. volunteers
CREATE TABLE volunteers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL UNIQUE,
  skills_json JSON NOT NULL,
  availability_status ENUM('Available', 'Deployed', 'Unavailable') NOT NULL DEFAULT 'Available',
  approx_lat DECIMAL(10, 7) NULL,
  approx_lng DECIMAL(10, 7) NULL,
  region_zone VARCHAR(120) NULL,
  completed_tasks_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_vol_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 10. volunteer_tasks
CREATE TABLE volunteer_tasks (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  volunteer_id BIGINT UNSIGNED NOT NULL,
  incident_id BIGINT UNSIGNED NULL,
  disaster_id BIGINT UNSIGNED NULL,
  assigned_by BIGINT UNSIGNED NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  location_name VARCHAR(160) NOT NULL,
  status ENUM('Assigned', 'Accepted', 'Declined', 'In Progress', 'Completed', 'Verified') NOT NULL DEFAULT 'Assigned',
  progress_percent TINYINT UNSIGNED NOT NULL DEFAULT 0,
  notes TEXT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  CONSTRAINT fk_task_vol FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE,
  CONSTRAINT fk_task_inc FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE SET NULL,
  CONSTRAINT fk_task_dis FOREIGN KEY (disaster_id) REFERENCES disasters(id) ON DELETE SET NULL,
  CONSTRAINT fk_task_assigner FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_task_status (status)
) ENGINE=InnoDB;

-- 11. resources
CREATE TABLE resources (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(140) NOT NULL UNIQUE,
  category ENUM('Food', 'Drinking Water', 'Medicine', 'Clothing', 'Hygiene Kits', 'Emergency Supplies') NOT NULL,
  unit VARCHAR(40) NOT NULL,
  min_threshold INT UNSIGNED NOT NULL DEFAULT 100,
  description VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 12. inventory
CREATE TABLE inventory (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  resource_id BIGINT UNSIGNED NOT NULL,
  organization_id BIGINT UNSIGNED NOT NULL,
  quantity_available INT UNSIGNED NOT NULL DEFAULT 0,
  warehouse_location VARCHAR(160) NOT NULL,
  lat DECIMAL(10, 7) NOT NULL,
  lng DECIMAL(10, 7) NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_resource_org (resource_id, organization_id),
  CONSTRAINT fk_inv_resource FOREIGN KEY (resource_id) REFERENCES resources(id) ON DELETE CASCADE,
  CONSTRAINT fk_inv_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 13. resource_requests
CREATE TABLE resource_requests (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  requester_id BIGINT UNSIGNED NULL,
  disaster_id BIGINT UNSIGNED NULL,
  shelter_id BIGINT UNSIGNED NULL,
  resource_id BIGINT UNSIGNED NOT NULL,
  quantity_requested INT UNSIGNED NOT NULL,
  urgency ENUM('Standard', 'Elevated', 'Urgent', 'Critical') NOT NULL DEFAULT 'Elevated',
  status ENUM('Pending', 'Approved', 'Allocated', 'Delivered', 'Rejected') NOT NULL DEFAULT 'Pending',
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_req_user FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_req_disaster FOREIGN KEY (disaster_id) REFERENCES disasters(id) ON DELETE SET NULL,
  CONSTRAINT fk_req_shelter FOREIGN KEY (shelter_id) REFERENCES shelters(id) ON DELETE SET NULL,
  CONSTRAINT fk_req_resource FOREIGN KEY (resource_id) REFERENCES resources(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 14. resource_allocations
CREATE TABLE resource_allocations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_id BIGINT UNSIGNED NOT NULL UNIQUE,
  inventory_id BIGINT UNSIGNED NOT NULL,
  allocated_by BIGINT UNSIGNED NULL,
  quantity_allocated INT UNSIGNED NOT NULL,
  destination_name VARCHAR(160) NOT NULL,
  distribution_status ENUM('Scheduled', 'In Transit', 'Delivered') NOT NULL DEFAULT 'Scheduled',
  distributed_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_alloc_req FOREIGN KEY (request_id) REFERENCES resource_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_alloc_inv FOREIGN KEY (inventory_id) REFERENCES inventory(id) ON DELETE RESTRICT,
  CONSTRAINT fk_alloc_user FOREIGN KEY (allocated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 15. simulations
CREATE TABLE simulations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(180) NOT NULL,
  disaster_type ENUM('Flood', 'Cyclone', 'Earthquake', 'Landslide', 'Fire', 'Storm', 'Other') NOT NULL,
  parameters_json JSON NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  is_hypothetical TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sim_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 16. simulation_results
CREATE TABLE simulation_results (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  simulation_id BIGINT UNSIGNED NOT NULL,
  results_json JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sim_res FOREIGN KEY (simulation_id) REFERENCES simulations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 17. risk_assessments
CREATE TABLE risk_assessments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  region_name VARCHAR(160) NOT NULL,
  lat DECIMAL(10, 7) NOT NULL,
  lng DECIMAL(10, 7) NOT NULL,
  disaster_category ENUM('Flood', 'Cyclone', 'Earthquake', 'Landslide', 'Fire', 'Storm', 'Other') NOT NULL,
  risk_score DECIMAL(5, 2) NOT NULL,
  risk_category ENUM('Low', 'Moderate', 'High', 'Critical') NOT NULL,
  factors_json JSON NOT NULL,
  recommendations_json JSON NOT NULL,
  assessed_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_risk_user FOREIGN KEY (assessed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 18. notifications
CREATE TABLE notifications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  target_role VARCHAR(40) NULL,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'system',
  severity ENUM('info', 'warning', 'critical', 'success') NOT NULL DEFAULT 'info',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_notif_user (user_id, is_read),
  INDEX idx_notif_role (target_role)
) ENGINE=InnoDB;

-- 19. audit_logs
CREATE TABLE audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  action VARCHAR(120) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id VARCHAR(80) NULL,
  details_json JSON NULL,
  ip_address VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_audit_action (action),
  INDEX idx_audit_created (created_at)
) ENGINE=InnoDB;
