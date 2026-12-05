export type UserRole =
  | 'super_admin'
  | 'disaster_authority'
  | 'volunteer'
  | 'general_user'
  | 'relief_organization';

export interface AuthUser {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  is_verified: number;
  is_active: number;
  phone: string | null;
  region: string | null;
}

export interface Disaster {
  id: number;
  title: string;
  category: 'Flood' | 'Cyclone' | 'Earthquake' | 'Landslide' | 'Fire' | 'Storm' | 'Other';
  severity: 'Low' | 'Moderate' | 'High' | 'Critical';
  status: 'Monitoring' | 'Active' | 'Contained' | 'Resolved';
  description: string;
  affected_population: number;
  center_lat: number;
  center_lng: number;
  started_at: string;
  is_demo: number;
}

export interface DisasterArea {
  id: number;
  disaster_id: number;
  area_name: string;
  region_code: string;
  risk_level: string;
  estimated_affected: number;
  lat: number;
  lng: number;
  radius_km: number;
}

export interface Incident {
  id: number;
  title: string;
  description: string;
  category: string;
  location_name: string;
  lat: number;
  lng: number;
  image_data?: string | null;
  incident_time: string;
  assistance_needed?: string | null;
  status: 'Pending' | 'Under Review' | 'Verified' | 'Assigned' | 'In Progress' | 'Resolved' | 'Rejected';
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  reported_by?: number | null;
  reporter_name?: string | null;
  disaster_id?: number | null;
  is_demo: number;
  created_at?: string;
}

export interface Shelter {
  id: number;
  name: string;
  location_name: string;
  lat: number;
  lng: number;
  total_capacity: number;
  current_occupancy: number;
  food_available: number;
  water_available: number;
  medical_support: number;
  status: 'Open' | 'Near Capacity' | 'Full' | 'Standby' | 'Closed';
  is_demo: number;
}

export interface ResourceHub {
  id: number;
  resource_name: string;
  category: string;
  unit: string;
  quantity_available: number;
  warehouse_location: string;
  lat: number;
  lng: number;
  organization_name: string;
}

export interface VolunteerZone {
  region_zone: string;
  active_count: number;
  zone_lat: number;
  zone_lng: number;
}

export interface RiskAssessment {
  id: number;
  region_name: string;
  lat: number;
  lng: number;
  disaster_category: string;
  risk_score: number;
  risk_category: 'Low' | 'Moderate' | 'High' | 'Critical';
  factors: Record<string, number>;
  recommendations: string[];
  created_at: string;
}

export interface SimulationRecord {
  id: number;
  name: string;
  disaster_type: string;
  is_hypothetical: number;
  created_at: string;
  parameters: {
    disasterType: string;
    affectedPopulation: number;
    affectedAreas: number;
    shelterCapacity: number;
    availableFood: number;
    availableWater: number;
    availableMedicine: number;
    volunteerAvailability: number;
  };
  results: {
    isHypothetical: boolean;
    estimatedDisplaced: number;
    shelterCapacityGap: number;
    requiredFood72h: number;
    foodShortage: number;
    requiredWater72h: number;
    waterShortage: number;
    requiredMedicineKits: number;
    medicineShortage: number;
    requiredVolunteers: number;
    volunteerGap: number;
    severityIndex?: number;
    distributionProposal: string[];
  };
}

export interface AppNotification {
  id: number;
  user_id: number | null;
  target_role: string | null;
  title: string;
  message: string;
  category: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  is_read: number;
  created_at: string;
}

export interface PublicOverview {
  counts: {
    activeDisasters: number;
    verifiedIncidents: number;
    openShelters: number;
    availableBeds: number;
    availableVolunteers: number;
    verifiedOrganizations: number;
    totalResourceUnits: number;
  };
  disasters: Disaster[];
  areas: DisasterArea[];
  incidents: Incident[];
  shelters: Shelter[];
  resourceHubs: ResourceHub[];
  volunteerZones: VolunteerZone[];
  riskAssessments: RiskAssessment[];
  campaigns: Array<{
    id: number;
    title: string;
    target_amount: number;
    raised_amount: number;
    category: string;
    status: string;
    description: string;
    organization_name: string;
  }>;
}
