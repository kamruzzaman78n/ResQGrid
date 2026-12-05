export interface SimulationInput {
  name: string;
  disasterType: 'Flood' | 'Cyclone' | 'Earthquake' | 'Landslide' | 'Fire' | 'Storm' | 'Other';
  affectedPopulation: number;
  affectedAreas: number;
  shelterCapacity: number;
  availableFood: number;
  availableWater: number;
  availableMedicine: number;
  volunteerAvailability: number;
}

export interface SimulationOutput {
  isHypothetical: true;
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
  severityIndex: number;
  distributionProposal: string[];
}

export function computeHypotheticalSimulation(input: SimulationInput): SimulationOutput {
  const displacementRatioByType: Record<SimulationInput['disasterType'], number> = {
    Cyclone: 0.45,
    Flood: 0.4,
    Earthquake: 0.5,
    Fire: 0.35,
    Landslide: 0.32,
    Storm: 0.25,
    Other: 0.3,
  };

  const ratio = displacementRatioByType[input.disasterType] ?? 0.35;
  const estimatedDisplaced = Math.round(input.affectedPopulation * ratio);
  const shelterCapacityGap = Math.max(0, estimatedDisplaced - input.shelterCapacity);

  // 72-hour emergency planning baseline: 3 ration units/person, 4L water/person/day (or 4L total baseline scale), medicine kits per 16 people
  const requiredFood72h = Math.round(input.affectedPopulation * 3);
  const foodShortage = Math.max(0, requiredFood72h - input.availableFood);

  const requiredWater72h = Math.round(input.affectedPopulation * 4);
  const waterShortage = Math.max(0, requiredWater72h - input.availableWater);

  const requiredMedicineKits = Math.max(10, Math.round(input.affectedPopulation * 0.06));
  const medicineShortage = Math.max(0, requiredMedicineKits - input.availableMedicine);

  const requiredVolunteers = Math.max(
    input.affectedAreas * 12,
    Math.round(estimatedDisplaced / 50) + input.affectedAreas * 8
  );
  const volunteerGap = Math.max(0, requiredVolunteers - input.volunteerAvailability);

  const gapRatios = [
    estimatedDisplaced > 0 ? shelterCapacityGap / estimatedDisplaced : 0,
    requiredFood72h > 0 ? foodShortage / requiredFood72h : 0,
    requiredWater72h > 0 ? waterShortage / requiredWater72h : 0,
    requiredMedicineKits > 0 ? medicineShortage / requiredMedicineKits : 0,
    requiredVolunteers > 0 ? volunteerGap / requiredVolunteers : 0,
  ];
  const severityIndex = Math.round(
    (gapRatios.reduce((acc, v) => acc + v, 0) / gapRatios.length) * 100
  );

  const distributionProposal: string[] = [];
  if (shelterCapacityGap > 0) {
    distributionProposal.push(
      `Activate auxiliary public shelters or modular tents for ${shelterCapacityGap.toLocaleString()} displaced residents across ${input.affectedAreas} zones.`
    );
  } else {
    distributionProposal.push(
      `Existing shelter capacity covers the estimated ${estimatedDisplaced.toLocaleString()} displaced residents with ${(input.shelterCapacity - estimatedDisplaced).toLocaleString()} buffer spaces.`
    );
  }
  if (foodShortage > 0 || waterShortage > 0) {
    distributionProposal.push(
      `Request mutual-aid dispatch of ${foodShortage.toLocaleString()} ration packs and ${waterShortage.toLocaleString()}L potable water to close 72-hour supply deficits.`
    );
  } else {
    distributionProposal.push(
      'Food and potable water reserves meet the 72-hour baseline across all modeled zones.'
    );
  }
  if (medicineShortage > 0) {
    distributionProposal.push(
      `Prioritize ${medicineShortage.toLocaleString()} additional trauma/triage medical kits through verified medical NGOs.`
    );
  }
  if (volunteerGap > 0) {
    distributionProposal.push(
      `Mobilize ${volunteerGap.toLocaleString()} reserve volunteers to sustain shift coverage across ${input.affectedAreas} operational areas.`
    );
  }

  return {
    isHypothetical: true,
    estimatedDisplaced,
    shelterCapacityGap,
    requiredFood72h,
    foodShortage,
    requiredWater72h,
    waterShortage,
    requiredMedicineKits,
    medicineShortage,
    requiredVolunteers,
    volunteerGap,
    severityIndex,
    distributionProposal,
  };
}

export interface RiskCalculationInput {
  historicalEventsCount: number;
  verifiedIncidentsCount: number;
  weatherSeverityIndex: number; // 0-100
  geographicVulnerability: number; // 0-100
  exposedPopulation: number;
}

export function computeRuleBasedRisk(input: RiskCalculationInput) {
  const historicalScore = Math.min(100, input.historicalEventsCount * 14);
  const incidentScore = Math.min(100, input.verifiedIncidentsCount * 16);
  const weatherScore = Math.max(0, Math.min(100, input.weatherSeverityIndex));
  const geoScore = Math.max(0, Math.min(100, input.geographicVulnerability));
  const popScore = Math.min(100, Math.round((input.exposedPopulation / 30000) * 100));

  const weighted =
    historicalScore * 0.2 +
    incidentScore * 0.2 +
    weatherScore * 0.25 +
    geoScore * 0.2 +
    popScore * 0.15;

  const riskScore = Math.round(weighted * 10) / 10;
  let riskCategory: 'Low' | 'Moderate' | 'High' | 'Critical' = 'Low';
  if (riskScore >= 75) riskCategory = 'Critical';
  else if (riskScore >= 55) riskCategory = 'High';
  else if (riskScore >= 30) riskCategory = 'Moderate';

  const recommendations: string[] = [];
  if (riskCategory === 'Critical' || riskCategory === 'High') {
    recommendations.push('Pre-position emergency drinking water and trauma kits within 10 km of primary shelters.');
    recommendations.push('Verify backup power and communication channels for high-vulnerability zones.');
  }
  if (weatherScore >= 65) {
    recommendations.push('Maintain 6-hour meteorological and drainage monitoring intervals.');
  }
  if (popScore >= 50) {
    recommendations.push('Publish clear public shelter routes and early community advisories.');
  }
  if (recommendations.length === 0) {
    recommendations.push('Maintain routine monitoring and quarterly shelter readiness audits.');
  }

  return {
    riskScore,
    riskCategory,
    factors: {
      historicalFrequency: historicalScore,
      verifiedIncidentsWeight: incidentScore,
      weatherSeverity: weatherScore,
      geographicVulnerability: geoScore,
      populationExposure: popScore,
    },
    recommendations,
  };
}
