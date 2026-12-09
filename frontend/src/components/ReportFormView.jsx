import React, { useState } from 'react';
import { Upload, Lock, Eye, MapPin, Clock, Sparkles, Loader2, CheckCircle2 } from 'lucide-react';
import { api } from '../api';

const CATEGORIES = [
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

const CAMPUS_LOCATIONS = [
  'Campus Library',
  'Library Study Area',
  'Student Center',
  'Cafeteria',
  'Science Block',
  'Engineering Building',
  'Main Auditorium',
  'Sports Complex'
];

export function ReportFormView({ initialType = 'lost', onSubmitted }) {
  const [reportType, setReportType] = useState(initialType);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Electronics & Audio');
  const [description, setDescription] = useState('');
  const [locationName, setLocationName] = useState('');
  const [occurredAt, setOccurredAt] = useState(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  });
  const [privateCharacteristics, setPrivateCharacteristics] = useState('');
  const [additionalObservations, setAdditionalObservations] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [reporterContact, setReporterContact] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Invalid image format. Please upload JPEG, PNG, or WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be smaller than 5 MB.');
      return;
    }
    setError('');
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append('type', reportType);
      formData.append('title', title || description.slice(0, 50));
      formData.append('category', category);
      formData.append('description', description);
      formData.append('location_name', locationName);
      formData.append('occurred_at', new Date(occurredAt).toISOString());
      formData.append('reporter_name', reporterName || 'Anonymous');
      formData.append('reporter_contact', reporterContact);

      if (reportType === 'lost') {
        formData.append('private_characteristics', privateCharacteristics);
      } else {
        formData.append('additional_observations', additionalObservations);
      }

      if (imageFile) {
        formData.append('image', imageFile);
      }

      const result = await api.createReport(formData);
      onSubmitted(result);
    } catch (err) {
      setError(err.message || 'Failed to submit report');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-[#0D1326] border border-slate-800/80 rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-800">
          <div>
            <h1 className="text-xl font-bold text-white">Submit Lost or Found Report</h1>
            <p className="text-sm text-slate-400 mt-0.5">
              Submitting triggers the 5-agent autonomous investigation pipeline.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[#070B14] border border-slate-800">
            <button
              type="button"
              onClick={() => setReportType('lost')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                reportType === 'lost'
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Lost Item
            </button>
            <button
              type="button"
              onClick={() => setReportType('found')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                reportType === 'found'
                  ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Found Item
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                {reportType === 'lost' ? 'Item Title *' : 'Item Summary / Title'}
              </label>
              <input
                type="text"
                required={reportType === 'lost'}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={reportType === 'lost' ? 'e.g. Black wireless earbuds case' : 'e.g. Black earbuds charging case'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B14] border border-slate-700/80 text-white text-sm focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B14] border border-slate-700/80 text-white text-sm focus:outline-none focus:border-cyan-400"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Detailed Description *
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Color, brand, material, condition, visible marks..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B14] border border-slate-700/80 text-white text-sm focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                <MapPin className="w-3.5 h-3.5 inline mr-1 text-cyan-400" />
                {reportType === 'lost' ? 'Last Known Location *' : 'Found Location *'}
              </label>
              <input
                type="text"
                required
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="e.g. Campus Library or Library Study Area"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B14] border border-slate-700/80 text-white text-sm focus:outline-none focus:border-cyan-400"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {CAMPUS_LOCATIONS.slice(0, 4).map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setLocationName(loc)}
                    className="text-[11px] px-2 py-0.5 rounded-md bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
                  >
                    {loc}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                <Clock className="w-3.5 h-3.5 inline mr-1 text-violet-400" />
                {reportType === 'lost' ? 'Approximate Lost Date & Time *' : 'Found Date & Time *'}
              </label>
              <input
                type="datetime-local"
                required
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B14] border border-slate-700/80 text-white text-sm focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          {/* Image Upload */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Image Upload (JPEG / PNG / WebP, max 5MB)
            </label>
            <label className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl border border-dashed border-slate-700 hover:border-cyan-400/60 bg-[#070B14]/70 cursor-pointer transition">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              {imagePreview ? (
                <img src={imagePreview} alt="Preview" className="w-20 h-20 object-cover rounded-lg border border-slate-700" />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-300 shrink-0">
                  <Upload className="w-5 h-5" />
                </div>
              )}
              <div className="text-center sm:text-left">
                <div className="text-sm font-medium text-white">
                  {imageFile ? imageFile.name : 'Click to upload an item photo'}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Vision Agent will extract category, colors, brand, shape, and distinctive visual features.
                </div>
              </div>
            </label>
          </div>

          {/* Conditional Lost vs Found fields */}
          {reportType === 'lost' ? (
            <div className="p-4 rounded-xl bg-violet-950/20 border border-violet-500/30">
              <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-300 mb-1.5">
                <Lock className="w-3.5 h-3.5" />
                Private Distinguishing Characteristics (One per line)
              </label>
              <p className="text-xs text-slate-400 mb-2">
                Stored securely on the server and NEVER shown to finders. Used by the Verification Agent to prove ownership.
              </p>
              <textarea
                rows={3}
                value={privateCharacteristics}
                onChange={(e) => setPrivateCharacteristics(e.target.value)}
                placeholder={'e.g.\nSmall scratch near USB-C port\nTiny blue dot sticker inside lid'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B14] border border-violet-500/30 text-white text-sm focus:outline-none focus:border-violet-400"
              />
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-cyan-950/20 border border-cyan-500/30">
              <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300 mb-1.5">
                <Eye className="w-3.5 h-3.5" />
                Additional Observations
              </label>
              <textarea
                rows={2}
                value={additionalObservations}
                onChange={(e) => setAdditionalObservations(e.target.value)}
                placeholder="Any extra context: e.g. Left on table 4 near the window, battery LED blinking..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B14] border border-cyan-500/30 text-white text-sm focus:outline-none focus:border-cyan-400"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Your Name
              </label>
              <input
                type="text"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder="Optional"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B14] border border-slate-700/80 text-white text-sm focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Contact Info
              </label>
              <input
                type="text"
                value={reporterContact}
                onChange={(e) => setReporterContact(e.target.value)}
                placeholder="Email or phone (optional)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B14] border border-slate-700/80 text-white text-sm focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-600 hover:brightness-110 disabled:opacity-60 text-white font-semibold text-sm shadow-lg shadow-indigo-950/50 transition cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Running 5-Agent Investigation...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Submit &amp; Launch Investigation
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
