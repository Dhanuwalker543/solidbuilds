import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  AdminAuthSmtpSettings,
  AdminUserDetail,
  AdminUserListItem,
  ApiResponse,
  ApplicationDetail,
  ApplicationFileInfo,
  ApplicationScreenshot,
  ApplicationVersion,
  BlockedIpRule,
  BotDetectorSettings,
  CategoryDto,
  CoffeeDonation,
  CoffeeSettings,
  DashboardAnalytics,
  NotificationItem,
  PlatformSettings,
  RankedApp,
  ReportData,
  ReviewDto,
  SecurityEventItem,
  SecurityOverview,
  SupportTicketDetail,
  SupportTicketDto,
  SupportTicketReplyDto,
  TelegramBotTestResult,
  TelegramConfig,
  TelegramSourceFile,
  TelegramSyncResult,
  TelegramWebhookStatusResult,
  TestSmtpResult,
  TimeSeriesPoint,
  UpdateAdminAuthSmtpSettings,
  UpdateTelegramConfigRequest,
} from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);

  // Dashboard & Analytics
  getDashboardAnalytics(params: {
    granularity?: string;
    from?: string;
    to?: string;
    dataScope?: string;
  }): Observable<ApiResponse<DashboardAnalytics>> {
    let httpParams = new HttpParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) httpParams = httpParams.set(k, v);
    });
    return this.http.get<ApiResponse<DashboardAnalytics>>('/api/analytics/dashboard', { params: httpParams });
  }

  getVisitsSeries(granularity: string, dataScope = 'all', from?: string, to?: string): Observable<ApiResponse<TimeSeriesPoint[]>> {
    let params = new HttpParams().set('granularity', granularity).set('dataScope', dataScope);
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
    return this.http.get<ApiResponse<TimeSeriesPoint[]>>('/api/analytics/visits', { params });
  }

  getDownloadsSeries(granularity: string, dataScope = 'all', from?: string, to?: string): Observable<ApiResponse<TimeSeriesPoint[]>> {
    let params = new HttpParams().set('granularity', granularity).set('dataScope', dataScope);
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
    return this.http.get<ApiResponse<TimeSeriesPoint[]>>('/api/analytics/downloads', { params });
  }

  getRegistrationsSeries(granularity: string, dataScope = 'all'): Observable<ApiResponse<TimeSeriesPoint[]>> {
    const params = new HttpParams().set('granularity', granularity).set('dataScope', dataScope);
    return this.http.get<ApiResponse<TimeSeriesPoint[]>>('/api/analytics/registrations', { params });
  }

  getMostDownloaded(limit = 10, dataScope = 'all'): Observable<ApiResponse<RankedApp[]>> {
    const params = new HttpParams().set('limit', limit).set('dataScope', dataScope);
    return this.http.get<ApiResponse<RankedApp[]>>('/api/analytics/most-downloaded', { params });
  }

  // Categories
  getCategoriesPaged(page = 1, pageSize = 12, search = '', isActive?: boolean | null): Observable<ApiResponse<CategoryDto[]>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (search) params = params.set('search', search);
    if (isActive !== undefined && isActive !== null) params = params.set('isActive', String(isActive));
    return this.http.get<ApiResponse<CategoryDto[]>>('/api/categories', { params });
  }

  createCategory(payload: Partial<CategoryDto>): Observable<ApiResponse<CategoryDto>> {
    return this.http.post<ApiResponse<CategoryDto>>('/api/categories', payload);
  }

  updateCategory(id: number, payload: Partial<CategoryDto>): Observable<ApiResponse<CategoryDto>> {
    return this.http.put<ApiResponse<CategoryDto>>(`/api/categories/${id}`, payload);
  }

  toggleCategoryStatus(id: number, isActive: boolean): Observable<ApiResponse<CategoryDto>> {
    return this.http.put<ApiResponse<CategoryDto>>(`/api/categories/${id}/status`, { isActive });
  }

  deleteCategory(id: number): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(`/api/categories/${id}`);
  }

  // Applications
  createApplication(payload: Record<string, unknown>): Observable<ApiResponse<ApplicationDetail>> {
    return this.http.post<ApiResponse<ApplicationDetail>>('/api/applications', payload);
  }

  updateApplication(id: number, payload: Record<string, unknown>): Observable<ApiResponse<ApplicationDetail>> {
    return this.http.put<ApiResponse<ApplicationDetail>>(`/api/applications/${id}`, payload);
  }

  moderateApplication(id: number, status: string): Observable<ApiResponse<ApplicationDetail>> {
    return this.http.put<ApiResponse<ApplicationDetail>>(`/api/applications/${id}/moderate`, { status });
  }

  deleteApplication(id: number): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(`/api/applications/${id}`);
  }

  uploadApplicationPackage(id: number, file: File, versionNumber?: string, releaseNotes?: string): Observable<ApiResponse<ApplicationFileInfo>> {
    const fd = new FormData();
    fd.append('file', file);
    if (versionNumber) fd.append('versionNumber', versionNumber);
    if (releaseNotes) fd.append('releaseNotes', releaseNotes);
    return this.http.post<ApiResponse<ApplicationFileInfo>>(`/api/applications/${id}/upload`, fd);
  }

  addApplicationVersion(id: number, payload: Record<string, unknown>): Observable<ApiResponse<ApplicationVersion>> {
    return this.http.post<ApiResponse<ApplicationVersion>>(`/api/applications/${id}/versions`, payload);
  }

  addApplicationScreenshot(id: number, imageUrl: string, caption?: string): Observable<ApiResponse<ApplicationScreenshot>> {
    return this.http.post<ApiResponse<ApplicationScreenshot>>(`/api/applications/${id}/screenshots`, { imageUrl, caption });
  }

  removeApplicationScreenshot(id: number, screenshotId: number): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(`/api/applications/${id}/screenshots/${screenshotId}`);
  }

  uploadMedia(file: File, folder: 'logos' | 'banners' | 'screenshots' | 'categories' | 'coffee'): Observable<ApiResponse<{ url: string; fileName: string }>> {
    const fd = new FormData();
    fd.append('file', file);
    return this.http.post<ApiResponse<{ url: string; fileName: string }>>(`/api/media/upload?folder=${folder}`, fd);
  }

  extractApkLogo(file: File): Observable<ApiResponse<{ url: string | null }>> {
    const fd = new FormData();
    fd.append('file', file);
    return this.http.post<ApiResponse<{ url: string | null }>>('/api/media/extract-apk-logo', fd);
  }

  // Users
  getUsers(query: { page?: number; pageSize?: number; search?: string; isActive?: boolean | null; country?: string }): Observable<ApiResponse<AdminUserListItem[]>> {
    let params = new HttpParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') params = params.set(k, String(v));
    });
    return this.http.get<ApiResponse<AdminUserListItem[]>>('/api/users', { params });
  }

  getUserDetail(id: number): Observable<ApiResponse<AdminUserDetail>> {
    return this.http.get<ApiResponse<AdminUserDetail>>(`/api/users/${id}`);
  }

  updateUserStatus(id: number, isActive: boolean, reason?: string): Observable<ApiResponse<AdminUserListItem>> {
    return this.http.put<ApiResponse<AdminUserListItem>>(`/api/users/${id}/status`, { isActive, reason });
  }

  // Reviews
  moderateReview(id: number, status: string, moderationNotes?: string): Observable<ApiResponse<ReviewDto>> {
    return this.http.put<ApiResponse<ReviewDto>>(`/api/reviews/${id}/moderate`, { status, moderationNotes });
  }

  deleteReview(id: number): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(`/api/reviews/${id}`);
  }

  // Support Admin
  getAllTickets(query: { page?: number; pageSize?: number; search?: string; status?: string; category?: string; priority?: string }): Observable<ApiResponse<SupportTicketDto[]>> {
    let params = new HttpParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') params = params.set(k, String(v));
    });
    return this.http.get<ApiResponse<SupportTicketDto[]>>('/api/support', { params });
  }

  getTicketDetail(id: number): Observable<ApiResponse<SupportTicketDetail>> {
    return this.http.get<ApiResponse<SupportTicketDetail>>(`/api/support/${id}`);
  }

  replyToTicket(id: number, message: string, isInternalNote: boolean, updateStatus?: string): Observable<ApiResponse<SupportTicketReplyDto>> {
    return this.http.post<ApiResponse<SupportTicketReplyDto>>(`/api/support/${id}/reply`, { message, isInternalNote, updateStatus });
  }

  updateTicketStatus(id: number, payload: { status?: string; priority?: string; assignedToUserId?: number }): Observable<ApiResponse<SupportTicketDto>> {
    return this.http.put<ApiResponse<SupportTicketDto>>(`/api/support/${id}/status`, payload);
  }

  // Reports
  previewReport(query: { reportType: string; granularity?: string; from?: string; to?: string; dataScope?: string }): Observable<ApiResponse<ReportData>> {
    let params = new HttpParams().set('reportType', query.reportType);
    if (query.granularity) params = params.set('granularity', query.granularity);
    if (query.from) params = params.set('from', query.from);
    if (query.to) params = params.set('to', query.to);
    if (query.dataScope) params = params.set('dataScope', query.dataScope);
    return this.http.get<ApiResponse<ReportData>>('/api/reports/preview', { params });
  }

  downloadExportReport(query: { reportType: string; format: 'csv' | 'excel' | 'pdf'; granularity?: string; from?: string; to?: string; dataScope?: string }): Observable<Blob> {
    let params = new HttpParams().set('reportType', query.reportType).set('format', query.format);
    if (query.granularity) params = params.set('granularity', query.granularity);
    if (query.from) params = params.set('from', query.from);
    if (query.to) params = params.set('to', query.to);
    if (query.dataScope) params = params.set('dataScope', query.dataScope);
    return this.http.get('/api/reports/export', { params, responseType: 'blob' });
  }

  saveBlobFile(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // Coffee & Settings & Notifications
  updateCoffeeSettings(payload: CoffeeSettings): Observable<ApiResponse<CoffeeSettings>> {
    return this.http.put<ApiResponse<CoffeeSettings>>('/api/coffee', payload);
  }

  getCoffeeDonations(): Observable<ApiResponse<CoffeeDonation[]>> {
    return this.http.get<ApiResponse<CoffeeDonation[]>>('/api/coffee/donations');
  }

  verifyCoffeeDonation(id: number, verificationStatus: 'Verified' | 'Rejected' | 'PendingVerification'): Observable<ApiResponse<CoffeeDonation>> {
    return this.http.put<ApiResponse<CoffeeDonation>>(`/api/coffee/donations/${id}/verify`, { verificationStatus });
  }

  getNotifications(): Observable<ApiResponse<NotificationItem[]>> {
    return this.http.get<ApiResponse<NotificationItem[]>>('/api/notifications');
  }

  markNotificationRead(id: number): Observable<ApiResponse<unknown>> {
    return this.http.put<ApiResponse<unknown>>(`/api/notifications/${id}/read`, {});
  }

  updatePlatformSettings(payload: PlatformSettings): Observable<ApiResponse<PlatformSettings>> {
    return this.http.put<ApiResponse<PlatformSettings>>('/api/settings', payload);
  }

  getAuthSmtpSettings(): Observable<ApiResponse<AdminAuthSmtpSettings>> {
    return this.http.get<ApiResponse<AdminAuthSmtpSettings>>('/api/settings/admin/auth-smtp');
  }

  updateAuthSmtpSettings(payload: UpdateAdminAuthSmtpSettings): Observable<ApiResponse<AdminAuthSmtpSettings>> {
    return this.http.put<ApiResponse<AdminAuthSmtpSettings>>('/api/settings/admin/auth-smtp', payload);
  }

  testSmtpSettings(recipientEmail: string): Observable<ApiResponse<TestSmtpResult>> {
    return this.http.post<ApiResponse<TestSmtpResult>>('/api/settings/admin/test-smtp', { recipientEmail });
  }

  // Bot & Security Detection
  getSecurityOverview(dataScope = 'all'): Observable<ApiResponse<SecurityOverview>> {
    const params = new HttpParams().set('dataScope', dataScope);
    return this.http.get<ApiResponse<SecurityOverview>>('/api/security/overview', { params });
  }

  getSecurityEvents(query: {
    page?: number;
    pageSize?: number;
    search?: string;
    severity?: string;
    eventType?: string;
    status?: string;
    actionTaken?: string;
    dataScope?: string;
  }): Observable<ApiResponse<SecurityEventItem[]>> {
    let params = new HttpParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') params = params.set(k, String(v));
    });
    return this.http.get<ApiResponse<SecurityEventItem[]>>('/api/security/events', { params });
  }

  updateSecurityEventStatus(id: number, status: 'Open' | 'Investigating' | 'Resolved' | 'FalsePositive'): Observable<ApiResponse<SecurityEventItem>> {
    return this.http.put<ApiResponse<SecurityEventItem>>(`/api/security/events/${id}/status`, { status });
  }

  getBlockedIps(): Observable<ApiResponse<BlockedIpRule[]>> {
    return this.http.get<ApiResponse<BlockedIpRule[]>>('/api/security/blocked-ips');
  }

  blockIp(payload: { ipAddress: string; reason: string; severity?: string; durationHours?: number | null }): Observable<ApiResponse<BlockedIpRule>> {
    return this.http.post<ApiResponse<BlockedIpRule>>('/api/security/blocked-ips', payload);
  }

  unblockIp(id: number): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(`/api/security/blocked-ips/${id}`);
  }

  updateBotDetectorSettings(payload: BotDetectorSettings): Observable<ApiResponse<BotDetectorSettings>> {
    return this.http.put<ApiResponse<BotDetectorSettings>>('/api/security/settings', payload);
  }

  // Telegram Bot Vault & Encrypted Links
  getTelegramConfig(): Observable<ApiResponse<TelegramConfig>> {
    return this.http.get<ApiResponse<TelegramConfig>>('/api/telegram/config');
  }

  updateTelegramConfig(payload: UpdateTelegramConfigRequest): Observable<ApiResponse<TelegramConfig>> {
    return this.http.put<ApiResponse<TelegramConfig>>('/api/telegram/config', payload);
  }

  verifyTelegramBot(botToken?: string): Observable<ApiResponse<TelegramBotTestResult>> {
    return this.http.post<ApiResponse<TelegramBotTestResult>>('/api/telegram/verify', { botToken });
  }

  registerTelegramWebhook(): Observable<ApiResponse<TelegramWebhookStatusResult>> {
    return this.http.post<ApiResponse<TelegramWebhookStatusResult>>('/api/telegram/webhook/register', {});
  }

  getTelegramWebhookStatus(): Observable<ApiResponse<TelegramWebhookStatusResult>> {
    return this.http.get<ApiResponse<TelegramWebhookStatusResult>>('/api/telegram/webhook/status');
  }

  syncTelegramFiles(): Observable<ApiResponse<TelegramSyncResult>> {
    return this.http.post<ApiResponse<TelegramSyncResult>>('/api/telegram/sync', {});
  }

  getTelegramFiles(query: { page?: number; pageSize?: number; search?: string; linkedOnly?: boolean | null }): Observable<ApiResponse<TelegramSourceFile[]>> {
    let params = new HttpParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') params = params.set(k, String(v));
    });
    return this.http.get<ApiResponse<TelegramSourceFile[]>>('/api/telegram/files', { params });
  }

  linkTelegramFile(
    id: number,
    applicationId: number | null,
    setAsExternalDownloadUrl = true,
    setIconAsLogo = true,
  ): Observable<ApiResponse<TelegramSourceFile>> {
    return this.http.put<ApiResponse<TelegramSourceFile>>(`/api/telegram/files/${id}/link`, {
      applicationId,
      setAsExternalDownloadUrl,
      setIconAsLogo,
    });
  }

  extractTelegramFileIcon(id: number): Observable<ApiResponse<TelegramSourceFile>> {
    return this.http.post<ApiResponse<TelegramSourceFile>>(`/api/telegram/files/${id}/extract-icon`, {});
  }

  setTelegramFileIcon(
    id: number,
    iconUrl: string,
    applyToLinkedApp = true,
  ): Observable<ApiResponse<TelegramSourceFile>> {
    return this.http.put<ApiResponse<TelegramSourceFile>>(`/api/telegram/files/${id}/icon`, {
      iconUrl,
      applyToLinkedApp,
    });
  }

  regenerateTelegramToken(id: number): Observable<ApiResponse<TelegramSourceFile>> {
    return this.http.post<ApiResponse<TelegramSourceFile>>(`/api/telegram/files/${id}/regenerate`, {});
  }

  toggleTelegramFileActive(id: number, isActive: boolean): Observable<ApiResponse<TelegramSourceFile>> {
    return this.http.put<ApiResponse<TelegramSourceFile>>(`/api/telegram/files/${id}/active`, { isActive });
  }

  deleteTelegramFile(id: number): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(`/api/telegram/files/${id}`);
  }
}
