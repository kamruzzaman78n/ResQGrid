import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  BrainCircuit,
  Building2,
  ClipboardCheck,
  FileWarning,
  HeartPulse,
  Home,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  Package,
  PhoneCall,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import { CATEGORY_BN, ROLE_BN, SEVERITY_BN, STATUS_BN, formatBnNumber, labelBn } from '../lib/bnLabels';
import { formatDistanceBn, haversineKm, type UserLocationContext } from '../lib/location';
import { BANGLADESH_HOSPITALS, type HospitalEntry } from '../data/emergencyDirectory';
import type {
  AppNotification,
  AuthUser,
  Disaster,
  Incident,
  PublicOverview,
  Shelter,
} from '../types';
import { DisasterMap, type MapFocusTarget } from './DisasterMap';
import { EmergencyHotlinesAndHospitalsSection } from './EmergencyHotlinesAndHospitalsSection';
import { FirstAidAndGeminiSection } from './FirstAidAndGeminiSection';
import { LocationContextBar } from './LocationContextBar';
import { ProjectZipButton } from './ProjectZipButton';
import { ThemeToggle } from './ThemeToggle';
import { PWAInstallButton } from './PWAInstallButton';
import { SimulationAndRiskPanel } from './modules/SimulationAndRiskPanel';
import { AIIntelligencePanel } from './modules/AIIntelligencePanel';
import { AnalyticsPanel } from './modules/AnalyticsPanel';

interface DashboardWorkspaceProps {
  user: AuthUser;
  overview: PublicOverview | null;
  isDark: boolean;
  onToggleTheme: () => void;
  onUserUpdate: (u: AuthUser) => void;
  onRefreshPublic: () => Promise<void>;
  onLogout: () => void;
  userLocation?: UserLocationContext | null;
  locationLocating?: boolean;
  locationError?: string | null;
  onRefreshGps?: () => void;
  onSelectPresetLocation?: (presetId: string) => void | Promise<void>;
  onSearchCustomLocation?: (query: string) => Promise<boolean>;
  onSyncMapLocation?: (loc: UserLocationContext) => void;
}

type NavTab =
  | 'overview'
  | 'map'
  | 'hotlines'
  | 'first-aid'
  | 'disasters'
  | 'incidents'
  | 'shelters'
  | 'volunteers'
  | 'resources'
  | 'simulation'
  | 'ai'
  | 'analytics'
  | 'admin'
  | 'notifications'
  | 'profile';

const TAB_LABEL_BN: Record<NavTab, string> = {
  overview: 'ড্যাশবোর্ড',
  map: 'লাইভ জিআইএস ম্যাপ',
  hotlines: 'হটলাইন ও হাসপাতাল',
  'first-aid': 'প্রাথমিক চিকিৎসা ও জিমিনি',
  disasters: 'দুর্যোগ ব্যবস্থাপনা',
  incidents: 'ঘটনা ও রিপোর্ট',
  shelters: 'আশ্রয়কেন্দ্র',
  volunteers: 'স্বেচ্ছাসেবক',
  resources: 'ত্রাণ ও সহায়তা',
  simulation: 'সিমুলেশন ও ঝুঁকি',
  ai: 'এআই বুদ্ধিমত্তা',
  analytics: 'পরিসংখ্যান',
  admin: 'প্রশাসন',
  notifications: 'বিজ্ঞপ্তি',
  profile: 'অ্যাকাউন্ট সেটিংস',
};

interface ResourceOverviewResponse {
  resources: Array<{ id: number; name: string; category: string; unit: string; min_threshold: number }>;
  inventory: Array<{
    id: number;
    resource_id: number;
    organization_id: number;
    resource_name: string;
    category: string;
    unit: string;
    min_threshold: number;
    quantity_available: number;
    warehouse_location: string;
    organization_name: string;
  }>;
  requests: Array<{
    id: number;
    resource_id: number;
    resource_name: string;
    unit: string;
    quantity_requested: number;
    urgency: string;
    status: string;
    requester_name: string | null;
    shelter_name: string | null;
    disaster_title: string | null;
    notes: string | null;
  }>;
  allocations: Array<{
    id: number;
    request_id: number;
    resource_name: string;
    unit: string;
    quantity_allocated: number;
    destination_name: string;
    distribution_status: string;
    source_organization: string;
    created_at: string;
  }>;
  myOrganization: {
    id: number;
    name: string;
    registration_number: string;
    verification_status: string;
  } | null;
  campaigns: Array<{
    id: number;
    title: string;
    target_amount: number;
    raised_amount: number;
    category: string;
    status: string;
    organization_name?: string;
  }>;
}

export const DashboardWorkspace: React.FC<DashboardWorkspaceProps> = ({
  user,
  overview,
  isDark,
  onToggleTheme,
  onUserUpdate,
  onRefreshPublic,
  onLogout,
  userLocation = null,
  locationLocating = false,
  locationError = null,
  onRefreshGps,
  onSelectPresetLocation,
  onSearchCustomLocation,
  onSyncMapLocation,
}) => {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mapFocusTarget, setMapFocusTarget] = useState<MapFocusTarget | null>(null);

  const handleFocusHospital = (hospital: HospitalEntry, showRoute = false) => {
    setMapFocusTarget((prev) => ({
      lat: hospital.lat,
      lng: hospital.lng,
      zoom: showRoute ? 14 : 16,
      label: hospital.name,
      showRoute,
      seq: (prev?.seq || 0) + 1,
    }));
    setActiveTab('map');
  };

  // Module states
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [disasters, setDisasters] = useState<Disaster[]>([]);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [resourceData, setResourceData] = useState<ResourceOverviewResponse | null>(null);

  // Volunteer states
  const [volProfile, setVolProfile] = useState<{
    id: number;
    skills: string[];
    availability_status: string;
    region_zone: string;
    completed_tasks_count: number;
  } | null>(null);
  const [volList, setVolList] = useState<Array<{ id: number; full_name: string; skills: string[]; availability_status: string; region_zone: string }>>([]);
  const [volTasks, setVolTasks] = useState<
    Array<{
      id: number;
      title: string;
      description: string;
      location_name: string;
      status: string;
      progress_percent: number;
      volunteer_name?: string;
      notes?: string;
    }>
  >([]);

  // Admin states
  const [adminData, setAdminData] = useState<{
    stats: Record<string, number>;
    users: Array<AuthUser & { created_at: string }>;
    organizations: Array<{
      id: number;
      name: string;
      registration_number: string;
      org_type: string;
      contact_email: string;
      verification_status: string;
    }>;
    auditLogs: Array<{
      id: number;
      action: string;
      entity_type: string;
      entity_id: string | null;
      actor_name: string | null;
      created_at: string;
    }>;
  } | null>(null);

  const [detectedLocation, setDetectedLocation] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(null);

  const activeLocLabel = userLocation
    ? `${userLocation.placeName}${userLocation.address ? ` — ${userLocation.address}` : ''}`
    : detectedLocation?.label || null;

  // Forms
  const [incForm, setIncForm] = useState({
    title: '',
    category: 'Flood',
    locationName: '',
    lat: '23.6850',
    lng: '90.3563',
    assistanceNeeded: '',
    priority: 'High',
    description: '',
    imageData: '',
  });

  // Sync user's active location into report forms whenever userLocation changes
  useEffect(() => {
    if (!userLocation) return;
    setDetectedLocation({
      lat: userLocation.lat,
      lng: userLocation.lng,
      label: `${userLocation.placeName}${userLocation.address ? ` — ${userLocation.address}` : ''}`,
    });
    setIncForm((prev) => ({
      ...prev,
      lat: userLocation.lat.toFixed(5),
      lng: userLocation.lng.toFixed(5),
      locationName: `${userLocation.placeName} (${userLocation.shortArea})`,
    }));
  }, [userLocation]);

  const [disForm, setDisForm] = useState({
    title: '',
    category: 'Flood',
    severity: 'High',
    status: 'Active',
    affectedPopulation: '5000',
    centerLat: '22.35',
    centerLng: '91.80',
    areaName: '',
    regionCode: 'WARD-01',
    description: '',
  });

  const [shelterForm, setShelterForm] = useState({
    name: '',
    locationName: '',
    lat: '22.33',
    lng: '91.81',
    totalCapacity: '300',
    currentOccupancy: '0',
    foodAvailable: true,
    waterAvailable: true,
    medicalSupport: true,
  });

  const [reqForm, setReqForm] = useState({
    resourceId: '',
    shelterId: '',
    quantityRequested: '100',
    urgency: 'Elevated',
    notes: '',
  });

  const [allocForm, setAllocForm] = useState({
    requestId: '',
    inventoryId: '',
    quantityAllocated: '100',
    destinationName: '',
  });

  const [invForm, setInvForm] = useState({
    resourceId: '',
    newResourceName: '',
    newResourceCategory: 'Food',
    newResourceUnit: 'প্যাকেট',
    quantityAvailable: '500',
    warehouseLocation: '',
  });

  const [campForm, setCampForm] = useState({
    title: '',
    targetAmount: '25000',
    category: 'বিশুদ্ধ পানীয় জল',
    description: '',
  });

  const [taskForm, setTaskForm] = useState({
    volunteerId: '',
    title: '',
    locationName: '',
    description: '',
  });

  const [broadcastForm, setBroadcastForm] = useState({
    targetRole: 'all',
    title: '',
    message: '',
    severity: 'info',
  });

  const [profileForm, setProfileForm] = useState({
    fullName: user.full_name,
    phone: user.phone || '',
    region: user.region || '',
  });
  const [passForm, setPassForm] = useState({ currentPassword: '', newPassword: '' });

  const loadWorkspace = useCallback(async () => {
    try {
      const [incRes, disRes, sheltRes, notifRes, resRes] = await Promise.all([
        apiRequest<{ incidents: Incident[] }>('/api/incidents'),
        apiRequest<{ disasters: Disaster[] }>('/api/disasters'),
        apiRequest<{ shelters: Shelter[] }>('/api/shelters'),
        apiRequest<{ notifications: AppNotification[] }>('/api/notifications'),
        apiRequest<ResourceOverviewResponse>('/api/resources/overview'),
      ]);
      setIncidents(incRes.incidents);
      setDisasters(disRes.disasters);
      setShelters(sheltRes.shelters);
      setNotifications(notifRes.notifications);
      setResourceData(resRes);

      if (user.role === 'volunteer' || user.role === 'disaster_authority' || user.role === 'super_admin') {
        const vRes = await apiRequest<{
          profile?: typeof volProfile;
          volunteers?: typeof volList;
          tasks: typeof volTasks;
        }>('/api/volunteers');
        if (vRes.profile) setVolProfile(vRes.profile);
        if (vRes.volunteers) setVolList(vRes.volunteers);
        setVolTasks(vRes.tasks || []);
      }

      if (user.role === 'super_admin') {
        const adm = await apiRequest<NonNullable<typeof adminData>>('/api/admin/overview');
        setAdminData(adm);
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }, [user.role]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Real-time AJAX polling for notifications every 20 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      apiRequest<{ notifications: AppNotification[] }>('/api/notifications')
        .then((res) => setNotifications(res.notifications))
        .catch(() => {});
    }, 20000);
    return () => clearInterval(timer);
  }, []);

  const flashSuccess = (msg: string) => {
    setErrorMsg(null);
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(null), 5000);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_800_000) {
      setErrorMsg('ছবির আকার ১.৮ মেগাবাইটের কম হতে হবে।');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setIncForm((prev) => ({ ...prev, imageData: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ id: number; potentialDuplicates: Array<{ id: number; title: string }> }>(
        '/api/incidents',
        {
          method: 'POST',
          body: JSON.stringify(incForm),
        }
      );
      const dupNote =
        res.potentialDuplicates?.length > 0
          ? ` কাছাকাছি সম্ভাব্য একই ধরনের রিপোর্ট শনাক্ত হয়েছে (#${formatBnNumber(res.potentialDuplicates[0].id)}: ${res.potentialDuplicates[0].title})।`
          : '';
      flashSuccess(`ঘটনা রিপোর্ট #${formatBnNumber(res.id)} পর্যালোচনার জন্য জমা হয়েছে।${dupNote}`);
      setIncForm({
        title: '',
        category: 'Flood',
        locationName: '',
        lat: '22.3569',
        lng: '91.7832',
        assistanceNeeded: '',
        priority: 'High',
        description: '',
        imageData: '',
      });
      await Promise.all([loadWorkspace(), onRefreshPublic()]);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleUpdateIncidentStatus = async (id: number, status: string) => {
    setErrorMsg(null);
    try {
      await apiRequest(`/api/incidents/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      flashSuccess(`ঘটনা #${formatBnNumber(id)}-এর অবস্থা '${labelBn(STATUS_BN, status)}' হিসেবে হালনাগাদ হয়েছে।`);
      await Promise.all([loadWorkspace(), onRefreshPublic()]);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleCreateDisaster = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await apiRequest('/api/disasters', {
        method: 'POST',
        body: JSON.stringify({
          ...disForm,
          affectedPopulation: Number(disForm.affectedPopulation),
          centerLat: Number(disForm.centerLat),
          centerLng: Number(disForm.centerLng),
        }),
      });
      flashSuccess('দুর্যোগ তথ্য নথিভুক্ত হয়েছে এবং সতর্কবার্তা প্রচার করা হয়েছে।');
      setDisForm((prev) => ({ ...prev, title: '', areaName: '', description: '' }));
      await Promise.all([loadWorkspace(), onRefreshPublic()]);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleCreateShelter = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await apiRequest('/api/shelters', {
        method: 'POST',
        body: JSON.stringify({
          ...shelterForm,
          lat: Number(shelterForm.lat),
          lng: Number(shelterForm.lng),
          totalCapacity: Number(shelterForm.totalCapacity),
          currentOccupancy: Number(shelterForm.currentOccupancy),
        }),
      });
      flashSuccess('নতুন আশ্রয়কেন্দ্র লাইভ ম্যাপে যুক্ত হয়েছে।');
      setShelterForm((prev) => ({ ...prev, name: '', locationName: '' }));
      await Promise.all([loadWorkspace(), onRefreshPublic()]);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleAdjustOccupancy = async (s: Shelter, delta: number) => {
    const next = Math.max(0, Math.min(s.total_capacity, s.current_occupancy + delta));
    try {
      await apiRequest(`/api/shelters/${s.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ currentOccupancy: next }),
      });
      await Promise.all([loadWorkspace(), onRefreshPublic()]);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleRequestResource = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await apiRequest('/api/resources/requests', {
        method: 'POST',
        body: JSON.stringify({
          resourceId: Number(reqForm.resourceId || resourceData?.resources[0]?.id),
          shelterId: reqForm.shelterId ? Number(reqForm.shelterId) : null,
          quantityRequested: Number(reqForm.quantityRequested),
          urgency: reqForm.urgency,
          notes: reqForm.notes,
        }),
      });
      flashSuccess('ত্রাণ ও সহায়তার আবেদন সফলভাবে জমা হয়েছে।');
      setReqForm((prev) => ({ ...prev, notes: '' }));
      await loadWorkspace();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleAllocateResource = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await apiRequest('/api/resources/allocate', {
        method: 'POST',
        body: JSON.stringify({
          requestId: Number(allocForm.requestId),
          inventoryId: Number(allocForm.inventoryId),
          quantityAllocated: Number(allocForm.quantityAllocated),
          destinationName: allocForm.destinationName,
        }),
      });
      flashSuccess('সুরক্ষিত ইনভেন্টরি লেনদেনের মাধ্যমে ত্রাণ বরাদ্দ সম্পন্ন হয়েছে।');
      setAllocForm({ requestId: '', inventoryId: '', quantityAllocated: '100', destinationName: '' });
      await Promise.all([loadWorkspace(), onRefreshPublic()]);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleUpsertInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await apiRequest('/api/resources/inventory', {
        method: 'POST',
        body: JSON.stringify({
          resourceId: invForm.resourceId ? Number(invForm.resourceId) : null,
          newResourceName: invForm.newResourceName,
          newResourceCategory: invForm.newResourceCategory,
          newResourceUnit: invForm.newResourceUnit,
          quantityAvailable: Number(invForm.quantityAvailable),
          warehouseLocation: invForm.warehouseLocation,
        }),
      });
      flashSuccess('গুদামের মজুদ তথ্য হালনাগাদ হয়েছে।');
      setInvForm((prev) => ({ ...prev, newResourceName: '', warehouseLocation: '' }));
      await Promise.all([loadWorkspace(), onRefreshPublic()]);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await apiRequest('/api/resources/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          ...campForm,
          targetAmount: Number(campForm.targetAmount),
        }),
      });
      flashSuccess('সহায়তা তহবিল ও অনুদান ক্যাম্পেইন চালু হয়েছে।');
      setCampForm((prev) => ({ ...prev, title: '', description: '' }));
      await Promise.all([loadWorkspace(), onRefreshPublic()]);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleAssignTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await apiRequest('/api/volunteers/tasks', {
        method: 'POST',
        body: JSON.stringify({
          volunteerId: Number(taskForm.volunteerId || volList[0]?.id),
          title: taskForm.title,
          locationName: taskForm.locationName,
          description: taskForm.description,
        }),
      });
      flashSuccess('স্বেচ্ছাসেবককে দায়িত্ব অর্পণ করা হয়েছে।');
      setTaskForm({ volunteerId: '', title: '', locationName: '', description: '' });
      await loadWorkspace();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleUpdateTask = async (taskId: number, status: string, progressPercent?: number) => {
    setErrorMsg(null);
    try {
      await apiRequest(`/api/volunteers/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, progressPercent }),
      });
      flashSuccess(`কাজ #${formatBnNumber(taskId)}-এর অবস্থা '${labelBn(STATUS_BN, status)}' হিসেবে হালনাগাদ হয়েছে।`);
      await loadWorkspace();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: TAB_LABEL_BN.overview, icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'map', label: TAB_LABEL_BN.map, icon: <MapIcon className="h-4 w-4" /> },
    { id: 'hotlines', label: TAB_LABEL_BN.hotlines, icon: <PhoneCall className="h-4 w-4" /> },
    { id: 'first-aid', label: TAB_LABEL_BN['first-aid'], icon: <HeartPulse className="h-4 w-4" /> },
    { id: 'incidents', label: TAB_LABEL_BN.incidents, icon: <FileWarning className="h-4 w-4" /> },
    { id: 'shelters', label: TAB_LABEL_BN.shelters, icon: <Home className="h-4 w-4" /> },
    { id: 'resources', label: TAB_LABEL_BN.resources, icon: <Package className="h-4 w-4" /> },
    ...(user.role === 'super_admin' || user.role === 'disaster_authority'
      ? [{ id: 'disasters' as NavTab, label: TAB_LABEL_BN.disasters, icon: <Activity className="h-4 w-4" /> }]
      : []),
    ...(user.role === 'volunteer' || user.role === 'disaster_authority' || user.role === 'super_admin'
      ? [{ id: 'volunteers' as NavTab, label: TAB_LABEL_BN.volunteers, icon: <Users className="h-4 w-4" /> }]
      : []),
    ...(user.role === 'super_admin' || user.role === 'disaster_authority'
      ? [{ id: 'simulation' as NavTab, label: TAB_LABEL_BN.simulation, icon: <ClipboardCheck className="h-4 w-4" /> }]
      : []),
    { id: 'ai', label: TAB_LABEL_BN.ai, icon: <BrainCircuit className="h-4 w-4" /> },
    ...(user.role === 'super_admin' || user.role === 'disaster_authority' || user.role === 'relief_organization'
      ? [{ id: 'analytics' as NavTab, label: TAB_LABEL_BN.analytics, icon: <Building2 className="h-4 w-4" /> }]
      : []),
    ...(user.role === 'super_admin'
      ? [{ id: 'admin' as NavTab, label: TAB_LABEL_BN.admin, icon: <ShieldCheck className="h-4 w-4" /> }]
      : []),
    { id: 'notifications', label: `${TAB_LABEL_BN.notifications} (${formatBnNumber(unreadCount)})`, icon: <Bell className="h-4 w-4" /> },
    { id: 'profile', label: TAB_LABEL_BN.profile, icon: <Settings className="h-4 w-4" /> },
  ];

  const roleLabel = labelBn(ROLE_BN, user.role);

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-[#F8FAFC]">
      {/* Sidebar (Desktop fixed, Mobile drawer) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] flex flex-col transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 dark:border-slate-800">
          <span className="text-lg font-bold tracking-tight">ResQGrid</span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-slate-500"
            aria-label="মেনু বন্ধ করুন"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs">
          <p className="font-semibold text-slate-900 dark:text-white truncate">{user.full_name}</p>
          <p className="text-slate-500 dark:text-slate-400 truncate">
            {roleLabel} · {user.is_verified ? 'যাচাইকৃত' : 'অনুমোদনের অপেক্ষায়'}
          </p>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                activeTab === item.id
                  ? 'bg-[#12B8A6]/15 text-[#12B8A6] font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#172338]'
              }`}
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <button
            type="button"
            onClick={() => {
              apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
              setAuthToken(null);
              onLogout();
            }}
            className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            লগআউট করুন
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg border border-slate-300 dark:border-slate-700 p-2"
              aria-label="মেনু খুলুন"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 truncate">
              {roleLabel} <span aria-hidden="true">/</span>{' '}
              <span className="text-slate-900 dark:text-white font-semibold">{TAB_LABEL_BN[activeTab]}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeLocLabel && (
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                title={activeLocLabel}
                className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-[#12B8A6]/40 bg-[#12B8A6]/10 px-2.5 py-1 text-xs font-medium text-[#0e9485] dark:text-[#12B8A6] max-w-[260px] truncate cursor-pointer hover:bg-[#12B8A6]/20"
              >
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{userLocation ? userLocation.shortArea : activeLocLabel}</span>
              </button>
            )}
            <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />
            <PWAInstallButton />
            <ProjectZipButton compact />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {!user.is_verified && (user.role === 'disaster_authority' || user.role === 'relief_organization') && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
              আপনার {roleLabel} অ্যাকাউন্টটি বর্তমানে সুপার অ্যাডমিনের যাচাইয়ের অপেক্ষায় রয়েছে। আপনি ড্যাশবোর্ড দেখতে পারবেন; অনুমোদন পাওয়ার সাথে সাথেই পূর্ণ কার্যক্রম চালু হবে।
            </div>
          )}

          {bannerMsg && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300">
              {bannerMsg}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {onRefreshGps && onSelectPresetLocation && onSearchCustomLocation && (
            <LocationContextBar
              compact
              location={userLocation}
              locating={locationLocating}
              locationError={locationError}
              onRefreshGps={onRefreshGps}
              onSelectPreset={onSelectPresetLocation}
              onSearchPlace={onSearchCustomLocation}
            />
          )}

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {userLocation && (() => {
                const nearestShelter = [...shelters]
                  .map((s) => ({
                    ...s,
                    available: Math.max(0, s.total_capacity - s.current_occupancy),
                    distanceKm: haversineKm(userLocation.lat, userLocation.lng, s.lat, s.lng),
                  }))
                  .sort((a, b) => a.distanceKm - b.distanceKm)[0];

                const mergedHospList = [
                  ...BANGLADESH_HOSPITALS.map((h) => ({
                    ...h,
                    distanceKm: haversineKm(userLocation.lat, userLocation.lng, h.lat, h.lng),
                  })),
                  ...(userLocation.nearbyHospitals || []).map((h) => ({
                    ...h,
                    distanceKm: haversineKm(userLocation.lat, userLocation.lng, h.lat, h.lng),
                  })),
                ].sort((a, b) => a.distanceKm - b.distanceKm);

                const nearestGovHosp = mergedHospList.find((h) => h.type === 'government');
                const nearestAnyHosp = mergedHospList[0];

                return (
                  <div className="rounded-2xl border border-[#12B8A6]/35 bg-white dark:bg-[#111B2E] p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                        {userLocation.shortArea}-এর আশেপাশে আপনার তাৎক্ষণিক তথ্য ও সহায়তা
                      </h2>
                      <span className="text-xs font-semibold text-[#12B8A6]">
                        বর্তমান অবস্থান অনুযায়ী স্বয়ংক্রিয়ভাবে সমন্বিত
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/5 p-3.5 space-y-1.5">
                        <p className="font-bold text-emerald-700 dark:text-[#4ADE80]">সবচেয়ে কাছের আশ্রয়কেন্দ্র</p>
                        {nearestShelter ? (
                          <>
                            <p className="font-semibold text-slate-900 dark:text-white">{nearestShelter.name}</p>
                            <p className="text-slate-600 dark:text-slate-300">
                              {formatDistanceBn(nearestShelter.distanceKm)} দূরে · {formatBnNumber(nearestShelter.available)} জন ফাঁকা
                            </p>
                            <button
                              type="button"
                              onClick={() => setActiveTab('shelters')}
                              className="text-[11px] font-bold text-emerald-700 dark:text-[#4ADE80] hover:underline cursor-pointer"
                            >
                              সব আশ্রয়কেন্দ্র দেখুন →
                            </button>
                          </>
                        ) : (
                          <p className="text-slate-500">আশ্রয়কেন্দ্রের তথ্য লোড হচ্ছে...</p>
                        )}
                      </div>

                      <div className="rounded-xl border border-sky-500/35 bg-sky-500/5 p-3.5 space-y-1.5">
                        <p className="font-bold text-sky-700 dark:text-sky-300">সবচেয়ে কাছের সরকারি হাসপাতাল</p>
                        {nearestGovHosp ? (
                          <>
                            <p className="font-semibold text-slate-900 dark:text-white">{nearestGovHosp.name}</p>
                            <p className="font-mono text-slate-600 dark:text-slate-300">
                              {formatDistanceBn(nearestGovHosp.distanceKm)} দূরে · হটলাইন: {nearestGovHosp.hotline}
                            </p>
                            <div className="flex items-center gap-3">
                              <a href={nearestGovHosp.telHref} className="font-bold text-sky-700 dark:text-sky-300 hover:underline">
                                📞 কল করুন
                              </a>
                              <button
                                type="button"
                                onClick={() => handleFocusHospital(nearestGovHosp, true)}
                                className="font-bold text-[#12B8A6] hover:underline cursor-pointer"
                              >
                                ম্যাপ রুট →
                              </button>
                            </div>
                          </>
                        ) : null}
                      </div>

                      <div className="rounded-xl border border-purple-500/35 bg-purple-500/5 p-3.5 space-y-1.5">
                        <p className="font-bold text-purple-700 dark:text-purple-300">নিকটতম যেকোনো হাসপাতাল</p>
                        {nearestAnyHosp ? (
                          <>
                            <p className="font-semibold text-slate-900 dark:text-white">{nearestAnyHosp.name}</p>
                            <p className="font-mono text-slate-600 dark:text-slate-300">
                              {formatDistanceBn(nearestAnyHosp.distanceKm)} দূরে · {nearestAnyHosp.hotline}
                            </p>
                            <button
                              type="button"
                              onClick={() => setActiveTab('hotlines')}
                              className="text-[11px] font-bold text-purple-700 dark:text-purple-300 hover:underline cursor-pointer"
                            >
                              আশেপাশের সব হাসপাতাল দেখুন →
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">সক্রিয় দুর্যোগ</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums">
                    {formatBnNumber(disasters.filter((d) => d.status === 'Active' || d.status === 'Monitoring').length)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">ঘটনা রিপোর্ট</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums">{formatBnNumber(incidents.length)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">আশ্রয়কেন্দ্রে খালি আসন</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#22C55E]">
                    {formatBnNumber(
                      shelters.reduce((acc, s) => acc + Math.max(0, s.total_capacity - s.current_occupancy), 0)
                    )}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">অপঠিত সতর্কবার্তা</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#38BDF8]">
                    {formatBnNumber(unreadCount)}
                  </p>
                </div>
              </div>

              {/* Role-Specific Quick Summary */}
              {user.role === 'volunteer' && volProfile && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="font-bold">
                      স্বেচ্ছাসেবক অবস্থান: {labelBn(STATUS_BN, volProfile.availability_status)}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      দক্ষতা: {volProfile.skills.join(', ')} · সম্পন্ন কাজ: {formatBnNumber(volProfile.completed_tasks_count)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {(['Available', 'Deployed', 'Unavailable'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={async () => {
                          await apiRequest('/api/volunteers/me', {
                            method: 'PUT',
                            body: JSON.stringify({ availabilityStatus: st }),
                          });
                          flashSuccess(`আপনার অবস্থান '${labelBn(STATUS_BN, st)}'-এ পরিবর্তন করা হয়েছে।`);
                          await loadWorkspace();
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                          volProfile.availability_status === st
                            ? 'bg-[#12B8A6] text-[#0B1120] font-semibold'
                            : 'border border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {labelBn(STATUS_BN, st)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <DisasterMap
                disasters={disasters}
                areas={overview?.areas || []}
                incidents={incidents}
                shelters={shelters}
                resourceHubs={overview?.resourceHubs || []}
                volunteerZones={overview?.volunteerZones || []}
                isDark={isDark}
                heightClass="h-[360px]"
                focusTarget={mapFocusTarget}
                externalLocation={userLocation}
                onLocationContextChange={onSyncMapLocation}
                onLocationDetected={(loc) => {
                  setDetectedLocation(loc);
                  setIncForm((prev) => ({
                    ...prev,
                    lat: loc.lat.toFixed(5),
                    lng: loc.lng.toFixed(5),
                    locationName: loc.label,
                  }));
                }}
              />
            </div>
          )}

          {/* LIVE MAP TAB */}
          {activeTab === 'map' && (
            <DisasterMap
              disasters={disasters}
              areas={overview?.areas || []}
              incidents={incidents}
              shelters={shelters}
              resourceHubs={overview?.resourceHubs || []}
              volunteerZones={overview?.volunteerZones || []}
              isDark={isDark}
              heightClass="h-[540px]"
              focusTarget={mapFocusTarget}
              externalLocation={userLocation}
              onLocationContextChange={onSyncMapLocation}
              onLocationDetected={(loc) => {
                setDetectedLocation(loc);
                setIncForm((prev) => ({
                  ...prev,
                  lat: loc.lat.toFixed(5),
                  lng: loc.lng.toFixed(5),
                  locationName: loc.label,
                }));
              }}
            />
          )}

          {/* EMERGENCY HOTLINES & HOSPITALS TAB */}
          {activeTab === 'hotlines' && (
            <EmergencyHotlinesAndHospitalsSection
              compact
              onFocusHospital={handleFocusHospital}
              userLocation={userLocation}
            />
          )}

          {/* FIRST AID, DISEASES & GEMINI AI TAB */}
          {activeTab === 'first-aid' && <FirstAidAndGeminiSection compact userLocation={userLocation} />}

          {/* DISASTERS TAB (Admin / Authority) */}
          {activeTab === 'disasters' && (user.role === 'super_admin' || user.role === 'disaster_authority') && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleCreateDisaster}
                className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 space-y-3.5"
              >
                <h2 className="text-base font-bold">নতুন দুর্যোগ ঘোষণা করুন</h2>
                <input
                  type="text"
                  required
                  placeholder="দুর্যোগের শিরোনাম (যেমন: নদীতীরবর্তী আকস্মিক বন্যা)"
                  value={disForm.title}
                  onChange={(e) => setDisForm({ ...disForm, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={disForm.category}
                    onChange={(e) => setDisForm({ ...disForm, category: e.target.value })}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  >
                    <option value="Flood">বন্যা</option>
                    <option value="Cyclone">ঘূর্ণিঝড়</option>
                    <option value="Earthquake">ভূমিকম্প</option>
                    <option value="Landslide">ভূমিধস</option>
                    <option value="Fire">অগ্নিকাণ্ড</option>
                    <option value="Storm">কালবৈশাখী / ঝড়</option>
                    <option value="Other">অন্যান্য</option>
                  </select>
                  <select
                    value={disForm.severity}
                    onChange={(e) => setDisForm({ ...disForm, severity: e.target.value })}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  >
                    <option value="Low">নিম্ন ঝুঁকি</option>
                    <option value="Moderate">মাঝারি ঝুঁকি</option>
                    <option value="High">উচ্চ ঝুঁকি</option>
                    <option value="Critical">অতি জরুরি</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    placeholder="আনুমানিক ক্ষতিগ্রস্ত জনসংখ্যা"
                    value={disForm.affectedPopulation}
                    onChange={(e) => setDisForm({ ...disForm, affectedPopulation: e.target.value })}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono"
                  />
                  <input
                    type="text"
                    placeholder="ক্ষতিগ্রস্ত ওয়ার্ড / এলাকা"
                    value={disForm.areaName}
                    onChange={(e) => setDisForm({ ...disForm, areaName: e.target.value })}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="অক্ষাংশ (Latitude)"
                    value={disForm.centerLat}
                    onChange={(e) => setDisForm({ ...disForm, centerLat: e.target.value })}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono"
                  />
                  <input
                    type="text"
                    placeholder="দ্রাঘিমাংশ (Longitude)"
                    value={disForm.centerLng}
                    onChange={(e) => setDisForm({ ...disForm, centerLng: e.target.value })}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <textarea
                  rows={3}
                  required
                  placeholder="পরিস্থিতির বিবরণ এবং তাৎক্ষণিক নির্দেশনা লিখুন..."
                  value={disForm.description}
                  onChange={(e) => setDisForm({ ...disForm, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#12B8A6] py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#0ea594] cursor-pointer"
                >
                  দুর্যোগ সতর্কতা প্রকাশ করুন
                </button>
              </form>

              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] divide-y divide-slate-200 dark:divide-slate-800">
                {[...disasters]
                  .map((d) => ({
                    ...d,
                    distanceKm: userLocation
                      ? haversineKm(userLocation.lat, userLocation.lng, d.center_lat, d.center_lng)
                      : null,
                  }))
                  .sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999))
                  .map((d) => (
                    <div key={d.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold text-sm">{d.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {labelBn(CATEGORY_BN, d.category)} · {labelBn(SEVERITY_BN, d.severity)} ·{' '}
                          {formatBnNumber(d.affected_population)} জন ক্ষতিগ্রস্ত
                          {d.distanceKm !== null ? ` · ${formatDistanceBn(d.distanceKm)} দূরে` : ''}
                        </p>
                      </div>
                      <select
                        value={d.status}
                        onChange={async (e) => {
                          await apiRequest(`/api/disasters/${d.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: e.target.value }),
                          });
                          flashSuccess(
                            `দুর্যোগ #${formatBnNumber(d.id)}-এর অবস্থা '${labelBn(STATUS_BN, e.target.value)}' হিসেবে চিহ্নিত হয়েছে।`
                          );
                          await Promise.all([loadWorkspace(), onRefreshPublic()]);
                        }}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-2.5 py-1.5 text-xs"
                      >
                        <option value="Monitoring">পর্যবেক্ষণাধীন</option>
                        <option value="Active">সক্রিয়</option>
                        <option value="Contained">নিয়ন্ত্রিত</option>
                        <option value="Resolved">সমাধানকৃত</option>
                      </select>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* INCIDENTS TAB */}
          {activeTab === 'incidents' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleSubmitIncident}
                className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 space-y-3.5"
              >
                <h2 className="text-base font-bold">জরুরি ঘটনা রিপোর্ট জমা দিন</h2>
                {detectedLocation && (
                  <div className="rounded-xl border border-[#12B8A6]/40 bg-[#12B8A6]/10 px-3 py-2 text-xs text-[#0e9485] dark:text-[#12B8A6]">
                    <span className="font-semibold">শনাক্তকৃত লাইভ অবস্থান:</span> {detectedLocation.label}
                  </div>
                )}
                <input
                  type="text"
                  required
                  placeholder="ঘটনার শিরোনাম"
                  value={incForm.title}
                  onChange={(e) => setIncForm({ ...incForm, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={incForm.category}
                    onChange={(e) => setIncForm({ ...incForm, category: e.target.value })}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  >
                    <option value="Flood">বন্যা</option>
                    <option value="Cyclone">ঘূর্ণিঝড়</option>
                    <option value="Earthquake">ভূমিকম্প</option>
                    <option value="Landslide">ভূমিধস</option>
                    <option value="Fire">অগ্নিকাণ্ড</option>
                    <option value="Storm">কালবৈশাখী / ঝড়</option>
                    <option value="Other">অন্যান্য</option>
                  </select>
                  <select
                    value={incForm.priority}
                    onChange={(e) => setIncForm({ ...incForm, priority: e.target.value })}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  >
                    <option value="Low">নিম্ন অগ্রাধিকার</option>
                    <option value="Medium">মাঝারি</option>
                    <option value="High">উচ্চ</option>
                    <option value="Critical">অতি জরুরি</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  placeholder="এলাকা / সড়ক / হল বা ওয়ার্ডের নাম"
                  value={incForm.locationName}
                  onChange={(e) => setIncForm({ ...incForm, locationName: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="অক্ষাংশ (Latitude)"
                    value={incForm.lat}
                    onChange={(e) => setIncForm({ ...incForm, lat: e.target.value })}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono"
                  />
                  <input
                    type="text"
                    required
                    placeholder="দ্রাঘিমাংশ (Longitude)"
                    value={incForm.lng}
                    onChange={(e) => setIncForm({ ...incForm, lng: e.target.value })}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <input
                  type="text"
                  placeholder="কী সহায়তা প্রয়োজন (যেমন: মেডিকেল টিম, বিশুদ্ধ পানি)"
                  value={incForm.assistanceNeeded}
                  onChange={(e) => setIncForm({ ...incForm, assistanceNeeded: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                />
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    মাঠপর্যায়ের ছবি সংযুক্তি (PNG/JPG/WEBP, ঐচ্ছিক)
                  </label>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleImageUpload} className="text-xs" />
                </div>
                <textarea
                  rows={3}
                  required
                  placeholder="পরিস্থিতির বিস্তারিত বিবরণ লিখুন..."
                  value={incForm.description}
                  onChange={(e) => setIncForm({ ...incForm, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#12B8A6] py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#0ea594] cursor-pointer"
                >
                  রিপোর্ট জমা দিন
                </button>
              </form>

              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] divide-y divide-slate-200 dark:divide-slate-800">
                {[...incidents]
                  .map((inc) => ({
                    ...inc,
                    distanceKm: userLocation
                      ? haversineKm(userLocation.lat, userLocation.lng, inc.lat, inc.lng)
                      : null,
                  }))
                  .sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999))
                  .map((inc) => (
                    <div key={inc.id} className="p-5 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-sm">{inc.title}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            #{formatBnNumber(inc.id)} · {labelBn(CATEGORY_BN, inc.category)} · {inc.location_name} ·{' '}
                            {labelBn(SEVERITY_BN, inc.priority)} · অবস্থা: {labelBn(STATUS_BN, inc.status)}
                            {inc.distanceKm !== null ? ` · ${formatDistanceBn(inc.distanceKm)} দূরে` : ''}
                          </p>
                        </div>
                        {(user.role === 'super_admin' || user.role === 'disaster_authority') && (
                          <select
                            value={inc.status}
                            onChange={(e) => handleUpdateIncidentStatus(inc.id, e.target.value)}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-2.5 py-1 text-xs"
                          >
                            {['Pending', 'Under Review', 'Verified', 'Assigned', 'In Progress', 'Resolved', 'Rejected'].map(
                              (st) => (
                                <option key={st} value={st}>
                                  {labelBn(STATUS_BN, st)}
                                </option>
                              )
                            )}
                          </select>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{inc.description}</p>
                      {inc.image_data && (
                        <img
                          src={inc.image_data}
                          alt={`${inc.title} এর সংযুক্ত ছবি`}
                          className="mt-2 h-32 w-48 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                        />
                      )}
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* SHELTERS TAB */}
          {activeTab === 'shelters' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {(user.role === 'super_admin' || user.role === 'disaster_authority') && (
                <form
                  onSubmit={handleCreateShelter}
                  className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 space-y-3"
                >
                  <h2 className="text-base font-bold">নতুন আশ্রয়কেন্দ্র নিবন্ধন করুন</h2>
                  <input
                    type="text"
                    required
                    placeholder="আশ্রয়কেন্দ্রের নাম"
                    value={shelterForm.name}
                    onChange={(e) => setShelterForm({ ...shelterForm, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    required
                    placeholder="অবস্থান / ঠিকানা"
                    value={shelterForm.locationName}
                    onChange={(e) => setShelterForm({ ...shelterForm, locationName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      min={10}
                      placeholder="মোট ধারণক্ষমতা"
                      value={shelterForm.totalCapacity}
                      onChange={(e) => setShelterForm({ ...shelterForm, totalCapacity: e.target.value })}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="বর্তমান অবস্থানরত"
                      value={shelterForm.currentOccupancy}
                      onChange={(e) => setShelterForm({ ...shelterForm, currentOccupancy: e.target.value })}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs">
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={shelterForm.foodAvailable}
                        onChange={(e) => setShelterForm({ ...shelterForm, foodAvailable: e.target.checked })}
                      />
                      খাদ্য
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={shelterForm.waterAvailable}
                        onChange={(e) => setShelterForm({ ...shelterForm, waterAvailable: e.target.checked })}
                      />
                      পানি
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={shelterForm.medicalSupport}
                        onChange={(e) => setShelterForm({ ...shelterForm, medicalSupport: e.target.checked })}
                      />
                      চিকিৎসা
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#12B8A6] py-2.5 text-sm font-semibold text-[#0B1120] cursor-pointer"
                  >
                    আশ্রয়কেন্দ্র যোগ করুন
                  </button>
                </form>
              )}

              <div
                className={`${
                  user.role === 'super_admin' || user.role === 'disaster_authority' ? 'lg:col-span-8' : 'lg:col-span-12'
                } space-y-4`}
              >
                {userLocation && userLocation.nearbyRefuges.length > 0 && (
                  <div className="rounded-2xl border border-emerald-500/35 bg-white dark:bg-[#111B2E] p-4 space-y-2.5">
                    <h3 className="text-sm font-bold text-emerald-700 dark:text-[#4ADE80]">
                      {userLocation.shortArea}-এর আশেপাশে সম্ভাব্য জরুরি আশ্রয়স্থল (স্কুল, কলেজ ও মসজিদ)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {userLocation.nearbyRefuges.map((rf, idx) => (
                        <div
                          key={`${rf.name}-${idx}`}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-3 text-xs space-y-1"
                        >
                          <p className="font-bold text-slate-900 dark:text-white truncate">{rf.name}</p>
                          <p className="text-[11px] text-emerald-700 dark:text-[#4ADE80] font-semibold">
                            {rf.typeLabel || 'নিরাপদ আশ্রয়স্থল'} · {formatDistanceBn(rf.distanceKm)} দূরে
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">{rf.address}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <tr>
                        <th className="px-4 py-3">আশ্রয়কেন্দ্র {userLocation ? '(নিকটতম আগে)' : ''}</th>
                        <th className="px-4 py-3">সুবিধাসমূহ</th>
                        <th className="px-4 py-3 text-right">খালি / মোট</th>
                        <th className="px-4 py-3">অবস্থা</th>
                        {(user.role === 'super_admin' || user.role === 'disaster_authority') && (
                          <th className="px-4 py-3 text-right">সমন্বয়</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {[...shelters]
                        .map((s) => ({
                          ...s,
                          distanceKm: userLocation
                            ? haversineKm(userLocation.lat, userLocation.lng, s.lat, s.lng)
                            : null,
                        }))
                        .sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999))
                        .map((s) => (
                          <tr key={s.id}>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-sm">{s.name}</div>
                              <div className="text-slate-500 dark:text-slate-400">
                                {s.location_name}
                                {s.distanceKm !== null && (
                                  <span className="ml-2 font-semibold text-[#12B8A6]">
                                    · {formatDistanceBn(s.distanceKm)} দূরে
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                              {[
                                s.food_available ? 'খাদ্য' : null,
                                s.water_available ? 'পানি' : null,
                                s.medical_support ? 'চিকিৎসা' : null,
                              ]
                                .filter(Boolean)
                                .join(' · ') || 'প্রাথমিক সুবিধা'}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              {formatBnNumber(Math.max(0, s.total_capacity - s.current_occupancy))} ফাঁকা /{' '}
                              {formatBnNumber(s.total_capacity)}
                            </td>
                            <td className="px-4 py-3 font-medium">{labelBn(STATUS_BN, s.status)}</td>
                            {(user.role === 'super_admin' || user.role === 'disaster_authority') && (
                              <td className="px-4 py-3 text-right space-x-1">
                                <button
                                  type="button"
                                  onClick={() => handleAdjustOccupancy(s, -25)}
                                  className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 hover:bg-slate-100 dark:hover:bg-[#172338] cursor-pointer"
                                >
                                  -২৫
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustOccupancy(s, 25)}
                                  className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 hover:bg-slate-100 dark:hover:bg-[#172338] cursor-pointer"
                                >
                                  +২৫
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* RESOURCES & AID TAB */}
          {activeTab === 'resources' && resourceData && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Request Assistance Form (Any logged-in role) */}
                <form
                  onSubmit={handleRequestResource}
                  className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 space-y-3"
                >
                  <h2 className="text-base font-bold">ত্রাণ ও সহায়তার আবেদন করুন</h2>
                  <select
                    value={reqForm.resourceId || resourceData.resources[0]?.id || ''}
                    onChange={(e) => setReqForm({ ...reqForm, resourceId: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  >
                    {resourceData.resources.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.unit})
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      min={1}
                      placeholder="পরিমাণ"
                      value={reqForm.quantityRequested}
                      onChange={(e) => setReqForm({ ...reqForm, quantityRequested: e.target.value })}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono"
                    />
                    <select
                      value={reqForm.urgency}
                      onChange={(e) => setReqForm({ ...reqForm, urgency: e.target.value })}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                    >
                      <option value="Standard">সাধারণ</option>
                      <option value="Elevated">সতর্ক</option>
                      <option value="Urgent">জরুরি</option>
                      <option value="Critical">অতি জরুরি</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    placeholder="পৌঁছানোর ঠিকানা বা প্রয়োজনীয় নোট"
                    value={reqForm.notes}
                    onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#38BDF8] py-2.5 text-sm font-semibold text-[#0B1120] cursor-pointer"
                  >
                    সহায়তার আবেদন পাঠান
                  </button>
                </form>

                {/* Transactional Allocation Form (Authority / Relief Org / Admin) */}
                {(user.role === 'super_admin' ||
                  user.role === 'disaster_authority' ||
                  user.role === 'relief_organization') && (
                  <form
                    onSubmit={handleAllocateResource}
                    className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 space-y-3"
                  >
                    <h2 className="text-base font-bold">সুরক্ষিত ত্রাণ বরাদ্দ ও প্রেরণ</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      মজুদ হিসাব স্বয়ংক্রিয়ভাবে সমন্বয় করে প্রেরণ নিশ্চিত করে; ঘাটতি বা দ্বৈত বরাদ্দ প্রতিরোধ করে।
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <select
                        required
                        value={allocForm.requestId}
                        onChange={(e) => setAllocForm({ ...allocForm, requestId: e.target.value })}
                        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                      >
                        <option value="">অপেক্ষমাণ আবেদন নির্বাচন করুন...</option>
                        {resourceData.requests
                          .filter((r) => r.status === 'Pending' || r.status === 'Approved')
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              #{formatBnNumber(r.id)} {r.resource_name} ({formatBnNumber(r.quantity_requested)} {r.unit})
                            </option>
                          ))}
                      </select>
                      <select
                        required
                        value={allocForm.inventoryId}
                        onChange={(e) => setAllocForm({ ...allocForm, inventoryId: e.target.value })}
                        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                      >
                        <option value="">উৎস গুদাম নির্বাচন করুন...</option>
                        {resourceData.inventory.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.resource_name} · {formatBnNumber(i.quantity_available)} মজুদ ({i.warehouse_location})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="number"
                        min={1}
                        required
                        placeholder="বরাদ্দের পরিমাণ"
                        value={allocForm.quantityAllocated}
                        onChange={(e) => setAllocForm({ ...allocForm, quantityAllocated: e.target.value })}
                        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono"
                      />
                      <input
                        type="text"
                        required
                        placeholder="গন্তব্য আশ্রয়কেন্দ্র বা ওয়ার্ড"
                        value={allocForm.destinationName}
                        onChange={(e) => setAllocForm({ ...allocForm, destinationName: e.target.value })}
                        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded-xl bg-[#12B8A6] px-5 py-2.5 text-sm font-semibold text-[#0B1120] cursor-pointer"
                    >
                      অনুমোদন ও বরাদ্দ করুন
                    </button>
                  </form>
                )}
              </div>

              {/* Relief Organization Inventory & Campaign Tools */}
              {(user.role === 'relief_organization' || user.role === 'super_admin') && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <form
                    onSubmit={handleUpsertInventory}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 space-y-3"
                  >
                    <h3 className="text-base font-bold">গুদাম মজুদ নিবন্ধন / হালনাগাদ</h3>
                    <select
                      value={invForm.resourceId}
                      onChange={(e) => setInvForm({ ...invForm, resourceId: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                    >
                      <option value="">নতুন ত্রাণ সামগ্রী যোগ করুন...</option>
                      {resourceData.resources.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({labelBn(CATEGORY_BN, r.category)})
                        </option>
                      ))}
                    </select>
                    {!invForm.resourceId && (
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          placeholder="সামগ্রীর নাম"
                          value={invForm.newResourceName}
                          onChange={(e) => setInvForm({ ...invForm, newResourceName: e.target.value })}
                          className="col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          placeholder="একক"
                          value={invForm.newResourceUnit}
                          onChange={(e) => setInvForm({ ...invForm, newResourceUnit: e.target.value })}
                          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                        />
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="number"
                        min={0}
                        required
                        placeholder="মজুদ পরিমাণ"
                        value={invForm.quantityAvailable}
                        onChange={(e) => setInvForm({ ...invForm, quantityAvailable: e.target.value })}
                        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono"
                      />
                      <input
                        type="text"
                        required
                        placeholder="গুদামের অবস্থান"
                        value={invForm.warehouseLocation}
                        onChange={(e) => setInvForm({ ...invForm, warehouseLocation: e.target.value })}
                        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded-xl bg-[#12B8A6] px-5 py-2 text-xs font-semibold text-[#0B1120] cursor-pointer"
                    >
                      মজুদ সংরক্ষণ করুন
                    </button>
                  </form>

                  {user.role === 'relief_organization' && (
                    <form
                      onSubmit={handleCreateCampaign}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 space-y-3"
                    >
                      <h3 className="text-base font-bold">সহায়তা তহবিল ক্যাম্পেইন চালু করুন</h3>
                      <input
                        type="text"
                        required
                        placeholder="ক্যাম্পেইনের শিরোনাম"
                        value={campForm.title}
                        onChange={(e) => setCampForm({ ...campForm, title: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                      />
                      <div className="grid grid-cols-2 gap-3">
                        <input
                          type="number"
                          min={100}
                          required
                          placeholder="লক্ষ্যমাত্রা (টাকা)"
                          value={campForm.targetAmount}
                          onChange={(e) => setCampForm({ ...campForm, targetAmount: e.target.value })}
                          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono"
                        />
                        <input
                          type="text"
                          placeholder="সহায়তার খাত"
                          value={campForm.category}
                          onChange={(e) => setCampForm({ ...campForm, category: e.target.value })}
                          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        className="rounded-xl bg-[#38BDF8] px-5 py-2 text-xs font-semibold text-[#0B1120] cursor-pointer"
                      >
                        ক্যাম্পেইন চালু করুন
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Inventory & Distribution Ledger */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] overflow-x-auto">
                <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
                  বর্তমান ডিপো ও গুদাম মজুদ
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">সামগ্রী</th>
                      <th className="px-4 py-2.5">সংস্থা / ডিপো</th>
                      <th className="px-4 py-2.5 text-right">মজুদ</th>
                      <th className="px-4 py-2.5">মজুদ অবস্থা</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {resourceData.inventory.map((i) => (
                      <tr key={i.id}>
                        <td className="px-4 py-3 font-medium">
                          {i.resource_name} <span className="text-slate-400">({labelBn(CATEGORY_BN, i.category)})</span>
                        </td>
                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                          {i.organization_name} · {i.warehouse_location}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {formatBnNumber(i.quantity_available)} {i.unit}
                        </td>
                        <td className="px-4 py-3">
                          {i.quantity_available <= i.min_threshold ? (
                            <span className="text-[#F59E0B] font-semibold">স্বল্প মজুদ</span>
                          ) : (
                            <span className="text-[#22C55E] font-medium">পর্যাপ্ত</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {resourceData.allocations.length > 0 && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] overflow-x-auto">
                  <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
                    ত্রাণ বিতরণের ইতিহাস
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">সামগ্রী</th>
                        <th className="px-4 py-2.5">গন্তব্য</th>
                        <th className="px-4 py-2.5 text-right">পরিমাণ</th>
                        <th className="px-4 py-2.5">বিতরণ অবস্থা</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {resourceData.allocations.map((a) => (
                        <tr key={a.id}>
                          <td className="px-4 py-3 font-medium">{a.resource_name}</td>
                          <td className="px-4 py-3 text-slate-500">{a.destination_name}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {formatBnNumber(a.quantity_allocated)} {a.unit}
                          </td>
                          <td className="px-4 py-3">
                            {user.role === 'super_admin' ||
                            user.role === 'disaster_authority' ||
                            user.role === 'relief_organization' ? (
                              <select
                                value={a.distribution_status}
                                onChange={async (e) => {
                                  await apiRequest(`/api/resources/allocations/${a.id}`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ distributionStatus: e.target.value }),
                                  });
                                  await loadWorkspace();
                                }}
                                className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-2 py-1 text-xs"
                              >
                                <option value="Scheduled">নির্ধারিত</option>
                                <option value="In Transit">পথে রয়েছে</option>
                                <option value="Delivered">বিতরণ সম্পন্ন</option>
                              </select>
                            ) : (
                              <span>{labelBn(STATUS_BN, a.distribution_status)}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* VOLUNTEERS TAB */}
          {activeTab === 'volunteers' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {(user.role === 'super_admin' || user.role === 'disaster_authority') && (
                <form
                  onSubmit={handleAssignTask}
                  className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 space-y-3"
                >
                  <h2 className="text-base font-bold">স্বেচ্ছাসেবককে দায়িত্ব অর্পণ করুন</h2>
                  <select
                    required
                    value={taskForm.volunteerId || volList[0]?.id || ''}
                    onChange={(e) => setTaskForm({ ...taskForm, volunteerId: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  >
                    {volList.length === 0 && <option value="">এখনো কোনো নিবন্ধিত স্বেচ্ছাসেবক নেই</option>}
                    {volList.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.full_name} ({labelBn(STATUS_BN, v.availability_status)} · {v.skills.join(', ')})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="কাজের শিরোনাম (যেমন: আশ্রয়কেন্দ্রে বিশুদ্ধ পানি বিতরণ)"
                    value={taskForm.title}
                    onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    required
                    placeholder="দায়িত্বের স্থান / এলাকা"
                    value={taskForm.locationName}
                    onChange={(e) => setTaskForm({ ...taskForm, locationName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  />
                  <textarea
                    rows={2}
                    required
                    placeholder="কাজের বিস্তারিত নির্দেশনা লিখুন..."
                    value={taskForm.description}
                    onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={volList.length === 0}
                    className="w-full rounded-xl bg-[#12B8A6] py-2.5 text-sm font-semibold text-[#0B1120] disabled:opacity-50 cursor-pointer"
                  >
                    দায়িত্ব অর্পণ করুন
                  </button>
                </form>
              )}

              <div
                className={`${
                  user.role === 'super_admin' || user.role === 'disaster_authority' ? 'lg:col-span-7' : 'lg:col-span-12'
                } rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] divide-y divide-slate-200 dark:divide-slate-800`}
              >
                <div className="px-5 py-3.5 font-semibold text-sm">
                  {user.role === 'volunteer' ? 'আমার মাঠপর্যায়ের দায়িত্বসমূহ' : 'স্বেচ্ছাসেবক কাজের তালিকা'}
                </div>
                {volTasks.length === 0 ? (
                  <p className="p-6 text-xs text-slate-500">এখনো কোনো স্বেচ্ছাসেবক কাজের তথ্য নেই।</p>
                ) : (
                  volTasks.map((t) => (
                    <div key={t.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold text-sm">{t.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {t.location_name} · {labelBn(STATUS_BN, t.status)} · অগ্রগতি: {formatBnNumber(t.progress_percent)}%
                          {t.volunteer_name ? ` · দায়িত্বপ্রাপ্ত: ${t.volunteer_name}` : ''}
                        </p>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{t.description}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {user.role === 'volunteer' && t.status === 'Assigned' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleUpdateTask(t.id, 'Accepted', 10)}
                              className="rounded-lg bg-[#12B8A6] px-3 py-1.5 text-xs font-semibold text-[#0B1120] cursor-pointer"
                            >
                              গ্রহণ করুন
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateTask(t.id, 'Declined', 0)}
                              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs cursor-pointer"
                            >
                              প্রত্যাখ্যান করুন
                            </button>
                          </>
                        )}
                        {user.role === 'volunteer' && (t.status === 'Accepted' || t.status === 'In Progress') && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleUpdateTask(t.id, 'In Progress', 60)}
                              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs cursor-pointer"
                            >
                              অগ্রগতি ৬০%
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateTask(t.id, 'Completed', 100)}
                              className="rounded-lg bg-[#22C55E] px-3 py-1.5 text-xs font-semibold text-[#0B1120] cursor-pointer"
                            >
                              সম্পন্ন চিহ্নিত করুন
                            </button>
                          </>
                        )}
                        {(user.role === 'super_admin' || user.role === 'disaster_authority') &&
                          t.status === 'Completed' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateTask(t.id, 'Verified', 100)}
                              className="rounded-lg bg-[#38BDF8] px-3 py-1.5 text-xs font-semibold text-[#0B1120] cursor-pointer"
                            >
                              সম্পন্ন যাচাই করুন
                            </button>
                          )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* SIMULATION & RISK TAB */}
          {activeTab === 'simulation' && (
            <SimulationAndRiskPanel
              isDark={isDark}
              canRun={user.role === 'super_admin' || user.role === 'disaster_authority'}
            />
          )}

          {/* AI INTELLIGENCE TAB */}
          {activeTab === 'ai' && <AIIntelligencePanel role={user.role} />}

          {/* ANALYTICS TAB */}
          {activeTab === 'analytics' && <AnalyticsPanel isDark={isDark} />}

          {/* SUPER ADMIN TAB */}
          {activeTab === 'admin' && user.role === 'super_admin' && adminData && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-4">
                  <p className="text-xs text-slate-500">মোট ব্যবহারকারী</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {formatBnNumber(adminData.stats.totalUsers)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-4">
                  <p className="text-xs text-slate-500">সক্রিয় সংস্থা</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {formatBnNumber(adminData.stats.activeOrganizations)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-4">
                  <p className="text-xs text-slate-500">নিবন্ধিত স্বেচ্ছাসেবক</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {formatBnNumber(adminData.stats.registeredVolunteers)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-4">
                  <p className="text-xs text-slate-500">মোট ইনভেন্টরি ইউনিট</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {formatBnNumber(adminData.stats.totalInventoryUnits)}
                  </p>
                </div>
              </div>

              {/* User Verification Table */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] overflow-x-auto">
                <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
                  ব্যবহারকারী ও কর্তৃপক্ষ যাচাইকরণ
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">নাম</th>
                      <th className="px-4 py-2.5">ইমেইল</th>
                      <th className="px-4 py-2.5">ভূমিকা</th>
                      <th className="px-4 py-2.5">অবস্থা</th>
                      <th className="px-4 py-2.5 text-right">পদক্ষেপ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {adminData.users.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-3 font-medium">{u.full_name}</td>
                        <td className="px-4 py-3 text-slate-500">{u.email}</td>
                        <td className="px-4 py-3">{labelBn(ROLE_BN, u.role)}</td>
                        <td className="px-4 py-3">
                          {u.is_verified ? (
                            <span className="text-[#22C55E]">যাচাইকৃত</span>
                          ) : (
                            <span className="text-[#F59E0B]">অপেক্ষমাণ</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right space-x-2">
                          {u.role !== 'super_admin' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/api/admin/users/${u.id}/verify`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ isVerified: !u.is_verified }),
                                });
                                flashSuccess(`${u.full_name}-এর অনুমোদন অবস্থা হালনাগাদ হয়েছে।`);
                                await loadWorkspace();
                              }}
                              className="rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 hover:bg-slate-100 dark:hover:bg-[#172338] cursor-pointer"
                            >
                              {u.is_verified ? 'বাতিল করুন' : 'যাচাই করুন'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Organization Verification */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] overflow-x-auto">
                <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
                  ত্রাণ সংস্থা যাচাইকরণ তালিকা
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">সংস্থার নাম</th>
                      <th className="px-4 py-2.5">নিবন্ধন নম্বর</th>
                      <th className="px-4 py-2.5">অবস্থা</th>
                      <th className="px-4 py-2.5 text-right">সিদ্ধান্ত</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {adminData.organizations.map((o) => (
                      <tr key={o.id}>
                        <td className="px-4 py-3 font-medium">{o.name}</td>
                        <td className="px-4 py-3 font-mono">{o.registration_number}</td>
                        <td className="px-4 py-3">{labelBn(STATUS_BN, o.verification_status)}</td>
                        <td className="px-4 py-3 text-right space-x-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/organizations/${o.id}/verify`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: 'verified' }),
                              });
                              flashSuccess(`${o.name} যাচাইকৃত হয়েছে।`);
                              await loadWorkspace();
                            }}
                            className="rounded bg-[#12B8A6] px-2.5 py-1 font-semibold text-[#0B1120] cursor-pointer"
                          >
                            অনুমোদন
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/organizations/${o.id}/verify`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: 'rejected' }),
                              });
                              await loadWorkspace();
                            }}
                            className="rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 cursor-pointer"
                          >
                            প্রত্যাখ্যান
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* System Broadcast + Audit Log */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await apiRequest('/api/notifications/broadcast', {
                      method: 'POST',
                      body: JSON.stringify(broadcastForm),
                    });
                    flashSuccess('সিস্টেম ঘোষণা সফলভাবে পাঠানো হয়েছে।');
                    setBroadcastForm({ targetRole: 'all', title: '', message: '', severity: 'info' });
                    await loadWorkspace();
                  }}
                  className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 space-y-3"
                >
                  <h3 className="text-sm font-bold">জরুরি ঘোষণা প্রচার করুন</h3>
                  <select
                    value={broadcastForm.targetRole}
                    onChange={(e) => setBroadcastForm({ ...broadcastForm, targetRole: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  >
                    <option value="all">সকল প্ল্যাটফর্ম ব্যবহারকারী</option>
                    <option value="disaster_authority">দুর্যোগ কর্তৃপক্ষ</option>
                    <option value="volunteer">স্বেচ্ছাসেবকবৃন্দ</option>
                    <option value="relief_organization">ত্রাণ সংস্থাসমূহ</option>
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="ঘোষণার শিরোনাম"
                    value={broadcastForm.title}
                    onChange={(e) => setBroadcastForm({ ...broadcastForm, title: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  />
                  <textarea
                    rows={2}
                    required
                    placeholder="ঘোষণার বিস্তারিত বার্তা লিখুন..."
                    value={broadcastForm.message}
                    onChange={(e) => setBroadcastForm({ ...broadcastForm, message: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[#12B8A6] px-4 py-2 text-xs font-semibold text-[#0B1120] cursor-pointer"
                  >
                    বার্তা পাঠান
                  </button>
                </form>

                <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] overflow-x-auto">
                  <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
                    নিরাপত্তা ও কার্যক্রম অডিট লগ
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <tr>
                        <th className="px-4 py-2">কার্যক্রম</th>
                        <th className="px-4 py-2">পরিচালনাকারী</th>
                        <th className="px-4 py-2">তথ্য</th>
                        <th className="px-4 py-2">সময়</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {adminData.auditLogs.slice(0, 12).map((log) => (
                        <tr key={log.id}>
                          <td className="px-4 py-2 font-mono">{log.action}</td>
                          <td className="px-4 py-2">{log.actor_name || 'সিস্টেম'}</td>
                          <td className="px-4 py-2">
                            {log.entity_type} {log.entity_id ? `#${log.entity_id}` : ''}
                          </td>
                          <td className="px-4 py-2 font-mono text-slate-500">{log.created_at}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] divide-y divide-slate-200 dark:divide-slate-800">
              <div className="px-5 py-4 font-bold text-sm">রিয়েল-টাইম বিজ্ঞপ্তি কেন্দ্র</div>
              {notifications.map((n) => (
                <div key={n.id} className="p-4 sm:p-5 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold">{n.title}</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">
                      {labelBn(CATEGORY_BN, n.category)} · {n.created_at}
                    </p>
                  </div>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/notifications/${n.id}/read`, { method: 'PATCH' });
                        await loadWorkspace();
                      }}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1 text-xs hover:bg-slate-100 dark:hover:bg-[#172338] cursor-pointer shrink-0"
                    >
                      পঠিত চিহ্নিত করুন
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* PROFILE & SECURITY TAB */}
          {activeTab === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await apiRequest<{ user: AuthUser }>('/api/auth/profile', {
                    method: 'PUT',
                    body: JSON.stringify(profileForm),
                  });
                  onUserUpdate(res.user);
                  flashSuccess('প্রোফাইল তথ্য হালনাগাদ হয়েছে।');
                }}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 space-y-4"
              >
                <h2 className="text-base font-bold">প্রোফাইল তথ্য</h2>
                <div>
                  <label className="block text-xs font-medium text-slate-500">পূর্ণ নাম</label>
                  <input
                    type="text"
                    required
                    value={profileForm.fullName}
                    onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500">ফোন নম্বর</label>
                  <input
                    type="text"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500">অঞ্চল / জেলা</label>
                  <input
                    type="text"
                    value={profileForm.region}
                    onChange={(e) => setProfileForm({ ...profileForm, region: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-[#12B8A6] px-5 py-2.5 text-xs font-semibold text-[#0B1120] cursor-pointer"
                >
                  তথ্য সংরক্ষণ করুন
                </button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiRequest('/api/auth/change-password', {
                      method: 'POST',
                      body: JSON.stringify(passForm),
                    });
                    setPassForm({ currentPassword: '', newPassword: '' });
                    flashSuccess('পাসওয়ার্ড নিরাপদে হালনাগাদ হয়েছে।');
                  } catch (err) {
                    setErrorMsg((err as Error).message);
                  }
                }}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 space-y-4"
              >
                <h2 className="text-base font-bold">পাসওয়ার্ড পরিবর্তন করুন</h2>
                <div>
                  <label className="block text-xs font-medium text-slate-500">বর্তমান পাসওয়ার্ড</label>
                  <input
                    type="password"
                    required
                    value={passForm.currentPassword}
                    onChange={(e) => setPassForm({ ...passForm, currentPassword: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500">নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={passForm.newPassword}
                    onChange={(e) => setPassForm({ ...passForm, newPassword: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-[#38BDF8] px-5 py-2.5 text-xs font-semibold text-[#0B1120] cursor-pointer"
                >
                  পাসওয়ার্ড হালনাগাদ করুন
                </button>
              </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
