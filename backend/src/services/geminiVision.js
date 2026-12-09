import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_CATEGORIES = [
  'Electronics & Audio',
  'Wallets & Cards',
  'Keys & Access',
  'Bags & Backpacks',
  'Documents & IDs',
  'Jewelry & Watches',
  'Eyewear',
  'Clothing & Accessories',
  'Other'
];

const COLOR_KEYWORDS = [
  'black', 'white', 'silver', 'gray', 'grey', 'blue', 'navy', 'red',
  'green', 'yellow', 'gold', 'rose gold', 'pink', 'purple', 'brown', 'tan', 'orange'
];

const BRAND_KEYWORDS = [
  'apple', 'airpods', 'sony', 'samsung', 'galaxy', 'bose', 'jbl', 'anker',
  'soundcore', 'beats', 'nike', 'adidas', 'hydro flask', 'yeti', 'dell',
  'hp', 'lenovo', 'asus', 'ray-ban', 'casio', 'rolex', 'fossil', 'logitech'
];

/**
 * Honest deterministic fallback when Gemini API key is missing or Gemini call fails.
 * Never claims to be AI-generated; sets `source: "fallback"` and `ai_used: false`.
 */
export function buildFallbackVisionAnalysis({ title = '', category = '', description = '', additional_observations = '', imagePath = null, reason = 'Gemini API key not configured' }) {
  const combined = `${title} ${category} ${description} ${additional_observations}`.toLowerCase();

  const detectedColors = COLOR_KEYWORDS.filter((c) => combined.includes(c));
  const primaryColor = detectedColors[0] || 'unconfirmed';
  const secondaryColors = detectedColors.slice(1, 3);

  const detectedBrand = BRAND_KEYWORDS.find((b) => combined.includes(b)) || null;

  let inferredCategory = category && ALLOWED_CATEGORIES.includes(category) ? category : 'Other';
  if (inferredCategory === 'Other') {
    if (/earbud|headphone|airpod|phone|laptop|charger|watch|speaker|tablet|camera|mouse/.test(combined)) {
      inferredCategory = 'Electronics & Audio';
    } else if (/wallet|purse|card|cash|license/.test(combined)) {
      inferredCategory = 'Wallets & Cards';
    } else if (/key|keychain|fob/.test(combined)) {
      inferredCategory = 'Keys & Access';
    } else if (/bag|backpack|tote|luggage|pouch/.test(combined)) {
      inferredCategory = 'Bags & Backpacks';
    } else if (/id|passport|notebook|book|folder|document/.test(combined)) {
      inferredCategory = 'Documents & IDs';
    } else if (/glasses|sunglasses|spectacles/.test(combined)) {
      inferredCategory = 'Eyewear';
    }
  }

  const features = [];
  if (/case|charging case/.test(combined)) features.push('Protective/charging case');
  if (/wireless|bluetooth/.test(combined)) features.push('Wireless device');
  if (/scratch|scuff|dent|crack/.test(combined)) features.push('Surface wear/scratches noted');
  if (/sticker|decal|keychain|lanyard|strap/.test(combined)) features.push('Attached accessory/marking noted');
  if (/matte|glossy|leather|metal|plastic|fabric/.test(combined)) {
    const mat = combined.match(/matte|glossy|leather|metal|plastic|fabric/);
    if (mat) features.push(`${mat[0]} finish/material`);
  }

  return {
    ai_used: false,
    source: 'fallback',
    fallback_reason: reason,
    has_image: Boolean(imagePath),
    object_category: inferredCategory,
    primary_color: primaryColor,
    secondary_colors: secondaryColors,
    visible_brand_or_logo: detectedBrand ? detectedBrand.toUpperCase() : 'Not observable from text/fallback',
    shape_and_size: 'Cannot verify exact dimensions without AI vision',
    distinctive_visual_features: features.length > 0 ? features : ['No visual features extracted (fallback text-only mode)'],
    other_observable_characteristics: [
      imagePath ? 'Image uploaded and stored; visual inspection skipped in fallback mode' : 'No image uploaded'
    ],
    confidence_note: 'Fallback metadata extraction from report text. Configure GEMINI_API_KEY for real multimodal image analysis.'
  };
}

/**
 * Calls Google Gemini API (multimodal) to extract structured JSON from an uploaded image.
 * Never fabricates characteristics that cannot be observed.
 */
export async function analyzeImageWithGemini({ imageAbsolutePath, mimeType, title, category, description }) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

  if (!apiKey || !apiKey.trim()) {
    return buildFallbackVisionAnalysis({
      title,
      category,
      description,
      imagePath: imageAbsolutePath,
      reason: 'GEMINI_API_KEY environment variable is not set'
    });
  }

  if (!imageAbsolutePath || !fs.existsSync(imageAbsolutePath)) {
    return buildFallbackVisionAnalysis({
      title,
      category,
      description,
      imagePath: null,
      reason: 'No image file available on disk'
    });
  }

  const imageBuffer = fs.readFileSync(imageAbsolutePath);
  const base64Data = imageBuffer.toString('base64');

  const systemPrompt = `You are a forensic Lost & Found Vision Agent.
Analyze the uploaded image strictly and objectively.
CRITICAL RULES:
1. NEVER invent, guess, or fabricate characteristics that cannot be clearly observed in the image.
2. If a brand, logo, text, or secondary color is not clearly visible, state "Not clearly observable" or null.
3. Return ONLY valid JSON matching the exact schema below.

Schema:
{
  "object_category": "one of: Electronics & Audio, Wallets & Cards, Keys & Access, Bags & Backpacks, Documents & IDs, Jewelry & Watches, Eyewear, Clothing & Accessories, Other",
  "primary_color": "dominant observable color",
  "secondary_colors": ["array of secondary observable colors, empty if none"],
  "visible_brand_or_logo": "exact visible brand/logo text or 'Not clearly observable'",
  "shape_and_size": "observable shape and approximate relative size",
  "distinctive_visual_features": ["scratches, stickers, textures, ports, LEDs, clasps, patterns, etc."],
  "other_observable_characteristics": ["material, condition, orientation, background context if relevant"]
}`;

  const userContext = `Reporter context (use only as reference, verify against actual image): Title="${title || ''}", Category="${category || ''}", Description="${description || ''}".`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const body = {
    contents: [
      {
        role: 'user',
        parts: [
          { text: `${systemPrompt}\n\n${userContext}` },
          {
            inline_data: {
              mime_type: mimeType || 'image/jpeg',
              data: base64Data
            }
          }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json'
    }
  };

  try {
    const controller = new AbortController();
    const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS) || 20000;
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    clearTimeout(timeout);

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Gemini API HTTP ${response.status}: ${errText.slice(0, 200)}`);
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('Gemini API returned empty candidate text');
    }

    const parsed = JSON.parse(rawText);
    return {
      ai_used: true,
      source: 'gemini',
      model,
      has_image: true,
      object_category: parsed.object_category || 'Other',
      primary_color: parsed.primary_color || 'Not clearly observable',
      secondary_colors: Array.isArray(parsed.secondary_colors) ? parsed.secondary_colors : [],
      visible_brand_or_logo: parsed.visible_brand_or_logo || 'Not clearly observable',
      shape_and_size: parsed.shape_and_size || 'Not clearly observable',
      distinctive_visual_features: Array.isArray(parsed.distinctive_visual_features) ? parsed.distinctive_visual_features : [],
      other_observable_characteristics: Array.isArray(parsed.other_observable_characteristics) ? parsed.other_observable_characteristics : []
    };
  } catch (err) {
    return buildFallbackVisionAnalysis({
      title,
      category,
      description,
      imagePath: imageAbsolutePath,
      reason: `Gemini call failed: ${err.message}`
    });
  }
}

export { ALLOWED_CATEGORIES };
