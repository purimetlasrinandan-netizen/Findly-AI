import path from 'node:path';
import { analyzeImageWithGemini, buildFallbackVisionAnalysis } from '../services/geminiVision.js';

/**
 * Vision Agent: Analyses uploaded images using Google Gemini (or honest fallback).
 */
export async function runVisionAgent({ report, uploadsDir, db }) {
  let analysis;
  let visionStatus;

  if (report.image_path) {
    const filename = path.basename(report.image_path);
    const absPath = path.join(uploadsDir, filename);
    analysis = await analyzeImageWithGemini({
      imageAbsolutePath: absPath,
      mimeType: report.image_mime,
      title: report.title,
      category: report.category,
      description: report.description
    });
    visionStatus = analysis.ai_used ? 'ai_analyzed' : 'fallback_analyzed';
  } else {
    analysis = buildFallbackVisionAnalysis({
      title: report.title,
      category: report.category,
      description: report.description,
      additional_observations: report.additional_observations,
      imagePath: null,
      reason: 'No image uploaded with report'
    });
    visionStatus = 'no_image';
  }

  db.prepare(`
    UPDATE reports
    SET vision_analysis_json = ?, vision_status = ?
    WHERE id = ?
  `).run(JSON.stringify(analysis), visionStatus, report.id);

  return {
    agent: 'Vision Agent',
    report_id: report.id,
    vision_status: visionStatus,
    ai_used: analysis.ai_used,
    source: analysis.source,
    analysis
  };
}
