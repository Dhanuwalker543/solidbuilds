import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse, SupportTicketDetail, SupportTicketDto, SupportTicketReplyDto } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class SupportApiService {
  private readonly http = inject(HttpClient);

  createTicket(payload: {
    email: string;
    subject: string;
    category: string;
    description: string;
    applicationId?: number | null;
    attachmentUrl?: string;
    attachmentName?: string;
    hpWebsite?: string;
  }): Observable<ApiResponse<SupportTicketDetail>> {
    return this.http.post<ApiResponse<SupportTicketDetail>>('/api/support', payload);
  }

  uploadAttachment(file: File): Observable<ApiResponse<{ url: string; fileName: string }>> {
    const fd = new FormData();
    fd.append('file', file);
    return this.http.post<ApiResponse<{ url: string; fileName: string }>>('/api/support/upload-attachment', fd);
  }

  getMyTickets(page = 1, pageSize = 20): Observable<ApiResponse<SupportTicketDto[]>> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return this.http.get<ApiResponse<SupportTicketDto[]>>('/api/support/my', { params });
  }

  getTicketDetail(id: number): Observable<ApiResponse<SupportTicketDetail>> {
    return this.http.get<ApiResponse<SupportTicketDetail>>(`/api/support/${id}`);
  }

  replyToTicket(id: number, message: string): Observable<ApiResponse<SupportTicketReplyDto>> {
    return this.http.post<ApiResponse<SupportTicketReplyDto>>(`/api/support/${id}/reply`, {
      message,
      isInternalNote: false,
    });
  }
}
