import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { resolveBackendAssetUrl } from '../interceptors/auth.interceptor';
import {
  ApiResponse,
  ApplicationDetail,
  ApplicationRatingBreakdown,
  ApplicationSummary,
  CategoryDto,
  CoffeeDonation,
  CoffeeSettings,
  DownloadResponse,
  PlatformSettings,
  ReviewDto,
} from '../models/api.models';

export interface AppQueryParams {
  page?: number;
  pageSize?: number;
  search?: string;
  categoryId?: number | null;
  platform?: string;
  status?: string;
  collection?: string;
  sortBy?: string;
  sortOrder?: string;
  publicOnly?: boolean;
}

@Injectable({ providedIn: 'root' })
export class StoreApiService {
  private readonly http = inject(HttpClient);

  getApplications(query: AppQueryParams = {}): Observable<ApiResponse<ApplicationSummary[]>> {
    let params = new HttpParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        params = params.set(k, String(v));
      }
    });
    return this.http.get<ApiResponse<ApplicationSummary[]>>('/api/applications', { params });
  }

  getSearchSuggestions(query: string, limit = 5): Observable<ApplicationSummary[]> {
    return this.getApplications({
      page: 1,
      pageSize: limit,
      search: query.trim() || undefined,
      sortBy: 'downloads',
      sortOrder: 'desc',
    }).pipe(map((res) => res.data ?? []));
  }

  getApplicationDetail(id: number): Observable<ApiResponse<ApplicationDetail>> {
    return this.http.get<ApiResponse<ApplicationDetail>>(`/api/applications/${id}`);
  }

  recordDownload(id: number, platform?: string): Observable<ApiResponse<DownloadResponse>> {
    let params = new HttpParams();
    if (platform) params = params.set('platform', platform);
    return this.http.post<ApiResponse<DownloadResponse>>(`/api/applications/${id}/download`, {}, { params });
  }

  getPublicCategories(): Observable<ApiResponse<CategoryDto[]>> {
    return this.http.get<ApiResponse<CategoryDto[]>>('/api/categories/public');
  }

  getReviews(applicationId?: number, page = 1, pageSize = 10, status?: string, search?: string, reportedOnly?: boolean): Observable<ApiResponse<ReviewDto[]>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (applicationId) params = params.set('applicationId', applicationId);
    if (status) params = params.set('status', status);
    if (search) params = params.set('search', search);
    if (reportedOnly) params = params.set('reportedOnly', 'true');
    return this.http.get<ApiResponse<ReviewDto[]>>('/api/reviews', { params });
  }

  getRatingBreakdown(applicationId: number): Observable<ApiResponse<ApplicationRatingBreakdown>> {
    return this.http.get<ApiResponse<ApplicationRatingBreakdown>>(`/api/reviews/application/${applicationId}/breakdown`);
  }

  submitReview(payload: { applicationId: number; rating: number; title?: string; content: string; hpWebsite?: string }): Observable<ApiResponse<ReviewDto>> {
    return this.http.post<ApiResponse<ReviewDto>>('/api/reviews', payload);
  }

  reportReview(reviewId: number, reason: string): Observable<ApiResponse<ReviewDto>> {
    return this.http.post<ApiResponse<ReviewDto>>(`/api/reviews/${reviewId}/report`, { reason });
  }

  trackVisit(path: string): Observable<ApiResponse<unknown>> {
    let sessionId = sessionStorage.getItem('atelier_visit_sid');
    if (!sessionId) {
      sessionId = Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem('atelier_visit_sid', sessionId);
    }
    return this.http.post<ApiResponse<unknown>>('/api/analytics/track-visit', {
      path,
      referrer: document.referrer || null,
      sessionId,
    });
  }

  getCoffeeSettings(): Observable<ApiResponse<CoffeeSettings>> {
    return this.http.get<ApiResponse<CoffeeSettings>>('/api/coffee');
  }

  submitCoffeeDonation(payload: {
    donorName: string;
    donorEmail?: string;
    amountInr: number;
    upiTransactionRef: string;
    message?: string;
    hpWebsite?: string;
  }): Observable<ApiResponse<CoffeeDonation>> {
    return this.http.post<ApiResponse<CoffeeDonation>>('/api/coffee/donations', payload);
  }

  getPlatformSettings(): Observable<ApiResponse<PlatformSettings>> {
    return this.http.get<ApiResponse<PlatformSettings>>('/api/settings');
  }

  buildUpiDeepLink(upiId: string, payeeName: string, amount: number): string {
    const params = new URLSearchParams({
      pa: upiId,
      pn: payeeName,
      am: amount.toFixed(2),
      cu: 'INR',
      tn: 'SolidBuilds Support',
    });
    return `upi://pay?${params.toString()}`;
  }

  triggerFileDownload(download: DownloadResponse): void {
    const resolvedUrl = resolveBackendAssetUrl(download.downloadUrl);
    if (!resolvedUrl) return;
    if (download.isExternal) {
      const win = window.open(resolvedUrl, '_blank', 'noopener,noreferrer');
      if (!win) {
        const anchor = document.createElement('a');
        anchor.href = resolvedUrl;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
      }
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = resolvedUrl;
    anchor.download = download.fileName || `${download.applicationName}-${download.version}.zip`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }
}
