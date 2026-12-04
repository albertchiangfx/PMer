import { muteColorsDeep } from './tone';

/**
 * Resolve API origin for fetch().
 * - **next dev**（網址含非 80/443 埠，例如 :3000）：一律打 `http://127.0.0.1:<後端埠>/api`，
 *   避免 `.env` 裡 `http://localhost/api`（其實是 **80 埠**）或 `/api` 經 Next 轉發失敗而出現 404。
 * - **正式／Docker + nginx**（瀏覽器通常是 `http://主機/` 無慣用埠）：使用 NEXT_PUBLIC_API_URL 的 `/api` 或絕對網址。
 */
function getApiBase() {
  const raw = process.env.NEXT_PUBLIC_API_URL;
  const configured = raw != null ? String(raw).trim() : '';

  // 已設定完整網址（LAN、/api-dev 等）時一律採用，避免 next dev 在 localhost:3000 時誤連 127.0.0.1:3001 正式後端
  if (configured && (configured.startsWith('http://') || configured.startsWith('https://'))) {
    return configured.replace(/\/$/, '');
  }

  if (typeof window !== 'undefined') {
    const { hostname, port } = window.location;
    const local = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';

    const nextDevStylePort =
      port !== '' && port !== '80' && port !== '443' && Number.parseInt(port, 10) > 0;

    if (local && nextDevStylePort) {
      const backendPort = process.env.NEXT_PUBLIC_API_BACKEND_PORT || '3001';
      return `http://127.0.0.1:${backendPort}/api`;
    }
  }

  if (!configured) return 'http://127.0.0.1:3001/api';
  if (configured.startsWith('/')) return configured.replace(/\/$/, '') || '/api';
  return configured.replace(/\/$/, '');
}

async function request(path, options = {}) {
  const base = getApiBase();
  const { timeoutMs = 20000, signal: userSignal, headers: optHeaders, ...rest } = options;
  const signal =
    userSignal ??
    (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(timeoutMs)
      : undefined);

  let res;
  try {
    res = await fetch(`${base}${path}`, {
      ...rest,
      headers: { 'Content-Type': 'application/json', ...optHeaders },
      signal,
      body: rest.body && typeof rest.body !== 'string' ? JSON.stringify(rest.body) : rest.body,
      credentials: 'include',
      cache: 'no-store',
    });
  } catch (e) {
    const timedOut =
      e?.name === 'AbortError' ||
      e?.name === 'TimeoutError' ||
      (typeof DOMException !== 'undefined' &&
        e instanceof DOMException &&
        e.name === 'TimeoutError');
    if (timedOut) {
      throw Object.assign(
        new Error(
          `請求逾時（${timeoutMs / 1000}s）：請確認後端已啟動，埠與 NEXT_PUBLIC_API_BACKEND_PORT 一致`
        ),
        { cause: e }
      );
    }
    if (
      e instanceof TypeError &&
      String(e.message || '')
        .toLowerCase()
        .includes('fetch')
    ) {
      throw Object.assign(new Error('無法連上後端：請確認 API 已啟動且未被防火牆阻擋'), {
        cause: e,
      });
    }
    throw e;
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw Object.assign(new Error(err.error || 'Request failed'), {
      status: res.status,
      data: err,
    });
  }
  if (res.status === 204) return null;
  return muteColorsDeep(await res.json());
}

export const api = {
  // Auth
  me: () => request('/auth/me'),
  login: (data) => request('/auth/login', { method: 'POST', body: data }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  activate: (data) => request('/auth/activate', { method: 'POST', body: data }),
  changePassword: (data) => request('/auth/change-password', { method: 'POST', body: data }),
  adminCreateUser: (data) => request('/auth/admin/create-user', { method: 'POST', body: data }),
  adminListUsers: () => request('/auth/admin/users'),
  adminUpdateUser: (id, data) => request(`/auth/admin/users/${encodeURIComponent(id)}`, { method: 'POST', body: data }),
  adminRevokeSessions: (id) =>
    request(`/auth/admin/users/${encodeURIComponent(id)}/revoke-sessions`, { method: 'POST' }),
  adminNewActivation: (id) =>
    request(`/auth/admin/users/${encodeURIComponent(id)}/new-activation`, { method: 'POST' }),
  adminAuthConfig: () => request('/auth/admin/config'),

  // Projects
  getProjects: (params) => request('/projects' + toQS(params)),
  getProject: (id) => request(`/projects/${id}`),
  createProject: (data) => request('/projects', { method: 'POST', body: data }),
  updateProject: (id, data) => request(`/projects/${id}`, { method: 'PUT', body: data }),
  deleteProject: (id) => request(`/projects/${id}`, { method: 'DELETE' }),

  // Tasks
  getTasks: (params) => request('/tasks' + toQS(params)),
  getTask: (id) => request(`/tasks/${id}`),
  createTask: (data) => request('/tasks', { method: 'POST', body: data }),
  updateTask: (id, data) => request(`/tasks/${id}`, { method: 'PUT', body: data }),
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),

  // Team members
  getTeamMembers: (params) => request('/team-members' + toQS(params)),
  getTeamMember: (id) => request(`/team-members/${id}`),
  createTeamMember: (data) => request('/team-members', { method: 'POST', body: data }),
  updateTeamMember: (id, data) => request(`/team-members/${id}`, { method: 'PUT', body: data }),
  deleteTeamMember: (id) => request(`/team-members/${id}`, { method: 'DELETE' }),
  getMemberSchedule: (id, params) => request(`/team-members/${id}/schedule` + toQS(params)),

  // Schedule allocations (project ↔ member, replaces task-linked time_allocations)
  getAllocations: (params) => request('/allocations' + toQS(params)),
  getProjectAllocations: (projectId, params) =>
    request(`/projects/${projectId}/allocations` + toQS(params)),
  getMemberAllocations: (memberId, params) =>
    request(`/members/${memberId}/allocations` + toQS(params)),
  createAllocation: (data) => request('/allocations', { method: 'POST', body: data }),
  updateAllocation: (id, data) => request(`/allocations/${id}`, { method: 'PUT', body: data }),
  deleteAllocation: (id) => request(`/allocations/${id}`, { method: 'DELETE' }),
  checkConflicts: (data) => request('/allocations/check-conflicts', { method: 'POST', body: data }),
  checkConflictsGET: (params) => request('/allocations/check-conflicts' + toQS(params)),

  getMilestoneSummaryByProjects: (projectIds) =>
    request(
      '/project-milestones/by-projects' +
        (projectIds?.length ? `?ids=${projectIds.map(encodeURIComponent).join(',')}` : '')
    ),
  getProjectMilestonesByProjects: (projectIds) =>
    request(
      '/project-milestones/list-by-projects' +
        (projectIds?.length ? `?ids=${projectIds.map(encodeURIComponent).join(',')}` : '')
    ),
  getProjectMilestones: (projectId) =>
    request(`/project-milestones?project_id=${encodeURIComponent(projectId)}`),
  createProjectMilestone: (data) => request('/project-milestones', { method: 'POST', body: data }),
  /** PATCH：舊版後端映像若未含 PUT /:id 會 404；PATCH 一直存在。 */
  updateProjectMilestone: (id, data) =>
    request(`/project-milestones/${encodeURIComponent(id)}`, { method: 'PATCH', body: data }),
  deleteProjectMilestone: (id) =>
    request(`/project-milestones/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  reorderProjectMilestones: (ordered_ids) =>
    request('/project-milestones/reorder', { method: 'POST', body: { ordered_ids } }),
  bootstrapProjectMilestones: (body) =>
    request('/project-milestones/bootstrap', { method: 'POST', body }),
  addFinalEditRound: (project_id) =>
    request('/project-milestones/add-final-edit-round', { method: 'POST', body: { project_id } }),

  getPersonalTasks: (params) => request('/personal-tasks' + toQS(params)),
  createPersonalTask: (data) => request('/personal-tasks', { method: 'POST', body: data }),
  updatePersonalTask: (id, data) =>
    request(`/personal-tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: data }),
  deletePersonalTask: (id) =>
    request(`/personal-tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // 月曆一般事項／提醒（跟專案無關）
  getCalendarEvents: (params) => request('/calendar-events' + toQS(params)),
  createCalendarEvent: (data) => request('/calendar-events', { method: 'POST', body: data }),
  updateCalendarEvent: (id, data) =>
    request(`/calendar-events/${encodeURIComponent(id)}`, { method: 'PATCH', body: data }),
  deleteCalendarEvent: (id) =>
    request(`/calendar-events/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  /** @deprecated Legacy task-based allocations (avoid for new UI) */
  getTimeAllocations: (params) => request('/time-allocations' + toQS(params)),
  createTimeAllocation: (data) => request('/time-allocations', { method: 'POST', body: data }),
  updateTimeAllocation: (id, data) =>
    request(`/time-allocations/${id}`, { method: 'PUT', body: data }),
  deleteTimeAllocation: (id) => request(`/time-allocations/${id}`, { method: 'DELETE' }),

  // Contracts
  getContracts: (params) => request('/contracts' + toQS(params)),
  getContract: (id) => request(`/contracts/${id}`),
  createContract: (data) => request('/contracts', { method: 'POST', body: data }),
  updateContract: (id, data) => request(`/contracts/${id}`, { method: 'PUT', body: data }),
  deleteContract: (id) => request(`/contracts/${id}`, { method: 'DELETE' }),
  getContractGeneratorOptions: () => request('/contracts/generator/options'),
  previewContractHtmlUrl: (id) => `${getApiBase()}/contracts/${id}/preview-html`,
  generateContractPdfUrl: (id) => `${getApiBase()}/contracts/${id}/generate-pdf`,

  // Invoices
  getInvoices: (params) => request('/invoices' + toQS(params)),
  getInvoice: (id) => request(`/invoices/${id}`),
  createInvoice: (data) => request('/invoices', { method: 'POST', body: data }),
  generateInvoicePreview: (data) => request('/invoices/generate', { method: 'POST', body: data }),
  updateInvoice: (id, data) => request(`/invoices/${id}`, { method: 'PUT', body: data }),
  deleteInvoice: (id) => request(`/invoices/${id}`, { method: 'DELETE' }),
  downloadInvoicePDF: (id) => `${getApiBase()}/invoices/${id}/pdf`,

  // Quotation services (服務項目庫)
  getQuotationServices: (params) => request('/quotation-services' + toQS(params)),
  createQuotationService: (data) =>
    request('/quotation-services', { method: 'POST', body: data }),
  updateQuotationService: (id, data) =>
    request(`/quotation-services/${id}`, { method: 'PUT', body: data }),
  deleteQuotationService: (id) =>
    request(`/quotation-services/${id}`, { method: 'DELETE' }),

  // Quotations
  getQuotations: (params) => request('/quotations' + toQS(params)),
  getQuotation: (id) => request(`/quotations/${id}`),
  createQuotation: (data) => request('/quotations', { method: 'POST', body: data }),
  updateQuotation: (id, data) => request(`/quotations/${id}`, { method: 'PUT', body: data }),
  deleteQuotation: (id) => request(`/quotations/${id}`, { method: 'DELETE' }),
  cloneQuotation: (id, data = {}) =>
    request(`/quotations/${id}/clone`, { method: 'POST', body: data }),
  previewQuotationHtmlUrl: (id) => `${getApiBase()}/quotations/${id}/preview-html`,
  generateQuotationPdfUrl: (id) => `${getApiBase()}/quotations/${id}/generate-pdf`,
  publishQuotation: (id) => request(`/quotations/${id}/publish`, { method: 'POST' }),
  unpublishQuotation: (id) => request(`/quotations/${id}/unpublish`, { method: 'POST' }),

  // Client hubs（客戶協作一頁）
  getClientHubsOverview: () => request('/client-hubs/overview'),
  getClientHubByProject: (projectId) =>
    request(`/client-hubs?project_id=${encodeURIComponent(projectId)}`),
  createClientHub: (data) => request('/client-hubs', { method: 'POST', body: data }),
  updateClientHub: (id, data) => request(`/client-hubs/${id}`, { method: 'PUT', body: data }),
  regenerateClientHubToken: (id) =>
    request(`/client-hubs/${id}/regenerate-token`, { method: 'POST' }),
  addClientHubLink: (hubId, data) =>
    request(`/client-hubs/${hubId}/links`, { method: 'POST', body: data }),
  deleteClientHubLink: (linkId) =>
    request(`/client-hubs/links/${linkId}`, { method: 'DELETE' }),

  /** 國定假日（經後端代理 Nager.Date） */
  getPublicHolidays: ({ year, countries }) =>
    request(
      '/holidays/public' +
        toQS({
          year,
          countries: Array.isArray(countries) ? countries.join(',') : countries,
        })
    ),

  // Clients
  getClients: () => request('/clients'),
  getClient: async (id) => {
    try {
      return await request(`/clients/${encodeURIComponent(id)}`);
    } catch (e) {
      if (e?.status !== 404) throw e;
      const list = await request('/clients');
      const found = (Array.isArray(list) ? list : []).find(
        (c) => String(c.id).toLowerCase() === String(id).toLowerCase()
      );
      if (found) return found;
      throw e;
    }
  },
  createClient: (data) => request('/clients', { method: 'POST', body: data }),
  updateClient: (id, data) =>
    request(`/clients/${encodeURIComponent(id)}`, { method: 'PUT', body: data }),
  deleteClient: (id) => request(`/clients/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  archiveClient: (id) =>
    request(`/clients/${encodeURIComponent(id)}/archive`, { method: 'PATCH' }),
  unarchiveClient: (id) =>
    request(`/clients/${encodeURIComponent(id)}/unarchive`, { method: 'PATCH' }),

  // Client portal (V2)
  clientPortalLogin: (data) =>
    request('/client-portal/login', { method: 'POST', body: data }),
  clientPortalLogout: () => request('/client-portal/logout', { method: 'POST' }),
  clientPortalMe: () => request('/client-portal/me'),
  clientPortalProjects: () => request('/client-portal/projects'),
  clientPortalProgress: (projectId) =>
    request(`/client-portal/projects/${encodeURIComponent(projectId)}/progress`),
  clientPortalPostFeedback: (projectId, data) =>
    request(`/client-portal/projects/${encodeURIComponent(projectId)}/feedback`, {
      method: 'POST',
      body: data,
    }),
  adminCreateClientUser: (data) =>
    request('/client-portal/admin/users', { method: 'POST', body: data }),
  adminListClientUsers: (clientId) =>
    request(`/client-portal/admin/users?client_id=${encodeURIComponent(clientId)}`),
  adminListProjectFeedback: (projectId) =>
    request(`/client-portal/admin/feedback?project_id=${encodeURIComponent(projectId)}`),
};

function toQS(params) {
  if (!params) return '';
  const q = Object.entries(params)
    .filter(([, v]) => v != null)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  return q ? '?' + q : '';
}
