import { haversineKm } from '../utils/geo.js';
import { safeJsonParse } from '../utils/id.js';

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'is', 'was', 'are', 'were', 'it', 'this', 'that', 'my', 'near', 'around',
  'found', 'lost', 'item', 'thing', 'object', 'area', 'place'
]);

function tokenize(text) {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
}

function jaccardSimilarity(tokensA, tokensB) {
  if (!tokensA.length || !tokensB.length) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

const COLOR_SYNONYMS = {
  grey: 'gray',
  charcoal: 'black',
  obsidian: 'black',
  midnight: 'black',
  navy: 'blue',
  crimson: 'red',
  scarlet: 'red',
  ivory: 'white',
  cream: 'white'
};

function normalizeColor(c) {
  if (!c) return '';
  const clean = c.toLowerCase().trim();
  if (clean === 'unconfirmed' || clean === 'not clearly observable') return '';
  return COLOR_SYNONYMS[clean] || clean;
}

/**
 * Transparent weighted matching engine comparing a lost report and a found report.
 * Never treats score as proof of ownership.
 */
export function scoreReportPair(lostReport, foundReport) {
  const lostVision = safeJsonParse(lostReport.vision_analysis_json, {});
  const foundVision = safeJsonParse(foundReport.vision_analysis_json, {});
  const lostPrivate = safeJsonParse(lostReport.private_characteristics_json, []);

  const supportingReasons = [];
  const contradictingEvidence = [];
  let penalty = 0;

  // 1. Category Compatibility (weight 15%)
  const lostCat = (lostReport.category || lostVision.object_category || 'Other').toLowerCase();
  const foundCat = (foundReport.category || foundVision.object_category || 'Other').toLowerCase();
  let categoryScore = 0;
  if (lostCat === foundCat) {
    categoryScore = 100;
    supportingReasons.push(`Matching category: ${lostReport.category || lostVision.object_category}`);
  } else if (lostCat === 'other' || foundCat === 'other') {
    categoryScore = 45;
  } else {
    categoryScore = 0;
    penalty += 30;
    contradictingEvidence.push(`Category mismatch: lost "${lostReport.category}" vs found "${foundReport.category}"`);
  }

  // 2. Color & Appearance (weight 20%)
  const lostColor = normalizeColor(lostVision.primary_color);
  const foundColor = normalizeColor(foundVision.primary_color);
  let colorScore = 50; // neutral if unknown
  if (lostColor && foundColor) {
    if (lostColor === foundColor) {
      colorScore = 100;
      supportingReasons.push(`Consistent primary color (${foundColor})`);
    } else {
      colorScore = 10;
      penalty += 20;
      contradictingEvidence.push(`Color discrepancy: lost "${lostColor}" vs found "${foundColor}"`);
    }
  } else {
    // Check text tokens for color words
    const lostTextColors = tokenize(`${lostReport.title} ${lostReport.description}`);
    const foundTextColors = tokenize(`${foundReport.title} ${foundReport.description}`);
    const overlap = lostTextColors.filter((t) => foundTextColors.includes(t));
    if (overlap.length > 0) {
      colorScore = 75;
    }
  }

  // 3. Text & Semantic Description Similarity (weight 25%)
  const lostTokens = tokenize(`${lostReport.title} ${lostReport.description}`);
  const foundTokens = tokenize(`${foundReport.title} ${foundReport.description} ${foundReport.additional_observations || ''}`);
  const textJaccard = jaccardSimilarity(lostTokens, foundTokens);
  const sharedKeywords = [...new Set(lostTokens.filter((t) => foundTokens.includes(t)))];
  const textScore = Math.min(100, Math.round(textJaccard * 140));
  if (sharedKeywords.length >= 2) {
    supportingReasons.push(`Shared descriptive terms: ${sharedKeywords.slice(0, 6).join(', ')}`);
  } else if (sharedKeywords.length === 0) {
    contradictingEvidence.push('Minimal overlap in item description keywords');
  }

  // 4. Image / Vision & Distinctive Characteristics (weight 15%)
  const lostVisionTokens = tokenize([
    lostVision.visible_brand_or_logo,
    lostVision.shape_and_size,
    ...(lostVision.distinctive_visual_features || [])
  ].join(' '));
  const foundVisionTokens = tokenize([
    foundVision.visible_brand_or_logo,
    foundVision.shape_and_size,
    ...(foundVision.distinctive_visual_features || []),
    foundReport.additional_observations || ''
  ].join(' '));

  let visionScore = 45;
  if (lostVisionTokens.length > 0 && foundVisionTokens.length > 0) {
    const vSim = jaccardSimilarity(lostVisionTokens, foundVisionTokens);
    visionScore = Math.min(100, Math.round(30 + vSim * 100));
    if (vSim >= 0.25) {
      supportingReasons.push('Visual & structural attributes align');
    }
  }

  // Check private characteristics subtly against found observations (without exposing secrets)
  const foundAllText = `${foundReport.description} ${foundReport.additional_observations || ''} ${JSON.stringify(foundVision)}`.toLowerCase();
  let distinctiveMatches = 0;
  if (Array.isArray(lostPrivate)) {
    for (const item of lostPrivate) {
      const valTokens = tokenize(typeof item === 'string' ? item : `${item.value || ''}`);
      if (valTokens.some((t) => foundAllText.includes(t))) {
        distinctiveMatches++;
      }
    }
  }
  if (distinctiveMatches > 0) {
    visionScore = Math.min(100, visionScore + distinctiveMatches * 15);
    supportingReasons.push(`${distinctiveMatches} non-public characteristic(s) align with finder observations`);
  }

  // 5. Location Proximity (weight 15%)
  const distKm = haversineKm(
    lostReport.latitude,
    lostReport.longitude,
    foundReport.latitude,
    foundReport.longitude
  );
  const locTokensLost = tokenize(lostReport.location_name);
  const locTokensFound = tokenize(foundReport.location_name);
  const locSim = jaccardSimilarity(locTokensLost, locTokensFound);

  let locationScore = 40;
  if (distKm !== null) {
    if (distKm <= 0.2) {
      locationScore = 100;
      supportingReasons.push(`Very close proximity (~${Math.round(distKm * 1000)}m apart: "${lostReport.location_name}" / "${foundReport.location_name}")`);
    } else if (distKm <= 1.0) {
      locationScore = 80;
      supportingReasons.push(`Nearby location (~${distKm.toFixed(2)} km apart)`);
    } else if (distKm <= 5.0) {
      locationScore = 50;
    } else {
      locationScore = 15;
      contradictingEvidence.push(`Large distance between locations (~${distKm.toFixed(1)} km)`);
    }
  } else if (locSim >= 0.3) {
    locationScore = Math.min(100, Math.round(50 + locSim * 70));
    supportingReasons.push(`Location text overlap: "${lostReport.location_name}" vs "${foundReport.location_name}"`);
  } else {
    locationScore = 30;
    contradictingEvidence.push(`Different reported locations: "${lostReport.location_name}" vs "${foundReport.location_name}"`);
  }

  // 6. Temporal Consistency (weight 10%)
  const lostTime = new Date(lostReport.occurred_at).getTime();
  const foundTime = new Date(foundReport.occurred_at).getTime();
  let timeScore = 50;
  if (!Number.isNaN(lostTime) && !Number.isNaN(foundTime)) {
    const diffHours = (foundTime - lostTime) / (1000 * 60 * 60);
    if (diffHours < -0.5) {
      // Found significantly BEFORE lost
      timeScore = 5;
      penalty += 25;
      contradictingEvidence.push(`Timeline conflict: found ${Math.abs(diffHours).toFixed(1)}h before reported loss`);
    } else if (diffHours <= 6) {
      timeScore = 100;
      supportingReasons.push('Found within 6 hours of reported loss');
    } else if (diffHours <= 48) {
      timeScore = 80;
      supportingReasons.push('Found within 48 hours of reported loss');
    } else if (diffHours <= 168) {
      timeScore = 60;
    } else {
      timeScore = 30;
      contradictingEvidence.push(`Long time gap (${Math.round(diffHours / 24)} days between loss and find)`);
    }
  }

  const weightedRaw =
    categoryScore * 0.15 +
    colorScore * 0.20 +
    textScore * 0.25 +
    visionScore * 0.15 +
    locationScore * 0.15 +
    timeScore * 0.10;

  const overallScore = Math.max(0, Math.min(100, Math.round((weightedRaw - penalty) * 10) / 10));

  let confidence = 'low';
  if (overallScore >= 72 && contradictingEvidence.length <= 1) {
    confidence = 'high';
  } else if (overallScore >= 48) {
    confidence = 'medium';
  }

  return {
    overall_score: overallScore,
    confidence,
    note: 'Match score indicates candidate similarity only; ownership must be verified independently.',
    factors: {
      category_compatibility: { score: categoryScore, weight: 0.15 },
      color_appearance: { score: colorScore, weight: 0.20 },
      text_similarity: { score: textScore, weight: 0.25 },
      vision_features: { score: visionScore, weight: 0.15 },
      location_proximity: { score: locationScore, weight: 0.15, distance_km: distKm !== null ? Number(distKm.toFixed(3)) : null },
      temporal_consistency: { score: timeScore, weight: 0.10 }
    },
    supporting_reasons: supportingReasons,
    contradicting_evidence: contradictingEvidence
  };
}
