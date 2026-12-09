const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => request('/health'),
  dashboard: () => request('/dashboard'),
  listReports: (type) => request(`/reports${type ? `?type=${type}` : ''}`),
  createReport: (formData) => request('/reports', { method: 'POST', body: formData }),
  listMatches: () => request('/matches'),
  verifyMatch: (matchId, answers) =>
    request(`/matches/${matchId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers })
    }),
  recoveryAction: (matchId, payload) =>
    request(`/matches/${matchId}/recovery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }),
  listInvestigations: () => request('/investigations'),
  listNotifications: () => request('/notifications'),
  markNotificationRead: (id) => request(`/notifications/${id}/read`, { method: 'POST' }),
  markAllNotificationsRead: () => request('/notifications/read-all', { method: 'POST' })
};
